import { NextRequest, NextResponse } from 'next/server';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toUuid(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return UUID_RE.test(trimmed) ? trimmed : null;
}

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

function buildHeaders(key: string) {
  const isJwt = key.split('.').length === 3;
  return {
    apikey: key,
    ...(isJwt ? { Authorization: `Bearer ${key}` } : {}),
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  };
}

async function sbFetch(
  url: string,
  headers: Record<string, string>,
  path: string,
  init?: RequestInit
) {
  return fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      ...headers,
      ...(init?.headers as Record<string, string> | undefined),
    },
    cache: 'no-store',
  });
}

function mapHousehold(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    householdCode: String(row.household_code || ''),
    headOfHousehold: String(row.head_of_household || ''),
    address: String(row.address || ''),
    campaignId: row.campaign_id ? String(row.campaign_id) : undefined,
    campaignName: row.campaign_name ? String(row.campaign_name) : undefined,
    assignedArea: String(row.assigned_area || 'Unassigned'),
    assignedWorkerId: row.assigned_worker_id ? String(row.assigned_worker_id) : '',
    assignedWorkerName: String(row.assigned_worker_name || 'Unassigned'),
    supervisorId: row.supervisor_id ? String(row.supervisor_id) : undefined,
    officialRegistryRef: row.official_registry_ref ? String(row.official_registry_ref) : undefined,
    eligibleChildrenCount: Number(row.eligible_children_count ?? 0),
    lastVisitDate: row.last_visit_date ? String(row.last_visit_date) : 'Not visited',
    visitStatus: String(row.visit_status || 'Pending'),
    followUpStatus: String(row.follow_up_status || 'None'),
    followUpDate: row.follow_up_date ? String(row.follow_up_date) : undefined,
    notes: row.notes ? String(row.notes) : undefined,
    gpsTag: row.gps_tag ? String(row.gps_tag) : undefined,
    archived: Boolean(row.archived),
    archivedAt: row.archived_at ? String(row.archived_at) : undefined,
    archivedBy: row.archived_by ? String(row.archived_by) : undefined,
    createdAt: row.created_at ? String(row.created_at) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapChild(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    childName: String(row.child_name || ''),
    ageMonths: Number(row.age_months ?? 0),
    gender: row.gender === 'Female' ? 'Female' : 'Male',
    householdId: String(row.household_id || ''),
    householdCode: String(row.household_code || ''),
    guardianName: String(row.guardian_name || ''),
    assignedArea: String(row.assigned_area || ''),
    dosesReceived: Number(row.doses_received ?? 0),
    lastDoseDate: row.last_dose_date ? String(row.last_dose_date) : '',
    fingerMarked: Boolean(row.finger_marked),
    vaccinationStatus: (String(row.vaccination_status || 'Due') as 'Vaccinated' | 'Due' | 'Missed'),
  };
}

