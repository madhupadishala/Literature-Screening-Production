import "server-only";

import type { PoolClient } from "pg";
import type { RequestPrincipal } from "@/lib/rbac/request-principal";

type Disposition = "NO_SAFETY" | "NOT_INTAKE_ELIGIBLE" | "INTAKE_IMPORTED";

interface LifecycleInput {
  client: PoolClient;
  principal: RequestPrincipal;
  packageId: string;
  reason: string;
  expectedStateVersion: number;
}

/**
 * Internal transaction helper. Caller must authorize the specific lifecycle
 * action and hold the applicable mutation lease before invoking it.
 * Never exposed directly as an API. Caller owns commit/rollback.
 */
async function lockPackage(input: LifecycleInput) {
  if (!input.principal.workspaceId || !input.principal.userId ||
      !input.reason.trim() || !Number.isInteger(input.expectedStateVersion)) {
    throw new Error("Scoped actor, reason and state version are required.");
  }
  const result = await input.client.query<{
    workflow_state: string;
    state_version: number;
    finalized_at: Date | null;
    archived_at: Date | null;
  }>(
    `SELECT w.workflow_state, w.state_version, p.finalized_at, p.archived_at
       FROM literature_packages p JOIN literature_workflow_state w
         ON w.package_id = p.id AND w.tenant_id = p.tenant_id
      WHERE p.id = $1 AND p.tenant_id = $2 AND p.workspace_id = $3
        AND p.environment = $4
      FOR UPDATE OF p, w`,
    [input.packageId, input.principal.tenantId, input.principal.workspaceId,
      input.principal.environment],
  );
  const row = result.rows[0];
  if (!row || row.state_version !== input.expectedStateVersion) {
    throw new Error("Package not found in scope or workflow version conflict.");
  }
  return row;
}

async function recordTransition(input: LifecycleInput, state: string, details: object) {
  await input.client.query(
    `UPDATE literature_workflow_state SET workflow_state = $3,
       state_version = state_version + 1, updated_by = $4, updated_at = now()
      WHERE package_id = $1 AND tenant_id = $2`,
    [input.packageId, input.principal.tenantId, state, input.principal.userId],
  );
  await input.client.query(
    `INSERT INTO audit_events (tenant_id, package_id, actor_id, event_type,
       event_category, outcome, details)
      VALUES ($1,$2,$3,$4,'LITERATURE_WORKFLOW','success',$5::jsonb)`,
    [input.principal.tenantId, input.packageId, input.principal.userId,
      'LITERATURE_' + state, JSON.stringify({...details, reason: input.reason.trim()})],
  );
}

/** Explicit disposition must be clinically verified by the authorized caller. */
export async function finalizeLiteraturePackage(input: LifecycleInput & {
  disposition: Disposition;
}) {
  const row = await lockPackage(input);
  if (row.finalized_at || row.archived_at) throw new Error("Package already terminal.");
  if (input.disposition === "INTAKE_IMPORTED") {
    if (row.workflow_state !== "INTAKE_INPUT_CREATED") throw new Error("Intake export required.");
    const ack = await input.client.query(
      `SELECT e.id FROM intake_input_exports e
        JOIN safety_intake_records s ON s.id = e.safety_intake_record_id
          AND s.tenant_id = e.tenant_id AND s.workspace_id = e.workspace_id
          AND s.environment = e.environment
       WHERE e.package_id = $1 AND e.tenant_id = $2 AND e.workspace_id = $3
         AND e.environment = $4
         AND e.export_version = (SELECT max(x.export_version) FROM intake_input_exports x
           WHERE x.package_id = e.package_id AND x.tenant_id = e.tenant_id
             AND x.workspace_id = e.workspace_id AND x.environment = e.environment)`,
      [input.packageId, input.principal.tenantId, input.principal.workspaceId,
        input.principal.environment],
    );
    if (!ack.rows[0]) throw new Error("Latest export has no durable intake import acknowledgment.");
  } else if (!(input.disposition === "NO_SAFETY" && row.workflow_state === "SCREENING_COMPLETE") &&
             !(input.disposition === "NOT_INTAKE_ELIGIBLE" && row.workflow_state === "REVIEW_COMPLETE")) {
    throw new Error("Disposition is incompatible with workflow state.");
  }
  await input.client.query(
    `UPDATE literature_packages SET status = 'FINALIZED', finalized_at = now(),
       finalized_by = $3, final_disposition = $4, finalization_reason = $5, updated_at = now()
      WHERE id = $1 AND tenant_id = $2`,
    [input.packageId, input.principal.tenantId, input.principal.userId,
      input.disposition, input.reason.trim()],
  );
  await recordTransition(input, "FINALIZED", {disposition: input.disposition});
}

/** Logical archive only; no evidence, assessment or audit records deleted. */
export async function archiveLiteraturePackage(input: LifecycleInput) {
  const row = await lockPackage(input);
  if (row.workflow_state !== "FINALIZED" || !row.finalized_at || row.archived_at) {
    throw new Error("Only finalized, unarchived packages may be archived.");
  }
  await input.client.query(
    `UPDATE literature_packages SET status = 'ARCHIVED', archived_at = now(),
       archived_by = $3, archive_reason = $4, updated_at = now()
      WHERE id = $1 AND tenant_id = $2`,
    [input.packageId, input.principal.tenantId, input.principal.userId, input.reason.trim()],
  );
  await recordTransition(input, "ARCHIVED", {});
}
