import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "..");
const local = resolve(root, "data/rehearsal");
const { PGlite } = await import(pathToFileURL(resolve(local,
  "node_modules/@electric-sql/pglite/dist/index.js")).href);
const db = new PGlite();
const read = (path) => readFile(resolve(root, path), "utf8");
let step = "bootstrap";
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema extensions;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql as $$
      select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
    $$;
    create function auth.role() returns text language sql as $$select current_user::text$$;
  `);
  const migrations = (await readdir(resolve(root, "supabase/migrations"))).filter((n) => n.endsWith(".sql")).sort();
  await db.exec((await read(`supabase/migrations/${migrations[0]}`))
    .replace('create extension if not exists "pgcrypto";', ""));
  const baseline = JSON.parse(await read("data/rehearsal/july.json"));
  const fresh = JSON.parse(await read("data/rehearsal/december.json"));
  const linked = JSON.parse(await read("data/rehearsal/linked.json"));
  const { rows: [{ id: batch }] } = await db.query("insert into public.import_batches (status) values ('completed') returning id");
  for (const [table, entries] of Object.entries(baseline)) {
    if (!entries.length) continue;
    const columns = Object.keys(entries[0]).filter((key) => key !== "tower" || ["units", "import_source_files"].includes(table));
    await db.query(`insert into public.${table} (import_batch_id,${columns.join(",")})
      select $2, ${columns.join(",")} from jsonb_populate_recordset(null::public.${table},$1::jsonb)`,
    [JSON.stringify(entries), batch]);
  }
  const actor = "0e2d96f9-65c0-4a0f-9d23-fd246c9112a8";
  for (const migration of migrations.slice(1)) {
    step = migration;
    // Apply runway migrations exactly as deployed, including the backfills.
    await db.exec(await read(`supabase/migrations/${migration}`));
    if (migration.includes("_app_schema_rls")) {
      await db.query("insert into auth.users (id,email,raw_user_meta_data) values ($1,'rehearsal@example.invalid','{}')", [actor]);
      await db.query("update public.app_profiles set role='admin', is_active=true where user_id=$1", [actor]);
    }
  }
  step = "fixtures";
  await db.query("insert into public.customer_field_edits (unit_id,name_raw,updated_by) values ('K1-1404','Rehearsal correction',$1)", [actor]);
  await db.exec("delete from public.construction_payment_plan_link_versions; delete from public.construction_payment_plan_links");
  const milestone = (await db.query("select id from public.construction_milestones limit 1")).rows[0].id;
  for (const row of linked) {
    const { rows: [{ id }] } = await db.query(`
      insert into public.construction_payment_plan_links
      (unit_id,payment_plan_source_kind,payment_plan_row_id,created_by)
      select unit_id,'imported_excel',id,$3 from public.payment_plan_milestones
      where unit_id=$1 and source_row=$2 and milestone_raw=$4
      on conflict (payment_plan_source_kind,payment_plan_row_id) do nothing returning id
    `, [row.unit_id, row.source_row, actor, row.milestone_raw]);
    await db.query(`
      insert into public.construction_payment_plan_link_versions
      (link_id,milestone_id,version_no,review_status,match_method,confidence,created_by)
      values ($1,$2,1,'approved','manual','exact',$3)
    `, [id, milestone, actor]);
  }
  const script = await read("scripts/refresh-december-ledgers.sql");
  const execute = () => db.transaction(async (tx) => {
    await tx.exec("create temp table ledger_refresh_input(payload jsonb) on commit drop");
    await tx.query("insert into ledger_refresh_input values ($1::jsonb)", [JSON.stringify(fresh)]);
    await tx.exec(script);
  });
  step = "refresh";
  await execute();
  for (const [table, expected] of Object.entries(fresh)) {
    const { rows: [{ count }] } = await db.query(`select count(*)::int as count from public.${table}
      where import_batch_id=(select id from public.import_batches where notes='December 2026 ledger refresh')`);
    assert.equal(count, expected.length, table);
  }
  const { rows: [outcome] } = await db.query(`select
    (select count(*)::int from public.effective_payment_plan_rows) as effective_plans,
    (select count(*)::int from public.construction_payment_plan_link_versions where version_status='active') as active_links,
    (select count(*)::int from keltech_ledger_backup_20261207.receipt_lines) as backed_up_receipts,
    (select count(*)::int from public.customer_field_edits) as preserved_corrections,
    has_schema_privilege('authenticated','keltech_ledger_backup_20261207','usage') as backup_visible`);
  assert.deepEqual(outcome, { effective_plans: 3549, active_links: 31, backed_up_receipts: 2096,
    preserved_corrections: 1, backup_visible: false });
  await assert.rejects(execute, /Production baseline changed/);
  console.log("Rehearsal passed: December counts, active construction links, rollback snapshot, restricted access, repeat-run guard.");
} catch (error) {
  console.error(`Rehearsal failed at ${step} (${error.code ?? "local"}): ${error.message}`);
  process.exitCode = 1;
} finally {
  await db.close();
}
