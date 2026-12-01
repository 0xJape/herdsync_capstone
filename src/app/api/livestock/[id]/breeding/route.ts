import { db } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { logActivity } from "@/lib/activity-log";
import { addDays, breedingDefaults, breedingEligibility, breedingEventTypes, dateOnly, dateString } from "@/lib/breeding-rules";
import { cattleCategory } from "@/lib/livestock";
import { releaseExpiredQuarantines } from "@/lib/quarantine";

type Context = { params: Promise<{ id: string }> };
const validDate = (value: unknown, required = false) => (!required && (value == null || value === "")) || (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)));
const validText = (value: unknown, max: number, required = false) => typeof value === "string" && (!required || !!value.trim()) && value.length <= max;
const getId = async ({ params }: Context) => { const id = Number((await params).id); return Number.isSafeInteger(id) && id > 0 ? id : null; };

export async function GET(_request: NextRequest, context: Context) {
  const auth = await requireRole("veterinarian", "farm_aide", "faculty"); if ("response" in auth) return auth.response;
  const id = await getId(context); if (!id) return NextResponse.json({ error: "Invalid livestock ID" }, { status: 400 });
  const result = await db.query(`
    SELECT b.*,
      b.event_date + 45 pregnancy_check_due_date,
      s.tag_number sire_tag_number,
      s.name sire_name,
      u.display_name added_by,
      COALESCE(outcome.pregnancy_status, b.pregnancy_status) pregnancy_status,
      CASE
        WHEN outcome.id IS NOT NULL THEN 'resolved'
        WHEN b.event_type IN ('natural_service', 'artificial_insemination')
          AND b.event_date + 45 <= CURRENT_DATE THEN 'due'
        WHEN b.event_type IN ('natural_service', 'artificial_insemination') THEN 'pending'
        ELSE NULL
      END workflow_status
    FROM breeding_records b
    LEFT JOIN livestock s ON s.id = b.sire_id
    LEFT JOIN users u ON u.id = b.created_by_user_id
    LEFT JOIN LATERAL (
      SELECT result.id, result.pregnancy_status
      FROM breeding_records result
      WHERE result.source_service_id = b.id
        AND result.event_type IN ('pregnancy_confirmed', 'pregnancy_negative')
        AND result.archived_at IS NULL
      ORDER BY result.event_date DESC, result.id DESC
      LIMIT 1
    ) outcome ON TRUE
    WHERE b.livestock_id = $1 AND b.archived_at IS NULL
    ORDER BY b.event_date DESC, b.id DESC
  `, [id]);
  return NextResponse.json(result.rows);
}

