import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { isEmail, ValidateBy } from 'class-validator';

const trim = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value,
);

const trimLower = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value,
);

export const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]+$/;

const isMissing = (value: unknown) => value === undefined || value === null;

const rule = (
  name: string,
  test: (value: string) => boolean,
  message: string,
) =>
  ValidateBy({
    name: `${name}: ${message}`,
    validator: {
      validate: (value: unknown) =>
        isMissing(value) || (typeof value === 'string' && test(value)),
      defaultMessage: () => message,
    },
  });

export const Required = (message: string) =>
  ValidateBy({
    name: 'required',
    validator: {
      validate: (value: unknown) =>
        !isMissing(value) && !(typeof value === 'string' && value === ''),
      defaultMessage: () => message,
    },
  });

export const Text = () => rule('text', () => true, 'Valor inválido.');

export const LengthBetween = (min: number, max: number, message: string) =>
  rule('lengthBetween', (v) => v.length >= min && v.length <= max, message);

export const MaxChars = (max: number, message: string) =>
  rule('maxChars', (v) => v.length <= max, message);

export const Pattern = (pattern: RegExp, message: string) =>
  rule('pattern', (v) => pattern.test(v), message);

export const Username = () =>
  applyDecorators(
    trimLower,
    Text(),
    Required('El usuario es obligatorio.'),
    LengthBetween(3, 50, 'El usuario debe tener entre 3 y 50 caracteres.'),
    Pattern(
      USERNAME_PATTERN,
      'El usuario solo puede contener letras, números, punto, guion y guion bajo.',
    ),
  );

export const Email = () =>
  applyDecorators(
    trimLower,
    Text(),
    Required('El email es obligatorio.'),
    rule('email', (v) => isEmail(v), 'El email no es válido.'),
    MaxChars(255, 'El email no puede superar 255 caracteres.'),
  );

export const PersonName = (label: string) =>
  applyDecorators(
    trim,
    Text(),
    Required(`El ${label} es obligatorio.`),
    MaxChars(100, `El ${label} no puede superar 100 caracteres.`),
  );

export const StrongPassword = () =>
  applyDecorators(
    Text(),
    Required('La contraseña es obligatoria.'),
    LengthBetween(8, 72, 'La contraseña debe tener entre 8 y 72 caracteres.'),
    Pattern(/[A-Z]/, 'Debe contener una mayúscula.'),
    Pattern(/[a-z]/, 'Debe contener una minúscula.'),
    Pattern(/[0-9]/, 'Debe contener un número.'),
  );

export const RoleName = () =>
  applyDecorators(
    trim,
    Text(),
    Required('El nombre del rol es obligatorio.'),
    LengthBetween(
      2,
      50,
      'El nombre del rol debe tener entre 2 y 50 caracteres.',
    ),
  );
