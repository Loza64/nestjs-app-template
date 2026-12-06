import { BadRequestException } from '@nestjs/common';
import { ValidationError } from 'class-validator';

export type FieldErrors = Record<string, string | string[]>;

const WHITELIST_MESSAGE = 'Este campo no está permitido.';

export function toFieldErrors(errors: ValidationError[]): FieldErrors {
  const result: FieldErrors = {};

  const walk = (items: ValidationError[], prefix: string) => {
    for (const error of items) {
      const key = !prefix
        ? error.property
        : /^\d+$/.test(error.property)
          ? `${prefix}[${error.property}]`
          : `${prefix}.${error.property}`;

      const messages = Object.entries(error.constraints ?? {}).map(
        ([constraint, message]) =>
          constraint === 'whitelistValidation' ? WHITELIST_MESSAGE : message,
      );
      if (messages.length)
        result[key] = messages.length === 1 ? messages[0] : messages;

      if (error.children?.length) walk(error.children, key);
    }
  };

  walk(errors, '');
  return result;
}

export function validationExceptionFactory(
  errors: ValidationError[],
): BadRequestException {
  return new BadRequestException({ message: toFieldErrors(errors) });
}
