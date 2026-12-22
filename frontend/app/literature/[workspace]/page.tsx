import { createHash } from "node:crypto";
import { ProductHits } from "../../_literature/hits/ProductHits";
import { cache } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { NextRequest } from "next/server";
import { resolveRequestPrincipal, AuthorizationError } from "@/lib/rbac/request-principal";
import { IdentityAuthorizationError } from "@/lib/auth/identity-principal";
import { listAccessibleWorkspaces } from "@/lib/nexus/workspace-access-service";
import { WorkspaceState } from "@/components/ui/shell/Workspace";
import { Literature } from "../../_literature/Literature";
import { destinations, pageMetadata } from "../../_literature/navigation";

const selection = cache(async () => {
  const incoming = await headers();
  // Adapt the cookie-only server context to the existing request guard. No network request.
  const request = new NextRequest("https://localhost/literature", {
    headers: { cookie: incoming.get("cookie") ?? "" },
  });
  const principal = await resolveRequestPrincipal(request);
  if (principal.moduleKey !== "LITERATURE" || !principal.workspaceId) return null;
  const available = await listAccessibleWorkspaces(principal);
  const selected = available.find(item => item.workspaceId === principal.workspaceId);
  if (!selected?.modules.some(m => m.moduleKey === principal.moduleKey)) return null;
  const { tenantKey, environment, displayName, email, hasPermission } = principal;
  if (!tenantKey || !environment || !displayName || !email) return null;
  return {
    keyParts: [principal.userId, principal.tenantId, principal.workspaceId, environment],
    context: { organization: tenantKey, environment, name: displayName, email, role: selected.workspaceRole },
    items: destinations("/literature", { hasPermission, workspaceRole: selected.workspaceRole }),
  };
});

export async function generateMetadata({ params }: { params: Promise<{ workspace: string }> }) {
  const scope = await selection().catch(() => null);
  return pageMetadata(scope?.items ?? [], (await params).workspace);
}

export default async function Page({ params }: { params: Promise<{ workspace: string }> }) {
  const { workspace } = await params;
  let scope;
  try {
    scope = await selection();
  } catch (error) {
    if (!(error instanceof AuthorizationError || error instanceof IdentityAuthorizationError)) {
      return <main><WorkspaceState state="error">Unable to verify access. Reload to retry or{" "}
        <Link href="/">return to account access</Link>.</WorkspaceState></main>;
    }
  }
  if (scope) return <Literature context={scope.context} items={scope.items} workspace={workspace}
    hits={<ProductHits key={createHash("sha256").update(scope.keyParts.join(":")).digest("hex")}/>}/>;
  return <main><WorkspaceState state="restricted">An active Literature Screening workspace selection is required.{" "}
    <Link href="/">Return to account access</Link></WorkspaceState></main>;
}
