import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CryptoService } from 'src/integrations/crypto/crypto.service';
import { Role } from 'src/modules/role/domain/entity/role.entity';
import { RolesSeeder } from 'src/modules/role/seeders/RolesSeeder';
import { RefreshTokenService } from 'src/modules/refresh_token/service/refresh_token.service';
import { Permission } from 'src/modules/permission/domain/entity/permission.entity';
import { ROLES } from 'src/common/constants/roles';
import { USERNAME_PATTERN } from 'src/common/dto/rules';
import { User } from '../domain/entity/user.entity';

interface SuperAdminSettings {
  email: string;
  username: string;
  password: string;
  name: string;
  surname: string;
}

const STRONG_PASSWORD = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,72}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class SuperAdminSeeder implements OnApplicationBootstrap {
  private readonly logger = new Logger(SuperAdminSeeder.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    private readonly rolesSeeder: RolesSeeder,
    private readonly configService: ConfigService,
    private readonly cryptoService: CryptoService,
    private readonly refreshTokens: RefreshTokenService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const settings = this.readSettings();
    await this.rolesSeeder.seed();
    const role = await this.ensureRole();
    await this.ensureUser(settings, role);
  }

  private readSettings(): SuperAdminSettings {
    const get = (key: string, fallback = '') =>
      (this.configService.get<string>(key) ?? fallback).trim();

    const settings: SuperAdminSettings = {
      email: get('SUPER_ADMIN_EMAIL').toLowerCase(),
      username: get('SUPER_ADMIN_USERNAME', 'superadmin').toLowerCase(),
      password: this.configService.get<string>('SUPER_ADMIN_PASSWORD') ?? '',
      name: get('SUPER_ADMIN_NAME', 'Super'),
      surname: get('SUPER_ADMIN_SURNAME', 'Admin'),
    };

    const errors: string[] = [];
    if (!EMAIL.test(settings.email) || settings.email.length > 255)
      errors.push('SUPER_ADMIN_EMAIL debe ser un email válido.');
    if (
      settings.username.length < 3 ||
      settings.username.length > 50 ||
      !USERNAME_PATTERN.test(settings.username)
    )
      errors.push(
        'SUPER_ADMIN_USERNAME debe tener 3-50 caracteres (letras, números, _ . -).',
      );
    if (!STRONG_PASSWORD.test(settings.password))
      errors.push(
        'SUPER_ADMIN_PASSWORD debe tener 8-72 caracteres, con mayúscula, minúscula y número.',
      );
    if (!settings.name || settings.name.length > 100)
      errors.push('SUPER_ADMIN_NAME es obligatorio (máximo 100 caracteres).');
    if (!settings.surname || settings.surname.length > 100)
      errors.push(
        'SUPER_ADMIN_SURNAME es obligatorio (máximo 100 caracteres).',
      );

    if (errors.length)
      throw new Error(
        `Configuración del super admin inválida: ${errors.join(' ')}`,
      );
    return settings;
  }

  private async ensureRole(): Promise<Role> {
    const role = await this.roleRepository.findOne({
      where: { name: ROLES.SUPER_ADMIN },
      relations: { permissions: true },
      withDeleted: true,
    });
    if (!role)
      throw new Error(
        'No existe el rol SUPER_ADMIN para crear el super admin.',
      );

    role.active = true;
    role.deletedAt = null;
    role.permissions = await this.roleRepository.manager.find(Permission);
    return this.roleRepository.save(role);
  }

  private async ensureUser(settings: SuperAdminSettings, role: Role) {
    const user = await this.userRepository.findOne({
      where: { email: settings.email },
      withDeleted: true,
    });

    if (!user) {
      const usernameTaken = await this.userRepository.findOne({
        where: { username: settings.username },
        withDeleted: true,
      });
      if (usernameTaken)
        throw new Error(
          `No se pudo crear el super admin: el username '${settings.username}' ya lo usa otro usuario. Cambia SUPER_ADMIN_USERNAME.`,
        );

      await this.userRepository.save(
        this.userRepository.create({
          username: settings.username,
          email: settings.email,
          password: await this.cryptoService.encrypt(settings.password),
          name: settings.name,
          surname: settings.surname,
          role,
        }),
      );
      this.logger.log(`Usuario super admin creado: ${settings.email}`);
      return;
    }

    const passwordChanged = !(await this.cryptoService.compare(
      settings.password,
      user.password,
    ));

    user.role = role;
    user.blocked = false;
    user.deletedAt = null;
    if (passwordChanged)
      user.password = await this.cryptoService.encrypt(settings.password);
    await this.userRepository.save(user);

    if (passwordChanged) await this.refreshTokens.revokeAllForUser(user.id);
  }
}
