import type { NextRequest } from "next/server";
import { routeErrorResponse } from "@/lib/api/route-error";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";
import { evidenceFolder } from "@/lib/literature/workflow/package-inventory";
import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

/**
 * ClinixAI Nexus Platform - Package Workflow Timeline History Endpoint
 * 
 * Compiles the historical audit trail and execution steps for a literature package.
 * Compliant with static route configurations by pulling targets via URL search query strings.
 */

export async function GET(request: NextRequest): Promise<Response> {
  let principal;
  try {
    principal = await requireWorkspaceModulePermission(
      request, NEXUS_MODULES.LITERATURE, PERMISSIONS.SEARCH_HISTORY_VIEW,
    );
  } catch (error) {
    return routeErrorResponse(error);
  }
  try {
    // 1. Extract the required packageId token out of the URL search query parameters
    const { searchParams } = request.nextUrl;
    const packageId = searchParams.get("packageId");

    // 2. Validate input constraints defensively
    if (!packageId) {
      return NextResponse.json(
        { 
          success: false, 
          error: "Bad Request: Missing required 'packageId' query parameter string." 
        },
        { status: 400 }
      );
    }

    const folder = await evidenceFolder(principal, packageId);
    if (!folder) return NextResponse.json({ success: false, error: "Package not found." }, { status: 404 });
    const manifestPath = path.join(folder, "evidence_manifest.json");
    if (!fs.existsSync(manifestPath)) {
      return NextResponse.json({ success: false, error: "Timeline unavailable." }, { status: 404 });
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    return NextResponse.json({
      success: true, package_id: packageId, status: manifest.status || "UNKNOWN",
      history: Array.isArray(manifest.history) ? manifest.history : [],
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ success: false, error: "Timeline unavailable." }, { status: 503 });
  }
}
