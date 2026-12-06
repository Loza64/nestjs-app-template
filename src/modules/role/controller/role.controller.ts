import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Param,
  Body,
  Query,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import BaseQuerys from 'src/common/dto/base-querys.dto';
import { FindOptionsWhere, IsNull, Not } from 'typeorm';
import { parseSearch, parseSort } from 'src/common/helpers/entities.parse';
import { RoleService } from '../service/role.service';
import { Role } from '../domain/entity/role.entity';
import { RoleResponseDto } from '../domain/dto/response.dto';
import { RoleMapper } from '../domain/mappers/role.mapper';
import {
  CreateRoleDto,
  SetRolePermissionsDto,
  UpdateRoleDto,
} from '../domain/dto/payload.dto';
import { PreAuthorized } from 'src/common/decorators/pre-authorized';
import { PERMISSIONS } from '../../../common/constants/permissions';

@Controller('roles')
export class RoleController {
  constructor(private readonly rolesService: RoleService) {}

  @Get()
  @PreAuthorized(PERMISSIONS.ROLES_READ)
  @HttpCode(HttpStatus.OK)
  async findAll(@Query() query: BaseQuerys) {
    const { page, pageSize: size, deleted, search, sort } = query;

    const baseFilter: FindOptionsWhere<Role> = {};
    baseFilter.deletedAt = deleted ? Not(IsNull()) : IsNull();

    const filters = parseSearch<Role>(search, ['name'], baseFilter);
    const order = parseSort<Role>({
      sort,
      forbiddenFields: ['permissions'],
      defaultSort: { id: 'ASC' },
    });

    const result = await this.rolesService.findBy({
      withDeleted: deleted,
      filters,
      order,
      relations: { permissions: true },
      page: page,
      size: size,
    });

    return RoleMapper.toPaginatedResponse(result);
  }

  @Get(':id')
  @PreAuthorized(PERMISSIONS.ROLES_READ)
  @HttpCode(HttpStatus.OK)
  async findOne(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<RoleResponseDto> {
    const role = await this.rolesService.findOneBy({
      filters: { id },
      relations: { permissions: true },
    });
    return RoleMapper.toResponse(role);
  }

  @Post()
  @PreAuthorized(PERMISSIONS.ROLES_MANAGE)
  async create(@Body() data: CreateRoleDto): Promise<RoleResponseDto> {
    const role = await this.rolesService.create(data);
    return RoleMapper.toResponse({
      ...role,
      permissions: role.permissions ?? [],
    });
  }

  @Put(':id')
  @PreAuthorized(PERMISSIONS.ROLES_MANAGE)
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateRoleDto,
  ): Promise<RoleResponseDto> {
    const role = await this.rolesService.update({ id, data });
    return RoleMapper.toResponse(role);
  }

  @Put(':id/permissions')
  @PreAuthorized(PERMISSIONS.ROLES_MANAGE)
  @HttpCode(HttpStatus.OK)
  async setPermissions(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: SetRolePermissionsDto,
  ): Promise<RoleResponseDto> {
    const role = await this.rolesService.setPermissions(id, data.permissionIds);
    return RoleMapper.toResponse(role);
  }

  @Delete(':id')
  @PreAuthorized(PERMISSIONS.ROLES_MANAGE)
  @HttpCode(HttpStatus.NO_CONTENT)
  async softDelete(@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.rolesService.softDelete(id);
  }

  @Patch(':id/restore')
  @PreAuthorized(PERMISSIONS.ROLES_MANAGE)
  @HttpCode(HttpStatus.NO_CONTENT)
  async restore(@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.rolesService.softRestore(id);
  }
}
