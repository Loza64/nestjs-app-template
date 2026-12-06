import { NotFoundException } from '@nestjs/common';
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
  };
  let findBy: AsyncMock;
  let service: RoleService;

  beforeEach(() => {
    repo = {
      create: jest.fn((data) => data),
      save: jest.fn((data) => Promise.resolve(data)),
      findOne: jest.fn(),
      restore: jest.fn(),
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
    ).rejects.toThrow(NotFoundException);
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

    await expect(service.findOneBy({ filters: { id: 9 } })).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.softRestore(9)).rejects.toThrow(NotFoundException);
  });
});
