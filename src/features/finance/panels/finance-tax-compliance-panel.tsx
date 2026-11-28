import { useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { FinanceKpiGrid } from '@/features/finance/components/finance-kpi-grid'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { FinanceSectionTabs } from '@/features/finance/components/finance-section-tabs'
import { BIR_CALENDAR, BIR_PROFILE_SAMPLE } from '@/features/finance/finance-sample-data'

const TABS = [
  { id: 'overview', label: 'Tax Overview' },
  { id: 'registration', label: 'BIR Registration Profile' },
  { id: 'vat', label: 'VAT Settings' },
  { id: 'numbering', label: 'Invoice Numbering' },
  { id: 'wht', label: 'Withholding Tax' },
  { id: 'reports', label: 'BIR Reports' },
  { id: 'calendar', label: 'Compliance Calendar' },
  { id: 'readiness', label: 'Compliance Readiness' },
]

const BIR_FORMS = [
  'BIR Form 2550Q — Quarterly VAT Return',
  'BIR Form 2551Q — Quarterly Percentage Tax Return',
  'BIR Form 2307 — Certificate of Creditable Tax Withheld',
  'BIR Form 1601-EQ — Quarterly Expanded Withholding Tax',
  'BIR Form 1604-E — Annual Expanded Withholding Tax Information',
]

const READINESS = [
  { id: '1', area: 'Registration profile completeness', status: 'In progress' },
  { id: '2', area: 'Invoice authorization', status: 'Not verified' },
  { id: '3', area: 'Accounting system registration', status: 'Not started' },
  { id: '4', area: 'Electronic invoicing requirements', status: 'Review pending' },
  { id: '5', area: 'Supporting documentation', status: 'Partial' },
  { id: '6', area: 'Accountant review', status: 'Pending' },
  { id: '7', area: 'Production invoicing readiness', status: 'Blocked — Phase 1' },
]

export function FinanceTaxCompliancePanel() {
  const [tab, setTab] = useState('overview')

  return (
    <>
      <FinanceSampleBanner />
      <Alert variant="warning" className="mb-6">
        Tax preparation working papers only. CounselOne does not represent your firm or this platform as BIR-accredited.
        Official returns require accountant review and manual filing confirmation.
      </Alert>
      <FinanceSectionTabs tabs={TABS} active={tab} onChange={setTab} />

      {tab === 'overview' ? (
        <FinanceKpiGrid
          items={[
            { id: 'gross', label: 'Gross invoiced sales', value: 2847500 },
            { id: 'vatable', label: 'VATable sales', value: 0 },
            { id: 'exempt', label: 'VAT-exempt sales', value: 2847500 },
            { id: 'zero', label: 'Zero-rated sales', value: 0 },
            { id: 'output', label: 'Output VAT', value: 0 },
            { id: 'input', label: 'Eligible input VAT', value: 12400 },
            { id: 'netvat', label: 'Estimated net VAT', value: 0 },
            { id: 'pct', label: 'Estimated percentage tax', value: 85425 },
          ]}
        />
      ) : null}

      {tab === 'registration' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">BIR registration profile (sample)</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Registered business name" value={BIR_PROFILE_SAMPLE.registeredName} />
            <Field label="Trade name" value={BIR_PROFILE_SAMPLE.tradeName} />
            <Field label="TIN" value={BIR_PROFILE_SAMPLE.tin} />
            <Field label="Branch code" value={BIR_PROFILE_SAMPLE.branchCode} />
            <Field label="RDO" value={BIR_PROFILE_SAMPLE.rdo} />
            <Field label="VAT / Non-VAT" value={BIR_PROFILE_SAMPLE.vatStatus} />
            <div className="sm:col-span-2">
              <Field label="Registered address" value={BIR_PROFILE_SAMPLE.address} />
            </div>
            <p className="sm:col-span-2 text-xs text-muted">{BIR_PROFILE_SAMPLE.readiness}</p>
            <Button type="button" disabled variant="primary" className="w-fit">
              Upload Form 2303 (Phase 1)
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {tab === 'vat' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {['Standard-rated VAT (12%)', 'VAT-inclusive pricing', 'VAT-exclusive pricing', 'VAT-exempt transactions', 'Zero-rated transactions', 'Eligible input VAT'].map(
            (label) => (
              <label key={label} className="flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-3 text-sm">
                <input type="checkbox" defaultChecked={label.includes('exempt')} disabled />
                {label}
              </label>
            ),
          )}
        </div>
      ) : null}

      {tab === 'numbering' ? (
        <Card>
          <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
            <Field label="Invoice series" value="INV-2026" />
            <Field label="Starting number" value="1" />
            <Field label="Current number" value="88" />
            <Field label="Next available" value="89" />
            <Field label="Voided register" value="3 voided (sample)" />
          </CardContent>
        </Card>
      ) : null}

      {tab === 'wht' ? (
        <p className="text-sm text-muted">
          Expanded withholding tax rates, ATC codes, Form 2307 issuance, and certificate reconciliation interfaces appear
          here as working papers. Sample certificates are not legal substitutes for BIR-issued forms.
        </p>
      ) : null}

      {tab === 'reports' ? (
        <div className="space-y-2">
          {BIR_FORMS.map((form) => (
            <div key={form} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3">
              <span className="text-sm font-medium text-midnight-navy">{form}</span>
              <div className="flex gap-2">
                <Button type="button" variant="ghost" size="sm">
                  Open working paper
                </Button>
                <span className="text-xs text-muted">Not an official filed return</span>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {tab === 'calendar' ? (
        <FinanceDataTable
          rows={BIR_CALENDAR.map((c) => ({ ...c }))}
          columns={[
            { key: 'date', header: 'Deadline' },
            { key: 'obligation', header: 'Obligation' },
            { key: 'status', header: 'Status' },
          ]}
        />
      ) : null}

      {tab === 'readiness' ? (
        <FinanceDataTable
          rows={READINESS}
          columns={[
            { key: 'area', header: 'Area' },
            { key: 'status', header: 'Status' },
          ]}
        />
      ) : null}
    </>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted">{label}</Label>
      <Input readOnly value={value} className="bg-warm-ivory/40" />
    </div>
  )
}