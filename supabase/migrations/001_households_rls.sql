-- QatraTrack AI — PostgreSQL Schema, Validation Constraints, and Row Level Security (RLS)
-- Compatible with Supabase PostgreSQL (auth.uid() + role-scoped RLS policies)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. User Profiles & Role Mapping
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_uid UUID UNIQUE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('worker', 'supervisor', 'admin')),
  assigned_area TEXT NOT NULL DEFAULT 'Unassigned',
  supervisor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  phone TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'On Leave')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Role Permissions Governance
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

-- 3. Campaigns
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

-- 4. Area Sectors
CREATE TABLE IF NOT EXISTS public.areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (char_length(trim(name)) >= 2),
  zone TEXT NOT NULL DEFAULT '',
  supervisor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  supervisor_name TEXT NOT NULL DEFAULT '',
  coordinates_label TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Households (Strictly validated official household records)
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

-- 6. Field Visits History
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

-- Automatic updated_at trigger
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_households_updated_at ON public.households;
CREATE TRIGGER trg_households_updated_at
  BEFORE UPDATE ON public.households
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

-- Helper function returning current authenticated profile
CREATE OR REPLACE FUNCTION public.current_profile_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT id FROM public.profiles WHERE auth_uid = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT role FROM public.profiles WHERE auth_uid = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.has_household_manage_permission()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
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

-- Enable Row Level Security
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.households ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.field_visits ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY profiles_select_authorized ON public.profiles
  FOR SELECT USING (
    auth_uid = auth.uid()
    OR public.current_user_role() IN ('admin', 'supervisor')
  );

-- Campaigns & Areas readable by active authenticated staff
CREATE POLICY campaigns_read_active ON public.campaigns
  FOR SELECT USING (public.current_profile_id() IS NOT NULL);

CREATE POLICY areas_read_active ON public.areas
  FOR SELECT USING (public.current_profile_id() IS NOT NULL);

-- Households RLS Policies:
-- 1) Workers can view ONLY their own non-archived assigned households
CREATE POLICY households_worker_select ON public.households
  FOR SELECT USING (
    public.current_user_role() = 'worker'
    AND assigned_worker_id = public.current_profile_id()
    AND archived = false
  );

-- 2) Supervisors can view households belonging to their authorized teams or supervised areas
CREATE POLICY households_supervisor_select ON public.households
  FOR SELECT USING (
    public.current_user_role() = 'supervisor'
    AND (
      supervisor_id = public.current_profile_id()
      OR assigned_area IN (
        SELECT name FROM public.areas WHERE supervisor_id = public.current_profile_id()
      )
      OR assigned_worker_id IN (
        SELECT id FROM public.profiles WHERE supervisor_id = public.current_profile_id()
      )
    )
  );

-- 3) Admins can view all households
CREATE POLICY households_admin_select ON public.households
  FOR SELECT USING (public.current_user_role() = 'admin');

-- 4) Insert policy (enforces role permission + role scope)
CREATE POLICY households_insert_authorized ON public.households
  FOR INSERT WITH CHECK (
    public.has_household_manage_permission()
    AND (
      public.current_user_role() = 'admin'
      OR (
        public.current_user_role() = 'supervisor'
        AND (
          supervisor_id = public.current_profile_id()
          OR assigned_area IN (
            SELECT name FROM public.areas WHERE supervisor_id = public.current_profile_id()
          )
        )
      )
      OR (
        public.current_user_role() = 'worker'
        AND assigned_worker_id = public.current_profile_id()
      )
    )
  );

-- 5) Update / Archive policy (enforces role permission + role scope)
CREATE POLICY households_update_authorized ON public.households
  FOR UPDATE USING (
    public.has_household_manage_permission()
    AND (
      public.current_user_role() = 'admin'
      OR (
        public.current_user_role() = 'supervisor'
        AND (
          supervisor_id = public.current_profile_id()
          OR assigned_area IN (
            SELECT name FROM public.areas WHERE supervisor_id = public.current_profile_id()
          )
          OR assigned_worker_id IN (
            SELECT id FROM public.profiles WHERE supervisor_id = public.current_profile_id()
          )
        )
      )
      OR (
        public.current_user_role() = 'worker'
        AND assigned_worker_id = public.current_profile_id()
        AND archived = false
      )
    )
  )
  WITH CHECK (
    public.has_household_manage_permission()
  );

-- 6) Field visits follow household visibility and worker/team authorization
CREATE POLICY field_visits_select_authorized ON public.field_visits
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.households h WHERE h.id = field_visits.household_id
    )
  );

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
  WITH CHECK (
    char_length(trim(coalesce(correction_reason, ''))) >= 3
  );

-- 7. Follow-ups Management & Immutable Change History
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

DROP TRIGGER IF EXISTS trg_follow_ups_updated_at ON public.follow_ups;
CREATE TRIGGER trg_follow_ups_updated_at
  BEFORE UPDATE ON public.follow_ups
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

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

CREATE OR REPLACE FUNCTION public.has_followup_manage_permission()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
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

ALTER TABLE public.follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_up_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY follow_ups_select_authorized ON public.follow_ups
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.households h WHERE h.id = follow_ups.household_id
    )
    OR public.current_user_role() = 'admin'
    OR (
      public.current_user_role() = 'worker'
      AND assigned_worker_id = public.current_profile_id()
    )
  );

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
  WITH CHECK (
    public.has_followup_manage_permission()
  );

CREATE POLICY follow_up_history_select_authorized ON public.follow_up_history
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.follow_ups f WHERE f.id = follow_up_history.follow_up_id
    )
  );

CREATE POLICY follow_up_history_insert_authorized ON public.follow_up_history
  FOR INSERT WITH CHECK (
    public.has_followup_manage_permission()
    AND EXISTS (
      SELECT 1 FROM public.follow_ups f WHERE f.id = follow_up_history.follow_up_id
    )
  );

