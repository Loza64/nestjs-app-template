import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { OrphanUploadsCleanupJob } from './orphan-uploads-cleanup.job';
import { UploadService } from '../service/upload.service';
import { NodeCronScheduler } from 'src/shared/scheduler/node-cron.scheduler';

describe('OrphanUploadsCleanupJob', () => {
  let findOrphans: jest.Mock<(olderThan: Date) => Promise<{ id: number }[]>>;
  let deleteFile: jest.Mock<(id: number) => Promise<unknown>>;
  let register: jest.Mock<(job: unknown) => void>;
  let job: OrphanUploadsCleanupJob;

  const build = (values: Record<string, string> = {}) =>
    new OrphanUploadsCleanupJob(
      { findOrphans, deleteFile } as unknown as UploadService,
      { register } as unknown as NodeCronScheduler,
      { get: (key: string) => values[key] } as unknown as ConfigService,
    );

  beforeEach(() => {
    findOrphans = jest.fn();
    deleteFile = jest.fn(() => Promise.resolve(undefined));
    register = jest.fn();
    job = build();
  });

  it('usa los valores por defecto (cada 15 min, 30 min de antigüedad) y se registra al iniciar', () => {
    job.onModuleInit();

    expect(job.cronExpression).toBe('*/15 * * * *');
    expect(register).toHaveBeenCalledWith(job);
  });

  it('busca huérfanos con la antigüedad configurada', async () => {
    job = build({ ORPHAN_UPLOADS_MIN_AGE_MINUTES: '60' });
    findOrphans.mockResolvedValue([]);
    const before = Date.now();

    await job.run();

    const olderThan = findOrphans.mock.calls[0][0].getTime();
    expect(before - olderThan).toBeGreaterThanOrEqual(60 * 60_000 - 1_000);
    expect(deleteFile).not.toHaveBeenCalled();
  });

  it('borra cada huérfano y un fallo no detiene a los demás', async () => {
    findOrphans.mockResolvedValue([{ id: 1 }, { id: 2 }, { id: 3 }]);
    deleteFile.mockImplementation((id) =>
      id === 2
        ? Promise.reject(new Error('Cloudinary caído'))
        : Promise.resolve(undefined),
    );

    await expect(job.run()).resolves.toBeUndefined();

    expect(deleteFile.mock.calls.map(([id]) => id)).toEqual([1, 2, 3]);
  });
});
