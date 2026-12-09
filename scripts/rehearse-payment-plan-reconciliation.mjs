import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [packagePath, beforePath, changesPath] = process.argv.slice(2);
const { PGlite } = await import(pathToFileURL(resolve(packagePath)).href);
const db = new PGlite();
const batch = "e51e5fe1-1232-42ec-a563-629765d41657";
const before = JSON.parse(await readFile(beforePath, "utf8"));
const payload = await readFile(changesPath, "utf8");
const changes = JSON.parse(payload);
const script = await readFile(new URL("./reconcile-december-payment-plans.sql", import.meta.url), "utf8");
const baseSchema = await readFile(new URL("../supabase/migrations/20260701123224_initial_keltech_crm_importer_schema.sql", import.meta.url), "utf8");
try {
  await db.exec("create role anon; create role authenticated; create role service_role;");
  await db.exec(baseSchema.replace('create extension if not exists "pgcrypto";', ""));
  for (const table of ["construction_payment_plan_links", "collection_construction_trigger_dispositions",
    "operational_demand_cases", "generated_documents"]) {
    await db.exec(`create table public.${table}(payment_plan_row_id uuid not null)`);
  }
  await db.query("insert into public.import_batches(id,status) values ($1,'completed')", [batch]);
  for (const table of ["units", "payment_plan_milestones"]) {
    const entries = before[table];
    const cols = Object.keys(entries[0]).filter((key) => table === "units" || key !== "tower");
    await db.query(`insert into public.${table} (import_batch_id,${cols.join(",")})
      select $2,${cols.join(",")} from jsonb_populate_recordset(null::public.${table},$1::jsonb)`,
    [JSON.stringify(entries), batch]);
  }
  const target = (await db.query("select id from public.payment_plan_milestones where unit_id='K4-402' and source_row=40")).rows[0].id;
  const keep = (await db.query("select id from public.payment_plan_milestones where unit_id='K1-504' and source_row=43")).rows[0].id;
  await db.query("insert into public.construction_payment_plan_links values ($1),($2)", [target, keep]);
  const execute = () => db.transaction(async (tx) => {
    await tx.exec("create temporary table payment_plan_review(payload jsonb) on commit drop");
    await tx.query("insert into payment_plan_review values ($1::jsonb)", [payload]);
    await tx.exec(script);
  });
  await assert.rejects(execute, /A CRM workflow uses this row/);
  await db.query("delete from public.construction_payment_plan_links where payment_plan_row_id=$1", [target]);
  await execute();
  const tables = await db.query(`select
    (select count(*)::int from public.payment_plan_milestones) as total,
    (select count(*)::int from keltech_plan_reconciliation_backup_20261209.payment_plan_milestones) as original,
    (select count(*)::int from public.units) as units,
    has_schema_privilege('authenticated','keltech_plan_reconciliation_backup_20261209','usage') as backup_visible`);
  assert.deepEqual(tables.rows[0], { total: 3551, original: 3549, units: 360, backup_visible: false });
  const key = (r) => [r.unit_id, r.source_sheet, r.source_row].join("/");
  const expected = new Map(before.payment_plan_milestones.map((r) => [key(r), r]));
  for (const change of changes) {
    if (change.after) expected.set(key(change.after), change.after);
    else expected.delete(key(change.before));
  }
  const { rows } = await db.query(`select id,unit_id,source_sheet,source_row,sequence_no,milestone_raw,
    milestone_bucket,due_percent::float8,due_amount::float8,raw_values from public.payment_plan_milestones`);
  const scale = { due_percent: 4, due_amount: 2 };
  for (const row of rows) {
    const wanted = expected.get(key(row));
    for (const field of ["sequence_no", "milestone_raw", "milestone_bucket", "due_percent", "due_amount", "raw_values"]) {
      const value = wanted[field];
      if (field in scale && value !== null) {
        assert.ok(Math.abs(row[field] - value) <= 0.5 * 10 ** -scale[field] + 1e-7 && row[field] !== null,
          `${key(row)} ${field} at database precision`);
      } else {
        assert.deepEqual(row[field], value, `${key(row)} ${field}`);
      }
    }
  }
  assert.equal(rows.find((r) => r.unit_id === "K1-504" && r.source_row === 43).id, keep);
  assert.equal(rows.find((r) => r.unit_id === "K4-402" && r.source_row === 40).id, target);
  await assert.rejects(execute, /baseline or review payload changed/);
  console.log("Rehearsal passed: all 3,551 rows reconciled, IDs preserved, linked edits blocked and repeat apply rejected.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
