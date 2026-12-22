import { type NextRequest } from "next/server";

import { routeErrorResponse } from "@/lib/api/route-error";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import {
  getReviewWorkspaceDetail,
  listReviewWorklist,
  listMedicalReviewComparison,
} from "@/lib/literature/review/review-workflow-service";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const principal = await requireWorkspaceModulePermission(request, NEXUS_MODULES.LITERATURE, PERMISSIONS.REVIEW_VIEW);
    if(request.nextUrl.searchParams.get("view")==="comparison"){
      const scoped=await requireWorkspaceModulePermission(request,NEXUS_MODULES.LITERATURE,PERMISSIONS.MEDICAL_REVIEW);
      const offset=Number(request.nextUrl.searchParams.get("offset")||0);
      const limit=Number(request.nextUrl.searchParams.get("limit")||100);
      if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>500)
        return Response.json({success:false,error:"Invalid pagination."},{status:400});
      const records=await listMedicalReviewComparison({principal:scoped,limit,offset});
      return Response.json({success:true,data:{records,next:records.length===limit?offset+limit:null}},{headers:{"Cache-Control":"no-store"}});
    }
    const workspaceId = request.nextUrl.searchParams.get("workspaceId")?.trim();
    if (workspaceId) {
      const detail = await getReviewWorkspaceDetail({ principal, workspaceId });
      return Response.json({ success: true, data: { detail } });
    }

    const rawLimit = Number(request.nextUrl.searchParams.get("limit") || 250);
    const records = await listReviewWorklist({
      principal,
      limit: Number.isFinite(rawLimit) ? rawLimit : 250,
    });

    return Response.json({
      success: true,
      data: {
        records,
        count: records.length,
      },
    });
  } catch (error) {
    return routeErrorResponse(error);
  }
}
