import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { User } from 'src/modules/user/domain/entity/user.entity';
import { CryptoService } from 'src/integrations/crypto/crypto.service';
import { RefreshTokenService } from 'src/modules/refresh_token/service/refresh_token.service';
import { UploadService } from 'src/modules/upload/service/upload.service';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('AuthService', () => {
  let service: AuthService;
  type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;
  type SyncMock = jest.Mock<(...args: unknown[]) => unknown>;

  let roleRepo: { findOneBy: AsyncMock };
  let userRepo: {
    findOne: AsyncMock;
    create: SyncMock;
    save: AsyncMock;
    manager: { getRepository: SyncMock; transaction: AsyncMock };
  };
  let crypto: { encrypt: AsyncMock; compare: AsyncMock };
  let uploads: { resolve: AsyncMock; deleteFile: AsyncMock };
  let manager: { save: AsyncMock };
  let revokeAllForUser: AsyncMock;

  beforeEach(async () => {
    revokeAllForUser = jest.fn<(...args: unknown[]) => Promise<unknown>>();
    roleRepo = {
      findOneBy: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
    };
    manager = {
      save: jest.fn<(...args: unknown[]) => Promise<unknown>>((data) =>
        Promise.resolve(data),
      ),
    };
    userRepo = {
      findOne: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      create: jest.fn<(...args: unknown[]) => unknown>((data) => data),
      save: jest.fn<(...args: unknown[]) => Promise<unknown>>((data) =>
        Promise.resolve(data),
      ),
      manager: {
        getRepository: jest.fn<(...args: unknown[]) => unknown>(() => roleRepo),
        transaction: jest.fn<(...args: unknown[]) => Promise<unknown>>((work) =>
          (work as (m: unknown) => Promise<unknown>)(manager),
        ),
      },
    };
    crypto = {
      encrypt: jest.fn<(...args: unknown[]) => Promise<unknown>>(() =>
        Promise.resolve('hashed'),
      ),
      compare: jest.fn<(...args: unknown[]) => Promise<unknown>>(() =>
        Promise.resolve(false),
      ),
    };
    uploads = {
      resolve: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      deleteFile: jest.fn<(...args: unknown[]) => Promise<unknown>>(() =>
        Promise.resolve(undefined),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: getRepositoryToken(User),
          useValue: userRepo,
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn(),
            verify: jest.fn(),
          },
        },
        {
          provide: CryptoService,
          useValue: crypto,
        },
        {
          provide: RefreshTokenService,
          useValue: {
            issue: jest.fn(),
            rotate: jest.fn(),
            revoke: jest.fn(),
            revokeAllForUser: revokeAllForUser,
          },
        },
        { provide: UploadService, useValue: uploads },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('signUp asigna el rol USER buscado por nombre, nunca un id fijo', async () => {
    userRepo.findOne.mockResolvedValue(null);
    roleRepo.findOneBy.mockResolvedValue({ id: 7, name: 'USER' });

    await service.signUp({
      username: 'ana',
      name: 'Ana',
      surname: 'Perez',
      email: 'ana@example.com',
      password: 'secreto123',
    });

    expect(roleRepo.findOneBy).toHaveBeenCalledWith({
      name: 'USER',
      active: true,
    });
    expect(userRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ role: { id: 7 } }),
    );
  });

  it('signUp falla si no existe el rol USER', async () => {
    userRepo.findOne.mockResolvedValue(null);
    roleRepo.findOneBy.mockResolvedValue(null);

    await expect(
      service.signUp({
        username: 'ana',
        name: 'Ana',
        surname: 'Perez',
        email: 'ana@example.com',
        password: 'secreto123',
      }),
    ).rejects.toThrow('falta el rol por defecto');
    expect(userRepo.create).not.toHaveBeenCalled();
  });

  it('login con usuario inexistente igual compara la contraseña', async () => {
    userRepo.findOne.mockResolvedValue(null);

    await expect(service.login('nadie', 'x')).rejects.toThrow(
      'Credenciales inválidas.',
    );
    expect(crypto.compare).toHaveBeenCalledTimes(1);
  });

  it('updateProfile asocia una imagen del propio usuario sin borrar la anterior', async () => {
    userRepo.findOne.mockResolvedValue({ id: 1, photo: { id: 10 } });
    uploads.resolve.mockResolvedValue({ id: 11 });

    const saved = await service.updateProfile(1, {
      name: 'Nuevo',
      photo: { id: 11 },
    });

    expect(uploads.resolve).toHaveBeenCalledWith(11, {
      ownerId: 1,
      resourceTypes: ['image'],
    });
    expect(saved).toEqual(
      expect.objectContaining({ name: 'Nuevo', photo: { id: 11 } }),
    );
    expect(uploads.deleteFile).not.toHaveBeenCalled();
  });

  it('updateProfile no guarda nada si la foto no es válida', async () => {
    userRepo.findOne.mockResolvedValue({ id: 1, photo: { id: 10 } });
    uploads.resolve.mockRejectedValue(
      new Error('Solo puedes usar archivos que hayas subido tú.'),
    );

    await expect(
      service.updateProfile(1, { photo: { id: 11 } }),
    ).rejects.toThrow('hayas subido tú');
    expect(userRepo.save).not.toHaveBeenCalled();
  });

  it('updateProfile con la misma foto no la vuelve a validar', async () => {
    userRepo.findOne.mockResolvedValue({ id: 1, photo: { id: 10 } });

    await service.updateProfile(1, { name: 'Solo nombre', photo: { id: 10 } });

    expect(uploads.resolve).not.toHaveBeenCalled();
  });

  it('updatePhoto valida y asigna solo la foto', async () => {
    userRepo.findOne.mockResolvedValue({ id: 1, name: 'Ana', photo: null });
    uploads.resolve.mockResolvedValue({ id: 12 });

    const saved = await service.updatePhoto(1, 12);

    expect(uploads.resolve).toHaveBeenCalledWith(12, {
      ownerId: 1,
      resourceTypes: ['image'],
    });
    expect(saved).toEqual(
      expect.objectContaining({ name: 'Ana', photo: { id: 12 } }),
    );
  });

  it('removePhoto deja la foto en null sin borrar el archivo', async () => {
    userRepo.findOne.mockResolvedValue({ id: 1, photo: { id: 10 } });

    const saved = await service.removePhoto(1);

    expect(saved).toEqual(expect.objectContaining({ photo: null }));
    expect(uploads.deleteFile).not.toHaveBeenCalled();
  });

  it('signUp rechaza username o email ya registrados', async () => {
    userRepo.findOne.mockResolvedValue({ id: 1 });

    await expect(
      service.signUp({
        username: 'ana',
        name: 'Ana',
        surname: 'Perez',
        email: 'ana@example.com',
        password: 'Secreto123',
      }),
    ).rejects.toThrow('ya está en uso');
    expect(userRepo.create).not.toHaveBeenCalled();
  });

  it('login con contraseña correcta rechaza una cuenta bloqueada', async () => {
    userRepo.findOne.mockResolvedValue({
      id: 1,
      password: 'hash',
      deletedAt: null,
      blocked: true,
      role: { active: true },
    });
    crypto.compare.mockResolvedValue(true);

    await expect(service.login('ana', 'secreto123')).rejects.toMatchObject({
      statusCode: 403,
      message: 'Usuario bloqueado.',
    });
  });

  it('login rechaza con 403 si el rol del usuario está inactivo', async () => {
    userRepo.findOne.mockResolvedValue({
      id: 1,
      password: 'hash',
      deletedAt: null,
      blocked: false,
      role: { active: false },
    });
    crypto.compare.mockResolvedValue(true);

    await expect(service.login('ana', 'secreto123')).rejects.toMatchObject({
      statusCode: 403,
      message: 'El rol del usuario está inactivo.',
    });
  });

  it('login con credenciales válidas emite token y refresh token', async () => {
    userRepo.findOne.mockResolvedValue({
      id: 1,
      password: 'hash',
      deletedAt: null,
      blocked: false,
      role: { active: true },
    });
    crypto.compare.mockResolvedValue(true);

    const session = await service.login('ana', 'secreto123');

    expect(crypto.compare).toHaveBeenCalledWith('secreto123', 'hash');
    expect(session.data).toEqual(expect.objectContaining({ id: 1 }));
  });

  const passwordChange = {
    currentPassword: 'Secreto123',
    newPassword: 'Nueva1234',
    confirmNewPassword: 'Nueva1234',
  };

  it('updatePassword rechaza si la contraseña actual no coincide', async () => {
    userRepo.findOne.mockResolvedValue({ id: 1, password: 'hash' });
    crypto.compare.mockResolvedValue(false);

    await expect(
      service.updatePassword(1, { ...passwordChange, currentPassword: 'mal' }),
    ).rejects.toThrow('incorrecta');
    expect(userRepo.save).not.toHaveBeenCalled();
  });

  it('updatePassword exige confirmación y una contraseña distinta de la actual', async () => {
    userRepo.findOne.mockResolvedValue({ id: 1, password: 'hash' });
    crypto.compare.mockResolvedValue(true);

    await expect(
      service.updatePassword(1, {
        ...passwordChange,
        confirmNewPassword: 'Otra1234',
      }),
    ).rejects.toThrow('no coincide');
    await expect(
      service.updatePassword(1, {
        currentPassword: 'Nueva1234',
        newPassword: 'Nueva1234',
        confirmNewPassword: 'Nueva1234',
      }),
    ).rejects.toThrow('distinta');
    expect(userRepo.save).not.toHaveBeenCalled();
  });

  it('updatePassword no aplica al super admin', async () => {
    userRepo.findOne.mockResolvedValue({
      id: 1,
      password: 'hash',
      role: { name: 'SUPER_ADMIN' },
    });

    await expect(service.updatePassword(1, passwordChange)).rejects.toThrow(
      'SUPER_ADMIN_PASSWORD',
    );
  });

  it('updatePassword guarda la nueva contraseña hasheada y cierra todas las sesiones', async () => {
    userRepo.findOne.mockResolvedValue({ id: 1, password: 'hash' });
    crypto.compare.mockResolvedValue(true);
    crypto.encrypt.mockResolvedValue('nuevo-hash');

    await service.updatePassword(1, passwordChange);

    expect(userRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ password: 'nuevo-hash' }),
    );
    expect(revokeAllForUser).toHaveBeenCalledWith(1);
  });

  it('updateProfile no deja cambiar usuario ni email del super admin', async () => {
    userRepo.findOne.mockResolvedValue({
      id: 1,
      username: 'root',
      email: 'root@example.com',
      role: { name: 'SUPER_ADMIN' },
    });

    await expect(
      service.updateProfile(1, { email: 'otro@example.com' }),
    ).rejects.toThrow('variables de entorno');
  });
});
