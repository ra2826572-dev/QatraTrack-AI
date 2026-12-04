-- ============================================================================
-- QatraTrack AI — Complete Supabase SQL (Error-Free & Idempotent)
-- Includes: Sign In, Post-Sign-In Username & Phone Save, Sign Up Guard,
-- and All Campaign Tables + RLS Policies
-- ============================================================================

SET search_path TO public, extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Authorized Accounts (Sign In & Sign Up Guard)
CREATE TABLE IF NOT EXISTS public.authorized_accounts (
  email TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('worker', 'supervisor', 'admin')),
  assigned_area TEXT NOT NULL DEFAULT 'Unassigned',
  password_hash TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.authorized_accounts ADD COLUMN IF NOT EXISTS password_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE public.authorized_accounts ADD COLUMN IF NOT EXISTS assigned_area TEXT NOT NULL DEFAULT 'Unassigned';
ALTER TABLE public.authorized_accounts ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

INSERT INTO public.authorized_accounts (email, role, assigned_area, password_hash, is_active)
VALUES
  ('worker@gmail.com', 'worker', 'Unassigned', crypt('game5911', gen_salt('bf')), true),
  ('supervisor@gmail.com', 'supervisor', 'Unassigned', crypt('5911game', gen_salt('bf')), true),
  ('admin@gmail.com', 'admin', 'Central Administration', crypt('59115911', gen_salt('bf')), true)
ON CONFLICT (email) DO UPDATE
SET role = EXCLUDED.role,
    password_hash = EXCLUDED.password_hash,
    is_active = EXCLUDED.is_active;

-- 2. User Profiles (Username & Phone Number saved after Sign In)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_uid UUID UNIQUE,
  name TEXT NOT NULL DEFAULT 'User',
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'worker' CHECK (role IN ('worker', 'supervisor', 'admin')),
  assigned_area TEXT NOT NULL DEFAULT 'Unassigned',
  supervisor_id UUID,
  phone TEXT NOT NULL DEFAULT '',
  profile_completed BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'On Leave')),
  last_active TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Repair old profiles table if it already existed
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;
ALTER TABLE public.profiles ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS auth_uid UUID;
ALTER TABLE public.profiles ALTER COLUMN auth_uid DROP NOT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT 'User';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'worker';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS assigned_area TEXT NOT NULL DEFAULT 'Unassigned';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS supervisor_id UUID;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS profile_completed BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'Active';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_active TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

DROP INDEX IF EXISTS public.uq_profiles_email_idx;
CREATE INDEX IF NOT EXISTS idx_profiles_email_phone ON public.profiles (lower(email), phone);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE lower(email) = 'worker@gmail.com') THEN
    INSERT INTO public.profiles (name, email, role, assigned_area, phone, profile_completed, status)
    VALUES ('Field Worker', 'worker@gmail.com', 'worker', 'Unassigned', '', false, 'Active');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE lower(email) = 'supervisor@gmail.com') THEN
    INSERT INTO public.profiles (name, email, role, assigned_area, phone, profile_completed, status)
    VALUES ('Area Supervisor', 'supervisor@gmail.com', 'supervisor', 'Unassigned', '', false, 'Active');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE lower(email) = 'admin@gmail.com') THEN
    INSERT INTO public.profiles (name, email, role, assigned_area, phone, profile_completed, status)
    VALUES ('System Administrator', 'admin@gmail.com', 'admin', 'Central Administration', '', false, 'Active');
  END IF;
END $$;

