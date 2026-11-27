import { z } from 'zod'

export const leadFormSchema = z.object({
  title: z.string().min(2),
  source: z.string().optional(),
  description: z.string().optional(),
  primary_contact_name: z.string().min(1),
  primary_contact_email: z.string().email().optional().or(z.literal('')),
  primary_contact_phone: z.string().optional(),
})

export type LeadFormValues = z.infer<typeof leadFormSchema>