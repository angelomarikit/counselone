import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Download, Lock } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SubscriptionPlanConfigurator } from '@/features/manual-payments/components/subscription-plan-configurator'
import { useFirm } from '@/features/firms/firm-provider'
import {
  fetchEnabledPaymentMethods,
  formatSubscriptionPaymentError,
  submitFirmSubscriptionPaymentWithProof,
} from '@/features/manual-payments/manual-payment-api'
import { getErrorMessage } from '@/lib/get-error-message'
import { mapDbMethodToConfig, minorToPhp } from '@/features/manual-payments/manual-payment-mappers'
import { MANUAL_PAYMENT_OFFLINE_NOTICE, MANUAL_PAYMENT_PHASE1_NOTICE } from '@/features/manual-payments/payment-method-session'
import {
  clearSubscriptionCheckoutDraft,
  loadSubscriptionCheckoutDraft,
  proofFileToStored,
  saveSubscriptionCheckoutDraft,
  storedProofToFile,
} from '@/features/manual-payments/subscription-checkout-draft'
import {
  calculateMarketingPrice,
  formatMarketingMoney,
  MARKETING_PRICING_CATALOG,
  getMarketingPackage,
  resolveMarketingPackageId,
  type PricingSelection,
} from '@/lib/marketing-pricing'

const STEPS = ['Plan', 'Pay', 'Proof'] as const

