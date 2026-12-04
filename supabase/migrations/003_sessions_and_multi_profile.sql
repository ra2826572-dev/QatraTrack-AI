-- ============================================================================
-- QatraTrack AI - Multi-User Email Sessions & Persistent Login SQL (003)
-- Safe to run multiple times in Supabase SQL Editor.
-- Allows multiple users (different Username + Phone) per login email,
-- saves every sign-in session in public.user_sessions, and keeps users
-- signed in across link clicks / reloads until Sign Out.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
SET search_path TO public, extensions;

-- 1. Remove ALL single-email uniqueness constraints & indexes on public.profiles
--    (including uq_profiles_email_idx from 002) so multiple people signing in
--    with worker@gmail.com / supervisor@gmail.com / admin@gmail.com each get
--    their own saved Name + Phone row without overwriting previous users.
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_email_key;
DROP INDEX IF EXISTS public.profiles_email_key;
DROP INDEX IF EXISTS public.uq_profiles_email_idx;
DROP INDEX IF EXISTS public.idx_profiles_email;

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) ILIKE '%email%'
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;

  FOR r IN
    SELECT indexname
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'profiles'
      AND indexdef ILIKE 'CREATE UNIQUE INDEX%'
      AND indexdef ILIKE '%email%'
  LOOP
    EXECUTE format('DROP INDEX IF EXISTS public.%I', r.indexname);
  END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS idx_profiles_email_phone ON public.profiles (lower(email), phone);

-- 2. Persistent User Sessions table (tracks active & past sessions)
CREATE TABLE IF NOT EXISTS public.user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_token TEXT NOT NULL UNIQUE,
  profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('worker', 'supervisor', 'admin')),
  username TEXT NOT NULL CHECK (char_length(trim(username)) >= 2),
  phone TEXT NOT NULL CHECK (char_length(trim(phone)) >= 7),
  is_active BOOLEAN NOT NULL DEFAULT true,
  signed_in_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  signed_out_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_token ON public.user_sessions (session_token);
CREATE INDEX IF NOT EXISTS idx_user_sessions_email_active ON public.user_sessions (lower(email), is_active, signed_in_at DESC);

ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;

-- 3. Update save_signin_profile so different Name/Phone creates its own row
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
  v_phone_digits TEXT := regexp_replace(v_phone, '\D', '', 'g');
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

  IF char_length(v_phone_digits) < 7 THEN
    RAISE EXCEPTION 'Valid phone number (at least 7 digits) is required.';
  END IF;

  -- Match existing row only if same email AND same phone number
  SELECT * INTO v_profile
  FROM public.profiles
  WHERE lower(email) = v_email
    AND regexp_replace(coalesce(phone, ''), '\D', '', 'g') = v_phone_digits
  ORDER BY updated_at DESC
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.profiles
    SET name = v_username,
        phone = v_phone,
        role = v_auth_rec.role,
        profile_completed = true,
        last_active = now(),
        updated_at = now()
    WHERE id = v_profile.id
    RETURNING * INTO v_profile;
  ELSE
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

-- 4. Update upsert_app_user so multiple users sharing a login email don't overwrite each other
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
  v_phone_digits TEXT := regexp_replace(v_phone, '\D', '', 'g');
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

  IF v_phone_digits <> '' THEN
    SELECT * INTO v_profile
    FROM public.profiles
    WHERE lower(email) = v_email
      AND regexp_replace(coalesce(phone, ''), '\D', '', 'g') = v_phone_digits
    ORDER BY updated_at DESC
    LIMIT 1;
  ELSE
    SELECT * INTO v_profile
    FROM public.profiles
    WHERE lower(email) = v_email
      AND lower(trim(name)) = lower(v_name)
    ORDER BY updated_at DESC
    LIMIT 1;
  END IF;

  IF FOUND THEN
    UPDATE public.profiles
    SET name = v_name,
        role = v_role,
        phone = v_phone,
        assigned_area = v_area,
        status = v_status,
        profile_completed = (char_length(v_phone_digits) >= 7),
        last_active = now(),
        updated_at = now()
    WHERE id = v_profile.id
    RETURNING * INTO v_profile;
  ELSE
    INSERT INTO public.profiles (
      name, email, role, assigned_area, phone, profile_completed, status, last_active
    )
    VALUES (
      v_name,
      v_email,
      v_role,
      v_area,
      v_phone,
      (char_length(v_phone_digits) >= 7),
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

-- 5. Start Persistent User Session RPC (saves profile + creates active session token)
CREATE OR REPLACE FUNCTION public.start_user_session(
  p_email TEXT,
  p_role TEXT,
  p_username TEXT,
  p_phone TEXT
)
RETURNS TABLE (
  session_token TEXT,
  profile_id UUID,
  email TEXT,
  role TEXT,
  username TEXT,
  phone TEXT,
  is_active BOOLEAN,
  signed_in_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_profile public.profiles;
  v_token TEXT := replace(gen_random_uuid()::TEXT, '-', '') || encode(gen_random_bytes(8), 'hex');
  v_session public.user_sessions;
BEGIN
  v_profile := public.save_signin_profile(p_email, p_role, p_username, p_phone);

  INSERT INTO public.user_sessions (
    session_token, profile_id, email, role, username, phone, is_active, signed_in_at, last_seen_at
  )
  VALUES (
    v_token,
    v_profile.id,
    v_profile.email,
    v_profile.role,
    v_profile.name,
    v_profile.phone,
    true,
    now(),
    now()
  )
  RETURNING * INTO v_session;

  RETURN QUERY
  SELECT
    v_session.session_token,
    v_session.profile_id,
    v_session.email,
    v_session.role,
    v_session.username,
    v_session.phone,
    v_session.is_active,
    v_session.signed_in_at;
END;
$$;

GRANT EXECUTE ON FUNCTION public.start_user_session(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;

-- 6. Verify Persistent Session RPC (auto-opens Dashboard when user re-opens link)
CREATE OR REPLACE FUNCTION public.get_active_user_session(
  p_session_token TEXT
)
RETURNS TABLE (
  active BOOLEAN,
  session_token TEXT,
  profile_id UUID,
  email TEXT,
  role TEXT,
  username TEXT,
  phone TEXT,
  signed_in_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session public.user_sessions;
BEGIN
  SELECT * INTO v_session
  FROM public.user_sessions s
  WHERE s.session_token = trim(coalesce(p_session_token, ''))
    AND s.is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, ''::TEXT, NULL::UUID, ''::TEXT, ''::TEXT, ''::TEXT, ''::TEXT, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  UPDATE public.user_sessions
  SET last_seen_at = now()
  WHERE id = v_session.id;

  RETURN QUERY
  SELECT
    true,
    v_session.session_token,
    v_session.profile_id,
    v_session.email,
    v_session.role,
    v_session.username,
    v_session.phone,
    v_session.signed_in_at;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_active_user_session(TEXT) TO anon, authenticated;

-- 7. Sign Out Session RPC (marks session inactive so Sign In page appears again)
CREATE OR REPLACE FUNCTION public.end_user_session(
  p_session_token TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  UPDATE public.user_sessions
  SET is_active = false,
      signed_out_at = now(),
      last_seen_at = now()
  WHERE session_token = trim(coalesce(p_session_token, ''))
    AND is_active = true;

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.end_user_session(TEXT) TO anon, authenticated;
