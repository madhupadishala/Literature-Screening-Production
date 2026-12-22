# ClinixAI actual change audit

**Scope** · Immediately preceding local cleanup, 20 December 2026, Asia/Kolkata. This retrospective uses read-only inspection and the recorded execution. No tests were rerun. No application, Git, database or previous report changes were made for this audit.

## 1. Executive summary

**The cleanup improved API safeguards and local test coverage. It did not establish database enforcement or browser readiness.** The request covered source recovery, an append-only audit migration, conservative consolidation, human review permissions, isolated PostgreSQL transitions, UI connectivity and regression evidence. Agent engineering, production access and UI redesign were excluded.

- **Delivered** — 22 modified source or test files, five new source or test files and one new completion report. The work added scope checks, independent QC and medical approval checks, guarded fixture-backed routes, shared package reading, migration 044, a database smoke script and five new Node tests. No project file move or deletion was identified.
- **Measured** — The auth test file initially failed to load on Node 26. After a loader-only edit, its 23 tests passed. The final combined Node run passed 32 tests including those 23. Two Python tests passed. The new checks exercised 20 role-permission combinations, 12 unauthenticated calls returning 401 and 10 unavailable operations returning 503. The isolated default build listed all 182 source routes. Three filesystem tracing warnings in the first default build disappeared in the final log. There is no comparable pre-cleanup end-to-end test count or demonstrated performance improvement.
- **Incomplete** — No database migration, permission change, real SQL workflow transition or browser session was verified. The case UX check failed on a missing client file. The checkout contains API handlers but no application page source. Demo-backed endpoints now refuse ordinary requests, which changes compatibility. Positive live client behavior remains unverified.
- **Recovery** — The project root has no Git history. A separate temporary repository has one reconstructed baseline and two cleanup commits. No push appears in the execution. The earlier agent and development-database results belong to a different run.

### Evidence boundaries

`D` below means `/private/tmp/cleanup.h8VU4A`. The execution transcript supplies commands, process exits and some errors absent from disk. The prior report is `CLINIXAI_CLEANUP_COMPLETION_REPORT.md`. Earlier context comes from `CLINIXAI_BACKEND_REPORT.md` and `audit/clinixai-local-qualification.json`. The latter records synthetic specialist work only. Evidence logs and recovery artifacts in temporary storage may expire.

## 2. Actual changes by file

Paths are project-root relative. F01–F26 use Git’s baseline-to-final numstat in the recovery repository. F27 uses the saved loader patch. F28 uses the 108-line file and its recorded creation. The recovery diff contains **+704 / −486** across 26 frontend files. Including the auth edit gives **+708 / −489** across 27 source and test files. With the previous report the documented project total is **+816 / −489**. The baseline import and the temporary patch file are excluded from these project totals.