function mapVisit(
  row: Record<string, unknown>,
  hhLookup?: Map<string, { headOfHousehold: string; assignedArea: string }>
) {
  const hhId = String(row.household_id || '');
  const hhMeta = hhLookup?.get(hhId);
  return {
    id: String(row.id),
    householdId: hhId,
    householdCode: String(row.household_code || ''),
    headOfHousehold: hhMeta?.headOfHousehold || '',
    assignedArea: hhMeta?.assignedArea || '',
    campaignId: row.campaign_id ? String(row.campaign_id) : '',
    campaignName: String(row.campaign_name || ''),
    visitDate: String(row.visit_date || ''),
    visitTime: row.visit_time ? String(row.visit_time).slice(0, 5) : undefined,
    workerId: row.worker_id ? String(row.worker_id) : '',
    workerName: String(row.worker_name || ''),
    eligibleChildrenCount: Number(row.eligible_children_count ?? 0),
    vaccinatedChildrenCount: Number(row.vaccinated_children_count ?? 0),
    outcomeStatus: String(row.outcome_status || 'Completed'),
    verifiedStatus: String(row.verified_status || 'Not Vaccinated'),
    missedReason: row.missed_reason ? String(row.missed_reason) : undefined,
    followUpRequired: Boolean(row.follow_up_required),
    followUpDate: row.follow_up_date ? String(row.follow_up_date) : undefined,
    notes: row.notes ? String(row.notes) : undefined,
    synced: true,
    authorizedConfirmed: Boolean(row.authorized_confirmed ?? true),
    correctedBy: row.corrected_by ? String(row.corrected_by) : undefined,
    correctionReason: row.correction_reason ? String(row.correction_reason) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapFollowUp(row: Record<string, unknown>) {
  const rawHistory = Array.isArray(row.follow_up_history)
    ? (row.follow_up_history as Array<Record<string, unknown>>)
    : [];
  return {
    id: String(row.id),
    householdId: String(row.household_id || ''),
    householdCode: String(row.household_code || ''),
    headOfHousehold: String(row.head_of_household || ''),
    assignedArea: String(row.assigned_area || ''),
    assignedWorkerId: row.assigned_worker_id ? String(row.assigned_worker_id) : undefined,
    assignedWorkerName: String(row.assigned_worker_name || 'Unassigned'),
    campaignId: row.campaign_id ? String(row.campaign_id) : undefined,
    campaignName: row.campaign_name ? String(row.campaign_name) : undefined,
    sourceVisitId: row.source_visit_id ? String(row.source_visit_id) : undefined,
    sourceVisitDate: row.source_visit_date ? String(row.source_visit_date) : undefined,
    dueDate: String(row.due_date || ''),
    status: String(row.status || 'Pending'),
    reason: String(row.reason || ''),
    priority: row.priority === 'Normal' ? 'Normal' : 'High',
    eligibleChildren: Number(row.eligible_children ?? 0),
    lastAttemptNotes: String(row.last_attempt_notes || ''),
    revisitDate: row.revisit_date ? String(row.revisit_date) : undefined,
    revisitTime: row.revisit_time ? String(row.revisit_time).slice(0, 5) : undefined,
    revisitOutcomeStatus: row.revisit_outcome_status ? String(row.revisit_outcome_status) : undefined,
    revisitVerifiedStatus: row.revisit_verified_status ? String(row.revisit_verified_status) : undefined,
    revisitVaccinatedCount:
      typeof row.revisit_vaccinated_count === 'number' ? row.revisit_vaccinated_count : undefined,
    revisitMissedReason: row.revisit_missed_reason ? String(row.revisit_missed_reason) : undefined,
    revisitResultNotes: row.revisit_result_notes ? String(row.revisit_result_notes) : undefined,
    revisitRecordedBy: row.revisit_recorded_by ? String(row.revisit_recorded_by) : undefined,
    revisitVisitId: row.revisit_visit_id ? String(row.revisit_visit_id) : undefined,
    synced: true,
    history: rawHistory.map((h) => ({
      id: String(h.id),
      timestamp: String(h.created_at || ''),
      actorName: String(h.actor_name || ''),
      actorRole: String(h.actor_role || 'worker'),
      action: String(h.action || ''),
      previousStatus: h.previous_status ? String(h.previous_status) : undefined,
      newStatus: String(h.new_status || 'Pending'),
      previousDueDate: h.previous_due_date ? String(h.previous_due_date) : undefined,
      newDueDate: h.new_due_date ? String(h.new_due_date) : undefined,
      revisitOutcome: h.revisit_outcome ? String(h.revisit_outcome) : undefined,
      note: h.note ? String(h.note) : undefined,
    })),
    createdAt: row.created_at ? String(row.created_at) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapCampaign(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    name: String(row.name || ''),
    code: String(row.code || ''),
    type: String(row.type || 'NID (National)'),
    startDate: String(row.start_date || ''),
    endDate: String(row.end_date || ''),
    targetHouseholds: Number(row.target_households ?? 0),
    coveredHouseholds: Number(row.covered_households ?? 0),
    status: String(row.status || 'Scheduled'),
    leadSupervisor: String(row.lead_supervisor || ''),
  };
}

function mapArea(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    name: String(row.name || ''),
    zone: String(row.zone || ''),
    supervisorName: String(row.supervisor_name || ''),
    assignedWorkers: Number(row.assigned_workers ?? 0),
    totalHouseholds: Number(row.total_households ?? 0),
    visitedHouseholds: Number(row.visited_households ?? 0),
    pendingHouseholds: Number(row.pending_households ?? 0),
    revisitCount: Number(row.revisit_count ?? 0),
    coordinatesLabel: String(row.coordinates_label || ''),
  };
}

function mapNotification(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    category: String(row.category || 'message'),
    title: String(row.title || ''),
    message: String(row.message || ''),
    timestamp: row.created_at ? new Date(String(row.created_at)).toLocaleString() : '',
    read: Boolean(row.read),
    sender: row.sender ? String(row.sender) : 'System',
    actionView: row.action_view ? String(row.action_view) : 'dashboard',
    relatedFollowUpId: row.related_follow_up_id ? String(row.related_follow_up_id) : undefined,
  };
}

function mapLog(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    timestamp: row.created_at ? new Date(String(row.created_at)).toLocaleString() : '',
    actorName: String(row.actor_name || ''),
    actorRole: String(row.actor_role || 'worker'),
    action: String(row.action || ''),
    target: String(row.target || ''),
    outcome: String(row.outcome || 'Success'),
  };
}

