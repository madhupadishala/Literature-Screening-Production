import "server-only";

import { getPostgresPool } from "@/lib/database/postgres";

export interface PersistWorkflowArticleInput {
  tenantKey: string;
  workspaceId: string;
  environment: "PROD" | "UAT" | "TRAINING";
  pmid: string;
  doi?: string;
  title: string;
  searchResult: unknown;
  fetchResult: unknown;
  duplicateResult: {
    isDuplicate: boolean;
    requiresReview: boolean;
    confidence: number;
    matches: unknown[];
  };
  screeningResult: {
    decision: string;
    confidence: number;
  };
}

// Writes one article's full workflow output to Postgres. This is the
// gap found on 2026-08-08: literature_packages, hits_results,
// screening_results, and literature_package_sources already existed as
// real schema (migrations 001, 002, 006), but nothing in the app ever
// wrote to them -- workflow/run returned everything inline in the HTTP
// response and then discarded it. That's why cross-run duplicate
// detection, downloadable reports, and a live Hits screen all currently
// have nothing to read from.
//
// Scope of what this does NOT do yet, deliberately, to keep this
// change reviewable: no ai_executions rows (execution_id left null on
// hits_results/screening_results -- that table is for tracking
// individual LLM calls, out of scope here), no duplicate_assessments
// writes (that table's schema is shaped around the ad-hoc-search flow
// specifically, via a required ad_hoc_literature_results FK that
// workflow/run articles don't have -- reconciling that is a separate
// decision, not bundled into this change).
export async function persistWorkflowArticle(input: PersistWorkflowArticleInput): Promise<void> {
  const pool = getPostgresPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const tenantResult = await client.query<{ id: string }>(
      "SELECT id FROM tenants WHERE tenant_key = $1 LIMIT 1",
      [input.tenantKey],
    );

    const tenantId = tenantResult.rows[0]?.id;

    if (!tenantId) {
      throw new Error(`Unknown tenant_key "${input.tenantKey}" -- cannot persist without a real tenant row.`);
    }

    const packageKey = input.pmid;

    const workspaceResult = await client.query<{ id: string }>(
      `SELECT id
         FROM nexus_client_workspaces
        WHERE tenant_id = $1
          AND id = $2
          AND status = 'active'
        LIMIT 1`,
      [tenantId, input.workspaceId],
    );
    if (!workspaceResult.rows[0]) {
      throw new Error("The selected client workspace is not active for this tenant.");
    }

    const packageResult = await client.query<{ id: string }>(
      `INSERT INTO literature_packages (
         tenant_id, workspace_id, environment, package_key,
         source_type, external_reference, article_identity, status
       )
       VALUES ($1, $2, $3, $4, 'PubMed', $5, $6::jsonb, $7)
       ON CONFLICT (tenant_id, workspace_id, environment, package_key)
         WHERE workspace_id IS NOT NULL
       DO UPDATE SET
         article_identity = EXCLUDED.article_identity,
         status = EXCLUDED.status,
         updated_at = now()
       WHERE literature_packages.finalized_at IS NULL
         AND literature_packages.archived_at IS NULL
         AND literature_packages.status NOT IN ('FINALIZED', 'ARCHIVED')
       RETURNING id`,
      [
        tenantId,
        input.workspaceId,
        input.environment,
        packageKey,
        input.pmid,
        JSON.stringify({ pmid: input.pmid, doi: input.doi, title: input.title }),
        `SCREENED_${input.screeningResult.decision}`,
      ],
    );

    // A conflicting terminal package is locked by the conditional upsert,
    // but not returned. Stop before any child result or workflow writes.
    if (!packageResult.rows[0]) {
      await client.query("ROLLBACK");
      return;
    }
    const packageId = packageResult.rows[0].id;

    // The Hits screen's query INNER JOINs this table -- without a row
    // here, a persisted article would silently never appear on Hits at
    // all, even though literature_packages/hits_results/screening_results
    // all have real rows for it.
    await client.query(
      `INSERT INTO literature_workflow_state (package_id, tenant_id, workflow_state, state_version, state_payload)
       VALUES ($1, $2, $3, 1, $4::jsonb)
       ON CONFLICT (package_id)
       DO UPDATE SET workflow_state = EXCLUDED.workflow_state, state_version = literature_workflow_state.state_version + 1, updated_at = now()`,
      [
        packageId,
        tenantId,
        "HITS_REVIEW_PENDING",
        JSON.stringify({ screeningDecision: input.screeningResult.decision }),
      ],
    );

    await client.query(
      `INSERT INTO literature_package_sources (tenant_id, package_id, source_key, source_record_id, pmid, doi)
       VALUES ($1, $2, 'PubMed', $3, $4, $5)
       ON CONFLICT (tenant_id, package_id, source_key, source_record_id) DO NOTHING`,
      [tenantId, packageId, input.pmid, input.pmid, input.doi ?? null],
    );

    const hitsPayload = {
      searchResult: input.searchResult,
      fetchResult: input.fetchResult,
      duplicateResult: input.duplicateResult,
    };

    await client.query(
      `INSERT INTO hits_results (tenant_id, package_id, result_version, result_payload, confidence)
       VALUES ($1, $2, 1, $3::jsonb, $4)
       ON CONFLICT (package_id, result_version)
       DO UPDATE SET result_payload = EXCLUDED.result_payload, confidence = EXCLUDED.confidence`,
      [tenantId, packageId, JSON.stringify(hitsPayload), input.duplicateResult.confidence || null],
    );

    await client.query(
      `INSERT INTO screening_results (tenant_id, package_id, result_version, decision, result_payload, confidence)
       VALUES ($1, $2, 1, $3, $4::jsonb, $5)
       ON CONFLICT (package_id, result_version)
       DO UPDATE SET decision = EXCLUDED.decision, result_payload = EXCLUDED.result_payload, confidence = EXCLUDED.confidence`,
      [
        tenantId,
        packageId,
        input.screeningResult.decision,
        JSON.stringify(input.screeningResult),
        (input.screeningResult.confidence ?? 0) / 100 || null,
      ],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    // Persistence failing should not fail the whole workflow response --
    // the caller already has the real, correct result to return to the
    // user. Log loudly so it's visible, but don't throw.
    console.error("[persistWorkflowArticle] Failed to persist article, continuing without persistence:", error);
  } finally {
    client.release();
  }
}

