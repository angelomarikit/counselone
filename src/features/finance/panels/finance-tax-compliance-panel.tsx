import { useEffect, useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { FinanceKpiGrid } from '@/features/finance/components/finance-kpi-grid'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { FinanceExportToolbar } from '@/features/finance/components/finance-export-toolbar'
import { FinanceSectionTabs } from '@/features/finance/components/finance-section-tabs'
import { BIR_CALENDAR, BIR_PROFILE_SAMPLE } from '@/features/finance/finance-sample-data'
import {
  fetchFirmBirComplianceCalendar,
  fetchFirmBirComplianceReadiness,
  fetchFirmBirFormWorkingPapers,
} from '@/features/finance/firm-bir-compliance-api'
import { fetchFirmBirProfile, fetchFirmBirTaxSummary } from '@/features/finance/firm-finance-api'
import { fetchFirmInvoiceNumberingStatus } from '@/features/finance/firm-finance-reports-api'
import { useFirm } from '@/features/firms/firm-provider'
import { FirmBirRegistrationForm } from '@/features/finance/panels/firm-bir-registration-form'
import type { FinanceExportSection } from '@/lib/finance-report-export'
import { formatMoney } from '@/lib/money'
import { downloadFinancePdf } from '@/lib/finance-report-export'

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

type BirProfile = typeof BIR_PROFILE_SAMPLE

export function FinanceTaxCompliancePanel({
  birProfile = BIR_PROFILE_SAMPLE,
  scopeLabel = 'law firm',
  suppressBanner = false,
}: {
  birProfile?: BirProfile
  scopeLabel?: string
  suppressBanner?: boolean
}) {
  const { firmId } = useParams<{ firmId: string }>()
  const { firm } = useFirm()
  const isFirmWorkspace = scopeLabel === 'law firm' && Boolean(firmId) && !suppressBanner
  const [searchParams] = useSearchParams()
  const tabFromUrl = searchParams.get('tab')
  const [tab, setTab] = useState(() =>
    tabFromUrl && TABS.some((t) => t.id === tabFromUrl) ? tabFromUrl : 'overview',
  )

  useEffect(() => {
    if (tabFromUrl && TABS.some((t) => t.id === tabFromUrl)) setTab(tabFromUrl)
  }, [tabFromUrl])

  const taxQuery = useQuery({
    queryKey: ['firm-bir-tax-summary', firmId, firm?.default_currency],
    enabled: isFirmWorkspace,
    queryFn: () => fetchFirmBirTaxSummary(firmId!, firm?.default_currency),
  })

  const profileQuery = useQuery({
    queryKey: ['firm-bir-profile', firmId],
    enabled: isFirmWorkspace,
    queryFn: () => fetchFirmBirProfile(firmId!),
  })

  const numberingQuery = useQuery({
    queryKey: ['firm-invoice-numbering', firmId],
    enabled: isFirmWorkspace,
    queryFn: () => fetchFirmInvoiceNumberingStatus(firmId!),
  })

  const calendarQuery = useQuery({
    queryKey: ['firm-bir-calendar', firmId],
    enabled: isFirmWorkspace,
    queryFn: () => fetchFirmBirComplianceCalendar(firmId!),
  })

  const readinessQuery = useQuery({
    queryKey: ['firm-bir-readiness', firmId],
    enabled: isFirmWorkspace,
    queryFn: () => fetchFirmBirComplianceReadiness(firmId!),
  })

  const formsQuery = useQuery({
    queryKey: ['firm-bir-form-papers', firmId, firm?.default_currency],
    enabled: isFirmWorkspace,
    queryFn: () => fetchFirmBirFormWorkingPapers(firmId!, firm?.default_currency),
  })

  const taxKpis = useMemo(() => {
    if (isFirmWorkspace && taxQuery.data) {
      const t = taxQuery.data
      return [
        { label: 'Gross invoiced sales', value: t.gross_invoiced },
        { label: 'VATable sales', value: t.vatable_sales },
        { label: 'VAT-exempt sales', value: t.vat_exempt_sales },
        { label: 'Zero-rated sales', value: t.zero_rated_sales },
        { label: 'Output VAT', value: t.output_vat },
        { label: 'Eligible input VAT', value: t.eligible_input_vat },
        { label: 'Estimated net VAT', value: t.estimated_net_vat },
        { label: 'Estimated percentage tax', value: t.estimated_percentage_tax },
      ]
    }
    return [
      { label: 'Gross invoiced sales', value: 0 },
      { label: 'VATable sales', value: 0 },
      { label: 'VAT-exempt sales', value: 0 },
      { label: 'Zero-rated sales', value: 0 },
      { label: 'Output VAT', value: 0 },
      { label: 'Eligible input VAT', value: 0 },
      { label: 'Estimated net VAT', value: 0 },
      { label: 'Estimated percentage tax', value: 0 },
    ]
  }, [isFirmWorkspace, taxQuery.data])

  const exportSections: FinanceExportSection[] = useMemo(() => {
    const tabLabel = TABS.find((t) => t.id === tab)?.label ?? tab
    const base: FinanceExportSection[] = [
      { title: 'Export context', headers: ['Field', 'Value'], rows: [['Tab', tabLabel], ['Scope', scopeLabel]] },
    ]

    if (tab === 'overview') {
      base.push({
        title: 'Tax overview',
        headers: ['Metric', 'Amount (PHP)'],
        rows: taxKpis.map((k) => [k.label, formatMoney(k.value)]),
      })
    }
    if (tab === 'registration') {
      base.push({
        title: 'BIR registration profile',
        headers: ['Field', 'Value'],
        rows: [
          ['Registered name', birProfile.registeredName],
          ['Trade name', birProfile.tradeName],
          ['TIN', birProfile.tin],
          ['Branch', birProfile.branchCode],
          ['RDO', birProfile.rdo],
          ['VAT status', birProfile.vatStatus],
          ['Address', birProfile.address],
        ],
      })
    }
    if (tab === 'calendar') {
      base.push({
        title: 'Compliance calendar',
        headers: ['Date', 'Obligation', 'Status'],
        rows: BIR_CALENDAR.map((c) => [c.date, c.obligation, c.status]),
      })
    }
    if (tab === 'readiness') {
      base.push({
        title: 'Compliance readiness',
        headers: ['Area', 'Status'],
        rows: READINESS.map((r) => [r.area, r.status]),
      })
    }
    if (tab === 'reports') {
      base.push({
        title: 'BIR working papers',
        headers: ['Form'],
        rows: BIR_FORMS.map((f) => [f]),
      })
    }
    return base
  }, [tab, birProfile, scopeLabel, taxKpis])

  const fileBase = scopeLabel.includes('operator')
    ? 'counselone-platform-bir-compliance'
    : 'counselone-firm-bir-compliance'

  return (
    <>
      <FinanceExportToolbar
        reportTitle="Tax Compliance (BIR)"
        subtitle={`${scopeLabel} · ${TABS.find((t) => t.id === tab)?.label ?? tab}`}
        fileBaseName={fileBase}
        sections={exportSections}
      />
      {suppressBanner ? null : <FinanceSampleBanner />}
      <Alert variant="warning" className="mb-6">
        Tax preparation working papers for the {scopeLabel} only. CounselOne is not represented as BIR-accredited unless
        verified. Official returns require accountant review and manual filing confirmation.
      </Alert>
      <FinanceSectionTabs tabs={TABS} active={tab} onChange={setTab} />

      {tab === 'overview' ? (
        <FinanceKpiGrid
          items={taxKpis.map((k, i) => ({
            id: `k${i}`,
            label: k.label,
            value: k.value,
          }))}
          currency={taxQuery.data?.currency ?? 'PHP'}
        />
      ) : null}

      {tab === 'registration' ? (
        isFirmWorkspace && firmId ? (
          <FirmBirRegistrationForm firmId={firmId} />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">BIR registration profile (sample)</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Registered business name" value={birProfile.registeredName} />
              <Field label="Trade name" value={birProfile.tradeName} />
              <Field label="TIN" value={birProfile.tin} />
              <Field label="Branch code" value={birProfile.branchCode} />
              <Field label="RDO" value={birProfile.rdo} />
              <Field label="VAT / Non-VAT" value={birProfile.vatStatus} />
              <div className="sm:col-span-2">
                <Field label="Registered address" value={birProfile.address} />
              </div>
              <p className="sm:col-span-2 text-xs text-muted">{birProfile.readiness}</p>
              <Button type="button" disabled variant="primary" className="w-fit">
                Upload Form 2303 (Phase 1)
              </Button>
            </CardContent>
          </Card>
        )
      ) : null}

      {tab === 'vat' ? (
        <Card>
          <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
            {isFirmWorkspace && profileQuery.data ? (
              <>
                <Field label="Firm VAT classification" value={profileQuery.data.vat_status.replace('_', ' ').toUpperCase()} />
                <Field
                  label="Percentage tax rate"
                  value={`${profileQuery.data.percentage_tax_rate}% (non-VAT firms)`}
                />
                <Field label="Output VAT (YTD est.)" value={formatMoney(taxQuery.data?.output_vat ?? 0, taxQuery.data?.currency)} />
                <Field label="Estimated net VAT" value={formatMoney(taxQuery.data?.estimated_net_vat ?? 0, taxQuery.data?.currency)} />
                <p className="sm:col-span-2 text-xs text-muted">
                  Update classification under BIR Registration Profile. CounselOne estimates liabilities from issued invoices
                  only — confirm with your accountant before filing.
                </p>
              </>
            ) : (
              <p className="text-sm text-muted">Save a firm BIR profile to configure VAT settings.</p>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === 'numbering' ? (
        <Card>
          <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
            {isFirmWorkspace && numberingQuery.data ? (
              <>
                <Field label="Invoice series prefix" value={numberingQuery.data.prefix} />
                <Field label="Next number to issue" value={String(numberingQuery.data.next_number)} />
                <Field label="Issued invoices" value={String(numberingQuery.data.issued_count)} />
                <Field label="Voided invoices" value={String(numberingQuery.data.void_count)} />
                <Field label="Last issued number" value={numberingQuery.data.last_issued_number ?? '—'} />
                <p className="sm:col-span-2 text-xs text-muted">
                  Controlled in BIR Registration Profile. Issuing an invoice consumes the next number.
                </p>
              </>
            ) : (
              <>
                <Field label="Invoice series" value="INV-2026" />
                <Field label="Next available" value="—" />
              </>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === 'wht' ? (
        <Alert variant="info">
          Maintain Form 2307 certificates under Finance → Payments → Withholding tax (2307). Totals feed BIR working papers
          and the withholding tax summary report.
        </Alert>
      ) : null}

      {tab === 'reports' ? (
        <div className="space-y-4">
          <Alert variant="warning">
            BIR electronic filing and accredited invoicing are <strong>not</strong> enabled in CounselOne. Use working papers
            for accountant review only — do not treat exports as filed returns.
          </Alert>
          {isFirmWorkspace && taxQuery.data ? (
            <Button
              type="button"
              variant="primary"
              className="w-fit"
              onClick={() =>
                downloadFinancePdf(
                  'BIR tax working paper',
                  'Firm client billing · estimated liabilities',
                  [
                    {
                      title: 'Tax summary',
                      headers: ['Metric', 'Amount'],
                      rows: taxKpis.map((k) => [k.label, formatMoney(k.value, taxQuery.data!.currency)]),
                    },
                    {
                      title: 'Forms checklist',
                      headers: ['Form'],
                      rows: BIR_FORMS.map((f) => [f]),
                    },
                  ],
                )
              }
            >
              Export tax working paper (PDF)
            </Button>
          ) : null}
          {(isFirmWorkspace && formsQuery.data?.forms ? formsQuery.data.forms : BIR_FORMS.map((f) => ({ form: f, applicable: true, lines: [] }))).map(
            (item) => (
              <div key={item.form} className="rounded-lg border border-border bg-surface px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-midnight-navy">{item.form}</span>
                  <span className="text-xs text-muted">
                    {item.applicable ? 'Working paper — manual filing required' : 'Not applicable for current VAT status'}
                  </span>
                </div>
                {'lines' in item && item.lines?.length ? (
                  <ul className="mt-2 space-y-1 text-xs text-muted">
                    {item.lines.map((line) => (
                      <li key={line.label}>
                        {line.label}: {line.value}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ),
          )}
        </div>
      ) : null}

      {tab === 'calendar' ? (
        <FinanceDataTable
          rows={(isFirmWorkspace && calendarQuery.data?.rows ? calendarQuery.data.rows : BIR_CALENDAR).map((c, i) => ({
            id: String(i),
            ...c,
          }))}
          columns={[
            { key: 'date', header: 'Deadline' },
            { key: 'obligation', header: 'Obligation' },
            { key: 'status', header: 'Status' },
          ]}
        />
      ) : null}

      {tab === 'readiness' ? (
        <FinanceDataTable
          rows={
            isFirmWorkspace && readinessQuery.data?.rows
              ? readinessQuery.data.rows.map((r, i) => ({ id: String(i), ...r }))
              : READINESS
          }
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