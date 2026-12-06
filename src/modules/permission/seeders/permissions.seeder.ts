import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { PERMISSION_CATALOG } from '../../../common/constants/permissions';
import { PermissionService } from '../service/permission.service';

@Injectable()
export class PermissionsSeeder implements OnApplicationBootstrap {
  constructor(private readonly permissionsService: PermissionService) {}

  async onApplicationBootstrap(): Promise<void> {
    await Promise.allSettled(
      PERMISSION_CATALOG.map(({ name, title }) =>
        this.permissionsService.upsert({ name, title }),
      ),
    );
  }
}
