import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import { AppModule } from 'src/app.module';
import { configureApp } from 'src/app.setup';
import { CloudinaryService as CloudinarySdk } from '@scwar/nestjs-cloudinary';
import { FakeCloudinaryService } from './fake-cloudinary.service';

export const SUPER_ADMIN = {
  username: 'superadmin',
  email: 'superadmin@test.local',
  password: 'SuperAdmin123!',
} as const;

export interface TestApp {
  app: INestApplication;
  cloudinary: FakeCloudinaryService;
  dataSource: DataSource;
  close(): Promise<void>;
}

export async function createTestApp(): Promise<TestApp> {
  const database = `it_${randomUUID().replace(/-/g, '')}`;
  await adminQuery(`CREATE DATABASE "${database}"`);

  Object.assign(process.env, {
    NODE_ENV: 'test',
    DB_HOST: process.env.TEST_PG_HOST,
    DB_PORT: process.env.TEST_PG_PORT,
    DB_USER: process.env.TEST_PG_USER,
    DB_PASSWORD: process.env.TEST_PG_PASSWORD,
    DB_NAME: database,
    DB_POOL_MAX: '5',
    DB_POOL_MIN: '0',
    JWT_SECRET: 'integration-tests-jwt-secret-with-enough-length',
    SUPER_ADMIN_USERNAME: SUPER_ADMIN.username,
    SUPER_ADMIN_EMAIL: SUPER_ADMIN.email,
    SUPER_ADMIN_PASSWORD: SUPER_ADMIN.password,
    CLOUDINARY_CLOUD_NAME: 'test',
    CLOUDINARY_API_KEY: 'test',
    CLOUDINARY_API_SECRET: 'test',
    CORS_ORIGINS: 'http://localhost:5173',
    ORPHAN_UPLOADS_CLEANUP_CRON: '0 0 1 1 *',
  });

  const cloudinary = new FakeCloudinaryService();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CloudinarySdk)
    .useValue(cloudinary)
    .compile();

  const app = moduleRef.createNestApplication({ logger: ['error'] });
  configureApp(app);
  await app.init();

  return {
    app,
    cloudinary,
    dataSource: app.get(DataSource),
    async close() {
      await app.close();
      await adminQuery(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
    },
  };
}

async function adminQuery(sql: string): Promise<void> {
  const client = new Client({
    host: process.env.TEST_PG_HOST,
    port: Number(process.env.TEST_PG_PORT),
    user: process.env.TEST_PG_USER,
    password: process.env.TEST_PG_PASSWORD,
    database: process.env.TEST_PG_DATABASE,
  });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}
