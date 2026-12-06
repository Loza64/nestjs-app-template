import { describe, expect, it, jest } from '@jest/globals';
import { PermissionsSeeder } from './permissions.seeder';
import { PermissionService } from '../service/permission.service';
import { PERMISSIONS } from 'src/common/constants/permissions';

describe('PermissionsSeeder', () => {
  it('sincroniza todo el catálogo de permisos del código', async () => {
    const upsert = jest.fn<(data: { name: string }) => Promise<void>>(() =>
      Promise.resolve(),
    );
    const seeder = new PermissionsSeeder({
      upsert,
    } as unknown as PermissionService);

    await seeder.onApplicationBootstrap();

    expect(upsert.mock.calls.map(([data]) => data.name).sort()).toEqual(
      Object.values(PERMISSIONS).sort(),
    );
  });

  it('un permiso que falla no impide sembrar los demás', async () => {
    const upsert = jest.fn<(data: { name: string }) => Promise<void>>((data) =>
      data.name === PERMISSIONS.READ_USER
        ? Promise.reject(new Error('boom'))
        : Promise.resolve(),
    );
    const seeder = new PermissionsSeeder({
      upsert,
    } as unknown as PermissionService);

    await expect(seeder.onApplicationBootstrap()).resolves.toBeUndefined();
    expect(upsert).toHaveBeenCalledTimes(Object.values(PERMISSIONS).length);
  });
});
