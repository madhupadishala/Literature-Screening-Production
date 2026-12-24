/**
 * Integration test against a disposable, migrated local database and local
 * Next.js server configured to use that SAME database.
 * Requires seeded synthetic UAT/PROD-context fixtures (never real data),
 * an authenticated manager/admin cookie and valid mutation leases.
 * Run: node --import tsx scripts/verify-v10-workflow-lifecycle.ts
 * Fixtures are intentionally retained for inspection; reset disposable DB after.
 */
import assert from "node:assert/strict";
import { Pool } from "pg";


import { randomUUID, randomBytes, createHash } from "node:crypto";
import bcrypt from "bcrypt";
import { encodeScopedContext } from "../lib/nexus/context-token-codec";
import type { PoolClient } from "pg";

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
type SyntheticScope = { tenantId: string; workspaceId: string; userId: string; packageId: string; environment: "PROD" };

async function requireFixtureDatabase(c: PoolClient) {
  assert.equal(required("NEXUS_VERIFY_DISPOSABLE"), "YES");
  const {rows:[identity]} = await c.query("SELECT current_database() AS db, current_setting('port') AS port, current_setting('data_directory') AS directory");
  assert.equal(identity.db, "clinixai_v10_test");
  assert.equal(identity.port, "55489");
  assert.ok(identity.directory.endsWith("/.verify/db"));
}

async function seedSyntheticFixture(pool: Pool): Promise<SyntheticScope> {
  const c = await pool.connect();
  const tenantId=randomUUID(), workspaceId=randomUUID(), userId=randomUUID(), packageId=randomUUID();
  const resultId=randomUUID(), reviewId=randomUUID(), sourceId=randomUUID(), intakeId=randomUUID();
  const key="synthetic-"+randomUUID(), environment="PROD" as const;
  const content=JSON.stringify({synthetic:true,packageId});
  const hash=digest(content);
  try {
    await requireFixtureDatabase(c);
    await c.query("BEGIN");
    await c.query("INSERT INTO tenants(id,tenant_key,display_name) VALUES($1,$2,$3)",[tenantId,key,"Synthetic V10 tenant"]);
    await c.query("INSERT INTO application_users(id,email,display_name,password_hash) VALUES($1,$2,$3,$4)",[userId,key+"@example.invalid","Synthetic reviewer",await bcrypt.hash(randomBytes(32).toString("hex"),12)]);
    await c.query("INSERT INTO tenant_memberships(tenant_id,user_id,role_key,membership_status) VALUES($1,$2,$3,$4)",[tenantId,userId,"CLIENT_ADMIN","active"]);
    await c.query("INSERT INTO tenant_module_entitlements(tenant_id,environment,module_key,status) VALUES($1,$2,$3,$4)",[tenantId,environment,"LITERATURE","enabled"]);
    await c.query("INSERT INTO nexus_client_workspaces(id,tenant_id,workspace_key,display_name) VALUES($1,$2,$3,$4)",[workspaceId,tenantId,key,"Synthetic workspace"]);
    await c.query("INSERT INTO nexus_workspace_memberships(tenant_id,workspace_id,user_id,workspace_role) VALUES($1,$2,$3,$4)",[tenantId,workspaceId,userId,"WORKSPACE_ADMIN"]);
    await c.query("INSERT INTO nexus_workspace_module_entitlements(tenant_id,workspace_id,environment,module_key,status) VALUES($1,$2,$3,$4,$5)",[tenantId,workspaceId,environment,"LITERATURE","enabled"]);
    await c.query("INSERT INTO nexus_workspace_module_roles(tenant_id,workspace_id,user_id,environment,module_key,role_key) VALUES($1,$2,$3,$4,$5,$6)",[tenantId,workspaceId,userId,environment,"LITERATURE","MODULE_ADMIN"]);
    await c.query("INSERT INTO literature_packages(id,tenant_id,workspace_id,environment,package_key,source_type,status,article_identity) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb)",[packageId,tenantId,workspaceId,environment,key,"PUBMED","INTAKE_INPUT_CREATED",content]);
    await c.query("INSERT INTO literature_workflow_state(package_id,tenant_id,workflow_state) VALUES($1,$2,$3)",[packageId,tenantId,"INTAKE_INPUT_CREATED"]);
    await c.query("INSERT INTO screening_results(id,tenant_id,package_id,decision,result_payload) VALUES($1,$2,$3,$4,$5::jsonb)",[resultId,tenantId,packageId,"INCLUDE",content]);
    await c.query("INSERT INTO screening_reviews(id,tenant_id,package_id,screening_result_id,review_status,final_decision,reviewed_by,reviewed_at) VALUES($1,$2,$3,$4,$5,$6,$7,now())",[reviewId,tenantId,packageId,resultId,"approved","INCLUDE",userId]);
    await c.query("INSERT INTO safety_sources(id,tenant_id,workspace_id,environment,source_key,source_type,source_system,received_at,source_sha256) VALUES($1,$2,$3,$4,$5,$6,$7,now(),$8)",[sourceId,tenantId,workspaceId,environment,key,"LITERATURE","SYNTHETIC",hash]);
    await c.query("INSERT INTO safety_intake_records(id,tenant_id,workspace_id,environment,intake_key,source_id,source_record_key,intake_channel,source_lineage_sha256) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",[intakeId,tenantId,workspaceId,environment,key,sourceId,key,"LITERATURE",hash]);
    await c.query("INSERT INTO intake_input_exports(tenant_id,workspace_id,environment,package_id,screening_result_id,screening_review_id,export_version,schema_version,payload,content,sha256,source_lineage_sha256,safety_intake_record_id) VALUES($1,$2,$3,$4,$5,$6,1,$7,$8::jsonb,$8,$9,$9,$10)",[tenantId,workspaceId,environment,packageId,resultId,reviewId,"1",content,hash,intakeId]);
    await c.query("COMMIT");
    return {tenantId,workspaceId,userId,packageId,environment};
  } catch(error) { await c.query("ROLLBACK"); throw error; } finally { c.release(); }
}

