import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { createTestApp, TestApp } from '../support/test-app';
import {
  bearer,
  findRole,
  http,
  loginAsSuperAdmin,
  signup,
  UserBody,
} from '../support/api';

describe('Seguridad (integración)', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await createTestApp();
  });

  afterEach(async () => {
    await t.close();
  });

  it('el registro público asigna el rol USER, solo con permiso para subir archivos', async () => {
    const session = await signup(t);

    const profile = await http(t)
      .get('/api/auth/profile')
      .set(bearer(session.token))
      .expect(200);
    const role = (profile.body as UserBody).role;

    expect(role?.name).toBe('USER');
    expect(role?.permissions?.map((p) => p.name)).toEqual(['uploads.create']);

    await http(t).get('/api/users').set(bearer(session.token)).expect(403);
    await http(t).get('/api/roles').set(bearer(session.token)).expect(403);
    await http(t).get('/api/uploads').set(bearer(session.token)).expect(403);
  });

  it('los endpoints de autenticación limitan a 10 solicitudes por minuto', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const res = await http(t)
        .post('/api/auth/login')
        .send({ username: 'nobody_here', password: 'Password123' });
      statuses.push(res.status);
    }

    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  it('un usuario bloqueado pierde el acceso de inmediato', async () => {
    const admin = await loginAsSuperAdmin(t);
    const session = await signup(t);

    await http(t)
      .put(`/api/users/${session.data.id}`)
      .set(bearer(admin))
      .send({ blocked: true })
      .expect(200);

    await http(t)
      .get('/api/auth/profile')
      .set(bearer(session.token))
      .expect(403);
    await http(t)
      .post('/api/auth/login')
      .send({
        username: session.credentials.username,
        password: session.credentials.password,
      })
      .expect(403);
  });

  it('desactivar un rol corta el acceso de sus usuarios', async () => {
    const admin = await loginAsSuperAdmin(t);
    const session = await signup(t);
    const userRole = await findRole(t, admin, 'USER');

    await http(t)
      .put(`/api/roles/${userRole.id}`)
      .set(bearer(admin))
      .send({ active: false })
      .expect(200);

    await http(t)
      .get('/api/auth/profile')
      .set(bearer(session.token))
      .expect(403);
  });

  it('un administrador no puede modificarse ni eliminarse a sí mismo', async () => {
    const admin = await loginAsSuperAdmin(t);
    const me = (
      await http(t).get('/api/auth/profile').set(bearer(admin)).expect(200)
    ).body as UserBody;

    await http(t)
      .put(`/api/users/${me.id}`)
      .set(bearer(admin))
      .send({ blocked: true })
      .expect(403);
    await http(t).delete(`/api/users/${me.id}`).set(bearer(admin)).expect(403);
  });

  it('el estado de los circuit breakers es público', async () => {
    const res = await http(t).get('/api/health/circuit-breakers').expect(200);
    const names = (
      res.body as { data: { name: string; state: string }[] }
    ).data.map((b) => b.name);

    expect(names).toEqual(
      expect.arrayContaining(['cloudinary.upload', 'cloudinary.destroy']),
    );
  });
});
