import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import CircuitBreaker from 'opossum';
import { CircuitBreakerFactory } from './circuit-breaker.factory';
import { CircuitBreakerRegistry } from './circuit-breaker.registry';
import {
  isCircuitBreakerFailure,
  isCircuitOpenError,
  isCircuitTimeoutError,
} from './circuit-breaker.errors';

const config = (values: Record<string, string> = {}) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

describe('CircuitBreakerFactory + CircuitBreakerRegistry', () => {
  let registry: CircuitBreakerRegistry;
  let factory: CircuitBreakerFactory;
  const created: CircuitBreaker<unknown[], unknown>[] = [];

  beforeEach(() => {
    registry = new CircuitBreakerRegistry();
    factory = new CircuitBreakerFactory(
      config({ CB_VOLUME_THRESHOLD: '2', CB_RESET_TIMEOUT_MS: '60000' }),
      registry,
    );
  });

  afterEach(() => {
    created.splice(0).forEach((breaker) => breaker.shutdown());
  });

  const create = (action: () => Promise<string>, name = 'test.action') => {
    const breaker = factory.create(action, { name });
    created.push(breaker);
    return breaker;
  };

  it('registra cada breaker y expone su estado y estadísticas', async () => {
    const breaker = create(() => Promise.resolve('ok'));

    await expect(breaker.fire()).resolves.toBe('ok');

    const [snapshot] = registry.getStatus();
    expect(snapshot).toMatchObject({
      name: 'test.action',
      state: 'closed',
      enabled: true,
      stats: { fires: 1, successes: 1, failures: 0 },
    });
  });

  it('se abre tras superar el umbral de fallos y rechaza sin llamar a la acción', async () => {
    let calls = 0;
    const breaker = create(() => {
      calls++;
      return Promise.reject(new Error('caído'));
    });

    for (let i = 0; i < 4; i++) await breaker.fire().catch(() => undefined);
    const callsWhenOpen = calls;
    const error = await breaker.fire().catch((err: unknown) => err);

    expect(registry.getStatus()[0].state).toBe('open');
    expect(isCircuitOpenError(error)).toBe(true);
    expect(isCircuitBreakerFailure(error)).toBe(true);
    expect(calls).toBe(callsWhenOpen);
  });

  it('cuenta como fallo una llamada que supera el timeout', async () => {
    const slowFactory = new CircuitBreakerFactory(
      config({ CB_TIMEOUT_MS: '20' }),
      registry,
    );
    const breaker = slowFactory.create(
      () =>
        new Promise<string>((resolve) => {
          setTimeout(() => resolve('tarde'), 200);
        }),
      { name: 'test.slow' },
    );
    created.push(breaker);

    const error = await breaker.fire().catch((err: unknown) => err);

    expect(isCircuitTimeoutError(error)).toBe(true);
  });

  it('reemplaza la instancia si se registra dos veces el mismo nombre', () => {
    create(() => Promise.resolve('a'), 'dup');
    create(() => Promise.resolve('b'), 'dup');

    expect(registry.getStatus()).toHaveLength(1);
  });
});

describe('isCircuitBreakerFailure', () => {
  it('no confunde un error común con un fallo del breaker', () => {
    expect(isCircuitBreakerFailure(new Error('boom'))).toBe(false);
    expect(isCircuitBreakerFailure(null)).toBe(false);
  });
});
