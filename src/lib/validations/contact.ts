import { z } from 'zod'

export const contactPersonSchema = z.object({
  id: z.string().optional(),
  full_name: z.string().min(1, 'Name is required'),
  email: z.string().email('Enter a valid email').optional().or(z.literal('')),
  phone: z.string().optional(),
  job_title: z.string().optional(),
  receives_invoices: z.boolean(),
})

export type ContactPersonFormValues = z.infer<typeof contactPersonSchema>

export const contactFormSchema = z.object({
  kind: z.enum(['person', 'organization']),
  display_name: z.string().min(1, 'Name is required'),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().optional(),
  organization_name: z.string().optional(),
  job_title: z.string().optional(),
  is_client: z.boolean(),
  notes: z.string().optional(),
  billing_currency: z.enum(['PHP', 'USD']).optional(),
  default_hourly_rate: z
    .string()
    .optional()
    .refine((v) => !v?.trim() || (Number(v) > 0 && Number.isFinite(Number(v))), {
      message: 'Enter a positive hourly rate or leave blank',
    }),
  persons: z.array(contactPersonSchema).optional(),
})

export type ContactFormValues = z.infer<typeof contactFormSchema>

export function parseContactHourlyRate(raw: string | undefined): number | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  const n = Number(trimmed)
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null
}