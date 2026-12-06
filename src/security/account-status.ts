import { AppException } from 'src/common/exceptions/app.exception';
import { User } from 'src/modules/user/domain/entity/user.entity';

export function ensureCanAuthenticate(user: User): void {
  if (user.blocked) throw AppException.forbidden('Usuario bloqueado.');
  if (!user.role?.active)
    throw AppException.forbidden('El rol del usuario está inactivo.');
}
