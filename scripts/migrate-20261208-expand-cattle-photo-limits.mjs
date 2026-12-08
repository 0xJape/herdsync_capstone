import { readFile } from "node:fs/promises";
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query(await readFile(new URL("../database/migrations/20261208_expand_cattle_photo_limits.sql", import.meta.url), "utf8"));
  const { rows } = await client.query(`
    SELECT conrelid::regclass AS table_name, conname, pg_get_constraintdef(oid) AS definition
    FROM pg_constraint
    WHERE contype = 'c' AND conname IN (
      'livestock_photo_urls_check',
      'livestock_death_photo_urls_check',
      'breeding_records_photo_urls_check',
      'calving_events_photo_urls_check'
    )
    ORDER BY 1, 2
  `);
  console.log(rows);
} finally {
  await client.end();
}
