import type { NextRequest } from "next/server";
import { routeErrorResponse } from "@/lib/api/route-error";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";
import { screeningRows } from "@/lib/literature/workflow/package-inventory";
import { NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  let principal;
  try {
    principal = await requireWorkspaceModulePermission(
      request, NEXUS_MODULES.LITERATURE, PERMISSIONS.REVIEW_VIEW,
    );
  } catch (error) {
    return routeErrorResponse(error);
  }
  try {
    const rows = await screeningRows(principal);
    return NextResponse.json(rows.map(({ hit, row }) => ({ ...hit, ...row })));
  } catch {
    return NextResponse.json({ error: "Screening output unavailable." }, { status: 503 });
  }
}
