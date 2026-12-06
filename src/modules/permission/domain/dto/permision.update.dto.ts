import { Transform } from 'class-transformer';
import { LengthBetween, Required, Text } from 'src/common/dto/rules';

export class PermissionUpdateDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @Text()
  @Required('El título es obligatorio.')
  @LengthBetween(3, 100, 'El título debe tener entre 3 y 100 caracteres.')
  title!: string;
}
