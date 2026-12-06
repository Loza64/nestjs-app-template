import { Transform, TransformFnParams } from 'class-transformer';

export const ToBoolean = () =>
  Transform(({ obj, key }: TransformFnParams) => {
    const raw = (obj as Record<string, unknown>)[key];
    if (raw === 'true' || raw === true) return true;
    if (raw === 'false' || raw === false) return false;
    return false;
  });

export const EmptyToUndefined = () =>
  Transform(({ value }: TransformFnParams): string | undefined =>
    value === '' ? undefined : (value as string),
  );
