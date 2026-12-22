import { type NextRequest } from "next/server";
import { getPostgresPool } from "@/lib/database/postgres";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";
import { routeErrorResponse } from "@/lib/api/route-error";
import {
  createConfigurationVersion,
  listConfigurationAudit,
  listConfigurationVersions,
} from "@/lib/configuration/repository";
import {
  CONFIGURATION_RESOURCE_TYPES,
  type ConfigurationResourceType,
} from "@/lib/configuration/types";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resourceTypeFrom(value: unknown): ConfigurationResourceType | null {
  const normalized = String(value || "").trim().toUpperCase();
  return CONFIGURATION_RESOURCE_TYPES.includes(
    normalized as ConfigurationResourceType,
  )
    ? (normalized as ConfigurationResourceType)
    : null;
}

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const principal = await requirePermission(
      request,
      PERMISSIONS.CONFIG_VIEW,
    );

    if (request.nextUrl.searchParams.get("view") === "workspace-history") {
      const scoped = await requireWorkspaceModulePermission(request,NEXUS_MODULES.LITERATURE,PERMISSIONS.CONFIG_VIEW);
      if(scoped.workspaceRole !== "WORKSPACE_ADMIN" || scoped.tenantId !== principal.tenantId || scoped.userId !== principal.userId)
        return Response.json({success:false,error:"Workspace administration required."},{status:403});
      // Tenant configuration versions have no workspace/environment columns.
      // Only expose versions demonstrably referenced by packages in this scope.
      // Metadata-only projection: arbitrary configuration payloads may contain secrets.
      const result = await getPostgresPool().query(
        `SELECT v.id,v.version_number AS "versionNumber",s.resource_type AS category,
          s.id AS scope,v.lifecycle_status AS status,v.created_by AS author,
          v.created_at AS timestamp,NULL::text AS "changeSummary",
          jsonb_build_object('versionLabel',v.version_label,'effectiveFrom',v.effective_from,
            'effectiveTo',v.effective_to,'contentSha256',v.content_sha256) AS snapshot
        FROM tenant_configuration_versions v
        JOIN tenant_configuration_sets s ON s.id=v.config_set_id AND s.tenant_id=v.tenant_id
        WHERE v.tenant_id=$1 AND EXISTS (
          SELECT 1 FROM package_configuration_snapshots ps
          JOIN literature_packages p ON p.id=ps.package_id AND p.tenant_id=ps.tenant_id
          WHERE p.tenant_id=$1 AND p.workspace_id=$2 AND p.environment=$3
            AND (v.id IN (ps.product_master_version_id,ps.literature_calendar_version_id,ps.outcome_template_version_id)
              OR ps.client_guideline_version_ids @> jsonb_build_array(v.id::text))
        )
        ORDER BY v.created_at DESC,v.id DESC`,
        [scoped.tenantId,scoped.workspaceId,scoped.environment]);
      return Response.json({success:true,data:{versions:result.rows,metadataOnly:true}},{headers:{"Cache-Control":"no-store"}});
    }
    const resourceType = resourceTypeFrom(
      request.nextUrl.searchParams.get("resourceType"),
    );

    const [versions, audit] = await Promise.all([
      listConfigurationVersions({
        principal,
        resourceType,
        limit: Number(request.nextUrl.searchParams.get("limit") || 100),
      }),
      principal.hasPermission(PERMISSIONS.AUDIT_VIEW)
        ? listConfigurationAudit({ principal, limit: 50 })
        : Promise.resolve([]),
    ]);

    return Response.json({
      success: true,
      data: {
        versions,
        audit,
        permissions: {
          upload: principal.hasPermission(PERMISSIONS.CONFIG_UPLOAD),
          create: principal.hasPermission(PERMISSIONS.CONFIG_CREATE),
          validate: principal.hasPermission(PERMISSIONS.CONFIG_VALIDATE),
          approve: principal.hasPermission(PERMISSIONS.CONFIG_APPROVE),
          activate: principal.hasPermission(PERMISSIONS.CONFIG_ACTIVATE),
          retire: principal.hasPermission(PERMISSIONS.CONFIG_RETIRE),
          manageSources: principal.hasPermission(PERMISSIONS.SOURCE_MANAGE),
        },
      },
    });
  } catch (error) {
    return routeErrorResponse(error);
  }
}

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const principal = await requirePermission(
      request,
      PERMISSIONS.CONFIG_CREATE,
    );

    const body = (await request.json()) as Record<string, unknown>;
    const resourceType = resourceTypeFrom(body.resourceType);

    if (!resourceType) {
      throw new Error("A valid configuration resourceType is required.");
    }

    const configKey = String(body.configKey || "").trim();
    const displayName = String(body.displayName || "").trim();
    const versionLabel = String(body.versionLabel || "").trim();

    if (!configKey || !displayName || !versionLabel) {
      throw new Error(
        "configKey, displayName, and versionLabel are required.",
      );
    }

    const version = await createConfigurationVersion({
      principal,
      resourceType,
      configKey,
      displayName,
      description: String(body.description || "").trim() || undefined,
      versionLabel,
      effectiveFrom: String(body.effectiveFrom || "").trim() || null,
      effectiveTo: String(body.effectiveTo || "").trim() || null,
      payload: body.payload ?? {},
      changeReason: String(body.changeReason || "").trim() || undefined,
    });

    return Response.json(
      {
        success: true,
        data: version,
      },
      { status: 201 },
    );
  } catch (error) {
    return routeErrorResponse(error);
  }
}
