import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { CloudinaryService as CloudinarySdk } from '@scwar/nestjs-cloudinary';
import { CloudinaryService } from './cloudinary.service';
import { CircuitBreakerFactory } from 'src/shared/resilience/circuit-breaker.factory';
import { CircuitBreakerRegistry } from 'src/shared/resilience/circuit-breaker.registry';

describe('CloudinaryService', () => {
  let sdk: {
    upload: jest.Mock<(...args: unknown[]) => Promise<unknown>>;
    delete: jest.Mock<(...args: unknown[]) => Promise<unknown>>;
  };
  let registry: CircuitBreakerRegistry;
  let service: CloudinaryService;

  beforeEach(() => {
    sdk = { upload: jest.fn(), delete: jest.fn() };
    registry = new CircuitBreakerRegistry();
    const config = {
      get: (key: string) =>
        ({ CB_VOLUME_THRESHOLD: '2', CB_RESET_TIMEOUT_MS: '60000' })[key],
    } as unknown as ConfigService;
    service = new CloudinaryService(
      sdk as unknown as CloudinarySdk,
      new CircuitBreakerFactory(config, registry),
    );
  });

  afterEach(() => {
    (
      registry as unknown as { breakers: Map<string, { shutdown(): void }> }
    ).breakers.forEach((breaker) => breaker.shutdown());
  });

  it('registra un breaker por operación', () => {
    expect(registry.getStatus().map((b) => b.name)).toEqual([
      'cloudinary.upload',
      'cloudinary.destroy',
    ]);
  });

  it('delega la subida y el borrado en el SDK', async () => {
    sdk.upload.mockResolvedValue({ public_id: 'x' });
    sdk.delete.mockResolvedValue({ result: 'ok' });

    await expect(service.upload(Buffer.from('a'), {})).resolves.toEqual({
      public_id: 'x',
    });
    await expect(service.destroy('x')).resolves.toEqual({ result: 'ok' });
    expect(sdk.delete).toHaveBeenCalledWith('x');
  });

  it('los errores del cliente (4xx) se propagan y no abren el circuito', async () => {
    sdk.upload.mockRejectedValue({
      message: 'Invalid image file',
      http_code: 400,
    });

    for (let i = 0; i < 5; i++) {
      await expect(service.upload(Buffer.from('a'), {})).rejects.toMatchObject({
        http_code: 400,
      });
    }
    expect(registry.getStatus()[0].state).toBe('closed');
  });

  it('con Cloudinary caído abre el circuito y responde 503 sin seguir llamando', async () => {
    sdk.upload.mockRejectedValue({ message: 'Server error', http_code: 500 });

    for (let i = 0; i < 4; i++)
      await service.upload(Buffer.from('a'), {}).catch(() => undefined);
    const callsWhenOpen = sdk.upload.mock.calls.length;

    await expect(service.upload(Buffer.from('a'), {})).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(sdk.upload.mock.calls.length).toBe(callsWhenOpen);
  });
});
