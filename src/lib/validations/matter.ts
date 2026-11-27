import { z } from 'zod'

export const matterStatuses = ['draft', 'active', 'on_hold', 'closed', 'archived'] as const
export const matterCategories = ['litigation', 'non_litigation'] as const
export const matterClientRoles = ['unknown', 'respondent', 'petitioner'] as const

export const matterFormSchema = z.object({
  title: z.string().min(2, 'Case title is required'),
  description: z.string().optional(),
  status: z.enum(matterStatuses),
  matter_category: z.enum(matterCategories),
  client_role: z.enum(matterClientRoles),
  practice_area_id: z.string().uuid().optional().or(z.literal('')),
  client_contact_id: z.string().uuid().optional().or(z.literal('')),
  lead_lawyer_user_id: z.string().uuid().optional().or(z.literal('')),
  paralegal_user_id: z.string().uuid().optional().or(z.literal('')),
  opened_on: z.string().optional(),
  court_name: z.string().optional(),
  court_branch: z.string().optional(),
  court_city: z.string().optional(),
  court_province: z.string().optional(),
  case_type: z.string().optional(),
  court_type: z.string().optional(),
  docket_number: z.string().optional(),
  jurisdiction: z.string().optional(),
  is_restricted: z.boolean(),
})

export type MatterFormValues = z.infer<typeof matterFormSchema>