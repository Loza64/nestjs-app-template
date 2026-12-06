import { describe, expect, it } from '@jest/globals';
import { ValidationError } from 'class-validator';
import { toFieldErrors } from './validation-exception.factory';

const error = (
  property: string,
  constraints?: Record<string, string>,
  children: ValidationError[] = [],
): ValidationError =>
  Object.assign(new ValidationError(), { property, constraints, children });

describe('toFieldErrors', () => {
  it('agrupa los mensajes por campo, como la API .NET', () => {
    expect(
      toFieldErrors([
        error('email', { isEmail: 'El email no es válido' }),
        error('password', {
          a: 'Debe contener una mayúscula.',
          b: 'Debe contener un número.',
        }),
      ]),
    ).toEqual({
      email: 'El email no es válido',
      password: ['Debe contener una mayúscula.', 'Debe contener un número.'],
    });
  });

  it('usa rutas para objetos anidados y listas', () => {
    expect(
      toFieldErrors([
        error('photo', undefined, [
          error('id', { isInt: 'id debe ser entero' }),
        ]),
        error('permissions', undefined, [
          error('0', undefined, [error('id', { isInt: 'id debe ser entero' })]),
        ]),
      ]),
    ).toEqual({
      'photo.id': 'id debe ser entero',
      'permissions[0].id': 'id debe ser entero',
    });
  });

  it('traduce los campos no permitidos', () => {
    expect(
      toFieldErrors([
        error('role', {
          whitelistValidation: 'property role should not exist',
        }),
      ]),
    ).toEqual({ role: 'Este campo no está permitido.' });
  });
});
