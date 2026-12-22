# ClinixAI local backend repair • 20 December 2026

**Ready for scoped enterprise UI development using synthetic data.** The working live integration is the TypeScript service client → loopback Python AG01 → Ollama → approved pgvector references → PostgreSQL audit. The other 26 agents need explicit availability states in the UI. A complete clinical workflow and regulatory readiness remain unverified.

## Recovery and operating boundary

This downloaded tree has no Git history. Before editing I archived 1,331 source entries to `/private/tmp/clinix.3d2lls/source.tgz` (mode 0600, SHA-256 `e28e2fd9fb518129e1fa4ac359f4d1379005b022d1f76c41e35362e9eb0fc04e`). It covers Python, TypeScript, TSX, shell and Markdown. The JSON registry and two MJS test loaders were outside that snapshot. The adjacent `reconstructed/` directory contains best-effort reversals for those three files. The original resolver bytecode is also preserved separately. This temporary backup can expire. Extract into a new directory for comparison before restoring individual files. No files were deleted. Environment files stayed in place. No commit, remote access to production, deployment, UI build, migration replay or ingestion occurred.

The preexisting PostgreSQL 16.16 server was verified at 127.0.0.1 in clinixai_dev. The service audit table was absent. I added only `public.pv_agent_service_audit` with the existing store's required fields and replay key. One synthetic AG01 audit row was verified. The draft-only check used a session-local temporary view. No controlled document was changed. The missing root Node library dependencies were installed from the lockfile with scripts, funding and audit calls disabled. Existing frontend dependencies and .venv were preserved. pytest 9.2 was installed under the private temporary directory.

## Root causes and corrections

* Both product resolvers were identical Next.js package route text stored as Python. The local CPython 3.14 cache showed the earlier response keys and exact/partial matching paths. The search callers, tenant catalog, backend/services/products/matcher.py and frontend ad hoc resolver established the identity fields. The article matcher and active-configuration resolver have different inputs and remain separate. I chose exact, case-insensitive matches across active tenant records, no automatic partial matches, no ambiguity resolution by ordering, and deduplicated catalog terms. No product data was added. The identical search builders now share one module and legacy imports. The local search template remains demo-tenant scoped.
* Four empty agent folders concealed working dispatcher logic. The existing implementations moved to their designated directories with shared evidence helpers and compatibility imports. AG16 flags absent or invalid lists as unavailable. The AG02 provider and qualification fixture referenced a retired branch namespace. Both now import the canonical runtime.
* Legacy AG08 returned country guesses with an empty provider. It now requires an injected runner. AG10 returned prefixed source text as a successful translation. Its TypeScript route returns 503 for unsupported translation and the workflow checks NLLB status. AG17 no longer replaces a failed assessment with guessed safety decisions. Missing input evidence stays unknown and failed stages require review. The optional monitoring canary now requires explicit settings and tenant-bound constructors. Corrected null action timing and the causality output type that used an evaluation matcher as a data type.
* Directory checks and the Qdrant-only Python probe missed the installed pgvector database. Both health implementations now check an eligible vector's cosine distance and model/dimension consistency. This samples storage and operator availability. It does not prove index coverage or retrieval quality. The local AG01 adapter uses Ollama and a real similarity query, exposes only references, and keeps literature separate from executable rules. Tenant equality now extends from the repository through documents and chunks.
* Node 26 rejected the old transform hook. Workflow tests now compile TypeScript with the installed compiler and retain their assertions.

## Agent inventory

Every row completed the repository's synthetic real_engine_qualification harness with a review-required envelope. The harness injects synthetic knowledge, structured model responses, candidate records and provider fixtures. An envelope can contain unknowns or no observations. Default means registered by build_dispatcher without injected dependencies. Optional means additional composition is required. Only AG01 was exercised through the running assessment service. The local launcher does not expose the batch dispatcher.

