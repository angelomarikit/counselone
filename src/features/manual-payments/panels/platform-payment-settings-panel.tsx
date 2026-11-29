import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { GripVertical, Plus, QrCode, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import {
  archivePlatformPaymentMethod,
  fetchPlatformPaymentMethods,
  formatPaymentMethodRpcError,
  uploadPaymentMethodQr,
  upsertPlatformPaymentMethod,
} from '@/features/manual-payments/manual-payment-api'
import { mapConfigToUpsert, mapDbMethodToConfig } from '@/features/manual-payments/manual-payment-mappers'
import type { ManualPaymentMethodConfig, ManualPaymentMethodType } from '@/features/manual-payments/manual-payment-types'
import {
  loadPaymentMethods,
  MANUAL_PAYMENT_OFFLINE_NOTICE,
  MANUAL_PAYMENT_PHASE1_NOTICE,
} from '@/features/manual-payments/payment-method-session'

export function PlatformPaymentSettingsPanel() {
  const queryClient = useQueryClient()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<ManualPaymentMethodConfig | null>(null)
  const [pendingQr, setPendingQr] = useState<File | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const listQuery = useQuery({
    queryKey: ['platform-payment-methods'],
    queryFn: async () => {
      const rows = await fetchPlatformPaymentMethods(false)
      return rows.map(mapDbMethodToConfig)
    },
    retry: false,
  })

  const methods = listQuery.isSuccess ? listQuery.data : loadPaymentMethods()
  const offline = listQuery.isError

  useEffect(() => {
    if (!editingId && methods.length) {
      const first = methods.find((m) => m.enabled) ?? methods[0]!
      setEditingId(first.id)
      setDraft({ ...first })
    }
  }, [editingId, methods])

  const editing = useMemo(() => {
    if (draft && draft.id === editingId) return draft
    const base = methods.find((m) => m.id === editingId)
    return base ? { ...base } : null
  }, [draft, editingId, methods])

  const usedProcessorTypes = useMemo(() => {
    const taken = new Set<ManualPaymentMethodType>()
    for (const m of methods) {
      if (m.archived || m.type === 'custom') continue
      if (m.id !== editingId) taken.add(m.type)
    }
    return taken
  }, [methods, editingId])

  const canPersistDelete = editingId != null && isUuid(editingId)

  const selectMethod = (id: string) => {
    const row = methods.find((m) => m.id === id)
    if (!row) return
    setEditingId(id)
    setDraft({ ...row })
    setPendingQr(null)
    setSaveError(null)
  }

  const patchDraft = (patch: Partial<ManualPaymentMethodConfig>) => {
    if (!editing) return
    setDraft({ ...editing, ...patch })
  }

  const addCustom = () => {
    const id = `custom-${Date.now()}`
    const row: ManualPaymentMethodConfig = {
      id,
      type: 'custom',
      name: 'Custom payment method',
      accountHolder: '',
      accountNumber: '',
      instructions: '',
      sortOrder: methods.length + 1,
      enabled: false,
    }
    setEditingId(id)
    setDraft(row)
    setPendingQr(null)
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!editing || offline) return
      if (editing.type !== 'custom' && usedProcessorTypes.has(editing.type)) {
        throw new Error(formatPaymentMethodRpcError('payment_method_type_exists'))
      }
      const payload = mapConfigToUpsert(editing)
      let methodId = await upsertPlatformPaymentMethod(payload)
      if (pendingQr) {
        const qrPath = await uploadPaymentMethodQr(methodId, pendingQr)
        await upsertPlatformPaymentMethod({ ...payload, id: methodId, qr_storage_path: qrPath })
      }
      return methodId
    },
    onSuccess: async (methodId) => {
      setPendingQr(null)
      setSaveError(null)
      if (methodId && editingId && !isUuid(editingId)) {
        setEditingId(methodId)
        setDraft((prev) => (prev ? { ...prev, id: methodId } : prev))
      }
      await queryClient.invalidateQueries({ queryKey: ['platform-payment-methods'] })
    },
    onError: (e: Error) => setSaveError(formatPaymentMethodRpcError(e.message)),
  })

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!editingId || offline) return
      if (isUuid(editingId)) {
        await archivePlatformPaymentMethod(editingId)
      }
    },
    onSuccess: async () => {
      setConfirmDelete(false)
      setEditingId(null)
      setDraft(null)
      setPendingQr(null)
      setSaveError(null)
      await queryClient.invalidateQueries({ queryKey: ['platform-payment-methods'] })
    },
    onError: (e: Error) => {
      setConfirmDelete(false)
      setSaveError(formatPaymentMethodRpcError(e.message))
    },
  })

  const onQrUpload = (file: File | undefined) => {
    if (!file || !editing) return
    setPendingQr(file)
    const reader = new FileReader()
    reader.onload = () => patchDraft({ qrImageUrl: String(reader.result) })
    reader.readAsDataURL(file)
  }

  return (
    <div className="space-y-6">
      <PlatformFinanceNotice />
      <Alert variant="info">{MANUAL_PAYMENT_PHASE1_NOTICE}</Alert>
      {offline ? <Alert variant="warning">{MANUAL_PAYMENT_OFFLINE_NOTICE}</Alert> : null}
      {saveError ? <Alert variant="error">{saveError}</Alert> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between border-b border-border">
            <CardTitle className="text-base">Payment methods</CardTitle>
            <Button type="button" size="sm" variant="ghost" onClick={addCustom} aria-label="Add method" disabled={offline}>
              <Plus className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="divide-y divide-border p-0">
            {methods
              .filter((m) => !m.archived)
              .sort((a, b) => a.sortOrder - b.sortOrder)
              .map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-warm-ivory/50"
                  onClick={() => selectMethod(m.id)}
                >
                  <GripVertical className="h-4 w-4 text-muted" aria-hidden />
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-midnight-navy/10 text-xs font-bold text-midnight-navy">
                    {m.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-midnight-navy">{m.name}</p>
                    <p className="text-xs text-muted">Manual payment verification</p>
                  </div>
                  <span className={m.enabled ? 'text-xs text-success' : 'text-xs text-muted'}>
                    {m.enabled ? 'Enabled' : 'Disabled'}
                  </span>
                </button>
              ))}
          </CardContent>
        </Card>

        {editing ? (
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="text-base">Payment method configuration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-6">
              <Field label="Payment method name">
                <Input value={editing.name} onChange={(e) => patchDraft({ name: e.target.value })} />
              </Field>
              <Field label="Type">
                <Select
                  value={editing.type}
                  onChange={(e) => patchDraft({ type: e.target.value as ManualPaymentMethodType })}
                  className="h-10 w-full"
                >
                  <ProcessorOption value="gcash" label="GCash" taken={usedProcessorTypes} current={editing.type} />
                  <ProcessorOption value="maya" label="Maya" taken={usedProcessorTypes} current={editing.type} />
                  <ProcessorOption value="qrph" label="QR Ph" taken={usedProcessorTypes} current={editing.type} />
                  <ProcessorOption value="bank" label="Bank transfer" taken={usedProcessorTypes} current={editing.type} />
                  <option value="custom">Custom</option>
                </Select>
                {editing.type !== 'custom' && usedProcessorTypes.has(editing.type) ? (
                  <p className="text-xs text-error">This processor is already in the list. Choose another type.</p>
                ) : null}
              </Field>
              <Field label="Account holder name">
                <Input
                  placeholder="Enter registered account name"
                  value={editing.accountHolder}
                  onChange={(e) => patchDraft({ accountHolder: e.target.value })}
                />
              </Field>
              <Field label="Account number">
                <Input
                  placeholder="09XX XXX XXXX"
                  value={editing.accountNumber}
                  onChange={(e) => patchDraft({ accountNumber: e.target.value })}
                />
              </Field>
              {editing.type === 'bank' ? (
                <Field label="Bank name">
                  <Input value={editing.bankName ?? ''} onChange={(e) => patchDraft({ bankName: e.target.value })} />
                </Field>
              ) : null}
              <Field label="Payment instructions">
                <textarea
                  className="min-h-[96px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                  value={editing.instructions}
                  onChange={(e) => patchDraft({ instructions: e.target.value })}
                />
              </Field>
              <Field label="QR code image">
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-warm-ivory/40 px-6 py-8 text-sm text-muted">
                  <QrCode className="h-8 w-8" />
                  <span>Upload payment QR code (PNG, JPG, WebP)</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => onQrUpload(e.target.files?.[0])}
                  />
                </label>
                {editing.qrImageUrl ? (
                  <img src={editing.qrImageUrl} alt="QR preview" className="mx-auto mt-3 max-h-40 rounded-lg border border-border" />
                ) : null}
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={editing.enabled}
                  onChange={(e) => patchDraft({ enabled: e.target.checked })}
                />
                Enabled for firm checkout
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="primary"
                  className="flex-1"
                  disabled={
                    saveMutation.isPending ||
                    offline ||
                    (editing.type !== 'custom' && usedProcessorTypes.has(editing.type))
                  }
                  onClick={() => saveMutation.mutate()}
                >
                  {saveMutation.isPending ? 'Saving…' : 'Save payment method'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="text-error hover:bg-error/10 hover:text-error"
                  disabled={deleteMutation.isPending || offline || saveMutation.isPending}
                  onClick={() => {
                    if (canPersistDelete) setConfirmDelete(true)
                    else {
                      setEditingId(null)
                      setDraft(null)
                      setPendingQr(null)
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4 sm:mr-1" />
                  <span className="hidden sm:inline">Remove</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Remove payment method?"
        message="Firms will no longer see this method at checkout. Past payment submissions are kept."
        confirmLabel="Remove"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <Label className="text-xs text-muted">{label}</Label>
      {children}
    </label>
  )
}

function ProcessorOption({
  value,
  label,
  taken,
  current,
}: {
  value: ManualPaymentMethodType
  label: string
  taken: Set<ManualPaymentMethodType>
  current: ManualPaymentMethodType
}) {
  const disabled = taken.has(value) && current !== value
  return (
    <option value={value} disabled={disabled}>
      {label}
      {disabled ? ' (already added)' : ''}
    </option>
  )
}

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
}