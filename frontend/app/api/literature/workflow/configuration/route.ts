import type { NextRequest } from "next/server";
import { routeErrorResponse } from "@/lib/api/route-error";
import { getPostgresPool } from "@/lib/database/postgres";
import { validateAuditReason } from "@/lib/audit/reason";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";
import { readLiteratureWorkflowPolicy, resolveHitsQcBypass } from "@/lib/literature/workflow/workflow-policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const principal = await requireWorkspaceModulePermission(request, NEXUS_MODULES.LITERATURE, PERMISSIONS.PACKAGE_VIEW);
    return Response.json(await readLiteratureWorkflowPolicy(principal), {headers: {"Cache-Control": "private, no-store"}});
  } catch (error) { return routeErrorResponse(error); }
}

export async function POST(request: NextRequest) {
  try {
    const principal = await requireWorkspaceModulePermission(request, NEXUS_MODULES.LITERATURE, PERMISSIONS.VERSIONING_MANAGE);
    // Workspace configuration is shared across environments. Restrict writes
    // to authorized production-context administrators, not UAT operators.
    if (principal.workspaceRole !== "WORKSPACE_ADMIN" ||
        !principal.moduleRoles.includes("MODULE_ADMIN") || principal.environment !== "PROD") {
      return Response.json({error: "Workspace policy administration permission required."}, {status: 403});
    }
    const body = await request.json();
    const audit = validateAuditReason(typeof body?.reason === "string" ? body.reason : "");
    if (typeof body?.hitsQcBypass !== "boolean" || !Number.isInteger(body.expectedVersion) ||
        body.expectedVersion < 1 || !audit.valid) {
      return Response.json({error: "Boolean policy, expected version and audit reason required."}, {status: 400});
    }
    const client = await getPostgresPool().connect();
    try {
      await client.query("BEGIN");
      const current = await client.query<{configuration: unknown; version: number}>(
        `SELECT configuration, version FROM nexus_client_workspaces
          WHERE tenant_id = $1 AND id = $2 AND status = 'active' FOR UPDATE`,
        [principal.tenantId, principal.workspaceId],
      );
      const row = current.rows[0];
      if (!row || row.version !== body.expectedVersion) {
        await client.query("ROLLBACK");
        return Response.json({error: "Workspace configuration version conflict."}, {status: 409});
      }
      const updated = await client.query<{version: number}>(
        `UPDATE nexus_client_workspaces
            SET configuration = jsonb_set(configuration, '{literatureWorkflow}',
              (CASE WHEN jsonb_typeof(configuration->'literatureWorkflow') = 'object'
                THEN configuration->'literatureWorkflow' ELSE '{}'::jsonb END)
              || jsonb_build_object('hitsQcBypass', $3::boolean), true),
              version = version + 1, updated_by = $4, updated_at = now()
          WHERE tenant_id = $1 AND id = $2 AND version = $5 RETURNING version`,
        [principal.tenantId, principal.workspaceId, body.hitsQcBypass, principal.userId, row.version],
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, workspace_id, environment, module_key, actor_id,
          event_type, event_category, outcome, details)
          VALUES ($1,$2,$3,'LITERATURE',$4,'LITERATURE_WORKFLOW_POLICY_UPDATED','LITERATURE_WORKFLOW','success',$5::jsonb)`,
        [principal.tenantId, principal.workspaceId, principal.environment, principal.userId,
          JSON.stringify({previous: resolveHitsQcBypass(row.configuration), next: body.hitsQcBypass,
            previousVersion: row.version, version: updated.rows[0].version, reason: audit.reason})],
      );
      await client.query("COMMIT");
      return Response.json({success: true, hitsQcBypass: body.hitsQcBypass, configurationVersion: updated.rows[0].version});
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  } catch (error) { return routeErrorResponse(error); }
}
