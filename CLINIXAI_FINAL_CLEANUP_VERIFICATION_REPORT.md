# ClinixAI final cleanup and verification · 21 December 2026

## Executive summary

**PASS for starting new UI development. BLOCKED for release sign-off.** The API-only app builds and retains every starting handler. No UI was restored or created. A missing login module and schema fields prevented a working build from the supplied snapshot. Their repair implements FRS-NX-001/002 in docs/requirements/FRS/FRS_NEXUS_CORE.md. **Before using internal login, configure LOGIN_MAX_FAILED_ATTEMPTS and LOGIN_LOCKOUT_MINUTES as positive integers and apply the migration.** The supplied requirements specify a configured policy but give no values. Missing configuration fails closed. Values 2 and 1 were used solely for testing.

## Provenance and inventory

- PASS · 1,587 files measured before installs. Final 1,585 including this report, excluding installed node_modules, .next and temporary verification files. Five deletions, thirteen edits and three additions.
- BLOCKED · Earlier 1,623 original, 36 removals, 14 edits and historical agent delta cannot be independently reconstructed. No Git history, original baseline, ClinixAI_cleanup_audit.docx, ClinixAI_cleanup_changes.diff or ClinixAI_change_manifest.json in this workspace. Existing audit records retained.
- PASS · Compared SHA-256 of every starting file and inventoried additions. All 235 Agentic_AI files and agent integration sources unchanged. No agent rebuild or execution requested by this work.
- PASS · Starting and final frontend/app route.ts paths and hashes unchanged. Exact set equality with .next/server/app-paths-manifest.json route entries, 182 each, zero missing or extra. 179 under /api plus /workflow/list, /test-console/run and /screening/export-intake. Excluded disabled vector-index and AG20 source copy. Historical count matches, historical path equality unverified.

## Cumulative change log

Deleted only these files

|Path|Reason|
|---|---|
|.github/workflows/ui-hits-api.yml|Built a missing Hits TSX harness on a legacy UI branch|
|frontend/scripts/serve-hits-harness.mjs|Served only that harness|
|frontend/tests/ui/hits-api.spec.ts|Browser assertions against that deleted harness with mocked responses, including lease display. Server lock controls retained|
|frontend/playwright.config.ts|Only targeted the retired UI suite|
|frontend/postcss.config.mjs|Only enabled unused Tailwind processing|

Modified files

|Path|Change|
|---|---|
|debug-occupation.ts|Removed trailing shell quote and stderr redirection|
|debug-social.ts|Removed same suffix and second identical text declaration|
|debug-social2.ts|Removed same suffix|
|load-testing/k6-script.js|Closed introductory block comment before imports|
|frontend/README.md|Replaced missing homepage editing and Geist instructions with route-only scope|
|frontend/lib/session-manager.ts|Removed deleted login page and redirect guidance from comments|
|frontend/lib/search/search-store.ts|Omitted optional demo href values /hits, /screening and /evidence. Kept href type|
|frontend/eslint.config.mjs|Removed expired useRecordLock.ts hook exception|
|frontend/package.json|Removed direct dev dependencies playwright, tailwindcss and @tailwindcss/postcss|
|frontend/package-lock.json|Synced root dev dependencies, removed 34 package entries, marked detect-libc optional. No new package entries|
|frontend/scripts/setup-cfc1.ps1|Relabeled backend checks and removed five false UI installation claims|
|frontend/scripts/verify-cfc1.mjs|Replaced obsolete client permissions, tenant display, legacy permission names and bootstrap checks with server permission intersection, tenant/workspace context, review and intake permissions and mandatory session without bootstrap|
|frontend/scripts/verify-nexus-security-boundaries.ts|Replaced expectation of a nonproduction header fallback with checks prohibiting headers/bootstrap and requiring session, signed context, user/session binding, live tenant and workspace checks|

Added frontend/database/migrations/045_identity_credentials.sql for password_hash, failed_login_attempts, locked_until and last_login_at. Added frontend/lib/auth/verify-credentials.ts for unique case-insensitive lookup, active and lock checks, existing bcrypt verifier, guarded atomic failure increments, timed locks and successful login reset. Added this report. Restored generated next-env.d.ts to starting contents after checks.

**PASS for inspected cleanup scope.** No confirmed active legacy layout or styling mandate remains. Historical references, accessibility and service boundaries, role permissions, session contracts and report output remain intentionally. Browser lease presentation will need fresh coverage. No claim of exhaustive semantic detection.

## Execution ledger

Final commands exited 0 unless indicated. Frontend commands ran from frontend. Node v26.15.1 meets root >=20.17.0. npm 11.21.3 accepted both locks. Root has no application tsconfig or Next dependency. Used its library project and the frontend application scripts.