-- 3. Role Permissions Governance
CREATE TABLE IF NOT EXISTS public.role_permissions (
  role TEXT PRIMARY KEY CHECK (role IN ('worker', 'supervisor', 'admin')),
  manage_households BOOLEAN NOT NULL DEFAULT false,
  record_visits BOOLEAN NOT NULL DEFAULT true,
  manage_follow_ups BOOLEAN NOT NULL DEFAULT true,
  manage_team BOOLEAN NOT NULL DEFAULT false,
  manage_campaigns BOOLEAN NOT NULL DEFAULT false,
  system_admin BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.role_permissions (role, manage_households, record_visits, manage_follow_ups, manage_team, manage_campaigns, system_admin)
VALUES
  ('worker', true, true, true, false, false, false),
  ('supervisor', true, true, true, true, true, false),
  ('admin', true, true, true, true, true, true)
ON CONFLICT (role) DO NOTHING;

-- 4. Campaigns & Area Sectors
CREATE TABLE IF NOT EXISTS public.campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  code TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('NID (National)', 'SNID (Sub-National)', 'Mop-Up Round')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL CHECK (end_date >= start_date),
  target_households INTEGER NOT NULL DEFAULT 0 CHECK (target_households >= 0),
  covered_households INTEGER NOT NULL DEFAULT 0 CHECK (covered_households >= 0),
  status TEXT NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Active', 'Scheduled', 'Completed')),
  lead_supervisor TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (char_length(trim(name)) >= 2),
  zone TEXT NOT NULL DEFAULT '',
  supervisor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  supervisor_name TEXT NOT NULL DEFAULT '',
  coordinates_label TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Households
CREATE SEQUENCE IF NOT EXISTS public.household_code_seq START 1001;

CREATE OR REPLACE FUNCTION public.generate_unique_household_code()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  next_val BIGINT;
BEGIN
  next_val := nextval('public.household_code_seq');
  RETURN 'HH-' || lpad(next_val::TEXT, 4, '0');
END;
$$;

CREATE TABLE IF NOT EXISTS public.households (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_code TEXT NOT NULL UNIQUE DEFAULT public.generate_unique_household_code()
    CHECK (household_code ~ '^HH-[A-Z0-9-]{3,20}$'),
  head_of_household TEXT NOT NULL CHECK (char_length(trim(head_of_household)) >= 2),
  address TEXT NOT NULL CHECK (char_length(trim(address)) >= 3),
  campaign_id UUID REFERENCES public.campaigns(id) ON DELETE SET NULL,
  campaign_name TEXT DEFAULT '',
  assigned_area TEXT NOT NULL CHECK (char_length(trim(assigned_area)) >= 2),
  assigned_worker_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_worker_name TEXT NOT NULL DEFAULT 'Unassigned',
  supervisor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  official_registry_ref TEXT DEFAULT '',
  eligible_children_count INTEGER NOT NULL DEFAULT 0 CHECK (eligible_children_count >= 0 AND eligible_children_count <= 20),
  last_visit_date DATE,
  visit_status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (visit_status IN ('Completed', 'Pending', 'Revisit Required', 'Refusal Logged', 'Locked Home')),
  follow_up_status TEXT NOT NULL DEFAULT 'None'
    CHECK (follow_up_status IN ('Due Today', 'Pending', 'Completed', 'Overdue', 'None')),
  follow_up_date DATE,
  notes TEXT CHECK (notes IS NULL OR char_length(notes) <= 500),
  gps_tag TEXT DEFAULT '',
  archived BOOLEAN NOT NULL DEFAULT false,
  archived_at TIMESTAMPTZ,
  archived_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_households_worker ON public.households (assigned_worker_id);
CREATE INDEX IF NOT EXISTS idx_households_area ON public.households (assigned_area);
CREATE INDEX IF NOT EXISTS idx_households_campaign ON public.households (campaign_id);
CREATE INDEX IF NOT EXISTS idx_households_status ON public.households (visit_status, archived);

-- 6. Child Records
CREATE TABLE IF NOT EXISTS public.children_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  household_code TEXT NOT NULL,
  child_name TEXT NOT NULL CHECK (char_length(trim(child_name)) >= 2),
  age_months INTEGER NOT NULL CHECK (age_months >= 0 AND age_months <= 59),
  gender TEXT NOT NULL CHECK (gender IN ('Male', 'Female')),
  guardian_name TEXT NOT NULL DEFAULT '',
  assigned_area TEXT NOT NULL DEFAULT '',
  doses_received INTEGER NOT NULL DEFAULT 0 CHECK (doses_received >= 0),
  last_dose_date DATE,
  finger_marked BOOLEAN NOT NULL DEFAULT false,
  vaccination_status TEXT NOT NULL DEFAULT 'Due' CHECK (vaccination_status IN ('Vaccinated', 'Due', 'Missed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_children_household ON public.children_records (household_id);

-- 7. Field Visits
CREATE TABLE IF NOT EXISTS public.field_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  household_code TEXT NOT NULL,
  campaign_id UUID REFERENCES public.campaigns(id) ON DELETE SET NULL,
  campaign_name TEXT DEFAULT '',
  visit_date DATE NOT NULL,
  visit_time TIME NOT NULL DEFAULT CURRENT_TIME,
  worker_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  worker_name TEXT NOT NULL,
  eligible_children_count INTEGER NOT NULL DEFAULT 0 CHECK (eligible_children_count >= 0 AND eligible_children_count <= 20),
  vaccinated_children_count INTEGER NOT NULL DEFAULT 0 CHECK (vaccinated_children_count >= 0 AND vaccinated_children_count <= eligible_children_count),
  outcome_status TEXT NOT NULL DEFAULT 'Completed'
    CHECK (outcome_status IN ('Completed', 'Household Closed', 'Revisit Required')),
  verified_status TEXT NOT NULL CHECK (verified_status IN ('Verified Vaccinated', 'Partially Vaccinated', 'Not Vaccinated')),
  missed_reason TEXT DEFAULT '',
  follow_up_required BOOLEAN NOT NULL DEFAULT false,
  follow_up_date DATE,
  notes TEXT DEFAULT '',
  authorized_confirmed BOOLEAN NOT NULL DEFAULT true,
  corrected_by TEXT DEFAULT '',
  correction_reason TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_field_visit_household_campaign_date UNIQUE (household_id, campaign_id, visit_date)
);

CREATE INDEX IF NOT EXISTS idx_field_visits_household ON public.field_visits (household_id, visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_field_visits_worker ON public.field_visits (worker_id, visit_date DESC);

-- 8. Follow-ups & History
CREATE TABLE IF NOT EXISTS public.follow_ups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  household_code TEXT NOT NULL,
  head_of_household TEXT NOT NULL DEFAULT '',
  assigned_area TEXT NOT NULL,
  assigned_worker_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_worker_name TEXT NOT NULL DEFAULT 'Unassigned',
  campaign_id UUID REFERENCES public.campaigns(id) ON DELETE SET NULL,
  campaign_name TEXT DEFAULT '',
  source_visit_id UUID REFERENCES public.field_visits(id) ON DELETE SET NULL,
  source_visit_date DATE,
  due_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Due Today', 'Pending', 'Completed', 'Overdue')),
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 2),
  priority TEXT NOT NULL DEFAULT 'High' CHECK (priority IN ('High', 'Normal')),
  eligible_children INTEGER NOT NULL DEFAULT 0 CHECK (eligible_children >= 0 AND eligible_children <= 20),
  last_attempt_notes TEXT DEFAULT '',
  revisit_date DATE,
  revisit_time TIME,
  revisit_outcome_status TEXT
    CHECK (revisit_outcome_status IS NULL OR revisit_outcome_status IN ('Completed', 'Household Closed', 'Revisit Required')),
  revisit_verified_status TEXT
    CHECK (revisit_verified_status IS NULL OR revisit_verified_status IN ('Verified Vaccinated', 'Partially Vaccinated', 'Not Vaccinated')),
  revisit_vaccinated_count INTEGER
    CHECK (revisit_vaccinated_count IS NULL OR (revisit_vaccinated_count >= 0 AND revisit_vaccinated_count <= 20)),
  revisit_missed_reason TEXT DEFAULT '',
  revisit_result_notes TEXT DEFAULT '',
  revisit_recorded_by TEXT DEFAULT '',
  revisit_visit_id UUID REFERENCES public.field_visits(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_follow_up_source_visit UNIQUE (source_visit_id)
);

CREATE INDEX IF NOT EXISTS idx_follow_ups_household ON public.follow_ups (household_id, due_date);
CREATE INDEX IF NOT EXISTS idx_follow_ups_worker ON public.follow_ups (assigned_worker_id, status);
CREATE INDEX IF NOT EXISTS idx_follow_ups_area ON public.follow_ups (assigned_area, status);

CREATE TABLE IF NOT EXISTS public.follow_up_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  follow_up_id UUID NOT NULL REFERENCES public.follow_ups(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL CHECK (actor_role IN ('worker', 'supervisor', 'admin')),
  action TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  previous_due_date DATE,
  new_due_date DATE,
  revisit_outcome TEXT,
  note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_follow_up_history_task ON public.follow_up_history (follow_up_id, created_at DESC);

-- 9. Notifications & Activity Logs
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_profile_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('assignment', 'followup', 'campaign', 'sync', 'message')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  read BOOLEAN NOT NULL DEFAULT false,
  sender TEXT DEFAULT 'System',
  action_view TEXT DEFAULT 'dashboard',
  related_follow_up_id UUID REFERENCES public.follow_ups(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.system_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL CHECK (actor_role IN ('worker', 'supervisor', 'admin')),
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('Success', 'Warning', 'Blocked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. Sign In Verification & Post-Sign-In Username/Phone Save Functions
CREATE OR REPLACE FUNCTION public.verify_authorized_login(
  p_email TEXT,
  p_password TEXT
)
RETURNS TABLE (
  allowed BOOLEAN,
  email TEXT,
  role TEXT,
  name TEXT,
  phone TEXT,
  assigned_area TEXT,
  profile_completed BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_email TEXT := lower(trim(coalesce(p_email, '')));
  v_auth public.authorized_accounts%ROWTYPE;
  v_prof public.profiles%ROWTYPE;
BEGIN
  SELECT * INTO v_auth
  FROM public.authorized_accounts a
  WHERE lower(a.email) = v_email
    AND a.is_active = true
    AND a.password_hash = crypt(coalesce(p_password, ''), a.password_hash)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, v_email, ''::TEXT, ''::TEXT, ''::TEXT, ''::TEXT, false;
    RETURN;
  END IF;

  SELECT * INTO v_prof
  FROM public.profiles p
  WHERE lower(p.email) = v_email
  LIMIT 1;

  RETURN QUERY
  SELECT
    true,
    v_email,
    v_auth.role,
    coalesce(v_prof.name, ''),
    coalesce(v_prof.phone, ''),
    coalesce(v_prof.assigned_area, v_auth.assigned_area),
    coalesce(v_prof.profile_completed, false);
END;
$$;

GRANT EXECUTE ON FUNCTION public.verify_authorized_login(TEXT, TEXT) TO anon, authenticated;

-- Agla Page (Username & Phone Number) -> Seedha Supabase public.profiles mein save karega
CREATE OR REPLACE FUNCTION public.save_signin_profile(
  p_email TEXT,
  p_role TEXT,
  p_username TEXT,
  p_phone TEXT
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_email TEXT := lower(trim(coalesce(p_email, '')));
  v_username TEXT := trim(coalesce(p_username, ''));
  v_phone TEXT := trim(coalesce(p_phone, ''));
  v_auth_rec public.authorized_accounts%ROWTYPE;
  v_profile public.profiles;
BEGIN
  SELECT * INTO v_auth_rec
  FROM public.authorized_accounts
  WHERE lower(email) = v_email AND is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Not allowed: Unauthorized account %.', v_email;
  END IF;

  IF char_length(v_username) < 2 THEN
    RAISE EXCEPTION 'Username must be at least 2 characters.';
  END IF;

  IF char_length(regexp_replace(v_phone, '\D', '', 'g')) < 7 THEN
    RAISE EXCEPTION 'Valid phone number (at least 7 digits) is required.';
  END IF;

  UPDATE public.profiles
  SET name = v_username,
      phone = v_phone,
      role = v_auth_rec.role,
      profile_completed = true,
      last_active = now(),
      updated_at = now()
  WHERE lower(email) = v_email
  RETURNING * INTO v_profile;

  IF NOT FOUND THEN
    INSERT INTO public.profiles (
      name, email, role, assigned_area, phone, profile_completed, status, last_active
    )
    VALUES (
      v_username,
      v_email,
      v_auth_rec.role,
      v_auth_rec.assigned_area,
      v_phone,
      true,
      'Active',
      now()
    )
    RETURNING * INTO v_profile;
  END IF;

  INSERT INTO public.system_activity_logs (actor_id, actor_name, actor_role, action, target, outcome)
  VALUES (
    v_profile.id,
    v_username,
    v_auth_rec.role,
    'Saved username and phone number after sign in',
    v_email,
    'Success'
  );

  RETURN v_profile;
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_signin_profile(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;

-- Save / Update ANY user from Backend (/api/users) -> Sign Up, Post-Sign-In, Team Management, Settings
CREATE OR REPLACE FUNCTION public.upsert_app_user(
  p_email TEXT,
  p_name TEXT,
  p_role TEXT DEFAULT 'worker',
  p_phone TEXT DEFAULT '',
  p_assigned_area TEXT DEFAULT 'Unassigned',
  p_status TEXT DEFAULT 'Active'
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_email TEXT := lower(trim(coalesce(p_email, '')));
  v_name TEXT := trim(coalesce(p_name, ''));
  v_role TEXT := CASE WHEN p_role IN ('worker', 'supervisor', 'admin') THEN p_role ELSE 'worker' END;
  v_phone TEXT := trim(coalesce(p_phone, ''));
  v_area TEXT := coalesce(nullif(trim(coalesce(p_assigned_area, '')), ''), 'Unassigned');
  v_status TEXT := CASE WHEN p_status IN ('Active', 'Inactive', 'On Leave') THEN p_status ELSE 'Active' END;
  v_profile public.profiles;
BEGIN
  IF v_email = '' OR position('@' IN v_email) = 0 THEN
    RAISE EXCEPTION 'Valid email address is required.';
  END IF;
  IF char_length(v_name) < 2 THEN
    RAISE EXCEPTION 'Name / Username must be at least 2 characters.';
  END IF;

  UPDATE public.profiles
  SET name = v_name,
      role = v_role,
      phone = v_phone,
      assigned_area = v_area,
      status = v_status,
      profile_completed = (char_length(v_phone) >= 7),
      last_active = now(),
      updated_at = now()
  WHERE lower(email) = v_email
  RETURNING * INTO v_profile;

  IF NOT FOUND THEN
    INSERT INTO public.profiles (
      name, email, role, assigned_area, phone, profile_completed, status, last_active
    )
    VALUES (
      v_name,
      v_email,
      v_role,
      v_area,
      v_phone,
      (char_length(v_phone) >= 7),
      v_status,
      now()
    )
    RETURNING * INTO v_profile;
  END IF;

  INSERT INTO public.system_activity_logs (actor_id, actor_name, actor_role, action, target, outcome)
  VALUES (
    v_profile.id,
    v_name,
    v_role,
    'Saved user profile to Supabase',
    v_email,
    'Success'
  );

  RETURN v_profile;
END;
$$;

GRANT EXECUTE ON FUNCTION public.upsert_app_user(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_all_profiles()
RETURNS SETOF public.profiles
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.profiles ORDER BY created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.list_all_profiles() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.update_app_user_status(
  p_email TEXT,
  p_status TEXT
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles;
BEGIN
  UPDATE public.profiles
  SET status = CASE WHEN p_status IN ('Active', 'Inactive', 'On Leave') THEN p_status ELSE 'Active' END,
      updated_at = now()
  WHERE lower(email) = lower(trim(coalesce(p_email, '')))
  RETURNING * INTO v_profile;

  RETURN v_profile;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_app_user_status(TEXT, TEXT) TO anon, authenticated;

-- 11. Triggers & RLS Helper Functions
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_households_updated_at ON public.households;
CREATE TRIGGER trg_households_updated_at
  BEFORE UPDATE ON public.households
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_children_updated_at ON public.children_records;
CREATE TRIGGER trg_children_updated_at
  BEFORE UPDATE ON public.children_records
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_field_visits_updated_at ON public.field_visits;
CREATE TRIGGER trg_field_visits_updated_at
  BEFORE UPDATE ON public.field_visits
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_follow_ups_updated_at ON public.follow_ups;
CREATE TRIGGER trg_follow_ups_updated_at
  BEFORE UPDATE ON public.follow_ups
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.current_profile_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.profiles WHERE auth_uid = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE auth_uid = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.has_household_manage_permission()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT rp.manage_households
      FROM public.profiles p
      JOIN public.role_permissions rp ON rp.role = p.role
      WHERE p.auth_uid = auth.uid() AND p.status = 'Active'
      LIMIT 1
    ),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.has_followup_manage_permission()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT rp.manage_follow_ups
      FROM public.profiles p
      JOIN public.role_permissions rp ON rp.role = p.role
      WHERE p.auth_uid = auth.uid() AND p.status = 'Active'
      LIMIT 1
    ),
    false
  );
$$;

-- 12. Enable RLS & Policies
ALTER TABLE public.authorized_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.households ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.children_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.field_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_up_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_activity_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS profiles_select_authorized ON public.profiles;
CREATE POLICY profiles_select_authorized ON public.profiles
  FOR SELECT USING (
    auth_uid = auth.uid()
    OR public.current_user_role() IN ('admin', 'supervisor')
  );

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE USING (auth_uid = auth.uid() OR public.current_user_role() = 'admin')
  WITH CHECK (auth_uid = auth.uid() OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS role_permissions_read ON public.role_permissions;
CREATE POLICY role_permissions_read ON public.role_permissions
  FOR SELECT USING (public.current_profile_id() IS NOT NULL);

DROP POLICY IF EXISTS campaigns_read_active ON public.campaigns;
CREATE POLICY campaigns_read_active ON public.campaigns
  FOR SELECT USING (public.current_profile_id() IS NOT NULL);

DROP POLICY IF EXISTS areas_read_active ON public.areas;
CREATE POLICY areas_read_active ON public.areas
  FOR SELECT USING (public.current_profile_id() IS NOT NULL);

DROP POLICY IF EXISTS households_worker_select ON public.households;
CREATE POLICY households_worker_select ON public.households
  FOR SELECT USING (
    public.current_user_role() = 'worker'
    AND assigned_worker_id = public.current_profile_id()
    AND archived = false
  );

DROP POLICY IF EXISTS households_supervisor_select ON public.households;
CREATE POLICY households_supervisor_select ON public.households
  FOR SELECT USING (
    public.current_user_role() = 'supervisor'
    AND (
      supervisor_id = public.current_profile_id()
      OR assigned_area IN (SELECT name FROM public.areas WHERE supervisor_id = public.current_profile_id())
      OR assigned_worker_id IN (SELECT id FROM public.profiles WHERE supervisor_id = public.current_profile_id())
    )
  );

DROP POLICY IF EXISTS households_admin_select ON public.households;
CREATE POLICY households_admin_select ON public.households
  FOR SELECT USING (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS households_insert_authorized ON public.households;
CREATE POLICY households_insert_authorized ON public.households
  FOR INSERT WITH CHECK (
    public.has_household_manage_permission()
    AND (
      public.current_user_role() = 'admin'
      OR (
        public.current_user_role() = 'supervisor'
        AND (
          supervisor_id = public.current_profile_id()
          OR assigned_area IN (SELECT name FROM public.areas WHERE supervisor_id = public.current_profile_id())
        )
      )
      OR (
        public.current_user_role() = 'worker'
        AND assigned_worker_id = public.current_profile_id()
      )
    )
  );

DROP POLICY IF EXISTS households_update_authorized ON public.households;
CREATE POLICY households_update_authorized ON public.households
  FOR UPDATE USING (
    public.has_household_manage_permission()
    AND (
      public.current_user_role() = 'admin'
      OR (
        public.current_user_role() = 'supervisor'
        AND (
          supervisor_id = public.current_profile_id()
          OR assigned_area IN (SELECT name FROM public.areas WHERE supervisor_id = public.current_profile_id())
          OR assigned_worker_id IN (SELECT id FROM public.profiles WHERE supervisor_id = public.current_profile_id())
        )
      )
      OR (
        public.current_user_role() = 'worker'
        AND assigned_worker_id = public.current_profile_id()
        AND archived = false
      )
    )
  )
  WITH CHECK (public.has_household_manage_permission());

DROP POLICY IF EXISTS children_select_authorized ON public.children_records;
CREATE POLICY children_select_authorized ON public.children_records
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.households h WHERE h.id = children_records.household_id)
  );

DROP POLICY IF EXISTS children_insert_authorized ON public.children_records;
CREATE POLICY children_insert_authorized ON public.children_records
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.households h WHERE h.id = children_records.household_id AND h.archived = false)
  );

DROP POLICY IF EXISTS field_visits_select_authorized ON public.field_visits;
CREATE POLICY field_visits_select_authorized ON public.field_visits
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.households h WHERE h.id = field_visits.household_id)
  );

DROP POLICY IF EXISTS field_visits_insert_authorized ON public.field_visits;
CREATE POLICY field_visits_insert_authorized ON public.field_visits
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.households h
      WHERE h.id = field_visits.household_id
        AND h.archived = false
        AND (
          public.current_user_role() IN ('admin', 'supervisor')
          OR h.assigned_worker_id = public.current_profile_id()
        )
    )
  );

DROP POLICY IF EXISTS field_visits_update_authorized ON public.field_visits;
CREATE POLICY field_visits_update_authorized ON public.field_visits
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.households h
      WHERE h.id = field_visits.household_id
        AND (
          public.current_user_role() IN ('admin', 'supervisor')
          OR field_visits.worker_id = public.current_profile_id()
        )
    )
  )
  WITH CHECK (char_length(trim(coalesce(correction_reason, ''))) >= 3);

DROP POLICY IF EXISTS follow_ups_select_authorized ON public.follow_ups;
CREATE POLICY follow_ups_select_authorized ON public.follow_ups
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.households h WHERE h.id = follow_ups.household_id)
    OR public.current_user_role() = 'admin'
    OR (public.current_user_role() = 'worker' AND assigned_worker_id = public.current_profile_id())
  );

