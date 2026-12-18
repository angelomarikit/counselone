export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type FirmStatus = 'active' | 'suspended' | 'archived'
export type MembershipStatus = 'active' | 'invited' | 'suspended' | 'deactivated'
export type InvitationStatus = 'pending' | 'accepted' | 'revoked' | 'expired'
export type ContactKind = 'person' | 'organization'
export type MatterStatus = 'draft' | 'active' | 'on_hold' | 'closed' | 'archived'
export type MatterCategory = 'litigation' | 'non_litigation'
export type MatterClientRole = 'unknown' | 'respondent' | 'petitioner'
export type MatterPartyRole =
  | 'client'
  | 'opposing_party'
  | 'opposing_counsel'
  | 'witness'
  | 'related_party'
  | 'other'
export type LeadStatus = 'new' | 'qualified' | 'conflict_review' | 'cleared' | 'declined' | 'converted'
export type ConflictDecision = 'pending' | 'cleared' | 'declined'
export type NoteVisibility = 'internal' | 'team' | 'restricted'
export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'done' | 'cancelled'
export type TaskPriority = 'low' | 'normal' | 'high' | 'urgent'
export type CalendarEventKind = 'deadline' | 'hearing' | 'meeting' | 'reminder' | 'other'
export type CalendarProvider = 'google' | 'microsoft'
export type CalendarIntegrationStatus = 'pending' | 'connected' | 'error' | 'disconnected' | 'revoked'
export type InvoiceStatus =
  | 'draft'
  | 'pending'
  | 'pending_payment'
  | 'statement_paid'
  | 'issued'
  | 'partially_paid'
  | 'paid'
  | 'void'
