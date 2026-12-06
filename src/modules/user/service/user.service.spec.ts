import { ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Repository } from 'typeorm';
import { UserService } from './user.service';
import { User } from '../domain/entity/user.entity';
import { CreateUserDto } from '../domain/dto/payload.dto';
import { CryptoService } from 'src/integrations/crypto/crypto.service';
import { UploadService } from 'src/modules/upload/service/upload.service';

type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;

describe('UserService', () => {
  let repo: {
    findOne: AsyncMock;
    create: jest.Mock<(data: unknown) => unknown>;
    save: AsyncMock;
    restore: AsyncMock;
  };
  let uploads: { resolve: AsyncMock; deleteFile: AsyncMock };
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
      findOne: jest.fn(),
      create: jest.fn((data) => data),
      save: jest.fn((data) => Promise.resolve({ id: 10, ...(data as object) })),
      restore: jest.fn(),
    };
    uploads = { resolve: jest.fn(), deleteFile: jest.fn() };
    const crypto = { encrypt: jest.fn(() => Promise.resolve('hashed')) };
    service = new UserService(
      repo as unknown as Repository<User>,
      uploads as unknown as UploadService,
      crypto as unknown as CryptoService,
    );
  });

  describe('create', () => {
    it('guarda la contraseña hasheada, nunca en texto plano', async () => {
      repo.findOne.mockResolvedValue(null);

      await service.create(newUser);

      expect((repo.save.mock.calls[0][0] as User).password).toBe('hashed');
    });

    it('rechaza username o email duplicados', async () => {
      repo.findOne.mockResolvedValue({ id: 1 });

      await expect(service.create(newUser)).rejects.toThrow(ConflictException);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('asocia cualquier imagen de la librería, sin exigir que la haya subido el propio usuario', async () => {
      repo.findOne.mockResolvedValue(null);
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
      repo.findOne.mockResolvedValue({ id: 1, photo: { id: 5 } });
      uploads.resolve.mockResolvedValue({ id: 6 });

      const user = await service.update({ id: 1, data: { photo: { id: 6 } } });

      expect(user.photo).toEqual({ id: 6 });
      expect(uploads.deleteFile).not.toHaveBeenCalled();
    });

    it('enviar la misma foto no la vuelve a validar', async () => {
      repo.findOne.mockResolvedValue({ id: 1, photo: { id: 5 } });

      await service.update({ id: 1, data: { photo: { id: 5 }, name: 'X' } });

      expect(uploads.resolve).not.toHaveBeenCalled();
    });

    it('devuelve 404 si el usuario no existe', async () => {
      repo.findOne.mockResolvedValue(null);

      await expect(service.update({ id: 9, data: {} })).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  it('restaurar un usuario inexistente devuelve 404', async () => {
    repo.restore.mockResolvedValue({ affected: 0 });

    await expect(service.softRestore(9)).rejects.toThrow(NotFoundException);
  });
});
