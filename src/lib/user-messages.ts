type ErrorLike = {
  message?: string
  code?: string
  details?: string
  hint?: string
}

const RPC_MESSAGES: Record<string, string> = {
  missing_permission: 'You do not have permission to complete this action. Ask your managing partner if you need access.',
  not_authenticated: 'Your session has expired. Please sign in again.',
  not_a_member: 'You are not a member of this workspace.',
  platform_admin_required: 'This action is only available to platform administrators.',
  firm_not_found: 'This firm workspace could not be found.',
  missing_calendar_create: 'You do not have permission to add calendar events.',
  missing_document_create: 'You do not have permission to upload documents.',
  no_active_membership: 'Your account is not active in this workspace.',
  matter_not_found: 'This matter could not be found.',
  lead_not_found: 'This inquiry could not be found.',
  conflict_not_cleared: 'Run a conflict check and record a decision before converting this inquiry.',
  duplicate_slug: 'That workspace name is already in use.',
  invoice_not_found: 'That invoice could not be found.',
  invoice_access_denied: 'You do not have permission to view this invoice.',
  invoice_document_invalid: 'Invoice data from the server was incomplete. Apply the latest database migrations or contact support.',
  billing_statement_unpaid:
    'Record payment for the full billing statement before issuing the invoice to the client.',
  billing_statement_not_paid: 'Mark the billing statement as paid before issuing the formal invoice.',
  billing_statement_not_pending_payment: 'Only statements with pending payment can be marked paid.',
  billing_statement_already_issued: 'This billing statement was already issued.',
  invoice_already_issued: 'An invoice was already issued for this transaction.',
  billing_statement_not_issued:
    'Issue the billing statement first (or use Assign BILL number) so the PDF gets an official BILL-YYYY-MM-… reference.',
  use_mark_billing_statement_paid: 'Use Mark as paid for billing statements in pending payment.',
  invoice_not_pending: 'This item is not a pending billing statement.',
  invoice_not_editable: 'Only draft billing statements can be edited.',
  popup_blocked: 'Your browser blocked the print window. Allow pop-ups for this site and try PDF again.',
  billing_document_no_lines: 'This billing record has no line items, so a PDF cannot be generated.',
  mixed_currency_not_allowed:
    'Unbilled time and expenses must share one currency before creating a draft invoice. Filter by currency or record items separately.',
  invalid_currency_code: 'Choose a valid 3-letter ISO currency code.',
  invoice_not_legacy_direct_issue: 'This record is not an unpaid legacy invoice that can be converted to a billing statement.',
  legacy_invoice_has_payments: 'This record already has payments — contact support before changing billing numbers.',
  integration_not_found: 'That calendar connection could not be found.',
  calendar_oauth_not_configured: 'Calendar OAuth is not configured on the server.',
  calendar_provider_not_configured: 'This calendar provider is not configured yet.',
  integration_not_connected: 'Connect your calendar account before syncing.',
  sync_disabled: 'Turn on synchronization for this connection first.',
  calendar_not_selected: 'Choose a target calendar before syncing.',
  missing_retainer_manage: 'You do not have permission to change or delete retainer agreements. Ask the firm owner to grant retainer.manage.',
  retainer_not_found: 'This retainer agreement could not be found.',
  retainer_access_denied: 'You do not have permission to view this retainer agreement.',
}

const CODE_MESSAGES: Record<string, string> = {
  '23505': 'A record with these details already exists.',
  '42501': 'You do not have permission to save this item.',
  '23503': 'This item is linked to another record and cannot be saved as entered.',
  '23502': 'Please fill in all required fields.',
  PGRST116: 'The record could not be found.',
}

export function formatUserError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (typeof error === 'string') {
    return friendlyFromText(error) ?? error
  }
  if (error instanceof Error) {
    const friendly = friendlyFromText(error.message)
    return friendly ?? fallback
  }
  if (error && typeof error === 'object' && 'message' in error) {
    const e = error as ErrorLike
    const raw = e.message ?? ''
    const friendly = friendlyFromText(raw)
    if (friendly) return friendly
    const codeMsg = e.code ? CODE_MESSAGES[e.code] : undefined
    if (codeMsg) return codeMsg
    if (raw.toLowerCase().includes('jwt') || raw.toLowerCase().includes('session')) {
      return 'Your session has expired. Please sign in again.'
    }
    if (raw.includes('Failed to fetch') || raw.includes('NetworkError')) {
      return 'We could not reach the server. Check your connection and try again.'
    }
    if (raw.length > 0 && !looksTechnical(raw)) return raw
  }
  return fallback
}

function friendlyFromText(message: string): string | null {
  const lower = message.toLowerCase()
  for (const [key, text] of Object.entries(RPC_MESSAGES)) {
    if (lower.includes(key)) return text
  }
  for (const [key, text] of Object.entries(CODE_MESSAGES)) {
    if (message.includes(key)) return text
  }
  if (lower.includes('row-level security') || lower.includes('rls')) {
    return 'You do not have permission to save this item.'
  }
  if (lower.includes('violates foreign key')) {
    return 'A related record is missing or was removed. Refresh the page and try again.'
  }
  if (lower.includes('duplicate key')) {
    return 'This record already exists.'
  }
  if (lower.includes('schema cache') || lower.includes('could not find the function')) {
    return 'This feature is not available on the server yet. Your administrator needs to apply the latest database updates in Supabase.'
  }
  if (looksTechnical(message)) return null
  return null
}

function looksTechnical(message: string): boolean {
  const lower = message.toLowerCase()
  return (
    lower.includes('supabase') ||
    lower.includes('postgres') ||
    lower.includes('pgrst') ||
    lower.includes('schema cache') ||
    lower.includes('migration') ||
    lower.includes('rpc') ||
    lower.includes('sql') ||
    lower.includes('jwt expired') ||
    /relation ".*" does not exist/.test(lower)
  )
}

export const SAVE_SUCCESS = {
  caseCreated: (title: string) => ({
    title: 'Matter saved',
    message: `"${title}" has been added to your matters.`,
  }),
  matterCreated: (title: string) => ({
    title: 'Matter saved',
    message: `"${title}" has been added to your matters.`,
  }),
  contactSaved: (name: string) => ({
    title: 'Contact saved',
    message: `${name} is now in your directory.`,
  }),
  inquirySaved: (title: string) => ({
    title: 'Inquiry saved',
    message: `"${title}" has been recorded for conflict review.`,
  }),
  documentUploaded: (name: string) => ({
    title: 'Document saved',
    message: `"${name}" was uploaded successfully.`,
  }),
  documentVersion: {
    title: 'New version saved',
    message: 'The document version was uploaded successfully.',
  },
  folderCreated: (name: string) => ({
    title: 'Folder created',
    message: `"${name}" is ready for files.`,
  }),
  taskCreated: (title: string) => ({
    title: 'Task saved',
    message: `"${title}" has been added to your task list.`,
  }),
  calendarEvent: {
    title: 'Event saved',
    message: 'The calendar event was added to your legal calendar.',
  },
  matterUpdated: {
    title: 'Changes saved',
    message: 'This matter was updated successfully.',
  },
  conflictRecorded: {
    title: 'Decision recorded',
    message: 'The conflict review decision has been saved.',
  },
} as const