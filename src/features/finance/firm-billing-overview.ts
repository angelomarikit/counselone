import { z } from 'zod'

const overviewSchema = z.object({
  currency: z.string(),
  has_activity: z.boolean().optional(),
  kpis: z.object({
    total_invoiced: z.number(),
    total_collections: z.number(),
    outstanding: z.number(),
    overdue: z.number(),
    unbilled_fees: z.number(),
    total_expenses: z.number(),
    retainer_balances: z.number().optional(),
    estimated_tax: z.number().optional(),
  }),
  revenue_vs_collections: z.array(
    z.object({
      month: z.string(),
      revenue: z.number(),
      collections: z.number(),
    }),
  ),
  ar_aging: z.array(z.object({ bucket: z.string(), amount: z.number() })),
  recent_transactions: z.array(
    z.object({
      id: z.string(),
      date: z.string(),
      type: z.string(),
      ref: z.string(),
      client: z.string(),
      amount: z.number(),
    }),
  ),
})

export type FirmBillingOverview = z.infer<typeof overviewSchema>

export function parseFirmBillingOverview(data: unknown): FirmBillingOverview {
  return overviewSchema.parse(data)
}