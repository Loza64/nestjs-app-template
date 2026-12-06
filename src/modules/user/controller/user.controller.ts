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
import { FindOptionsWhere, IsNull, Not } from 'typeorm';
import { Profile } from 'src/common/decorators/profile';
import { parseSearch, parseSort } from 'src/common/helpers/entities.parse';
import { UserService } from '../service/user.service';
import { User } from '../domain/entity/user.entity';
import { querys } from '../domain/dto/querys';
import { UserMapper } from '../domain/mappers/user.mapper';
import { UserResponseDto } from '../domain/dto/response.dto';
import { CreateUserDto, UpdateUserDto } from '../domain/dto/payload.dto';
import { PreAuthorized } from 'src/common/decorators/pre-authorized';
import { PERMISSIONS } from '../../../common/constants/permissions';

const USER_RELATIONS = { role: { permissions: true }, photo: true };

@Controller('users')
export class UserController {
  constructor(private readonly usersService: UserService) {}

  @Get()
  @PreAuthorized(PERMISSIONS.USERS_READ)
  @HttpCode(HttpStatus.OK)
  async findAll(@Query() query: querys) {
    const { page, pageSize, search, blocked, role, deleted, sort } = query;

    const baseFilter: FindOptionsWhere<User> = {
      ...(blocked !== undefined ? { blocked } : {}),
      ...(role ? { role: { id: role } } : {}),
    };

    baseFilter.deletedAt = deleted ? Not(IsNull()) : IsNull();

    const filters = parseSearch<User>(
      search,
      ['name', 'email', 'username', 'surname'],
      baseFilter,
    );
    const order = parseSort<User>({
      sort,
      forbiddenFields: ['password'],
      defaultSort: { createdAt: 'ASC', id: 'ASC' },
    });

    const result = await this.usersService.findBy({
      withDeleted: deleted,
      filters,
      relations: USER_RELATIONS,
      page,
      size: pageSize,
      order,
    });

    return UserMapper.toPaginatedResponse(result);
  }

  @Get(':id')
  @PreAuthorized(PERMISSIONS.USERS_READ)
  @HttpCode(HttpStatus.OK)
  async findOne(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<UserResponseDto> {
    return this.detail(id);
  }

  @Post()
  @PreAuthorized(PERMISSIONS.USERS_MANAGE)
  async create(@Body() dto: CreateUserDto): Promise<UserResponseDto> {
    const user = await this.usersService.create(dto);
    return this.detail(user.id);
  }

  @Put(':id')
  @PreAuthorized(PERMISSIONS.USERS_MANAGE)
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateUserDto,
    @Profile() profile: User,
  ): Promise<UserResponseDto> {
    await this.usersService.update({
      id,
      data,
      currentUserId: profile.id,
    });
    return this.detail(id);
  }

  @Delete(':id')
  @PreAuthorized(PERMISSIONS.USERS_MANAGE)
  @HttpCode(HttpStatus.NO_CONTENT)
  async softDelete(
    @Param('id', ParseIntPipe) id: number,
    @Profile() profile: User,
  ): Promise<void> {
    await this.usersService.softDelete(id, profile.id);
  }

  @Patch(':id/restore')
  @PreAuthorized(PERMISSIONS.USERS_MANAGE)
  @HttpCode(HttpStatus.NO_CONTENT)
  async restore(@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.usersService.softRestore(id);
  }

  private async detail(id: number): Promise<UserResponseDto> {
    const user = await this.usersService.findOneBy({
      filters: { id },
      relations: USER_RELATIONS,
    });
    return UserMapper.toResponse(user);
  }
}
