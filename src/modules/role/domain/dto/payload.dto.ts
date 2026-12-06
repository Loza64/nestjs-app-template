import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDefined,
  IsInt,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import IdDto from 'src/common/dto/id.dto';
import { PartialType } from '@nestjs/mapped-types';
import { RoleName } from 'src/common/dto/rules';

export class CreateRoleDto {
  @RoleName()
  name!: string;

  @IsOptional()
  @IsBoolean()
  active: boolean = true;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500, {
    message: 'La lista de permisos no puede exceder 500 elementos',
  })
  @ArrayUnique((o: IdDto) => o.id)
  @ValidateNested({ each: true })
  @Type(() => IdDto)
  permissions?: IdDto[];
}

export class UpdateRoleDto extends PartialType(CreateRoleDto) {}

export class SetRolePermissionsDto {
  @IsDefined({ message: 'La lista de permisos es obligatoria' })
  @IsArray()
  @ArrayMaxSize(500, {
    message: 'La lista de permisos no puede exceder 500 elementos',
  })
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Type(() => Number)
  permissionIds!: number[];
}
