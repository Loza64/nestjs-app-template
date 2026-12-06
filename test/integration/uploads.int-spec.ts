import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { isBlurhashValid } from 'blurhash';
import { OrphanUploadsCleanupJob } from 'src/modules/upload/jobs/orphan-uploads-cleanup.job';
import { createTestApp, TestApp } from '../support/test-app';
import {
  bearer,
  findRole,
  http,
  loginAsSuperAdmin,
  newSignup,
  PDF,
  PNG,
  signup,
  UploadBody,
  uploadFile,
  UserBody,
} from '../support/api';

describe('Archivos y fotos de perfil (integración)', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await createTestApp();
  });

  afterEach(async () => {
    await t.close();
  });

  describe('subida', () => {
    it('sube varios archivos con etiquetas separadas por coma', async () => {
      const admin = await loginAsSuperAdmin(t);

      const res = await http(t)
        .post('/api/uploads/many')
        .set(bearer(admin))
        .field('tags', 'productos,destacados')
        .attach('files', PNG, { filename: 'a.png', contentType: 'image/png' })
        .attach('files', PNG, { filename: 'b.png', contentType: 'image/png' })
        .expect(201);

      const uploads = res.body as UploadBody[];
      expect(uploads).toHaveLength(2);
      expect(uploads[0].tags).toEqual(['productos', 'destacados']);
      expect(t.cloudinary.uploaded).toHaveLength(2);
    });

    it('las imágenes traen blurhash y placeholderUrl para el efecto de carga; los PDF no', async () => {
      const admin = await loginAsSuperAdmin(t);

      const image = await uploadFile(t, admin);
      const pdf = await uploadFile(t, admin, {
        name: 'doc.pdf',
        content: PDF,
        contentType: 'application/pdf',
      });

      expect(isBlurhashValid(image.blurhash ?? '').result).toBe(true);
      expect(image.placeholderUrl).toContain(
        '/image/upload/w_40,e_blur:1000,q_auto:low,f_auto/',
      );
      expect(pdf.blurhash).toBeNull();
      expect(pdf.placeholderUrl).toBeNull();

      const fetched = await http(t)
        .get(`/api/uploads/${image.id}`)
        .set(bearer(admin))
        .expect(200);
      expect((fetched.body as UploadBody).blurhash).toBe(image.blurhash);
    });

    it('rechaza una petición sin archivo o con un tipo no permitido', async () => {
      const admin = await loginAsSuperAdmin(t);

      await http(t)
        .post('/api/uploads')
        .set(bearer(admin))
        .field('tags', 'x')
        .expect(400);
      await http(t)
        .post('/api/uploads')
        .set(bearer(admin))
        .attach('file', Buffer.from('<html></html>'), {
          filename: 'page.html',
          contentType: 'text/html',
        })
        .expect(400);
      expect(t.cloudinary.uploaded).toHaveLength(0);
    });

    it('un administrador puede listar, consultar y eliminar archivos', async () => {
      const admin = await loginAsSuperAdmin(t);
      const upload = await uploadFile(t, admin);

      await http(t).get('/api/uploads').set(bearer(admin)).expect(200);
      await http(t)
        .get(`/api/uploads/${upload.id}`)
        .set(bearer(admin))
        .expect(200);
      await http(t)
        .delete(`/api/uploads/${upload.id}`)
        .set(bearer(admin))
        .expect(200);
      await http(t)
        .get(`/api/uploads/${upload.id}`)
        .set(bearer(admin))
        .expect(404);
      expect(t.cloudinary.destroyed).toHaveLength(1);
    });
  });

  describe('foto de perfil (autoservicio)', () => {
    it('el usuario sube una imagen y la asigna por id; al reemplazarla, la anterior queda en la librería', async () => {
      const session = await signup(t);
      const first = await uploadFile(t, session.token);
      const second = await uploadFile(t, session.token);

      const withFirst = await http(t)
        .patch('/api/auth/profile')
        .set(bearer(session.token))
        .send({ photo: { id: first.id } })
        .expect(200);
      expect((withFirst.body as UserBody).photo?.id).toBe(first.id);

      await http(t)
        .patch('/api/auth/profile')
        .set(bearer(session.token))
        .send({ photo: { id: second.id } })
        .expect(200);

      const profile = await http(t)
        .get('/api/auth/profile')
        .set(bearer(session.token))
        .expect(200);
      expect((profile.body as UserBody).photo?.id).toBe(second.id);

      const admin = await loginAsSuperAdmin(t);
      await http(t)
        .get(`/api/uploads/${first.id}`)
        .set(bearer(admin))
        .expect(200);
      expect(t.cloudinary.destroyed).toHaveLength(0);
    });

    it('no permite usar una imagen subida por otra persona', async () => {
      const admin = await loginAsSuperAdmin(t);
      const adminUpload = await uploadFile(t, admin);
      const session = await signup(t);

      await http(t)
        .patch('/api/auth/profile')
        .set(bearer(session.token))
        .send({ photo: { id: adminUpload.id } })
        .expect(403);
    });

    it('solo acepta imágenes', async () => {
      const session = await signup(t);
      const pdf = await uploadFile(t, session.token, {
        name: 'doc.pdf',
        content: PDF,
        contentType: 'application/pdf',
      });

      await http(t)
        .patch('/api/auth/profile')
        .set(bearer(session.token))
        .send({ photo: { id: pdf.id } })
        .expect(400);
    });

    it('rechaza un id inexistente o mal formado', async () => {
      const session = await signup(t);

      await http(t)
        .patch('/api/auth/profile')
        .set(bearer(session.token))
        .send({ photo: { id: 999_999 } })
        .expect(404);
      await http(t)
        .patch('/api/auth/profile')
        .set(bearer(session.token))
        .send({ photo: { id: 'abc' } })
        .expect(400);
    });
  });

  describe('foto de perfil (endpoints dedicados)', () => {
    it('PUT asigna la foto y DELETE la quita dejando el archivo en la librería', async () => {
      const session = await signup(t);
      const photo = await uploadFile(t, session.token);

      const withPhoto = await http(t)
        .put('/api/auth/profile/photo')
        .set(bearer(session.token))
        .send({ id: photo.id })
        .expect(200);
      expect((withPhoto.body as UserBody).photo?.id).toBe(photo.id);

      const withoutPhoto = await http(t)
        .delete('/api/auth/profile/photo')
        .set(bearer(session.token))
        .expect(200);
      expect((withoutPhoto.body as UserBody).photo).toBeNull();

      const admin = await loginAsSuperAdmin(t);
      await http(t)
        .get(`/api/uploads/${photo.id}`)
        .set(bearer(admin))
        .expect(200);
    });

    it('PUT aplica las mismas reglas: solo imágenes propias', async () => {
      const admin = await loginAsSuperAdmin(t);
      const adminUpload = await uploadFile(t, admin);
      const session = await signup(t);

      await http(t)
        .put('/api/auth/profile/photo')
        .set(bearer(session.token))
        .send({ id: adminUpload.id })
        .expect(403);
      await http(t)
        .put('/api/auth/profile/photo')
        .set(bearer(session.token))
        .send({})
        .expect(400);
    });
  });

  describe('librería compartida', () => {
    it('un mismo archivo puede usarse en varias entidades', async () => {
      const admin = await loginAsSuperAdmin(t);
      const userRole = await findRole(t, admin, 'USER');
      const photo = await uploadFile(t, admin);
      const body = () => ({
        ...newSignup(),
        blocked: false,
        role: { id: userRole.id },
        photo: { id: photo.id },
      });

      const first = await http(t)
        .post('/api/users')
        .set(bearer(admin))
        .send(body())
        .expect(201);
      const second = await http(t)
        .post('/api/users')
        .set(bearer(admin))
        .send(body())
        .expect(201);

      expect((first.body as UserBody).photo?.id).toBe(photo.id);
      expect((second.body as UserBody).photo?.id).toBe(photo.id);
    });

    it('no se puede eliminar un archivo en uso', async () => {
      const admin = await loginAsSuperAdmin(t);
      const userRole = await findRole(t, admin, 'USER');
      const photo = await uploadFile(t, admin);
      await http(t)
        .post('/api/users')
        .set(bearer(admin))
        .send({
          ...newSignup(),
          blocked: false,
          role: { id: userRole.id },
          photo: { id: photo.id },
        })
        .expect(201);

      await http(t)
        .delete(`/api/uploads/${photo.id}`)
        .set(bearer(admin))
        .expect(409);
      expect(t.cloudinary.destroyed).toHaveLength(0);
    });
  });

  describe('limpieza de huérfanos', () => {
    it('borra solo los archivos que ninguna entidad usa (incluida una foto reemplazada)', async () => {
      const session = await signup(t);
      const replaced = await uploadFile(t, session.token);
      const current = await uploadFile(t, session.token);
      const neverUsed = await uploadFile(t, session.token);
      for (const photo of [replaced, current])
        await http(t)
          .patch('/api/auth/profile')
          .set(bearer(session.token))
          .send({ photo: { id: photo.id } })
          .expect(200);

      await t.dataSource.query(
        `UPDATE uploads SET "createdAt" = now() - interval '1 hour'`,
      );

      await t.app.get(OrphanUploadsCleanupJob).run();

      const admin = await loginAsSuperAdmin(t);
      await http(t)
        .get(`/api/uploads/${replaced.id}`)
        .set(bearer(admin))
        .expect(404);
      await http(t)
        .get(`/api/uploads/${neverUsed.id}`)
        .set(bearer(admin))
        .expect(404);
      await http(t)
        .get(`/api/uploads/${current.id}`)
        .set(bearer(admin))
        .expect(200);
      expect(t.cloudinary.destroyed).toHaveLength(2);
    });

    it('respeta la antigüedad mínima: un archivo recién subido no se borra aunque aún no se use', async () => {
      const session = await signup(t);
      const fresh = await uploadFile(t, session.token);

      await t.app.get(OrphanUploadsCleanupJob).run();

      const admin = await loginAsSuperAdmin(t);
      await http(t)
        .get(`/api/uploads/${fresh.id}`)
        .set(bearer(admin))
        .expect(200);
    });
  });
});