| ID | Change | Exact path | Lines | Previous behavior | Change, reason and impact |
|---|---|---|---:|---|---|
| F01 | Modified | `frontend/app/api/admin/settings/route.ts` | +9 / −5 | Seeded demo configuration during ordinary reads.|Limits seeding to the selected demo training workspace and labels demo responses. Missing or ineligible configuration returns 503. |
| F02 | Modified | `frontend/app/api/jobs/status/route.ts` | +10 / −3 | Caller selected a tenant for simulated jobs and completion.|Guards GET and POST separately and uses the principal’s tenant. Simulated jobs require demo access. |
| F03 | Modified | `frontend/app/api/notifications/list/route.ts` | +7 / −3 | Caller supplied tenant and user for seeded events.|Uses the authenticated tenant and user to limit fixture visibility. |
| F04 | Modified | `frontend/app/api/packages/action/route.ts` | +5 / −4 | Existing permission check still accepted the submitted environment or defaulted to PROD.|Requires demo action permission and uses the selected environment to prevent misleading writes. |
| F05 | Modified | `frontend/app/api/packages/audit/route.ts` | +5 / −0 | Exposed in-memory audit by package ID.|Requires demo view access and labels fixture history. |
| F06 | Modified | `frontend/app/api/packages/history/route.ts` | +6 / −1 | Tenant parameter fell back to the demo tenant.|Uses the guarded tenant for lookup and flags fixture results. |
| F07 | Modified | `frontend/app/api/packages/search/route.ts` | +6 / −1 | Search trusted tenant selection with a demo fallback.|Restricts searches to the approved demo context and labels results. |
| F08 | Modified | `frontend/app/api/reporting/dashboard/route.ts` | +6 / −3 | Generated demo metrics for a requested tenant.|Restricts seeded summaries to demo access and identifies them. |
| F09 | Modified | `frontend/app/api/screening/export/route.ts` | +23 / −32 | Independently scanned demo screening files and assembled CSV.|Requires search export permission and shares scoped rows. Keeps CSV projection and reports unavailable export. |
| F10 | Modified | `frontend/app/api/screening/list/route.ts` | +18 / −64 | Repeated the demo scan and could return an empty success on missing storage.|Requires review view access and shares scoped rows. Storage failure returns 503. |
| F11 | Modified | `frontend/app/api/search/global/route.ts` | +6 / −1 | Seeded search using the request body tenant.|Overrides tenant with the authorized demo identity and labels responses. |
| F12 | Modified | `frontend/app/api/workflow/list/route.ts` | +27 / −48 | Read a fixed demo evidence root, swallowed read errors and defaulted unknown seriousness to non-serious.|Requires history permission, filters package metadata and returns 503 on inventory failure. Unknown seriousness yields an empty list. |
| F13 | Modified | `frontend/app/api/workflow/package/[packageId]/route.ts` | +30 / −47 | Derived tenant and path from caller text and read the selected file synchronously.|Checks export permission, bound folder and allowed file type. Final revision uses a rooted asynchronous read with O_NOFOLLOW. Missing files return 404 and other read failures 503. |
| F14 | Modified | `frontend/app/api/workflow/timeline/route.ts` | +25 / −74 | Inferred tenant from the package token and invented pending or completed history.|Checks scope, reports missing history with 404 and uses empty history or UNKNOWN for missing manifest fields. |
| F15 | Modified | `frontend/app/screening/export-intake/route.ts` | +20 / −26 | Read intake rows from an unguarded demo directory.|Requires intake download permission and reads scoped folders. Unavailable storage returns 503. |
| F16 | Modified | `frontend/app/test-console/run/route.ts` | +6 / −11 | GET and POST both claimed the endpoint was active.|GET declares execution unavailable. POST returns 503 to prevent implying a test ran. |
| F17 | Modified | `frontend/app/workflow/list/route.ts` | +27 / −42 | Read all local package folders, using fallback tenant and time values.|Requires history permission and scoped metadata. Keeps the packages envelope and sorting, uses an epoch fallback and reports missing storage. |
| F18 | Added | `frontend/database/migrations/044_service_audit.sql` | +44 / −0 | Only a pre-existing standalone development SQL prerequisite covered this table.|Adds numbered audit DDL, restricted grants and a mutation trigger for future installation. No live grant changed. |
| F19 | Added | `frontend/lib/api/demo-access.ts` | +25 / −0 | No common authorization boundary for these process-wide stores.|Centralizes opt-in training workspace, tenant and permission checks. Without configuration these endpoints return 503. |
| F20 | Modified | `frontend/lib/database/migration-registry.ts` | +1 / −0 | Required list ended at 042.|Registers 044 as required. File-discovering runners already scan numbered SQL. |
| F21 | Added | `frontend/lib/literature/workflow/package-inventory.ts` | +59 / −0 | Each legacy route enumerated folders or parsed identifiers independently.|Shares JSON reading, scoped metadata filters, numeric PMID lookup and screening row assembly. Unbound packages disappear from these views. |
| F22 | Modified | `frontend/lib/safety/case-processing/case-processing-service.ts` | +16 / −8 | Case lookup used tenant and ID. Edits could occur during active review.|Checks workspace and environment across case, intake and source. Blocks processor edits in active review and checks the case before suggestion review. |
| F23 | Modified | `frontend/lib/safety/case-review/case-review-service.ts` | +122 / −111 | Stage and approval counts lacked actor independence and three paths repeated evaluation mapping.|Adds scoped locking and actor checks, rejects duplicate submission and post-approval narrative changes, corrects comment status and reason lengths, checks query resolution scope and centralizes evaluation. |
| F24 | Modified | `frontend/lib/safety/common/case-version-service.ts` | +2 / −2 | Version creation locked the case by tenant and case ID.|Adds workspace and environment predicates to the lock before creating a version. |
| F25 | Added | `frontend/tests/database/service-audit.sql` | +38 / −0 | No isolated audit smoke script for 044.|Adds guarded transaction, repeat migration, test role, privilege checks, insert, replay rejection and rollback. Execution blocked. |
| F26 | Added | `frontend/tests/workflow/local-review.test.mjs` | +161 / −0 | No equivalent combined non-agent service regression in the baseline.|Adds five tests covering permissions, filesystem scope, simulated case transitions, unavailable routes and missing identity. |
| F27 | Modified | `frontend/tests/auth/context-selection.test.mjs` | +4 / −3 | Used Node transform mode rejected by the installed runtime. | Imports the existing compiler helper and removes obsolete loader imports. Preserves test assertions. |
| F28 | Added | `CLINIXAI_CLEANUP_COMPLETION_REPORT.md` | +108 / −0 | No cleanup completion record at that path. | Documents the prior run and limitations. No runtime effect. |

