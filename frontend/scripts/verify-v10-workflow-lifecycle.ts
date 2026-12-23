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
main().catch(error=>{console.error(error);process.exitCode=1;});
