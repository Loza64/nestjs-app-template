import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Put,
  Query,
} from '@nestjs/common';
import { PermissionUpdateDto } from '../domain/dto/permision.update.dto';
import { PermissionMapper } from '../domain/mappers/permission.mapper';
import { PermissionResponseDto } from '../domain/dto/response.dto';
import { PermissionService } from '../service/permission.service';
import { PreAuthorized } from 'src/common/decorators/pre-authorized';
import { PERMISSIONS } from 'src/common/constants/permissions';
import BaseQuerys from 'src/common/dto/base-querys.dto';
import { parseSearch, parseSort } from 'src/common/helpers/entities.parse';
import { Permission } from '../domain/entity/permission.entity';

@Controller('/permissions')
export class PermissionController {
  constructor(private readonly service: PermissionService) {}

  @Get()
  @PreAuthorized(PERMISSIONS.PERMISSIONS_READ)
  @HttpCode(HttpStatus.OK)
  async findAll(@Query() query: BaseQuerys) {
    const { page, pageSize, search, sort } = query;
    const filters = parseSearch<Permission>(search, ['name', 'title'], {});
    const order = parseSort<Permission>({ sort, defaultSort: { name: 'ASC' } });
    const result = await this.service.findBy({
      page,
      size: pageSize,
      filters,
      order,
    });
    return PermissionMapper.toPaginatedResponse(result);
  }

  @Get(':id')
  @PreAuthorized(PERMISSIONS.PERMISSIONS_READ)
  @HttpCode(HttpStatus.OK)
  async getOne(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<PermissionResponseDto> {
    const permission = await this.service.findOneBy({ filters: { id } });
    return PermissionMapper.toResponse(permission);
  }

  @Put(':id')
  @PreAuthorized(PERMISSIONS.ROLES_MANAGE)
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: PermissionUpdateDto,
  ): Promise<PermissionResponseDto> {
    const permission = await this.service.update({ id, data });
    return PermissionMapper.toResponse(permission);
  }
}
