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
  const errors = validateSync(instance, { whitelist: true });
  return { instance, fields: errors.map((e) => e.property) };
}

const signup = {
  username: 'ana',
  name: 'Ana',
  surname: 'Perez',
  email: 'ana@example.com',
  password: 'Secreto123',
};

describe('Validación de DTOs', () => {
  describe('SignUpDto', () => {
    it('acepta un registro válido', () => {
      expect(validate(SignUpDto, signup).fields).toEqual([]);
    });

    it.each([
      ['email', { email: 'no-email' }],
      ['password', { password: 'Corta1' }],
      ['password', { password: 'sinmayusculas1' }],
      ['password', { password: 'SinNumeros' }],
      ['name', { name: '' }],
    ])('rechaza un %s inválido', (field, override) => {
      expect(validate(SignUpDto, { ...signup, ...override }).fields).toContain(
        field,
      );
    });

    it('normaliza usuario y email a minúsculas y sin espacios', () => {
      const { instance } = validate(SignUpDto, {
        ...signup,
        username: '  Ana.Perez ',
        email: ' ANA@Example.com ',
      });
      expect(instance.username).toBe('ana.perez');
      expect(instance.email).toBe('ana@example.com');
    });

    it('ignora campos extra, como un rol (igual que .NET)', () => {
      const { instance, fields } = validate(SignUpDto, {
        ...signup,
        role: { id: 1 },
      });
      expect(fields).toEqual([]);
      expect(instance).not.toHaveProperty('role');
    });

    it('reporta todas las reglas de contraseña que fallan', () => {
      const { instance } = validate(SignUpDto, { ...signup, password: 'abc' });
      const errors = validateSync(instance, { whitelist: true });
      expect(
        Object.values(
          errors.find((e) => e.property === 'password')?.constraints ?? {},
        ),
      ).toEqual([
        'La contraseña debe tener entre 8 y 72 caracteres.',
        'Debe contener una mayúscula.',
        'Debe contener un número.',
      ]);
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
        validate(UpdateProfileDto, { password: 'x123456' }).instance,
      ).not.toHaveProperty('password');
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
      expect(
        validate(CreateUserDto, { ...user, username: 'ana.perez-01' }).fields,
      ).toEqual([]);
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
    it('aplica página 1 y 30 por página por defecto', () => {
      const { instance, fields } = validate(BaseQuerys, {});
      expect(fields).toEqual([]);
      expect(instance.page).toBe(1);
      expect(instance.pageSize).toBe(30);
    });

    it('limita el tamaño de página y valida el formato de sort', () => {
      expect(validate(BaseQuerys, { pageSize: '1501' }).fields).toContain(
        'pageSize',
      );
      expect(validate(BaseQuerys, { page: '0' }).fields).toContain('page');
      expect(validate(BaseQuerys, { sort: ['name'] }).fields).toContain('sort');
      expect(validate(BaseQuerys, { sort: ['name,desc'] }).fields).toEqual([]);
      expect(validate(BaseQuerys, { sort: 'name,desc' }).instance.sort).toEqual(
        ['name,desc'],
      );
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
