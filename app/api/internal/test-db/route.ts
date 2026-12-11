// TEMPORARY, stripe-testing branch only (never merge): checks the preview's test
// database against the migrations in drizzle/, and adds the tables from 0003 and 0004,
// both written to be safe to re-run. Answers only on a Vercel preview deployment,
// which is itself behind Vercel Authentication.
import { db } from "@/lib/booking-store";
import { json } from "@/lib/booking-security";

// drizzle/0003_admin_password.sql and drizzle/0004_first_visit_discount.sql, verbatim.
const SAFE_TO_RERUN = [
  "CREATE TABLE IF NOT EXISTS `admin_credentials` (`email_hash` text PRIMARY KEY NOT NULL, `password_hash` text NOT NULL, `updated_at` integer NOT NULL)",
  "CREATE TABLE IF NOT EXISTS `first_visit_claims` (`key_hash` text PRIMARY KEY NOT NULL, `code` text NOT NULL, `created_at` integer NOT NULL)",
  "CREATE INDEX IF NOT EXISTS `first_visit_claims_code` ON `first_visit_claims` (`code`)",
];

const previewOnly = () => process.env.VERCEL_ENV === "preview";

// Every table, with its columns and indexes.
async function describe() {
  const tables = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations' ORDER BY name").all();
  const out: Record<string, { columns: string[]; indexes: string[] }> = {};
  for (const row of tables.results ?? []) {
    const name = String(row.name);
    const columns = await db.prepare("SELECT name FROM pragma_table_info(?) ORDER BY cid").bind(name).all();
    const indexes = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND name NOT LIKE 'sqlite_%' ORDER BY name").bind(name).all();
    out[name] = { columns: (columns.results ?? []).map(c => String(c.name)), indexes: (indexes.results ?? []).map(i => String(i.name)) };
  }
  return out;
}

export async function GET() {
  if (!previewOnly()) return json({ error: "Not found." }, 404);
  return json({ tables: await describe() });
}

export async function POST() {
  if (!previewOnly()) return json({ error: "Not found." }, 404);
  for (const sql of SAFE_TO_RERUN) await db.prepare(sql).run();
  return json({ applied: SAFE_TO_RERUN.length, tables: await describe() });
}
