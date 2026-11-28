import { z } from 'zod'
import { REGISTRATION_ROLES, TEAM_SIZE_OPTIONS, COUNTRY_OPTIONS } from '@/features/registration/registration-constants'

const passwordSchema = z
  .string()
  .min(12, 'Use at least 12 characters')
  .regex(/[a-z]/, 'Include a lowercase letter')
  .regex(/[A-Z]/, 'Include an uppercase letter')
  .regex(/[0-9]/, 'Include a number')

export const registrationStepOneSchema = z
  .object({
    fullName: z.string().min(2, 'Enter your full name'),
    email: z.string().email('Enter a valid work email'),
    phone: z.string().optional(),
    role: z.enum(REGISTRATION_ROLES, { message: 'Select your role' }),
    firmName: z.string().min(2, 'Enter your firm or company name'),
    teamSize: z.enum(TEAM_SIZE_OPTIONS, { message: 'Select team size' }),
    country: z.enum(COUNTRY_OPTIONS, { message: 'Select country / region' }),
    currency: z.enum(['USD', 'PHP']),
    password: passwordSchema,
    confirmPassword: z.string(),
    goals: z.string().optional(),
    agreedToTerms: z.boolean().refine((v) => v === true, {
      message: 'You must agree to the Terms of Service and Privacy Policy',
    }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords must match',
    path: ['confirmPassword'],
  })

export type RegistrationStepOneValues = z.infer<typeof registrationStepOneSchema>

export function passwordStrengthScore(password: string): 0 | 1 | 2 | 3 {
  if (password.length === 0) return 0
  let score = 0
  if (password.length >= 12) score += 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1
  if (/[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1
  return Math.min(3, score) as 0 | 1 | 2 | 3
}