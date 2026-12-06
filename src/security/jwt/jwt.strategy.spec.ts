import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { JwtStrategy } from './jwt.strategy';
import { AuthService } from 'src/modules/auth/services/auth.service';
import { User } from 'src/modules/user/domain/entity/user.entity';

const activeUser = (overrides: Partial<User> = {}) =>
  ({
    id: 1,
    deletedAt: null,
    blocked: false,
    role: { name: 'USER', active: true },
    ...overrides,
  }) as User;

describe('JwtStrategy.validate', () => {
  let profile: jest.Mock<(id: number) => Promise<User | null>>;
  let strategy: JwtStrategy;

  beforeEach(() => {
    profile = jest.fn();
    const config = {
      get: () => 'unit-test-secret',
    } as unknown as ConfigService;
    strategy = new JwtStrategy({ profile } as unknown as AuthService, config);
  });

  it('devuelve el usuario cuando la cuenta está activa', async () => {
    const user = activeUser();
    profile.mockResolvedValue(user);

    await expect(strategy.validate({ sub: 1 })).resolves.toBe(user);
    expect(profile).toHaveBeenCalledWith(1);
  });

  it.each([
    ['no existe', null],
    ['está eliminada', activeUser({ deletedAt: new Date() })],
  ])('responde 401 si la cuenta %s', async (_case, user) => {
    profile.mockResolvedValue(user);

    await expect(strategy.validate({ sub: 1 })).rejects.toMatchObject({
      statusCode: 401,
      message: 'Credenciales inválidas.',
    });
  });

  it.each([
    ['está bloqueada', activeUser({ blocked: true }), 'Usuario bloqueado.'],
    [
      'no tiene rol',
      activeUser({ role: null }),
      'El rol del usuario está inactivo.',
    ],
    [
      'tiene el rol desactivado',
      activeUser({ role: { name: 'USER', active: false } as User['role'] }),
      'El rol del usuario está inactivo.',
    ],
  ])('responde 403 si la cuenta %s', async (_case, user, message) => {
    profile.mockResolvedValue(user);

    await expect(strategy.validate({ sub: 1 })).rejects.toMatchObject({
      statusCode: 403,
      message: message,
    });
  });
});
