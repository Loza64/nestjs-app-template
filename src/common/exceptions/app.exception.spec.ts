import { describe, expect, it } from '@jest/globals';
import { HttpException } from '@nestjs/common';
import { AppException } from './app.exception';

describe('AppException', () => {
  it.each([
    [AppException.badRequest('x'), 400, 'Solicitud inválida'],
    [AppException.unauthorized(), 401, 'No autorizado'],
    [AppException.forbidden('x'), 403, 'Prohibido'],
    [AppException.notFound('x'), 404, 'No encontrado'],
    [AppException.conflict('x'), 409, 'Conflicto'],
    [AppException.serviceUnavailable('x'), 503, 'Servicio no disponible'],
  ])(
    'crea el error con el status y el título de .NET',
    (error, status, title) => {
      expect(error).toBeInstanceOf(HttpException);
      expect(error.statusCode).toBe(status);
      expect(error.getStatus()).toBe(status);
      expect(error.title).toBe(title);
    },
  );

  it('unauthorized usa "Credenciales inválidas." por defecto', () => {
    expect(AppException.unauthorized().message).toBe('Credenciales inválidas.');
  });
});
