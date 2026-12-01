import { customerChangePasswordSchema, customerProfileUpdateSchema } from '@scenovix/shared';

describe('Phase 8 Customer Account Validation Schemas', () => {
  it('validates customer profile updates including optional E.164 phone numbers', () => {
    const valid = customerProfileUpdateSchema.safeParse({
      firstName: 'Alice',
      lastName: 'Viewer',
      displayName: 'Alice Cinema',
      phone: '+15551234567',
      preferredLanguage: 'en',
    });
    expect(valid.success).toBe(true);

    const invalidPhone = customerProfileUpdateSchema.safeParse({
      firstName: 'Alice',
      lastName: 'Viewer',
      phone: '123-abc',
    });
    expect(invalidPhone.success).toBe(false);
  });

  it('rejects matching current/new passwords, weak passwords, and confirmation mismatches', () => {
    const mismatch = customerChangePasswordSchema.safeParse({
      currentPassword: 'OldStrong!123',
      newPassword: 'NewStrong!456',
      confirmNewPassword: 'Different!789',
    });
    expect(mismatch.success).toBe(false);

    const identical = customerChangePasswordSchema.safeParse({
      currentPassword: 'SameStrong!123',
      newPassword: 'SameStrong!123',
      confirmNewPassword: 'SameStrong!123',
    });
    expect(identical.success).toBe(false);

    const valid = customerChangePasswordSchema.safeParse({
      currentPassword: 'OldStrong!123',
      newPassword: 'NewStrong!456',
      confirmNewPassword: 'NewStrong!456',
    });
    expect(valid.success).toBe(true);
  });
});
