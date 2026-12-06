import { describe, expect, it } from '@jest/globals';
import { CryptoService } from './crypto.service';

describe('CryptoService', () => {
  const crypto = new CryptoService();

  it('genera un hash bcrypt distinto en cada llamada que verifica solo la contraseña correcta', async () => {
    const first = await crypto.encrypt('Password123');
    const second = await crypto.encrypt('Password123');

    expect(first).not.toBe('Password123');
    expect(first).toMatch(/^\$2[aby]\$/);
    expect(first).not.toBe(second);
    await expect(crypto.compare('Password123', first)).resolves.toBe(true);
    await expect(crypto.compare('password123', first)).resolves.toBe(false);
  });
});
