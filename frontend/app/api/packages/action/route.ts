import { demoAccess } from "@/lib/api/demo-access";
import { NextRequest, NextResponse } from "next/server";
import { performPackageAction } from "@/lib/package-workflow-store";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { routeErrorResponse } from "@/lib/api/route-error";

export async function POST(request: NextRequest) {
  const principal = await demoAccess(request, PERMISSIONS.PACKAGE_ACTION_EXECUTE);
  if (principal instanceof Response) return principal;
  try {
    const body = await request.json();

    const result = performPackageAction({
      packageId: body.packageId,
      action: body.action,
      assignedTo: body.assignedTo,
      routeTo: body.routeTo,
      comment: body.comment,
      // Previously trusted performedBy/role/tenantId straight from the
      // request body -- any caller could attribute an action to anyone,
      // claim any role, or act against a tenant they don't belong to.
      // Now always the authenticated caller's verified identity.
      performedBy: principal.displayName || principal.email,
      role: principal.roleKey,
      tenantId: principal.tenantKey,
      environment: principal.environment,
    });

    return NextResponse.json({ ...result, demo: true });
  } catch (error) {
    return routeErrorResponse(error);
  }
}