function mapRolePermission(row: Record<string, unknown>) {
  const role = String(row.role || 'worker');
  return {
    role,
    label:
      String(row.label || '') ||
      (role === 'worker'
        ? 'Field Worker'
        : role === 'supervisor'
        ? 'Area Supervisor'
        : 'Program Administrator'),
    description:
      String(row.description || '') ||
      (role === 'worker'
        ? 'Door-to-door household visits, child registration, and local follow-up execution.'
        : role === 'supervisor'
        ? 'Zone monitoring, team coordination, refusal escalations, and campaign analytics.'
        : 'Full user governance, role permissions, area mapping, and audit supervision.'),
    permissions: {
      recordVisits: Boolean(row.record_visits ?? true),
      manageHouseholds: Boolean(row.manage_households ?? false),
      manageFollowUps: Boolean(row.manage_follow_ups ?? true),
      viewAnalytics: Boolean(row.view_analytics ?? role !== 'worker'),
      exportReports: Boolean(row.export_reports ?? true),
      manageTeam: Boolean(row.manage_team ?? false),
      manageCampaigns: Boolean(row.manage_campaigns ?? false),
      systemAdmin: Boolean(row.system_admin ?? false),
    },
  };
}

export async function GET() {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) {
    return NextResponse.json(
      { ok: false, error: 'Supabase environment variables are not configured.' },
      { status: 503 }
    );
  }

  const headers = buildHeaders(key);
  try {
    const [
      hhRes,
      chRes,
      visRes,
      fuRes,
      cmpRes,
      areaRes,
      notifRes,
      logRes,
      permRes,
    ] = await Promise.all([
      sbFetch(url, headers, 'households?order=created_at.desc'),
      sbFetch(url, headers, 'children_records?order=created_at.desc'),
      sbFetch(url, headers, 'field_visits?order=visit_date.desc,created_at.desc'),
      sbFetch(url, headers, 'follow_ups?select=*,follow_up_history(*)&order=due_date.asc'),
      sbFetch(url, headers, 'campaigns?order=created_at.desc'),
      sbFetch(url, headers, 'areas?order=created_at.desc'),
      sbFetch(url, headers, 'notifications?order=created_at.desc&limit=100'),
      sbFetch(url, headers, 'system_activity_logs?order=created_at.desc&limit=200'),
      sbFetch(url, headers, 'role_permissions'),
    ]);

    const parseList = async <T,>(res: Response, mapper: (r: Record<string, unknown>) => T): Promise<T[] | null> => {
      if (!res.ok) return null;
      const data = (await res.json()) as Array<Record<string, unknown>>;
      return Array.isArray(data) ? data.map(mapper) : [];
    };

    const households = await parseList(hhRes, mapHousehold);
    const hhLookup = new Map<string, { headOfHousehold: string; assignedArea: string }>();
    if (households) {
      for (const h of households) {
        hhLookup.set(h.id, { headOfHousehold: h.headOfHousehold, assignedArea: h.assignedArea });
      }
    }

    const rawVisits = visRes.ok
      ? ((await visRes.json()) as Array<Record<string, unknown>>)
      : null;
    const visits = Array.isArray(rawVisits) ? rawVisits.map((r) => mapVisit(r, hhLookup)) : null;

    return NextResponse.json({
      ok: true,
      households,
      childrenRecords: await parseList(chRes, mapChild),
      visits,
      followUps: await parseList(fuRes, mapFollowUp),
      campaigns: await parseList(cmpRes, mapCampaign),
      areas: await parseList(areaRes, mapArea),
      notifications: await parseList(notifRes, mapNotification),
      logs: await parseList(logRes, mapLog),
      roleMatrix: await parseList(permRes, mapRolePermission),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to fetch workspace.' },
      { status: 500 }
    );
  }
}

