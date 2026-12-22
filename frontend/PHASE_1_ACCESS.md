# Nexus PV access UI

The root page uses the same identity endpoint for staff and clients. The browser sends email and password to POST /api/auth/identity, then checks GET /api/auth/identity for the cookie-backed session and current memberships. Refresh begins with the same GET. DELETE signs out. Credentials and tokens are never saved in browser storage by the UI.

One membership is prechecked but requires Continue. Multiple memberships require an explicit choice. Without memberships the page offers administrator guidance and sign-out. Continue calls GET /api/nexus/context?tenantId=… and displays authorized environments or the no-workspace state. The choice is local to this page. Refresh returns to organization selection. Discovery neither creates nor clears a signed operational context. No production default is applied.

## Contracts still needed

- Platform administration. lib/rbac/guard.ts currently resolves a scoped principal before checking platform permissions. Define a server-authorized way to discover and enter platform administration for staff without an operational context, including audit requirements. Never infer this authority from an email domain or a tenant role.
- Permission restoration. POST /api/nexus/context returns effective permissions. GET /api/context/current returns enabled modules and a role without that permission list. Agree on a server-side contract for refreshing effective actions after reload or entitlement changes. Keep protected requests subject to live server checks.
- Next phase. Require explicit environment, workspace and module selection before context POST. Verify the resulting current context before opening any module. No dashboard routes are introduced here.

## Local verification

The separate loopback preview uses the workspace .verify Unix socket on port 55489 and clinixai_cleanup_test. Local lockout settings are five failed attempts and fifteen minutes for this preview only. Session secrets are process-local. Use a dedicated browser profile when switching between local instances because cookies on the same hostname can be shared across ports.

From frontend, run node_modules/.bin/tsc --noEmit --incremental false, npm run lint and npm run build. The existing node --import tsx tests/auth/local-context.mjs test verifies the local database directory before starting its rollback transaction. Do not run against non-test databases.