async function syntheticSession(pool: Pool, scope: SyntheticScope) {
  const secret=required("SESSION_SECRET");
  assert.ok(secret.trim().length>=32);
  const c=await pool.connect();
  try {
    await requireFixtureDatabase(c);
    const token=randomBytes(32).toString("base64url");
    const {rows:[session]}=await c.query("INSERT INTO nexus_identity_sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '8 hours') RETURNING id",[scope.userId,digest(token)]);
    const context=encodeScopedContext({sessionId:session.id,userId:scope.userId,tenantId:scope.tenantId,workspaceId:scope.workspaceId,environment:scope.environment,moduleKey:"LITERATURE"},secret);
    return "nexus_identity_session="+token+"; nexus_scoped_context="+context;
  } finally { c.release(); }
}

async function acquireSyntheticLease(pool: Pool, s: SyntheticScope, stage: "HITS"|"SCREENING"|"MEDICAL_REVIEW") {
  const c=await pool.connect();
  const args=[s.packageId,s.tenantId,s.workspaceId,s.environment,stage,s.userId];
  try {
    await requireFixtureDatabase(c);
    await c.query("BEGIN");
    const p=await c.query("SELECT id FROM literature_packages WHERE id=$1 AND tenant_id=$2 AND workspace_id=$3 AND environment=$4 FOR UPDATE",args.slice(0,4));
    assert.equal(p.rowCount,1);
    await c.query("INSERT INTO nexus_record_assignments(record_id,tenant_id,workspace_id,environment,stage,assigned_to_user_id,assigned_by_user_id,status) VALUES($1,$2,$3,$4,$5,$6,$6,'IN_PROGRESS')",args);
    const {rows:[lease]}=await c.query("INSERT INTO nexus_record_locks(record_id,tenant_id,workspace_id,environment,stage,locked_by_user_id,lock_token,fencing_token,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,nextval('nexus_record_lock_fencing_seq'),now()+interval '180 seconds') RETURNING lock_token,fencing_token::text",[...args,randomUUID()]);
    await c.query("COMMIT");
    return lease as {lock_token:string;fencing_token:string};
  } catch(error) { await c.query("ROLLBACK"); throw error; } finally { c.release(); }
}

async function releaseSyntheticLease(pool: Pool,s:SyntheticScope,stage:"HITS"|"SCREENING"|"MEDICAL_REVIEW",lease:{lock_token:string;fencing_token:string}) {
  const c=await pool.connect();
  try {
    await requireFixtureDatabase(c);
    await c.query("DELETE FROM nexus_record_locks WHERE record_id=$1 AND tenant_id=$2 AND workspace_id=$3 AND environment=$4 AND stage=$5 AND locked_by_user_id=$6 AND lock_token=$7 AND fencing_token=$8",[s.packageId,s.tenantId,s.workspaceId,s.environment,stage,s.userId,lease.lock_token,lease.fencing_token]);
  } finally { c.release(); }
}

