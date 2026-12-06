import { describe, expect, it, jest } from '@jest/globals';
import { UploadController } from './upload.controller';
import { UploadService } from '../service/upload.service';
import { User } from 'src/modules/user/domain/entity/user.entity';

describe('UploadController', () => {
  it('registra como dueño del archivo al usuario que lo sube', async () => {
    const uploadFile = jest.fn<(...args: unknown[]) => Promise<unknown>>(() =>
      Promise.resolve({
        id: 1,
        url: 'u',
        secureUrl: 's',
        resourceType: 'image',
      }),
    );
    const controller = new UploadController({
      uploadFile,
    } as unknown as UploadService);
    const file = { mimetype: 'image/png' } as Express.Multer.File;

    await controller.uploadFile(file, { tags: ['perfil'] }, { id: 42 } as User);

    expect(uploadFile).toHaveBeenCalledWith(file, ['perfil'], 42);
  });
});
