import { thrownBy } from 'src/common/exceptions/thrown-by';
import { CallHandler, ExecutionContext } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { of } from 'rxjs';
import { UploadInterceptor } from './upload.interceptor';

const contextWith = (request: Record<string, unknown>) =>
  ({
    switchToHttp: () => ({ getRequest: () => request }),
  }) as unknown as ExecutionContext;

const file = (mimetype: string, originalname = 'file') =>
  ({ mimetype, originalname }) as Express.Multer.File;

describe('UploadInterceptor', () => {
  const interceptor = new UploadInterceptor();
  const next: CallHandler = { handle: jest.fn(() => of('ok')) };

  it('deja pasar un archivo permitido', () => {
    expect(() =>
      interceptor.intercept(contextWith({ file: file('image/png') }), next),
    ).not.toThrow();
  });

  it('deja pasar varios archivos permitidos', () => {
    const files = [
      file('image/jpeg'),
      file('application/pdf'),
      file('video/mp4'),
    ];

    expect(() =>
      interceptor.intercept(contextWith({ files }), next),
    ).not.toThrow();
  });

  it('rechaza una petición sin archivos', () => {
    expect(
      thrownBy(() => interceptor.intercept(contextWith({}), next)),
    ).toMatchObject({ statusCode: 400 });
    expect(
      thrownBy(() => interceptor.intercept(contextWith({ files: [] }), next)),
    ).toMatchObject({ statusCode: 400 });
  });

  it('rechaza un tipo no permitido e indica cuál', () => {
    const files = [file('image/png', 'ok.png'), file('text/html', 'page.html')];

    expect(() => interceptor.intercept(contextWith({ files }), next)).toThrow(
      'page.html',
    );
    expect(
      thrownBy(() =>
        interceptor.intercept(
          contextWith({ file: file('application/x-msdownload') }),
          next,
        ),
      ),
    ).toMatchObject({ statusCode: 400 });
  });
});
