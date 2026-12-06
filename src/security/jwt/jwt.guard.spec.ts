import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, jest } from '@jest/globals';
import { JwtAuthGuard } from './jwt.guard';
import { IS_PUBLIC_KEY } from 'src/common/decorators/public';

const context = {
  getHandler: () => 'handler',
  getClass: () => 'controller',
} as unknown as ExecutionContext;

describe('JwtAuthGuard', () => {
  it('deja pasar sin token los endpoints marcados con @Public()', () => {
    const getAllAndOverride = jest.fn<(...args: unknown[]) => boolean>(
      () => true,
    );
    const guard = new JwtAuthGuard({
      getAllAndOverride,
    } as unknown as Reflector);

    expect(guard.canActivate(context)).toBe(true);
    expect(getAllAndOverride).toHaveBeenCalledWith(IS_PUBLIC_KEY, [
      'handler',
      'controller',
    ]);
  });
});
