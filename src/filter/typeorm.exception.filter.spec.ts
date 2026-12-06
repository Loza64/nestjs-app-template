import { ArgumentsHost } from '@nestjs/common';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryFailedError } from 'typeorm';
import { TypeOrmExceptionFilter } from './typeorm.exception.filter';

const queryError = (driverError?: Record<string, string>) =>
  new QueryFailedError('SELECT 1', [], (driverError ?? {}) as unknown as Error);

describe('TypeOrmExceptionFilter', () => {
  const filter = new TypeOrmExceptionFilter();
  let json: jest.Mock<(body: unknown) => unknown>;
  let host: ArgumentsHost;

  beforeEach(() => {
    json = jest.fn();
    host = {
      switchToHttp: () => ({
        getResponse: () => ({ status: () => ({ json }) }),
      }),
    } as unknown as ArgumentsHost;
  });

  it.each([
    ['23505', 409, 'Key (email)=(a@b.c) already exists.'],
    ['23503', 400, 'Key (role_id)=(9) is not present.'],
    ['23502', 400, 'null value in column "name"'],
    ['22001', 400, 'value too long'],
  ])(
    'traduce el código %s de PostgreSQL a %s',
    (code, expectedStatus, detail) => {
      filter.catch(queryError({ code, detail }), host);

      expect(json).toHaveBeenCalledWith({
        status: expectedStatus,
        message: detail,
      });
    },
  );

  it('usa un mensaje genérico cuando el error no trae detalle', () => {
    filter.catch(queryError({ code: '23505' }), host);

    expect(json).toHaveBeenCalledWith({
      status: 409,
      message: 'Duplicate entry',
    });
  });
});
