import { type NextRequest } from "next/server";

import { routeErrorResponse } from "@/lib/api/route-error";
import {leaseResponse} from "@/lib/literature/assignment/lock-service";
import { saveMedicalReview } from "@/lib/literature/review/review-mutation-service";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const principal = await requireWorkspaceModulePermission(request, NEXUS_MODULES.LITERATURE, PERMISSIONS.MEDICAL_REVIEW);
    const body = await request.json();
    if (typeof body?.expectedVersion !== "number" || !Number.isInteger(body.expectedVersion) || body.expectedVersion < 0) {
      return Response.json({ error: "A non-negative expectedVersion is required." }, { status: 400 });
    }
    await saveMedicalReview({
      principal,
      workspaceId: String(body.workspaceId || ""),
      status: body.status,
      expectedVersion: body.expectedVersion,
      finalDecision: String(body.finalDecision || ""),
      comments: String(body.comments || ""),
      reason: String(body.reason || ""),
      lock_token: String(body.lock_token || ""),
      fencing_token: String(body.fencing_token || ""),
    });
    return Response.json({ success: true });
  } catch (error) {
    return leaseResponse(error)??routeErrorResponse(error);
  }
}
