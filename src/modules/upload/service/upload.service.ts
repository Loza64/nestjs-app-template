import { AppException } from 'src/common/exceptions/app.exception';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { CloudinaryService } from 'src/integrations/cloudinary/cloudinary.service';
import { paginate } from 'nestjs-typeorm-paginate';
import { PaginationParser } from 'src/common/parser/pagination.parser';
import { Upload } from '../domain/entity/upload.entity';
import { computeBlurhash } from '../domain/placeholders';
import 'multer';

export type UploadResourceType = 'image' | 'video' | 'raw';

export interface ResolveUploadOptions {
  ownerId?: number;
  resourceTypes?: UploadResourceType[];
}

interface UploadReference {
  table: string;
  column: string;
}

@Injectable()
export class UploadService {
  private readonly folder = 'nestjs-app-template';

  constructor(
    @InjectRepository(Upload)
    private readonly uploadRepo: Repository<Upload>,
    private readonly mediaService: CloudinaryService,
    private readonly dataSource: DataSource,
  ) {}

  private references?: UploadReference[];

  private getResourceType(mimetype: string): 'image' | 'video' | 'raw' {
    if (mimetype.startsWith('video/')) return 'video';
    if (mimetype === 'application/pdf') return 'raw';
    return 'image';
  }

  async uploadFile(
    file: Express.Multer.File,
    tags: string[],
    ownerId?: number,
  ): Promise<Upload> {
    const resource_type = this.getResourceType(file.mimetype);
    const isImage = resource_type === 'image';
    const blurhash = isImage ? await computeBlurhash(file.buffer) : null;

    const result = await this.mediaService.upload(file.buffer, {
      folder: this.folder,
      tags,
      resource_type,
      phash: true,
      use_filename: true,
      unique_filename: true,
      overwrite: false,
      ...(isImage && {
        colors: true,
        faces: true,
        eager: [{ width: 400, height: 400, crop: 'fill', gravity: 'auto' }],
      }),
    });

    const upload = this.uploadRepo.create({
      owner: ownerId ? { id: ownerId } : null,
      blurhash,
      publicId: result.public_id,
      url: result.url,
      secureUrl: result.secure_url,
      resourceType: result.resource_type,
      format: result.format,
      originalFilename: file.originalname,
      width: result.width ?? null,
      height: result.height ?? null,
      bytes: result.bytes ?? null,
      tags: result.tags ?? null,
      placeholder: result.placeholder ?? false,
      phash: result.phash ?? null,
      colors: (result.colors as string[][] | null) ?? null,
      faces: result.faces ?? null,
      predominant: result.predominant ?? null,
      eager:
        result.eager?.map((e) => ({
          url: e.url,
          secureUrl: e.secure_url,
          width: e.width,
          height: e.height,
        })) ?? null,
    });
    return this.uploadRepo.save(upload);
  }

  uploadManyFiles(
    files: Express.Multer.File[],
    tags: string[],
    ownerId?: number,
  ): Promise<Upload[]> {
    return Promise.all(
      files.map((file) => this.uploadFile(file, tags, ownerId)),
    );
  }

  async deleteFile(id: number): Promise<Upload> {
    if (!id) throw AppException.badRequest('El id del archivo es obligatorio.');

    const upload = await this.uploadRepo.findOne({ where: { id } });
    if (!upload)
      throw AppException.notFound(`No existe el archivo con id ${id}.`);

    if (await this.isInUse(id))
      throw AppException.conflict(
        'El archivo está en uso. Quítalo de las entidades que lo usan antes de eliminarlo.',
      );

    await this.mediaService.destroy(upload.publicId);
    return this.uploadRepo.remove(upload);
  }

  async findById(id: number): Promise<Upload> {
    const upload = await this.uploadRepo.findOne({
      where: { id },
      relations: { owner: true },
    });
    if (!upload)
      throw AppException.notFound(`No existe el archivo con id ${id}.`);
    return upload;
  }

  async resolve(
    id: number,
    options: ResolveUploadOptions = {},
  ): Promise<Upload> {
    const upload = await this.uploadRepo.findOne({
      where: { id },
      relations: { owner: true },
    });
    if (!upload)
      throw AppException.notFound(`No existe el archivo con id ${id}.`);

    if (options.ownerId !== undefined && upload.owner?.id !== options.ownerId)
      throw AppException.forbidden(
        'Solo puedes usar archivos que hayas subido tú.',
      );

    if (
      options.resourceTypes &&
      !options.resourceTypes.includes(upload.resourceType as UploadResourceType)
    )
      throw AppException.badRequest(
        `El archivo debe ser de tipo: ${options.resourceTypes.join(', ')}.`,
      );

    return upload;
  }

  async isInUse(id: number): Promise<boolean> {
    for (const ref of this.getReferences()) {
      const rows: unknown[] = await this.dataSource.query(
        `SELECT 1 FROM ${this.quote(ref.table)} WHERE ${this.quote(ref.column)} = $1 LIMIT 1`,
        [id],
      );
      if (rows.length) return true;
    }
    return false;
  }

  findOrphans(olderThan: Date): Promise<Upload[]> {
    const query = this.uploadRepo
      .createQueryBuilder('upload')
      .where('upload.createdAt < :olderThan', { olderThan });

    this.getReferences().forEach((ref, index) => {
      query.andWhere(
        `NOT EXISTS (SELECT 1 FROM ${this.quote(ref.table)} r${index} WHERE r${index}.${this.quote(ref.column)} = upload.id)`,
      );
    });

    return query.getMany();
  }

  private getReferences(): UploadReference[] {
    if (this.references) return this.references;

    const references: UploadReference[] = [];
    for (const meta of this.dataSource.entityMetadatas) {
      for (const relation of meta.relations) {
        if (relation.inverseEntityMetadata.target !== Upload) continue;

        if (
          relation.isManyToMany &&
          relation.isOwning &&
          relation.junctionEntityMetadata
        ) {
          for (const column of relation.inverseJoinColumns)
            references.push({
              table: relation.junctionEntityMetadata.tablePath,
              column: column.databaseName,
            });
        } else if (relation.joinColumns.length) {
          for (const column of relation.joinColumns)
            references.push({
              table: meta.tablePath,
              column: column.databaseName,
            });
        }
      }
    }

    this.references = references;
    return references;
  }

  private quote(identifier: string): string {
    return identifier
      .split('.')
      .map((part) => this.dataSource.driver.escape(part))
      .join('.');
  }

  async findBy(params: {
    page: number;
    size: number;
  }): Promise<PaginationParser<Upload>> {
    const result = await paginate<Upload>(
      this.uploadRepo,
      { page: params.page, limit: params.size },
      { order: { createdAt: 'DESC', id: 'DESC' } },
    );
    return new PaginationParser<Upload>(result);
  }
}
