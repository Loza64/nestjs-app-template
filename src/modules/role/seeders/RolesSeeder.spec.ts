import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Repository } from 'typeorm';
import { RolesSeeder } from './RolesSeeder';
import { Role } from '../domain/entity/role.entity';

describe('RolesSeeder', () => {
  let find: jest.Mock<(...args: unknown[]) => Promise<{ name: string }[]>>;
  let values: jest.Mock<(rows: unknown) => unknown>;
  let query: jest.Mock<(sql: string, params: unknown[]) => Promise<unknown>>;
  let seeder: RolesSeeder;

  beforeEach(() => {
    find = jest.fn();
    query = jest.fn(() => Promise.resolve([]));
    const queryBuilder = {
      insert: () => queryBuilder,
      into: () => queryBuilder,
      values: (rows: unknown) => {
        values(rows);
        return queryBuilder;
      },
      orIgnore: () => queryBuilder,
      execute: () => Promise.resolve(undefined),
    };
    values = jest.fn();
    seeder = new RolesSeeder({
      find,
      createQueryBuilder: () => queryBuilder,
      manager: { query },
    } as unknown as Repository<Role>);
  });

  it('crea SUPER_ADMIN, ADMIN y USER en una base vacía', async () => {
    find.mockResolvedValue([]);

    await seeder.seed();

    expect(values).toHaveBeenCalledWith([
      { name: 'SUPER_ADMIN' },
      { name: 'ADMIN' },
      { name: 'USER' },
    ]);
  });

  it('al crear USER le da únicamente uploads.create', async () => {
    find.mockResolvedValue([{ name: 'SUPER_ADMIN' }, { name: 'ADMIN' }]);

    await seeder.seed();

    expect(values).toHaveBeenCalledWith([{ name: 'USER' }]);
    const grants = query.mock.calls.filter(([sql]) =>
      sql.includes('role_permissions'),
    );
    expect(grants).toHaveLength(1);
    expect(grants[0][1]).toEqual(['USER', ['uploads.create']]);
  });

  it('no toca nada si los roles ya existen (respeta cambios del administrador)', async () => {
    find.mockResolvedValue([
      { name: 'SUPER_ADMIN' },
      { name: 'ADMIN' },
      { name: 'USER' },
    ]);

    await seeder.seed();

    expect(values).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
  });
});
