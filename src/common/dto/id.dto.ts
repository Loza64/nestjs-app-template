import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, Min } from 'class-validator';

export default class IdDto {
  @ApiPropertyOptional({ type: Number })
  @IsNotEmpty({ message: 'El id es obligatorio.' })
  @IsInt({ message: 'Valor inválido.' })
  @Min(1, { message: 'El id debe ser mayor que 0.' })
  @Type(() => Number)
  id!: number;
}
