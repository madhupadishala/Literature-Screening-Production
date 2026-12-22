import type { NextRequest } from "next/server";
import { routeErrorResponse } from "@/lib/api/route-error";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";
import { evidencePackages, readPackageJson as readJson } from "@/lib/literature/workflow/package-inventory";
import path from "path";
import { NextResponse } from "next/server";
import { buildWorkflowSummary } from "@/lib/literature/mockWorkflows";
import type {
  SeriousnessCategory,
  WorkflowItem,
  WorkflowPriority,
  WorkflowStage,
  WorkflowStatus,
} from "@/lib/literature/types";

export const runtime = "nodejs";

type JsonObject = Record<string, unknown>;

function isJsonObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asText(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function firstRecord(value: unknown): JsonObject {
  return Array.isArray(value) && isJsonObject(value[0]) ? value[0] : {};
}

function stageFor(status: string): WorkflowStage {
  if (status.startsWith("HITS_")) return "HITS";
  if (status.startsWith("SCREENING_")) return "SCREENING";
  if (status === "INTAKE_INPUT_CREATED") return "INTAKE";
  return "HITS";
}

function statusFor(status: string): WorkflowStatus {
  if (status.endsWith("_RUNNING")) return "IN_PROGRESS";
  if (status === "INTAKE_INPUT_CREATED") return "COMPLETED";
  return "NOT_STARTED";
}

function seriousnessFor(value: unknown): SeriousnessCategory[] {
  if (value === "Death") return ["Death"];
  if (value === "Life-threatening") return ["Life-threatening"];
  if (value === "Serious") return ["Other medically important condition"];
  return value === "Non-serious" ? ["Non-serious"] : [];
}

function priorityFor(seriousness: SeriousnessCategory[]): WorkflowPriority {
  if (seriousness.includes("Death") || seriousness.includes("Life-threatening")) {
    return "CRITICAL";
  }

  if (seriousness.length && !seriousness.includes("Non-serious")) return "HIGH";
  return "MEDIUM";
}

async function buildWorkflowItem(
  packageRoot: string, packageId: string, metadata: JsonObject,
): Promise<WorkflowItem> {
  const workflowState = await readJson(path.join(packageRoot, "workflow_state.json"));
  const hitsOutput = await readJson(path.join(packageRoot, "hits_output.json"));
  const screeningOutput = await readJson(
    path.join(packageRoot, "screening_output.json"),
  );
  const latestHit = firstRecord(hitsOutput.hits);
  const latestScreening = firstRecord(screeningOutput.screening);
  const status = asText(workflowState.status, "NEW");
  const history = Array.isArray(workflowState.history)
    ? workflowState.history
    : [];
  const firstEvent = isJsonObject(history[0]) ? history[0] : {};
  const seriousness = seriousnessFor(latestScreening.seriousness);
  const updatedAt = asText(
    workflowState.updated_at,
    asText(metadata.retrieved_at_utc, new Date(0).toISOString()),
  );

  return {
    id: packageId,
    articleTitle: asText(metadata.title, packageId),
    source: asText(metadata.source, "Evidence package"),
    product: asText(
      latestHit.product_name,
      asText(latestScreening.company_suspect_drugs, "Not identified"),
    ),
    country: asText(
      latestHit.country_of_interest,
      asText(metadata.country, "Not identified"),
    ),
    stage: stageFor(status),
    status: statusFor(status),
    priority: priorityFor(seriousness),
    seriousness,
    assignedTo: "Unassigned",
    dueDate: updatedAt,
    createdAt: asText(firstEvent.timestamp, updatedAt),
    updatedAt,
    hasOverride: false,
    isExpedited: seriousness.some((item) => item !== "Non-serious"),
  };
}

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
    const packages = await evidencePackages(principal);
    const items = await Promise.all(packages.sort((a,b) => a.id.localeCompare(b.id))
      .map(pkg => buildWorkflowItem(pkg.folder, pkg.id, pkg.metadata)));
    return NextResponse.json({
      ok: true, module: "literature-screening", generatedAt: new Date().toISOString(),
      summary: buildWorkflowSummary(items), items,
    });
  } catch {
    return NextResponse.json({ ok: false, error: "Workflow inventory unavailable." }, { status: 503 });
  }
}
