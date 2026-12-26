import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const sql = (name) =>
  readFileSync(new URL("../../supabase/" + name, import.meta.url), "utf8");
const db = await PGlite.create({ extensions: { postgis } });
try {
  await db.exec(`create role anon; create role authenticated;
 create schema auth; create function auth.uid() returns uuid language sql as $$ select current_setting('request.actor_id',true)::uuid $$; create schema storage;
 create table storage.objects(bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant usage on schema storage to anon, authenticated;
 grant select,insert on storage.objects to anon,authenticated;
 create policy existing on storage.objects for all using(true) with check(true);
 insert into storage.objects values ('nagar-evidence'),('other');
 `);
  for (const f of [
    "migrations/001_nagar.sql",
    "migrations/002_evidence.sql",
    "migrations/003_user_storage.sql",
    "migrations/004_field_positions.sql",
    "migrations/005_report_photos.sql",
    "migrations/006_operations.sql",
    "migrations/007_judge_sessions.sql",
    "migrations/008_sky.sql",
    "migrations/009_civic_followup.sql",
    "migrations/010_support_privacy.sql",
    "seed/demo.sql",
    "policy_test.sql",
  ]) {
    await db.exec(sql(f));
    console.log(f, "OK");
  }
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from nagar.wards where st_isvalid(boundary)",
      )
    ).rows[0].n,
    4,
  );
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    await assert.rejects(
      db.query("select * from nagar.complaints"),
      (e) => e.code === "42501",
    );
    await assert.rejects(
      db.query("insert into storage.objects values ('nagar-evidence')"),
      (e) => e.code === "42501",
    );
    assert.deepEqual(
      (await db.query("select bucket_id from storage.objects")).rows,
      [{ bucket_id: "other" }],
    );
    await db.exec("reset role");
  }
  await db.exec(`set role nexus_api;
 set search_path=nagar;
 insert into profiles(id,role) values ('test','citizen');
 insert into complaints(id,owner,x,y,description,category) values ('KN-1234ABCD','test',80.33,26.48,'test','Road litter');
 insert into complaint_media values ('KN-1234ABCD','before','KN-1234ABCD/before-1234567890abcdef1234567890abcdef.jpg');
 update vehicles set available=0 where id=1;`);
  await assert.rejects(
    db.query("delete from audit_logs"),
    (e) => e.code === "42501",
  );
  await assert.rejects(
    db.query(
      "insert into complaint_media values ('KN-1234ABCD','after','bad')",
    ),
    (e) => e.code === "23514",
  );
  await db.exec(`reset role;
 insert into nagar.evidence_permits(object_name,uploader) values ('fixture.jpg','10000000-0000-4000-8000-000000000000');
 set role authenticated;
 set request.actor_id='10000000-0000-4000-8000-000000000000';
 insert into storage.objects(bucket_id,name) values ('nagar-evidence','fixture.jpg');`);
  assert.equal(
    (
      await db.query(
        "select * from storage.objects where bucket_id='nagar-evidence'",
      )
    ).rows.length,
    1,
  );
  await db.exec("set request.actor_id='20000000-0000-4000-8000-000000000000'");
  assert.equal(
    (
      await db.query(
        "select * from storage.objects where bucket_id='nagar-evidence'",
      )
    ).rows.length,
    0,
  );
  await assert.rejects(db.query("select * from nagar.ivr_sessions"),e=>e.code==="42501");
  await db.exec(`reset role;
  insert into nagar.profiles(id,role) values('20000000-0000-4000-8000-000000000000','officer');
  insert into nagar.operator_wards values('20000000-0000-4000-8000-000000000000','Kakadeo');
  update nagar.complaints set ward='Civil Lines' where id='KN-1234ABCD';
  insert into storage.objects(bucket_id,name) select 'nagar-evidence',body from nagar.complaint_media where id='KN-1234ABCD';
  set role authenticated;`);
  assert.equal((await db.query("select * from storage.objects where bucket_id='nagar-evidence'")).rows.length,0);
  await db.exec(`reset role; update nagar.operator_wards set ward='Civil Lines'; set role authenticated;`);
  assert.equal((await db.query("select * from storage.objects where bucket_id='nagar-evidence'")).rows.length,1);
  console.log(
    "PostGIS, private storage policy, evidence constraints and role checks passed",
  );
} catch (error) {
  console.error("Migration check failed", error.code, error.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
