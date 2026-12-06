import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { ToBoolean } from '../decorators/dto';
import { ApiProperty } from '@nestjs/swagger';
import { PaginationQuery } from './pagination-query.dto';

export default class BaseQuerys extends PaginationQuery {
  @ApiProperty({
    description:
      'Campos por los cuales ordenar, formato "campo,asc" o "campo,desc"',
    example: ['id,desc', 'name,asc'],
    type: [String],
    required: false,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? [value] : value,
  )
  @IsArray()
  @IsString({ each: true })
  @Matches(/^\w+,(asc|desc)$/i, {
    each: true,
    message: 'sort debe tener formato campo,asc',
  })
  sort?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsBoolean()
  @ToBoolean()
  deleted?: boolean = false;
}
