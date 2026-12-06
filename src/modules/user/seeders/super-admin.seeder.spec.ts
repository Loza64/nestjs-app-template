import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { CryptoService } from 'src/integrations/crypto/crypto.service';
import { Role } from 'src/modules/role/domain/entity/role.entity';
import { RolesSeeder } from 'src/modules/role/seeders/RolesSeeder';
import { RefreshTokenService } from 'src/modules/refresh_token/service/refresh_token.service';
import { User } from '../domain/entity/user.entity';
import { SuperAdminSeeder } from './super-admin.seeder';

type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;

const ENV: Record<string, string> = {
  SUPER_ADMIN_EMAIL: ' Admin@Example.com ',
  SUPER_ADMIN_PASSWORD: 'Password123',
  SUPER_ADMIN_USERNAME: 'Admin',
};

describe('SuperAdminSeeder', () => {
  let userRepository: {
    findOne: AsyncMock;
    create: jest.Mock<(data: unknown) => unknown>;
    save: AsyncMock;
  };
  let roleRepository: {
    findOne: AsyncMock;
    save: AsyncMock;
    manager: { find: AsyncMock };
  };
  let rolesSeeder: { seed: AsyncMock };
  let crypto: { encrypt: AsyncMock; compare: AsyncMock };
  let refreshTokens: { revokeAllForUser: AsyncMock };
  let env: Record<string, string>;

  const seeder = () =>
    new SuperAdminSeeder(
      userRepository as unknown as Repository<User>,
      roleRepository as unknown as Repository<Role>,
      rolesSeeder as unknown as RolesSeeder,
      { get: (key: string) => env[key] } as unknown as ConfigService,
      crypto as unknown as CryptoService,
      refreshTokens as unknown as RefreshTokenService,
    );

  beforeEach(() => {
    env = { ...ENV };
    userRepository = {
      findOne: jest.fn(() => Promise.resolve(null)),
      create: jest.fn((data) => data),
      save: jest.fn((data) => Promise.resolve(data)),
    };
    roleRepository = {
      findOne: jest.fn(() =>
        Promise.resolve({ id: 1, name: 'SUPER_ADMIN', active: false }),
      ),
      save: jest.fn((data) => Promise.resolve(data)),
      manager: { find: jest.fn(() => Promise.resolve([{ id: 1 }, { id: 2 }])) },
    };
    rolesSeeder = { seed: jest.fn() };
    crypto = {
      encrypt: jest.fn(() => Promise.resolve('hashed')),
      compare: jest.fn(() => Promise.resolve(true)),
    };
    refreshTokens = { revokeAllForUser: jest.fn() };
  });

  it('activa el rol SUPER_ADMIN con todos los permisos y crea la cuenta normalizada', async () => {
    await seeder().onApplicationBootstrap();

    expect(roleRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        active: true,
        permissions: [{ id: 1 }, { id: 2 }],
      }),
    );
    expect(userRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'admin@example.com',
        username: 'admin',
        password: 'hashed',
        name: 'Super',
        surname: 'Admin',
      }),
    );
  });

  it('si la cuenta existe la reasigna, la desbloquea y sincroniza la contraseña', async () => {
    userRepository.findOne.mockResolvedValueOnce({
      id: 7,
      password: 'old',
      blocked: true,
      deletedAt: new Date(),
    });
    crypto.compare.mockResolvedValue(false);

    await seeder().onApplicationBootstrap();

    expect(userRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        blocked: false,
        deletedAt: null,
        password: 'hashed',
      }),
    );
    expect(refreshTokens.revokeAllForUser).toHaveBeenCalledWith(7);
  });

  it('no revoca sesiones si la contraseña no cambió', async () => {
    userRepository.findOne.mockResolvedValueOnce({ id: 7, password: 'hash' });

    await seeder().onApplicationBootstrap();

    expect(refreshTokens.revokeAllForUser).not.toHaveBeenCalled();
  });

  it('falla si el username ya lo usa otro usuario', async () => {
    userRepository.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 3 });

    await expect(seeder().onApplicationBootstrap()).rejects.toThrow(
      'SUPER_ADMIN_USERNAME',
    );
  });

  it('falla al arrancar si la configuración es inválida', async () => {
    env.SUPER_ADMIN_PASSWORD = 'debil';

    await expect(seeder().onApplicationBootstrap()).rejects.toThrow(
      'SUPER_ADMIN_PASSWORD',
    );
    expect(rolesSeeder.seed).not.toHaveBeenCalled();
  });
});
