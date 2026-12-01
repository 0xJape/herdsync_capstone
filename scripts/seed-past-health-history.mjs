import pg from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
const day = 86_400_000;
const parse = value => value instanceof Date
  ? new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()))
  : new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
const iso = value => value.toISOString().slice(0, 10);
const shift = (value, days) => new Date(value.getTime() + days * day);
const today = parse(new Date().toISOString().slice(0, 10));
const templates = [
  { key: "annual-checkup", type: "checkup", age: 30, ago: 540, diagnosis: "Routine examination completed; normal appetite, temperature, respiration, hydration, gait, and body condition", details: "Preventive herd health examination completed", treatment: "No treatment required", medication: null, dose: null, route: null },
  { key: "vaccination", type: "vaccination", age: 90, ago: 365, diagnosis: "Healthy before administration; no immediate adverse reaction observed", details: "Routine preventive vaccination completed", treatment: "Vaccination administered according to product label", medication: "FMD vaccine", dose: "2 mL", route: "intramuscular" },
  { key: "vitamins", type: "vitamins", age: 60, ago: 240, diagnosis: "Routine nutritional support completed with normal appetite and body condition", details: "Preventive vitamin administration completed", treatment: "Vitamin supplementation", medication: "Vitamin A, D & E", dose: "5 mL", route: "intramuscular" },
  { key: "deworming", type: "dewormer", age: 90, ago: 120, diagnosis: "Routine parasite-control assessment completed", details: "Preventive parasite treatment completed", treatment: "Weight-based anthelmintic administered", medication: "Ivermectin", dose: "1 mL per 50 kg body weight", route: "subcutaneous" },
  { key: "recent-checkup", type: "checkup", age: 30, ago: 60, diagnosis: "Routine follow-up examination completed; cattle clinically healthy", details: "General health review completed", treatment: "No treatment required", medication: null, dose: null, route: null },
];

await client.connect();
try {
  await client.query("BEGIN");
  const cattle = await client.query("SELECT id, tag_number, birth_date, status, death_date FROM livestock WHERE archived_at IS NULL ORDER BY id");
  const actor = await client.query("SELECT id FROM users WHERE active ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, id LIMIT 1");
  const actorId = actor.rows[0]?.id ?? null;
  let inserted = 0;

  for (const animal of cattle.rows) {
    const birth = parse(animal.birth_date);
    const lastAllowed = animal.status === "deceased" && animal.death_date
      ? new Date(Math.min(parse(animal.death_date).getTime(), shift(today, -1).getTime()))
      : shift(today, -30);

    for (const item of templates) {
      const recordDate = shift(lastAllowed, -item.ago);
      if (recordDate < shift(birth, item.age) || recordDate >= today) continue;
      const marker = `[demo-history:${item.key}:v1]`;
      const result = await client.query(`INSERT INTO health_records
        (livestock_id,record_type,record_date,diagnosis,details,treatment,medication_name,dose,administration_route,treatment_start_date,treatment_end_date,withdrawal_end_date,next_due_date,veterinarian,follow_up_date,status,created_by_user_id,created_at,updated_at)
        SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$3,$3,NULL,NULL,'Dr. Maria Santos',NULL,'resolved',$10,$3::date + TIME '09:00',$3::date + TIME '09:00'
        WHERE NOT EXISTS (SELECT 1 FROM health_records WHERE livestock_id=$1 AND details LIKE '%' || $11 || '%')`,
      [animal.id, item.type, iso(recordDate), item.diagnosis, `${item.details} ${marker}`, item.treatment, item.medication, item.dose, item.route, actorId, marker]);
      inserted += result.rowCount ?? 0;
    }
  }

  const invalid = await client.query(`SELECT COUNT(*)::int count FROM health_records h JOIN livestock l ON l.id=h.livestock_id
    WHERE h.details LIKE '%[demo-history:%'
      AND (h.status <> 'resolved' OR h.follow_up_date IS NOT NULL OR h.next_due_date IS NOT NULL
        OR h.withdrawal_end_date IS NOT NULL OR h.record_date >= CURRENT_DATE OR h.record_date < l.birth_date
        OR (l.death_date IS NOT NULL AND h.record_date > l.death_date))`);
  if (invalid.rows[0].count) throw new Error(`Historical health seed validation failed: ${invalid.rows[0].count} invalid records`);

  const summary = await client.query(`SELECT COUNT(*)::int records, COUNT(DISTINCT livestock_id)::int cattle
    FROM health_records WHERE details LIKE '%[demo-history:%'`);
  await client.query("COMMIT");
  console.log(`Past health history seeded: ${inserted} added; ${summary.rows[0].records} total seeded records across ${summary.rows[0].cattle} cattle; 0 alerts created.`);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
