import {
  ArgumentsHost,
  BadRequestException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { HttpExceptionFilter } from './http.exception.filter';
import { AppException } from 'src/common/exceptions/app.exception';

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

  it('devuelve los errores de validación agrupados por campo', () => {
    filter.catch(
      new BadRequestException({ message: { email: 'El email no es válido' } }),
      host,
    );

    expect(json).toHaveBeenCalledWith({
      status: 400,
      message: { email: 'El email no es válido' },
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
    filter.catch(new TypeError('secreto interno'), host);

    expect(json).toHaveBeenNthCalledWith(1, {
      status: 500,
      message: 'Error interno',
    });
    expect(json).toHaveBeenNthCalledWith(2, {
      status: 500,
      message: 'Error interno',
    });
  });

  it('usa el status y el mensaje de una AppException, como en .NET', () => {
    filter.catch(AppException.conflict('El email ya está en uso.'), host);

    expect(json).toHaveBeenCalledWith({
      status: 409,
      message: 'El email ya está en uso.',
    });
  });

  it('agrupa varias AppException con el mismo status en una lista', () => {
    filter.catch(
      new AggregateError([
        AppException.badRequest('Archivo 1 inválido.'),
        AppException.badRequest('Archivo 2 inválido.'),
      ]),
      host,
    );

    expect(json).toHaveBeenCalledWith({
      status: 400,
      message: ['Archivo 1 inválido.', 'Archivo 2 inválido.'],
    });
  });

  it('con status distintos responde 500 y con errores desconocidos no da detalles', () => {
    filter.catch(
      new AggregateError([
        AppException.badRequest('a'),
        AppException.notFound('b'),
      ]),
      host,
    );
    filter.catch(new AggregateError([new Error('secreto')]), host);

    expect(json).toHaveBeenNthCalledWith(1, {
      status: 500,
      message: ['a', 'b'],
    });
    expect(json).toHaveBeenNthCalledWith(2, {
      status: 500,
      message: 'Error interno',
    });
  });
});
