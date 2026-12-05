-- ============================================================================
-- QatraTrack AI — Complete All-Modules & Admin Supabase Persistence SQL (005)
-- Fixes saving & Admin visibility for:
--   1. Field Visits (field_visits)
--   2. Child Records (children_records)
--   3. Follow-ups & History (follow_ups, follow_up_history)
--   4. Notifications & Offline Sync & Logs (notifications, system_activity_logs)
--   5. Households, Campaigns, Areas, Role Permissions, Profiles, Sessions
-- Safe & idempotent — run once in Supabase SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
SET search_path TO public, extensions;

-- 1. Ensure all extra/nullable columns exist cleanly
ALTER TABLE public.children_records ALTER COLUMN last_dose_date DROP NOT NULL;
ALTER TABLE public.children_records ALTER COLUMN guardian_name SET DEFAULT '';
ALTER TABLE public.children_records ALTER COLUMN assigned_area SET DEFAULT '';

ALTER TABLE public.field_visits ALTER COLUMN campaign_name SET DEFAULT '';
ALTER TABLE public.field_visits ALTER COLUMN missed_reason SET DEFAULT '';
ALTER TABLE public.field_visits ALTER COLUMN notes SET DEFAULT '';

ALTER TABLE public.follow_ups ALTER COLUMN head_of_household SET DEFAULT '';
ALTER TABLE public.follow_ups ALTER COLUMN campaign_name SET DEFAULT '';
ALTER TABLE public.follow_ups ALTER COLUMN last_attempt_notes SET DEFAULT '';

ALTER TABLE public.role_permissions ADD COLUMN IF NOT EXISTS label TEXT NOT NULL DEFAULT '';
ALTER TABLE public.role_permissions ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
ALTER TABLE public.role_permissions ADD COLUMN IF NOT EXISTS view_analytics BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.role_permissions ADD COLUMN IF NOT EXISTS export_reports BOOLEAN NOT NULL DEFAULT true;

UPDATE public.role_permissions
SET label = CASE role
      WHEN 'worker' THEN 'Field Worker'
      WHEN 'supervisor' THEN 'Area Supervisor'
      ELSE 'Program Administrator'
    END,
    description = CASE role
      WHEN 'worker' THEN 'Door-to-door household visits, child registration, and local follow-up execution.'
      WHEN 'supervisor' THEN 'Zone monitoring, team coordination, refusal escalations, and campaign analytics.'
      ELSE 'Full user governance, role permissions, area mapping, and audit supervision.'
    END,
    view_analytics = CASE WHEN role = 'worker' THEN false ELSE true END,
    export_reports = true
WHERE label = '' OR label IS NULL;

ALTER TABLE public.areas ADD COLUMN IF NOT EXISTS assigned_workers INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.areas ADD COLUMN IF NOT EXISTS total_households INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.areas ADD COLUMN IF NOT EXISTS visited_households INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.areas ADD COLUMN IF NOT EXISTS pending_households INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.areas ADD COLUMN IF NOT EXISTS revisit_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS language_pref TEXT NOT NULL DEFAULT 'en';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS theme_pref TEXT NOT NULL DEFAULT 'light';

-- 2. Grant schema, table, and sequence access to anon & authenticated roles
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 3. Drop legacy auth.uid()-only RLS policies that blocked Admin/Worker writes via anon key
DO $$
DECLARE
  pol RECORD;
  target_tables TEXT[] := ARRAY[
    'authorized_accounts',
    'profiles',
    'role_permissions',
    'campaigns',
    'areas',
    'households',
    'children_records',
    'field_visits',
    'follow_ups',
    'follow_up_history',
    'notifications',
    'system_activity_logs',
    'user_sessions'
  ];
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = ANY(target_tables)
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, pol.tablename);
  END LOOP;
END $$;

-- 4. Apply clean full-app RLS policies so Worker, Supervisor, Admin & Backend save/load ALL modules
DO $$
DECLARE
  t TEXT;
  rw_tables TEXT[] := ARRAY[
    'profiles',
    'role_permissions',
    'campaigns',
    'areas',
    'households',
    'children_records',
    'field_visits',
    'follow_ups',
    'follow_up_history',
    'notifications',
    'system_activity_logs',
    'user_sessions'
  ];
BEGIN
  FOREACH t IN ARRAY rw_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY app_full_select_%I ON public.%I FOR SELECT TO anon, authenticated USING (true)', t, t);
    EXECUTE format('CREATE POLICY app_full_insert_%I ON public.%I FOR INSERT TO anon, authenticated WITH CHECK (true)', t, t);
    EXECUTE format('CREATE POLICY app_full_update_%I ON public.%I FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true)', t, t);
    EXECUTE format('CREATE POLICY app_full_delete_%I ON public.%I FOR DELETE TO anon, authenticated USING (true)', t, t);
  END LOOP;

  -- Keep authorized_accounts read-only for verification RPCs
  EXECUTE 'ALTER TABLE public.authorized_accounts ENABLE ROW LEVEL SECURITY';
  EXECUTE 'CREATE POLICY app_auth_accounts_select ON public.authorized_accounts FOR SELECT TO anon, authenticated USING (true)';
END $$;
