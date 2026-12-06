import { describe, expect, it } from '@jest/globals';
import { UserMapper } from './user.mapper';
import { User } from '../entity/user.entity';

const user = (overrides: Partial<User> = {}) => ({
  id: 1,
  username: 'ana',
  name: 'Ana',
  surname: 'Perez',
  email: 'ana@example.com',
  password: 'hash',
  blocked: false,
  role: null,
  photo: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  deletedAt: null,
  ...overrides,
});

describe('UserMapper', () => {
  it('nunca expone la contraseña', () => {
    expect(UserMapper.toResponse(user())).not.toHaveProperty('password');
  });

  it('mapea rol y foto cuando están cargados, y null cuando no', () => {
    const withRelations = UserMapper.toResponse(
      user({
        role: {
          id: 2,
          name: 'USER',
          active: true,
          permissions: [],
        } as unknown as User['role'],
        photo: {
          id: 3,
          url: 'u',
          secureUrl: 's',
          resourceType: 'image',
        } as User['photo'],
      }),
    );

    expect(withRelations.role).toEqual(
      expect.objectContaining({ id: 2, name: 'USER' }),
    );
    expect(withRelations.photo).toEqual(
      expect.objectContaining({ id: 3, secureUrl: 's' }),
    );
    expect(UserMapper.toResponse(user()).role).toBeNull();
    expect(UserMapper.toResponse(user()).photo).toBeNull();
  });

  it('arma la respuesta paginada', () => {
    const page = UserMapper.toPaginatedResponse({
      data: [user()],
      pagination: { page: 1, pageSize: 10, pageCount: 1, total: 1 },
    });

    expect(page.data).toHaveLength(1);
    expect(page.pagination.total).toBe(1);
  });
});
