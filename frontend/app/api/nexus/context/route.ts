import { isIP } from "node:net";
import { type NextRequest, NextResponse } from "next/server";

import { IdentityAuthorizationError, requireIdentitySession, resolveTenantForIdentity } from "@/lib/auth/identity-principal";
import { routeErrorResponse } from "@/lib/api/route-error";
import { getPostgresPool } from "@/lib/database/postgres";
import { isNexusEnvironment, type NexusEnvironment } from "@/lib/nexus/entitlement-types";
import { NEXUS_ENVIRONMENTS } from "@/lib/nexus/entitlement-types";
import {
  createNexusContextToken,
  NEXUS_CONTEXT_COOKIE,
  NEXUS_CONTEXT_MAX_AGE_SECONDS,
} from "@/lib/nexus/context-token";
import { isNexusModuleKey } from "@/lib/nexus/modules";
import {
  evaluateWorkspaceModuleAccess,
  listAccessibleWorkspaces,
} from "@/lib/nexus/workspace-access-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

function normalizeEnvironment(value: string | null | undefined): NexusEnvironment | null {
  const normalized = value?.trim().toUpperCase();
  return normalized && isNexusEnvironment(normalized) ? normalized : null;
}

async function resolveSelectionTenant(
  request: NextRequest,
  session: Awaited<ReturnType<typeof requireIdentitySession>>,
  tenantId: string,
  environment: NexusEnvironment | null,
  workspaceId?: string,
  moduleKey?: string,
) {
  try {
    return await resolveTenantForIdentity({ session, tenantId });
  } catch (error) {
    if (error instanceof IdentityAuthorizationError && error.statusCode === 403) {
      // Unverified identifiers belong in details, never in authoritative scope columns.
      await auditDenial(request, session.userId, null, null, environment, moduleKey ?? null, {
        reason: "TENANT_MEMBERSHIP_DENIED", requestedTenantId: tenantId, requestedWorkspaceId: workspaceId,
      });
    }
    throw error;
  }
}

async function auditDenial(
  request: NextRequest, userId: string, tenantId: string | null, workspaceId: string | null,
  environment: NexusEnvironment | null, moduleKey: string | null, details: Record<string, unknown>,
) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  await getPostgresPool().query(
    `INSERT INTO audit_events (
       tenant_id, workspace_id, environment, module_key, actor_id,
       event_type, event_category, outcome, request_id, source_ip, details
     ) VALUES ($1,$2,$3,$4,$5,'WORKSPACE_CONTEXT_DENIED','SECURITY_RBAC','denied',$6,$7,$8::jsonb)`,
    [tenantId, workspaceId, environment, moduleKey, userId,
      request.headers.get("x-request-id")?.trim() || null, ip && isIP(ip) ? ip : null,
      JSON.stringify({ ...details, method: request.method })],
  ).catch(() => console.error("Failed to record workspace context denial."));
}

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const identity = await requireIdentitySession(request);
    const tenantId = request.nextUrl.searchParams.get("tenantId")?.trim();
    const requestedEnvironment = request.nextUrl.searchParams.get("environment");
    const environment = normalizeEnvironment(requestedEnvironment);
    if (requestedEnvironment !== null && !environment) {
      return Response.json({ success: false, error: "Invalid environment." }, { status: 400 });
    }

    if (!tenantId || !UUID_PATTERN.test(tenantId)) {
      return Response.json(
        { success: false, error: "A valid tenantId is required before requesting client workspaces." },
        { status: 400 },
      );
    }

    const tenant = await resolveSelectionTenant(request, identity, tenantId, environment);
    const environments = await Promise.all(NEXUS_ENVIRONMENTS.map(async candidate => {
      const available = await listAccessibleWorkspaces({
        tenantId: tenant.tenantId, userId: identity.userId, environment: candidate,
      });
      return { environment: candidate, workspaces: available.filter(workspace => workspace.modules.length > 0) };
    }));
    const authorized = environments.filter(item => item.workspaces.length > 0);
    const workspaces = environment ? authorized.find(item => item.environment === environment)?.workspaces ?? [] : [];

    return Response.json({
      success: true,
      data: {
        tenant: { id: tenant.tenantId, key: tenant.tenantKey },
        environment,
        environments: authorized,
        workspaces,
        next: "SELECT_WORKSPACE_AND_MODULE",
      },
    });
  } catch (error) {
    return routeErrorResponse(error);
  }
}

