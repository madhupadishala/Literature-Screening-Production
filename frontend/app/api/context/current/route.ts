import { type NextRequest } from "next/server";
import { routeErrorResponse } from "@/lib/api/route-error";
import { listAccessibleWorkspaces } from "@/lib/nexus/workspace-access-service";
import { AuthorizationError, resolveRequestPrincipal } from "@/lib/rbac/request-principal";

import type { WorkspaceContextResponse } from "@/lib/nexus/workspace-context-contract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const principal = await resolveRequestPrincipal(request);
    const workspaces = await listAccessibleWorkspaces({
      tenantId: principal.tenantId, userId: principal.userId, environment: principal.environment,
    });
    const workspace = workspaces.find(item => item.workspaceId === principal.workspaceId);
    if (!workspace || !principal.moduleKey) throw new AuthorizationError("Selected workspace access is no longer active.", 403);
    const enabledModules = workspace.modules.map(item => item.moduleKey);

    if (!enabledModules.includes(principal.moduleKey)) {
      throw new AuthorizationError("Selected module access is no longer active.", 403);
    }

    return Response.json({
      success: true,
      data: {
        tenantKey: principal.tenantKey,
        tenantId: principal.tenantId,
        workspaceId: workspace.workspaceId,
        workspaceName: workspace.displayName,
        moduleKey: principal.moduleKey,
        environment: principal.environment,
        displayName: principal.displayName,
        email: principal.email,
        roleKey: principal.roleKey,
        enabledModules,
      },
    } satisfies WorkspaceContextResponse, { headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
  } catch (error) {
    const response = routeErrorResponse(error);
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Vary", "Cookie");
    if (response.status >= 500) console.error("Workspace context resolution failed", { code: "CONTEXT_RESOLUTION_FAILED" });
    return response;
  }
}
