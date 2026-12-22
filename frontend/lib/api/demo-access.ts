import "server-only";
import type { NextRequest } from "next/server";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import type { Permission } from "@/lib/rbac/permissions";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";
import { routeErrorResponse } from "./route-error";

// The legacy stores are process-wide fixtures with no workspace column.
// A single explicitly selected training workspace can use them.
export async function demoAccess(request: NextRequest, permission: Permission) {
  const workspace = process.env.CLINIXAI_DEMO_WORKSPACE_ID;
  if (!workspace) {
    return Response.json({ success: false, error: "Live service unavailable. This endpoint only supports demo data." }, { status: 503 });
  }
  try {
    const principal = await requireWorkspaceModulePermission(request, NEXUS_MODULES.LITERATURE, permission);
    if (principal.tenantKey !== "demo-tenant" || principal.environment !== "TRAINING" ||
        principal.workspaceId !== workspace) {
      return Response.json({ success: false, error: "Demo workspace required." }, { status: 403 });
    }
    return principal;
  } catch (error) {
    return routeErrorResponse(error);
  }
}
