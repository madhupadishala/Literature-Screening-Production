# ClinixAI local cleanup completion report

20 December 2026 · Local synthetic verification only

**API-level functional testing can proceed with synthetic fixtures. Browser workflow testing is BLOCKED.** The current frontend builds 182 route handlers but contains no application page components. PostgreSQL verification is also BLOCKED. No development or production data was changed.

## 1. Previously completed work preserved

Read CLINIXAI_BACKEND_REPORT.md and audit/clinixai-local-qualification.json first. Preserved the existing product resolution, search builders, dependencies, vector checks, test assertions and service integrations. The earlier synthetic specialist results and live AG01 observations are historical evidence only. No AG01–AG27 implementation, configuration, dispatcher, prompt, guardrail or qualification harness was changed or qualified. No production access, deployment, remote push or credential changes occurred.

**PASSED** Local recovery. Git reported no repository here. The previous temporary archive matched the recorded SHA-256 beginning e28e2fd9. Before editing, I made a private, filtered 1,388-file archive covering source, SQL, selected manifests and documentation. It excludes environment files, generated dependencies, runtime stores and suspected secret-bearing files. It is a partial source snapshot. It does not back up the database.

Recovery files are in `/private/tmp/cleanup.h8VU4A/` and can expire.

| File | SHA-256 |
|---|---|
| baseline.tgz | `43be632caa33a90e23c1a36e3356de0b48619e16e0f03164ec34ed9b5503d534` |
| source-changes.bundle | `c80c4d11464ea6eb27465f2e5a3740a0c48d08dc03f4262d57a4619af414510d` |

I created separate local Git history only for the changed source set. The downloaded checkout remains without Git metadata. Bundle verification and whitespace checks passed. Clone the bundle into a new comparison directory. Revision 78d0f60 contains the original 21 edited modules, acbf067 adds migration 044 and cleanup, and e7e74a5 contains the final download fix. The auth fixture was filtered out, so the bundle contains its loader-only change as auth-loader.patch. Reverse application with git apply --check --reverse --unidiff-zero passed. Extract the archive separately and compare individual files before restoring.

## 2. New fixes implemented

- Registered migration 044 and added a rollback-only SQL test. No migration was applied to development.
- Scoped case loading, processor writes, review, query resolution and version creation to the selected tenant, workspace and environment. The main case joins also require matching intake and source scope.
- Prevented edits and repeat submission during review. QC must differ from both the draft creator and submitter. Medical approval also requires a different actor from QC. Finalization rechecks the recorded actors, current cycle and revision, medical approval state and open queries. Missing or ambiguous provenance fails closed. Finalization retains the existing separate permission. No additional fourth-person rule was imposed.
- Corrected medical comment status reporting, prevented post-approval narrative changes through comments and aligned narrative and finalization reasons with the database minimum of ten characters.
- Protected legacy inventory, screening, intake export, timeline and package download routes with the existing workspace guard. Only explicitly bound metadata is eligible. Unscoped historical files stay hidden. Missing inventory roots return 503, missing package history returns 404 and missing seriousness no longer implies non-serious. Download tracing is confined to evidence storage.
- Jobs used simulated completion, and search, notifications, reporting and package stores used fixtures. These endpoints now return 503 by default. Demo access requires the demo tenant, TRAINING, an authorized Literature principal and a matching CLINIXAI_DEMO_WORKSPACE_ID. Successful fixture responses carry demo=true. I did not enable this setting. Admin settings no longer seed a demo tenant on ordinary reads. The console POST returns 503 instead of reporting execution. Existing live Literature workflow routes remain separate.
- Repaired the Node 26 authentication test loader using the existing TypeScript compiler helper. No assertions were removed.

## 3. Files changed

All paths below are relative to frontend. Braces group paths with the same prefix. The root report is CLINIXAI_CLEANUP_COMPLETION_REPORT.md.

**Added**

- database/migrations/044_service_audit.sql
- lib/api/demo-access.ts
- lib/literature/workflow/package-inventory.ts
- tests/database/service-audit.sql
- tests/workflow/local-review.test.mjs

**Updated**

- lib/database/migration-registry.ts
- lib/safety/{case-processing/case-processing-service,case-review/case-review-service,common/case-version-service}.ts
- tests/auth/context-selection.test.mjs
- app/{workflow/list,screening/export-intake,test-console/run}/route.ts
- app/api/{admin/settings,jobs/status,notifications/list,reporting/dashboard,search/global}/route.ts
- app/api/packages/{action,audit,history,search}/route.ts
- app/api/screening/{list,export}/route.ts
- app/api/workflow/{list,timeline,package/[packageId]}/route.ts

## 4. Duplicate implementations consolidated

Shared package enumeration, JSON reading, screening row extraction, package lookup, fixture authorization and the three identical finalization input mappings. The auth tests reuse the existing compiler helper. Removed superseded imports. The two list endpoints retain their distinct storage roots and output shapes. The mockWorkflows summary helper calculates from supplied rows. Its sample records are not returned by the list endpoint.

No duplicate library files over 200 bytes were found by exact hash among the snapshotted frontend library files. No uncertain files were deleted. Legacy package actions, the two list URLs, the separate workflow service, scripts referencing absent pages, root debug utilities and alternate source trees may have external consumers. No mounted UI callers were available to confirm retirement. The migration runners discover numbered SQL files independently. The older registry still omits 043 and 091, whose required status needs confirmation.

## 5. Database and permission verification

