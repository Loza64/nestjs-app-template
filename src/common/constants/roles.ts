export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  USER: 'USER',
} as const;

export const BASE_ROLES: readonly string[] = [ROLES.ADMIN, ROLES.USER];
