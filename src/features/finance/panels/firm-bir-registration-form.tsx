import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import {
  fetchFirmBirProfile,
  upsertFirmBirProfile,
  type FirmBirProfile,
} from '@/features/finance/firm-finance-api'
import { useFirm } from '@/features/firms/firm-provider'
import { formatUserError } from '@/lib/user-messages'

export function FirmBirRegistrationForm({ firmId }: { firmId: string }) {
  const queryClient = useQueryClient()
  const { hasPermission } = useFirm()
  const canEdit = hasPermission('firm.update') || hasPermission('settings.update')

  const profileQuery = useQuery({
    queryKey: ['firm-bir-profile', firmId],
    queryFn: () => fetchFirmBirProfile(firmId),
  })

  const [draft, setDraft] = useState<FirmBirProfile | null>(null)

  useEffect(() => {
    if (profileQuery.data && !draft) setDraft(profileQuery.data)
    if (profileQuery.data && draft?.is_seeded && !profileQuery.data.is_seeded) {
      setDraft(profileQuery.data)
    }
  }, [profileQuery.data, draft])

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!draft) return
      await upsertFirmBirProfile(firmId, draft)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['firm-bir-profile', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-bir-tax-summary', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-billing-overview', firmId] })
    },
  })

  if (profileQuery.isLoading || !draft) {
    return <p className="text-sm text-muted">Loading BIR profile…</p>
  }

  if (profileQuery.error) {
    return <Alert variant="error">{formatUserError(profileQuery.error, 'Could not load BIR profile.')}</Alert>
  }

  const patch = (patch: Partial<FirmBirProfile>) => setDraft((d) => (d ? { ...d, ...patch } : d))

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">BIR registration profile</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        {draft.is_seeded ? (
          <Alert variant="info" className="sm:col-span-2">
            Pre-filled from firm settings. Save to store your official BIR registration data.
          </Alert>
        ) : null}
        {saveMutation.error ? (
          <Alert variant="error" className="sm:col-span-2">
            {formatUserError(saveMutation.error, 'Could not save profile.')}
          </Alert>
        ) : null}
        <Field label="Registered business name">
          <Input
            value={draft.registered_name}
            disabled={!canEdit}
            onChange={(e) => patch({ registered_name: e.target.value })}
          />
        </Field>
        <Field label="Trade name">
          <Input value={draft.trade_name} disabled={!canEdit} onChange={(e) => patch({ trade_name: e.target.value })} />
        </Field>
        <Field label="TIN">
          <Input value={draft.tin} disabled={!canEdit} onChange={(e) => patch({ tin: e.target.value })} />
        </Field>
        <Field label="Branch code">
          <Input value={draft.branch_code} disabled={!canEdit} onChange={(e) => patch({ branch_code: e.target.value })} />
        </Field>
        <Field label="RDO">
          <Input value={draft.rdo} disabled={!canEdit} onChange={(e) => patch({ rdo: e.target.value })} />
        </Field>
        <Field label="VAT / Non-VAT">
          <Select
            value={draft.vat_status}
            disabled={!canEdit}
            onChange={(e) => patch({ vat_status: e.target.value as FirmBirProfile['vat_status'] })}
            className="h-10 w-full"
          >
            <option value="non_vat">Non-VAT (percentage tax)</option>
            <option value="vat">VAT-registered</option>
            <option value="zero_rated">Zero-rated</option>
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Registered address">
            <Input
              value={draft.registered_address}
              disabled={!canEdit}
              onChange={(e) => patch({ registered_address: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Invoice series prefix">
          <Input
            value={draft.invoice_series_prefix}
            disabled={!canEdit}
            onChange={(e) => patch({ invoice_series_prefix: e.target.value })}
          />
        </Field>
        <Field label="Next invoice number">
          <Input
            type="number"
            min={1}
            value={draft.invoice_next_number}
            disabled={!canEdit}
            onChange={(e) => patch({ invoice_next_number: Math.max(1, Number(e.target.value) || 1) })}
          />
        </Field>
        <Field label="Percentage tax rate (%)">
          <Input
            type="number"
            step="0.1"
            value={draft.percentage_tax_rate}
            disabled={!canEdit || draft.vat_status === 'vat'}
            onChange={(e) => patch({ percentage_tax_rate: Number(e.target.value) || 0 })}
          />
        </Field>
        {canEdit ? (
          <Button
            type="button"
            variant="primary"
            className="w-fit sm:col-span-2"
            loading={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            Save BIR profile
          </Button>
        ) : (
          <p className="sm:col-span-2 text-xs text-muted">Read-only — contact a firm administrator to update.</p>
        )}
      </CardContent>
    </Card>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <Label className="text-xs text-muted">{label}</Label>
      {children}
    </label>
  )
}