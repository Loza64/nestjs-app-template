import { IsOptional, ValidateNested } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import IdDto from 'src/common/dto/id.dto';
import { PartialType, OmitType } from '@nestjs/mapped-types';
import {
  Email,
  MaxChars,
  PersonName,
  Required,
  StrongPassword,
  Text,
  Username,
} from 'src/common/dto/rules';

export class ChangePasswordDto {
  @Text()
  @Required('La contraseña actual es obligatoria.')
  currentPassword!: string;

  @StrongPassword()
  newPassword!: string;

  @Text()
  @Required('Confirma la nueva contraseña.')
  confirmNewPassword!: string;
}

export class LoginDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @Text()
  @Required('El usuario es obligatorio.')
  @MaxChars(255, 'El usuario no puede superar 255 caracteres.')
  username!: string;

  @Text()
  @Required('La contraseña es obligatoria.')
  password!: string;
}

export class SignUpDto {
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
}

export class UpdateProfileDto extends PartialType(
  OmitType(SignUpDto, ['password'] as const),
) {
  @ValidateNested()
  @Type(() => IdDto)
  @IsOptional()
  photo?: IdDto;
}

export class RefreshTokenDto {
  @Text()
  @Required('El refresh token es obligatorio.')
  refreshToken!: string;
}
