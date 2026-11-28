import { useEffect, useMemo, useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { interpolateTemplate, sampleVarsForTemplate } from '@/features/email-templates/email-template-utils'

export type EmailTemplateDraft = {
  template_key: string
  title: string
  description: string
  subject_template: string
  body_template: string
  variable_hints: string[]
  is_override?: boolean
}

export function EmailTemplateEditor({
  template,
  canEdit,
  saving,
  onSave,
}: {
  template: EmailTemplateDraft
  canEdit: boolean
  saving: boolean
  onSave: (draft: Pick<EmailTemplateDraft, 'subject_template' | 'body_template'>) => void
}) {
  const [subject, setSubject] = useState(template.subject_template)
  const [body, setBody] = useState(template.body_template)

  useEffect(() => {
    setSubject(template.subject_template)
    setBody(template.body_template)
  }, [template.template_key, template.subject_template, template.body_template])

  const samples = useMemo(() => sampleVarsForTemplate(template.template_key), [template.template_key])
  const previewSubject = useMemo(() => interpolateTemplate(subject, samples), [subject, samples])
  const previewBody = useMemo(() => interpolateTemplate(body, samples), [body, samples])

  return (
    <div className="space-y-4">
      {template.is_override ? (
        <Alert variant="info">This firm uses a custom override of the platform default.</Alert>
      ) : null}
      <p className="text-sm text-muted">{template.description}</p>

      <div className="flex flex-wrap gap-1.5">
        {template.variable_hints.map((v) => (
          <code key={v} className="rounded bg-warm-ivory px-1.5 py-0.5 text-[11px] text-midnight-navy">
            {`{{${v}}}`}
          </code>
        ))}
      </div>

      <label className="block space-y-1.5">
        <Label>Subject</Label>
        <Input
          className="h-10"
          value={subject}
          disabled={!canEdit}
          onChange={(e) => setSubject(e.target.value)}
        />
      </label>

      <label className="block space-y-1.5">
        <Label>Body</Label>
        <textarea
          className="min-h-[140px] w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-sm"
          value={body}
          disabled={!canEdit}
          onChange={(e) => setBody(e.target.value)}
        />
      </label>

      <div className="rounded-lg border border-dashed border-border bg-warm-ivory/30 p-3 text-sm">
        <p className="text-xs font-semibold uppercase text-muted">Preview (sample data)</p>
        <p className="mt-2 font-medium text-midnight-navy">{previewSubject}</p>
        <pre className="mt-2 whitespace-pre-wrap font-sans text-muted">{previewBody}</pre>
      </div>

      {canEdit ? (
        <Button
          type="button"
          size="sm"
          variant="primary"
          loading={saving}
          onClick={() => onSave({ subject_template: subject.trim(), body_template: body.trim() })}
        >
          Save template
        </Button>
      ) : null}
    </div>
  )
}