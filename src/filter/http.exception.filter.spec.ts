import {
  ArgumentsHost,
  BadRequestException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { HttpExceptionFilter } from './http.exception.filter';

describe('HttpExceptionFilter', () => {
  const filter = new HttpExceptionFilter();
  let status: jest.Mock<(code: number) => unknown>;
  let json: jest.Mock<(body: unknown) => unknown>;
  let host: ArgumentsHost;

  beforeEach(() => {
    json = jest.fn();
    status = jest.fn(() => ({ json }));
    host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as unknown as ArgumentsHost;
  });

  it('respeta el status y el mensaje de una HttpException', () => {
    filter.catch(new NotFoundException('No existe'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(json).toHaveBeenCalledWith({ status: 404, message: 'No existe' });
  });

  it('une los mensajes de validación en un solo texto', () => {
    filter.catch(
      new BadRequestException(['email inválido', 'password corto']),
      host,
    );

    expect(json).toHaveBeenCalledWith({
      status: 400,
      message: 'email inválido, password corto',
    });
  });

  it('usa el http_code de un error de Cloudinary', () => {
    filter.catch({ message: 'Invalid image file', http_code: 400 }, host);

    expect(json).toHaveBeenCalledWith({
      status: 400,
      message: 'Invalid image file',
    });
  });

  it('no filtra detalles de errores desconocidos', () => {
    filter.catch(42, host);

    expect(json).toHaveBeenCalledWith({
      status: 500,
      message: 'Internal server error',
    });
  });
});
