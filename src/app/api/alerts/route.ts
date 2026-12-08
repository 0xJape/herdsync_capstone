import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { CESAREAN_REVIEW_DAYS } from "@/lib/breeding-rules";
import { db } from "@/lib/db";

const schedule = `
  SELECT h.id, h.livestock_id, h.record_type, h.follow_up_date due_date, 'follow_up' alert_type,
    CASE WHEN h.record_type = 'quarantine_clearance' THEN 'Admission veterinary review' ELSE 'Clinical follow-up' END title
  FROM health_records h WHERE h.archived_at IS NULL AND h.status = 'open' AND h.follow_up_date IS NOT NULL
  UNION ALL
  SELECT h.id, h.livestock_id, h.record_type, h.next_due_date, 'next_due', CASE h.record_type WHEN 'vitamins' THEN 'Vitamin care due' WHEN 'vaccination' THEN 'Vaccination due' ELSE 'Deworming due' END
  FROM health_records h WHERE h.archived_at IS NULL AND h.record_type IN ('vaccination','vitamins','dewormer') AND h.next_due_date IS NOT NULL
  UNION ALL
  SELECT h.id, h.livestock_id, h.record_type, h.withdrawal_end_date, 'withdrawal_end', 'Withdrawal ends'
  FROM health_records h WHERE h.archived_at IS NULL AND h.withdrawal_end_date >= CURRENT_DATE
  UNION ALL
  SELECT c.id, c.livestock_id, 'calf_care', c.due_date, 'calf_care', INITCAP(REPLACE(c.care_type, '_', ' ')) || ' due'
  FROM calf_care_plans c
  WHERE c.status = 'pending'
  UNION ALL
  SELECT b.id, b.livestock_id, 'breeding' record_type, b.event_date + 45, 'pregnancy_check', 'Breeding pregnancy check due'
  FROM breeding_records b
  WHERE b.archived_at IS NULL
    AND b.event_type IN ('natural_service', 'artificial_insemination')
    AND NOT EXISTS (
      SELECT 1 FROM breeding_records outcome
      WHERE outcome.source_service_id = b.id
        AND outcome.event_type IN ('pregnancy_confirmed', 'pregnancy_negative', 'pregnancy_loss', 'calving')
        AND outcome.archived_at IS NULL
    )
  UNION ALL
  SELECT confirmation.id, confirmation.livestock_id, 'breeding' record_type,
    COALESCE(confirmation.expected_calving_date, service.expected_calving_date, service.event_date + 283),
    'calving_due', 'Calving due'
  FROM breeding_records confirmation
  JOIN LATERAL (
    SELECT candidate.id, candidate.event_date, candidate.expected_calving_date
    FROM breeding_records candidate
    WHERE candidate.livestock_id = confirmation.livestock_id
      AND candidate.event_type IN ('natural_service', 'artificial_insemination')
      AND candidate.archived_at IS NULL
      AND (candidate.id = confirmation.source_service_id OR confirmation.source_service_id IS NULL
        AND (candidate.event_date, candidate.id) < (confirmation.event_date, confirmation.id))
    ORDER BY (candidate.id = confirmation.source_service_id) DESC, candidate.event_date DESC, candidate.id DESC
    LIMIT 1
  ) service ON TRUE
  WHERE confirmation.archived_at IS NULL
    AND confirmation.event_type = 'pregnancy_confirmed'
    AND confirmation.pregnancy_status = 'pregnant'
    AND CURRENT_DATE - service.event_date < ${CESAREAN_REVIEW_DAYS}
    AND NOT EXISTS (
      SELECT 1 FROM breeding_records newer
      WHERE newer.livestock_id = confirmation.livestock_id
        AND newer.archived_at IS NULL
        AND (newer.event_date, newer.id) > (confirmation.event_date, confirmation.id)
    )
  UNION ALL
  SELECT confirmation.id, confirmation.livestock_id, 'breeding' record_type,
    service.event_date + ${CESAREAN_REVIEW_DAYS},
    'cesarean_review', 'Cesarean evaluation'
  FROM breeding_records confirmation
  JOIN LATERAL (
    SELECT candidate.id, candidate.event_date
    FROM breeding_records candidate
    WHERE candidate.livestock_id = confirmation.livestock_id
      AND candidate.event_type IN ('natural_service', 'artificial_insemination')
      AND candidate.archived_at IS NULL
      AND (candidate.id = confirmation.source_service_id OR confirmation.source_service_id IS NULL
        AND (candidate.event_date, candidate.id) < (confirmation.event_date, confirmation.id))
    ORDER BY (candidate.id = confirmation.source_service_id) DESC, candidate.event_date DESC, candidate.id DESC
    LIMIT 1
  ) service ON TRUE
  WHERE confirmation.archived_at IS NULL
    AND confirmation.event_type = 'pregnancy_confirmed'
    AND confirmation.pregnancy_status = 'pregnant'
    AND CURRENT_DATE - service.event_date >= ${CESAREAN_REVIEW_DAYS}
    AND NOT EXISTS (
      SELECT 1 FROM breeding_records newer
      WHERE newer.livestock_id = confirmation.livestock_id
        AND newer.archived_at IS NULL
        AND (newer.event_date, newer.id) > (confirmation.event_date, confirmation.id)
    )`;