type SelectContextBody = {
  tenantId?: string;
  workspaceId?: string;
  environment?: string;
  moduleKey?: string;
  reason?: string;
};

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const identity = await requireIdentitySession(request);
    let body: SelectContextBody;
    try {
      body = (await request.json()) as SelectContextBody;
    } catch {
      return Response.json({ success: false, error: "Invalid JSON request body." }, { status: 400 });
    }

    if (
      !body ||
      (body.tenantId !== undefined && typeof body.tenantId !== "string") ||
      (body.workspaceId !== undefined && typeof body.workspaceId !== "string") ||
      (body.environment !== undefined && typeof body.environment !== "string") ||
      (body.moduleKey !== undefined && typeof body.moduleKey !== "string") ||
      (body.reason !== undefined && typeof body.reason !== "string")
    ) {
      return Response.json(
        { success: false, error: "Context selector fields must be strings." },
        { status: 400 },
      );
    }

    const tenantId = body.tenantId?.trim();
    const workspaceId = body.workspaceId?.trim();
    const environment = normalizeEnvironment(body.environment);
    const moduleKey = body.moduleKey?.trim().toUpperCase();

    if (
      !tenantId ||
      !workspaceId ||
      !UUID_PATTERN.test(tenantId) ||
      !UUID_PATTERN.test(workspaceId) ||
      !environment ||
      !moduleKey ||
      !isNexusModuleKey(moduleKey)
    ) {
      return Response.json(
        {
          success: false,
          error: "tenantId, workspaceId, a valid environment and moduleKey are required.",
        },
        { status: 400 },
      );
    }

    const tenant = await resolveSelectionTenant(request, identity, tenantId, environment, workspaceId, moduleKey);
    const access = await evaluateWorkspaceModuleAccess({
      tenantId: tenant.tenantId,
      userId: identity.userId,
      workspaceId,
      environment,
      moduleKey,
    });

    if (!access.allowed) {
      await auditDenial(request, identity.userId, tenant.tenantId,
        access.reason === "WORKSPACE_NOT_FOUND" ? null : workspaceId,
        environment, moduleKey, { reason: access.reason, requestedWorkspaceId: workspaceId });

      return Response.json(
        { success: false, error: `Workspace/module access denied: ${access.reason}` },
        { status: 403 },
      );
    }

    const token = createNexusContextToken({
      sessionId: identity.sessionId,
      userId: identity.userId,
      tenantId: tenant.tenantId,
      workspaceId,
      environment,
      moduleKey,
      sessionExpiresAt: identity.expiresAt,
    });

    const reason = body.reason?.trim() || "User selected an authorized Nexus workspace context.";

    await getPostgresPool().query(
      `INSERT INTO nexus_workspace_access_history (
         tenant_id, workspace_id, target_user_id, environment, module_key,
         change_type, new_state, changed_by, change_reason
       ) VALUES ($1,$2,$3,$4,$5,'WORKSPACE_CONTEXT_SELECTED',$6::jsonb,$3,$7)`,
      [
        tenant.tenantId,
        workspaceId,
        identity.userId,
        environment,
        moduleKey,
        JSON.stringify({
          workspaceKey: access.workspaceKey,
          workspaceRole: access.workspaceRole,
          moduleRoles: access.moduleRoles,
          identitySessionId: identity.sessionId,
        }),
        reason.length >= 10 ? reason : "Authorized workspace context selection.",
      ],
    );

    const response = NextResponse.json({
      success: true,
      data: {
        tenantId: tenant.tenantId,
        tenantKey: tenant.tenantKey,
        workspaceId,
        workspaceKey: access.workspaceKey,
        environment,
        moduleKey,
        workspaceRole: access.workspaceRole,
        moduleRoles: access.moduleRoles,
        permissions: access.effectivePermissions.filter(permission => tenant.hasPermission(permission)),
      },
    });

    response.cookies.set(NEXUS_CONTEXT_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: NEXUS_CONTEXT_MAX_AGE_SECONDS,
    });

    return response;
  } catch (error) {
    return routeErrorResponse(error);
  }
}

export async function DELETE(): Promise<Response> {
  const response = NextResponse.json({ success: true, cleared: true });
  response.cookies.set(NEXUS_CONTEXT_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return response;
}