// Explicit fixture-only entry point; existing lifecycle assertions remain unchanged.
async function fixtureOnly() {
  const db=new URL(required("DATABASE_URL"));
  assert.ok(["localhost","127.0.0.1","[::1]"].includes(db.hostname));
  assert.equal(db.pathname,"/clinixai_v10_test");
  assert.equal(db.port,"55489");
  assert.ok(db.searchParams.get("host")===null || db.searchParams.get("host")==="/tmp");
  assert.ok(required("SESSION_SECRET").trim().length>=32);
  const pool=new Pool({connectionString:db.href,ssl:false});
  try {
    const scope=await seedSyntheticFixture(pool);
    await syntheticSession(pool,scope);
    const lease=await acquireSyntheticLease(pool,scope,"MEDICAL_REVIEW");
    await releaseSyntheticLease(pool,scope,"MEDICAL_REVIEW",lease);
    console.log("Synthetic fixture prepared (credentials not printed):",scope);
  } finally { await pool.end(); }
}

function required(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error("Missing " + key);
  return value;
}

async function main() {
  assert.equal(required("NEXUS_VERIFY_DISPOSABLE"), "YES");
  const db = new URL(required("DATABASE_URL"));
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(db.hostname));
  assert.match(db.pathname, /^\/clinixai_(cleanup_test|v10_test)$/);
  const socket = db.searchParams.get("host");
  assert.ok(socket === null || socket === "/tmp", "Only the local /tmp socket is allowed");
  assert.equal(db.port, "55489", "Use the isolated verification cluster");
  const base = new URL(required("NEXUS_VERIFY_BASE_URL"));
  assert.equal(base.protocol, "http:");
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname));
  const cookie = required("NEXUS_VERIFY_COOKIE");
  const fixture = JSON.parse(required("NEXUS_VERIFY_FIXTURE_JSON")) as {
    tenantId: string; workspaceId: string; environment: string; packageId: string;
    medicalReview: Record<string, unknown>; lifecycleLease: {lock_token: string; fencing_token: string};
  };
  const pool = new Pool({connectionString: db.href, ssl: false});
  async function api(path: string, body?: object) {
    const response = await fetch(new URL(path, base), {
      method: body ? "POST" : "GET", redirect: "error",
      headers: {cookie, "content-type": "application/json"},
      body: body ? JSON.stringify(body) : undefined,
    });
    return {status: response.status, body: await response.json()};
  }
  const configPath = "/api/literature/workflow/configuration";
  const lifecyclePath = "/api/literature/workflow/lifecycle";
  async function snapshot() {
    const result = await pool.query(
      `SELECT p.status,p.finalized_at,p.finalized_by,p.final_disposition,p.finalization_reason,
              p.archived_at,p.archived_by,p.archive_reason,p.article_identity,
              w.workflow_state,w.state_version,
              (SELECT jsonb_agg(to_jsonb(h) ORDER BY h.result_version) FROM hits_results h
                WHERE h.package_id=p.id AND h.tenant_id=p.tenant_id) AS hits,
              (SELECT jsonb_agg(to_jsonb(s) ORDER BY s.result_version) FROM screening_results s
                WHERE s.package_id=p.id AND s.tenant_id=p.tenant_id) AS screening
         FROM literature_packages p JOIN literature_workflow_state w
           ON w.package_id=p.id AND w.tenant_id=p.tenant_id
        WHERE p.id=$1 AND p.tenant_id=$2 AND p.workspace_id=$3 AND p.environment=$4`,
      [fixture.packageId,fixture.tenantId,fixture.workspaceId,fixture.environment],
    );
    assert.equal(result.rowCount,1);
    return result.rows[0];
  }
  try {
    const identity = await pool.query("SELECT current_database() AS db, inet_server_addr()::text AS host, current_setting('port') AS port, current_setting('data_directory') AS data_directory");
    assert.equal(identity.rows[0].db, db.pathname.slice(1));
    assert.equal(identity.rows[0].port, "55489");
    assert.ok(identity.rows[0].data_directory.endsWith("/.verify/db"), "Not the isolated verification cluster");
    assert.ok(socket === "/tmp" ? identity.rows[0].host === null : ["127.0.0.1","::1"].includes(identity.rows[0].host));
    const migration = await pool.query("SELECT migration_id FROM clinixai_schema_migrations WHERE migration_id::text IN ('093','93')");
    assert.equal(migration.rowCount,1,"Migration 093 must already be applied locally");
    const original = await api(configPath);
    assert.equal(original.status,200);
    const stored = await pool.query(
      "SELECT version, configuration FROM nexus_client_workspaces WHERE tenant_id=$1 AND id=$2",
      [fixture.tenantId,fixture.workspaceId]);
    assert.equal(stored.rowCount,1);
    assert.equal(original.body.configurationVersion,stored.rows[0].version);
    assert.equal(original.body.hitsQcBypass,stored.rows[0].configuration?.literatureWorkflow?.hitsQcBypass === true);
    const changed = await api(configPath,{hitsQcBypass: !original.body.hitsQcBypass,
      expectedVersion: original.body.configurationVersion, reason:"Synthetic lifecycle integration verification"});
    assert.equal(changed.status,200);
    try {
      const reread = await api(configPath);
      assert.equal(reread.body.hitsQcBypass,!original.body.hitsQcBypass);
      assert.equal(reread.body.configurationVersion,original.body.configurationVersion+1);
      const persisted = await pool.query("SELECT version, configuration FROM nexus_client_workspaces WHERE tenant_id=$1 AND id=$2",
        [fixture.tenantId,fixture.workspaceId]);
      assert.equal(persisted.rows[0].version,reread.body.configurationVersion);
      assert.equal(persisted.rows[0].configuration.literatureWorkflow.hitsQcBypass,reread.body.hitsQcBypass);
      const stale = await api(configPath,{hitsQcBypass:original.body.hitsQcBypass,
        expectedVersion:original.body.configurationVersion,reason:"Synthetic stale version verification"});
      assert.equal(stale.status,409);
    } finally {
      const restored = await api(configPath,{hitsQcBypass:original.body.hitsQcBypass,
        expectedVersion:changed.body.configurationVersion,reason:"Restore synthetic workspace policy"});
      assert.equal(restored.status,200);
    }
    const mr = await api("/api/literature/review/medical",{...fixture.medicalReview,expectedVersion:2147483647});
    assert.ok(mr.status>=400 && mr.status<500,"Expected stale MR rejection");
    assert.match(JSON.stringify(mr.body),/version conflict/i,"Must reject specifically for version conflict");
    const before = await snapshot();
    assert.equal(before.workflow_state,"INTAKE_INPUT_CREATED");
    const finalized = await api(lifecyclePath,{action:"finalize",packageId:fixture.packageId,
      expectedStateVersion:before.state_version,final_disposition:"INTAKE_IMPORTED",
      finalization_reason:"Synthetic durable intake import verification",...fixture.lifecycleLease});
    assert.equal(finalized.status,200);
    const final = await snapshot();
    assert.equal(final.status,"FINALIZED");
    assert.equal(final.workflow_state,"FINALIZED");
    assert.equal(final.final_disposition,"INTAKE_IMPORTED");
    assert.ok(final.finalized_at && final.finalized_by && final.finalization_reason);
    assert.equal(final.state_version,before.state_version+1);
    const archived = await api(lifecyclePath,{action:"archive",packageId:fixture.packageId,
      expectedStateVersion:final.state_version,archive_reason:"Synthetic logical archival verification",...fixture.lifecycleLease});
    assert.equal(archived.status,200);
    const after = await snapshot();
    assert.equal(after.status,"ARCHIVED");
    assert.equal(after.workflow_state,"ARCHIVED");
    assert.ok(after.archived_at && after.archived_by && after.archive_reason);
    assert.deepEqual(after.hits,before.hits);
    assert.deepEqual(after.screening,before.screening);
    // Exercise the real persistence service, not a copied SQL predicate.
    const {persistWorkflowArticle} = await import("../lib/literature/persistence/workflow-persistence-service");
    const keys = await pool.query(
      "SELECT t.tenant_key,p.package_key FROM literature_packages p JOIN tenants t ON t.id=p.tenant_id WHERE p.id=$1",
      [fixture.packageId]);
    assert.ok(keys.rows[0]);
    await persistWorkflowArticle({tenantKey:keys.rows[0].tenant_key,workspaceId:fixture.workspaceId,
      environment:fixture.environment as "PROD"|"UAT"|"TRAINING",pmid:keys.rows[0].package_key,
      title:"Synthetic overwrite attempt",searchResult:{},fetchResult:{},
      duplicateResult:{isDuplicate:false,requiresReview:false,confidence:1,matches:[]},
      screeningResult:{decision:"EXCLUDE",confidence:100}});
    assert.deepEqual(await snapshot(),after,"Archived package and child results must remain unchanged");
    console.log("PASS: policy, version conflicts, finalization, archive, terminal overwrite protection");
  } finally { await pool.end(); }
}
(process.argv.includes("--fixture-only") ? fixtureOnly() : main()).catch(error=>{console.error(error);process.exitCode=1;});
