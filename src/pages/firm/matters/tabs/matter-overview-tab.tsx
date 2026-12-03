import type { MatterRecord } from '@/features/matters/matter-workspace-layout'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Alert } from '@/components/ui/alert'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { SaveSuccessModal } from '@/components/ui/save-success-modal'
import {
  MatterBillingCurrencyField,
  MatterCaseDetailsFields,
  MatterFormSection,
  MatterInformationFields,
  MatterTypePicker,
} from '@/features/matters/matter-form-sections'
import { litigationPayloadFromForm, matterHasLitigationData } from '@/features/matters/matter-litigation'
import { SAVE_SUCCESS, formatUserError } from '@/lib/user-messages'
import { matterFormSchema, type MatterFormValues } from '@/lib/validations/matter'
import { useFirm } from '@/features/firms/firm-provider'
import { supabase } from '@/lib/supabase'
import type { MatterCategory, MatterStatus } from '@/types/database'

function matterToFormValues(matter: MatterRecord): MatterFormValues {
  return {
    title: matter.title,
    description: matter.description ?? '',
    status: matter.status as MatterStatus,
    matter_category: matter.matter_category,
    client_role: matter.client_role,
    client_contact_id: matter.client_contact_id ?? '',
    lead_lawyer_user_id: matter.responsible_user_id ?? '',
    paralegal_user_id: '',
    case_title: matter.case_title ?? '',
    court_name: matter.court_name ?? '',
    court_branch: matter.court_branch ?? '',
    court_city: matter.court_city ?? '',
    court_province: matter.court_province ?? '',
    case_type: matter.case_type ?? '',
    court_type: matter.court_type ?? '',
    docket_number: matter.docket_number ?? '',
    jurisdiction: matter.jurisdiction ?? '',
    is_restricted: matter.is_restricted,
    billing_currency:
      matter.billing_currency === 'USD' ? 'USD' : matter.billing_currency === 'PHP' ? 'PHP' : '',
  }
}