|ID|Implementation|Runtime evidence and limits|
|---|---|---|
|AG01|Drug extraction and role classification|Default. Live authenticated AG01, one grounded span and three citations. Ownership and clinical accuracy unqualified.|
|AG02|Adverse event and MedDRA EventEngine|Optional Python runtime. Synthetic empty extraction and verification. No licensed dictionary or live extractor established.|
|AG03|Patient identification v2.5|Optional structured provider. Synthetic patient response.|
|AG04|Reporter identification v2.5|Optional structured provider. Synthetic reporter response.|
|AG05|Indication|Default source spans require a matching product and explicit phrasing.|
|AG06|Medical history|Default shared structured case specialist.|
|AG07|Laboratory extraction|Default recovered engine. Explicit analyte and value spans tested. Limited vocabulary.|
|AG08|Country of incident|Optional native Node handler. Synthetic incomplete country response. Legacy adapter unavailable without runner.|
|AG09|Clock start v2.5|Optional structured provider with authorized dated receipts.|
|AG10|Translation|Default Python binding. Same-language path verified. Cross-language provider unavailable locally.|
|AG11|Seriousness|Optional native pipeline with offline baseline extractor. Live worker disabled.|
|AG12|Listedness|Optional native Node engine. Synthetic labeling input. No qualified client label corpus established.|
|AG13|Causality|Optional native pipeline with offline baseline extractor. Live request returned 503.|
|AG14|Dechallenge|Default structured case specialist.|
|AG15|Rechallenge|Default structured case specialist.|
|AG16|AESI|Default recovered list matcher. Signed scoped list required. Negation and missing-list tests pass. Broader special situations remain unqualified.|
|AG17|Safety information|Optional native Node assessment with structured product and safety evidence.|
|AG18|Literature duplicate detection|Optional authorized comparison repository. Synthetic candidates only.|
|AG19|ICSR duplicate detection|Optional authorized comparison repository. Synthetic candidates only.|
|AG20|Narrative generation|Optional native Node deterministic draft. Human review required.|
|AG21|Follow-up questionnaire|Default structured case specialist. No outbound communication enabled.|
|AG22|Inclusion and exclusion|Default shared structured specialist. Review only.|
|AG23|Action taken|Default structured case specialist. Separate legacy action typing corrected.|
|AG24|Clinical history|Optional v2.5 HistoricalAgent with structured fixture. Current-history branch not independently qualified.|
|AG25|ICSR validity|Default recovered structured case minimum-criteria check. Human validity decision remains separate.|
|AG26|Intake triage|Optional native Node snapshot evaluator. Live case persistence unverified.|
|AG27|Patient or aggregate relevance|Default recovered text clues with mixed and unresolved outcomes. Human linkage required.|

## Verification evidence

|Check|Observed result|
|---|---|
|Python 3.12 compile and pip check|338 source files compiled, no broken installed requirements.|
|pytest tests Agentic_AI/shared/tests|168 passed and 40 subtests passed. Includes signed scope, HTTP audit, native socket, missing workers, product and evidence tests.|
|Synthetic dispatcher|27/27 review envelopes, 13 default bindings and 14 optional. See [sanitized harness output](audit/clinixai-local-qualification.json).|
|TypeScript|Root npm run typecheck:lib and frontend tsc --noEmit --incremental false passed.|
|Node tests|10 workflow/vector/finalization tests and 13 service client/legacy safety tests passed. Workflow database and principal fixtures are simulated.|
|Live TypeScript → WSGI|401 missing bearer, 403 each for wrong tenant, client and workspace, 503 unregistered causality, successful AG01 with matched scope/hash and review flag, 409 replay.|
|Local knowledge|80 effective approved documents, 1,360 embeddings. Both probes reported 1,024 dimensions. Real BGE-M3 query returned three citations. Identical retrieval against a session-local draft-only view rejected all results. Signed-folder tests also rejected tampering.|
|Groq|One isolated strict drug-mention request to the configured openai/gpt-oss-120b model returned source-grounded Aspirin from synthetic text. No patient records or KB were sent. Other schema/provider combinations remain unverified.|
|Review and RBAC|Workflow tests reject incomplete batches, source mutation and scope poisoning. Viewer vector write returned 403. Diagnostic identities were rejected in workflow tests. The finalization policy blocked either missing approval or open queries across all eight combinations. Medical decision code checks case stage and QC cycle. Separate authenticated human sessions and end-to-end SQL transitions remain untested.|

The general eval runner defaults to mocks and unrelated database/Redis targets. It was not run. The controlled knowledge frontend also has an existing platform-core keyword fallback when the tenant has no active repository. The local AG01 path fails closed instead. No claim of clinical accuracy, regulatory validation, security certification or production readiness follows from these checks.

## Open issues

* **High** — The development database credential can update audit rows. Provision a separate restricted service identity and independently verify append-only access before shared use. The audit table was provisioned locally, outside the 44 frontend migrations. The general WSGI development server is unsuitable for external exposure.
* **High** — Live multi-agent dispatch, governed specialist providers, MedDRA, client labels, AESI lists and authorized duplicate repositories remain unqualified. Keep unavailable features disabled. The Groq probe was isolated from the service.
* **High** — Complete separate-role browser and PostgreSQL testing for author, QC and medical reviewer, including separation of duties, return and resubmission. The tested frontend integration is a server-side client call. No browser login was repeated.
* **Medium** — Validate retrieval quality and client/workspace-specific knowledge policy before broadening the single synthetic scope. Legacy screening, the independent directory/Chroma paths, optional canary and NLLB have no live qualification here.
* **Medium** — No Git history and a temporary partial source snapshot limit historical recovery. The root dependency install warned about deprecated uuid 10. No dependency versions were upgraded.

