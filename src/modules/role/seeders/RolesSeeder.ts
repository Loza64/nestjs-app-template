import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository } from 'typeorm';
import { PERMISSIONS } from 'src/common/constants/permissions';
import { Role } from '../domain/entity/role.entity';

const DEFAULT_ROLES: DeepPartial<Role>[] = [
  { name: 'SUPER_ADMIN' },
  { name: 'ADMIN' },
  { name: 'USER' },
];

const DEFAULT_ROLE_PERMISSIONS: Record<string, string[]> = {
  USER: [PERMISSIONS.UPLOADS_CREATE],
};

@Injectable()
export class RolesSeeder implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(Role)
    private readonly repo: Repository<Role>,
  ) {}

  async seed(): Promise<void> {
    const existingRoles = await this.repo.find({ select: { name: true } });
    const existingNames = new Set(existingRoles.map(({ name }) => name));
    const missingRoles = DEFAULT_ROLES.filter(
      ({ name }) => name && !existingNames.has(name),
    );

    if (missingRoles.length === 0) return;

    await this.repo
      .createQueryBuilder()
      .insert()
      .into(Role)
      .values(missingRoles)
      .orIgnore()
      .execute();

    for (const { name } of missingRoles) {
      const permissions = name ? DEFAULT_ROLE_PERMISSIONS[name] : undefined;
      if (name && permissions?.length)
        await this.grantPermissions(name, permissions);
    }
  }

  private async grantPermissions(
    roleName: string,
    permissionNames: string[],
  ): Promise<void> {
    await this.repo.manager.query(
      `INSERT INTO permissions (name) SELECT unnest($1::varchar[]) ON CONFLICT (name) DO NOTHING`,
      [permissionNames],
    );
    await this.repo.manager.query(
      `INSERT INTO role_permissions (role_id, permission_id)
       SELECT r.id, p.id FROM roles r JOIN permissions p ON p.name = ANY($2::varchar[])
       WHERE r.name = $1
       ON CONFLICT DO NOTHING`,
      [roleName, permissionNames],
    );
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.seed();
  }
}