export function MatterOverviewTab({
  matter,
  refetch,
}: {
  matter: MatterRecord
  refetch: () => void
}) {
  const { hasPermission } = useFirm()
  const canEdit = hasPermission('matter.edit')
  const [success, setSuccess] = useState<{ title: string; message: string } | null>(null)
  const [pendingCategory, setPendingCategory] = useState<MatterCategory | null>(null)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [archiving, setArchiving] = useState(false)

  const form = useForm<MatterFormValues>({
    resolver: zodResolver(matterFormSchema),
    defaultValues: matterToFormValues(matter),
  })

  const matterCategory = form.watch('matter_category')

  useEffect(() => {
    if (form.formState.isDirty) return
    form.reset(matterToFormValues(matter))
  }, [matter.id, matter.updated_at, matter, form])

  const onCategoryChange = (next: MatterCategory) => {
    const current = form.getValues('matter_category')
    if (current === 'litigation' && next === 'non_litigation' && matterHasLitigationData({ ...matter, ...form.getValues() })) {
      setPendingCategory(next)
      setConfirmArchive(true)
      return
    }
    form.setValue('matter_category', next)
  }

  const confirmCategoryDowngrade = async () => {
    if (!pendingCategory) return
    setArchiving(true)
    const { error } = await supabase.rpc('archive_and_clear_matter_litigation', {
      p_matter_id: matter.id,
      p_reason: 'Changed to non-litigation matter type',
    })
    setArchiving(false)
    if (error) {
      form.setError('root', {
        message: formatUserError(error, 'Could not archive litigation details.'),
      })
      setConfirmArchive(false)
      setPendingCategory(null)
      return
    }
    form.setValue('matter_category', pendingCategory)
    form.setValue('case_title', '')
    form.setValue('docket_number', '')
    form.setValue('court_name', '')
    form.setValue('court_branch', '')
    form.setValue('court_city', '')
    form.setValue('court_province', '')
    form.setValue('case_type', '')
    form.setValue('court_type', '')
    form.setValue('jurisdiction', '')
    form.setValue('client_role', 'unknown')
    setConfirmArchive(false)
    setPendingCategory(null)
    void refetch()
  }

  const onSave = form.handleSubmit(async (values) => {
    const prevStatus = matter.status
    const litigation = litigationPayloadFromForm(values.matter_category, values)
    const { error } = await supabase
      .from('matters')
      .update({
        title: values.title.trim(),
        description: values.description?.trim() || null,
        status: values.status,
        matter_category: values.matter_category,
        ...litigation,
        billing_currency:
          values.billing_currency === 'USD' || values.billing_currency === 'PHP' ? values.billing_currency : null,
      })
      .eq('id', matter.id)
    if (error) {
      form.setError('root', { message: formatUserError(error, 'Could not save changes to this matter.') })
      return
    }
    if (prevStatus !== values.status) {
      await supabase.from('matter_status_history').insert({
        firm_id: matter.firm_id as string,
        matter_id: matter.id,
        from_status: prevStatus as MatterStatus,
        to_status: values.status,
        changed_by: (await supabase.auth.getUser()).data.user?.id,
      })
    }
    await supabase.rpc('log_audit_event', {
      p_firm_id: matter.firm_id,
      p_action: 'matter.updated',
      p_entity_type: 'matter',
      p_entity_id: matter.id,
    })
    form.reset(values)
    setSuccess(SAVE_SUCCESS.matterUpdated)
    void refetch()
  })

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <SaveSuccessModal
        open={Boolean(success)}
        title={success?.title ?? ''}
        message={success?.message}
        onClose={() => setSuccess(null)}
      />
      <ConfirmDialog
        open={confirmArchive}
        title="Remove litigation details?"
        message="Changing to a non-litigation matter will archive existing case details (case title, docket, court information). Historical snapshots are preserved."
        confirmLabel="Archive and continue"
        variant="danger"
        loading={archiving}
        onConfirm={() => void confirmCategoryDowngrade()}
        onCancel={() => {
          setConfirmArchive(false)
          setPendingCategory(null)
        }}
      />
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Matter information</CardTitle>
        </CardHeader>
        <CardContent>
          {!canEdit ? (
            <dl className="grid gap-4 sm:grid-cols-2">
              <Item label="Matter number" value={matter.reference_number} />
              <Item label="Matter name" value={matter.title} />
              <Item label="Matter type" value={matter.matter_category === 'litigation' ? 'Litigation' : 'Non-litigation'} />
              <Item label="Status" value={matter.status.replaceAll('_', ' ')} />
              <Item
                label="Billing currency"
                value={matter.billing_currency === 'USD' ? 'USD' : matter.billing_currency === 'PHP' ? 'PHP' : 'Firm default'}
              />
              {matter.matter_category === 'litigation' ? (
                <>
                  <Item label="Case title" value={matter.case_title ?? '—'} />
                  <Item label="Docket / case number" value={matter.docket_number ?? '—'} />
                </>
              ) : null}
            </dl>
          ) : (
            <form className="space-y-6" onSubmit={onSave}>
              {form.formState.errors.root ? (
                <Alert variant="error">{form.formState.errors.root.message}</Alert>
              ) : null}

              <MatterFormSection title="Matter type">
                <MatterTypePicker value={matterCategory} onChange={onCategoryChange} />
              </MatterFormSection>

              <MatterFormSection title="General">
                <Item label="Matter number" value={matter.reference_number} className="mb-4" />
                <MatterInformationFields
                  register={form.register}
                  errors={form.formState.errors}
                  showStatus
                />
                <div className="mt-4">
                  <Label htmlFor="description">Description</Label>
                  <textarea
                    id="description"
                    className="mt-1 min-h-[80px] w-full rounded-md border border-border px-3 py-2 text-sm"
                    {...form.register('description')}
                  />
                </div>
                <div className="mt-4 max-w-xs">
                  <MatterBillingCurrencyField register={form.register} />
                </div>
              </MatterFormSection>

              {matterCategory === 'litigation' ? (
                <MatterFormSection title="Case details">
                  <MatterCaseDetailsFields
                    register={form.register}
                    errors={form.formState.errors}
                    watch={form.watch}
                    setValue={form.setValue}
                  />
                </MatterFormSection>
              ) : null}

              <Button type="submit" loading={form.formState.isSubmitting}>
                Save changes
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function Item({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={`flex justify-between gap-4 border-b border-border/60 py-1 ${className ?? ''}`}>
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium text-midnight-navy">{value}</dd>
    </div>
  )
}