export async function GET() {
  const auth = await requireRole("veterinarian", "farm_aide");
  if ("response" in auth) return auth.response;
  const result = await db.query(`WITH schedule AS (${schedule})
    SELECT s.id AS "healthRecordId", s.livestock_id AS "livestockId", l.tag_number AS "tagNumber",
      s.record_type AS "recordType", s.alert_type AS "alertType", s.title, s.due_date::text AS "dueDate",
      CASE WHEN s.due_date < CURRENT_DATE THEN 'overdue' WHEN s.due_date = CURRENT_DATE THEN 'today'
        WHEN s.due_date <= CURRENT_DATE + 7 THEN 'upcoming' ELSE 'later' END status,
      a.acknowledged_at AS "acknowledgedAt"
    FROM schedule s JOIN livestock l ON l.id = s.livestock_id
    LEFT JOIN alert_acknowledgements a ON s.alert_type NOT IN ('pregnancy_check', 'calving_due', 'cesarean_review') AND a.user_id = $1 AND a.health_record_id = s.id AND a.alert_type = s.alert_type
    WHERE l.archived_at IS NULL
      AND l.status NOT IN ('deceased', 'slaughtered')
      AND (s.record_type <> 'quarantine_clearance' OR $2 = 'veterinarian')
    ORDER BY s.due_date, s.id DESC`, [auth.user.id, auth.user.role]);
  return NextResponse.json(result.rows, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole("veterinarian", "farm_aide");
  if ("response" in auth) return auth.response;
  const body = await request.json() as Record<string, unknown>;
  const healthRecordId = Number(body.healthRecordId);
  const alertType = String(body.alertType ?? "");
  if (!Number.isSafeInteger(healthRecordId) || healthRecordId < 1 || !/^[a-z_]{3,40}$/.test(alertType)) return NextResponse.json({ error: "Invalid alert" }, { status: 400 });
  const exists = await db.query("SELECT id FROM health_records WHERE id = $1 AND archived_at IS NULL", [healthRecordId]);
  if (!exists.rowCount) return NextResponse.json({ error: "Alert source not found" }, { status: 404 });
  await db.query(`INSERT INTO alert_acknowledgements (user_id, health_record_id, alert_type) VALUES ($1,$2,$3)
    ON CONFLICT (user_id, health_record_id, alert_type) DO UPDATE SET acknowledged_at = NOW()`, [auth.user.id, healthRecordId, alertType]);
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireRole("veterinarian", "farm_aide");
  if ("response" in auth) return auth.response;
  const healthRecordId = Number(request.nextUrl.searchParams.get("healthRecordId"));
  const alertType = request.nextUrl.searchParams.get("alertType") ?? "";
  if (!Number.isSafeInteger(healthRecordId) || healthRecordId < 1 || !/^[a-z_]{3,40}$/.test(alertType)) return NextResponse.json({ error: "Invalid alert" }, { status: 400 });
  await db.query("DELETE FROM alert_acknowledgements WHERE user_id = $1 AND health_record_id = $2 AND alert_type = $3", [auth.user.id, healthRecordId, alertType]);
  return NextResponse.json({ ok: true });
}
