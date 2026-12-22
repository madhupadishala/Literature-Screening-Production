import type { NextRequest } from "next/server";
import { routeErrorResponse } from "@/lib/api/route-error";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";
import { evidenceFolder } from "@/lib/literature/workflow/package-inventory";
import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { constants } from "node:fs";
import path from "path";

/**
 * ClinixAI Nexus Platform - Evidence Download Routing Endpoint
 * 
 * Securely streams files from the localized multi-tenant evidence store to the client UI.
 * Hardened against directory traversal attacks and fully compliant with Next.js asynchronous route parameters.
 * Extracts the file target type via URL search query parameters (e.g., ?fileType=xml).
 */

// Define the shape of valid files allowed out of the screening module evidence container
const ALLOWED_FILE_TYPES: Record<string, { fileName: string; contentType: string }> = {
  xml: { fileName: "pubmed.xml", contentType: "application/xml" },
  json: { fileName: "metadata.json", contentType: "application/json" },
  txt: { fileName: "abstract.txt", contentType: "text/plain" },
  manifest: { fileName: "evidence_manifest.json", contentType: "application/json" },
  hash: { fileName: "hash.json", contentType: "application/json" },
};

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ packageId: string }> }
): Promise<Response> {
  let principal;
  try {
    principal = await requireWorkspaceModulePermission(
      request, NEXUS_MODULES.LITERATURE, PERMISSIONS.SEARCH_EXPORT,
    );
  } catch (error) {
    return routeErrorResponse(error);
  }
  try {
    // 1. Await the asynchronous path parameters promise required by Next.js
    const { packageId } = await props.params;

    // 2. Extract the fileType configuration out of the URL search query parameters
    const fileType = request.nextUrl.searchParams.get("fileType") || "manifest";

    // 3. Validate requested parameters defensively
    if (!packageId) {
      return NextResponse.json(
        { error: "Bad Request: Missing packageId configuration parameter." },
        { status: 400 }
      );
    }

    const fileMeta = ALLOWED_FILE_TYPES[fileType.toLowerCase()];
    if (!Object.hasOwn(ALLOWED_FILE_TYPES, fileType.toLowerCase())) {
      return NextResponse.json(
        { error: `Forbidden: Unsupported or restricted file target type '${fileType}'.` },
        { status: 400 }
      );
    }

    const folder = await evidenceFolder(principal, packageId);
    if (!folder) return NextResponse.json({ success: false, error: "Package not found." }, { status: 404 });
    // Keep the trace rooted in evidence storage. The folder has already
    // matched the signed scope and an enumerated package directory.
    const targetFilePath = path.join(
      process.cwd(), "..", "evidence_store", principal.tenantKey, path.basename(folder), fileMeta.fileName,
    );
    const fileBuffer = await readFile(targetFilePath, { flag: constants.O_RDONLY | constants.O_NOFOLLOW });

    return new Response(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": fileMeta.contentType,
        "Content-Disposition": `attachment; filename="${packageId}_${fileMeta.fileName}"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });

  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return NextResponse.json({ error: "Package file not found." }, { status: 404 });
    }
    return NextResponse.json({ error: "Package file unavailable." }, { status: 503 });
  }
}
