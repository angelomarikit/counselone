import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'

export function FinanceBillingSettingsPanel() {
  return (
    <>
      <FinanceSampleBanner />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Billing defaults</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="block space-y-1">
              <Label>Default billing method</Label>
              <Select defaultValue="hourly" className="h-10 w-full">
                <option value="hourly">Hourly</option>
                <option value="fixed">Fixed professional fee</option>
                <option value="retainer">Monthly retainer</option>
                <option value="project">Per-project</option>
              </Select>
            </label>
            <label className="block space-y-1">
              <Label>Payment terms (days)</Label>
              <Input type="number" defaultValue={30} readOnly className="bg-warm-ivory/40" />
            </label>
            <label className="block space-y-1">
              <Label>Late fee policy</Label>
              <Input defaultValue="Not configured (Phase 1)" readOnly className="bg-warm-ivory/40" />
            </label>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Invoice presentation</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="block space-y-1">
              <Label>Logo on invoices</Label>
              <Select defaultValue="firm" className="h-10 w-full">
                <option value="firm">Use firm logo</option>
                <option value="none">No logo</option>
              </Select>
            </label>
            <label className="block space-y-1">
              <Label>Footer legal text</Label>
              <Input defaultValue="Sample footer — customize before production issuance" readOnly className="bg-warm-ivory/40" />
            </label>
            <Button type="button" disabled variant="primary">
              Save billing settings (Phase 1)
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  )
}