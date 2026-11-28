import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { Accordion } from '@/components/ui/accordion'
import { EmailTemplateEditor } from '@/features/email-templates/email-template-editor'
import {
  fetchFirmClientEmailTemplates,
  fetchPlatformEmailTemplates,
  saveFirmClientEmailTemplate,
  savePlatformEmailTemplate,
} from '@/features/email-templates/email-templates-api'
import {
  PLATFORM_EMAIL_TEMPLATE_FALLBACK,
  audienceLabel,
} from '@/features/email-templates/email-template-utils'

export function EmailTemplatesPanel({ scope, firmId }: { scope: 'platform' | 'firm'; firmId?: string }) {
  const queryClient = useQueryClient()
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savingKey, setSavingKey] = useState<string | null>(null)

  const templatesQuery = useQuery({
    queryKey: scope === 'platform' ? ['platform-email-templates'] : ['firm-email-templates', firmId],
    enabled: scope === 'platform' || Boolean(firmId),
    queryFn: async () => {
      if (scope === 'platform') return fetchPlatformEmailTemplates()
      return fetchFirmClientEmailTemplates(firmId!)
    },
    retry: false,
  })

  const rows = useMemo(() => {
    if (templatesQuery.isSuccess) return templatesQuery.data
    const fallback = PLATFORM_EMAIL_TEMPLATE_FALLBACK
    if (scope === 'firm') return fallback.filter((t) => t.audience === 'client')
    return fallback
  }, [templatesQuery.isSuccess, templatesQuery.data, scope])

  const grouped = useMemo(() => {
    const map = new Map<string, typeof rows>()
    for (const row of rows) {
      const key = row.audience ?? 'other'
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(row)
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [rows])

  const saveMutation = useMutation({
    mutationFn: async ({
      templateKey,
      subject,
      body,
    }: {
      templateKey: string
      subject: string
      body: string
    }) => {
      setSavingKey(templateKey)
      setSaveError(null)
      if (scope === 'platform') {
        await savePlatformEmailTemplate(templateKey, subject, body)
      } else if (firmId) {
        await saveFirmClientEmailTemplate(firmId, templateKey, subject, body)
      }
    },
    onSuccess: async () => {
      setSavingKey(null)
      await queryClient.invalidateQueries({
        queryKey: scope === 'platform' ? ['platform-email-templates'] : ['firm-email-templates', firmId],
      })
    },
    onError: (e: Error) => {
      setSavingKey(null)
      setSaveError(e.message)
    },
  })

  const offline = templatesQuery.isError

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-midnight-navy">Email templates</h1>
        <p className="mt-1 text-sm text-muted">
          {scope === 'platform'
            ? 'Platform defaults for automated messages. Firms may override client-facing templates.'
            : 'Customize emails sent to your clients. These override platform defaults for your firm only.'}
        </p>
      </header>

      {offline ? (
        <Alert variant="warning">
          Showing draft copy from the app. Run migration <code className="text-xs">20261128230000_email_templates</code> to
          save edits to the database.
        </Alert>
      ) : null}
      {saveError ? <Alert variant="error">{saveError}</Alert> : null}
      <Alert variant="info">
        Delivery still requires a mail provider (e.g. Resend). Until then, queued messages use these templates but stay
        in the outbox.
      </Alert>

      <div className="space-y-8">
        {grouped.map(([audience, templates]) => (
          <section key={audience} className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{audienceLabel(audience)}</h2>
            <Accordion
              defaultOpenId={templates[0]?.template_key}
              items={templates.map((t) => ({
                id: t.template_key,
                title: t.title,
                subtitle: t.template_key,
                badge:
                  scope === 'firm' && 'is_override' in t && t.is_override
                    ? 'Custom'
                    : audience === 'client'
                      ? 'Client'
                      : undefined,
                children: (
                  <EmailTemplateEditor
                    template={t}
                    canEdit={!offline}
                    saving={savingKey === t.template_key && saveMutation.isPending}
                    onSave={(draft) =>
                      saveMutation.mutate({
                        templateKey: t.template_key,
                        subject: draft.subject_template,
                        body: draft.body_template,
                      })
                    }
                  />
                ),
              }))}
            />
          </section>
        ))}
      </div>
    </div>
  )
}