- PASS · Both directories ran `npm ci --ignore-scripts --no-audit --no-fund --fetch-retries=1`. Root 54 packages. Frontend first exit 1 with tar/cache errors, retry 547. After `npm install --package-lock-only --offline --ignore-scripts --no-fund --no-audit`, repeated ci installed 534. Deprecation warnings remain. Lifecycle scripts and vulnerability audit NOT TESTED.
- PASS · Root `npm run typecheck:lib`. Initial combined `node_modules/.bin/tsc --noEmit --skipLibCheck debug-{occupation,social,social2}.ts` showed TS1002 in all three. Individual `node_modules/.bin/tsc --skipLibCheck --noEmit FILE` after suffix fix returned 0, 2, 0 respectively, then social returned 0 after duplicate removal. `node --check load-testing/k6-script.js` syntax failure then 0. Preliminary piped diagnostics did not retain individual exit codes. Load generation NOT TESTED.
- PASS · `node_modules/.bin/tsc --noEmit --incremental false` exit 2 then 0. `NEXT_TELEMETRY_DISABLED=1 npm run build` exit 1 then 0 after credential repair, including scheduler verification and Next 16.3.8 standalone build. `npm run lint` twice, 0 errors and 18 unused-symbol warnings including protected adapters.
- PASS · Root `python3 -B -m unittest scripts/test_deploy_render_nexus_release.py` 5 mocked release contract tests. No deployment.
- PASS · `node --test tests/auth/*.test.mjs tests/workflow/{local-review,review-gates,vector-scope}.test.mjs` 32 passed, zero skipped. Simulated SQL, dependency mocks, temporary fixtures and memory provider. Covers context, RBAC, tenant/workspace/environment isolation, audit transaction behavior, independent author/processor/QC/medical decisions and finalization gates. Credential verifier mocked here, separately exercised below.
- PASS · `node scripts/verify-cfc1.mjs` and `npm run nexus:security-boundaries:verify` each exit 1 then 0 after aligning stale assertions with current contracts. Static checks plus context token negative cases.
- PASS · Each via `npm run SCRIPT` with exit 0. Static or deterministic checks, no live regulated workflow implied.
  - `nexus:tenant-integrity:verify`
  - `nexus:identity-workspace:verify`
  - `screening:verify`
  - `review:verify`
  - `intake:verify`
  - `cleanup:sprint4:verify`
  - `cleanup:sprint5:verify`
  - `cleanup:sprint6:verify`
  - `submissions:icsr:verify`

## Real database and HTTP evidence

PASS · Sandbox denied shared memory and socket access initially. Retried with local permissions. Used initdb and pg_ctl under .verify/db with private Unix socket .verify, port 55489 and TCP disabled. Created clinixai_cleanup_test and confirmed data_directory, current_database() and null inet_server_addr() before tests. DATABASE_URL pinned to this socket. No existing database accessed.

- `psql -X -f tests/database/service-audit.sql` exit 0. Transactional migration replay, real restricted writer privileges, synthetic insert and duplicate rejection, rolled back.
- `npm run db:migrate` exit 0 initially, after adding 045 and on checksum replay. 45 ledger rows. Existing migration files unchanged.
- `node .next/standalone/frontend/server.js` on 127.0.0.1 port 55490 and temporary `node ../.verify/live.cjs` exit 0 for test client. Random synthetic account and real PostgreSQL. GET 401, two concurrent wrong passwords 401, counter 2 and active lock, correct password rejected during lock, simulated lock expiry via SQL, uppercase email login 201, authenticated GET 200, counter reset and last login recorded, logout and replay 401, disabled login 401. Stopped server and cluster. Temporary harness reproduced below.
- NOT TESTED · All-route behavioral parity, live multi-tenant SQL enforcement across all modules, complete audit chain, actual literature ingestion, end-to-end ICSR submission, live independent review transactions, browser workflows, external integrations and agent suites. No production readiness conclusion. Credential responses share the generic failure path, timing equivalence was not measured.

### Disposable HTTP test source

```js
const {Client}=require('../frontend/node_modules/pg'), assert=require('node:assert/strict'),bcrypt=require('../frontend/node_modules/bcryptjs');
(async()=>{
const c=new Client({connectionString:process.env.DATABASE_URL});await c.connect();
assert.equal((await c.query("show data_directory")).rows[0].data_directory,process.env.PGHOST+'/db');
const email=crypto.randomUUID()+'@example.test',password=crypto.randomUUID();
await c.query("insert into application_users(email,display_name,password_hash) values($1,'Test',$2)",[email,await bcrypt.hash(password,10)]);
const url='http://127.0.0.1:55490/api/auth/identity';
const login=p=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email.toUpperCase(),password:p})});
assert.equal((await fetch(url)).status,401);
for(const r of await Promise.all([login('wrong'),login('wrong')]))assert.equal(r.status,401);
assert.equal((await login(password)).status,401);
assert.equal((await c.query("update application_users set locked_until=now()-interval '1 minute' where email=$1 and failed_login_attempts=2 and locked_until>now()",[email])).rowCount,1);
const r=await login(password);assert.equal(r.status,201);
const headers={cookie:r.headers.getSetCookie()[0].split(';')[0]};
assert.equal((await fetch(url,{headers})).status,200);
assert.equal((await c.query('select 1 from application_users where email=$1 and failed_login_attempts=0 and last_login_at is not null',[email])).rowCount,1);
assert.ok((await fetch(url,{headers,method:'DELETE'})).ok);
assert.equal((await fetch(url,{headers})).status,401);
await c.query("update application_users set status='disabled' where email=$1",[email]);
assert.equal((await login(password)).status,401);
await c.end();console.log('PASS');
})().catch(e=>{console.error(e.code,e.actual,e.expected,e.stack.split('\n').filter(x=>x.includes('live.cjs')));process.exit(1)})
```
