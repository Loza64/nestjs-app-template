import { Test, TestingModule } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { AuthController } from './auth.controller';
import { AuthService } from '../services/auth.service';
import { User } from 'src/modules/user/domain/entity/user.entity';

describe('AuthController', () => {
  let controller: AuthController;
  let login: jest.Mock<(...args: unknown[]) => Promise<unknown>>;

  const user = {
    id: 1,
    username: 'ana',
    name: 'Ana',
    surname: 'Perez',
    email: 'ana@example.com',
    password: 'hash-que-no-debe-salir',
    blocked: false,
    role: null,
    photo: null,
  } as unknown as User;

  beforeEach(async () => {
    login = jest.fn();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: { login } }],
    })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('login responde tokens y el usuario sin la contraseña', async () => {
    login.mockResolvedValue({ token: 't', refreshToken: 'r', data: user });

    const res = await controller.login({ username: 'ana', password: 'x' });

    expect(res.token).toBe('t');
    expect(res.refreshToken).toBe('r');
    expect(res.data).toEqual(
      expect.objectContaining({ id: 1, username: 'ana' }),
    );
    expect(res.data).not.toHaveProperty('password');
  });

  it('el perfil se devuelve sin la contraseña', () => {
    expect(controller.profile(user)).not.toHaveProperty('password');
  });
});