**Attribution limits.** All 1,388 archived entries remain present. Exactly 21 differ and match the recovery baseline’s edited paths. All 21 original blobs match the pre-edit archive, and all 26 final frontend blobs match the current checkout. F27 was filtered from the archive. Its zero-context patch was reconstructed from the loader edits, so an independent full original-file comparison is unavailable. The previous execution records creation of F18, F19, F21, F25 and F26, the five frontend additions in Git. No source rename or deletion appears in the transcript or recovery diff. The archive cannot establish the state of every excluded path. Temporary build copies were removed after the prior run.

## 3. Git and commit status

**Project checkout** — `git status` and `git log` report no Git repository. No project-root initialization or commits occurred. Staged, unstaged, untracked and branch status are unavailable here. Treating the entire checkout as Git-untracked or claiming a clean project tree would be misleading.

**Recovery repository** — The previous run initialized `D/history` on branch `local-cleanup` using `D/version.py`. It imported selected original files after editing had begun. The timestamp of this baseline is the import time. Author and committer times agree. The file IDs below map exactly to §2.

| Role and full hash | Time on 2026-12-20, UTC+05:30 | Exact commit subject | Included files and commit diff |
|---|---|---|---|
| Baseline `78d0f60a85663c000064744cd810aee70296c8aa` | 18:32:48 | Pre-cleanup source for changed modules | Original F01–F17, F20 and F22–F24. 21 files, +4,161 / −0. These lines were already present. |
| Cleanup `acbf067b3a807888e9bc2a08d622996ef73b6f2c` | 18:32:48 | Add audit migration, scope package and case flows, enforce independent review and test local contracts | F01–F26 plus recovery-only `auth-loader.patch` for F27. 27 files, +705 / −468. F13 at this step was +19 / −29. |
| Cleanup `e7e74a5ea2119fd9c70f13bbc171ce6cc1418935` | 18:33:44 | Limit file tracing to authorized evidence storage | F13 only, +12 / −19 relative to the preceding commit. |

The recovery repository has **zero staged, zero unstaged and zero untracked files** at inspection, with no configured remote. Its two-commit net diff is +716 / −486 including the 12-line patch artifact. F27 itself and F28 are outside this Git history. No GitHub push was recorded. Remote activity outside the available execution record is unverified.

### Recovery evidence

Recomputed SHA-256 values follow. The earlier archive belongs to the previous backend work. The cleanup snapshot excludes dependencies, hidden directories, runtime data, most JSON and files matching sensitive-content filters. It is neither a complete checkout nor a database backup.

| Location | Scope | SHA-256 |
|---|---|---|
| `/private/tmp/clinix.3d2lls/source.tgz` | Earlier archive, 2,662 tar members including metadata | `e28e2fd9fb518129e1fa4ac359f4d1379005b022d1f76c41e35362e9eb0fc04e` |
| `D/baseline.tgz` | Filtered pre-edit source, 1,388 entries | `43be632caa33a90e23c1a36e3356de0b48619e16e0f03164ec34ed9b5503d534` |
| `D/cleanup.bundle` | Intermediate branch through acbf067 | `46cf8ba497cbd9bbc73d4cecbd0a0fd31fb9899c608bfd9a490fc81c233100cf` |
| `D/source-changes.bundle` | Final branch through e7e74a5 | `c80c4d11464ea6eb27465f2e5a3740a0c48d08dc03f4262d57a4619af414510d` |

The prior transcript records successful bundle verification, a reverse applicability check of the loader patch and a Git whitespace check. This audit inspected the bundle heads. These commits cannot recover the entire application.

## 4. Backend and database

**Implemented in source.** The backend changes were Next.js server handlers and TypeScript services, plus SQL. No Python backend source change appears in the evidence. Case scope now includes tenant, workspace and environment on the locked case, intake and source joins. Version creation checks scope at lock time. Review decisions look up the current draft creator, submitting actor, QC and medical actors. Missing or ambiguous provenance blocks approval. QC cannot be the creator or submitter. Medical cannot be either of those actors or the QC approver. Finalization rechecks those relationships, current revision and cycle, medical approval state and open queries. The finalizer must have the existing permission. There is no new requirement that the finalizer be a fourth distinct person.

**Migration created, zero applications recorded.** F18 creates `public.pv_agent_service_audit` if absent, with UUID primary key, checked hash, JSONB output, database timestamp and uniqueness on tenant, client and request. The prior backend run had already created a development table using a separate prerequisite. The cleanup did not create that development table. F20 registers 044. File-based migration discovery already existed.

The SQL creates or checks `clinixai_audit_writer` as a non-login group, rejects specified privileged or owner configurations, revokes table grants from PUBLIC and that group, grants schema usage, insert on eight supplied columns and select on audit_id for the store probe. The statement trigger is intended to reject UPDATE, DELETE and TRUNCATE. The group grant excludes output reads and caller-supplied timestamps. No separate login was provisioned, existing effective grants were not measured and the service identity was not switched. The SQL does not revoke every other role’s privileges. CREATE TABLE IF NOT EXISTS does not validate all existing column definitions or constraints.

