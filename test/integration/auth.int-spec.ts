import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { createTestApp, TestApp } from '../support/test-app';
import {
  AuthBody,
  bearer,
  ErrorBody,
  http,
  login,
  newSignup,
  signup,
  UserBody,
} from '../support/api';

describe('Auth (integración)', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await createTestApp();
  });

  afterEach(async () => {
    await t.close();
  });

  it('signup, perfil, refresh y logout funcionan de punta a punta', async () => {
    const session = await signup(t);
    expect(session.token).toEqual(expect.any(String));
    expect(session.refreshToken).toEqual(expect.any(String));

    const profile = await http(t)
      .get('/api/auth/profile')
      .set(bearer(session.token))
      .expect(200);
    expect((profile.body as UserBody).username).toBe(
      session.credentials.username,
    );

    const refreshed = await http(t)
      .post('/api/auth/refresh')
      .send({ refreshToken: session.refreshToken })
      .expect(201);
    const rotated = refreshed.body as AuthBody;
    expect(rotated.refreshToken).not.toBe(session.refreshToken);

    await http(t)
      .post('/api/auth/logout')
      .send({ refreshToken: rotated.refreshToken })
      .expect(204);

    await http(t)
      .post('/api/auth/refresh')
      .send({ refreshToken: rotated.refreshToken })
      .expect(401);
  });

  it('reusar un refresh token ya usado revoca toda la familia de sesiones', async () => {
    const session = await signup(t);
    const first = await http(t)
      .post('/api/auth/refresh')
      .send({ refreshToken: session.refreshToken })
      .expect(201);

    await http(t)
      .post('/api/auth/refresh')
      .send({ refreshToken: session.refreshToken })
      .expect(401);

    await http(t)
      .post('/api/auth/refresh')
      .send({ refreshToken: (first.body as AuthBody).refreshToken })
      .expect(401);
  });

  it('login responde igual con usuario inexistente y con contraseña incorrecta', async () => {
    const session = await signup(t);

    const unknown = await http(t)
      .post('/api/auth/login')
      .send({ username: 'nobody_here', password: 'Password123' })
      .expect(401);
    const wrongPassword = await http(t)
      .post('/api/auth/login')
      .send({ username: session.credentials.username, password: 'Wrong12345' })
      .expect(401);

    expect((unknown.body as ErrorBody).message).toBe(
      (wrongPassword.body as ErrorBody).message,
    );
  });

  it('cambiar la contraseña invalida la anterior', async () => {
    const session = await signup(t);

    await http(t)
      .patch('/api/auth/profile/password')
      .set(bearer(session.token))
      .send({
        currentPassword: session.credentials.password,
        newPassword: 'NewPassword456',
        confirmNewPassword: 'NewPassword456',
      })
      .expect(204);

    await http(t)
      .post('/api/auth/refresh')
      .send({ refreshToken: session.refreshToken })
      .expect(401);

    await http(t)
      .post('/api/auth/login')
      .send({
        username: session.credentials.username,
        password: session.credentials.password,
      })
      .expect(401);
    await login(t, session.credentials.username, 'NewPassword456');
  });

  it('cambiar la contraseña exige la contraseña actual correcta', async () => {
    const session = await signup(t);

    await http(t)
      .patch('/api/auth/profile/password')
      .set(bearer(session.token))
      .send({
        currentPassword: 'NotMyPassword1',
        newPassword: 'NewPassword456',
        confirmNewPassword: 'NewPassword456',
      })
      .expect(400);
  });

  it('se puede iniciar sesión con el email en lugar del usuario', async () => {
    const session = await signup(t);

    await login(
      t,
      session.credentials.email.toUpperCase(),
      session.credentials.password,
    );
  });

  it('el perfil se puede actualizar', async () => {
    const session = await signup(t);

    const res = await http(t)
      .patch('/api/auth/profile')
      .set(bearer(session.token))
      .send({ name: 'Actualizado' })
      .expect(200);

    expect((res.body as UserBody).name).toBe('Actualizado');
  });

  it('rechaza un registro duplicado', async () => {
    const session = await signup(t);

    await http(t)
      .post('/api/auth/signup')
      .send(newSignup({ username: session.credentials.username }))
      .expect(409);
  });

  it.each([
    ['email inválido', { email: 'no-es-un-email' }],
    ['contraseña corta', { password: '123' }],
    ['campo no permitido', { role: 'SUPER_ADMIN' }],
  ])('rechaza un registro con %s', async (_case, overrides) => {
    await http(t)
      .post('/api/auth/signup')
      .send({ ...newSignup(), ...overrides })
      .expect(400);
  });

  it('los endpoints protegidos exigen un token válido', async () => {
    await http(t).get('/api/auth/profile').expect(401);
    await http(t)
      .get('/api/auth/profile')
      .set(bearer('token-invalido'))
      .expect(401);
  });
});
