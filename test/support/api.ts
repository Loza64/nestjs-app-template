import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { SUPER_ADMIN, TestApp } from './test-app';

export interface UserBody {
  id: number;
  username: string;
  name: string;
  surname: string;
  email: string;
  blocked: boolean;
  role: { id: number; name: string; permissions?: { name: string }[] } | null;
  photo: UploadBody | null;
  deletedAt: string | null;
}

export interface UploadBody {
  id: number;
  url: string;
  secureUrl: string;
  resourceType: string;
  tags: string[] | null;
  blurhash: string | null;
  placeholderUrl: string | null;
}

export interface AuthBody {
  token: string;
  refreshToken: string;
  data: UserBody;
}

export interface Page<T> {
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    pageCount: number;
    total: number;
  };
}

export interface ErrorBody {
  status: number;
  message: string;
}

export const http = (t: TestApp) => request(t.app.getHttpServer() as App);

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWPQqDiBFTEMLQkAAtVaAdp8aMgAAAAASUVORK5CYII=',
  'base64',
);
export const PDF = Buffer.from('%PDF-1.4');

export function newSignup(overrides: Record<string, string> = {}) {
  const suffix = randomUUID().replace(/-/g, '').slice(0, 10);
  return {
    username: `user_${suffix}`,
    email: `${suffix}@example.com`,
    password: 'Password123',
    name: 'Integration',
    surname: 'User',
    ...overrides,
  };
}

export async function signup(
  t: TestApp,
  overrides: Record<string, string> = {},
) {
  const credentials = newSignup(overrides);
  const res = await http(t)
    .post('/api/auth/signup')
    .send(credentials)
    .expect(201);
  return { credentials, ...(res.body as AuthBody) };
}

export async function login(t: TestApp, username: string, password: string) {
  const res = await http(t)
    .post('/api/auth/login')
    .send({ username, password })
    .expect(201);
  return res.body as AuthBody;
}

export async function loginAsSuperAdmin(t: TestApp): Promise<string> {
  return (await login(t, SUPER_ADMIN.username, SUPER_ADMIN.password)).token;
}

export async function uploadFile(
  t: TestApp,
  token: string,
  file: { name?: string; content?: Buffer; contentType?: string } = {},
): Promise<UploadBody> {
  const res = await http(t)
    .post('/api/uploads')
    .set(bearer(token))
    .attach('file', file.content ?? PNG, {
      filename: file.name ?? 'image.png',
      contentType: file.contentType ?? 'image/png',
    })
    .expect(201);
  return res.body as UploadBody;
}

export async function findRole(t: TestApp, token: string, name: string) {
  const res = await http(t)
    .get('/api/roles')
    .query({ search: name })
    .set(bearer(token))
    .expect(200);
  const role = (res.body as Page<{ id: number; name: string }>).data.find(
    (r) => r.name === name,
  );
  if (!role) throw new Error(`Rol ${name} no encontrado`);
  return role;
}