async function resolveHouseholdUuid(
  url: string,
  headers: Record<string, string>,
  householdId: unknown,
  householdCode: unknown
): Promise<string | null> {
  const direct = toUuid(householdId);
  if (direct) return direct;
  const code = typeof householdCode === 'string' ? householdCode.trim() : '';
  if (!code) return null;
  const res = await sbFetch(
    url,
    headers,
    `households?household_code=eq.${encodeURIComponent(code)}&select=id&limit=1`
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as Array<Record<string, unknown>>;
  return rows[0]?.id ? toUuid(String(rows[0].id)) : null;
}

export async function POST(request: NextRequest) {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) {
    return NextResponse.json(
      { ok: false, error: 'Supabase environment variables are not configured.' },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body.' }, { status: 400 });
  }

  const entity = String(body.entity || '').trim();
  const action = String(body.action || '').trim();
  const payload = (body.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<string, unknown>;
  const headers = buildHeaders(key);

  try {
    if (entity === 'household') {
      if (action === 'create') {
        const res = await sbFetch(url, headers, 'households', {
          method: 'POST',
          body: JSON.stringify({
            household_code: String(payload.householdCode || '').trim(),
            head_of_household: String(payload.headOfHousehold || '').trim(),
            address: String(payload.address || '').trim(),
            campaign_id: toUuid(payload.campaignId),
            campaign_name: payload.campaignName ? String(payload.campaignName) : null,
            assigned_area: String(payload.assignedArea || 'Unassigned'),
            assigned_worker_id: toUuid(payload.assignedWorkerId),
            assigned_worker_name: String(payload.assignedWorkerName || 'Unassigned'),
            supervisor_id: toUuid(payload.supervisorId),
            official_registry_ref: payload.officialRegistryRef ? String(payload.officialRegistryRef) : null,
            eligible_children_count: Number(payload.eligibleChildrenCount ?? 0),
            last_visit_date:
              payload.lastVisitDate && payload.lastVisitDate !== 'Not visited'
                ? String(payload.lastVisitDate)
                : null,
            visit_status: String(payload.visitStatus || 'Pending'),
            follow_up_status: String(payload.followUpStatus || 'None'),
            follow_up_date: payload.followUpDate ? String(payload.followUpDate) : null,
            notes: payload.notes ? String(payload.notes) : null,
            gps_tag: payload.gpsTag ? String(payload.gpsTag) : null,
            archived: Boolean(payload.archived),
          }),
        });
        if (!res.ok) {
          return NextResponse.json({ ok: false, error: await res.text() }, { status: res.status });
        }
        const rows = (await res.json()) as Array<Record<string, unknown>>;
        return NextResponse.json({ ok: true, data: mapHousehold(rows[0]) });
      }

      if (action === 'update') {
        const id = toUuid(body.id) || (await resolveHouseholdUuid(url, headers, body.id, payload.householdCode));
        if (!id) {
          return NextResponse.json({ ok: false, error: 'Household UUID not found.' }, { status: 400 });
        }
        const res = await sbFetch(url, headers, `households?id=eq.${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            ...(payload.headOfHousehold !== undefined ? { head_of_household: payload.headOfHousehold } : {}),
            ...(payload.address !== undefined ? { address: payload.address } : {}),
            ...(payload.campaignId !== undefined ? { campaign_id: toUuid(payload.campaignId) } : {}),
            ...(payload.campaignName !== undefined ? { campaign_name: payload.campaignName || null } : {}),
            ...(payload.assignedArea !== undefined ? { assigned_area: payload.assignedArea } : {}),
            ...(payload.assignedWorkerId !== undefined
              ? { assigned_worker_id: toUuid(payload.assignedWorkerId) }
              : {}),
            ...(payload.assignedWorkerName !== undefined
              ? { assigned_worker_name: payload.assignedWorkerName }
              : {}),
            ...(payload.officialRegistryRef !== undefined
              ? { official_registry_ref: payload.officialRegistryRef || null }
              : {}),
            ...(payload.eligibleChildrenCount !== undefined
              ? { eligible_children_count: Number(payload.eligibleChildrenCount) }
              : {}),
            ...(payload.lastVisitDate !== undefined
              ? {
                  last_visit_date:
                    payload.lastVisitDate && payload.lastVisitDate !== 'Not visited'
                      ? payload.lastVisitDate
                      : null,
                }
              : {}),
            ...(payload.visitStatus !== undefined ? { visit_status: payload.visitStatus } : {}),
            ...(payload.followUpStatus !== undefined ? { follow_up_status: payload.followUpStatus } : {}),
            ...(payload.followUpDate !== undefined ? { follow_up_date: payload.followUpDate || null } : {}),
            ...(payload.notes !== undefined ? { notes: payload.notes || null } : {}),
            ...(payload.gpsTag !== undefined ? { gps_tag: payload.gpsTag || null } : {}),
            ...(payload.archived !== undefined ? { archived: Boolean(payload.archived) } : {}),
          }),
        });
        if (!res.ok) {
          return NextResponse.json({ ok: false, error: await res.text() }, { status: res.status });
        }
        const rows = (await res.json()) as Array<Record<string, unknown>>;
        return NextResponse.json({ ok: true, data: rows[0] ? mapHousehold(rows[0]) : null });
      }

      if (action === 'archive' || action === 'restore') {
        const id = String(body.id || '').trim();
        const isArchive = action === 'archive';
        const res = await sbFetch(url, headers, `households?id=eq.${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            archived: isArchive,
            archived_at: isArchive ? new Date().toISOString() : null,
            archived_by: isArchive ? toUuid(payload.actorId) : null,
          }),
        });
        if (!res.ok) {
          return NextResponse.json({ ok: false, error: await res.text() }, { status: res.status });
        }
        return NextResponse.json({ ok: true });
      }
    }

    if (entity === 'visit') {
      if (action === 'create') {
        const resolvedHouseholdId = await resolveHouseholdUuid(
          url,
          headers,
          payload.householdId,
          payload.householdCode
        );
        if (!resolvedHouseholdId) {
          return NextResponse.json(
            { ok: false, error: 'Linked household must exist in Supabase before recording a visit.' },
            { status: 400 }
          );
        }
        const res = await sbFetch(url, headers, 'field_visits', {
          method: 'POST',
          body: JSON.stringify({
            household_id: resolvedHouseholdId,
            household_code: String(payload.householdCode || ''),
            campaign_id: toUuid(payload.campaignId),
            campaign_name: String(payload.campaignName || ''),
            visit_date: String(payload.visitDate || ''),
            visit_time: String(payload.visitTime || '09:00'),
            worker_id: toUuid(payload.workerId),
            worker_name: String(payload.workerName || ''),
            eligible_children_count: Number(payload.eligibleChildrenCount ?? 0),
            vaccinated_children_count: Number(payload.vaccinatedChildrenCount ?? 0),
            outcome_status: String(payload.outcomeStatus || 'Completed'),
            verified_status: String(payload.verifiedStatus || 'Not Vaccinated'),
            missed_reason: payload.missedReason ? String(payload.missedReason) : null,
            follow_up_required: Boolean(payload.followUpRequired),
            follow_up_date: payload.followUpDate ? String(payload.followUpDate) : null,
            notes: payload.notes ? String(payload.notes) : null,
            authorized_confirmed: Boolean(payload.authorizedConfirmed ?? true),
          }),
        });
        if (!res.ok) {
          return NextResponse.json({ ok: false, error: await res.text() }, { status: res.status });
        }
        const rows = (await res.json()) as Array<Record<string, unknown>>;
        return NextResponse.json({ ok: true, id: String(rows[0]?.id || ''), data: rows[0] ? mapVisit(rows[0]) : null });
      }

      if (action === 'update') {
        const id = toUuid(body.id);
        if (!id) {
          return NextResponse.json({ ok: false, error: 'Invalid visit UUID.' }, { status: 400 });
        }
        const res = await sbFetch(url, headers, `field_visits?id=eq.${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            ...(payload.visitDate !== undefined ? { visit_date: payload.visitDate } : {}),
            ...(payload.visitTime !== undefined ? { visit_time: payload.visitTime } : {}),
            ...(payload.campaignId !== undefined ? { campaign_id: toUuid(payload.campaignId) } : {}),
            ...(payload.campaignName !== undefined ? { campaign_name: payload.campaignName } : {}),
            ...(payload.eligibleChildrenCount !== undefined
              ? { eligible_children_count: Number(payload.eligibleChildrenCount) }
              : {}),
            ...(payload.vaccinatedChildrenCount !== undefined
              ? { vaccinated_children_count: Number(payload.vaccinatedChildrenCount) }
              : {}),
            ...(payload.outcomeStatus !== undefined ? { outcome_status: payload.outcomeStatus } : {}),
            ...(payload.verifiedStatus !== undefined ? { verified_status: payload.verifiedStatus } : {}),
            ...(payload.missedReason !== undefined ? { missed_reason: payload.missedReason || null } : {}),
            ...(payload.followUpRequired !== undefined
              ? { follow_up_required: Boolean(payload.followUpRequired) }
              : {}),
            ...(payload.followUpDate !== undefined ? { follow_up_date: payload.followUpDate || null } : {}),
            ...(payload.notes !== undefined ? { notes: payload.notes || null } : {}),
            ...(payload.correctedBy !== undefined ? { corrected_by: payload.correctedBy || null } : {}),
            ...(payload.correctionReason !== undefined
              ? { correction_reason: payload.correctionReason || null }
              : {}),
          }),
        });
        if (!res.ok) {
          return NextResponse.json({ ok: false, error: await res.text() }, { status: res.status });
        }
        return NextResponse.json({ ok: true });
      }
    }

    if (entity === 'child' && action === 'create') {
      const resolvedHouseholdId = await resolveHouseholdUuid(
        url,
        headers,
        payload.householdId,
        payload.householdCode
      );
      if (!resolvedHouseholdId) {
        return NextResponse.json(
          { ok: false, error: 'Linked household must exist in Supabase before adding a child record.' },
          { status: 400 }
        );
      }
      const res = await sbFetch(url, headers, 'children_records', {
        method: 'POST',
        body: JSON.stringify({
          household_id: resolvedHouseholdId,
          household_code: String(payload.householdCode || ''),
          child_name: String(payload.childName || '').trim(),
          age_months: Number(payload.ageMonths ?? 0),
          gender: payload.gender === 'Female' ? 'Female' : 'Male',
          guardian_name: String(payload.guardianName || ''),
          assigned_area: String(payload.assignedArea || ''),
          doses_received: Number(payload.dosesReceived ?? 0),
          last_dose_date: payload.lastDoseDate ? String(payload.lastDoseDate) : null,
          finger_marked: Boolean(payload.fingerMarked),
          vaccination_status: String(payload.vaccinationStatus || 'Due'),
        }),
      });
      if (!res.ok) {
        return NextResponse.json({ ok: false, error: await res.text() }, { status: res.status });
      }
      const rows = (await res.json()) as Array<Record<string, unknown>>;
      return NextResponse.json({ ok: true, data: mapChild(rows[0]) });
    }

    if (entity === 'followup') {
      if (action === 'create') {
        const resolvedHouseholdId = await resolveHouseholdUuid(
          url,
          headers,
          payload.householdId,
          payload.householdCode
        );
        if (!resolvedHouseholdId) {
          return NextResponse.json(
            { ok: false, error: 'Linked household must exist in Supabase before scheduling a follow-up.' },
            { status: 400 }
          );
        }
        const res = await sbFetch(url, headers, 'follow_ups', {
          method: 'POST',
          body: JSON.stringify({
            household_id: resolvedHouseholdId,
            household_code: String(payload.householdCode || ''),
            head_of_household: String(payload.headOfHousehold || ''),
            assigned_area: String(payload.assignedArea || 'Unassigned'),
            assigned_worker_id: toUuid(payload.assignedWorkerId),
            assigned_worker_name: String(payload.assignedWorkerName || 'Unassigned'),
            campaign_id: toUuid(payload.campaignId),
            campaign_name: payload.campaignName ? String(payload.campaignName) : null,
            source_visit_id: toUuid(payload.sourceVisitId),
            source_visit_date: payload.sourceVisitDate ? String(payload.sourceVisitDate) : null,
            due_date: String(payload.dueDate || ''),
            status: String(payload.status || 'Pending'),
            reason: String(payload.reason || 'Follow-up required'),
            priority: payload.priority === 'Normal' ? 'Normal' : 'High',
            eligible_children: Number(payload.eligibleChildren ?? 0),
            last_attempt_notes: String(payload.lastAttemptNotes || ''),
            ...(payload.revisitDate ? { revisit_date: String(payload.revisitDate) } : {}),
            ...(payload.revisitTime ? { revisit_time: String(payload.revisitTime) } : {}),
            ...(payload.revisitOutcomeStatus ? { revisit_outcome_status: String(payload.revisitOutcomeStatus) } : {}),
            ...(payload.revisitVerifiedStatus ? { revisit_verified_status: String(payload.revisitVerifiedStatus) } : {}),
            ...(typeof payload.revisitVaccinatedCount === 'number'
              ? { revisit_vaccinated_count: payload.revisitVaccinatedCount }
              : {}),
            ...(payload.revisitMissedReason ? { revisit_missed_reason: String(payload.revisitMissedReason) } : {}),
            ...(payload.revisitResultNotes ? { revisit_result_notes: String(payload.revisitResultNotes) } : {}),
            ...(payload.revisitRecordedBy ? { revisit_recorded_by: String(payload.revisitRecordedBy) } : {}),
            ...(toUuid(payload.revisitVisitId) ? { revisit_visit_id: toUuid(payload.revisitVisitId) } : {}),
          }),
        });
        if (!res.ok) {
          return NextResponse.json({ ok: false, error: await res.text() }, { status: res.status });
        }
        const rows = (await res.json()) as Array<Record<string, unknown>>;
        const createdId = String(rows[0]?.id || '');
        const historyArr = Array.isArray(payload.history)
          ? (payload.history as Array<Record<string, unknown>>)
          : [];
        const firstHistory = historyArr[0];
        if (createdId && firstHistory) {
          await sbFetch(url, headers, 'follow_up_history', {
            method: 'POST',
            body: JSON.stringify({
              follow_up_id: createdId,
              actor_name: String(firstHistory.actorName || ''),
              actor_role: String(firstHistory.actorRole || 'worker'),
              action: String(firstHistory.action || 'Created follow-up'),
              new_status: String(firstHistory.newStatus || 'Pending'),
              new_due_date: firstHistory.newDueDate ? String(firstHistory.newDueDate) : null,
              revisit_outcome: firstHistory.revisitOutcome ? String(firstHistory.revisitOutcome) : null,
              note: String(firstHistory.note || ''),
            }),
          });
        }
        return NextResponse.json({ ok: true, id: createdId });
      }

      if (action === 'update') {
        const id = toUuid(body.id);
        if (!id) {
          return NextResponse.json({ ok: false, error: 'Invalid follow-up UUID.' }, { status: 400 });
        }
        const historyEntry = (body.historyEntry && typeof body.historyEntry === 'object'
          ? body.historyEntry
          : null) as Record<string, unknown> | null;
        const res = await sbFetch(url, headers, `follow_ups?id=eq.${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            ...(payload.dueDate !== undefined ? { due_date: payload.dueDate } : {}),
            ...(payload.status !== undefined ? { status: payload.status } : {}),
            ...(payload.reason !== undefined ? { reason: payload.reason } : {}),
            ...(payload.priority !== undefined ? { priority: payload.priority } : {}),
            ...(payload.lastAttemptNotes !== undefined
              ? { last_attempt_notes: payload.lastAttemptNotes }
              : {}),
            ...(payload.revisitDate !== undefined ? { revisit_date: payload.revisitDate || null } : {}),
            ...(payload.revisitTime !== undefined ? { revisit_time: payload.revisitTime || null } : {}),
            ...(payload.revisitOutcomeStatus !== undefined
              ? { revisit_outcome_status: payload.revisitOutcomeStatus || null }
              : {}),
            ...(payload.revisitVerifiedStatus !== undefined
              ? { revisit_verified_status: payload.revisitVerifiedStatus || null }
              : {}),
            ...(payload.revisitVaccinatedCount !== undefined
              ? { revisit_vaccinated_count: payload.revisitVaccinatedCount ?? null }
              : {}),
            ...(payload.revisitMissedReason !== undefined
              ? { revisit_missed_reason: payload.revisitMissedReason || null }
              : {}),
            ...(payload.revisitResultNotes !== undefined
              ? { revisit_result_notes: payload.revisitResultNotes || null }
              : {}),
            ...(payload.revisitRecordedBy !== undefined
              ? { revisit_recorded_by: payload.revisitRecordedBy || null }
              : {}),
            ...(payload.revisitVisitId !== undefined
              ? { revisit_visit_id: toUuid(payload.revisitVisitId) }
              : {}),
          }),
        });
        if (!res.ok) {
          return NextResponse.json({ ok: false, error: await res.text() }, { status: res.status });
        }
        if (historyEntry) {
          await sbFetch(url, headers, 'follow_up_history', {
            method: 'POST',
            body: JSON.stringify({
              follow_up_id: id,
              actor_name: String(historyEntry.actorName || ''),
              actor_role: String(historyEntry.actorRole || 'worker'),
              action: String(historyEntry.action || ''),
              previous_status: historyEntry.previousStatus ? String(historyEntry.previousStatus) : null,
              new_status: String(historyEntry.newStatus || 'Pending'),
              previous_due_date: historyEntry.previousDueDate ? String(historyEntry.previousDueDate) : null,
              new_due_date: historyEntry.newDueDate ? String(historyEntry.newDueDate) : null,
              revisit_outcome: historyEntry.revisitOutcome ? String(historyEntry.revisitOutcome) : null,
              note: String(historyEntry.note || ''),
            }),
          });
        }
        return NextResponse.json({ ok: true });
      }
    }

    if (entity === 'campaign' && action === 'create') {
      const res = await sbFetch(url, headers, 'campaigns', {
        method: 'POST',
        body: JSON.stringify({
          name: String(payload.name || '').trim(),
          code: String(payload.code || '').trim(),
          type: String(payload.type || 'NID (National)'),
          start_date: String(payload.startDate || ''),
          end_date: String(payload.endDate || ''),
          target_households: Number(payload.targetHouseholds ?? 0),
          covered_households: Number(payload.coveredHouseholds ?? 0),
          status: String(payload.status || 'Scheduled'),
          lead_supervisor: String(payload.leadSupervisor || ''),
        }),
      });
      if (!res.ok) {
        return NextResponse.json({ ok: false, error: await res.text() }, { status: res.status });
      }
      const rows = (await res.json()) as Array<Record<string, unknown>>;
      return NextResponse.json({ ok: true, data: mapCampaign(rows[0]) });
    }

    if (entity === 'area' && action === 'create') {
      const res = await sbFetch(url, headers, 'areas', {
        method: 'POST',
        body: JSON.stringify({
          name: String(payload.name || '').trim(),
          zone: String(payload.zone || ''),
          supervisor_name: String(payload.supervisorName || ''),
          coordinates_label: String(payload.coordinatesLabel || ''),
          assigned_workers: Number(payload.assignedWorkers ?? 0),
          total_households: Number(payload.totalHouseholds ?? 0),
          visited_households: Number(payload.visitedHouseholds ?? 0),
          pending_households: Number(payload.pendingHouseholds ?? 0),
          revisit_count: Number(payload.revisitCount ?? 0),
        }),
      });
      if (!res.ok) {
        return NextResponse.json({ ok: false, error: await res.text() }, { status: res.status });
      }
      const rows = (await res.json()) as Array<Record<string, unknown>>;
      return NextResponse.json({ ok: true, data: mapArea(rows[0]) });
    }

    if (entity === 'notification') {
      if (action === 'create') {
        const res = await sbFetch(url, headers, 'notifications', {
          method: 'POST',
          body: JSON.stringify({
            category: String(payload.category || 'message'),
            title: String(payload.title || ''),
            message: String(payload.message || ''),
            read: Boolean(payload.read),
            sender: String(payload.sender || 'System'),
            action_view: String(payload.actionView || 'dashboard'),
            related_follow_up_id: toUuid(payload.relatedFollowUpId),
          }),
        });
        if (!res.ok) {
          return NextResponse.json({ ok: false, error: await res.text() }, { status: res.status });
        }
        const rows = (await res.json()) as Array<Record<string, unknown>>;
        return NextResponse.json({ ok: true, data: mapNotification(rows[0]) });
      }

      if (action === 'mark_read') {
        const id = toUuid(body.id);
        if (!id) return NextResponse.json({ ok: true });
        await sbFetch(url, headers, `notifications?id=eq.${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ read: true }),
        });
        return NextResponse.json({ ok: true });
      }

      if (action === 'mark_all_read') {
        await sbFetch(url, headers, 'notifications?read=eq.false', {
          method: 'PATCH',
          body: JSON.stringify({ read: true }),
        });
        return NextResponse.json({ ok: true });
      }
    }

    if (entity === 'permission' && action === 'toggle') {
      const role = String(payload.role || '').trim();
      const keyName = String(payload.key || '').trim();
      const value = Boolean(payload.value);
      const colMap: Record<string, string> = {
        recordVisits: 'record_visits',
        manageHouseholds: 'manage_households',
        manageFollowUps: 'manage_follow_ups',
        viewAnalytics: 'view_analytics',
        exportReports: 'export_reports',
        manageTeam: 'manage_team',
        manageCampaigns: 'manage_campaigns',
        systemAdmin: 'system_admin',
      };
      const dbCol = colMap[keyName];
      if (!role || !dbCol) {
        return NextResponse.json({ ok: false, error: 'Invalid permission key.' }, { status: 400 });
      }
      const res = await sbFetch(url, headers, `role_permissions?role=eq.${encodeURIComponent(role)}`, {
        method: 'PATCH',
        body: JSON.stringify({ [dbCol]: value, updated_at: new Date().toISOString() }),
      });
      if (!res.ok) {
        return NextResponse.json({ ok: false, error: await res.text() }, { status: res.status });
      }
      return NextResponse.json({ ok: true });
    }

    if (entity === 'log' && action === 'create') {
      const res = await sbFetch(url, headers, 'system_activity_logs', {
        method: 'POST',
        body: JSON.stringify({
          actor_id: toUuid(payload.actorId),
          actor_name: String(payload.actorName || 'System'),
          actor_role: ['worker', 'supervisor', 'admin'].includes(String(payload.actorRole))
            ? String(payload.actorRole)
            : 'worker',
          action: String(payload.action || ''),
          target: String(payload.target || ''),
          outcome: ['Success', 'Warning', 'Blocked'].includes(String(payload.outcome))
            ? String(payload.outcome)
            : 'Success',
        }),
      });
      if (!res.ok) {
        return NextResponse.json({ ok: false, error: await res.text() }, { status: res.status });
      }
      const rows = (await res.json()) as Array<Record<string, unknown>>;
      return NextResponse.json({ ok: true, data: rows[0] ? mapLog(rows[0]) : null });
    }

    return NextResponse.json({ ok: false, error: 'Unsupported workspace action.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Workspace save failed.' },
      { status: 500 }
    );
  }
}