// Looks up whether a PMID or DOI has already been processed for this
// tenant in a previous run, so cross-run duplicate detection has real
// data to check against (in-batch dedup was fixed separately; this is
// the cross-run half of that gap).
export async function findExistingArticlesByIdentity(
  tenantKey: string,
  workspaceId: string,
  environment: "PROD" | "UAT" | "TRAINING",
  pmids: string[],
): Promise<Array<{ pmid: string; doi: string | null; title: string; packageId: string }>> {
  if (pmids.length === 0) return [];

  const pool = getPostgresPool();

  const result = await pool.query<{
    pmid: string;
    doi: string | null;
    title: string;
    package_id: string;
  }>(
    `SELECT lps.pmid, lps.doi, lp.article_identity->>'title' AS title, lp.id AS package_id
       FROM literature_package_sources lps
       JOIN literature_packages lp ON lp.id = lps.package_id
       JOIN tenants t ON t.id = lp.tenant_id
      WHERE t.tenant_key = $1
        AND lp.workspace_id = $2
        AND lp.environment = $3
        AND lps.pmid = ANY($4::text[])`,
    [tenantKey, workspaceId, environment, pmids],
  );

  return result.rows.map((row) => ({
    pmid: row.pmid,
    doi: row.doi,
    title: row.title,
    packageId: row.package_id,
  }));
}
