import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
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

const SIGNUP_ROLE_NAME = 'USER';

const INVALID_CREDENTIALS = 'Usuario o contraseña incorrectos';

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
    const existing = await this.repo.findOne({
      where: [{ username: data.username }, { email: data.email }],
    });

    if (existing)
      throw new ConflictException('Username o email ya están en uso');

    const signupRole = await this.repo.manager
      .getRepository(Role)
      .findOneBy({ name: SIGNUP_ROLE_NAME, active: true });

    if (!signupRole)
      throw new ServiceUnavailableException(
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
      where: { username },
      relations: { role: { permissions: true } },
    });

    const validPassword = await this.cryptoService.compare(
      password,
      user?.password ?? (await this.getDummyHash()),
    );

    if (!user || !validPassword) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    if (user.deletedAt !== null) {
      throw new UnauthorizedException('Account is deactivated');
    }

    if (user.blocked) {
      throw new UnauthorizedException('Account is blocked');
    }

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

  private async loadProfile(id: number): Promise<User> {
    const profile = await this.repo.findOne({
      where: { id },
      relations: { role: { permissions: true }, photo: true },
    });
    if (!profile) throw new NotFoundException('Profile not found');
    return profile;
  }

  private async assignPhoto(profile: User, photoId: number): Promise<void> {
    if (photoId === profile.photo?.id) return;
    profile.photo = await this.uploadService.resolve(photoId, {
      ownerId: profile.id,
      resourceTypes: ['image'],
    });
  }

  async updatePassword(id: number, data: ChangePasswordDto): Promise<User> {
    const user = await this.repo.findOne({
      where: { id },
      relations: { role: true, photo: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const isValid = await this.cryptoService.compare(
      data.currentPassword,
      user.password,
    );
    if (!isValid)
      throw new BadRequestException('La contraseña actual es incorrecta');

    user.password = await this.cryptoService.encrypt(data.newPassword);
    return this.repo.save(user);
  }
}
