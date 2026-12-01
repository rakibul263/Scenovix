import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const passwordService = new PasswordService();

  it('hashes passwords using Argon2id and verifies matching plaintext', async () => {
    const hash = await passwordService.hash('Scenovix!2026');

    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(hash).not.toContain('Scenovix!2026');
    await expect(passwordService.verify(hash, 'Scenovix!2026')).resolves.toBe(true);
    await expect(passwordService.verify(hash, 'WrongPassword!1')).resolves.toBe(false);
  });
});
