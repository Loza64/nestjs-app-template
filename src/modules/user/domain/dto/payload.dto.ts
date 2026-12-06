import {
  IsBoolean,
  IsDefined,
  IsOptional,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PartialType, OmitType } from '@nestjs/mapped-types';
import IdDto from 'src/common/dto/id.dto';
import {
  Email,
  PersonName,
  StrongPassword,
  Username,
} from 'src/common/dto/rules';

export class CreateUserDto {
  @Username()
  username!: string;

  @PersonName('nombre')
  name!: string;

  @PersonName('apellido')
  surname!: string;

  @Email()
  email!: string;

  @StrongPassword()
  password!: string;

  @IsOptional()
  @IsBoolean({ message: 'Valor inválido.' })
  blocked: boolean = false;

  @ValidateNested()
  @Type(() => IdDto)
  @IsDefined({ message: 'El rol es obligatorio.' })
  role!: IdDto;
  @ValidateNested() @Type(() => IdDto) @IsOptional() photo?: IdDto;
}

export class UpdateUserDto extends PartialType(
  OmitType(CreateUserDto, ['password'] as const),
) {}
