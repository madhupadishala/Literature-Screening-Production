import { NextRequest, NextResponse } from "next/server";

import { configurationStoreService } from "@/lib/admin/config-store";
import { featureFlagsService } from "@/lib/admin/feature-flags";
import { requirePermission } from "@/lib/rbac/guard";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { routeErrorResponse } from "@/lib/api/route-error";

export async function GET(request: NextRequest) {
  try {
    const principal = await requirePermission(request, PERMISSIONS.CONFIG_VIEW);

    const demo = principal.tenantKey === "demo-tenant" && principal.environment === "TRAINING" &&
      !!principal.workspaceId && principal.workspaceId === process.env.CLINIXAI_DEMO_WORKSPACE_ID;
    if (demo) configurationStoreService.seedDemoTenant();
    const configuration = configurationStoreService.get(principal.tenantKey);
    if (!configuration || (principal.tenantKey === "demo-tenant" && !demo)) {
      return NextResponse.json({ success: false, error: "Tenant settings unavailable." }, { status: 503 });
    }
    featureFlagsService.seedDefaults();

    return NextResponse.json({
      success: true,

      demo,
      configuration,

      featureFlags:
        featureFlagsService.list(),
    });
  } catch (error) {
    return routeErrorResponse(error);
  }
}