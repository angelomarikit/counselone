import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { fetchFirmWithholdingTaxRegister, saveFirmWithholdingTaxEntry } from '@/features/finance/firm-wht-api'
import { formatMoney } from '@/lib/money'
import { formatUserError } from '@/lib/user-messages'

export function FirmWhtRegisterPanel({ firmId }: { firmId: string }) {
  const queryClient = useQueryClient()
  const registerQuery = useQuery({
    queryKey: ['firm-wht-register', firmId],
    queryFn: () => fetchFirmWithholdingTaxRegister(firmId),
  })

  const [income, setIncome] = useState('')
  const [withheld, setWithheld] = useState('')
  const [cert, setCert] = useState('')
  const [atc, setAtc] = useState('WI010')

  const saveMutation = useMutation({
    mutationFn: async () => {
      const incomeNum = Number(income)
      const withheldNum = Number(withheld)
      if (!incomeNum || incomeNum <= 0) throw new Error('Enter a valid income payment amount.')
      await saveFirmWithholdingTaxEntry(firmId, {
        certificate_number: cert || undefined,
        atc_code: atc,
        income_payment: incomeNum,
        tax_withheld: withheldNum || 0,
      })
    },
    onSuccess: async () => {
      setIncome('')
      setWithheld('')
      setCert('')
      await queryClient.invalidateQueries({ queryKey: ['firm-wht-register', firmId] })
    },
  })

  if (registerQuery.error) {
    return <Alert variant="error">{formatUserError(registerQuery.error, 'Could not load WHT register.')}</Alert>
  }

  const reg = registerQuery.data

  return (
    <div className="space-y-6">
      <Alert variant="info">
        Record Form 2307 certificates your firm issued to clients. This does not file with BIR — export from Reports →
        Withholding tax summary.
      </Alert>

      {reg ? (
        <p className="text-sm text-muted">
          Register totals: income payments {formatMoney(reg.total_income_payment)} · tax withheld{' '}
          {formatMoney(reg.total_tax_withheld)}
        </p>
      ) : null}

      <div className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Certificate #">
          <Input value={cert} onChange={(e) => setCert(e.target.value)} placeholder="Optional" />
        </Field>
        <Field label="ATC">
          <Input value={atc} onChange={(e) => setAtc(e.target.value)} />
        </Field>
        <Field label="Income payment">
          <Input type="number" min="0" step="0.01" value={income} onChange={(e) => setIncome(e.target.value)} />
        </Field>
        <Field label="Tax withheld">
          <Input type="number" min="0" step="0.01" value={withheld} onChange={(e) => setWithheld(e.target.value)} />
        </Field>
        <div className="flex items-end">
          <Button type="button" loading={saveMutation.isPending} onClick={() => void saveMutation.mutate()}>
            Add entry
          </Button>
        </div>
      </div>

      {saveMutation.error ? (
        <Alert variant="error">{formatUserError(saveMutation.error, 'Could not save entry.')}</Alert>
      ) : null}

      <FinanceDataTable
        rows={reg?.rows ?? []}
        columns={[
          { key: 'certificate_number', header: 'Certificate' },
          { key: 'client', header: 'Client' },
          { key: 'atc_code', header: 'ATC' },
          {
            key: 'income_payment',
            header: 'Income',
            align: 'right',
            render: (r) => formatMoney(r.income_payment),
          },
          {
            key: 'tax_withheld',
            header: 'Withheld',
            align: 'right',
            render: (r) => formatMoney(r.tax_withheld),
          },
        ]}
      />
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted">{label}</Label>
      {children}
    </div>
  )
}