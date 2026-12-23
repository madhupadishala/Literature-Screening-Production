import { type NextRequest } from "next/server";

import { routeErrorResponse } from "@/lib/api/route-error";
import {leaseResponse,type LeaseProof} from "@/lib/literature/assignment/lock-service";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import {
  executeScreening,
  listScreeningWorklist,
  listScreeningComparison,
  listScreeningRevisions,
  saveScreeningReview,
  validHumanAssessment,
} from "@/lib/literature/screening/screening-workflow-service";
import type {
  ExecuteScreeningInput,
  SaveScreeningReviewInput,
} from "@/lib/literature/screening/screening-workflow-types";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ScreeningActionRequest =
  | { action: "execute"; input: ExecuteScreeningInput & Partial<LeaseProof> }
  | { action: "review"; input: SaveScreeningReviewInput & Partial<LeaseProof> };

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const principal = await requireWorkspaceModulePermission(
      request,
      NEXUS_MODULES.LITERATURE,
      PERMISSIONS.SEARCH_HISTORY_VIEW,
    );
    if(request.nextUrl.searchParams.get("view")==="revisions"){
      const packageId=request.nextUrl.searchParams.get("packageId")||"";
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(packageId))return Response.json({success:false,error:"Invalid packageId."},{status:400});
      const revisions=await listScreeningRevisions(principal,packageId);
      return Response.json({success:true,data:{revisions}},{headers:{"Cache-Control":"no-store"}});
    }
    const rawLimit = Number(request.nextUrl.searchParams.get("limit") || 250);
    if(request.nextUrl.searchParams.get("view")==="comparison"){
      const offset=Number(request.nextUrl.searchParams.get("offset")||0);
      if(!Number.isSafeInteger(offset)||offset<0)return Response.json({success:false,error:"Invalid offset."},{status:400});
      const limit=Math.max(1,Math.min(500,Number.isFinite(rawLimit)?Math.trunc(rawLimit):250));
      const records=await listScreeningComparison({principal,limit,offset});
      return Response.json({success:true,data:{records,next:records.length===limit?offset+limit:null}},{headers:{"Cache-Control":"no-store"}});
    }
    const records = await listScreeningWorklist({
      principal,
      limit: Number.isFinite(rawLimit) ? rawLimit : 250,
    });

    return Response.json({
      success: true,
      data: { records, count: records.length },
    });
  } catch (error) {
    return leaseResponse(error)??routeErrorResponse(error);
  }
}

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const parsed: unknown = await request.json().catch(() => null);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return Response.json(
        { success: false, error: "A JSON object body is required." },
        { status: 400 },
      );
    }

    const body = parsed as Partial<ScreeningActionRequest>;
    if (
      (body.action !== "execute" && body.action !== "review") ||
      !body.input ||
      typeof body.input !== "object" ||
      Array.isArray(body.input)
    ) {
      return Response.json(
        { success: false, error: "A valid Screening action and input are required." },
        { status: 400 },
      );
    }

    if (body.action === "execute") {
      const principal = await requireWorkspaceModulePermission(
      request,
      NEXUS_MODULES.LITERATURE,
      PERMISSIONS.SCREENING_EXECUTE,
      );
      const record = await executeScreening({ principal, request: body.input as ExecuteScreeningInput & Partial<LeaseProof> });
      return Response.json({ success: true, data: record }, { status: 201 });
    }

    if (body.action === "review") {
      const principal = await requireWorkspaceModulePermission(
      request,
      NEXUS_MODULES.LITERATURE,
      PERMISSIONS.SCREENING_REVIEW,
      );
      if(!Number.isSafeInteger((body.input as SaveScreeningReviewInput).expectedVersion))return Response.json({success:false,error:"Expected review version required."},{status:400});
      const review=body.input as SaveScreeningReviewInput;
      if((review.mode!==undefined&&review.mode!=="draft"&&review.mode!=="submit")||(review.humanAssessment!==undefined&&!validHumanAssessment(review.humanAssessment)))return Response.json({success:false,error:"Invalid assessment or mode."},{status:400});
      const mutation = await saveScreeningReview({
        principal,
        review: body.input as SaveScreeningReviewInput & Partial<LeaseProof>,
      });
      return Response.json({ success: true, data: mutation });
    }

    throw new Error("Invalid Screening workflow action.");
  } catch (error) {
    return leaseResponse(error)??routeErrorResponse(error);
  }
}
