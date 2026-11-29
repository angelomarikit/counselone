import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Download, Lock } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useFirm } from '@/features/firms/firm-provider'
import {
  attachPaymentProof,
  fetchEnabledPaymentMethods,
  submitFirmSubscriptionPayment,
} from '@/features/manual-payments/manual-payment-api'
import { mapDbMethodToConfig, minorToPhp } from '@/features/manual-payments/manual-payment-mappers'
import {
  loadEnabledPaymentMethods,
  MANUAL_PAYMENT_OFFLINE_NOTICE,
  MANUAL_PAYMENT_PHASE1_NOTICE,
} from '@/features/manual-payments/payment-method-session'
import {
  calculateMarketingPrice,
  formatMarketingMoney,
  MARKETING_PRICING_CATALOG,
  type MarketingPackageId,
  type PricingSelection,
} from '@/lib/marketing-pricing'

export function SubscriptionCheckoutPanel() {
  const { firmId } = useParams<{ firmId: string }>()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { firm } = useFirm()
  const queryClient = useQueryClient()
  const planId = (params.get('plan') as MarketingPackageId) || 'professional'
  const pkg = MARKETING_PRICING_CATALOG.packages.find((p) => p.id === planId) ?? MARKETING_PRICING_CATALOG.packages[1]

  const [billing, setBilling] = useState<'monthly' | 'annual'>('monthly')
  const [methodId, setMethodId] = useState('')
  const [sender, setSender] = useState('')
  const [txnRef, setTxnRef] = useState('')
  const [paidAt, setPaidAt] = useState('')
  const [remarks, setRemarks] = useState('')
  const [proofFile, setProofFile] = useState<File | null>(null)
  const [step, setStep] = useState(1)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const methodsQuery = useQuery({
    queryKey: ['firm-enabled-payment-methods'],
    queryFn: async () => {
      const rows = await fetchEnabledPaymentMethods()
      return rows.map(mapDbMethodToConfig)
    },
    retry: false,
  })

  const fallbackMethods = useMemo(() => loadEnabledPaymentMethods(), [])
  const methods = methodsQuery.isSuccess ? methodsQuery.data : fallbackMethods
  const method = methods.find((m) => m.id === methodId) ?? methods[0]

  useEffect(() => {
    if (!methodId && methods[0]?.id) setMethodId(methods[0].id)
  }, [methodId, methods])

  const selection: PricingSelection = useMemo(
    () => ({
      packageId: pkg.id,
      seats: 1,
      addonIds: [],
      billing,
      currency: 'PHP',
    }),
    [pkg.id, billing],
  )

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
    setSubmitting(true)
    setSubmitError(null)
    try {
      const expectedPhp = minorToPhp(totalMinor)
      const result = await submitFirmSubscriptionPayment({
        firmId,
        planId: pkg.id,
        planName: pkg.name,
        billingCycle: billing,
        paymentMethodId: method.id,
        senderName: sender.trim(),
        transactionRef: txnRef.trim(),
        expectedAmountPhp: expectedPhp,
        submittedAmountPhp: expectedPhp,
        paidOn: paidAt || new Date().toISOString().slice(0, 10),
        remarks: remarks.trim() || undefined,
        proofFileName: proofFile.name,
      })
      await attachPaymentProof(firmId, result.reference, proofFile)
      await queryClient.invalidateQueries({ queryKey: ['firm-subscription', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-workspace-banners', firmId] })
      navigate(`/app/${firmId}/settings/subscription/payment/${encodeURIComponent(result.reference)}`)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not submit payment'
      if (msg.includes('pending_payment_exists')) {
        setSubmitError('You already have a payment awaiting verification. Check subscription status before submitting again.')
      } else {
        setSubmitError(msg)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const offline = methodsQuery.isError

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="flex gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface">
          <Lock className="h-5 w-5 text-midnight-navy" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold text-midnight-navy">Complete your subscription</h1>
          <p className="text-sm text-muted">Activate your firm&apos;s CounselOne plan — manual verification required.</p>
        </div>
      </header>

      <Alert variant="info">{MANUAL_PAYMENT_PHASE1_NOTICE}</Alert>
      {offline ? <Alert variant="warning">{MANUAL_PAYMENT_OFFLINE_NOTICE}</Alert> : null}
      {submitError ? <Alert variant="error">{submitError}</Alert> : null}

      <Card>
        <CardContent className="space-y-6 p-5">
          <StepTabs step={step} onStep={setStep} />

          {step === 1 ? (
            <>
              <p className="text-xs font-semibold uppercase text-muted">Selected subscription</p>
              <p className="text-lg font-semibold text-midnight-navy">{pkg.name} Plan</p>
              <p className="text-sm text-muted">{pkg.description}</p>
            </>
          ) : null}

          {step === 2 ? (
            <div className="flex gap-2">
              {(['monthly', 'annual'] as const).map((b) => (
                <Button
                  key={b}
                  type="button"
                  variant={billing === b ? 'primary' : 'ghost'}
                  onClick={() => setBilling(b)}
                >
                  {b === 'monthly' ? 'Monthly' : 'Annually'}
                </Button>
              ))}
            </div>
          ) : null}

          {step >= 3 ? (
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
          ) : null}

          {step >= 4 && method ? (
            <div className="space-y-3 rounded-xl border border-border bg-warm-ivory/30 p-4">
              <p className="font-semibold text-midnight-navy">Pay using {method.name}</p>
              {method.qrImageUrl ? (
                <img src={method.qrImageUrl} alt="" className="mx-auto max-h-48 rounded-lg border border-border" />
              ) : (
                <div className="py-8 text-center text-sm text-muted">Administrator&apos;s uploaded payment QR appears here.</div>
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
                <a href={method.qrImageUrl} download={`${method.name}-qr.png`} className="inline-flex items-center gap-1 text-sm text-slate-teal">
                  <Download className="h-3 w-3" /> Download QR
                </a>
              ) : null}
              <p className="text-xs text-muted">{method.instructions}</p>
            </div>
          ) : null}

          {step === 5 ? (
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
                  onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                />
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
                disabled={!sender.trim() || !txnRef.trim() || !proofFile || submitting || offline}
                onClick={() => void submit()}
              >
                {submitting ? 'Submitting…' : 'Submit payment for verification'}
              </Button>
            </div>
          ) : null}

          {step < 5 ? (
            <Button type="button" className="w-full" variant="primary" onClick={() => setStep((s) => Math.min(5, s + 1))}>
              Continue
            </Button>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}

function StepTabs({ step, onStep }: { step: number; onStep: (n: number) => void }) {
  const labels = ['Plan', 'Billing', 'Method', 'Pay', 'Proof']
  return (
    <div className="flex flex-wrap gap-2">
      {labels.map((label, i) => (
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