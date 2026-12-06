import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { createTestApp, TestApp } from '../support/test-app';
import {
  bearer,
  findRole,
  http,
  loginAsSuperAdmin,
  newSignup,
  Page,
  UserBody,
} from '../support/api';

interface RoleBody {
  id: number;
  name: string;
  active: boolean;
  permissions?: { id: number; name: string }[];
  deletedAt: string | null;
}

interface PermissionBody {
  id: number;
  name: string;
  title: string | null;
}

describe('Administración de roles, usuarios y permisos (integración)', () => {
  let t: TestApp;
  let admin: string;

  beforeEach(async () => {
    t = await createTestApp();
    admin = await loginAsSuperAdmin(t);
  });

  afterEach(async () => {
    await t.close();
  });

  it('el catálogo de permisos se siembra al iniciar y se puede editar su título', async () => {
    const page = await http(t)
      .get('/api/permissions')
      .query({ size: 100 })
      .set(bearer(admin))
      .expect(200);
    const permissions = (page.body as Page<PermissionBody>).data;
    expect(permissions.map((p) => p.name)).toEqual(
      expect.arrayContaining(['READ_USER', 'CREATE_ROLE', 'CREATE_UPLOAD']),
    );

    const target = permissions[0];
    const updated = await http(t)
      .put(`/api/permissions/${target.id}`)
      .set(bearer(admin))
      .send({ title: 'Título editado' })
      .expect(200);
    expect((updated.body as PermissionBody).title).toBe('Título editado');
  });

  it('ciclo de vida completo de un rol: crear, consultar, editar, eliminar y restaurar', async () => {
    const permissions = (
      await http(t)
        .get('/api/permissions')
        .query({ size: 100 })
        .set(bearer(admin))
    ).body as Page<PermissionBody>;
    const readUser = permissions.data.find((p) => p.name === 'READ_USER')!;

    const created = await http(t)
      .post('/api/roles')
      .set(bearer(admin))
      .send({
        name: 'SUPPORT',
        active: true,
        permissions: [{ id: readUser.id }],
      })
      .expect(201);
    const role = created.body as RoleBody;

    const fetched = await http(t)
      .get(`/api/roles/${role.id}`)
      .set(bearer(admin))
      .expect(200);
    expect((fetched.body as RoleBody).permissions?.map((p) => p.name)).toEqual([
      'READ_USER',
    ]);

    await http(t)
      .put(`/api/roles/${role.id}`)
      .set(bearer(admin))
      .send({ name: 'SUPPORT_L2', permissions: [] })
      .expect(200);

    await http(t)
      .delete(`/api/roles/${role.id}`)
      .set(bearer(admin))
      .expect(200);
    const deleted = await http(t)
      .get('/api/roles')
      .query({ deleted: true })
      .set(bearer(admin))
      .expect(200);
    expect((deleted.body as Page<RoleBody>).data.map((r) => r.name)).toContain(
      'SUPPORT_L2',
    );

    await http(t)
      .patch(`/api/roles/${role.id}/restore`)
      .set(bearer(admin))
      .expect(200);
    await http(t).get(`/api/roles/${role.id}`).set(bearer(admin)).expect(200);
  });

  it('crear un rol con permisos inexistentes falla', async () => {
    await http(t)
      .post('/api/roles')
      .set(bearer(admin))
      .send({ name: 'BROKEN', active: true, permissions: [{ id: 999_999 }] })
      .expect(404);
  });

  it('ciclo de vida completo de un usuario: crear, buscar, editar, eliminar y restaurar', async () => {
    const userRole = await findRole(t, admin, 'USER');
    const data = newSignup({ name: 'Operador' });

    const created = await http(t)
      .post('/api/users')
      .set(bearer(admin))
      .send({ ...data, blocked: false, role: { id: userRole.id } })
      .expect(201);
    const user = created.body as UserBody;
    expect(user.role?.id).toBe(userRole.id);
    expect(user).not.toHaveProperty('password');

    const search = await http(t)
      .get('/api/users')
      .query({ search: data.username })
      .set(bearer(admin))
      .expect(200);
    expect((search.body as Page<UserBody>).data.map((u) => u.id)).toEqual([
      user.id,
    ]);

    const updated = await http(t)
      .put(`/api/users/${user.id}`)
      .set(bearer(admin))
      .send({ name: 'Operador editado' })
      .expect(200);
    expect((updated.body as UserBody).name).toBe('Operador editado');

    await http(t)
      .delete(`/api/users/${user.id}`)
      .set(bearer(admin))
      .expect(200);
    await http(t).get(`/api/users/${user.id}`).set(bearer(admin)).expect(404);

    await http(t)
      .patch(`/api/users/${user.id}/restore`)
      .set(bearer(admin))
      .expect(200);
    await http(t).get(`/api/users/${user.id}`).set(bearer(admin)).expect(200);
  });

  it('filtra por bloqueados y no bloqueados (blocked=true / blocked=false)', async () => {
    const userRole = await findRole(t, admin, 'USER');
    const create = async (blocked: boolean) =>
      (
        await http(t)
          .post('/api/users')
          .set(bearer(admin))
          .send({ ...newSignup(), blocked, role: { id: userRole.id } })
          .expect(201)
      ).body as UserBody;
    const active = await create(false);
    const blocked = await create(true);

    const list = async (value: string) =>
      (
        (
          await http(t)
            .get('/api/users')
            .query({ blocked: value })
            .set(bearer(admin))
        ).body as Page<UserBody>
      ).data.map((u) => u.id);

    expect(await list('true')).toEqual([blocked.id]);
    expect(await list('false')).toContain(active.id);
    expect(await list('false')).not.toContain(blocked.id);
  });

  it('crear un usuario con un username duplicado devuelve 409', async () => {
    const userRole = await findRole(t, admin, 'USER');
    const data = newSignup();
    const body = { ...data, blocked: false, role: { id: userRole.id } };

    await http(t).post('/api/users').set(bearer(admin)).send(body).expect(201);
    await http(t)
      .post('/api/users')
      .set(bearer(admin))
      .send({ ...body, email: `otro_${data.email}` })
      .expect(409);
  });

  it('valida los filtros y el orden de los listados', async () => {
    await http(t)
      .get('/api/users')
      .query({ sort: 'password,asc' })
      .set(bearer(admin))
      .expect(400);
    await http(t)
      .get('/api/users')
      .query({ pageSize: 1000 })
      .set(bearer(admin))
      .expect(400);
  });
});
