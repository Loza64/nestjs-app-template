export const PERMISSIONS = {
  USERS_READ: 'users.read',
  USERS_MANAGE: 'users.manage',
  ROLES_READ: 'roles.read',
  ROLES_MANAGE: 'roles.manage',
  PERMISSIONS_READ: 'permissions.read',
  UPLOADS_READ: 'uploads.read',
  UPLOADS_CREATE: 'uploads.create',
  UPLOADS_DELETE: 'uploads.delete',
} as const;

export type PermissionName = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_CATALOG: readonly {
  name: PermissionName;
  title: string;
}[] = [
  { name: PERMISSIONS.USERS_READ, title: 'Ver usuarios' },
  { name: PERMISSIONS.USERS_MANAGE, title: 'Gestionar usuarios' },
  { name: PERMISSIONS.ROLES_READ, title: 'Ver roles' },
  { name: PERMISSIONS.ROLES_MANAGE, title: 'Gestionar roles' },
  { name: PERMISSIONS.PERMISSIONS_READ, title: 'Ver permisos' },
  { name: PERMISSIONS.UPLOADS_READ, title: 'Ver archivos' },
  { name: PERMISSIONS.UPLOADS_CREATE, title: 'Subir archivos' },
  { name: PERMISSIONS.UPLOADS_DELETE, title: 'Eliminar archivos' },
];
