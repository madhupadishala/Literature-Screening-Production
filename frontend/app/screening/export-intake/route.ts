import type { NextRequest } from "next/server";
import { routeErrorResponse } from "@/lib/api/route-error";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";
import { evidencePackages, readPackageJson } from "@/lib/literature/workflow/package-inventory";
import { NextResponse } from "next/server";
import path from "node:path";

export async function GET(request: NextRequest) {
  let principal;
  try {
    principal = await requireWorkspaceModulePermission(
      request, NEXUS_MODULES.LITERATURE, PERMISSIONS.INTAKE_INPUT_DOWNLOAD,
    );
  } catch (error) {
    return routeErrorResponse(error);
  }
  try {
    const intakePackages: unknown[] = [];
    for (const { folder } of await evidencePackages(principal)) {
      const payload = await readPackageJson(path.join(folder, "intake_input.json"));
      if (Array.isArray(payload.intake_inputs)) intakePackages.push(...payload.intake_inputs);
    }
    return new NextResponse(JSON.stringify(intakePackages, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="clinixai-intake-input-package.json"`,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to export intake input package" },
      { status: 503 }
    );
  }
}
