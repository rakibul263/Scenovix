import { z } from 'zod';

import { PASSWORD_MAX_LENGTH, passwordPolicySchema } from './auth.validation';

export const customerProfileUpdateSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  lastName: z.string().trim().min(1, 'Last name is required').max(80),
  displayName: z.string().trim().max(120).optional().or(z.literal('')),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[1-9]\d{6,14}$/, 'Phone number must be in valid E.164 format')
    .optional()
    .or(z.literal('')),
  preferredLanguage: z
    .string()
    .trim()
    .min(2, 'Preferred language code is required')
    .max(10)
    .optional(),
});

export const customerChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(PASSWORD_MAX_LENGTH),
    newPassword: passwordPolicySchema,
    confirmNewPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: 'New passwords do not match',
    path: ['confirmNewPassword'],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'New password must be different from your current password',
    path: ['newPassword'],
  });

export type CustomerProfileUpdateInput = z.infer<typeof customerProfileUpdateSchema>;
export type CustomerChangePasswordInput = z.infer<typeof customerChangePasswordSchema>;
