import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it, jest } from '@jest/globals';
import { configureApp } from './app.setup';

type OriginCallback = (err: Error | null, allow?: boolean) => void;
type OriginChecker = (
  origin: string | undefined,
  callback: OriginCallback,
) => void;

function setup(env: Record<string, string>) {
  const enableCors = jest.fn<(options: { origin: OriginChecker }) => void>();
  const app = {
    get: () =>
      ({
        get: (key: string, fallback?: string) => env[key] ?? fallback,
      }) as unknown as ConfigService,
    enableCors,
    useGlobalFilters: jest.fn(),
    useGlobalPipes: jest.fn(),
    setGlobalPrefix: jest.fn(),
  };
  configureApp(app as unknown as INestApplication);
  const checker = enableCors.mock.calls[0][0].origin;
  return {
    app,
    allows: (origin: string | undefined) =>
      new Promise<boolean>((resolve) => {
        checker(origin, (err, allow) => resolve(!err && allow === true));
      }),
  };
}

describe('configureApp', () => {
  it('publica la API bajo /api con validación y filtros globales', () => {
    const { app } = setup({ CORS_ORIGINS: 'http://localhost:5173' });

    expect(app.setGlobalPrefix).toHaveBeenCalledWith('api');
    expect(app.useGlobalPipes).toHaveBeenCalled();
    expect(app.useGlobalFilters).toHaveBeenCalled();
  });

  it('CORS solo permite los orígenes configurados (y peticiones sin origen)', async () => {
    const { allows } = setup({
      CORS_ORIGINS: 'http://localhost:5173, https://app.example.com',
    });

    await expect(allows('http://localhost:5173')).resolves.toBe(true);
    await expect(allows('https://app.example.com')).resolves.toBe(true);
    await expect(allows(undefined)).resolves.toBe(true);
    await expect(allows('https://evil.example.com')).resolves.toBe(false);
  });

  it.each([
    ['un origen inválido', 'no-es-url'],
    ['un origen con path', 'https://app.example.com/admin'],
    ['credenciales en el origen', 'https://user:pass@app.example.com'],
  ])('falla al arrancar con %s', (_case, origin) => {
    expect(() => setup({ CORS_ORIGINS: origin })).toThrow('CORS_ORIGINS');
  });

  it('en producción exige https', () => {
    expect(() =>
      setup({ NODE_ENV: 'production', CORS_ORIGINS: 'http://app.example.com' }),
    ).toThrow('no seguro');
    expect(() =>
      setup({
        NODE_ENV: 'production',
        CORS_ORIGINS: 'https://app.example.com',
      }),
    ).not.toThrow();
  });
});