**PASSED** Static comparison with the existing store. Migration 044 preserves the UUID, hash validation, JSON, timestamp and unique tenant/client/request replay key. The NOLOGIN group receives schema usage, insert access on the eight supplied columns and read access only to audit_id for the existing constant-select probe. It cannot supply created_at through this grant. Public table grants are revoked. A statement trigger rejects update, delete and truncate. The group is distinct from the owner. A dedicated runtime login and effective privileges still need independent verification.

**BLOCKED** PostgreSQL 16 initdb failed at shmget with Operation not permitted. Local socket access was denied, loopback readiness returned no response and the isolated socket was absent. No cached embedded PostgreSQL was available. A temporary package fetch failed with ENOTFOUND. No security restriction was bypassed. The isolated psql test could not connect. No SQL execution, runtime login provisioning, replay enforcement, trigger behavior or real workflow persistence is claimed. Existing development credentials and permissions remain unchanged.

## 6. Authentication and workflow results

**PASSED** 23 synthetic identity/context tests including tenant and workspace substitution, environment selection, revocation, logout, invalid sessions, outages and tenant configuration. The role matrix exercised 20 combinations of four case permissions and five workspace roles. MODULE_OPERATOR represents the author, MODULE_QC and MODULE_MEDICAL_REVIEWER have their respective review permissions, MODULE_VIEWER has none of the four and MODULE_MANAGER has all four. Tenant permission must also be granted. The test used simulated entitlement rows.

**PASSED** The real case service with simulated SQL responses completed QC return, resubmission, QC approval, medical return, another resubmission, separate approvals, preview and version-one finalization. It denied cross-scope requests, duplicate submission, self-review, QC acting as Medical Reviewer, early finalization and post-final submission. It rejected a historical same-actor approval pair. The existing policy covered all eight approval/open-query combinations. Filesystem fixtures covered missing and foreign scope. Twelve uncredentialed handler calls returned 401 and ten unavailable operations returned 503.

**BLOCKED** Separate authenticated browser sessions and real PostgreSQL transitions. **NOT TESTED** Concurrent decisions, real query creation/resolution, enabled demo mode, complete live file export and downstream client rendering.

## 7. Regression results

| Status | Execution evidence |
|---|---|
| PASSED | Python pytest tests/test_product_resolution.py, 2 passed using the existing temporary pytest installation |
| PASSED | Root npm run typecheck:lib and frontend tsc --noEmit --incremental false, exit 0 |
| PASSED | ESLint on changed TS and MJS files, exit 0 |
| PASSED | Frontend node --test tests/auth/context-selection.test.mjs tests/workflow/{local-review,review-gates,vector-scope}.test.mjs, 32 passed, 0 failed or skipped |
| PASSED | verify-cleanup-sprint5-intake.ts and verify-cleanup-sprint6-case-processing.ts, 15 scoped routes each. verify-nexus-sprint9.ts, npm run review:verify and scheduler verification also passed |
| PASSED | Isolated Next 16.3.8 npm run build with Turbopack, exit 0. All 182 route.ts paths matched the generated manifest. Earlier webpack build also passed after including the existing root imports. Builds omitted local environment files and used separate output directories |
| FAILED | node --import tsx scripts/verify-cleanup-sprint14-case-processing-ux.ts returned ENOENT for app/cases/[caseId]/case-workspace-client.tsx |
| BLOCKED | Isolated audit and real workflow SQL execution, as detailed above |
| NOT TESTED | Browser suites, production and external integrations, agent work and the general mock evaluation runner |

Initial failures resolved during cleanup included a timestamp type error, unsupported Node transform mode and missing parent imports in the first isolated build copy. The final default build cleared three broad filesystem tracing warnings. Temporary evidence includes py, all, lint, tsfinal, check3, build3.log and default2.log under the recovery directory.

## 8. Remaining blockers by severity

- **High · BLOCKED** The development role previously had broad audit privileges. Neither the migration nor a restricted login has been exercised against a database.
- **High · BLOCKED** Real separate-role database and browser workflows remain unverified. The expected page sources are absent.
- **Medium · NOT TESTED** Historical data needs explicit scope mapping. Anonymous, unbound and fixture-backed legacy callers may now receive 401, 403, 404, 503 or filtered results. Validate clients before shared use.
- **Medium · NOT TESTED** Existing manual versioning and legacy file workflows have separate contracts. Confirm external consumers, authorization and migration registry coverage before further consolidation.
- **Medium** Local recovery artifacts reside in temporary storage. Original upstream history is unavailable.

## 9. Exact next tasks

1. Retain the private archive and verified bundle in durable local storage. Recover the matching existing UI source and confirm the expected case page and route callers.
2. On a disposable local PostgreSQL 16 cluster create an empty clinixai_cleanup_test database. From frontend run `psql -X -h <private-local-socket-directory> -d clinixai_cleanup_test -f tests/database/service-audit.sql`. The test applies 044 twice, creates a temporary role within the transaction, checks health-probe access, column restrictions, insert and replay rejection, then rolls back. Separately verify trigger enforcement and effective grants with a dedicated non-owner login.
3. Rehearse the full schema on a separate clean local database. Seed two tenants, two workspaces, distinct author, QC, medical and finalizer accounts and a synthetic case. Exercise the authenticated submit-qc, reviews/qc, reviews/medical, query resolution and finalization routes. Verify database rows, rollback behavior, task ownership, immutable history and isolation after each step.
4. Re-run the missing case UX check and browser tests against the restored UI. Confirm handling of denied, unavailable and empty states, authorized evidence downloads and legacy metadata. Keep agent qualification separate.

## 10. Readiness for existing UI functional testing

**BLOCKED for end-to-end UI testing.** Scoped API contract and synthetic service checks passed. The successful Next build establishes route compilation only. No production, clinical, regulatory or release readiness conclusion follows.
