import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { AppException } from 'src/common/exceptions/app.exception';

interface CloudinaryError {
  message: string;
  http_code?: number;
  name?: string;
}

type ErrorMessage = string | string[] | Record<string, string | string[]>;

const INTERNAL_ERROR = 'Error interno';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    const { status, message } = this.getStatusAndMessage(exception);

    response.status(status).json({ status, message });
  }

  private getStatusAndMessage(exception: unknown): {
    status: number;
    message: ErrorMessage;
  } {
    if (exception instanceof AggregateError) {
      const inner = exception.errors.flat(Infinity) as unknown[];
      if (inner.length > 0 && inner.every((e) => e instanceof AppException)) {
        const statuses = [...new Set(inner.map((e) => e.statusCode))];
        return {
          status:
            statuses.length === 1
              ? statuses[0]
              : HttpStatus.INTERNAL_SERVER_ERROR,
          message: inner.map((e) => e.message),
        };
      }
      this.logger.error(exception);
      return {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        message: INTERNAL_ERROR,
      };
    }

    if (exception instanceof AppException) {
      return { status: exception.statusCode, message: exception.message };
    }

    if (
      exception instanceof HttpException &&
      exception.message === 'Too many files'
    ) {
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'Se permiten como máximo 10 archivos por solicitud.',
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') return { status, message: res };
      const message = (res as { message?: unknown }).message;
      if (
        typeof message === 'string' ||
        (Array.isArray(message) && message.length > 0) ||
        (typeof message === 'object' && message !== null)
      )
        return { status, message: message as ErrorMessage };
      return { status, message: exception.message };
    }

    if (this.isCloudinaryError(exception)) {
      return {
        status: exception.http_code,
        message: exception.message,
      };
    }

    this.logger.error(exception);
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      message: INTERNAL_ERROR,
    };
  }

  private isCloudinaryError(
    exception: unknown,
  ): exception is CloudinaryError & { http_code: number } {
    return (
      typeof exception === 'object' &&
      exception !== null &&
      typeof (exception as Record<string, unknown>).message === 'string' &&
      typeof (exception as Record<string, unknown>).http_code === 'number'
    );
  }
}
