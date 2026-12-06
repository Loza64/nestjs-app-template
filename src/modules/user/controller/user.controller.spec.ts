import { ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { UserController } from './user.controller';
import { UserService } from '../service/user.service';
import { User } from '../domain/entity/user.entity';

describe('UserController', () => {
  let service: Record<
    string,
    jest.Mock<(...args: unknown[]) => Promise<unknown>>
  >;
  let controller: UserController;
  const me = { id: 1 } as User;

  beforeEach(() => {
    service = {
      update: jest.fn(() =>
        Promise.resolve({ id: 2, role: null, photo: null }),
      ),
      softDelete: jest.fn(() =>
        Promise.resolve({ id: 2, role: null, photo: null }),
      ),
    };
    controller = new UserController(service as unknown as UserService);
  });

  it('un administrador no puede modificarse ni eliminarse a sí mismo', async () => {
    await expect(controller.update(1, { blocked: true }, me)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(controller.softDelete(1, me)).rejects.toThrow(
      ForbiddenException,
    );
    expect(service.update).not.toHaveBeenCalled();
    expect(service.softDelete).not.toHaveBeenCalled();
  });

  it('sí puede actuar sobre otros usuarios', async () => {
    await controller.update(2, { blocked: true }, me);
    await controller.softDelete(2, me);

    expect(service.update).toHaveBeenCalledWith({
      id: 2,
      data: { blocked: true },
    });
    expect(service.softDelete).toHaveBeenCalledWith(2);
  });
});
