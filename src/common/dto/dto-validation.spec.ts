import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  SignUpDto,
  UpdateProfileDto,
} from 'src/modules/auth/domain/dto/payload.dto';
import { CreateUserDto } from 'src/modules/user/domain/dto/payload.dto';
import { CreateRoleDto } from 'src/modules/role/domain/dto/payload.dto';
import { CreateUploadDto } from 'src/modules/upload/domain/dto/create.dto';
import BaseQuerys from './base-querys.dto';

function validate<T extends object>(
  cls: new () => T,
  plain: Record<string, unknown>,
) {
  const instance = plainToInstance(cls, plain, {
    enableImplicitConversion: true,
    exposeDefaultValues: true,
  });
  const errors = validateSync(instance, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { instance, fields: errors.map((e) => e.property) };
}

const signup = {
  username: 'ana',
  name: 'Ana',
  surname: 'Perez',
  email: 'ana@example.com',
  password: 'secreto123',
};

describe('Validación de DTOs', () => {
  describe('SignUpDto', () => {
    it('acepta un registro válido', () => {
      expect(validate(SignUpDto, signup).fields).toEqual([]);
    });

    it.each([
      ['email', { email: 'no-email' }],
      ['password', { password: '123' }],
      ['name', { name: '' }],
    ])('rechaza un %s inválido', (field, override) => {
      expect(validate(SignUpDto, { ...signup, ...override }).fields).toContain(
        field,
      );
    });

    it('no acepta campos extra, como un rol', () => {
      expect(
        validate(SignUpDto, { ...signup, role: { id: 1 } }).fields,
      ).toContain('role');
    });
  });

  describe('UpdateProfileDto', () => {
    it('todos los campos son opcionales y la foto se envía como { id }', () => {
      expect(validate(UpdateProfileDto, {}).fields).toEqual([]);
      expect(validate(UpdateProfileDto, { photo: { id: 5 } }).fields).toEqual(
        [],
      );
      expect(
        validate(UpdateProfileDto, { photo: { id: 'abc' } }).fields,
      ).toContain('photo');
    });

    it('no permite cambiar la contraseña por esta vía', () => {
      expect(
        validate(UpdateProfileDto, { password: 'x123456' }).fields,
      ).toContain('password');
    });
  });

  describe('CreateUserDto', () => {
    const user = { ...signup, role: { id: 2 } };

    it('exige rol y aplica blocked=false por defecto', () => {
      const { instance, fields } = validate(CreateUserDto, user);
      expect(fields).toEqual([]);
      expect(instance.blocked).toBe(false);
      expect(validate(CreateUserDto, signup).fields).toContain('role');
    });

    it('valida el formato del username', () => {
      expect(
        validate(CreateUserDto, { ...user, username: 'con espacio' }).fields,
      ).toContain('username');
      expect(
        validate(CreateUserDto, { ...user, username: 'ab' }).fields,
      ).toContain('username');
    });
  });

  describe('CreateRoleDto', () => {
    it('no acepta permisos repetidos', () => {
      const { fields } = validate(CreateRoleDto, {
        name: 'X',
        active: true,
        permissions: [{ id: 1 }, { id: 1 }],
      });
      expect(fields).toContain('permissions');
    });
  });

  describe('CreateUploadDto', () => {
    it.each([
      [undefined, ['general']],
      ['', ['general']],
      ['productos, destacados', ['productos', 'destacados']],
      [
        ['a', 'b'],
        ['a', 'b'],
      ],
    ])('convierte tags %p en %p', (tags, expected) => {
      expect(validate(CreateUploadDto, { tags }).instance.tags).toEqual(
        expected,
      );
    });
  });

  describe('BaseQuerys', () => {
    it('aplica página 1 y 50 por página por defecto', () => {
      const { instance, fields } = validate(BaseQuerys, {});
      expect(fields).toEqual([]);
      expect(instance.page).toBe(1);
      expect(instance.pageSize).toBe(50);
    });

    it('limita el tamaño de página y valida el formato de sort', () => {
      expect(validate(BaseQuerys, { pageSize: '501' }).fields).toContain(
        'pageSize',
      );
      expect(validate(BaseQuerys, { sort: ['name'] }).fields).toContain('sort');
      expect(validate(BaseQuerys, { sort: ['name,desc'] }).fields).toEqual([]);
    });

    it('interpreta deleted="true" como booleano', () => {
      expect(validate(BaseQuerys, { deleted: 'true' }).instance.deleted).toBe(
        true,
      );
      expect(validate(BaseQuerys, { deleted: 'false' }).instance.deleted).toBe(
        false,
      );
    });
  });
});
