import { PERMISSIONS } from "@/lib/rbac/permissions";
import { demoAccess } from "@/lib/api/demo-access";
import { NextRequest, NextResponse } from "next/server";
import { getPackageAudit, searchPackages } from "@/lib/package-workflow-store";

export async function GET(request: NextRequest) {
  const principal = await demoAccess(request, PERMISSIONS.PACKAGE_VIEW);
  if (principal instanceof Response) return principal;
  try {
    const searchParams = request.nextUrl.searchParams;

    const query = searchParams.get("query") || "";
    const tenantId = principal.tenantKey;

    const packages = searchPackages(query, tenantId);

    return NextResponse.json({
      success: true,
      demo: true,
      tenant_id: tenantId,
      count: packages.length,
      packages,
      audit: packages[0] ? getPackageAudit(packages[0].packageId) : [],
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Package search failed.",
      },
      { status: 500 }
    );
  }
}