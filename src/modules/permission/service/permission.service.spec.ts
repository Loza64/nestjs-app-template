import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Repository } from 'typeorm';
import { PermissionService } from './permission.service';
import { Permission } from '../domain/entity/permission.entity';

describe('PermissionService', () => {
  let findOne: jest.Mock<(...args: unknown[]) => Promise<unknown>>;
  let save: jest.Mock<(...args: unknown[]) => Promise<unknown>>;
  let execute: jest.Mock<() => Promise<unknown>>;
  let service: PermissionService;

  beforeEach(() => {
    findOne = jest.fn();
    save = jest.fn((data) => Promise.resolve(data));
    execute = jest.fn(() => Promise.resolve(undefined));
    const queryBuilder = {
      insert: () => queryBuilder,
      into: () => queryBuilder,
      values: () => queryBuilder,
      orIgnore: () => queryBuilder,
      execute,
    };
    service = new PermissionService({
      findOne,
      save,
      createQueryBuilder: () => queryBuilder,
    } as unknown as Repository<Permission>);
  });

  it('upsert inserta solo si el permiso no existe', async () => {
    findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 1, name: 'READ_USER' });

    await service.upsert({ name: 'READ_USER' });
    await service.upsert({ name: 'READ_USER' });

    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('update cambia el título y guarda', async () => {
    findOne.mockResolvedValue({ id: 1, name: 'READ_USER', title: null });

    const updated = await service.update({
      id: 1,
      data: { title: 'Ver usuarios' },
    });

    expect(updated).toEqual({
      id: 1,
      name: 'READ_USER',
      title: 'Ver usuarios',
    });
  });

  it('devuelve 404 si el permiso no existe', async () => {
    findOne.mockResolvedValue(null);

    await expect(service.findOneBy({ filters: { id: 1 } })).rejects.toThrow(
      NotFoundException,
    );
  });
});
