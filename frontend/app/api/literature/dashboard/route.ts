import { type NextRequest } from "next/server";
import { routeErrorResponse } from "@/lib/api/route-error";
import { getPostgresPool } from "@/lib/database/postgres";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const principal = await requireWorkspaceModulePermission(request,NEXUS_MODULES.LITERATURE,PERMISSIONS.SEARCH_HISTORY_VIEW);
    // One statement provides a consistent snapshot. Child records are scoped
    // through their parent package and tenant, never a client-supplied selector.
    const result = await getPostgresPool().query<{snapshot:unknown}>(`
      WITH scoped AS (
        SELECT id,tenant_id,COALESCE(NULLIF(article_identity->>'title',''),package_key) AS title
        FROM literature_packages
        WHERE tenant_id=$1 AND workspace_id=$2 AND environment=$3
      ), records AS (
        SELECT p.id,p.title,w.workflow_state,s.id AS screening_id,
          s.result_payload->'result'->>'decision' AS ai_decision,
          r.final_decision,r.review_status
        FROM scoped p
        JOIN literature_workflow_state w ON w.package_id=p.id AND w.tenant_id=p.tenant_id
        LEFT JOIN LATERAL (
          SELECT id,result_payload FROM screening_results
          WHERE package_id=p.id AND tenant_id=p.tenant_id
          ORDER BY result_version DESC,created_at DESC,id DESC LIMIT 1
        ) s ON true
        LEFT JOIN screening_reviews r ON r.package_id=p.id AND r.tenant_id=p.tenant_id AND r.screening_result_id=s.id
      ), exceptions AS (
        SELECT 'disagreement' AS category,id,title,
          'Screening decision: AI '||ai_decision||' / human '||final_decision AS detail
        FROM records
        WHERE ai_decision IN ('INCLUDE','EXCLUDE','REVIEW')
          AND final_decision IN ('INCLUDE','EXCLUDE','REVIEW')
          AND ai_decision<>final_decision
        UNION ALL
        SELECT 'qcPending',id,title,
          CASE WHEN workflow_state='HITS_REVIEW' THEN 'Hits QC awaiting review' ELSE 'Screening QC awaiting review' END
        FROM records
        WHERE workflow_state='HITS_REVIEW'
          OR (workflow_state='SCREENING_REVIEW' AND screening_id IS NOT NULL AND COALESCE(review_status,'pending') IN ('pending','flagged'))
      ), ranked AS (
        SELECT *,row_number() OVER(PARTITION BY category ORDER BY id) AS rn FROM exceptions
      ), metrics AS (
        SELECT k.category,count(r.id)::int AS count,
          COALESCE(jsonb_agg(jsonb_build_object('id',r.id,'title',r.title,'detail',r.detail) ORDER BY r.rn)
            FILTER (WHERE r.rn<=100),'[]'::jsonb) AS items
        FROM (VALUES ('disagreement'),('qcPending')) k(category)
        LEFT JOIN ranked r ON r.category=k.category GROUP BY k.category
      )
      SELECT jsonb_build_object('asOf',statement_timestamp(),
        'categories',jsonb_object_agg(category,jsonb_build_object('count',count,'items',items))
          || '{"overdue":null,"qcFailed":null,"prioritySafety":null}'::jsonb) AS snapshot
      FROM metrics
    `,[principal.tenantId,principal.workspaceId,principal.environment]);
    return Response.json({success:true,data:result.rows[0].snapshot},{headers:{"Cache-Control":"no-store"}});
  } catch(error) {
    return routeErrorResponse(error);
  }
}
