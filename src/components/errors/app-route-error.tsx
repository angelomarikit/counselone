import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom'
import { AlertTriangle, Home, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

function messageFromError(error: unknown): { title: string; detail: string; hint?: string } {
  if (isRouteErrorResponse(error)) {
    return {
      title: 'Page could not load',
      detail: error.statusText || error.data?.toString() || `Error ${error.status}`,
    }
  }
  if (error instanceof Error) {
    const isFirmContext = error.message.includes('useFirm must be used within FirmProvider')
    if (isFirmContext) {
      return {
        title: 'This screen is not available here',
        detail: 'That page is built for a law firm workspace and was opened in the platform console.',
        hint: 'Use Platform → Settings or the finance links from the sidebar.',
      }
    }
    return {
      title: 'Something went wrong',
      detail: error.message,
    }
  }
  return { title: 'Something went wrong', detail: 'An unexpected error occurred.' }
}

export function AppRouteError({ homeTo = '/' }: { homeTo?: string }) {
  const error = useRouteError()
  const { title, detail, hint } = messageFromError(error)
  const showTechnical = import.meta.env.DEV && error instanceof Error

  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-warm-ivory px-4 py-12">
      <Card className="w-full max-w-lg border-border/80 shadow-lg">
        <CardContent className="space-y-5 p-8 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-midnight-navy text-muted-gold">
            <AlertTriangle className="h-7 w-7" aria-hidden />
          </span>
          <h1 className="font-display text-2xl font-semibold text-midnight-navy">{title}</h1>
          <p className="text-sm leading-relaxed text-muted">{detail}</p>
          {hint ? <p className="text-sm text-slate-teal">{hint}</p> : null}
          {showTechnical ? (
            <pre className="max-h-32 overflow-auto rounded-lg border border-border bg-surface p-3 text-left text-xs text-muted">
              {error.stack}
            </pre>
          ) : null}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button type="button" variant="primary" className="gap-2" onClick={() => window.location.reload()}>
              <RefreshCw className="h-4 w-4" />
              Try again
            </Button>
            <Link
              to={homeTo}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium text-midnight-navy hover:bg-warm-ivory"
            >
              <Home className="h-4 w-4" />
              Go home
            </Link>
          </div>
          <p className="text-xs text-muted">CounselOne · if this persists, contact your platform administrator.</p>
        </CardContent>
      </Card>
    </div>
  )
}