import { PERMISSIONS } from "@/lib/rbac/permissions";
import { demoAccess } from "@/lib/api/demo-access";
import { NextRequest, NextResponse } from "next/server";

import { workflowAnalytics } from "@/lib/reporting/workflow-analytics";

export async function GET(request: NextRequest) {
  const principal = await demoAccess(request, PERMISSIONS.PACKAGE_VIEW);
  if (principal instanceof Response) return principal;
  try {
    const tenantId = principal.tenantKey;

    workflowAnalytics.seedDemoMetrics(
      tenantId,
    );

    const dashboard =
      workflowAnalytics.buildSummary(
        tenantId,
      );

    return NextResponse.json({
      success: true,
      demo: true,
      data: dashboard,
    });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      {
        success: false,
      },
      {
        status: 500,
      },
    );
  }
}