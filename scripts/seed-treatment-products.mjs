import pg from "pg";

const { Pool } = pg;
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");

const products = {
  vaccination: [
    "FMD vaccine",
    "Hemorrhagic septicemia vaccine",
    "Blackleg vaccine",
    "Anthrax vaccine",
    "Brucellosis vaccine",
    "Clostridial vaccine",
    "Bovine respiratory disease vaccine",
  ],
  vitamins: [
    "Vitamin A, D & E",
    "Vitamin B complex",
    "Multivitamin",
    "Vitamin E and selenium",
    "Calcium and magnesium supplement",
    "Phosphorus supplement",
  ],
  antibiotics: [
    "Oxytetracycline",
    "Penicillin",
    "Amoxicillin",
    "Ceftiofur",
    "Enrofloxacin",
    "Florfenicol",
    "Tulathromycin",
  ],
  anti_inflammatory: [
    "Flunixin meglumine",
    "Meloxicam",
    "Ketoprofen",
    "Dexamethasone",
    "Phenylbutazone",
  ],
  dewormer: [
    "Ivermectin",
    "Albendazole",
    "Fenbendazole",
    "Doramectin",
    "Levamisole",
    "Moxidectin",
  ],
};

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  let inserted = 0;
  let reactivated = 0;
  for (const [type, names] of Object.entries(products)) {
    for (const name of names) {
      const existing = await client.query(
        "SELECT id, active FROM treatment_products WHERE treatment_type = $1 AND LOWER(name) = LOWER($2) LIMIT 1",
        [type, name],
      );
      if (existing.rows[0]) {
        if (!existing.rows[0].active) {
          await client.query("UPDATE treatment_products SET active = TRUE WHERE id = $1", [existing.rows[0].id]);
          reactivated++;
        }
        continue;
      }
      await client.query("INSERT INTO treatment_products (treatment_type, name) VALUES ($1, $2)", [type, name]);
      inserted++;
    }
  }
  await client.query("COMMIT");
  console.log(`Treatment catalog ready: ${inserted} inserted, ${reactivated} reactivated.`);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