**Why verification stopped.** The following were previous-run commands. Here `$D` denotes the temporary directory above. The initialization log ends during bootstrap. The specific shared-memory and socket errors come from the execution transcript.

| Prior attempt | Recorded result and consequence |
|---|---|
| `initdb -D $D/db -A trust` followed conditionally by `pg_ctl` | PostgreSQL failed at `shmget` with “Operation not permitted” and removed the incomplete cluster. The conditional server start never ran. |
| `psql -X -w -h /tmp -d postgres -Atc 'select version()'` | Socket /tmp/.s.PGSQL.5432 denied with “Operation not permitted”. The query did not run. |
| `pg_isready -h 127.0.0.1` | No response on 5432. This does not prove the server was down. |
| `npm cache ls` and local filesystem search for PGlite, then `npm install --prefix "$D" --ignore-scripts --no-audit --no-fund --fetch-retries=0 @electric-sql/pglite` | No usable local copy was found. Name resolution failed with ENOTFOUND in D/npm. |
| From frontend, `psql -X -w -h "$D" -d clinixai_cleanup_test -f tests/database/service-audit.sql` | No such socket at $D/.s.PGSQL.5432. No statements executed. |

F25 would apply the migration twice in a rollback-only transaction, set a test role, inspect privileges and exercise insert and replay rejection. It does not directly attempt prohibited mutations or authenticate a real runtime login. Real audit behavior and real case transitions remain **BLOCKED**. There is no evidence of a development data change.

## 5. Cleanup findings

- **Consolidated** — F21 replaces repeated folder enumeration, package lookup and screening file parsing. F09 and F10 retain distinct CSV and JSON projections. F12 and F17 retain separate storage roots and response envelopes. F19 centralizes demo authorization. F23 replaces three repeated finalization input mappings with one evaluator. F27 reuses the existing TypeScript compiler helper.
- **Removed locally** — Superseded read loops, unused imports, permissive demo fallbacks on changed paths and invented timeline entries. No complete abandoned module, duplicated route file or application directory was removed. The previous hash scan was limited to included frontend library files over 200 bytes. It found no exact duplicate groups there. It cannot establish that all obsolete dependencies were eliminated.
- **Imports and test infrastructure** — The auth loader used an unsupported Node transform mode. F27 fixes this. The first isolated build lacked root imports. Restoring those paths in the build copy resolved TS2307 without editing native handlers or adapters. The earlier product resolver, shared builder and agent import repairs predate this cleanup.
- **Mock behavior** — Simulated job completion, seeded notifications, analytics, global search and in-memory package operations still exist. The changed routes require a configured CLINIXAI_DEMO_WORKSPACE_ID, demo-tenant, TRAINING and authorized module access. Demo successes are labeled. The console POST has no execution backend. Admin settings seed only in the selected demo context. The imported mockWorkflows summary computes over supplied items. No use of its example rows was established in the list handler.
- **Remaining debt** — Legacy list consumers and the separate Literature workflow service could not be reconciled with a mounted client. Existing list defaults include Unassigned, due date derived from updated time and a false override flag. Treat them as presentation defaults. File scope depends on explicit metadata. Old unbound packages disappear. The registry omits 043 and 091 despite file-based discovery. The disabled vector-index route file, alternate trees and debug utilities have no established safe deletion path. Full dependency reachability, authenticated exports, demo opt-in and other service outages remain unverified.

## 6. Frontend and missing UI source

**The failed check tried to open `frontend/app/cases/[caseId]/case-workspace-client.tsx` at line 5 of `frontend/scripts/verify-cleanup-sprint14-case-processing-ux.ts`.** The process exited with ENOENT before its UX assertions. That was a source-file check. No browser failure was observed because no browser suite ran.

Read-only inspection found 182 active route.ts files and `frontend/app/api/knowledge/vector-index/route.ts.disabled` in frontend/app. There was no rendered application page there or frontend TSX/JSX source outside dependencies and generated output. The root components folder contains only .gitkeep. The pre-existing local .next manifest shows framework error and not-found pages only among page entries. That older cache is separate from the isolated builds.

**What exists.** API handlers, workspace context contracts in `frontend/lib/nexus/workspace-context-contract.ts`, styles and component expectations in verification scripts, and browser test specifications under `frontend/tests/ui/` provide integration evidence. Context contract validation and selected handler responses ran in Node. No functioning visual component, application shell, navigation, login screen or case workspace was demonstrated. Build-time static generation counts do not establish rendered screens.

