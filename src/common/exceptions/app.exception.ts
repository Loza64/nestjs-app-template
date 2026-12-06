import { HttpException } from '@nestjs/common';

export class AppException extends HttpException {
  constructor(
    readonly statusCode: number,
    readonly title: string,
    detail?: string,
  ) {
    super(detail ?? title, statusCode);
    this.name = 'AppException';
  }

  static badRequest(detail: string): AppException {
    return new AppException(400, 'Solicitud inválida', detail);
  }

  static unauthorized(detail = 'Credenciales inválidas.'): AppException {
    return new AppException(401, 'No autorizado', detail);
  }

  static forbidden(detail: string): AppException {
    return new AppException(403, 'Prohibido', detail);
  }

  static notFound(detail: string): AppException {
    return new AppException(404, 'No encontrado', detail);
  }

  static conflict(detail: string): AppException {
    return new AppException(409, 'Conflicto', detail);
  }

  static serviceUnavailable(detail: string): AppException {
    return new AppException(503, 'Servicio no disponible', detail);
  }
}
