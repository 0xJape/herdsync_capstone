import pg from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");

const TAG = "2026-053";
const DAM_NAME = "Alon";
const MARKER = "Cesarean review test seed";
const DAM_MARKER = "Cesarean review validation test cattle";
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

await client.connect();
try {
  await client.query("BEGIN");
  const collision = await client.query("SELECT id, notes FROM livestock WHERE tag_number = $1 FOR UPDATE", [TAG]);
  if (collision.rows[0] && collision.rows[0].notes !== DAM_MARKER) {
    throw new Error(`Cannot seed ${TAG}: that tag belongs to a different cattle record.`);
  }
  const dam = await client.query(
    `INSERT INTO livestock
      (tag_number, name, sex, breed, birth_date, current_weight_kg, status, acquisition_type, acquisition_date, health_status, body_condition_score, physical_assessment_notes, notes)
     VALUES ($1, $2, 'female', 'Brahman', CURRENT_DATE - interval '3 years', 520, 'active', 'born_on_farm', CURRENT_DATE - interval '3 years', 'good', 3, 'Reproduction validation test cattle', $3)
     ON CONFLICT (tag_number) DO UPDATE SET name = EXCLUDED.name, sex = 'female', breed = EXCLUDED.breed, birth_date = EXCLUDED.birth_date,
       current_weight_kg = EXCLUDED.current_weight_kg, status = 'active', archived_at = NULL, health_status = 'good',
       body_condition_score = EXCLUDED.body_condition_score, physical_assessment_notes = EXCLUDED.physical_assessment_notes,
       notes = EXCLUDED.notes, updated_at = NOW()
     RETURNING id`,
    [TAG, DAM_NAME, DAM_MARKER]
  );

  const existing = await client.query(
    "SELECT id FROM breeding_records WHERE livestock_id = $1 AND archived_at IS NULL AND event_type = 'pregnancy_confirmed' AND details LIKE $2",
    [dam.rows[0].id, `${MARKER}%`]
  );
  if (existing.rowCount) {
    await client.query("COMMIT");
    console.log(`Updated ${TAG} name to ${DAM_NAME}; cesarean review pregnancy already exists (confirmation id ${existing.rows[0].id}).`);
  } else {
    const sire = await client.query(
      "SELECT id, tag_number FROM livestock WHERE sex = 'male' AND status = 'active' AND archived_at IS NULL ORDER BY id LIMIT 1"
    );
    if (!sire.rows[0]) throw new Error("One active sire is required");

    const service = await client.query(
      `INSERT INTO breeding_records
        (livestock_id, event_type, event_date, sire_id, pregnancy_status, expected_calving_date, details, performed_by)
       VALUES ($1, 'natural_service', CURRENT_DATE - 300, $2, 'pending', CURRENT_DATE - 17, $3, 'Test farm aide')
       RETURNING id`,
      [dam.rows[0].id, sire.rows[0].id, `${MARKER} - service at day 300`]
    );

    await client.query(
      `INSERT INTO breeding_records
        (livestock_id, event_type, event_date, sire_id, pregnancy_status, expected_calving_date, source_service_id, details, performed_by)
       VALUES ($1, 'pregnancy_confirmed', CURRENT_DATE - 255, $2, 'pregnant', CURRENT_DATE - 17, $3, $4, 'Test veterinarian')`,
      [dam.rows[0].id, sire.rows[0].id, service.rows[0].id, `${MARKER} - confirmed pregnancy at day 300`]
    );

    await client.query("COMMIT");
    console.log(`Seeded ${TAG} (id ${dam.rows[0].id}) named ${DAM_NAME} with an active pregnancy at 300 days using sire ${sire.rows[0].tag_number}.`);
  }
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
