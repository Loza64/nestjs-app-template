import { AppException } from 'src/common/exceptions/app.exception';
import { Injectable } from '@nestjs/common';
import { ICrudService } from 'src/common/service/crud.service';
import { Role } from '../domain/entity/role.entity';
import { InjectRepository } from '@nestjs/typeorm';
import {
  FindOptionsOrder,
  FindOptionsRelations,
  FindOptionsWhere,
  In,
  Repository,
} from 'typeorm';
import { Permission } from 'src/modules/permission/domain/entity/permission.entity';
import { PaginationParser } from 'src/common/parser/pagination.parser';
import { paginate } from 'nestjs-typeorm-paginate';
import { CreateRoleDto, UpdateRoleDto } from '../domain/dto/payload.dto';
import { PermissionService } from 'src/modules/permission/service/permission.service';
import { User } from 'src/modules/user/domain/entity/user.entity';
import { BASE_ROLES, ROLES } from 'src/common/constants/roles';

@Injectable()
export class RoleService implements ICrudService<
  Role,
  CreateRoleDto,
  UpdateRoleDto
> {
  constructor(
    @InjectRepository(Role)
    private readonly repo: Repository<Role>,
    private readonly permissionService: PermissionService,
  ) {}

  private async resolvePermissions(ids: number[]): Promise<Permission[]> {
    if (!ids.length) return [];
    const permissionPage = await this.permissionService.findBy({
      filters: { id: In(ids) },
      page: 1,
      size: ids.length,
    });
    const found = new Set(permissionPage.data.map((p) => p.id));
    const missing = [...new Set(ids)].filter((id) => !found.has(id));
    if (missing.length)
      throw AppException.notFound(
        `Permisos inexistentes: ${missing.join(', ')}`,
      );
    return permissionPage.data;
  }

  async create(data: CreateRoleDto): Promise<Role> {
    const name = data.name.trim();
    this.ensureNotReservedName(name);
    await this.ensureUniqueName(name);

    const permissions = await this.resolvePermissions(
      data.permissions?.map((p) => p.id) ?? [],
    );
    const role = this.repo.create({
      name,
      active: data.active ?? true,
      permissions,
    });
    return this.repo.save(role);
  }

  async update({
    id,
    data,
  }: {
    id: number;
    data: UpdateRoleDto;
  }): Promise<Role> {
    const role = await this.findOneBy({
      filters: { id },
      relations: { permissions: true },
    });
    this.ensureNotProtected(role);

    if (data.name !== undefined) {
      const name = data.name.trim();
      this.ensureNotReservedName(name);
      if (BASE_ROLES.includes(role.name ?? '') && name !== role.name)
        throw AppException.conflict(
          `El rol ${role.name} es un rol base y no se puede renombrar.`,
        );
      if (name !== role.name) await this.ensureUniqueName(name, id);
      role.name = name;
    }
    if (data.active !== undefined) role.active = data.active;
    if (data.permissions)
      role.permissions = await this.resolvePermissions(
        data.permissions.map((p) => p.id),
      );

    return this.repo.save(role);
  }

  async setPermissions(id: number, permissionIds: number[]): Promise<Role> {
    const role = await this.findOneBy({
      filters: { id },
      relations: { permissions: true },
    });
    this.ensureNotProtected(role);
    role.permissions = await this.resolvePermissions(permissionIds);
    return this.repo.save(role);
  }

  async delete(id: number): Promise<Role> {
    const role = await this.findOneBy({ filters: { id } });
    await this.ensureCanDelete(role);
    await this.repo.remove(role);
    return role;
  }

  async softDelete(id: number): Promise<Role> {
    const role = await this.findOneBy({ filters: { id } });
    await this.ensureCanDelete(role);
    await this.repo.softDelete(id);
    return this.repo.findOneOrFail({ where: { id }, withDeleted: true });
  }

  async softRestore(id: number): Promise<Role> {
    const role = await this.repo.findOne({ where: { id }, withDeleted: true });
    if (!role) throw AppException.notFound('Rol no encontrado.');
    if (role.deletedAt) {
      await this.ensureUniqueName(
        role.name ?? '',
        id,
        'Ya existe un rol activo con ese nombre.',
      );
      await this.repo.restore(id);
    }
    return this.repo.findOneByOrFail({ id });
  }

  private ensureNotProtected(role: Role): void {
    if (role.name === ROLES.SUPER_ADMIN)
      throw AppException.conflict(
        'El rol SuperAdmin está protegido: siempre tiene todos los permisos y no se puede modificar.',
      );
  }

  private ensureNotReservedName(name: string): void {
    if (name.toUpperCase() === ROLES.SUPER_ADMIN)
      throw AppException.conflict('El nombre SuperAdmin está reservado.');
  }

  private async ensureUniqueName(
    name: string,
    excludeId?: number,
    message = 'Ya existe un rol con ese nombre.',
  ): Promise<void> {
    const existing = await this.repo.findOne({ where: { name } });
    if (existing && existing.id !== excludeId)
      throw AppException.conflict(message);
  }

  private async ensureCanDelete(role: Role): Promise<void> {
    this.ensureNotProtected(role);
    if (BASE_ROLES.includes(role.name ?? ''))
      throw AppException.conflict(
        `El rol ${role.name} es un rol base y no se puede eliminar.`,
      );
    const users = await this.repo.manager.count(User, {
      where: { role: { id: role.id } },
    });
    if (users > 0)
      throw AppException.conflict(
        'No se puede eliminar un rol que tiene usuarios asignados.',
      );
  }

  async findOneBy(params: {
    filters: FindOptionsWhere<Role> | FindOptionsWhere<Role>[];
    relations?: FindOptionsRelations<Role>;
  }): Promise<Role> {
    const role = await this.repo.findOne({
      where: params.filters,
      relations: params.relations,
    });
    if (!role) throw AppException.notFound('Rol no encontrado.');
    return role;
  }

  async findBy(params: {
    order?: FindOptionsOrder<Role>;
    filters: FindOptionsWhere<Role> | FindOptionsWhere<Role>[];
    relations?: FindOptionsRelations<Role>;
    page: number;
    size: number;
    withDeleted?: boolean;
  }): Promise<PaginationParser<Role>> {
    const result = await paginate<Role>(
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
    filters?: FindOptionsWhere<Role> | FindOptionsWhere<Role>[],
  ): Promise<number> {
    return this.repo.count({ where: filters });
  }
}
