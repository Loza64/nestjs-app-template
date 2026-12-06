import { describe, expect, it } from '@jest/globals';
import { UploadMapper } from './upload.mapper';
import { Upload } from '../entity/upload.entity';

describe('UploadMapper', () => {
  it('expone los datos públicos del archivo, no los internos', () => {
    const response = UploadMapper.toResponse({
      id: 1,
      publicId: 'carpeta/archivo',
      url: 'http://x',
      secureUrl: 'https://res.cloudinary.com/demo/image/upload/v1/a.jpg',
      resourceType: 'image',
      blurhash: 'LEHV6nWB2yk8pyo0adR*.7kCMdnj',
      owner: { id: 9 },
      phash: 'abc',
    } as unknown as Upload);

    expect(response).toEqual(
      expect.objectContaining({
        id: 1,
        resourceType: 'image',
        blurhash: 'LEHV6nWB2yk8pyo0adR*.7kCMdnj',
        placeholderUrl:
          'https://res.cloudinary.com/demo/image/upload/w_40,e_blur:1000,q_auto:low,f_auto/v1/a.jpg',
      }),
    );
    for (const internal of ['publicId', 'owner', 'phash']) {
      expect(response).not.toHaveProperty(internal);
    }
  });
});
