import { type NextRequest } from "next/server";

import { routeErrorResponse } from "@/lib/api/route-error";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import { listHitsForReview } from "@/lib/literature/hits/hits-review-repository";
import type { HitsReviewStatus } from "@/lib/literature/hits/hits-review-types";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function reviewStatus(value: string | null): HitsReviewStatus | undefined {
  return value && ["pending", "approved", "dismissed", "flagged"].includes(value)
    ? (value as HitsReviewStatus)
    : undefined;
}

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const principal = await requireWorkspaceModulePermission(request, NEXUS_MODULES.LITERATURE, PERMISSIONS.SEARCH_HISTORY_VIEW);
    const rawLimit = Number(request.nextUrl.searchParams.get("limit") || 250);
    const rawOffset = Number(request.nextUrl.searchParams.get("offset") || 0);
    if (!Number.isSafeInteger(rawOffset) || rawOffset < 0) return Response.json({success:false,error:"Invalid offset."},{status:400});
    const limit = Math.max(1, Math.min(500, Number.isFinite(rawLimit) ? Math.trunc(rawLimit) : 250));
    const hits = await listHitsForReview({
      principal,
      status: reviewStatus(request.nextUrl.searchParams.get("status")),
      limit,
      offset: rawOffset,
    });

    return Response.json({
      success: true,
      data: { hits, count: hits.length, next: hits.length === limit ? rawOffset + limit : null,
        rows: hits.map(h => ({
          id: h.database_package_id, title: h.title, source: h.worklist_metadata.source || "Unknown",
          sid: h.worklist_metadata.sourceRecordId, pmid: /^\d+$/.test(h.pmid) ? h.pmid : undefined,
          doi: h.doi, journal: h.journal, authors: h.worklist_metadata.authors,
          year: /^\d{4}/.exec(h.publication_date)?.[0], abstract: h.worklist_metadata.abstract,
          url: h.worklist_metadata.url, product: h.product_name, matched: h.matched_term,
          owner: h.worklist_metadata.owner, mine: h.worklist_metadata.mine,
          version: h.result_version, restricted: true,
          qc: h.execution_failed ? "Processing failure" : h.review_status === "approved" ? "Completed" : h.review_status === "pending" ? "Pending" : undefined,
          stage: h.execution_failed ? "Exception" : h.workflow_state === "HITS_REVIEW" ? "Pending Hits QC" : undefined,
          clinicalMetadata: h,
        })),
      },
    });
  } catch (error) {
    return routeErrorResponse(error);
  }
}
