import { ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { DataSource, Repository } from 'typeorm';
import { UploadService } from './upload.service';
import { Upload } from '../domain/entity/upload.entity';
import { CloudinaryService } from 'src/integrations/cloudinary/cloudinary.service';

type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;

const entityMetadatas = [
  {
    tablePath: 'users',
    relations: [
      {
        inverseEntityMetadata: { target: Upload },
        isManyToMany: false,
        joinColumns: [{ databaseName: 'photo_id' }],
      },
      {
        inverseEntityMetadata: { target: class Role {} },
        isManyToMany: false,
        joinColumns: [{ databaseName: 'role_id' }],
      },
    ],
  },
  {
    tablePath: 'products',
    relations: [
      {
        inverseEntityMetadata: { target: Upload },
        isManyToMany: true,
        isOwning: true,
        junctionEntityMetadata: { tablePath: 'product_images' },
        inverseJoinColumns: [{ databaseName: 'upload_id' }],
        joinColumns: [{ databaseName: 'product_id' }],
      },
    ],
  },
];

describe('UploadService', () => {
  let repo: {
    findOne: AsyncMock;
    remove: AsyncMock;
    createQueryBuilder: jest.Mock<() => unknown>;
  };
  let query: jest.Mock<(sql: string, params?: unknown[]) => Promise<unknown[]>>;
  let destroy: AsyncMock;
  let service: UploadService;

  beforeEach(() => {
    repo = {
      findOne: jest.fn(),
      remove: jest.fn((entity) => Promise.resolve(entity)),
      createQueryBuilder: jest.fn(),
    };
    query = jest.fn(() => Promise.resolve([]));
    destroy = jest.fn(() => Promise.resolve({ result: 'ok' }));
    service = new UploadService(
      repo as unknown as Repository<Upload>,
      { destroy } as unknown as CloudinaryService,
      {
        entityMetadatas,
        query,
        driver: { escape: (name: string) => `"${name}"` },
      } as unknown as DataSource,
    );
  });

  describe('resolve', () => {
    const image = { id: 5, resourceType: 'image', owner: { id: 1 } };

    it('devuelve el archivo si cumple las reglas (y no lo bloquea para otras entidades)', async () => {
      repo.findOne.mockResolvedValue({ ...image });

      await expect(
        service.resolve(5, { ownerId: 1, resourceTypes: ['image'] }),
      ).resolves.toEqual(expect.objectContaining({ id: 5 }));
      await expect(service.resolve(5)).resolves.toEqual(
        expect.objectContaining({ id: 5 }),
      );
    });

    it('rechaza un archivo de otro dueño en autoservicio', async () => {
      repo.findOne.mockResolvedValue({ ...image });

      await expect(service.resolve(5, { ownerId: 2 })).rejects.toThrow(
        'hayas subido tú',
      );
    });

    it('rechaza un tipo no permitido', async () => {
      repo.findOne.mockResolvedValue({ ...image, resourceType: 'raw' });

      await expect(
        service.resolve(5, { resourceTypes: ['image'] }),
      ).rejects.toThrow('debe ser de tipo');
    });

    it('rechaza un id inexistente', async () => {
      repo.findOne.mockResolvedValue(null);

      await expect(service.resolve(5)).rejects.toThrow('not found');
    });
  });

  describe('referencias', () => {
    it('detecta todas las tablas que apuntan a uploads, incluidas las intermedias', async () => {
      await service.isInUse(5);

      const sqls = query.mock.calls.map(([sql]) => sql);
      expect(sqls).toEqual([
        'SELECT 1 FROM "users" WHERE "photo_id" = $1 LIMIT 1',
        'SELECT 1 FROM "product_images" WHERE "upload_id" = $1 LIMIT 1',
      ]);
    });

    it('isInUse es true si alguna entidad lo referencia', async () => {
      query
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ '?column?': 1 }]);

      await expect(service.isInUse(5)).resolves.toBe(true);
    });

    it('findOrphans excluye los archivos referenciados por cualquier relación', async () => {
      const andWhere = jest.fn<(sql: string) => unknown>();
      const qb = {
        where: () => qb,
        andWhere: (sql: string) => {
          andWhere(sql);
          return qb;
        },
        getMany: () => Promise.resolve([]),
      };
      repo.createQueryBuilder.mockReturnValue(qb);

      await service.findOrphans(new Date());

      expect(andWhere.mock.calls.map(([sql]) => sql)).toEqual([
        'NOT EXISTS (SELECT 1 FROM "users" r0 WHERE r0."photo_id" = upload.id)',
        'NOT EXISTS (SELECT 1 FROM "product_images" r1 WHERE r1."upload_id" = upload.id)',
      ]);
    });
  });

  describe('deleteFile', () => {
    it('no elimina un archivo en uso', async () => {
      repo.findOne.mockResolvedValue({ id: 5, publicId: 'x' });
      query.mockResolvedValue([{ '?column?': 1 }]);

      await expect(service.deleteFile(5)).rejects.toThrow(ConflictException);
      expect(destroy).not.toHaveBeenCalled();
      expect(repo.remove).not.toHaveBeenCalled();
    });

    it('elimina de Cloudinary y de la base un archivo sin uso', async () => {
      repo.findOne.mockResolvedValue({ id: 5, publicId: 'x' });

      await service.deleteFile(5);

      expect(destroy).toHaveBeenCalledWith('x');
      expect(repo.remove).toHaveBeenCalled();
    });
  });
});