export function SubscriptionCheckoutPanel() {
  const { firmId } = useParams<{ firmId: string }>()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { firm } = useFirm()
  const queryClient = useQueryClient()
  const initialPlan = resolveMarketingPackageId(params.get('plan'))
  const savedDraft = firmId ? loadSubscriptionCheckoutDraft(firmId) : null

  const [selection, setSelection] = useState<PricingSelection>(() =>
    savedDraft?.selection
      ? {
          ...savedDraft.selection,
          packageId: resolveMarketingPackageId(savedDraft.selection.packageId),
          addonIds: savedDraft.selection.addonIds.filter((id) =>
            MARKETING_PRICING_CATALOG.addons.some((a) => a.id === id),
          ),
        }
      : {
          packageId: initialPlan,
          seats: 1,
          addonIds: [],
          billing: 'monthly',
          currency: 'PHP',
        },
  )

  const [methodId, setMethodId] = useState(savedDraft?.methodId ?? '')
  const [sender, setSender] = useState(savedDraft?.sender ?? '')
  const [txnRef, setTxnRef] = useState(savedDraft?.txnRef ?? '')
  const [paidAt, setPaidAt] = useState(savedDraft?.paidAt ?? '')
  const [remarks, setRemarks] = useState(savedDraft?.remarks ?? '')
  const [proofFile, setProofFile] = useState<File | null>(() =>
    savedDraft?.proof ? storedProofToFile(savedDraft.proof) : null,
  )
  const [step, setStep] = useState(savedDraft?.step ?? 1)
  const [proofPersisted, setProofPersisted] = useState(Boolean(savedDraft?.proof))
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const pkg = getMarketingPackage(selection.packageId)

  const methodsQuery = useQuery({
    queryKey: ['firm-enabled-payment-methods'],
    queryFn: async () => {
      const rows = await fetchEnabledPaymentMethods()
      return rows.map(mapDbMethodToConfig)
    },
    retry: false,
  })

  const methods = useMemo(() => {
    if (methodsQuery.isSuccess) return methodsQuery.data
    if (methodsQuery.isError) return []
    return []
  }, [methodsQuery.isSuccess, methodsQuery.isError, methodsQuery.data])

  const methodsLoading = methodsQuery.isLoading
  const method = methods.find((m) => m.id === methodId) ?? methods[0]

  useEffect(() => {
    if (!methods.length) return
    const valid = methods.some((m) => m.id === methodId)
    if (!valid) setMethodId(methods[0]!.id)
  }, [methodId, methods])

  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!firmId) return
    if (draftTimer.current) clearTimeout(draftTimer.current)
    draftTimer.current = setTimeout(() => {
      void (async () => {
        const proof = proofFile ? await proofFileToStored(proofFile) : null
        saveSubscriptionCheckoutDraft(firmId, {
          selection,
          methodId,
          sender,
          txnRef,
          paidAt,
          remarks,
          step,
          proof,
        })
        setProofPersisted(Boolean(proof))
      })()
    }, 200)
    return () => {
      if (draftTimer.current) clearTimeout(draftTimer.current)
    }
  }, [firmId, selection, methodId, sender, txnRef, paidAt, remarks, step, proofFile])

  const breakdown = useMemo(() => calculateMarketingPrice(selection), [selection])
  const totalMinor = breakdown.firstPeriodMinor

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      /* ignore */
    }
  }

  const submit = async () => {
    if (!firmId || !firm || !method || !proofFile) return
    if (!isPaymentMethodUuid(method.id)) {
      setSubmitError(formatSubscriptionPaymentError('invalid input syntax for type uuid'))
      return
    }
    setSubmitting(true)
    setSubmitError(null)
    try {
      const expectedPhp = minorToPhp(totalMinor)
      const result = await submitFirmSubscriptionPaymentWithProof({
        firmId,
        planId: pkg.id,
        planName: pkg.name,
        billingCycle: selection.billing,
        paymentMethodId: method.id,
        senderName: sender.trim(),
        transactionRef: txnRef.trim(),
        expectedAmountPhp: expectedPhp,
        submittedAmountPhp: expectedPhp,
        paidOn: paidAt || new Date().toISOString().slice(0, 10),
        remarks: remarks.trim() || undefined,
        proofFile,
      })
      clearSubscriptionCheckoutDraft(firmId)
      await queryClient.invalidateQueries({ queryKey: ['firm-subscription', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-workspace-banners', firmId] })
      navigate(`/app/${firmId}/settings/subscription/payment/${encodeURIComponent(result.reference)}`)
    } catch (e) {
      setSubmitError(formatSubscriptionPaymentError(getErrorMessage(e)))
    } finally {
      setSubmitting(false)
    }
  }

  const offline = methodsQuery.isError
  const maxStep = STEPS.length

  const canContinue =
    step === 1
      ? selection.seats >= 1
      : step === 2
        ? Boolean(method && methods.length && !methodsLoading && isPaymentMethodUuid(method.id))
        : false

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="flex gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface">
          <Lock className="h-5 w-5 text-midnight-navy" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold text-midnight-navy">Complete your subscription</h1>
          <p className="text-sm text-muted">Choose your plan, pay by transfer, then upload proof for verification.</p>
        </div>
      </header>

      <Alert variant="info">{MANUAL_PAYMENT_PHASE1_NOTICE}</Alert>
      {offline ? <Alert variant="warning">{MANUAL_PAYMENT_OFFLINE_NOTICE}</Alert> : null}
      {submitError ? <Alert variant="error">{submitError}</Alert> : null}

      <Card>
        <CardContent className="space-y-6 p-5">
          <StepTabs step={step} onStep={setStep} />

          {step === 1 ? <SubscriptionPlanConfigurator selection={selection} onChange={setSelection} /> : null}

          {step === 2 ? (
            <div className="space-y-4">
              <p className="text-sm text-muted">Select how you paid, then use the details below to complete your transfer.</p>
              {methodsLoading ? <p className="text-sm text-muted">Loading payment methods…</p> : null}
              <div className="space-y-2">
                {methods.map((m) => (
                  <label key={m.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-border px-4 py-3">
                    <input type="radio" name="method" checked={methodId === m.id} onChange={() => setMethodId(m.id)} />
                    <span className="font-medium">{m.name}</span>
                  </label>
                ))}
                {!methods.length ? (
                  <p className="text-sm text-muted">No payment methods enabled. Contact CounselOne support.</p>
                ) : null}
              </div>
              {method ? (
                <div className="space-y-3 rounded-xl border border-border bg-warm-ivory/30 p-4">
                  <p className="font-semibold text-midnight-navy">Pay using {method.name}</p>
                  {method.qrImageUrl ? (
                    <img src={method.qrImageUrl} alt="" className="mx-auto max-h-48 rounded-lg border border-border" />
                  ) : (
                    <div className="py-8 text-center text-sm text-muted">Payment QR appears here when configured by CounselOne.</div>
                  )}
                  <p className="text-lg font-semibold tabular-nums">{formatMarketingMoney(totalMinor, 'PHP')}</p>
                  {method.accountHolder ? <p className="text-sm">Account holder: {method.accountHolder}</p> : null}
                  {method.accountNumber ? (
                    <div className="flex items-center gap-2 text-sm">
                      <span>{method.accountNumber}</span>
                      <Button type="button" size="sm" variant="ghost" onClick={() => void copy(method.accountNumber)}>
                        <Copy className="h-3 w-3" /> Copy
                      </Button>
                    </div>
                  ) : null}
                  <Button type="button" size="sm" variant="ghost" onClick={() => void copy(String(totalMinor / 100))}>
                    <Copy className="h-3 w-3" /> Copy amount
                  </Button>
                  {method.qrImageUrl ? (
                    <a
                      href={method.qrImageUrl}
                      download={`${method.name}-qr.png`}
                      className="inline-flex items-center gap-1 text-sm text-slate-teal"
                    >
                      <Download className="h-3 w-3" /> Download QR
                    </a>
                  ) : null}
                  <p className="text-xs text-muted">{method.instructions}</p>
                </div>
              ) : null}
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-4">
              <Field label="Sender / account holder name">
                <Input value={sender} onChange={(e) => setSender(e.target.value)} placeholder="Enter sender name" />
              </Field>
              <Field label="Transaction reference number">
                <Input value={txnRef} onChange={(e) => setTxnRef(e.target.value)} />
              </Field>
              <Field label="Amount paid">
                <Input readOnly value={formatMarketingMoney(totalMinor, 'PHP')} />
              </Field>
              <Field label="Date of payment">
                <Input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
              </Field>
              <Field label="Upload proof of payment">
                <Input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => {
                    setProofFile(e.target.files?.[0] ?? null)
                    setProofPersisted(false)
                  }}
                />
                {proofFile ? (
                  <p className="text-xs text-muted">
                    Selected: {proofFile.name}
                    {proofPersisted ? ' (saved for this session)' : ''}
                  </p>
                ) : null}
              </Field>
              <Field label="Remarks (optional)">
                <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} />
              </Field>
              <Alert variant="info">
                Your subscription will activate once CounselOne verifies your payment. You will not be charged twice.
              </Alert>
              <Button
                type="button"
                className="w-full"
                variant="primary"
                disabled={
                  !sender.trim() ||
                  !txnRef.trim() ||
                  !proofFile ||
                  submitting ||
                  offline ||
                  methodsLoading ||
                  !method ||
                  !isPaymentMethodUuid(method.id)
                }
                onClick={() => void submit()}
              >
                {submitting ? 'Submitting…' : 'Submit payment for verification'}
              </Button>
            </div>
          ) : null}

          {step < maxStep ? (
            <Button
              type="button"
              className="w-full"
              variant="primary"
              disabled={!canContinue}
              onClick={() => setStep((s) => Math.min(maxStep, s + 1))}
            >
              Continue
            </Button>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}

function StepTabs({ step, onStep }: { step: number; onStep: (n: number) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {STEPS.map((label, i) => (
        <button
          key={label}
          type="button"
          onClick={() => onStep(i + 1)}
          className={`rounded-full px-3 py-1 text-xs font-medium ${step === i + 1 ? 'bg-midnight-navy text-white' : 'bg-warm-ivory text-muted'}`}
        >
          {label}
        </button>
      ))}
    </div>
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

function isPaymentMethodUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
}