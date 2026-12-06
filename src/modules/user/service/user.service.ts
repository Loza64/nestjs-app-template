import { AppException } from 'src/common/exceptions/app.exception';
import { Injectable } from '@nestjs/common';
import { ICrudService } from 'src/common/service/crud.service';
import { InjectRepository } from '@nestjs/typeorm';
import {
  FindOptionsOrder,
  FindOptionsRelations,
  FindOptionsWhere,
  Repository,
} from 'typeorm';
import { PaginationParser } from 'src/common/parser/pagination.parser';
import { paginate } from 'nestjs-typeorm-paginate';
import { CryptoService } from 'src/integrations/crypto/crypto.service';
import { User } from '../domain/entity/user.entity';
import { CreateUserDto, UpdateUserDto } from '../domain/dto/payload.dto';
import { UploadService } from 'src/modules/upload/service/upload.service';
import { RefreshTokenService } from 'src/modules/refresh_token/service/refresh_token.service';
import { Role } from 'src/modules/role/domain/entity/role.entity';
import { ROLES } from 'src/common/constants/roles';

@Injectable()
export class UserService implements ICrudService<
  User,
  CreateUserDto,
  UpdateUserDto
> {
  constructor(
    @InjectRepository(User) private readonly repo: Repository<User>,
    private readonly upload: UploadService,
    private readonly cryptoService: CryptoService,
    private readonly refreshTokens: RefreshTokenService,
  ) {}

  async create(data: CreateUserDto): Promise<User> {
    await this.ensureUnique(data.username, data.email);
    const role = await this.getAssignableRole(data.role.id);

    const { photo, ...rest } = data;
    const user = this.repo.create({
      ...rest,
      password: await this.cryptoService.encrypt(data.password),
      role,
    });
    if (photo)
      user.photo = await this.upload.resolve(photo.id, {
        resourceTypes: ['image'],
      });
    return this.repo.save(user);
  }

  async update({
    id,
    data,
    currentUserId,
  }: {
    id: number;
    data: UpdateUserDto;
    currentUserId?: number;
  }): Promise<User> {
    const user = await this.findOneBy({
      filters: { id },
      relations: { role: true, photo: true },
    });

    const roleChanged =
      data.role !== undefined && data.role.id !== user.role?.id;
    const blocking = data.blocked === true;

    if (id === currentUserId && (blocking || roleChanged))
      throw AppException.forbidden(
        'No puedes bloquearte ni cambiar tu propio rol.',
      );

    const username = data.username ?? user.username;
    const email = data.email ?? user.email;

    if (
      user.role?.name === ROLES.SUPER_ADMIN &&
      (blocking ||
        roleChanged ||
        username !== user.username ||
        email !== user.email)
    )
      throw AppException.conflict(
        'El super admin está protegido: no se puede bloquear ni cambiar su rol, usuario o email.',
      );

    await this.ensureUnique(username, email, id);

    const { photo, role, ...rest } = data;
    if (roleChanged && role) user.role = await this.getAssignableRole(role.id);
    if (photo && photo.id !== user.photo?.id)
      user.photo = await this.upload.resolve(photo.id, {
        resourceTypes: ['image'],
      });

    const justBlocked = blocking && !user.blocked;
    Object.assign(user, rest);
    const saved = await this.repo.save(user);
    if (justBlocked) await this.refreshTokens.revokeAllForUser(id);
    return saved;
  }

  async delete(id: number, currentUserId?: number): Promise<User> {
    const user = await this.findDeletable(id, currentUserId);
    await this.repo.remove(user);
    return user;
  }

  async softDelete(id: number, currentUserId?: number): Promise<User> {
    await this.findDeletable(id, currentUserId);
    await this.repo.softDelete(id);
    await this.refreshTokens.revokeAllForUser(id);
    return this.repo.findOneOrFail({ where: { id }, withDeleted: true });
  }

  async softRestore(id: number): Promise<User> {
    const user = await this.repo.findOne({ where: { id }, withDeleted: true });
    if (!user) throw AppException.notFound('Usuario no encontrado.');
    if (user.deletedAt) {
      await this.ensureUnique(user.username, user.email, id);
      await this.repo.restore(id);
    }
    return this.repo.findOneByOrFail({ id });
  }

  private async findDeletable(
    id: number,
    currentUserId?: number,
  ): Promise<User> {
    if (id === currentUserId)
      throw AppException.forbidden('No puedes eliminar tu propio usuario.');
    const user = await this.findOneBy({
      filters: { id },
      relations: { role: true },
    });
    if (user.role?.name === ROLES.SUPER_ADMIN)
      throw AppException.conflict(
        'El super admin está protegido y no se puede eliminar.',
      );
    return user;
  }

  private async ensureUnique(
    username: string,
    email: string,
    excludeId?: number,
  ): Promise<void> {
    const byEmail = await this.repo.findOne({ where: { email } });
    if (byEmail && byEmail.id !== excludeId)
      throw AppException.conflict('El email ya está en uso.');
    const byUsername = await this.repo.findOne({ where: { username } });
    if (byUsername && byUsername.id !== excludeId)
      throw AppException.conflict('El nombre de usuario ya está en uso.');
  }

  private async getAssignableRole(roleId: number): Promise<Role> {
    const role = await this.repo.manager.findOne(Role, {
      where: { id: roleId },
    });
    if (!role) throw AppException.notFound('Rol no encontrado.');
    if (!role.active) throw AppException.conflict('El rol está inactivo.');
    if (role.name === ROLES.SUPER_ADMIN)
      throw AppException.conflict(
        'El rol SuperAdmin no se puede asignar desde la API.',
      );
    return role;
  }

  async findOneBy(params: {
    filters: FindOptionsWhere<User> | FindOptionsWhere<User>[];
    relations?: FindOptionsRelations<User>;
  }): Promise<User> {
    const user = await this.repo.findOne({
      where: params.filters,
      relations: params.relations,
    });
    if (!user) throw AppException.notFound('Usuario no encontrado.');
    return user;
  }

  async findBy(params: {
    order?: FindOptionsOrder<User>;
    filters: FindOptionsWhere<User> | FindOptionsWhere<User>[];
    relations?: FindOptionsRelations<User>;
    page: number;
    size: number;
    withDeleted?: boolean;
  }): Promise<PaginationParser<User>> {
    const result = await paginate<User>(
      this.repo,
      { page: params.page, limit: params.size },
      {
        where: params.filters,
        relations: params.relations,
        order: params.order,
        withDeleted: params.withDeleted,
      },
    );
    return new PaginationParser(result);
  }

  async count(
    filters?: FindOptionsWhere<User> | FindOptionsWhere<User>[],
  ): Promise<number> {
    return this.repo.count({ where: filters });
  }
}
