// Run with node --import tsx --test tests/auth/shell-navigation.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { destinations, pageMetadata } from "../../app/_literature/navigation.ts";

const member = { workspaceRole: "WORKSPACE_MEMBER", hasPermission: () => false };
test("a verified module member without additional permissions sees Dashboard only", () => {
  const items = destinations("/literature", member);
  assert.deepEqual(items.map(item => item.href), ["/literature/dashboard"]);
  assert.match(pageMetadata(items, "workspace-administration").title, /^Access restricted/);
});
test("workspace administration requires an explicit workspace role", () => {
  const items = destinations("/literature", { ...member, hasPermission: () => true });
  assert.deepEqual(items.map(item => item.label), ["Dashboard", "Product Hits", "Screening", "Medical Review"]);
  const admin = destinations("/literature", { ...member, workspaceRole: "WORKSPACE_ADMIN" });
  assert.deepEqual(admin.map(item => item.label), ["Dashboard", "Workspace Administration"]);
});
test("screening rights do not imply medical review or hit submission", () => {
  const items = destinations("/literature", { ...member, hasPermission: key => key === "literature.screening.execute" });
  assert.deepEqual(items.map(item => item.slug), ["dashboard", "screening"]);
});
