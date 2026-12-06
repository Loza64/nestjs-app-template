import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Repository } from 'typeorm';
import { RoleService } from './role.service';
import { Role } from '../domain/entity/role.entity';
import { PermissionService } from 'src/modules/permission/service/permission.service';

type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;

describe('RoleService', () => {
  let repo: {
    create: jest.Mock<(data: unknown) => unknown>;
    save: AsyncMock;
    findOne: AsyncMock;
    restore: AsyncMock;
    softDelete: AsyncMock;
    findOneOrFail: AsyncMock;
    manager: { count: AsyncMock };
  };
  let findBy: AsyncMock;
  let service: RoleService;

  beforeEach(() => {
    repo = {
      create: jest.fn((data) => data),
      save: jest.fn((data) => Promise.resolve(data)),
      findOne: jest.fn(),
      restore: jest.fn(),
      softDelete: jest.fn(),
      findOneOrFail: jest.fn(),
      manager: { count: jest.fn(() => Promise.resolve(0)) },
    };
    findBy = jest.fn();
    service = new RoleService(
      repo as unknown as Repository<Role>,
      { findBy } as unknown as PermissionService,
    );
  });

  it('crea el rol con los permisos indicados', async () => {
    findBy.mockResolvedValue({ data: [{ id: 1 }, { id: 2 }] });

    const role = await service.create({
      name: 'SUPPORT',
      active: true,
      permissions: [{ id: 1 }, { id: 2 }],
    });

    expect(role.permissions).toEqual([{ id: 1 }, { id: 2 }]);
  });

  it('no consulta permisos si el rol se crea sin ellos', async () => {
    await service.create({ name: 'EMPTY', active: true });

    expect(findBy).not.toHaveBeenCalled();
  });

  it('falla si algún permiso no existe', async () => {
    findBy.mockResolvedValue({ data: [{ id: 1 }] });

    await expect(
      service.create({
        name: 'X',
        active: true,
        permissions: [{ id: 1 }, { id: 99 }],
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('al actualizar sin permissions conserva los actuales', async () => {
    const existing = { id: 1, name: 'A', permissions: [{ id: 5 }] } as Role;
    repo.findOne.mockResolvedValue(existing);

    const updated = await service.update({ id: 1, data: { name: 'B' } });

    expect(updated.name).toBe('B');
    expect(updated.permissions).toEqual([{ id: 5 }]);
    expect(findBy).not.toHaveBeenCalled();
  });

  it('al actualizar con permissions [] los quita todos', async () => {
    repo.findOne.mockResolvedValue({ id: 1, permissions: [{ id: 5 }] });

    const updated = await service.update({ id: 1, data: { permissions: [] } });

    expect(updated.permissions).toEqual([]);
  });

  it('devuelve 404 al consultar o restaurar un rol inexistente', async () => {
    repo.findOne.mockResolvedValue(null);
    repo.restore.mockResolvedValue({ affected: 0 });

    await expect(
      service.findOneBy({ filters: { id: 9 } }),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.softRestore(9)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('el rol SUPER_ADMIN no se puede modificar, eliminar ni cambiar de permisos', async () => {
    repo.findOne.mockResolvedValue({
      id: 1,
      name: 'SUPER_ADMIN',
      permissions: [],
    });

    await expect(
      service.update({ id: 1, data: { active: false } }),
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.softDelete(1)).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(service.setPermissions(1, [])).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('el nombre SUPER_ADMIN está reservado', async () => {
    await expect(
      service.create({ name: 'super_admin', active: true }),
    ).rejects.toThrow('El nombre SuperAdmin está reservado.');
  });

  it('no permite nombres de rol duplicados', async () => {
    repo.findOne.mockResolvedValue({ id: 7, name: 'SUPPORT' });

    await expect(
      service.create({ name: 'SUPPORT', active: true }),
    ).rejects.toThrow('Ya existe un rol con ese nombre.');
  });

  it('los roles base no se renombran ni se eliminan', async () => {
    repo.findOne.mockResolvedValue({ id: 2, name: 'ADMIN', permissions: [] });

    await expect(
      service.update({ id: 2, data: { name: 'JEFES' } }),
    ).rejects.toThrow('es un rol base y no se puede renombrar');
    await expect(service.softDelete(2)).rejects.toThrow(
      'es un rol base y no se puede eliminar',
    );
  });

  it('no elimina un rol que tiene usuarios asignados', async () => {
    repo.findOne.mockResolvedValue({ id: 8, name: 'SUPPORT' });
    repo.manager.count.mockResolvedValue(3);

    await expect(service.softDelete(8)).rejects.toThrow(
      'No se puede eliminar un rol que tiene usuarios asignados.',
    );
    expect(repo.softDelete).not.toHaveBeenCalled();
  });

  it('setPermissions reemplaza la lista completa de permisos', async () => {
    repo.findOne.mockResolvedValue({
      id: 8,
      name: 'SUPPORT',
      permissions: [{ id: 5 }],
    });
    findBy.mockResolvedValue({ data: [{ id: 1 }, { id: 2 }] });

    const role = await service.setPermissions(8, [1, 2]);

    expect(role.permissions).toEqual([{ id: 1 }, { id: 2 }]);
  });
});
