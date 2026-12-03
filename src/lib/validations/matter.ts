import { z } from 'zod'

export const matterStatuses = ['draft', 'active', 'on_hold', 'closed', 'archived'] as const
export const matterCategories = ['litigation', 'non_litigation'] as const
export const matterClientRoles = ['unknown', 'respondent', 'petitioner'] as const

export const matterFormSchema = z
  .object({
    title: z.string().min(2, 'Matter name is required'),
    description: z.string().optional(),
    status: z.enum(matterStatuses),
    matter_category: z.enum(matterCategories),
    client_role: z.enum(matterClientRoles),
    client_contact_id: z.string().uuid().optional().or(z.literal('')),
    lead_lawyer_user_id: z.string().uuid().optional().or(z.literal('')),
    paralegal_user_id: z.string().uuid().optional().or(z.literal('')),
    opened_on: z.string().optional(),
    case_title: z.string().optional(),
    court_name: z.string().optional(),
    court_branch: z.string().optional(),
    court_city: z.string().optional(),
    court_province: z.string().optional(),
    case_type: z.string().optional(),
    court_type: z.string().optional(),
    docket_number: z.string().optional(),
    jurisdiction: z.string().optional(),
    is_restricted: z.boolean(),
    billing_currency: z.enum(['PHP', 'USD']).optional().or(z.literal('')),
  })
  .superRefine((data, ctx) => {
    if (data.matter_category === 'litigation') {
      const caseTitle = data.case_title?.trim() ?? ''
      if (caseTitle.length < 2) {
        ctx.addIssue({
          code: 'custom',
          message: 'Case title is required for litigation matters',
          path: ['case_title'],
        })
      }
    }
  })

export type MatterFormValues = z.infer<typeof matterFormSchema>