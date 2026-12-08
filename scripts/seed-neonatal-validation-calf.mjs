import pg from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");

const TAG = "2026-052";
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

await client.connect();
try {
  await client.query("BEGIN");
  const existing = await client.query("SELECT id FROM livestock WHERE tag_number = $1", [TAG]);
  if (existing.rowCount) {
    await client.query("ROLLBACK");
    console.log(`Skipped: ${TAG} already exists (id ${existing.rows[0].id}).`);
  } else {
    const result = await client.query(
      `INSERT INTO livestock
        (tag_number, name, sex, breed, birth_date, birth_weight_kg, current_weight_kg, color_markings, status, acquisition_type, acquisition_date, quarantine_status, purchased, has_calved, birth_type, calf_vigor, calving_difficulty, management_decision, body_condition_score, health_status, physical_assessment_notes, notes)
       VALUES
        ($1, $2, 'female', 'Brahman', CURRENT_DATE - interval '40 days', 35, 120, 'Brown with white forehead', 'active', 'born_on_farm', CURRENT_DATE - interval '40 days', 'not_required', false, false, 'Single', '3 - Normal', '1 - No assistance', 'Validation test record', 3, 'good', 'Healthy calf; kept past the 28-day neonatal period for validation testing.', 'Seeded calf older than 28 days for neonatal death validation.')
       RETURNING id, tag_number, name, birth_date`,
      [TAG, "Neonatal Test Calf"]
    );
    await client.query("COMMIT");
    const row = result.rows[0];
    console.log(`Seeded ${row.tag_number} (id ${row.id}) born ${String(row.birth_date).slice(0, 10)}.`);
  }
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