## Local operation

Run from the repository root. The first command starts the existing run_staging launcher with the loopback profile. Skip it while the current instance is running. Use the private session file path printed at startup in the second terminal. Never paste its contents into a command or frontend bundle. The verification command creates one synthetic audit record per successful run.

```sh
.venv/bin/python -m backend.services.pv_agents.local_dev
```

```sh
cd frontend
node --env-file=.env.local --import tsx scripts/verify-local-pv.ts /path/to/session.json
```

The listener is http://127.0.0.1:8765. Use POST /v1/agents/drug-role/assess with service authentication. The staging launcher has no general health route. Stop it with Ctrl-C. A fresh launch rotates the token. No persistent frontend service token was written. The process does not enable paid inference, background workers or outbound telemetry.

### Repeatable checks from the repository root

```sh
.venv/bin/python -m pip check
PYTHONPATH=/private/tmp/clinix.3d2lls/testdeps ANONYMIZED_TELEMETRY=False HF_HUB_OFFLINE=1 .venv/bin/python -m pytest tests Agentic_AI/shared/tests -q
.venv/bin/python -m backend.services.pv_agents.real_engine_qualification
npm run typecheck:lib
cd frontend
node_modules/.bin/tsc --noEmit --incremental false
node --test tests/workflow/*.test.mjs
node --import tsx --test scripts/shared-pv-agent-client.test.ts scripts/legacy-agent-safety.test.ts
```

## File inventory

The inventory excludes dependency trees, generated caches and private temporary files. No source file was removed.

### Modified or restored 32 

- `Agentic_AI/AG07_Laboratory_Data_Extraction/README.md`
- `Agentic_AI/AG10_Translation/src/canonical/frontend/lib/literature/translation/medical-translation-service.ts`
- `Agentic_AI/AG16_AESI_Special_Situations/README.md`
- `Agentic_AI/AG25_ICSR_Validity/README.md`
- `Agentic_AI/AG27_Patient_Aggregate_Relevance/README.md`
- `Agentic_AI/integration_registry.json`
- `Agentic_AI/shared/execution/additional_bindings.py`
- `Agentic_AI/shared/execution/grounded_specialists.py`
- `Agentic_AI/shared/tests/test_grounded_specialists.py`
- `Agentic_AI/support_agents/backend/product_resolver_agent.py`
- `Agentic_AI/support_agents/backend/search_builder_agent.py`
- `backend/agents/product_resolver_agent.py`
- `backend/agents/search_builder_agent.py`
- `backend/knowledge/knowledge_router.py`
- `backend/services/pv_agents/native_local_event_provider.py`
- `backend/services/pv_agents/postgres_audit.py`
- `backend/services/pv_agents/real_engine_qualification.py`
- `backend/services/pv_agents/run_staging.py`
- `backend/services/pv_agents/vector_readiness.py`
- `frontend/app/api/literature/translation/route.ts`
- `frontend/lib/enterprise/dependency-probes.ts`
- `frontend/lib/knowledge/retrieval/controlled-knowledge-service.ts`
- `frontend/lib/literature/translation/medical-translation-service.ts`
- `frontend/tests/workflow/agent-workflow.test.mjs`
- `frontend/tests/workflow/vector-scope.test.mjs`
- `lib/agents/agent-5-action-taken.ts`
- `lib/agents/agent-9-causality.ts`
- `lib/canary/agent-4-canary.ts`
- `lib/literature/screening/integrations/ag08-coi-adapter.ts`
- `lib/literature/screening/integrations/ag10-translation-adapter.ts`
- `lib/literature/screening/integrations/ag17-safety-adapter.ts`
- `lib/literature/screening/screening-workflow-service.ts`

### Added or extracted 14 

- `Agentic_AI/AG07_Laboratory_Data_Extraction/src/canonical/engine.py`
- `Agentic_AI/AG16_AESI_Special_Situations/src/canonical/engine.py`
- `Agentic_AI/AG25_ICSR_Validity/src/canonical/engine.py`
- `Agentic_AI/AG27_Patient_Aggregate_Relevance/src/canonical/engine.py`
- `Agentic_AI/shared/execution/source_evidence.py`
- `CLINIXAI_BACKEND_REPORT.md`
- `audit/clinixai-local-qualification.json`
- `backend/services/pv_agents/local_audit.sql`
- `backend/services/pv_agents/local_dev.py`
- `frontend/scripts/legacy-agent-safety.test.ts`
- `frontend/scripts/verify-local-pv.ts`
- `frontend/tests/workflow/compile-source.mjs`
- `frontend/tests/workflow/review-gates.test.mjs`
- `tests/test_product_resolution.py`