DROP POLICY IF EXISTS follow_ups_insert_authorized ON public.follow_ups;
CREATE POLICY follow_ups_insert_authorized ON public.follow_ups
  FOR INSERT WITH CHECK (
    public.has_followup_manage_permission()
    AND EXISTS (
      SELECT 1 FROM public.households h
      WHERE h.id = follow_ups.household_id
        AND h.archived = false
        AND (
          public.current_user_role() IN ('admin', 'supervisor')
          OR h.assigned_worker_id = public.current_profile_id()
        )
    )
  );

DROP POLICY IF EXISTS follow_ups_update_authorized ON public.follow_ups;
CREATE POLICY follow_ups_update_authorized ON public.follow_ups
  FOR UPDATE USING (
    public.has_followup_manage_permission()
    AND EXISTS (
      SELECT 1 FROM public.households h
      WHERE h.id = follow_ups.household_id
        AND (
          public.current_user_role() IN ('admin', 'supervisor')
          OR h.assigned_worker_id = public.current_profile_id()
          OR follow_ups.assigned_worker_id = public.current_profile_id()
        )
    )
  )
  WITH CHECK (public.has_followup_manage_permission());

DROP POLICY IF EXISTS follow_up_history_select_authorized ON public.follow_up_history;
CREATE POLICY follow_up_history_select_authorized ON public.follow_up_history
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.follow_ups f WHERE f.id = follow_up_history.follow_up_id)
  );

DROP POLICY IF EXISTS follow_up_history_insert_authorized ON public.follow_up_history;
CREATE POLICY follow_up_history_insert_authorized ON public.follow_up_history
  FOR INSERT WITH CHECK (
    public.has_followup_manage_permission()
    AND EXISTS (SELECT 1 FROM public.follow_ups f WHERE f.id = follow_up_history.follow_up_id)
  );

DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT USING (
    recipient_profile_id IS NULL
    OR recipient_profile_id = public.current_profile_id()
    OR public.current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS logs_select_authorized ON public.system_activity_logs;
CREATE POLICY logs_select_authorized ON public.system_activity_logs
  FOR SELECT USING (
    actor_id = public.current_profile_id()
    OR public.current_user_role() IN ('admin', 'supervisor')
  );
