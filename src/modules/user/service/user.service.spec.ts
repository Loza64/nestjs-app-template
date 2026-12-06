import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Repository } from 'typeorm';
import { UserService } from './user.service';
import { User } from '../domain/entity/user.entity';
import { CreateUserDto } from '../domain/dto/payload.dto';
import { CryptoService } from 'src/integrations/crypto/crypto.service';
import { UploadService } from 'src/modules/upload/service/upload.service';
import { RefreshTokenService } from 'src/modules/refresh_token/service/refresh_token.service';

type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;

const USER_ROLE = { id: 3, name: 'USER', active: true };
const SUPER_ADMIN_ROLE = { id: 1, name: 'SUPER_ADMIN', active: true };

describe('UserService', () => {
  let repo: {
    findOne: AsyncMock;
    findOneOrFail: AsyncMock;
    findOneByOrFail: AsyncMock;
    create: jest.Mock<(data: unknown) => unknown>;
    save: AsyncMock;
    softDelete: AsyncMock;
    restore: AsyncMock;
    manager: { findOne: AsyncMock };
  };
  let uploads: { resolve: AsyncMock; deleteFile: AsyncMock };
  let refreshTokens: { revokeAllForUser: AsyncMock };
  let service: UserService;

  const newUser: CreateUserDto = {
    username: 'operador',
    name: 'Op',
    surname: 'Erador',
    email: 'op@example.com',
    password: 'Password123',
    blocked: false,
    role: { id: 3 },
  };

  beforeEach(() => {
    repo = {
      findOne: jest.fn(() => Promise.resolve(null)),
      findOneOrFail: jest.fn(),
      findOneByOrFail: jest.fn(),
      create: jest.fn((data) => data),
      save: jest.fn((data) => Promise.resolve({ id: 10, ...(data as object) })),
      softDelete: jest.fn(),
      restore: jest.fn(),
      manager: { findOne: jest.fn(() => Promise.resolve(USER_ROLE)) },
    };
    uploads = { resolve: jest.fn(), deleteFile: jest.fn() };
    refreshTokens = { revokeAllForUser: jest.fn() };
    const crypto = { encrypt: jest.fn(() => Promise.resolve('hashed')) };
    service = new UserService(
      repo as unknown as Repository<User>,
      uploads as unknown as UploadService,
      crypto as unknown as CryptoService,
      refreshTokens as unknown as RefreshTokenService,
    );
  });

  const existing = (overrides: Partial<User> = {}) =>
    ({
      id: 5,
      username: 'ana',
      email: 'ana@example.com',
      blocked: false,
      role: USER_ROLE,
      photo: null,
      ...overrides,
    }) as unknown as User;

  describe('create', () => {
    it('guarda la contraseña hasheada, nunca en texto plano', async () => {
      await service.create(newUser);

      expect((repo.save.mock.calls[0][0] as User).password).toBe('hashed');
    });

    it('distingue email y username duplicados', async () => {
      repo.findOne.mockResolvedValueOnce({ id: 1 });
      await expect(service.create(newUser)).rejects.toThrow(
        'El email ya está en uso.',
      );

      repo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 1 });
      await expect(service.create(newUser)).rejects.toThrow(
        'El nombre de usuario ya está en uso.',
      );
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('no permite asignar el rol SUPER_ADMIN ni un rol inactivo', async () => {
      repo.manager.findOne.mockResolvedValueOnce(SUPER_ADMIN_ROLE);
      await expect(service.create(newUser)).rejects.toThrow(
        'El rol SuperAdmin no se puede asignar desde la API.',
      );

      repo.manager.findOne.mockResolvedValueOnce({
        ...USER_ROLE,
        active: false,
      });
      await expect(service.create(newUser)).rejects.toThrow(
        'El rol está inactivo.',
      );
    });

    it('asocia cualquier imagen de la librería, sin exigir que la haya subido el propio usuario', async () => {
      uploads.resolve.mockResolvedValue({ id: 7 });

      const user = await service.create({ ...newUser, photo: { id: 7 } });

      expect(uploads.resolve).toHaveBeenCalledWith(7, {
        resourceTypes: ['image'],
      });
      expect(user.photo).toEqual({ id: 7 });
    });
  });

  describe('update', () => {
    it('al cambiar la foto asocia la nueva y no borra la anterior (puede estar en uso en otro lado)', async () => {
      repo.findOne.mockResolvedValueOnce(
        existing({ photo: { id: 5 } as User['photo'] }),
      );
      uploads.resolve.mockResolvedValue({ id: 6 });

      const user = await service.update({ id: 5, data: { photo: { id: 6 } } });

      expect(user.photo).toEqual({ id: 6 });
      expect(uploads.deleteFile).not.toHaveBeenCalled();
    });

    it('nadie puede bloquearse ni cambiarse el rol a sí mismo', async () => {
      repo.findOne.mockResolvedValue(existing());

      await expect(
        service.update({ id: 5, data: { blocked: true }, currentUserId: 5 }),
      ).rejects.toMatchObject({ statusCode: 403 });
      await expect(
        service.update({ id: 5, data: { role: { id: 4 } }, currentUserId: 5 }),
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    it('sí puede editar sus propios datos', async () => {
      repo.findOne.mockResolvedValueOnce(existing());

      const user = await service.update({
        id: 5,
        data: { name: 'Ana María' },
        currentUserId: 5,
      });

      expect(user.name).toBe('Ana María');
    });

    it('el super admin no se puede bloquear ni cambiar de rol, usuario o email', async () => {
      repo.findOne.mockResolvedValue(
        existing({ role: SUPER_ADMIN_ROLE as User['role'] }),
      );

      for (const data of [
        { blocked: true },
        { role: { id: 3 } },
        { username: 'otro' },
        { email: 'otro@example.com' },
      ])
        await expect(service.update({ id: 5, data })).rejects.toMatchObject({
          statusCode: 409,
        });
    });

    it('al bloquear a alguien cierra todas sus sesiones', async () => {
      repo.findOne.mockResolvedValueOnce(existing());

      await service.update({ id: 5, data: { blocked: true } });

      expect(refreshTokens.revokeAllForUser).toHaveBeenCalledWith(5);
    });

    it('devuelve 404 si el usuario no existe', async () => {
      await expect(service.update({ id: 9, data: {} })).rejects.toMatchObject({
        statusCode: 404,
      });
    });
  });

  describe('softDelete', () => {
    it('nadie puede eliminarse a sí mismo', async () => {
      await expect(service.softDelete(5, 5)).rejects.toMatchObject({
        statusCode: 403,
      });
    });

    it('el super admin no se puede eliminar', async () => {
      repo.findOne.mockResolvedValueOnce(
        existing({ role: SUPER_ADMIN_ROLE as User['role'] }),
      );

      await expect(service.softDelete(5, 1)).rejects.toMatchObject({
        statusCode: 409,
      });
      expect(repo.softDelete).not.toHaveBeenCalled();
    });

    it('elimina y cierra todas sus sesiones', async () => {
      repo.findOne.mockResolvedValueOnce(existing());

      await service.softDelete(5, 1);

      expect(repo.softDelete).toHaveBeenCalledWith(5);
      expect(refreshTokens.revokeAllForUser).toHaveBeenCalledWith(5);
    });
  });

  describe('softRestore', () => {
    it('restaurar un usuario inexistente devuelve 404', async () => {
      await expect(service.softRestore(9)).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    it('no restaura si otro usuario activo ya usa su email', async () => {
      repo.findOne
        .mockResolvedValueOnce(existing({ deletedAt: new Date() }))
        .mockResolvedValueOnce({ id: 8 });

      await expect(service.softRestore(5)).rejects.toThrow(
        'El email ya está en uso.',
      );
      expect(repo.restore).not.toHaveBeenCalled();
    });
  });
});
