import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { NodeCronScheduler } from './node-cron.scheduler';
import { CronJob } from './scheduler.port';

describe('NodeCronScheduler', () => {
  const scheduler = new NodeCronScheduler();

  afterEach(async () => {
    await scheduler.stop();
  });

  it('rechaza un job con una expresión cron inválida', () => {
    const job: CronJob = {
      name: 'roto',
      cronExpression: 'no es cron',
      run: jest.fn<() => Promise<void>>(),
    };

    expect(() => scheduler.register(job)).toThrow('Expresión cron inválida');
  });

  it('no solapa corridas: omite el tick si la anterior sigue en curso', async () => {
    let release!: () => void;
    const run = jest.fn<() => Promise<void>>(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const tick = (
      scheduler as unknown as {
        toTickHandler(job: CronJob): () => Promise<void>;
      }
    ).toTickHandler({ name: 'lento', cronExpression: '* * * * *', run });

    const first = tick();
    await tick();
    release();
    await first;
    const third = tick();
    release();
    await third;

    expect(run).toHaveBeenCalledTimes(2);
  });

  it('un job que falla no rompe el scheduler', async () => {
    const run = jest.fn<() => Promise<void>>(() =>
      Promise.reject(new Error('boom')),
    );
    const tick = (
      scheduler as unknown as {
        toTickHandler(job: CronJob): () => Promise<void>;
      }
    ).toTickHandler({ name: 'falla', cronExpression: '* * * * *', run });

    await expect(tick()).resolves.toBeUndefined();
  });
});
