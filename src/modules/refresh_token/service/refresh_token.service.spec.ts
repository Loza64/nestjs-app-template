import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createHash } from 'node:crypto';
import { Repository } from 'typeorm';
import { RefreshTokenService } from './refresh_token.service';
import { RefreshToken } from '../domain/entity/refresh_token.entitiy';
import { User } from 'src/modules/user/domain/entity/user.entity';

type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;
const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

describe('RefreshTokenService', () => {
  let repo: {
    create: jest.Mock<(data: unknown) => unknown>;
    save: AsyncMock;
    findOne: AsyncMock;
    update: AsyncMock;
  };
  let service: RefreshTokenService;
  const user = {
    id: 1,
    deletedAt: null,
    blocked: false,
    role: { active: true },
  } as User;

  const stored = (overrides: Partial<RefreshToken> = {}) =>
    ({
      token: 'hash',
      familyId: 'family-1',
      used: false,
      revoked: false,
      expiresAt: new Date(Date.now() + 60_000),
      user,
      ...overrides,
    }) as RefreshToken;

  beforeEach(() => {
    repo = {
      create: jest.fn((data) => data),
      save: jest.fn((data) => Promise.resolve(data)),
      findOne: jest.fn(),
      update: jest.fn(() => Promise.resolve({ affected: 1 })),
    };
    service = new RefreshTokenService(
      repo as unknown as Repository<RefreshToken>,
    );
  });

  it('emite un token aleatorio y guarda solo su hash, con 7 días de vida', async () => {
    const raw = await service.issue(user);

    const saved = repo.create.mock.calls[0][0] as RefreshToken;
    expect(saved.token).toBe(sha256(raw));
    expect(saved.token).not.toContain(raw);
    expect(saved.familyId).toEqual(expect.any(String));
    const ttlDays = (saved.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(ttlDays).toBeGreaterThan(6.9);
    expect(ttlDays).toBeLessThanOrEqual(7);
  });

  it('al rotar marca el token como usado y emite otro de la misma familia', async () => {
    const current = stored();
    repo.findOne.mockResolvedValue(current);

    const result = await service.rotate('raw-token');

    expect(repo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ where: { token: sha256('raw-token') } }),
    );
    expect(current.used).toBe(true);
    expect(result.user).toBe(user);
    const issued = repo.create.mock.calls[0][0] as RefreshToken;
    expect(issued.familyId).toBe('family-1');
  });

  it('rechaza un token desconocido', async () => {
    repo.findOne.mockResolvedValue(null);

    await expect(service.rotate('x')).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it.each([
    ['usado', { used: true }],
    ['revocado', { revoked: true }],
  ])(
    'un token %s indica reuso: revoca toda la familia',
    async (_case, overrides) => {
      repo.findOne.mockResolvedValue(stored(overrides));

      await expect(service.rotate('x')).rejects.toThrow(
        'Refresh token inválido.',
      );
      expect(repo.update).toHaveBeenCalledWith(
        { familyId: 'family-1' },
        { revoked: true },
      );
    },
  );

  it('rechaza un token vencido sin revocar la familia', async () => {
    repo.findOne.mockResolvedValue(
      stored({ expiresAt: new Date(Date.now() - 1) }),
    );

    await expect(service.rotate('x')).rejects.toThrow('expirado');
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('rechaza el refresh de una cuenta bloqueada', async () => {
    repo.findOne.mockResolvedValue(
      stored({ user: { ...user, blocked: true } }),
    );

    await expect(service.rotate('x')).rejects.toThrow('Usuario bloqueado.');
  });

  it('logout revoca la familia del token y no falla si el token no existe', async () => {
    repo.findOne.mockResolvedValueOnce(stored()).mockResolvedValueOnce(null);

    await service.revoke('x');
    await service.revoke('desconocido');

    expect(repo.update).toHaveBeenCalledTimes(1);
    expect(repo.update).toHaveBeenCalledWith(
      { familyId: 'family-1' },
      { revoked: true },
    );
  });
});