export type ExpenseStatus = 'draft' | 'submitted' | 'approved' | 'rejected'
export type CashbookEntryKind = 'receipt' | 'disbursement' | 'adjustment'
export type FundLedgerEntryType = 'deposit' | 'refund' | 'disbursement' | 'invoice_application'
export type RetainerStatus = 'active' | 'expired' | 'closed'
export type FirmAccountType = 'partner' | 'standard' | 'trial' | 'suspended_billing'
export type FirmBillingStatus = 'none' | 'payment_pending' | 'active' | 'past_due'
export type PlatformInvoiceStatus = 'draft' | 'sent' | 'paid' | 'void'

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          email: string
          full_name: string | null
          avatar_url: string | null
          phone: string | null
          job_title: string | null
          timezone: string
          locale: string
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          email: string
          full_name?: string | null
          avatar_url?: string | null
          phone?: string | null
          job_title?: string | null
          timezone?: string
          locale?: string
          is_active?: boolean
        }
        Update: {
          full_name?: string | null
          avatar_url?: string | null
          phone?: string | null
          job_title?: string | null
          timezone?: string
          locale?: string
          is_active?: boolean
        }
        Relationships: []
      }
      firms: {
        Row: {
          id: string
          name: string
          slug: string
          status: FirmStatus
          legal_name: string | null
          registration_number: string | null
          default_currency: string
          timezone: string
          logo_url: string | null
          brand_palette_id: string
          usd_to_php_display_rate: number | null
          created_at: string
          updated_at: string
          created_by: string | null
        }
        Insert: {
          id?: string
          name: string
          slug: string
          status?: FirmStatus
          legal_name?: string | null
          registration_number?: string | null
          default_currency?: string
          timezone?: string
          logo_url?: string | null
          brand_palette_id?: string
          usd_to_php_display_rate?: number | null
          created_by?: string | null
        }
        Update: {
          name?: string
          legal_name?: string | null
          registration_number?: string | null
          default_currency?: string
          timezone?: string
          logo_url?: string | null
          brand_palette_id?: string
          usd_to_php_display_rate?: number | null
          status?: FirmStatus
        }
        Relationships: []
      }
      firm_subscription_profiles: {
        Row: {
          firm_id: string
          account_type: FirmAccountType
          seat_limit: number
          monthly_amount_php: number
          billing_status: FirmBillingStatus
          xendit_customer_id: string | null
          operator_notes: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          firm_id: string
          account_type?: FirmAccountType
          seat_limit?: number
          monthly_amount_php?: number
          billing_status?: FirmBillingStatus
          xendit_customer_id?: string | null
          operator_notes?: string | null
          updated_by?: string | null
        }
        Update: {
          account_type?: FirmAccountType
          seat_limit?: number
          monthly_amount_php?: number
          billing_status?: FirmBillingStatus
          xendit_customer_id?: string | null
          operator_notes?: string | null
          updated_by?: string | null
        }
        Relationships: []
      }
      firm_memberships: {
        Row: {
          id: string
          firm_id: string
          user_id: string
          status: MembershipStatus
          invited_at: string | null
          joined_at: string | null
          deactivated_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          user_id: string
          status?: MembershipStatus
          invited_at?: string | null
          joined_at?: string | null
        }
        Update: {
          status?: MembershipStatus
          joined_at?: string | null
          deactivated_at?: string | null
        }
        Relationships: []
      }
      membership_roles: {
        Row: {
          id: string
          membership_id: string
          role_id: string
          assigned_at: string
          assigned_by: string | null
        }
        Insert: {
          membership_id: string
          role_id: string
          assigned_by?: string | null
        }
        Update: {
          role_id?: string
        }
        Relationships: []
      }
      roles: {
        Row: {
          id: string
          code: string
          display_name: string
          description: string | null
          is_system: boolean
          firm_id: string | null
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      permissions: {
        Row: {
          id: string
          code: string
          resource: string
          action: string
          description: string | null
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      role_permissions: {
        Row: {
          role_id: string
          permission_id: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      firm_invitations: {
        Row: {
          id: string
          firm_id: string
          email: string
          role_id: string
          token_hash: string
          status: InvitationStatus
          invited_by: string
          expires_at: string
          accepted_at: string | null
          accepted_by: string | null
          message: string | null
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      audit_events: {
        Row: {
          id: string
          firm_id: string | null
          actor_id: string | null
          action: string
          entity_type: string
          entity_id: string | null
          metadata: Json
          correlation_id: string | null
          ip_address: string | null
          user_agent: string | null
          created_at: string
        }
        Insert: {
          firm_id?: string | null
          actor_id?: string | null
          action: string
          entity_type: string
          entity_id?: string | null
          metadata?: Json
        }
        Update: never
        Relationships: []
      }
      practice_areas: {
        Row: {
          id: string
          firm_id: string
          name: string
          code: string
          is_active: boolean
          created_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          name: string
          code: string
          is_active?: boolean
        }
        Update: {
          name?: string
          code?: string
          is_active?: boolean
        }
        Relationships: []
      }
      offices: {
        Row: {
          id: string
          firm_id: string
          name: string
          code: string
          city: string | null
          country_code: string | null
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          name: string
          code: string
          city?: string | null
          country_code?: string | null
          is_active?: boolean
        }
        Update: {
          name?: string
          code?: string
          city?: string | null
          country_code?: string | null
          is_active?: boolean
        }
        Relationships: []
      }
      practice_groups: {
        Row: {
          id: string
          firm_id: string
          office_id: string | null
          practice_area_id: string | null
          name: string
          code: string
          description: string | null
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          office_id?: string | null
          practice_area_id?: string | null
          name: string
          code: string
          description?: string | null
          is_active?: boolean
        }
        Update: {
          office_id?: string | null
          practice_area_id?: string | null
          name?: string
          code?: string
          description?: string | null
          is_active?: boolean
        }
        Relationships: []
      }
      practice_group_members: {
        Row: {
          id: string
          firm_id: string
          practice_group_id: string
          user_id: string
          member_title: string | null
          joined_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          practice_group_id: string
          user_id: string
          member_title?: string | null
        }
        Update: { member_title?: string | null }
        Relationships: []
      }
      contacts: {
        Row: {
          id: string
          firm_id: string
          kind: ContactKind
          display_name: string
          email: string | null
          phone: string | null
          organization_name: string | null
          job_title: string | null
          address_line: string | null
          city: string | null
          region: string | null
          country_code: string | null
          notes: string | null
          is_client: boolean
          billing_currency: string | null
          default_hourly_rate: number | null
          archived_at: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          kind?: ContactKind
          display_name: string
          email?: string | null
          phone?: string | null
          organization_name?: string | null
          job_title?: string | null
          address_line?: string | null
          city?: string | null
          region?: string | null
          country_code?: string | null
          notes?: string | null
          is_client?: boolean
          billing_currency?: string | null
          default_hourly_rate?: number | null
          created_by?: string | null
        }
        Update: {
          kind?: ContactKind
          display_name?: string
          email?: string | null
          phone?: string | null
          organization_name?: string | null
          job_title?: string | null
          address_line?: string | null
          city?: string | null
          region?: string | null
          country_code?: string | null
          notes?: string | null
          is_client?: boolean
          billing_currency?: string | null
          default_hourly_rate?: number | null
          archived_at?: string | null
        }
        Relationships: []
      }
      contact_aliases: {
        Row: {
          id: string
          firm_id: string
          contact_id: string
          alias: string
          created_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          contact_id: string
          alias: string
        }
        Update: { alias?: string }
        Relationships: []
      }
      contact_persons: {
        Row: {
          id: string
          firm_id: string
          contact_id: string
          full_name: string
          email: string | null
          phone: string | null
          job_title: string | null
          receives_invoices: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          contact_id: string
          full_name: string
          email?: string | null
          phone?: string | null
          job_title?: string | null
          receives_invoices?: boolean
        }
        Update: {
          full_name?: string
          email?: string | null
          phone?: string | null
          job_title?: string | null
          receives_invoices?: boolean
        }
        Relationships: []
      }
      matters: {
        Row: {
          id: string
          firm_id: string
          reference_number: string
          title: string
          description: string | null
          status: MatterStatus
          practice_area_id: string | null
          office_id: string | null
          practice_group_id: string | null
          client_contact_id: string | null
          responsible_user_id: string | null
          opened_on: string | null
          closed_on: string | null
          court_name: string | null
          court_branch: string | null
          court_city: string | null
          court_province: string | null
          case_type: string | null
          court_type: string | null
          matter_category: MatterCategory
          client_role: MatterClientRole
          case_title: string | null
          docket_number: string | null
          jurisdiction: string | null
          is_restricted: boolean
          billing_currency: string | null
          source_lead_id: string | null
          archived_at: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          reference_number: string
          title: string
          description?: string | null
          status?: MatterStatus
          practice_area_id?: string | null
          office_id?: string | null
          practice_group_id?: string | null
          client_contact_id?: string | null
          responsible_user_id?: string | null
          opened_on?: string | null
          closed_on?: string | null
          court_name?: string | null
          court_branch?: string | null
          court_city?: string | null
          court_province?: string | null
          case_type?: string | null
          court_type?: string | null
          matter_category?: MatterCategory
          client_role?: MatterClientRole
          case_title?: string | null
          docket_number?: string | null
          jurisdiction?: string | null
          is_restricted?: boolean
          billing_currency?: string | null
          source_lead_id?: string | null
          created_by?: string | null
        }
        Update: {
          title?: string
          description?: string | null
          status?: MatterStatus
          practice_area_id?: string | null
          office_id?: string | null
          practice_group_id?: string | null
          client_contact_id?: string | null
          responsible_user_id?: string | null
          opened_on?: string | null
          closed_on?: string | null
          court_name?: string | null
          court_branch?: string | null
          court_city?: string | null
          court_province?: string | null
          case_type?: string | null
          court_type?: string | null
          matter_category?: MatterCategory
          client_role?: MatterClientRole
          case_title?: string | null
          docket_number?: string | null
          jurisdiction?: string | null
          is_restricted?: boolean
          billing_currency?: string | null
          archived_at?: string | null
        }
        Relationships: []
      }
      matter_litigation_snapshots: {
        Row: {
          id: string
          firm_id: string
          matter_id: string
          snapshot: Json
          reason: string | null
          archived_by: string | null
          archived_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          matter_id: string
          snapshot: Json
          reason?: string | null
          archived_by?: string | null
          archived_at?: string
        }
        Update: {
          snapshot?: Json
          reason?: string | null
        }
        Relationships: []
      }
      matter_members: {
        Row: {
          id: string
          firm_id: string
          matter_id: string
          user_id: string
          member_role: string
          assigned_at: string
          assigned_by: string | null
        }
        Insert: {
          id?: string
          firm_id: string
          matter_id: string
          user_id: string
          member_role?: string
          assigned_by?: string | null
        }
        Update: { member_role?: string }
        Relationships: []
      }
      matter_parties: {
        Row: {
          id: string
          firm_id: string
          matter_id: string
          contact_id: string
          party_role: MatterPartyRole
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          matter_id: string
          contact_id: string
          party_role: MatterPartyRole
          notes?: string | null
        }
        Update: { party_role?: MatterPartyRole; notes?: string | null }
        Relationships: []
      }
      matter_notes: {
        Row: {
          id: string
          firm_id: string
          matter_id: string
          author_id: string
          body: string
          visibility: NoteVisibility
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          matter_id: string
          author_id: string
          body: string
          visibility?: NoteVisibility
        }
        Update: { body?: string; visibility?: NoteVisibility }
        Relationships: []
      }
      matter_status_history: {
        Row: {
          id: string
          firm_id: string
          matter_id: string
          from_status: MatterStatus | null
          to_status: MatterStatus
          reason: string | null
          changed_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          matter_id: string
          from_status?: MatterStatus | null
          to_status: MatterStatus
          reason?: string | null
          changed_by?: string | null
        }
        Update: never
        Relationships: []
      }
      leads: {
        Row: {
          id: string
          firm_id: string
          status: LeadStatus
          source: string | null
          title: string
          description: string | null
          primary_contact_name: string | null
          primary_contact_email: string | null
          primary_contact_phone: string | null
          primary_contact_id: string | null
          owner_user_id: string | null
          archived_at: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          status?: LeadStatus
          source?: string | null
          title: string
          description?: string | null
          primary_contact_name?: string | null
          primary_contact_email?: string | null
          primary_contact_phone?: string | null
          primary_contact_id?: string | null
          owner_user_id?: string | null
          created_by?: string | null
        }
        Update: {
          status?: LeadStatus
          source?: string | null
          title?: string
          description?: string | null
          primary_contact_name?: string | null
          primary_contact_email?: string | null
          primary_contact_phone?: string | null
          primary_contact_id?: string | null
          owner_user_id?: string | null
          archived_at?: string | null
        }
        Relationships: []
      }
      lead_parties: {
        Row: {
          id: string
          firm_id: string
          lead_id: string
          party_name: string
          party_email: string | null
          party_role: string | null
          created_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          lead_id: string
          party_name: string
          party_email?: string | null
          party_role?: string | null
        }
        Update: {
          party_name?: string
          party_email?: string | null
          party_role?: string | null
        }
        Relationships: []
      }
      conflict_checks: {
        Row: {
          id: string
          firm_id: string
          lead_id: string
          decision: ConflictDecision
          rationale: string | null
          reviewer_id: string | null
          reviewed_at: string | null
          created_by: string | null
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      conflict_matches: {
        Row: {
          id: string
          firm_id: string
          conflict_check_id: string
          match_type: string
          matched_name: string
          matched_contact_id: string | null
          matched_matter_id: string | null
          is_restricted_hint: boolean
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      document_folders: {
        Row: {
          id: string
          firm_id: string
          matter_id: string | null
          parent_folder_id: string | null
          name: string
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          matter_id?: string | null
          parent_folder_id?: string | null
          name: string
          created_by?: string | null
        }
        Update: { name?: string; parent_folder_id?: string | null }
        Relationships: []
      }
      documents: {
        Row: {
          id: string
          firm_id: string
          folder_id: string | null
          matter_id: string | null
          client_contact_id: string | null
          title: string
          file_extension: string | null
          description: string | null
          confidentiality: string
          current_version_id: string | null
          archived_at: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          folder_id?: string | null
          matter_id?: string | null
          client_contact_id?: string | null
          title: string
          file_extension?: string | null
          description?: string | null
          confidentiality?: string
          created_by?: string | null
        }
        Update: {
          title?: string
          description?: string | null
          folder_id?: string | null
          matter_id?: string | null
          client_contact_id?: string | null
          current_version_id?: string | null
          archived_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      document_versions: {
        Row: {
          id: string
          firm_id: string
          document_id: string
          version_number: number
          storage_path: string
          file_name: string
          mime_type: string | null
          byte_size: number | null
          upload_status: 'pending' | 'ready' | 'failed'
          version_notes: string | null
          uploaded_by: string
          created_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          document_id: string
          version_number: number
          storage_path: string
          file_name: string
          mime_type?: string | null
          byte_size?: number | null
          upload_status?: 'pending' | 'ready' | 'failed'
          version_notes?: string | null
          uploaded_by: string
        }
        Update: {
          upload_status?: 'pending' | 'ready' | 'failed'
          version_notes?: string | null
        }
        Relationships: []
      }
      tasks: {
        Row: {
          id: string
          firm_id: string
          matter_id: string
          title: string
          description: string | null
          status: TaskStatus
          priority: TaskPriority
          assignee_id: string | null
          created_by: string | null
          due_at: string | null
          completed_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          matter_id: string
          title: string
          description?: string | null
          status?: TaskStatus
          priority?: TaskPriority
          assignee_id?: string | null
          created_by?: string | null
          due_at?: string | null
        }
        Update: {
          status?: TaskStatus
          priority?: TaskPriority
          assignee_id?: string | null
          due_at?: string | null
          completed_at?: string | null
        }
        Relationships: []
      }
      calendar_integrations: {
        Row: {
          id: string
          firm_id: string
          user_id: string
          provider: CalendarProvider
          account_email: string | null
          status: CalendarIntegrationStatus
          selected_calendar_id: string | null
          selected_calendar_name: string | null
          available_calendars: Json
          sync_enabled: boolean
          sync_tasks: boolean
          share_settings: Json
          last_sync_at: string | null
          last_sync_error: string | null
          created_at: string
          updated_at: string
        }
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }
      calendar_event_mappings: {
        Row: {
          id: string
          firm_id: string
          integration_id: string
          source_type: string
          source_id: string
          external_event_id: string
          external_calendar_id: string
          external_etag: string | null
          last_pushed_at: string
          source_updated_at: string
        }
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }
      calendar_event_assignees: {
        Row: {
          id: string
          firm_id: string
          calendar_event_id: string
          user_id: string
          assigned_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          calendar_event_id: string
          user_id: string
          assigned_at?: string
        }
        Update: Record<string, never>
        Relationships: []
      }
      calendar_events: {
        Row: {
          id: string
          firm_id: string
          matter_id: string | null
          client_contact_id: string | null
          title: string
          description: string | null
          kind: CalendarEventKind
          starts_at: string
          ends_at: string | null
          all_day: boolean
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          matter_id?: string | null
          client_contact_id?: string | null
          title: string
          description?: string | null
          kind?: CalendarEventKind
          starts_at: string
          ends_at?: string | null
          all_day?: boolean
          created_by?: string | null
        }
        Update: {
          title?: string
          description?: string | null
          kind?: CalendarEventKind
          starts_at?: string
          ends_at?: string | null
          client_contact_id?: string | null
          matter_id?: string | null
        }
        Relationships: []
      }
      billing_rates: {
        Row: {
          id: string
          firm_id: string
          user_id: string | null
          matter_id: string | null
          label: string
          rate_per_hour: number
          currency: string
          effective_from: string
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      time_entries: {
        Row: {
          id: string
          firm_id: string
          matter_id: string
          user_id: string
          entry_date: string
          duration_minutes: number
          activity: string | null
          description: string | null
          billable: boolean
          currency: string
          rate_per_hour: number
          amount: number
          invoice_line_id: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      invoices: {
        Row: {
          id: string
          firm_id: string
          matter_id: string
          client_contact_id: string | null
          status: InvoiceStatus
          invoice_number: string | null
          billing_statement_number: string | null
          billing_statement_issued_at: string | null
          statement_paid_at: string | null
          statement_paid_by: string | null
          currency: string
          subtotal: number
          tax_amount: number
          total: number
          amount_paid: number
          issue_date: string | null
          due_date: string | null
          notes: string | null
          billing_fx_quote_currency: string | null
          billing_fx_rate: number | null
          billing_fx_locked_on: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      invoice_lines: {
        Row: {
          id: string
          firm_id: string
          invoice_id: string
          time_entry_id: string | null
          expense_id: string | null
          description: string
          quantity_hours: number
          unit_price: number
          line_total: number
          sort_order: number
        }
        Insert: never
        Update: never
        Relationships: []
      }
      payments: {
        Row: {
          id: string
          firm_id: string
          amount: number
          currency: string
          paid_on: string
          method: string
          reference: string | null
          created_by: string | null
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      payment_allocations: {
        Row: {
          id: string
          firm_id: string
          payment_id: string
          invoice_id: string
          amount: number
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      expense_categories: {
        Row: {
          id: string
          firm_id: string
          name: string
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      expenses: {
        Row: {
          id: string
          firm_id: string
          matter_id: string
          category_id: string | null
          expense_date: string
          vendor: string | null
          description: string
          amount: number
          currency: string
          billable: boolean
          status: ExpenseStatus
          invoice_line_id: string | null
          paid_on: string | null
          receipt_reference: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      expense_attachments: {
        Row: {
          id: string
          firm_id: string
          expense_id: string
          file_name: string
          storage_path: string
          byte_size: number
          mime_type: string | null
          upload_status: string
          uploaded_by: string | null
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      cashbook_categories: {
        Row: {
          id: string
          firm_id: string
          name: string
          kind: CashbookEntryKind
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      cashbook_entries: {
        Row: {
          id: string
          firm_id: string
          entry_date: string
          kind: CashbookEntryKind
          amount: number
          currency: string
          category_id: string | null
          matter_id: string | null
          description: string
          reference: string | null
          source_type: string | null
          source_id: string | null
          created_by: string | null
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      trust_accounts: {
        Row: {
          id: string
          firm_id: string
          name: string
          currency: string
          is_default: boolean
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      client_fund_accounts: {
        Row: {
          id: string
          firm_id: string
          trust_account_id: string
          matter_id: string
          client_contact_id: string | null
          label: string
          currency: string
          balance: number
          created_at: string
          updated_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      fund_ledger_entries: {
        Row: {
          id: string
          firm_id: string
          client_fund_account_id: string
          entry_type: FundLedgerEntryType
          amount: number
          entry_date: string
          description: string
          reference: string | null
          invoice_id: string | null
          idempotency_key: string | null
          created_by: string | null
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      retainer_agreements: {
        Row: {
          id: string
          firm_id: string
          matter_id: string
          title: string
          currency: string
          fee_amount: number | null
          overage_hourly_rate: number | null
          included_hours: number
          hours_used: number
          rollover_hours: number
          opening_rollover_hours: number
          rollover_months: number
          start_date: string
          end_date: string | null
          status: RetainerStatus
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      retainer_usage: {
        Row: {
          id: string
          firm_id: string
          retainer_agreement_id: string
          time_entry_id: string
          hours: number
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      document_index_jobs: {
        Row: {
          id: string
          firm_id: string
          document_version_id: string
          status: 'pending' | 'processing' | 'ready' | 'failed' | 'skipped'
          error_message: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          firm_id: string
          document_version_id: string
          status?: 'pending' | 'processing' | 'ready' | 'failed' | 'skipped'
          error_message?: string | null
        }
        Update: never
        Relationships: []
      }
      lead_conversions: {
        Row: {
          id: string
          firm_id: string
          lead_id: string
          matter_id: string
          contact_id: string | null
          converted_by: string
          converted_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      platform_admins: {
        Row: {
          user_id: string
          granted_by: string | null
          granted_at: string
          notes: string | null
        }
        Insert: never
        Update: never
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      provision_firm: {
        Args: {
          p_name: string
          p_slug: string
          p_owner_email: string
          p_legal_name?: string
          p_default_currency?: string
          p_timezone?: string
        }
        Returns: Json
      }
      create_firm_invitation: {
        Args: {
          p_firm_id: string
          p_email: string
          p_role_code: string
          p_message?: string
        }
        Returns: Json
      }
      accept_firm_invitation: {
        Args: { p_raw_token: string }
        Returns: Json
      }
      log_audit_event: {
        Args: {
          p_firm_id: string | null
          p_action: string
          p_entity_type: string
          p_entity_id?: string
          p_metadata?: Json
          p_correlation_id?: string
        }
        Returns: string
      }
      is_platform_admin: {
        Args: Record<string, never>
        Returns: boolean
      }
      get_firm_subscription: {
        Args: { p_firm_id: string }
        Returns: Json
      }
      get_firm_bir_profile: {
        Args: { p_firm_id: string }
        Returns: Json
      }
      upsert_firm_bir_profile: {
        Args: {
          p_firm_id: string
          p_registered_name: string
          p_trade_name?: string
          p_tin?: string
          p_branch_code?: string
          p_rdo?: string
          p_vat_status?: string
          p_registered_address?: string
          p_invoice_series_prefix?: string
          p_invoice_next_number?: number
          p_percentage_tax_rate?: number
          p_compliance_notes?: string | null
        }
        Returns: undefined
      }
      get_firm_bir_tax_summary: {
        Args: { p_firm_id: string; p_currency?: string | null }
        Returns: Json
      }
      get_firm_receivables_summary: {
        Args: { p_firm_id: string; p_currency?: string | null }
        Returns: Json
      }
      get_firm_billing_overview: {
        Args: { p_firm_id: string; p_currency?: string | null }
        Returns: Json
      }
      get_firm_saas_invoices: {
        Args: { p_firm_id: string; p_limit?: number }
        Returns: {
          id: string
          invoice_number: string
          amount_php: number
          due_date: string
          status: PlatformInvoiceStatus
          period_label: string | null
          sent_at: string | null
          paid_at: string | null
          created_at: string
        }[]
      }
      provision_self_service_trial_workspace: {
        Args: {
          p_firm_name: string
          p_full_name: string
          p_phone?: string | null
          p_job_title?: string | null
          p_country?: string | null
          p_team_size?: string | null
          p_goals?: string | null
          p_subscription_plan?: string
          p_seat_limit?: number
          p_billing_interval?: string
          p_subscription_currency?: string
          p_selected_addons?: Json
          p_pricing_snapshot?: Json
          p_timezone?: string
        }
        Returns: Json
      }
      platform_list_firms: {
        Args: { p_search?: string; p_limit?: number; p_offset?: number }
        Returns: {
          firm_id: string
          name: string
          slug: string
          status: FirmStatus
          default_currency: string
          timezone: string
          account_type: FirmAccountType
          seat_limit: number
          monthly_amount_php: number
          billing_status: FirmBillingStatus
          active_member_count: number
          created_at: string
        }[]
      }
      platform_get_firm: {
        Args: { p_firm_id: string }
        Returns: Json
      }
      platform_upsert_firm_subscription: {
        Args: {
          p_firm_id: string
          p_account_type?: FirmAccountType
          p_seat_limit?: number
          p_monthly_amount_php?: number
          p_billing_status?: FirmBillingStatus
          p_xendit_customer_id?: string
          p_operator_notes?: string
        }
        Returns: undefined
      }
      platform_dashboard_metrics: {
        Args: Record<string, never>
        Returns: Json
      }
      platform_list_invoices: {
        Args: {
          p_firm_id?: string
          p_status?: PlatformInvoiceStatus
          p_limit?: number
        }
        Returns: {
          id: string
          firm_id: string
          firm_name: string
          invoice_number: string
          amount_php: number
          due_date: string
          status: PlatformInvoiceStatus
          sent_to_email: string | null
          sent_at: string | null
          paid_at: string | null
          period_label: string | null
          created_at: string
        }[]
      }
      platform_create_invoice: {
        Args: {
          p_firm_id: string
          p_amount_php?: number
          p_due_date: string
          p_period_label?: string
          p_operator_notes?: string
        }
        Returns: string
      }
      platform_send_invoice: {
        Args: { p_invoice_id: string; p_sent_to_email: string }
        Returns: undefined
      }
      platform_mark_invoice_paid: {
        Args: { p_invoice_id: string }
        Returns: undefined
      }
      platform_list_payment_methods: {
        Args: { p_include_archived?: boolean }
        Returns: {
          id: string
          method_type: string
          name: string
          account_holder: string
          account_number: string
          bank_name: string | null
          instructions: string
          notes: string | null
          sort_order: number
          enabled: boolean
          archived: boolean
          qr_storage_path: string | null
        }[]
      }
      platform_upsert_payment_method: {
        Args: {
          p_id?: string | null
          p_method_type: string
          p_name: string
          p_account_holder?: string
          p_account_number?: string
          p_bank_name?: string | null
          p_instructions?: string
          p_notes?: string | null
          p_sort_order?: number
          p_enabled?: boolean
          p_archived?: boolean
          p_qr_storage_path?: string | null
        }
        Returns: string
      }
      platform_archive_payment_method: {
        Args: { p_id: string }
        Returns: undefined
      }
      firm_list_enabled_payment_methods: {
        Args: Record<string, never>
        Returns: {
          id: string
          method_type: string
          name: string
          account_holder: string
          account_number: string
          bank_name: string | null
          instructions: string
          qr_storage_path: string | null
          sort_order: number
        }[]
      }
      submit_firm_subscription_payment: {
        Args: {
          p_firm_id: string
          p_plan_id: string
          p_plan_name: string
          p_billing_cycle: string
          p_payment_method_id: string
          p_sender_name: string
          p_transaction_ref: string
          p_expected_amount_php: number
          p_submitted_amount_php: number
          p_paid_on?: string
          p_remarks?: string
          p_proof_file_name?: string
          p_proof_storage_path?: string
        }
        Returns: Json
      }
      firm_attach_payment_proof: {
        Args: {
          p_firm_id: string
          p_reference: string
          p_proof_file_name: string
          p_proof_storage_path: string
        }
        Returns: undefined
      }
      firm_get_payment_submission: {
        Args: { p_firm_id: string; p_reference: string }
        Returns: Json
      }
      platform_list_payment_submissions: {
        Args: { p_status?: string | null; p_limit?: number }
        Returns: {
          id: string
          reference: string
          firm_id: string
          firm_name: string
          plan_id: string
          plan_name: string
          billing_cycle: string
          payment_method_name: string
          expected_amount_php: number
          submitted_amount_php: number
          transaction_ref: string
          paid_on: string
          status: string
          submitted_at: string
          proof_file_name: string | null
        }[]
      }
      platform_review_payment_submission: {
        Args: { p_submission_id: string; p_action: string; p_admin_remarks?: string }
        Returns: Json
      }
      get_firm_workspace_banners: {
        Args: { p_firm_id: string }
        Returns: Json
      }
      get_firm_plan_entitlements: {
        Args: { p_firm_id: string }
        Returns: Json
      }
      get_firm_billing_notification_settings: {
        Args: { p_firm_id: string }
        Returns: Json
      }
      upsert_firm_billing_notification_settings: {
        Args: {
          p_firm_id: string
          p_client_reminder_days_before?: number
          p_trial_reminder_days_before?: number
          p_auto_client_reminders_enabled?: boolean
          p_auto_notify_on_issue?: boolean
        }
        Returns: undefined
      }
      firm_resend_client_invoice_notification: {
        Args: {
          p_firm_id: string
          p_invoice_id: string
          p_recipient_contact_ids?: string[] | null
        }
        Returns: Json
      }
      get_firm_invoice_numbering_status: {
        Args: { p_firm_id: string }
        Returns: Json
      }
      get_firm_revenue_by_client: {
        Args: { p_firm_id: string; p_currency?: string | null }
        Returns: Json
      }
      get_firm_collections_report: {
        Args: { p_firm_id: string; p_currency?: string | null }
        Returns: Json
      }
      get_firm_expense_report_summary: {
        Args: { p_firm_id: string; p_currency?: string | null }
        Returns: Json
      }
      get_firm_statement_of_account: {
        Args: { p_firm_id: string; p_currency?: string | null }
        Returns: Json
      }
      get_firm_revenue_by_matter: {
        Args: { p_firm_id: string; p_currency?: string | null }
        Returns: Json
      }
      get_firm_revenue_by_lawyer: {
        Args: { p_firm_id: string; p_currency?: string | null }
        Returns: Json
      }
      get_firm_retainer_balance_report: {
        Args: { p_firm_id: string; p_currency?: string | null }
        Returns: Json
      }
      get_firm_trust_fund_report: {
        Args: { p_firm_id: string; p_currency?: string | null }
        Returns: Json
      }
      get_firm_cash_receipts_journal: {
        Args: { p_firm_id: string; p_currency?: string | null }
        Returns: Json
      }
      get_firm_cash_disbursements_journal: {
        Args: { p_firm_id: string; p_currency?: string | null }
        Returns: Json
      }
      get_firm_financial_audit_trail: {
        Args: { p_firm_id: string; p_limit?: number }
        Returns: Json
      }
      get_firm_payment_reconciliation_summary: {
        Args: { p_firm_id: string; p_currency?: string | null }
        Returns: Json
      }
      get_firm_unbilled_by_matter: {
        Args: { p_firm_id: string }
        Returns: Json
      }
      get_firm_bir_compliance_calendar: {
        Args: { p_firm_id: string }
        Returns: Json
      }
      get_firm_bir_compliance_readiness: {
        Args: { p_firm_id: string }
        Returns: Json
      }
      get_firm_bir_form_working_papers: {
        Args: { p_firm_id: string; p_currency?: string | null }
        Returns: Json
      }
      get_firm_withholding_tax_register: {
        Args: { p_firm_id: string }
        Returns: Json
      }
      upsert_firm_withholding_tax_entry: {
        Args: {
          p_firm_id: string
          p_id?: string | null
          p_client_contact_id?: string | null
          p_payment_id?: string | null
          p_certificate_number?: string | null
          p_atc_code?: string | null
          p_income_payment?: number
          p_tax_withheld?: number
          p_period_start?: string | null
          p_period_end?: string | null
          p_notes?: string | null
        }
        Returns: string
      }
      list_firm_notification_deliveries: {
        Args: { p_firm_id: string; p_limit?: number }
        Returns: {
          id: string
          kind: string
          channel: string
          status: string
          recipient_email: string | null
          subject: string
          created_at: string
        }[]
      }
      platform_list_notification_deliveries: {
        Args: { p_status?: string | null; p_limit?: number }
        Returns: {
          id: string
          firm_id: string | null
          firm_name: string | null
          kind: string
          channel: string
          status: string
          recipient_email: string | null
          subject: string | null
          scheduled_for: string
          created_at: string
        }[]
      }
      platform_list_email_templates: {
        Args: Record<string, never>
        Returns: {
          template_key: string
          audience: string
          title: string
          description: string
          subject_template: string
          body_template: string
          variable_hints: string[]
        }[]
      }
      platform_upsert_email_template: {
        Args: { p_template_key: string; p_subject_template: string; p_body_template: string }
        Returns: undefined
      }
      firm_list_client_email_templates: {
        Args: { p_firm_id: string }
        Returns: {
          template_key: string
          audience: string
          title: string
          description: string
          subject_template: string
          body_template: string
          variable_hints: string[]
          is_override: boolean
        }[]
      }
      firm_upsert_client_email_template: {
        Args: {
          p_firm_id: string
          p_template_key: string
          p_subject_template: string
          p_body_template: string
        }
        Returns: undefined
      }
      get_platform_subscription_checkout_options: {
        Args: Record<string, never>
        Returns: { xendit_checkout_enabled: boolean; manual_payments_enabled: boolean }
      }
      platform_get_operator_settings: {
        Args: Record<string, never>
        Returns: Json
      }
      platform_upsert_operator_settings: {
        Args: {
          p_billing_entity_name: string
          p_support_email?: string
          p_default_due_days?: number
          p_invoice_footer_notes?: string
          p_xendit_checkout_enabled?: boolean
        }
        Returns: undefined
      }
      platform_reports_summary: {
        Args: Record<string, never>
        Returns: Json
      }
      has_permission: {
        Args: { p_firm_id: string; p_permission_code: string }
        Returns: boolean
      }
      user_permission_codes: {
        Args: { p_firm_id: string }
        Returns: string[]
      }
      next_matter_reference: {
        Args: { p_firm_id: string }
        Returns: string
      }
      archive_and_clear_matter_litigation: {
        Args: { p_matter_id: string; p_reason?: string | null }
        Returns: Json
      }
      user_can_access_matter: {
        Args: { p_firm_id: string; p_matter_id: string }
        Returns: boolean
      }
      run_lead_conflict_check: {
        Args: { p_lead_id: string }
        Returns: string
      }
      record_conflict_decision: {
        Args: {
          p_lead_id: string
          p_decision: 'cleared' | 'declined'
          p_rationale: string
        }
        Returns: Json
      }
      convert_lead_to_matter: {
        Args: { p_lead_id: string }
        Returns: Json
      }
      accept_firm_invitation_admin_override: {
        Args: { p_raw_token: string }
        Returns: Json
      }
      user_can_access_document: {
        Args: { p_firm_id: string; p_document_id: string }
        Returns: boolean
      }
      user_can_access_folder: {
        Args: { p_firm_id: string; p_folder_id: string }
        Returns: boolean
      }
      search_documents: {
        Args: { p_firm_id: string; p_query: string; p_matter_id?: string | null; p_limit?: number }
        Returns: { document_id: string; title: string; matter_id: string | null; rank: number }[]
      }
      register_document_upload: {
        Args: {
          p_firm_id: string
          p_title: string
          p_file_name: string
          p_mime_type?: string | null
          p_byte_size?: number | null
          p_folder_id?: string | null
          p_matter_id?: string | null
          p_client_contact_id?: string | null
          p_description?: string | null
          p_version_notes?: string | null
          p_existing_document_id?: string | null
        }
        Returns: Json
      }
      link_document_to_matter: {
        Args: { p_firm_id: string; p_document_id: string; p_matter_id?: string | null }
        Returns: undefined
      }
      complete_document_version_upload: {
        Args: { p_firm_id: string; p_version_id: string; p_success: boolean }
        Returns: undefined
      }
      create_document_folder: {
        Args: {
          p_firm_id: string
          p_name: string
          p_matter_id?: string | null
          p_parent_folder_id?: string | null
        }
        Returns: string
      }
      create_task: {
        Args: {
          p_firm_id: string
          p_matter_id: string
          p_title: string
          p_description?: string | null
          p_priority?: TaskPriority
          p_assignee_id?: string | null
          p_due_at?: string | null
        }
        Returns: string
      }
      update_task_status: {
        Args: { p_firm_id: string; p_task_id: string; p_status: TaskStatus }
        Returns: undefined
      }
      create_calendar_event: {
        Args: {
          p_firm_id: string
          p_title: string
          p_starts_at: string
          p_matter_id?: string | null
          p_description?: string | null
          p_kind?: CalendarEventKind
          p_ends_at?: string | null
          p_all_day?: boolean
          p_client_contact_id?: string | null
          p_assignee_user_ids?: string[]
        }
        Returns: string
      }
      list_client_calendar_events: {
        Args: { p_firm_id: string; p_contact_id: string; p_limit?: number }
        Returns: {
          id: string
          title: string
          kind: CalendarEventKind
          starts_at: string
          matter_id: string | null
        }[]
      }
      firm_member_user_ids: {
        Args: { p_firm_id: string }
        Returns: string[]
      }
      create_time_entry: {
        Args: {
          p_firm_id: string
          p_matter_id: string
          p_duration_minutes: number
          p_description?: string | null
          p_activity?: string | null
          p_entry_date?: string
          p_billable?: boolean
          p_currency?: string | null
        }
        Returns: string
      }
      delete_time_entry: {
        Args: { p_firm_id: string; p_time_entry_id: string }
        Returns: undefined
      }
      create_draft_invoice_from_time: {
        Args: { p_firm_id: string; p_matter_id: string; p_time_entry_ids: string[] }
        Returns: string
      }
      issue_billing_statement: {
        Args: {
          p_firm_id: string
          p_invoice_id: string
          p_due_date?: string | null
          p_notify_client?: boolean
          p_recipient_contact_ids?: string[] | null
          p_billing_fx_quote_currency?: string | null
          p_billing_fx_rate?: number | null
          p_billing_fx_locked_on?: string | null
        }
        Returns: Json
      }
      firm_resend_client_billing_statement_notification: {
        Args: { p_firm_id: string; p_invoice_id: string; p_recipient_contact_ids?: string[] | null }
        Returns: Json
      }
      preview_client_billing_statement_email: {
        Args: { p_firm_id: string; p_invoice_id: string }
        Returns: Json
      }
      preview_client_invoice_email: {
        Args: { p_firm_id: string; p_invoice_id: string }
        Returns: Json
      }
      firm_send_client_billing_statement_email: {
        Args: {
          p_firm_id: string
          p_invoice_id: string
          p_recipient_contact_ids: string[]
          p_subject: string
          p_body_text: string
          p_pdf_filename: string
          p_pdf_base64: string
        }
        Returns: Json
      }
      mark_billing_statement_paid: {
        Args: {
          p_firm_id: string
          p_invoice_id: string
          p_auto_issue_invoice?: boolean
          p_notify_client?: boolean
          p_recipient_contact_ids?: string[] | null
        }
        Returns: Json
      }
      retrofit_legacy_billing_statement: {
        Args: { p_firm_id: string; p_invoice_id: string }
        Returns: Json
      }
      ensure_billing_statement_number: {
        Args: {
          p_firm_id: string
          p_invoice_id: string
          p_billing_fx_quote_currency?: string | null
          p_billing_fx_rate?: number | null
          p_billing_fx_locked_on?: string | null
        }
        Returns: Json
      }
      issue_invoice: {
        Args: {
          p_firm_id: string
          p_invoice_id: string
          p_due_date?: string | null
          p_notify_client?: boolean
          p_recipient_contact_ids?: string[] | null
        }
        Returns: Json
      }
      list_invoice_email_recipients: {
        Args: { p_firm_id: string; p_invoice_id: string }
        Returns: {
          recipient_id: string
          recipient_type: 'contact' | 'contact_person'
          contact_id: string
          display_name: string
          email: string
          parent_contact_name: string | null
          job_title: string | null
          is_primary: boolean
          party_role: string | null
          default_selected: boolean
        }[]
      }
      get_retainer_period_summary: {
        Args: { p_firm_id: string; p_retainer_id: string }
        Returns: Json
      }
      get_retainer_ledger: {
        Args: { p_firm_id: string; p_retainer_id: string; p_through?: string | null }
        Returns: {
          period_month: string
          included_hours: number
          rollover_in_hours: number
          hours_used: number
          used_from_rollover: number
          used_from_current: number
          overage_hours: number
          remaining_hours: number
          rollover_out_hours: number
          expiring_hours: number
          expiring_next_month_hours: number
        }[]
      }
      get_retainer_current_balances: {
        Args: { p_firm_id: string }
        Returns: {
          retainer_id: string
          period_month: string
          included_hours: number
          rollover_in_hours: number
          hours_used: number
          remaining_hours: number
          overage_hours: number
          rollover_out_hours: number
          expiring_hours: number
          expiring_next_month_hours: number
        }[]
      }
      update_retainer_agreement: {
        Args: {
          p_firm_id: string
          p_retainer_id: string
          p_title: string
          p_included_hours: number
          p_fee_amount: number | null
          p_rollover_months: number
          p_end_date?: string | null
          p_overage_hourly_rate?: number | null
        }
        Returns: undefined
      }
      get_firm_invoice_document: {
        Args: { p_firm_id: string; p_invoice_id: string }
        Returns: Json
      }
      get_firm_client_fund_ledger: {
        Args: { p_firm_id: string; p_limit?: number }
        Returns: {
          id: string
          account_name: string
          client_name: string
          matter_ref: string
          entry_type: string
          amount: number
          currency: string
          entry_date: string
          description: string
          reference: string
        }[]
      }
      get_firm_unbilled_billing_summary: {
        Args: { p_firm_id: string }
        Returns: Json
      }
      record_invoice_payment: {
        Args: {
          p_firm_id: string
          p_invoice_id: string
          p_amount: number
          p_method?: string
          p_reference?: string | null
          p_paid_on?: string
        }
        Returns: string
      }
      create_expense: {
        Args: {
          p_firm_id: string
          p_matter_id: string
          p_description: string
          p_amount: number
          p_expense_date?: string
          p_vendor?: string | null
          p_category_id?: string | null
          p_billable?: boolean
          p_currency?: string | null
          p_receipt_reference?: string | null
        }
        Returns: string
      }
      update_expense_receipt_reference: {
        Args: {
          p_firm_id: string
          p_expense_id: string
          p_receipt_reference: string
        }
        Returns: undefined
      }
      register_expense_receipt_upload: {
        Args: {
          p_firm_id: string
          p_expense_id: string
          p_file_name: string
          p_byte_size: number
          p_mime_type?: string | null
        }
        Returns: Json
      }
      complete_expense_receipt_upload: {
        Args: {
          p_firm_id: string
          p_attachment_id: string
          p_success?: boolean
        }
        Returns: undefined
      }
      submit_expense: {
        Args: { p_firm_id: string; p_expense_id: string }
        Returns: undefined
      }
      review_expense: {
        Args: { p_firm_id: string; p_expense_id: string; p_approve: boolean }
        Returns: undefined
      }
      mark_expense_paid: {
        Args: { p_firm_id: string; p_expense_id: string; p_paid_on?: string }
        Returns: undefined
      }
      create_draft_invoice_from_unbilled: {
        Args: { p_firm_id: string; p_matter_id: string }
        Returns: string
      }
      get_matter_client_billing_defaults: {
        Args: { p_firm_id: string; p_matter_id: string }
        Returns: {
          client_contact_id: string | null
          default_hourly_rate: number | null
          billing_currency: string | null
          matter_billing_currency: string | null
        }[]
      }
      resolve_billing_rate: {
        Args: { p_firm_id: string; p_user_id: string; p_matter_id: string }
        Returns: { rate_per_hour: number; currency: string }[]
      }
      create_draft_invoice_priced_time: {
        Args: {
          p_firm_id: string
          p_matter_id: string
          p_currency: string
          p_rate_per_hour: number
          p_vat_included?: boolean
          p_due_date?: string | null
          p_expense_ids?: string[] | null
          p_time_entry_ids?: string[] | null
        }
        Returns: string
      }
      delete_draft_billing_statement: {
        Args: { p_firm_id: string; p_invoice_id: string }
        Returns: undefined
      }
      create_draft_invoice_manual: {
        Args: {
          p_firm_id: string
          p_matter_id: string
          p_currency: string
          p_lines: Json
          p_vat_included?: boolean
          p_due_date?: string | null
          p_notes?: string | null
          p_expense_ids?: string[] | null
        }
        Returns: string
      }
      delete_expense: {
        Args: { p_firm_id: string; p_expense_id: string }
        Returns: undefined
      }
      expense_auto_approve_on_create: {
        Args: { p_firm_id: string }
        Returns: boolean
      }
      update_draft_invoice_vat: {
        Args: { p_firm_id: string; p_invoice_id: string; p_vat_included: boolean }
        Returns: undefined
      }
      create_cashbook_entry: {
        Args: {
          p_firm_id: string
          p_kind: CashbookEntryKind
          p_amount: number
          p_description: string
          p_entry_date?: string
          p_matter_id?: string | null
          p_reference?: string | null
          p_currency?: string | null
        }
        Returns: string
      }
      create_client_fund_account: {
        Args: {
          p_firm_id: string
          p_matter_id: string
          p_trust_account_id?: string | null
          p_label?: string
        }
        Returns: string
      }
      post_client_fund_entry: {
        Args: {
          p_firm_id: string
          p_account_id: string
          p_entry_type: FundLedgerEntryType
          p_amount: number
          p_description: string
          p_entry_date?: string
          p_reference?: string | null
          p_idempotency_key?: string | null
        }
        Returns: string
      }
      apply_client_fund_to_invoice: {
        Args: {
          p_firm_id: string
          p_account_id: string
          p_invoice_id: string
          p_amount: number
          p_reference?: string | null
          p_idempotency_key?: string | null
        }
        Returns: string
      }
      create_retainer_agreement: {
        Args: {
          p_firm_id: string
          p_matter_id: string
          p_title: string
          p_included_hours: number
          p_fee_amount?: number | null
          p_start_date?: string
          p_end_date?: string | null
          p_rollover_hours?: number
          p_rollover_months?: number
          p_overage_hourly_rate?: number | null
        }
        Returns: string
      }
      allocate_time_to_retainer: {
        Args: { p_firm_id: string; p_retainer_id: string; p_time_entry_id: string }
        Returns: undefined
      }
      delete_retainer_agreement: {
        Args: { p_firm_id: string; p_retainer_id: string }
        Returns: undefined
      }
      upsert_office: {
        Args: {
          p_firm_id: string
          p_name: string
          p_code: string
          p_office_id?: string | null
          p_city?: string | null
          p_country_code?: string | null
        }
        Returns: string
      }
      upsert_practice_group: {
        Args: {
          p_firm_id: string
          p_name: string
          p_code: string
          p_group_id?: string | null
          p_office_id?: string | null
          p_practice_area_id?: string | null
          p_description?: string | null
        }
        Returns: string
      }
      set_practice_group_member: {
        Args: {
          p_firm_id: string
          p_group_id: string
          p_user_id: string
          p_add?: boolean
          p_member_title?: string | null
        }
        Returns: undefined
      }
      assign_matter_practice_group: {
        Args: {
          p_firm_id: string
          p_matter_id: string
          p_practice_group_id?: string | null
          p_office_id?: string | null
        }
        Returns: undefined
      }
      set_membership_roles: {
        Args: { p_firm_id: string; p_membership_id: string; p_role_codes: string[] }
        Returns: undefined
      }
      set_matter_team_member: {
        Args: {
          p_firm_id: string
          p_matter_id: string
          p_user_id: string
          p_add?: boolean
          p_member_role?: string
        }
        Returns: undefined
      }
      set_matter_restricted: {
        Args: { p_firm_id: string; p_matter_id: string; p_is_restricted: boolean }
        Returns: undefined
      }
      list_my_calendar_integrations: {
        Args: { p_firm_id: string }
        Returns: Database['public']['Tables']['calendar_integrations']['Row'][]
      }
      update_calendar_integration_settings: {
        Args: {
          p_firm_id: string
          p_integration_id: string
          p_selected_calendar_id?: string | null
          p_sync_enabled?: boolean | null
          p_sync_tasks?: boolean | null
          p_share_settings?: Json | null
        }
        Returns: undefined
      }
      disconnect_calendar_integration: {
        Args: { p_firm_id: string; p_integration_id: string }
        Returns: undefined
      }
    }
    Enums: {
      firm_status: FirmStatus
      firm_account_type: FirmAccountType
      firm_billing_status: FirmBillingStatus
      platform_invoice_status: PlatformInvoiceStatus
      membership_status: MembershipStatus
      invitation_status: InvitationStatus
      contact_kind: ContactKind
      matter_status: MatterStatus
      matter_category: MatterCategory
      matter_client_role: MatterClientRole
      matter_party_role: MatterPartyRole
      lead_status: LeadStatus
      conflict_decision: ConflictDecision
      note_visibility: NoteVisibility
    }
    CompositeTypes: Record<string, never>
  }
}

export type Profile = Database['public']['Tables']['profiles']['Row']
export type Firm = Database['public']['Tables']['firms']['Row']
export type FirmMembership = Database['public']['Tables']['firm_memberships']['Row']
export type Role = Database['public']['Tables']['roles']['Row']
export type AuditEvent = Database['public']['Tables']['audit_events']['Row']