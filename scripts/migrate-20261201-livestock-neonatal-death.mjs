import { readFile } from "node:fs/promises";
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query(await readFile(new URL("../database/migrations/20261201_livestock_neonatal_death.sql", import.meta.url), "utf8"));
  const { rows } = await client.query("SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'livestock' AND column_name = 'death_type'");
  console.log(rows.map(({ column_name }) => column_name));
} finally {
  await client.end();
}