**When the gap arose.** Both available pre-cleanup archives contain zero TSX entries. The cleanup archive explicitly selected TSX subject to filters. All captured entries still exist. The cleanup execution also found no page.tsx and no recorded operation removed these UI paths. This strongly supports a pre-existing gap. Filtered snapshots and missing original history cannot establish when every path disappeared or whether all belonged to this release.

### Missing paths with explicit local references

The audit found 40 absent TSX or CSS paths in quoted path references under `frontend/scripts/`. Each row gives one referring script. Only the case workspace file above caused the recorded failure. References in rollback scripts describe historical candidates. This inventory is not a requirement to recreate all files or proof of a complete dependency list.

| Missing project path | Example script under frontend/scripts |
|---|---|
| `frontend/app/admin/configuration/page.tsx` | `verify-sprint7.mjs` |
| `frontend/app/admin/page.tsx` | `verify-cfc1.mjs` |
| `frontend/app/cases/[caseId]/case-workspace-client.tsx` | `verify-nexus-sprint8.ts` |
| `frontend/app/cases/page.tsx` | `verify-cleanup-sprint11-product-design.ts` |
| `frontend/app/design-tokens.css` | `count-ui-debt.mjs` |
| `frontend/app/globals.css` | `rollback-cfc1.ps1` |
| `frontend/app/hits/page.tsx` | `verify-cfc1.mjs` |
| `frontend/app/intake/[intakeId]/disposition/disposition-client.tsx` | `verify-nexus-sprint7.ts` |
| `frontend/app/intake/[intakeId]/duplicate-review/duplicate-review-client.tsx` | `verify-nexus-sprint6.ts` |
| `frontend/app/intake/[intakeId]/triage/triage-client.tsx` | `verify-nexus-sprint5.ts` |
| `frontend/app/intake/duplicate-check/page.tsx` | `verify-cleanup-sprint13-intake-ux.ts` |
| `frontend/app/intake/medical-review/page.tsx` | `verify-cleanup-sprint13-intake-ux.ts` |
| `frontend/app/intake/page.tsx` | `verify-nexus-sprint4.ts` |
| `frontend/app/intake/triage/page.tsx` | `verify-cleanup-sprint13-intake-ux.ts` |
| `frontend/app/layout.tsx` | `rollback-cfc1.ps1` |
| `frontend/app/literature-search/page.tsx` | `verify-cfc1.mjs` |
| `frontend/app/literature/admin/page.tsx` | `verify-cleanup-sprint12-literature-ux.ts` |
| `frontend/app/literature/dashboard/page.tsx` | `verify-cleanup-sprint12-literature-ux.ts` |
| `frontend/app/page.tsx` | `verify-cfc1.mjs` |
| `frontend/app/reports/page.tsx` | `verify-cfc1.mjs` |
| `frontend/app/review/page.tsx` | `verify-cleanup-sprint12-literature-ux.ts` |
| `frontend/app/screening/page.tsx` | `verify-cfc1.mjs` |
| `frontend/app/submissions/page.tsx` | `verify-cleanup-sprint11-product-design.ts` |
| `frontend/app/workflow/[packageId]/page.tsx` | `verify-cfc1.mjs` |
| `frontend/app/workflow/page.tsx` | `verify-cfc1.mjs` |
| `frontend/components/InvestorDemoHeader.tsx` | `rollback-cfc1.ps1` |
| `frontend/components/ModuleSubNavigation.tsx` | `verify-product-design-guardian.ts` |
| `frontend/components/Navigation.tsx` | `verify-cfc1.mjs` |
| `frontend/components/SessionTimeoutGuard.tsx` | `rollback-cfc1.ps1` |
| `frontend/components/TenantSwitcher.tsx` | `verify-cfc1.mjs` |
| `frontend/components/TopBar.tsx` | `verify-cfc1.mjs` |
| `frontend/components/WorkspaceHeader.tsx` | `verify-cfc1.mjs` |
| `frontend/components/enterprise/ApplicationShell.tsx` | `verify-cleanup-sprint11-product-design.ts` |
| `frontend/components/enterprise/OperationalState.tsx` | `verify-cleanup-sprint11-product-design.ts` |
| `frontend/components/intake/IntakeOperationalQueue.tsx` | `verify-cleanup-sprint13-intake-ux.ts` |
| `frontend/components/layout/Navigation.tsx` | `rollback-cfc1.ps1` |
| `frontend/components/layout/TopBar.tsx` | `rollback-cfc1.ps1` |
| `frontend/components/workspace/Module.tsx` | `rollback-cfc1.ps1` |
| `frontend/components/workspace/StatusStrip.tsx` | `rollback-cfc1.ps1` |
| `frontend/lib/session.tsx` | `rollback-cfc1.ps1` |

## 7. Test execution evidence

All results below belong to the prior run. Commands are shown without output redirection. Unless indicated, the working directory was frontend. Repeated executions overlap and are not added together. The small standalone verifiers are separate from the Node test count.

