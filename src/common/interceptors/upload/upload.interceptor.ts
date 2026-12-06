import { AppException } from 'src/common/exceptions/app.exception';
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { allowedMimeTypes } from 'src/common/constants/mime-types';

const invalidType = (name: string) =>
  `Tipo de archivo no permitido: ${name}. Solo se aceptan imágenes, videos y PDF.`;

@Injectable()
export class UploadInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    const file = request.file;
    const files = request.files as Express.Multer.File[] | undefined;

    if (!file && (!files || files.length === 0))
      throw AppException.badRequest('No se recibió ningún archivo.');

    if (file) {
      if (!allowedMimeTypes.includes(file.mimetype)) {
        throw AppException.badRequest(invalidType(file.originalname));
      }
    }

    if (files && files.length > 0) {
      for (const f of files) {
        if (!allowedMimeTypes.includes(f.mimetype)) {
          throw AppException.badRequest(invalidType(f.originalname));
        }
      }
    }

    return next.handle();
  }
}
