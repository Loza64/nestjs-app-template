import { AppException } from 'src/common/exceptions/app.exception';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import JwtPayload from 'src/common/models/jwt.payload';
import { User } from 'src/modules/user/domain/entity/user.entity';
import { AuthService } from 'src/modules/auth/services/auth.service';
import { ensureCanAuthenticate } from 'src/security/account-status';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly authService: AuthService,
    configService: ConfigService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: configService.get<string>('JWT_SECRET'),
      issuer: 'app-name',
      audience: ['web', 'mobile'],
    });
  }

  async validate({ sub }: JwtPayload): Promise<User> {
    const user = await this.authService.profile(sub);

    if (!user || user.deletedAt) {
      throw AppException.unauthorized('Credenciales inválidas.');
    }

    ensureCanAuthenticate(user);
    return user;
  }
}