| Command or recorded action | Status | Result and evidence |
|---|---|---|
| Root `PYTHONPATH=/private/tmp/clinix.3d2lls/testdeps .venv/bin/python -B -m pytest -p no:cacheprovider -q tests/test_product_resolution.py` | COMPLETED | 2 passed in 0.02 seconds, D/py. Product catalog and query behavior only. |
| Root `npm run typecheck:lib` | COMPLETED | Exit 0 recorded in transcript. D/root shows the TypeScript invocation. |
| `node_modules/.bin/tsc --noEmit --incremental false` | COMPLETED | First run exited 2 with two TS2769 errors at app/workflow/list/route.ts line 52 in D/ts. After timestamp conversion, exit 0. D/ts2 and D/tsfinal contain no diagnostics. |
| `npm run test:auth:context` | COMPLETED | First attempt failed before tests ran, ERR_INVALID_ARG_VALUE for transform mode in D/auth. D/check1 records 23 passing after F27. |
| `node --test tests/auth/context-selection.test.mjs tests/workflow/{local-review,review-gates,vector-scope}.test.mjs` | COMPLETED | D/all records 32 passed, 0 failed, 0 skipped, 0 cancelled and 0 todo in 485.83975 ms. A module-type warning was nonfatal. |
| `node --test tests/workflow/{local-review,review-gates}.test.mjs`, `node --test tests/workflow/local-review.test.mjs` and combined auth/review runs | COMPLETED | D/tests, D/route, D/node and D/unauth record intermediate totals of 4, 4, 28 and 5 respectively. Final coverage is included in D/all. |
| `node --import tsx scripts/verify-cleanup-sprint5-intake.ts` | COMPLETED | 15 Intake route checks and same-workspace handoff verification, D/check4. |
| `node --import tsx scripts/verify-cleanup-sprint6-case-processing.ts` | COMPLETED | 15 case route source checks, D/verify-cleanup-sprint6-case-processing. |
| `node --import tsx scripts/verify-nexus-sprint9.ts` | COMPLETED | QC, medical and finalization policy and source checks, D/verify-nexus-sprint9. |
| `node --import tsx scripts/verify-literature-scheduler.ts` and `npm run scheduler:verify` | COMPLETED | Deterministic scheduler verification, D/verify-literature-scheduler and build logs. |
| `npm run review:verify` | COMPLETED | Source-linked patient extraction governance assertions, D/check2. No live provider qualification. |
| `node --import tsx scripts/verify-cleanup-sprint14-case-processing-ux.ts` | FAILED | Exit 1, missing case client, D/check3. |
| `node_modules/.bin/eslint $(sed 's#^frontend/##' "$D/changes") lib/api/demo-access.ts lib/literature/workflow/package-inventory.ts tests/{auth/context-selection,workflow/local-review}.test.mjs` | COMPLETED | Exit 0 in transcript. D/lint empty. Scoped to selected changed files. |
| Isolated `npm run scheduler:verify && node_modules/.bin/next build --webpack` | COMPLETED | D/build.log recorded initial missing imports. D/build2.log and D/build3.log show subsequent success after fixing build inputs. |
| Isolated `NEXT_TELEMETRY_DISABLED=1 npm run build` | COMPLETED | Next 16.3.8 Turbopack. D/default.log showed three tracing warnings. D/default2.log shows compilation, type checking, 47/47 generated entries and 182 listed routes with no corresponding warnings. Transcript records source-to-manifest match and exit 0. |
| PostgreSQL attempts in §4 | BLOCKED | No SQL smoke assertions or real workflow transitions ran. |
| Playwright, separate human browser sessions, full Python and agent suites, external live services | NOT STARTED | Outside the executed subset. Agent work was expressly excluded. These are not runner-reported skipped tests. |

**What the 32 tests actually established.** There were 23 auth/context cases with synthetic identities and mocked storage, five new local-review cases, one existing finalization policy test covering eight combinations and three vector-scope tests using mocked principals and an in-memory provider. File inventory used real temporary directories. Handlers were called in-process with synthetic requests. No HTTP server, real identity database or separate logged-in browser users were required.

The permission matrix tested operator as author, QC, medical reviewer, viewer and manager against process, QC, medical and finalize. Within those four permissions each of the first three received its corresponding action, viewer received none and manager received all four. The tenant layer also has to authorize access. The service simulation used a distinct draft creator and submitter, rejected self-review, completed QC return and resubmission, then medical return and resubmission, rejected early finalization and accepted separate approvals. It rejected a substituted same-actor approval in preview, produced version one and FINAL, and rejected resubmission. The simulated client supplied SQL results. It cannot prove SQL syntax, isolation, locks, constraint enforcement, rollback durability or persisted audit records.

