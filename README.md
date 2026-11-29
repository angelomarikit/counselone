# CounselOne

Enterprise legal practice management system (Phase 1 foundation).

## Stack

- React + TypeScript (strict) + Vite
- Tailwind CSS v4
- Supabase (PostgreSQL, Auth, Storage, RLS)
- React Router, TanStack Query, React Hook Form, Zod

## Quick start

1. Copy `.env.example` to `.env.local` and set Supabase URL + anon key.
2. Apply SQL migration in `supabase/migrations/20251127000001_phase1_foundation.sql` via Supabase SQL Editor or CLI.
3. `npm install` && `npm run dev`
4. Create a user through invitation flow or Supabase Auth dashboard.
5. Bootstrap platform admin: `insert into platform_admins (user_id) values ('<uuid>');`
6. Use `/platform` to provision a firm and share the invitation link.

See `docs/IMPLEMENTATION_STATUS.md` for phase tracking, `docs/DATABASE_SCHEMA.md` for schema notes, and `docs/INFRASTRUCTURE_OPS.md` for Vercel/Supabase deploy and cron.