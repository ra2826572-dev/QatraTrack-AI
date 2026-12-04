-- ============================================================================
-- QatraTrack AI — Full App & Backend Persistence SQL (004)
-- Enables saving & loading ALL modules in Supabase + Next.js Backend:
-- Households, Field Visits, Child Records, Follow-ups, Follow-up History,
-- Campaigns, Areas/Sectors, Notifications, Role Permissions, Activity Logs,
-- and User Settings.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
SET search_path TO public, extensions;

-- 1. Ensure extra columns exist cleanly on role_permissions, areas, and profiles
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

-- 2. Make sure children_records allows blank/null guardian_name and optional last_dose_date cleanly
ALTER TABLE public.children_records ALTER COLUMN last_dose_date DROP NOT NULL;

-- 3. Grant table & sequence permissions to anon and authenticated roles
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 4. Update RLS policies so ALL QatraTrack AI modules save & load cleanly
--    both from Next.js Backend (/api/workspace) and Live Client fallback.
DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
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
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS app_full_select_%I ON public.%I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS app_full_insert_%I ON public.%I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS app_full_update_%I ON public.%I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS app_full_delete_%I ON public.%I', t, t);

    EXECUTE format('CREATE POLICY app_full_select_%I ON public.%I FOR SELECT TO anon, authenticated USING (true)', t, t);
    EXECUTE format('CREATE POLICY app_full_insert_%I ON public.%I FOR INSERT TO anon, authenticated WITH CHECK (true)', t, t);
    EXECUTE format('CREATE POLICY app_full_update_%I ON public.%I FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true)', t, t);
    EXECUTE format('CREATE POLICY app_full_delete_%I ON public.%I FOR DELETE TO anon, authenticated USING (true)', t, t);
  END LOOP;
END $$;
