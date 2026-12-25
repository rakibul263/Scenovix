import { z } from 'zod';

import { EMPLOYEE_ROLE_CODES, RoleCode } from '../enums/auth.enum';
import { passwordPolicySchema } from './auth.validation';

export const OPERATING_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;

export const BRANCH_STATUS_VALUES = ['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'ARCHIVED'] as const;

export const EMPLOYEE_CREATE_STATUS_VALUES = ['ACTIVE', 'PENDING_VERIFICATION'] as const;

const optionalTrimmedString = (max: number) =>
  z.string().trim().max(max).optional().or(z.literal(''));

export const createBranchSchema = z.object({
  name: z.string().trim().min(2, 'Branch name is required').max(150),
  code: z
    .string()
    .trim()
    .min(2, 'Branch code is required')
    .max(32)
    .regex(/^[A-Z0-9_-]+$/i, 'Branch code may contain letters, numbers, hyphens, and underscores'),
  slug: z
    .string()
    .trim()
    .min(2, 'Slug is required')
    .max(160)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens'),
  description: optionalTrimmedString(2000),
  logoUrl: z.string().trim().url('Logo URL must be a valid URL').optional().or(z.literal('')),
  email: z.string().trim().email('Invalid contact email').max(255).optional().or(z.literal('')),
  phone: optionalTrimmedString(32),
  alternativePhone: optionalTrimmedString(32),
  website: z.string().trim().url('Website must be a valid URL').optional().or(z.literal('')),
  country: z.string().trim().min(2, 'Country is required').max(100),
  stateDivision: optionalTrimmedString(100),
  city: z.string().trim().min(2, 'City is required').max(100),
  area: optionalTrimmedString(100),
  address: z.string().trim().min(4, 'Address is required').max(500),
  postalCode: optionalTrimmedString(24),
  latitude: z.string().trim().optional().or(z.literal('')),
  longitude: z.string().trim().optional().or(z.literal('')),
  timezone: z.string().trim().min(2, 'Timezone is required').max(64),
  currency: z.string().trim().length(3, 'Currency must be a 3-letter ISO code').default('BDT'),
  openingTime: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Use HH:MM format'),
  closingTime: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Use HH:MM format'),
  operatingDays: z.array(z.enum(OPERATING_DAYS)).min(1, 'Select at least one operating day'),
  status: z.enum(['ACTIVE', 'INACTIVE', 'MAINTENANCE']).default('ACTIVE'),
  managerUserId: z.string().uuid().optional().or(z.literal('')),
  newManager: z
    .object({
      fullName: z.string().trim().min(2).max(150),
      email: z.string().trim().email().max(255),
      phone: optionalTrimmedString(32),
      employeeCode: z.string().trim().min(2).max(32),
    })
    .optional(),
});

export const updateBranchSchema = createBranchSchema.partial().omit({ newManager: true });

export const createEmployeeSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(150),
  email: z.string().trim().toLowerCase().email('Valid email is required').max(255),
  phone: optionalTrimmedString(32),
  employeeCode: z.string().trim().min(2, 'Employee ID is required').max(32),
  jobTitle: optionalTrimmedString(100),
  branchId: z.string().uuid('Select a valid branch'),
  roleCode: z.enum([
    RoleCode.BranchManager,
    RoleCode.BranchSupervisor,
    RoleCode.Cashier,
    RoleCode.TicketOperator,
  ] as [
    typeof RoleCode.BranchManager,
    typeof RoleCode.BranchSupervisor,
    typeof RoleCode.Cashier,
    typeof RoleCode.TicketOperator,
  ]),
  accountStatus: z.enum(EMPLOYEE_CREATE_STATUS_VALUES).default('PENDING_VERIFICATION'),
});

export const updateEmployeeSchema = z.object({
  fullName: z.string().trim().min(2).max(150).optional(),
  phone: optionalTrimmedString(32),
  jobTitle: optionalTrimmedString(100),
});

export const resetEmployeePasswordSchema = z
  .object({
    newPassword: passwordPolicySchema,
    confirmPassword: z.string(),
    reason: optionalTrimmedString(500),
    revokeSessions: z.boolean().default(true),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const acceptEmployeeInvitationSchema = z
  .object({
    token: z.string().trim().min(16, 'Invitation token is invalid').max(256),
    password: passwordPolicySchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const updateSystemSettingsSchema = z.object({
  general: z.object({
    platformName: z.string().trim().min(2).max(120),
    platformLogoUrl: z.string().trim().url().optional().or(z.literal('')),
    defaultTimezone: z.string().trim().min(2).max(64),
    defaultCurrency: z.string().trim().length(3),
    defaultLanguage: z.string().trim().min(2).max(16),
  }),
  regional: z.object({
    country: z.string().trim().min(2).max(100),
    dateFormat: z.string().trim().min(4).max(32),
    timeFormat: z.enum(['12h', '24h']),
    currencyDisplayFormat: z.string().trim().min(3).max(32),
  }),
  platform: z.object({
    maintenanceMode: z.boolean(),
    customerRegistrationEnabled: z.boolean(),
    defaultHoldDurationSeconds: z.coerce.number().int().min(60).max(3600),
    maxSeatsPerBooking: z.coerce.number().int().min(1).max(30),
  }),
  notifications: z.object({
    emailEnabled: z.boolean(),
    bookingConfirmationEnabled: z.boolean(),
    employeeInviteEnabled: z.boolean(),
  }),
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
export type ResetEmployeePasswordInput = z.infer<typeof resetEmployeePasswordSchema>;
export type AcceptEmployeeInvitationInput = z.infer<typeof acceptEmployeeInvitationSchema>;
export type UpdateSystemSettingsInput = z.infer<typeof updateSystemSettingsSchema>;

export const ALLOWED_EMPLOYEE_ROLES = EMPLOYEE_ROLE_CODES;
