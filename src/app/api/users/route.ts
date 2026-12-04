import { NextRequest, NextResponse } from 'next/server';

type UserRole = 'worker' | 'supervisor' | 'admin';
type UserStatus = 'Active' | 'Inactive' | 'On Leave';

interface SupabaseProfileRow {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  assigned_area?: string | null;
  phone?: string | null;
  status?: UserStatus | null;
  profile_completed?: boolean | null;
  last_active?: string | null;
}

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const VALID_ROLES: UserRole[] = ['worker', 'supervisor', 'admin'];
const VALID_STATUSES: UserStatus[] = ['Active', 'Inactive', 'On Leave'];

function getSupabaseConfig() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  return { url, key };
}

function buildSupabaseHeaders(key: string) {
  const isJwt = key.split('.').length === 3;
  return {
    apikey: key,
    ...(isJwt ? { Authorization: `Bearer ${key}` } : {}),
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  };
}

function avatarForRole(role: UserRole): string {
  if (role === 'admin') return '/images/avatar_admin_1796207952607.jpg';
  if (role === 'supervisor') return '/images/avatar_supervisor_1796207952070.jpg';
  return '/images/avatar_field_worker_1796207951547.jpg';
}

function mapProfileRow(row: SupabaseProfileRow) {
  const role: UserRole = VALID_ROLES.includes(row.role) ? row.role : 'worker';
  const status: UserStatus =
    row.status && VALID_STATUSES.includes(row.status) ? row.status : 'Active';
  return {
    id: String(row.id),
    name: String(row.name || ''),
    email: String(row.email || '').toLowerCase(),
    role,
    assignedArea: String(row.assigned_area || 'Unassigned'),
    phone: String(row.phone || ''),
    avatarUrl: avatarForRole(role),
    status,
    lastActive: row.last_active
      ? new Date(row.last_active).toLocaleString()
      : 'Synced from Supabase',
  };
}

export async function GET() {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) {
    return NextResponse.json(
      { ok: false, error: 'Supabase environment variables are not configured.', users: [] },
      { status: 503 }
    );
  }

  const headers = buildSupabaseHeaders(key);
  try {
    let res = await fetch(`${url}/rest/v1/rpc/list_all_profiles`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
      cache: 'no-store',
    });

    if (!res.ok) {
      res = await fetch(`${url}/rest/v1/profiles?order=created_at.desc`, {
        method: 'GET',
        headers,
        cache: 'no-store',
      });
    }

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { ok: false, error: errText || 'Failed to load users from Supabase.', users: [] },
        { status: res.status }
      );
    }

    const rows = (await res.json()) as SupabaseProfileRow[];
    const users = Array.isArray(rows) ? rows.map(mapProfileRow) : [];
    return NextResponse.json({ ok: true, users });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach Supabase.',
        users: [],
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) {
    return NextResponse.json(
      { ok: false, savedToSupabase: false, error: 'Supabase is not configured.' },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, savedToSupabase: false, error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  const email = String(body.email || '').trim().toLowerCase();
  const name = String(body.name || body.username || '').trim();
  const roleRaw = String(body.role || 'worker').trim().toLowerCase() as UserRole;
  const role: UserRole = VALID_ROLES.includes(roleRaw) ? roleRaw : 'worker';
  const phone = String(body.phone || '').trim();
  const assignedArea = String(body.assignedArea || 'Unassigned').trim() || 'Unassigned';
  const statusRaw = String(body.status || 'Active').trim() as UserStatus;
  const status: UserStatus = VALID_STATUSES.includes(statusRaw) ? statusRaw : 'Active';

  if (!EMAIL_RE.test(email)) {
    return NextResponse.json(
      { ok: false, savedToSupabase: false, error: 'Valid email address is required.' },
      { status: 400 }
    );
  }
  if (name.length < 2) {
    return NextResponse.json(
      { ok: false, savedToSupabase: false, error: 'Name / Username must be at least 2 characters.' },
      { status: 400 }
    );
  }

  const headers = buildSupabaseHeaders(key);

  try {
    // 1) Preferred: upsert_app_user RPC (handles any user + bypasses RLS safely via SECURITY DEFINER)
    let res = await fetch(`${url}/rest/v1/rpc/upsert_app_user`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        p_email: email,
        p_name: name,
        p_role: role,
        p_phone: phone,
        p_assigned_area: assignedArea,
        p_status: status,
      }),
    });

    // 2) Fallback: save_signin_profile RPC (if only earlier SQL was run)
    if (res.status === 404) {
      res = await fetch(`${url}/rest/v1/rpc/save_signin_profile`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          p_email: email,
          p_role: role,
          p_username: name,
          p_phone: phone || '0000000',
        }),
      });
    }

    // 3) Fallback: direct PostgREST upsert into profiles
    if (res.status === 404) {
      res = await fetch(`${url}/rest/v1/profiles?on_conflict=email`, {
        method: 'POST',
        headers: {
          ...headers,
          Prefer: 'resolution=merge-duplicates,return=representation',
        },
        body: JSON.stringify({
          email,
          name,
          role,
          phone,
          assigned_area: assignedArea,
          status,
          profile_completed: true,
        }),
      });
    }

    if (!res.ok) {
      const errBody = await res.text();
      return NextResponse.json(
        {
          ok: false,
          savedToSupabase: false,
          error: errBody || `Supabase returned ${res.status}`,
        },
        { status: res.status >= 400 ? res.status : 500 }
      );
    }

    const data = (await res.json()) as SupabaseProfileRow | SupabaseProfileRow[];
    const row = Array.isArray(data) ? data[0] : data;
    return NextResponse.json({
      ok: true,
      savedToSupabase: true,
      user: row
        ? mapProfileRow(row)
        : {
            id: `usr-${Date.now()}`,
            name,
            email,
            role,
            assignedArea,
            phone,
            avatarUrl: avatarForRole(role),
            status,
            lastActive: 'Saved in Supabase',
          },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        savedToSupabase: false,
        error: err instanceof Error ? err.message : 'Failed to save user to Supabase.',
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) {
    return NextResponse.json(
      { ok: false, savedToSupabase: false, error: 'Supabase is not configured.' },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const email = String(body.email || '').trim().toLowerCase();
  const statusRaw = body.status ? String(body.status).trim() : '';
  const headers = buildSupabaseHeaders(key);

  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ ok: false, error: 'Valid email is required.' }, { status: 400 });
  }

  try {
    if (statusRaw && VALID_STATUSES.includes(statusRaw as UserStatus)) {
      let res = await fetch(`${url}/rest/v1/rpc/update_app_user_status`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ p_email: email, p_status: statusRaw }),
      });
      if (res.status === 404) {
        res = await fetch(`${url}/rest/v1/profiles?email=eq.${encodeURIComponent(email)}`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ status: statusRaw }),
        });
      }
      if (!res.ok) {
        const errBody = await res.text();
        return NextResponse.json(
          { ok: false, savedToSupabase: false, error: errBody },
          { status: res.status }
        );
      }
    }
    return NextResponse.json({ ok: true, savedToSupabase: true });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        savedToSupabase: false,
        error: err instanceof Error ? err.message : 'Failed to update user in Supabase.',
      },
      { status: 500 }
    );
  }
}
