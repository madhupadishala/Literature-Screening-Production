import type { NextRequest } from "next/server";
import { routeErrorResponse } from "@/lib/api/route-error";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";
import { scopedPackages, readPackageJson as readJson } from "@/lib/literature/workflow/package-inventory";
import { NextResponse } from "next/server";

import path from "path";

// Adjust this base path to point to your data packages directory
const PACKAGES_DIR = path.join(process.cwd(), "..", "data", "packages");

export async function GET(request: NextRequest) {
  let principal;
  try {
    principal = await requireWorkspaceModulePermission(
      request, NEXUS_MODULES.LITERATURE, PERMISSIONS.SEARCH_HISTORY_VIEW,
    );
  } catch (error) {
    return routeErrorResponse(error);
  }
  try {
    const packages = await scopedPackages(PACKAGES_DIR, principal);
    const packagesSummaryList = await Promise.all(
      packages.map(async ({ id: packageId, folder, metadata }) => {
        const [workflowState, hitsOutput] = await Promise.all([
          readJson(path.join(folder, "workflow_state.json")),
          readJson(path.join(folder, "hits_output.json")),
        ]);
        const hits = Array.isArray(hitsOutput.hits) ? hitsOutput.hits : [];
        const status = workflowState?.status || workflowState?.state || "NEW";
        const updatedAt = String(workflowState.updated_at || workflowState.updatedAt || new Date(0).toISOString());
        const tenantId = metadata.tenant_id;
        const title = metadata?.title || hits[0]?.title || undefined;
        const pmid = metadata?.pmid || hitsOutput?.pmid || undefined;
        const hitsCount = hitsOutput?.hits_count ?? (Array.isArray(hitsOutput?.hits) ? hitsOutput.hits.length : 0);

        return {
          package_id: packageId,
          tenant_id: tenantId,
          status,
          updated_at: updatedAt,
          title,
          pmid,
          hits_count: hitsCount,
        };
      })
    );

    packagesSummaryList.sort(
      (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    );

    return NextResponse.json({
      success: true,
      packages: packagesSummaryList,
    });
  } catch {
    return NextResponse.json({ success: false, error: "Package inventory unavailable." }, { status: 503 });
  }
}
