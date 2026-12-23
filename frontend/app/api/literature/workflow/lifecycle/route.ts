import type { NextRequest } from "next/server";
import { routeErrorResponse } from "@/lib/api/route-error";
import { getPostgresPool } from "@/lib/database/postgres";
import { validateAuditReason } from "@/lib/audit/reason";
import { requireMutationLease, leaseResponse } from "@/lib/literature/assignment/lock-service";
import { finalizeLiteraturePackage, archiveLiteraturePackage } from "@/lib/literature/workflow/workflow-transition-service";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const principal = await requireWorkspaceModulePermission(request, NEXUS_MODULES.LITERATURE, PERMISSIONS.MEDICAL_REVIEW);
    if (!principal.hasPermission(PERMISSIONS.PACKAGE_ACTION_EXECUTE) ||
        !principal.moduleRoles.some(role => role === "MODULE_MANAGER" || role === "MODULE_ADMIN")) {
      return Response.json({error: "Authorized literature lifecycle manager required."}, {status: 403});
    }
    const body = await request.json();
    const action = body?.action;
    const disposition = body?.final_disposition;
    const reason = action === "archive" ? body?.archive_reason : body?.finalization_reason;
    const audit = validateAuditReason(typeof reason === "string" ? reason : "");
    if (!["finalize", "archive"].includes(action) || typeof body?.packageId !== "string" ||
        !body.packageId.trim() || !Number.isInteger(body.expectedStateVersion) ||
        body.expectedStateVersion < 1 || !audit.valid ||
        (action === "finalize" && !["NO_SAFETY", "NOT_INTAKE_ELIGIBLE", "INTAKE_IMPORTED"].includes(disposition))) {
      return Response.json({error: "Valid action, package, version, disposition and reason required."}, {status: 400});
    }
    const client = await getPostgresPool().connect();
    try {
      await client.query("BEGIN");
      const scoped = await client.query<{workflow_state: string; final_disposition: string | null}>(
        `SELECT w.workflow_state, p.final_disposition FROM literature_packages p
          JOIN literature_workflow_state w ON w.package_id = p.id AND w.tenant_id = p.tenant_id
          WHERE p.id = $1 AND p.tenant_id = $2 AND p.workspace_id = $3 AND p.environment = $4`,
        [body.packageId, principal.tenantId, principal.workspaceId, principal.environment],
      );
      const row = scoped.rows[0];
      if (!row) { await client.query("ROLLBACK"); return Response.json({error: "Package not found."}, {status: 404}); }
      const stage = (action === "finalize" ? disposition : row.final_disposition) === "NO_SAFETY" ? "SCREENING" : "MEDICAL_REVIEW";
      await requireMutationLease(client, body.packageId, principal, stage, {
        lock_token: typeof body.lock_token === "string" ? body.lock_token : "",
        fencing_token: typeof body.fencing_token === "string" ? body.fencing_token : "",
      });
      // Fail closed until the human assessment and MR disposition contracts
      // are reconciled. A completed workflow state alone is not clinical proof.
      if (action === "finalize" && disposition !== "INTAKE_IMPORTED") {
        await client.query("ROLLBACK");
        return Response.json({error: "Non-intake disposition verification is not yet enabled."}, {status: 409});
      }
      const input = {client, principal, packageId: body.packageId, reason: reason.trim(),
        expectedStateVersion: body.expectedStateVersion};
      if (action === "finalize") await finalizeLiteraturePackage({...input, disposition});
      else await archiveLiteraturePackage(input);
      await client.query("COMMIT");
      return Response.json({success: true, state: action === "finalize" ? "FINALIZED" : "ARCHIVED"});
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  } catch (error) { return leaseResponse(error) ?? routeErrorResponse(error); }
}
