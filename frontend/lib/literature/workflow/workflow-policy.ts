import "server-only";

import { getPostgresPool } from "@/lib/database/postgres";
import type { RequestPrincipal } from "@/lib/rbac/request-principal";

export interface LiteratureWorkflowPolicy {
  hitsQcBypass: boolean;
  configurationVersion: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Only an explicit JSON boolean true enables bypass. */
export function resolveHitsQcBypass(configuration: unknown): boolean {
  if (!isRecord(configuration)) return false;
  const workflow = configuration.literatureWorkflow;
  return isRecord(workflow) && workflow.hitsQcBypass === true;
}

/** Read policy after the caller has authorized the selected workspace/module. */
export async function readLiteratureWorkflowPolicy(
  principal: RequestPrincipal,
): Promise<LiteratureWorkflowPolicy> {
  if (!principal.workspaceId) {
    throw new Error("An authorized client workspace is required.");
  }
  const result = await getPostgresPool().query<{
    configuration: unknown;
    version: number;
  }>(
    `SELECT configuration, version
       FROM nexus_client_workspaces
      WHERE tenant_id = $1 AND id = $2 AND status = 'active'`,
    [principal.tenantId, principal.workspaceId],
  );
  const workspace = result.rows[0];
  if (!workspace) {
    throw new Error("Active client workspace was not found in the selected tenant.");
  }
  return {
    hitsQcBypass: resolveHitsQcBypass(workspace.configuration),
    configurationVersion: workspace.version,
  };
}
