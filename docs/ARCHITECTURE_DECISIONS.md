# Architecture decisions — Phase 1

## ADR-001 — Invitation-only onboarding

Public self-registration is not implemented. Firms are provisioned by platform administrators; members join via secure invitation tokens stored as SHA-256 hashes.

## ADR-002 — Permissions in PostgreSQL

Authorization for data access is enforced with RLS and security definer functions (`has_permission`, membership helpers). The frontend hides navigation for UX but is not the security boundary.

## ADR-003 — Manual platform admin bootstrap

The first `platform_admins` row is inserted via controlled SQL after identity verification to avoid a chicken-and-egg exposure in the migration.

## ADR-004 — No placeholder analytics

The overview dashboard intentionally omits synthetic metrics until Phase 2+ modules provide real data sources.