import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(scriptDir, "..");
const projectRoot = path.resolve(frontendRoot, "..");

const checks = [];

function read(relativePath) {
  const absolutePath = path.join(projectRoot, relativePath);
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`Missing required file: ${relativePath}`);
  }
  return fs.readFileSync(absolutePath, "utf8");
}

function assertCheck(name, condition, detail = "") {
  checks.push({ name, passed: Boolean(condition), detail });
}

// Backend checks retained; retired UI layout checks intentionally removed.
const contextRoute = read("frontend/app/api/context/current/route.ts");
const permissions = read("frontend/lib/rbac/permissions.ts");
const requestPrincipal = read("frontend/lib/rbac/request-principal.ts");
assertCheck("Effective permissions enforced on server", contextRoute.includes("await resolveRequestPrincipal(request)") &&
  requestPrincipal.includes("tenant.hasPermission(permission) && access.effectivePermissions.includes(permission)"));
assertCheck("Context identifies tenant and workspace", ["tenantId: principal.tenantId", "tenantKey: principal.tenantKey", "workspaceName: workspace.displayName", "enabledModules"].every(field => contextRoute.includes(field)));
assertCheck("RBAC permissions registered", ["literature.review.view", "literature.review.medical", "intake.qc"].every(key => permissions.includes(key)));
assertCheck("Session required without bootstrap fallback", requestPrincipal.includes("await requireIdentitySession(request)") && !/ALLOW_LOCAL_BOOTSTRAP_PRINCIPAL|ClinixAI Investor Demonstration/.test(requestPrincipal));

const failed = checks.filter((check) => !check.passed);
for (const check of checks) {
  const icon = check.passed ? "PASS" : "FAIL";
  console.log(`${icon.padEnd(4)}  ${check.name}${check.detail ? ` — ${check.detail}` : ""}`);
}

console.log("\n============================================================");
console.log(
  failed.length === 0
    ? "CFC-1 BACKEND STATIC VERIFICATION PASSED"
    : `CFC-1 BACKEND STATIC VERIFICATION FAILED (${failed.length} check(s))`,
);
console.log("============================================================");

process.exit(failed.length === 0 ? 0 : 1);
