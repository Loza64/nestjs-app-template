import { AppException } from 'src/common/exceptions/app.exception';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import JwtPayload from 'src/common/models/jwt.payload';
import { User } from 'src/modules/user/domain/entity/user.entity';
import { Role } from 'src/modules/role/domain/entity/role.entity';
import { CryptoService } from 'src/integrations/crypto/crypto.service';
import {
  ChangePasswordDto,
  SignUpDto,
  UpdateProfileDto,
} from '../domain/dto/payload.dto';
import { RefreshTokenService } from 'src/modules/refresh_token/service/refresh_token.service';
import { UploadService } from 'src/modules/upload/service/upload.service';
import { ROLES } from 'src/common/constants/roles';
import { ensureCanAuthenticate } from 'src/security/account-status';

const SIGNUP_ROLE_NAME = ROLES.USER;

const INVALID_CREDENTIALS = 'Credenciales inválidas.';

export interface AuthSession {
  token: string;
  refreshToken: string;
  data: User;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly repo: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly cryptoService: CryptoService,
    private readonly refreshTokenService: RefreshTokenService,
    private readonly uploadService: UploadService,
  ) {}

  private dummyHash?: Promise<string>;

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.cryptoService.encrypt(
      'dummy-password-for-timing-protection',
    );
    return this.dummyHash;
  }

  private signToken(userId: number): string {
    return this.jwtService.sign<JwtPayload>({ sub: userId });
  }

  async signUp(data: SignUpDto): Promise<AuthSession> {
    await this.ensureUnique(data.username, data.email);

    const signupRole = await this.repo.manager
      .getRepository(Role)
      .findOneBy({ name: SIGNUP_ROLE_NAME, active: true });

    if (!signupRole)
      throw AppException.conflict(
        'El registro no está disponible: falta el rol por defecto.',
      );

    const hashedPassword = await this.cryptoService.encrypt(data.password);

    const user = this.repo.create({
      ...data,
      password: hashedPassword,
      role: { id: signupRole.id },
    });

    const savedUser = await this.repo.save(user);
    const refreshToken = await this.refreshTokenService.issue(savedUser);

    return {
      token: this.signToken(savedUser.id),
      refreshToken,
      data: savedUser,
    };
  }

  async login(username: string, password: string): Promise<AuthSession> {
    const user = await this.repo.findOne({
      where: [{ username }, { email: username }],
      relations: { role: { permissions: true }, photo: true },
    });

    const validPassword = await this.cryptoService.compare(
      password,
      user?.password ?? (await this.getDummyHash()),
    );

    if (!user || !validPassword) {
      throw AppException.unauthorized(INVALID_CREDENTIALS);
    }

    ensureCanAuthenticate(user);

    const refreshToken = await this.refreshTokenService.issue(user);

    return {
      token: this.signToken(user.id),
      refreshToken,
      data: user,
    };
  }

  async refresh(incomingToken: string): Promise<AuthSession> {
    const { refreshToken, user } =
      await this.refreshTokenService.rotate(incomingToken);

    return {
      token: this.signToken(user.id),
      refreshToken,
      data: user,
    };
  }

  async logout(incomingToken: string): Promise<void> {
    await this.refreshTokenService.revoke(incomingToken);
  }

  async profile(id: number): Promise<User | null> {
    return this.repo.findOne({
      where: { id },
      relations: { role: { permissions: true }, photo: true },
    });
  }

  async updateProfile(id: number, data: UpdateProfileDto): Promise<User> {
    const profile = await this.loadProfile(id);
    const username = data.username ?? profile.username;
    const email = data.email ?? profile.email;

    if (
      profile.role?.name === ROLES.SUPER_ADMIN &&
      (username !== profile.username || email !== profile.email)
    )
      throw AppException.conflict(
        'El usuario y el email del super admin se definen en las variables de entorno.',
      );
    await this.ensureUnique(username, email, id);

    const { photo, ...rest } = data;
    if (photo) await this.assignPhoto(profile, photo.id);

    Object.assign(profile, rest);
    return this.repo.save(profile);
  }

  async updatePhoto(id: number, photoId: number): Promise<User> {
    const profile = await this.loadProfile(id);
    await this.assignPhoto(profile, photoId);
    return this.repo.save(profile);
  }

  async removePhoto(id: number): Promise<User> {
    const profile = await this.loadProfile(id);
    profile.photo = null;
    return this.repo.save(profile);
  }

  private async ensureUnique(
    username: string,
    email: string,
    excludeId?: number,
  ): Promise<void> {
    const byEmail = await this.repo.findOne({ where: { email } });
    if (byEmail && byEmail.id !== excludeId)
      throw AppException.conflict('El email ya está en uso.');
    const byUsername = await this.repo.findOne({ where: { username } });
    if (byUsername && byUsername.id !== excludeId)
      throw AppException.conflict('El nombre de usuario ya está en uso.');
  }

  private async loadProfile(id: number): Promise<User> {
    const profile = await this.repo.findOne({
      where: { id },
      relations: { role: { permissions: true }, photo: true },
    });
    if (!profile) throw AppException.notFound('Usuario no encontrado.');
    return profile;
  }

  private async assignPhoto(profile: User, photoId: number): Promise<void> {
    if (photoId === profile.photo?.id) return;
    profile.photo = await this.uploadService.resolve(photoId, {
      ownerId: profile.id,
      resourceTypes: ['image'],
    });
  }

  async updatePassword(id: number, data: ChangePasswordDto): Promise<void> {
    const user = await this.repo.findOne({
      where: { id },
      relations: { role: true },
    });
    if (!user) throw AppException.notFound('Usuario no encontrado.');

    if (user.role?.name === ROLES.SUPER_ADMIN)
      throw AppException.conflict(
        'La contraseña del super admin se define en la variable de entorno SUPER_ADMIN_PASSWORD.',
      );

    const isValid = await this.cryptoService.compare(
      data.currentPassword,
      user.password,
    );
    if (!isValid)
      throw AppException.badRequest('La contraseña actual es incorrecta.');
    if (data.newPassword !== data.confirmNewPassword)
      throw AppException.badRequest(
        'La confirmación de contraseña no coincide.',
      );
    if (data.newPassword === data.currentPassword)
      throw AppException.badRequest(
        'La nueva contraseña debe ser distinta de la actual.',
      );

    user.password = await this.cryptoService.encrypt(data.newPassword);
    await this.repo.save(user);
    await this.refreshTokenService.revokeAllForUser(id);
  }
}
