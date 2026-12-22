import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { RequestPrincipal } from "@/lib/rbac/request-principal";

export async function readPackageJson(file: string): Promise<Record<string, unknown>> {
  try {
    const value = JSON.parse(await readFile(file, "utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("Invalid package document");
    }
    return value;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}

export async function scopedPackages(root: string, principal: RequestPrincipal) {
  if (!principal.workspaceId || !principal.environment) throw new Error("Missing workspace");
  const entries = await readdir(root, { withFileTypes: true });
  const packages = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const folder = path.join(root, entry.name);
    const metadata = await readPackageJson(path.join(folder, "metadata.json"));
    if ((metadata.tenant_id === principal.tenantId || metadata.tenant_id === principal.tenantKey)
        && metadata.workspace_id === principal.workspaceId && metadata.environment === principal.environment) {
      packages.push({ id: entry.name, folder, metadata });
    }
  }
  return packages;
}

export function evidencePackages(principal: RequestPrincipal) {
  const key = principal.tenantKey;
  if (!/^[a-zA-Z0-9_-]+$/.test(key)) throw new Error("Invalid tenant path");
  return scopedPackages(path.resolve(process.cwd(), "..", "evidence_store", key), principal);
}

export async function evidenceFolder(principal: RequestPrincipal, packageId: string) {
  const prefix = principal.tenantKey + "_";
  const raw = packageId.startsWith(prefix) ? packageId.slice(prefix.length) : packageId;
  if (!/^(PMID_)?[0-9]+$/.test(raw)) return undefined;
  const id = raw.startsWith("PMID_") ? raw : "PMID_" + raw;
  return (await evidencePackages(principal)).find(pkg => pkg.id === id)?.folder;
}

export async function screeningRows(principal: RequestPrincipal) {
  const rows = [];
  for (const { folder } of await evidencePackages(principal)) {
    const screening = await readPackageJson(path.join(folder, "screening_output.json"));
    if (!Array.isArray(screening.screening)) continue;
    const hits = await readPackageJson(path.join(folder, "hits_output.json"));
    const hit = Array.isArray(hits.hits) ? hits.hits[0] ?? {} : {};
    for (const row of screening.screening) rows.push({ hit, row });
  }
  return rows;
}
