import { PostgreSqlContainer } from '@testcontainers/postgresql';

export default async function globalSetup(): Promise<void> {
  const externalUrl = process.env.TEST_DATABASE_URL;

  if (externalUrl) {
    exportConnection(new URL(externalUrl));
    return;
  }

  const container = await new PostgreSqlContainer('postgres:18-alpine')
    .withDatabase('postgres')
    .withUsername('postgres')
    .withPassword('postgres')
    .start();

  (globalThis as { __PG_CONTAINER__?: unknown }).__PG_CONTAINER__ = container;
  exportConnection(new URL(container.getConnectionUri()));
}

function exportConnection(url: URL): void {
  process.env.TEST_PG_HOST = url.hostname;
  process.env.TEST_PG_PORT = url.port || '5432';
  process.env.TEST_PG_USER = decodeURIComponent(url.username);
  process.env.TEST_PG_PASSWORD = decodeURIComponent(url.password);
  process.env.TEST_PG_DATABASE = url.pathname.replace(/^\//, '') || 'postgres';
}
