import { readFile } from "node:fs/promises";
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query(await readFile(new URL("../database/migrations/20261123_allow_all_calf_profiles.sql", import.meta.url), "utf8"));
  console.log("Calf profile constraint migration applied.");
} finally {
  await client.end();
}