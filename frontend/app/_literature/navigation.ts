import { PERMISSIONS, type Permission } from "@/lib/rbac/permissions";

type Access = { hasPermission: (key: Permission) => boolean; workspaceRole: string };
type Entry = { slug: string; label: string; visible: (access: Access) => boolean };

// Visibility only, after server verification of the selected Literature workspace.
const registry: Entry[] = [
  { slug: "dashboard", label: "Dashboard", visible: () => true },
  { slug: "product-hits", label: "Product Hits", visible: a => a.hasPermission(PERMISSIONS.HITS_SUBMIT) },
  { slug: "screening", label: "Screening", visible: a => a.hasPermission(PERMISSIONS.SCREENING_EXECUTE) },
  { slug: "medical-review", label: "Medical Review", visible: a => a.hasPermission(PERMISSIONS.MEDICAL_REVIEW) },
  { slug: "workspace-administration", label: "Workspace Administration",
    visible: a => a.workspaceRole === "WORKSPACE_ADMIN" },
];

export function destinations(base: string, access: Access, suffix = "") {
  return registry.filter(entry => entry.visible(access)).map(({ label, slug }) =>
    ({ label, slug, href: base + "/" + slug + suffix }));
}

export const groups = {
  "General Configuration": ["Workspace Settings", "Product Master", "Literature Search Configuration",
    "Workflow Configuration", "Business Calendar", "SLA Configuration"],
  Integrations: ["Literature Sources", "API and Integrations", "Connection Management", "AI Configuration"],
  "Access and Security": ["User Management", "Roles and Permissions", "Security Policies"],
  "Quality and Compliance": ["SOP Management", "Controlled Documents", "Training Records",
    "Deviations and CAPA", "Change Control", "Validation Records"],
  "Audit and Inspection": ["Audit Trail", "Record History", "Configuration History",
    "Electronic Signature Records", "Inspection Exports"],
};

export function pageMetadata(items: ReturnType<typeof destinations>, workspace: string) {
  const title = items.find(item => item.slug === workspace)?.label ?? "Access restricted";
  return { title: title + " | Literature Screening | Nexus PV" };
}
