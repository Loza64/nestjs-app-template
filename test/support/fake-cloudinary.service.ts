import { randomUUID } from 'node:crypto';

interface UploadOptions {
  folder?: string;
  tags?: string[];
  resource_type?: 'image' | 'video' | 'raw';
}

export class FakeCloudinaryService {
  readonly uploaded: string[] = [];
  readonly destroyed: string[] = [];

  upload(buffer: Buffer, options: UploadOptions) {
    const publicId = `${options.folder ?? 'test'}/${randomUUID()}`;
    const resourceType = options.resource_type ?? 'image';
    const url = `http://res.cloudinary.com/test/${resourceType}/upload/v1/${publicId}`;
    this.uploaded.push(publicId);

    return Promise.resolve({
      public_id: publicId,
      url,
      secure_url: url.replace('http://', 'https://'),
      resource_type: resourceType,
      format: resourceType === 'raw' ? 'pdf' : 'png',
      width: resourceType === 'image' ? 100 : undefined,
      height: resourceType === 'image' ? 100 : undefined,
      bytes: buffer.length,
      tags: options.tags ?? [],
      placeholder: false,
      eager:
        resourceType === 'image'
          ? [{ url, secure_url: url, width: 400, height: 400 }]
          : undefined,
    });
  }

  delete(publicId: string) {
    this.destroyed.push(publicId);
    return Promise.resolve({ result: 'ok' });
  }
}
