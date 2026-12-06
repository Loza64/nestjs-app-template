import { thrownBy } from 'src/common/exceptions/thrown-by';
import { describe, expect, it } from '@jest/globals';
import { FindOperator } from 'typeorm';
import { parseSearch, parseSort } from './entities.parse';
import { User } from 'src/modules/user/domain/entity/user.entity';

describe('parseSearch', () => {
  it('sin búsqueda devuelve el filtro base tal cual', () => {
    const base = { blocked: false };

    expect(parseSearch<User>(undefined, ['name'], base)).toBe(base);
    expect(parseSearch<User>('   ', ['name'], base)).toBe(base);
  });

  it('genera un OR (un filtro por campo) combinado con el filtro base', () => {
    const result = parseSearch<User>(' ana ', ['name', 'email'], {
      blocked: false,
    });

    expect(Array.isArray(result)).toBe(true);
    const filters = result as Record<string, unknown>[];
    expect(filters).toHaveLength(2);
    expect(filters[0].blocked).toBe(false);
    expect(filters[0].name).toBeInstanceOf(FindOperator);
    expect((filters[0].name as FindOperator<string>).value).toBe('%ana%');
    expect(filters[1].email).toBeInstanceOf(FindOperator);
  });

  it('soporta campos anidados sin pisar el filtro base del mismo objeto', () => {
    const [filter] = parseSearch<User>('admin', ['role.name'], {
      role: { active: true },
    }) as Record<string, Record<string, unknown>>[];

    expect(filter.role.active).toBe(true);
    expect(filter.role.name).toBeInstanceOf(FindOperator);
  });
});

describe('parseSort', () => {
  it('convierte "campo,dir" en un objeto de orden de TypeORM', () => {
    expect(parseSort<User>({ sort: ['name,asc', 'id,DESC'] })).toEqual({
      name: 'ASC',
      id: 'DESC',
    });
  });

  it('usa el orden por defecto si no se envía sort', () => {
    expect(parseSort<User>({ defaultSort: { id: 'DESC' } })).toEqual({
      id: 'DESC',
    });
  });

  it.each([['name'], ['name,up'], [',asc']])(
    'rechaza el formato inválido "%s"',
    (item) => {
      expect(thrownBy(() => parseSort<User>({ sort: [item] }))).toMatchObject({
        statusCode: 400,
      });
    },
  );

  it('no permite ordenar por campos prohibidos', () => {
    expect(() =>
      parseSort<User>({
        sort: ['password,asc'],
        forbiddenFields: ['password'],
      }),
    ).toThrow('password');
  });
});