The prior build copies omitted local environment files and selected data/vendor directories. They were removed after verification. Logs remain. Empty output files alone would not establish success, so exit codes above rely on the prior transcript.

## 8. Original task reconciliation

Status applies to the preceding execution. Evidence IDs refer to §2. A completed source change does not imply live verification.

| Task | Status | Actual Work Completed | Evidence | Remaining Work | Blocker |
|---|---|---|---|---|---|
| Read both handoff files first and continue existing work | COMPLETED | Opened both together before edits and retained earlier implementation | Opening transcript, earlier reports | None identified | None |
| Preserve working functionality and user changes | PARTIAL | Existing modules edited in place and all archived paths retained | §2 comparisons and §7 | Verify positive client flows and excluded paths | No upstream history or mounted UI |
| Check Git history and backup availability | COMPLETED | Root checked and earlier checksum verified | §3 | None for inspection | None |
| Establish recoverable local baseline | COMPLETED | Private archive and separate scoped Git history | §3 hashes | Retain durable copies | Temporary storage can expire |
| Exclude credentials, secrets and generated dependencies | PARTIAL | Path and content filters, private permissions, auth fixture represented by patch | D/base.py, D/version.py | Independently validate exclusions before sharing | Heuristics cannot prove absence of all secrets |
| Add version-controlled audit migration | COMPLETED | Added 044 and registry entry in recovery history | F18, F20, acbf067 | Integrate into canonical repository when available | No project Git metadata |
| Implement least-privilege append-only audit access | PARTIAL | Group grants and statement trigger authored | F18 | Provision login and verify effective access | No usable isolated database |
| Verify on isolated local PostgreSQL | BLOCKED | Attempted private server and smoke test | §4, F25 | Run migration, permission and replay tests | Shared memory, socket and fetch failures |
| Preserve development data | COMPLETED | No successful database modification recorded | §4 transcript | No data repair indicated | No independent before/after database diff |
| Identify duplicates, obsolete imports, disconnected routes and abandoned code | PARTIAL | Scoped hash scan and selected route and caller review | F09–F17, §5 | Complete consumer and dependency mapping | Missing UI and original history |
| Consolidate only confirmed redundancy | COMPLETED | Shared file access, screening extraction, fixture guard and finalization mapping | F19, F21, F23, F27 | No further deletion justified | None |
| Preserve compatibility and working flows | PARTIAL | Kept response projections and URLs, restricted access to demo and unbound data | F01–F17 | Verify successful authenticated callers and error handling | No real client sessions |
| Document uncertain dependencies | COMPLETED | Retained alternate paths and identified uncertain consumers | Prior report §4, this report §5 | Confirm ownership before retirement | None for documentation |
| Verify author, QC and Medical Reviewer permissions | PARTIAL | Five synthetic roles across four actions | F26, D/all | Verify actual tenant and module grants | No separate persisted users |
| Test separation of duties | PARTIAL | Rejected creator, submitter and repeated QC actor | F23, F26 | Verify with separate identities and persisted history | Simulated database |
| Test returns and resubmission | PARTIAL | Both return paths and three cycles simulated | F26 | Verify tasks, queries and rollback in SQL | No isolated server |
| Test approval and finalization | PARTIAL | Independent approvals, early rejection, preview and version one simulated | F23, F26, D/all | Verify immutable version and audit writes | No isolated server |
| Verify tenant and workspace isolation | PARTIAL | Synthetic membership tests, file fixtures, vector scope and SQL predicate checks | D/all, F21–F24 | Exercise persisted cross-scope denial and positive reads | No live sessions |
| Test real local database transitions with synthetic data | BLOCKED | No real transition executed | §4 | Run complete workflow in disposable database | PostgreSQL unavailable |
| Fix confirmed workflow defects | COMPLETED | Added scope and independence checks and corrected state and validation handling | F22–F24 | Verify deployment-independent SQL behavior | Live confirmation blocked |
| Verify API contracts and route connectivity | PARTIAL | Build matched 182 routes, selected 401 and 503 contracts and context checks ran | D/default2.log, D/all | Confirm authenticated success and browser wiring | No mounted UI |
| Repair broken non-agent integrations | PARTIAL | Fixed loader and scoped legacy handlers. Unavailable operations now report failure | F01–F17, F27 | Connect live providers where intended | No confirmed live replacement contracts |
| Preserve UI design and business functionality | PARTIAL | No UI redesign or recorded removal. Review simulation passed | §6, §7 | Compare visible states and business flows | Missing original UI |
| Identify mock responses presented as real | COMPLETED | Identified fixture stores, simulated queue, console and fabricated history | §5 | No exhaustive platform-wide assurance | None for identified paths |
| Ensure unavailable services fail transparently | PARTIAL | Guarded routes and explicit unavailable responses | F01–F19, D/all | Test positive demo access and all outage modes | Limited route coverage |
| Run applicable Python tests | COMPLETED | Product resolution tests passed | D/py | Other suites outside selected scope | Agent restriction |
| Run TypeScript, lint and build verification | COMPLETED | Both type checks, scoped lint and two build methods succeeded | §7 | Verify restored pages separately | None for current source |
| Run database tests | BLOCKED | Smoke script could not connect | F25, §4 | Execute on clean cluster | Missing socket |
| Run workflow tests | PARTIAL | Policy, simulated service and route checks ran | D/all, sprint verifiers | Real integration and browser runs | Missing database and pages |
| Check existing case UI | FAILED | UX source verifier stopped at first missing file | D/check3 | Restore matching source and repeat | ENOENT |
| Fix cleanup-introduced failures | COMPLETED | Timestamp typing and tracing issues resolved. Build-copy imports restored | D/ts, D/default2.log, §7 | No known introduced failing assertion | None identified |
| Retain existing assertions | COMPLETED | Auth change confined to loader, existing workflow assertions retained | D/history/auth-loader.patch, archive comparison | Full independent original auth comparison unavailable | Auth fixture excluded |
| Record execution evidence and deliver ten-section report | COMPLETED | Previous report and temporary logs created | F28, D/all, §7 | Preserve evidence before expiry | Temporary storage |
| Keep AG01–AG27 engineering separate and preserve integrations | COMPLETED | No agent-specific edit or qualification recorded | §9 | Live integration preservation remains unverified | Human-supervised work excluded |
| No redesign, deployment, production DB access, GitHub push or destructive database operations | COMPLETED | Local-only operations recorded | Execution transcript and §3–§4 | None indicated | None |
| No credential exposure or invented readiness claims | UNVERIFIED | Reports omit credentials and record blockers. Results checked against available evidence | §1–§7 | Cannot certify every excluded file or activity outside recorded history | Incomplete independent visibility |
| Continue autonomously after failures without bypassing restrictions | COMPLETED | Independent fixes, alternative isolated builds and remaining tests continued | §4 and §7 | Resume blocked work only in appropriate environment | Sandbox limitations documented |

