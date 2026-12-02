import { Link } from 'react-router-dom'
import { Bell, CreditCard, Mail, Settings } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
const links = [
  {
    to: '/platform/settings',
    icon: Settings,
    title: 'Platform settings',
    description: 'Billing entity, invoice defaults, and Xendit checkout toggle.',
  },
  {
    to: '/platform/finance/payment-settings',
    icon: CreditCard,
    title: 'Manual payment methods',
    description: 'GCash, Maya, bank transfer, and QR codes for firm subscription checkout.',
  },
  {
    to: '/platform/settings/email-templates',
    icon: Mail,
    title: 'Email templates',
    description: 'Trial, subscription, and payment reminder copy for firms.',
  },
  {
    to: '/platform/ops/notification-outbox',
    icon: Bell,
    title: 'Notification outbox',
    description: 'Billing and trial reminders queue to the notification outbox; Resend delivers on schedule.',
  },
] as const

export function PlatformBillingSettingsPanel() {
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">
        CounselOne operator billing for <strong>subscription revenue</strong> only. Law firm client invoice reminders are
        configured inside each firm workspace, not here.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {links.map((item) => {
          const Icon = item.icon
          return (
            <Card key={item.to} className="border-border/80">
              <CardHeader className="flex flex-row items-start gap-3 space-y-0 pb-2">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-warm-ivory text-midnight-navy">
                  <Icon className="h-5 w-5" />
                </span>
                <CardTitle className="text-base">{item.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted">{item.description}</p>
                <Link
                  to={item.to}
                  className="inline-flex text-sm font-medium text-slate-teal hover:underline"
                >
                  Open →
                </Link>
              </CardContent>
            </Card>
          )
        })}
      </div>
      <Card className="border-slate-teal/30 bg-warm-ivory/40">
        <CardContent className="space-y-2 p-5 text-sm text-muted">
          <p className="font-medium text-midnight-navy">Daily reminders</p>
          <p>
            Trial and subscription payment reminders run on the platform scheduler. Templates control wording; the outbox
            shows delivery status.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}