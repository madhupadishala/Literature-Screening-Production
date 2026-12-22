import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { assessSharedPVAgent, PVServiceError } from "../lib/ai/shared-pv-agent-client";
import { probeVectorService } from "../lib/enterprise/dependency-probes";
import { getPostgresPool } from "../lib/database/postgres";

async function verify() {
  const db = new URL(process.env.DATABASE_URL!);
  assert(db.hostname === "127.0.0.1" && db.pathname === "/clinixai_dev" && !db.search && (!db.port || db.port === "5432"));
  const probe = await probeVectorService();
  console.log(probe);
  assert.equal(probe.status, "healthy");
  const { token, scope } = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const url = "http://127.0.0.1:8765";
  Object.assign(process.env, { NEXUS_PV_AGENT_URL: url, NEXUS_PV_AGENT_TOKEN: token,
    NEXUS_DRUG_ROLE_ENABLED: "true", NEXUS_CAUSALITY_ENABLED: "true" });
  const request = { ...scope, case_id: "synthetic", request_id: randomUUID(),
    narrative: "Aspirin was suspected of causing bleeding.", source_type: "literature", event_terms: ["bleeding"] };
  const rejected = (code: number) => (e: unknown) => e instanceof PVServiceError && e.statusCode === code;
  const response = await fetch(url + "/v1/agents/drug-role/assess", {method:"POST",body:"{}",redirect:"error"});
  assert.equal(response.status, 401);
  for (const key of ["tenant_id","client_id","workspace_id"]) {
    await assert.rejects(assessSharedPVAgent("drug-role", {...request,[key]:"unauthorized"}), rejected(403));
  }
  await assert.rejects(assessSharedPVAgent("causality",request),rejected(503));
  console.log("401, three scope denials and unavailable causality verified");
  const result = await assessSharedPVAgent("drug-role", request);
  const context = result.result.knowledge_context as {citations: unknown[]};
  assert(context.citations.length > 0);
  assert(result.evidence_spans.length > 0);
  await assert.rejects(assessSharedPVAgent("drug-role",request),rejected(409));
  console.log("AG01 review required, evidence spans", result.evidence_spans.length,
    "citations", context.citations.length, "duplicate rejected");
}
verify().catch(e => { console.error(e.name, e.statusCode || e.code); process.exitCode=1; })
  .finally(() => getPostgresPool().end());