export async function POST(request: NextRequest, context: Context) {
  const auth = await requireRole("veterinarian", "farm_aide"); if ("response" in auth) return auth.response;
  const id = await getId(context); if (!id) return NextResponse.json({ error: "Invalid livestock ID" }, { status: 400 });
  await releaseExpiredQuarantines(id);
  const active = await db.query("SELECT status, quarantine_status FROM livestock WHERE id = $1 AND archived_at IS NULL", [id]);
  if (!active.rows[0]) return NextResponse.json({ error: "Livestock not found" }, { status: 404 });
  if (active.rows[0].status !== "active") return NextResponse.json({ error: "Inactive cattle cannot receive new breeding records" }, { status: 409 });
  if (active.rows[0].quarantine_status === "active") return NextResponse.json({ error: "Cattle in active quarantine cannot receive new breeding records" }, { status: 409 });
  let body: Record<string, unknown>; try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (!validText(body.event_type, 100, true)) return NextResponse.json({ error: "Event type is required and must be at most 100 characters" }, { status: 400 });
  if (!validDate(body.event_date, true) || !validDate(body.expected_calving_date)) return NextResponse.json({ error: "Invalid event or expected calving date" }, { status: 400 });
  const eventType = String(body.event_type).trim(), eventDate = dateOnly(body.event_date);
  if (!breedingEventTypes.has(eventType) || eventType === "calving") return NextResponse.json({ error: "Invalid breeding event" }, { status: 400 });
  const notes = String(body.details ?? "").match(/(?:^|\n)Notes: (.*)$/)?.[1] ?? body.details;
  if (notes != null && !validText(notes, 150)) return NextResponse.json({ error: "Breeding notes must be at most 150 characters" }, { status: 400 });
  if (eventType === "heat_observed" && body.details != null && !validText(body.details, 150)) return NextResponse.json({ error: "Heat notes must be at most 150 characters" }, { status: 400 });
  if (eventType === "heat_watch_removed" && !["not_in_heat", "pregnant", "entered_by_mistake"].includes(String(body.details))) return NextResponse.json({ error: "Valid heat-watch removal reason is required" }, { status: 400 });
  if (["pregnancy_confirmed", "pregnancy_negative"].includes(eventType) && (!validText(body.details, 10000, true) || !validText(body.performed_by, 150, true))) return NextResponse.json({ error: "Pregnancy check notes and confirmed by are required" }, { status: 400 });
  const databaseToday = (await db.query("SELECT TO_CHAR(CURRENT_DATE, 'YYYY-MM-DD') today")).rows[0].today;
  if (!eventDate || eventDate > databaseToday) return NextResponse.json({ error: "Breeding event cannot be in the future" }, { status: 400 });
  if (body.expected_calving_date && String(body.expected_calving_date) <= eventDate) return NextResponse.json({ error: "Expected calving must be after the event date" }, { status: 400 });
  for (const [field, max] of [["pregnancy_status", 50], ["details", 10000], ["performed_by", 150]] as const) if (body[field] != null && !validText(body[field], max)) return NextResponse.json({ error: `${field} is too long` }, { status: 400 });
  const sireId = body.sire_id == null || body.sire_id === "" ? null : Number(body.sire_id);
  if (sireId !== null && (!Number.isSafeInteger(sireId) || sireId < 1)) return NextResponse.json({ error: "Invalid sire" }, { status: 400 });
  const sourceServiceId = body.source_service_id == null || body.source_service_id === "" ? null : Number(body.source_service_id);
  if (sourceServiceId !== null && (!Number.isSafeInteger(sourceServiceId) || sourceServiceId < 1)) return NextResponse.json({ error: "Invalid breeding service" }, { status: 400 });
  const photoUrls = Array.isArray(body.photo_urls) ? body.photo_urls : [];
  if (photoUrls.length > 3 || photoUrls.some((url) => typeof url !== "string" || !/^\/uploads\/breeding\/[a-f0-9-]+\.(?:jpg|png|webp)$/.test(url))) return NextResponse.json({ error: "Up to 3 valid breeding photos are allowed" }, { status: 400 });
  const animal = await db.query("SELECT tag_number, sex, birth_date, has_calved, health_status, body_condition_score, sire_id, dam_id FROM livestock WHERE id = $1 AND status = 'active' AND archived_at IS NULL", [id]);
  if (!animal.rows[0]) return NextResponse.json({ error: "Livestock not found" }, { status: 404 });
  if (animal.rows[0].sex !== "female") return NextResponse.json({ error: "This event requires female cattle" }, { status: 409 });
  if (eventType === "heat_observed") {
    if (!["Heifer", "Cow"].includes(cattleCategory(animal.rows[0].sex, animal.rows[0].birth_date, animal.rows[0].has_calved))) return NextResponse.json({ error: "Heat observations can only be recorded for heifers and cows" }, { status: 409 });
    const recentHeat = await db.query("SELECT 1 FROM breeding_records WHERE livestock_id = $1 AND event_type = 'heat_observed' AND archived_at IS NULL AND event_date >= $2::date - 21 ORDER BY event_date DESC, id DESC LIMIT 1", [id, eventDate]);
    if (recentHeat.rowCount) return NextResponse.json({ error: "Heat is already active for this cattle. Record another heat observation after the current 21-day cycle ends." }, { status: 409 });
  }
  if (["natural_service", "artificial_insemination"].includes(eventType)) { const activeCycle = await db.query("SELECT 1 FROM breeding_records service WHERE service.livestock_id=$1 AND service.archived_at IS NULL AND service.event_type IN ('natural_service','artificial_insemination') AND NOT EXISTS (SELECT 1 FROM breeding_records outcome WHERE outcome.source_service_id=service.id AND outcome.archived_at IS NULL AND outcome.event_type IN ('pregnancy_confirmed','pregnancy_negative','pregnancy_loss','calving')) LIMIT 1", [id]); if (activeCycle.rowCount) return NextResponse.json({ error: "Dam already has an active breeding cycle" }, { status: 409 }); const latestReproductive = await db.query("SELECT event_type,pregnancy_status FROM breeding_records WHERE livestock_id=$1 AND archived_at IS NULL ORDER BY event_date DESC,id DESC LIMIT 1", [id]); const latest = latestReproductive.rows[0]; if (latest?.pregnancy_status === "pregnant") return NextResponse.json({ error: "Dam is currently pregnant and cannot start another breeding cycle" }, { status: 409 }); const eligibility = breedingEligibility(dateString(animal.rows[0].birth_date), eventDate, animal.rows[0].health_status, animal.rows[0].body_condition_score == null ? null : Number(animal.rows[0].body_condition_score)); if (!eligibility.eligible) return NextResponse.json({ error: `Dam is not breeding-ready: ${eligibility.reasons.join(", ")}` }, { status: 409 }); const latestCycleEvent = await db.query("SELECT event_type FROM breeding_records WHERE livestock_id = $1 AND event_type IN ('heat_observed','natural_service','artificial_insemination') AND archived_at IS NULL ORDER BY event_date DESC, id DESC LIMIT 1", [id]); if (latestCycleEvent.rows[0]?.event_type !== "heat_observed") return NextResponse.json({ error: "Record heat observation before selecting this dam for breeding" }, { status: 409 }); }
  if (sireId === id) return NextResponse.json({ error: "Animal cannot be its own sire" }, { status: 409 });
  if (sireId !== null) { const sire = await db.query("SELECT birth_date, health_status, body_condition_score, sire_id, dam_id, quarantine_status FROM livestock WHERE id = $1 AND sex = 'male' AND status = 'active' AND archived_at IS NULL", [sireId]); if (!sire.rowCount) return NextResponse.json({ error: "Sire not found" }, { status: 404 }); if (["active", "pending_clearance"].includes(sire.rows[0].quarantine_status)) return NextResponse.json({ error: "Male cattle in quarantine or pending veterinary clearance cannot be selected for breeding" }, { status: 409 }); const eligibility = breedingEligibility(dateString(sire.rows[0].birth_date), eventDate, sire.rows[0].health_status, sire.rows[0].body_condition_score == null ? null : Number(sire.rows[0].body_condition_score)); if (!eligibility.eligible) return NextResponse.json({ error: `Sire is not breeding-ready: ${eligibility.reasons.join(", ")}` }, { status: 409 }); const damParents = [animal.rows[0].sire_id, animal.rows[0].dam_id].filter(Boolean); const sireParents = [sire.rows[0].sire_id, sire.rows[0].dam_id].filter(Boolean); if (damParents.includes(sireId) || sireParents.includes(Number(id)) || damParents.some((parentId) => sireParents.includes(parentId))) return NextResponse.json({ error: "Sire is not compatible with this dam because they are directly related or share a parent" }, { status: 409 }); }
  if (eventType === "natural_service" && sireId === null) return NextResponse.json({ error: "Sire is required for natural service" }, { status: 400 });
  let outcomeService: { event_date: string | Date; expected_calving_date: string | Date | null } | undefined;
  if (["pregnancy_confirmed", "pregnancy_negative"].includes(eventType)) { const service = sourceServiceId === null ? await db.query("SELECT event_date,expected_calving_date FROM breeding_records WHERE livestock_id = $1 AND event_type IN ('natural_service','artificial_insemination') AND archived_at IS NULL ORDER BY event_date DESC, id DESC LIMIT 1", [id]) : await db.query("SELECT event_date,expected_calving_date FROM breeding_records WHERE id = $1 AND livestock_id = $2 AND event_type IN ('natural_service','artificial_insemination') AND archived_at IS NULL", [sourceServiceId, id]); outcomeService = service.rows[0]; if (!outcomeService) return NextResponse.json({ error: "Breeding service not found" }, { status: 404 }); if (eventDate < addDays(dateString(outcomeService.event_date), 45)) return NextResponse.json({ error: `Pregnancy outcome cannot be recorded before ${addDays(dateString(outcomeService.event_date), 45)} (day 45)` }, { status: 409 }); }
  const defaults = breedingDefaults(eventType, eventDate);
  const pregnancyStatus = body.pregnancy_status || defaults.pregnancyStatus;
  let expectedCalvingDate = body.expected_calving_date || defaults.expectedCalvingDate;
  if (eventType === "pregnancy_confirmed" && !expectedCalvingDate) {
    expectedCalvingDate = outcomeService?.expected_calving_date || null;
  }
  const result = await db.query("INSERT INTO breeding_records (livestock_id, event_type, event_date, sire_id, pregnancy_status, expected_calving_date, details, performed_by, created_by_user_id, source_service_id, photo_urls) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb) RETURNING *", [id, eventType, eventDate, sireId, pregnancyStatus, expectedCalvingDate, body.details || null, body.performed_by || null, auth.user.id, sourceServiceId, JSON.stringify(photoUrls)]);
  await logActivity(auth.user.id, "create", "breeding", result.rows[0].id, `${result.rows[0].event_type}  -  ${animal.rows[0].tag_number}`, "Breeding record added");
  return NextResponse.json(result.rows[0], { status: 201 });
}