## 9. AG01–AG27

**No agent-related source edits were identified.** No changed path in the recovery Git diff, auth patch or completion report is an agent implementation, dispatcher, prompt, guardrail or agent harness. All 227 captured entries under Agentic_AI matched the baseline. No standalone agent rebuild, reconfiguration or qualification was recorded. The frontend build resolved existing integration imports. The Python product tests imported existing support modules. Neither activity proves specialist behavior. Excluded files cannot be certified by the partial archive. The earlier 27 synthetic results, earlier live AG01 check and earlier development audit row do not belong to this run.

## 10. Final readiness, blockers and next steps

**Available immediately** — The existing source supports isolated TypeScript builds, non-agent synthetic identity and workflow tests, fixture-based package filtering, policy tests and selected in-process handler checks. Prior evidence supports those narrow uses. No new test was performed for this audit.

**Unavailable or unverified** — There is no demonstrated visual case flow, authenticated multi-user browser journey, live append-only service account, real PostgreSQL case history, positive evidence-export integration or full client compatibility result. No clinical, production or release readiness follows.

| Priority | Blocker | Minimum next work and acceptance evidence |
|---|---|---|
| 1 · High | Missing matching UI source | Recover the actual frontend revision from an authoritative source. Confirm shell, routing, sign-in, case pages, case workspace and their imports. Verify that the existing UX source check can read them and that a local browser renders the intended application. |
| 2 · High | Isolated PostgreSQL could not start or accept connections | Use an approved disposable local PostgreSQL environment. Rehearse 044 twice, scoped grants, runtime login, actual mutation denials and replay. Verify complete schema and transactions with synthetic data. Keep development data untouched. |
| 3 · High | Separation and isolation proven only in simulation | Seed distinct author, QC, medical and finalizer accounts plus two tenants and workspaces. Exercise authenticated positive and negative cases including query resolution, concurrent decisions, rollback, returns, approvals, audit and immutable finalization. |
| 4 · Medium | Legacy route compatibility and fixture behavior | Confirm intended consumers and scoped metadata. Check live success paths, CSV and downloads, disabled services and 401/403/404/503 rendering. Do not present demo jobs as operational work. |
| 5 · Medium | Temporary evidence and missing upstream history | Retain verified artifacts in approved durable storage before expiry. Reconcile with canonical history and confirm registry coverage before adopting the changes. |

**Recommended next engineering task** — Recover and identify the matching UI revision first. The recovery bundle does not contain it. A source-backed browser smoke test can begin once the application mounts with controlled fixtures. Full functional testing additionally needs the isolated database, real test identities and approved synthetic case data. Restore those prerequisites before making further workflow changes.
