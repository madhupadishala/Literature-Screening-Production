import "server-only";

import { createHash, randomUUID } from "node:crypto";

import { screeningAgent } from "@/lib/ai/screening-agent";
import { screeningValidator } from "@/lib/ai/screening-validator";
import { validateAuditReason } from "@/lib/audit/reason";
import { getPostgresPool } from "@/lib/database/postgres";
import {requireMutationLease,LeaseError,type LeaseProof} from "@/lib/literature/assignment/lock-service";
import type { RequestPrincipal } from "@/lib/rbac/request-principal";

import { finalIncludeEligibility } from "./governed-decision";
import type {
  ScreeningDecision,
  ScreeningFinding,
  ScreeningReason,
  ScreeningRequest,
} from "./screening-types";
import type {
  HumanAssessment,
  QCField,
  ExecuteScreeningInput,
  SaveScreeningReviewInput,
  ScreeningReviewStatus,
  ScreeningWorkflowMutation,
  ScreeningWorklistRecord,
} from "./screening-workflow-types";

interface ScreeningQueueRow {
  package_id: string;
  package_key: string;
  external_reference: string | null;
  article_identity: Record<string, unknown>;
  product_context: Record<string, unknown>;
  workflow_state: string;
  state_payload: Record<string, unknown>;
  result_id: string | null;
  result_version: number | null;
  result_payload: Record<string, unknown> | null;
  confidence: string | number | null;
  hits_result_id: string | null;
  hits_result_version: number | null;
  hits_result_payload: Record<string, unknown> | null;
  hits_confidence: string | number | null;
  hits_review_status: string | null;
  review_status: ScreeningReviewStatus | null;
  final_decision: ScreeningDecision | null;
  review_version: number | null;
  comments: string | null;
  human_assessment: HumanAssessment | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  intake_export_id: string | null;
  intake_export_version: number | null;
  source_pmid: string | null;
  source_doi: string | null;
  source_title: string | null;
  source_journal: string | null;
  source_publication_date: string | null;
  source_authors: unknown;
  source_abstract: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function recordValue(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function list(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function confidence(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return parsed <= 1
    ? Math.max(0, Math.min(parsed * 100, 100))
    : Math.max(0, Math.min(parsed, 100));
}

function findings(value: unknown): ScreeningFinding[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((item) => ({
    rule: text(item.rule, "Unknown Rule"),
    passed: item.passed === true,
    score: confidence(item.score),
    comment: text(item.comment),
  }));
}

function decision(value: unknown): ScreeningDecision {
  return value === "INCLUDE" || value === "EXCLUDE" || value === "REVIEW" ? value : "REVIEW";
}

function reason(value: unknown): ScreeningReason {
  const allowed: ScreeningReason[] = [
    "CASE_REPORT",
    "ADVERSE_EVENT",
    "PRODUCT_MENTION",
    "HUMAN_STUDY",
    "ANIMAL_STUDY",
    "REVIEW_ARTICLE",
    "NO_ADVERSE_EVENT",
    "NON_MEDICAL",
    "INSUFFICIENT_INFORMATION",
    "NON_ENGLISH",
    "DUPLICATE",
    "UNKNOWN",
  ];
  return typeof value === "string" && allowed.includes(value as ScreeningReason)
    ? (value as ScreeningReason)
    : "UNKNOWN";
}

function productName(
  row: ScreeningQueueRow,
  effectiveResult: Record<string, unknown>,
): string {
  const detectedProducts = list(effectiveResult.detectedProducts);
  if (detectedProducts.length > 0) return detectedProducts.join(", ");

  const context = row.product_context || {};
  const resolved = recordValue(context.resolvedProduct);
  return (
    text(resolved.preferredName) ||
    text(context.productName) ||
    text(context.product_name) ||
    "Not identified"
  );
}

function mapQueueRow(row: ScreeningQueueRow): ScreeningWorklistRecord {
  const screeningPayload = recordValue(row.result_payload);
  const hitsPayload = recordValue(row.hits_result_payload);
  const screeningResult = recordValue(screeningPayload.result);
  const hitsResult = recordValue(hitsPayload.result);
  const identity = row.article_identity || {};
  const statePayload = row.state_payload || {};
  const executionFailed = statePayload.screeningExecutionFailed === true;
  const hasResult = Boolean(row.result_id);
  const result = hasResult ? screeningResult : hitsResult;
  const effectiveConfidence = hasResult
    ? row.confidence ?? screeningResult.confidence
    : row.hits_confidence ?? hitsResult.confidence;
  const safetyEvidence = isRecord(result.safetyEvidence)
    ? (result.safetyEvidence as unknown as NonNullable<ScreeningWorklistRecord["safetyEvidence"]>)
    : undefined;
  const patientSafetyAssessment = isRecord(result.patientSafetyAssessment)
    ? (result.patientSafetyAssessment as unknown as NonNullable<ScreeningWorklistRecord["patientSafetyAssessment"]>)
    : undefined;
  const icsrAssessment = isRecord(result.icsrAssessment)
    ? (result.icsrAssessment as unknown as NonNullable<ScreeningWorklistRecord["icsrAssessment"]>)
    : undefined;
  const regulatoryEvidence = isRecord(result.regulatoryEvidence)
    ? (result.regulatoryEvidence as unknown as NonNullable<ScreeningWorklistRecord["regulatoryEvidence"]>)
    : undefined;
  const extractedSuspectEvidence = Array.isArray(result.extractedSuspectEvidence)
    ? (result.extractedSuspectEvidence
        .filter(isRecord) as unknown as NonNullable<ScreeningWorklistRecord["extractedSuspectEvidence"]>)
    : undefined;
  const companySuspectAssessments = Array.isArray(result.companySuspectAssessments)
    ? result.companySuspectAssessments
        .filter(isRecord) as unknown as NonNullable<ScreeningWorklistRecord["companySuspectAssessments"]>
    : undefined;

  return {
    packageId: row.package_id,
    packageKey: row.package_key,
    screeningResultId: row.result_id || undefined,
    resultVersion: row.result_version || 0,
    pmid: row.source_pmid || text(identity.pmid) || row.external_reference || "—",
    doi: row.source_doi || text(identity.doi) || undefined,
    title: row.source_title || text(identity.title, "—"),
    journal: row.source_journal || text(identity.journal, "—"),
    publicationDate: row.source_publication_date || text(identity.publicationDate, "—"),
    authors: list(row.source_authors),
    abstractText: row.source_abstract || "",
    productName: productName(row, result),
    countryOfInterest: text(row.product_context?.countryOfInterest, "Uncertain"),
    workflowState: row.workflow_state,
    contextStage: hasResult ? "SCREENING_AI" : "HITS_APPROVED",
    upstreamHitsResultVersion: row.hits_result_version || undefined,
    upstreamHitsDetectedEvents: hasResult ? undefined : list(hitsResult.detectedEvents),
    executionStatus: executionFailed ? "failed" : hasResult ? "completed" : "ready",
    decision: row.final_decision || decision(result.decision),
    confidence: confidence(effectiveConfidence),
    reason: reason(result.reason),
    findings: findings(result.findings),
    safetyEvidence,
    patientSafetyAssessment,
    icsrAssessment,
    regulatoryEvidence,
    extractedSuspectEvidence,
    companySuspectAssessments,
    qcRequired:
      executionFailed ||
      (hasResult && decision(result.decision) === "REVIEW") ||
      confidence(effectiveConfidence) < 80,
    reviewStatus: row.review_status || "pending",
    reviewVersion: row.review_version || 0,
    intakeExportId: row.intake_export_id || undefined,
    intakeExportVersion: row.intake_export_version || undefined,
    reviewComments: row.comments || undefined,
    reviewedAt: row.reviewed_at || undefined,
    reviewedBy: row.reviewed_by || undefined,
    aiExecution: isRecord(screeningPayload.aiExecution)
      ? screeningPayload.aiExecution
      : undefined,
    error: text(statePayload.error) || undefined,
  };
}

async function queueRow(input: {
  principal: RequestPrincipal;
  packageId: string;
}): Promise<ScreeningQueueRow> {
  const result = await getPostgresPool().query<ScreeningQueueRow>(
    `${queueSql()} AND package.id = $4 LIMIT 1`,
    [input.principal.tenantId, input.principal.workspaceId, input.principal.environment, input.packageId],
  );
  if (!result.rows[0]) throw new Error("Screening package was not found in the active tenant.");
  return result.rows[0];
}

function queueSql(): string {
  return `
    WITH latest_screening AS (
      SELECT DISTINCT ON (package_id)
        id, tenant_id, package_id, result_version,
        result_payload, confidence, created_at
      FROM screening_results
      WHERE tenant_id = $1
      ORDER BY package_id, result_version DESC, created_at DESC
    ), latest_hits AS (
      SELECT DISTINCT ON (package_id)
        id, tenant_id, package_id, result_version,
        result_payload, confidence, created_at
      FROM hits_results
      WHERE tenant_id = $1
      ORDER BY package_id, result_version DESC, created_at DESC
    ), latest_intake AS (
      SELECT DISTINCT ON (package_id) id, tenant_id, package_id, export_version
      FROM intake_input_exports
      WHERE tenant_id = $1
      ORDER BY package_id, export_version DESC, generated_at DESC
    )
    SELECT
      package.id AS package_id,
      package.package_key,
      package.external_reference,
      package.article_identity,
      package.product_context,
      workflow.workflow_state,
      workflow.state_payload,
      screening.id AS result_id,
      screening.result_version,
      screening.result_payload,
      screening.confidence,
      hits.id AS hits_result_id,
      hits.result_version AS hits_result_version,
      hits.result_payload AS hits_result_payload,
      hits.confidence AS hits_confidence,
      hits_review.review_status AS hits_review_status,
      review.review_status,
      review.final_decision,
      review.review_version,
      review.comments,
      review.human_assessment,
      review.reviewed_at,
      reviewer.display_name AS reviewed_by,
      intake.id AS intake_export_id,
      intake.export_version AS intake_export_version,
      source.pmid AS source_pmid,
      source.doi AS source_doi,
      source.title AS source_title,
      source.journal AS source_journal,
      source.publication_date::text AS source_publication_date,
      source.authors AS source_authors,
      source.abstract_text AS source_abstract
    FROM literature_packages package
    JOIN literature_workflow_state workflow
      ON workflow.package_id = package.id AND workflow.tenant_id = package.tenant_id
    LEFT JOIN latest_screening screening
      ON screening.package_id = package.id AND screening.tenant_id = package.tenant_id
    LEFT JOIN latest_hits hits
      ON hits.package_id = package.id AND hits.tenant_id = package.tenant_id
    LEFT JOIN hits_reviews hits_review
      ON hits_review.tenant_id = package.tenant_id
     AND hits_review.package_id = package.id
     AND hits_review.hits_result_id = hits.id
    LEFT JOIN screening_reviews review
      ON review.tenant_id = package.tenant_id
     AND review.package_id = package.id
     AND review.screening_result_id = screening.id
    LEFT JOIN application_users reviewer ON reviewer.id = review.reviewed_by
    LEFT JOIN latest_intake intake
      ON intake.package_id = package.id AND intake.tenant_id = package.tenant_id
    LEFT JOIN LATERAL (
      SELECT result.*
      FROM ad_hoc_literature_results result
      WHERE result.tenant_id = package.tenant_id
        AND result.evidence_package_id = package.id
      ORDER BY CASE WHEN result.pmid IS NOT NULL THEN 0 ELSE 1 END, result.created_at
      LIMIT 1
    ) source ON true
    WHERE package.tenant_id = $1
      AND package.workspace_id = $2::uuid
      AND package.environment = $3
      AND (
        workflow.workflow_state <> 'HITS_COMPLETE'
        OR hits_review.review_status = 'approved'
      )
      AND workflow.workflow_state IN (
        'HITS_COMPLETE', 'SCREENING_RUNNING', 'SCREENING_REVIEW',
        'SCREENING_COMPLETE', 'REVIEW_READY', 'REVIEW_IN_PROGRESS',
        'REVIEW_COMPLETE', 'INTAKE_INPUT_CREATED'
      )
  `;
}

function comparison(row: ScreeningQueueRow) {
  const payload = recordValue(row.result_payload);
  const ai = row.result_id ? recordValue(payload.result) : {};
  const regulatory = recordValue(ai.regulatoryEvidence);
  const execution = recordValue(payload.aiExecution);
  const evidence: {id:string;label:string;text:string}[] = [];
  const fields: {id:string;label:string;ai:string|null;human:string|null;evidenceIds:string[]}[] = [];
  const add = (id:string,label:string,value:unknown,human:unknown,quote?:unknown) => {
    const excerpt = text(quote);
    const evidenceIds:string[] = [];
    // Only link a verbatim excerpt verified against the stored source abstract.
    if(excerpt && row.source_abstract?.includes(excerpt)){
      evidence.push({id:id+"-source",label:"Source abstract excerpt",text:excerpt});
      evidenceIds.push(id+"-source");
    }
    fields.push({id,label,ai:text(value)||null,human:text(human)||null,evidenceIds});
  };
  add("decision","Screening decision",ai.decision,row.final_decision);
  add("reason","Screening reason",ai.reason,null);
  add("publication","Publication classification",regulatory.publicationClassification,null,regulatory.publicationClassificationEvidence);
  add("country","Country of incidence",regulatory.countryOfIncidence,null,regulatory.countryOfIncidenceEvidence);
  add("patient","Patient identifiability status",regulatory.patientPiiStatus,null,regulatory.patientPiiEvidence);
  add("review-note","Human review rationale",null,row.comments);
  if(row.source_abstract) evidence.push({id:"abstract",label:"Source abstract",text:row.source_abstract});
  return {id:row.package_id,title:row.source_title||text(row.article_identity?.title,"—"),
    aiVersion:row.result_id ? [text(execution.model),String(row.result_version)].filter(Boolean).join(" / ") : "—",
    humanAssessment:row.human_assessment,fields,evidence,screeningResultId:row.result_id,reviewVersion:row.review_version??0,reviewStatus:row.review_status,workflowState:row.workflow_state};
}

export async function listScreeningComparison(input:{principal:RequestPrincipal;limit:number;offset:number}) {
  if(!input.principal.workspaceId) throw new Error("Active workspace required.");
  const result=await getPostgresPool().query<ScreeningQueueRow>(
    `${queueSql()} ORDER BY package.updated_at DESC, package.id LIMIT $4 OFFSET $5`,
    [input.principal.tenantId,input.principal.workspaceId,input.principal.environment,input.limit,input.offset]
  );
  return result.rows.map(comparison);
}

export async function listScreeningRevisions(principal:RequestPrincipal,packageId:string) {
  await queueRow({principal,packageId});
  const result=await getPostgresPool().query<{id:string;occurred_at:Date;details:Record<string,unknown>}>(
    `SELECT a.id,a.occurred_at,a.details FROM audit_events a
      JOIN literature_packages p ON p.id=a.package_id AND p.tenant_id=a.tenant_id
      WHERE p.tenant_id=$1 AND p.workspace_id=$2 AND p.environment=$3 AND p.id=$4
      AND a.event_type='SCREENING_FIELD_REVISION'
      AND a.details->>'workspaceId'=$2::text AND a.details->>'environment'=$3::text
      ORDER BY a.occurred_at,a.id`,
    [principal.tenantId,principal.workspaceId,principal.environment,packageId]);
  return result.rows.map(a=>({
    id:a.id,timestamp:a.occurred_at.toISOString(),
    revisionNumber:a.details.revisionNumber,actor:a.details.actor,
    fieldId:a.details.fieldId,fieldLabel:a.details.fieldLabel,
    previousValue:a.details.previousValue,newValue:a.details.newValue,
    reason:a.details.reason,status:a.details.status,previousVerified:a.details.previousVerified,newVerified:a.details.newVerified,mode:a.details.mode,screeningResultId:a.details.screeningResultId
  }));
}

export async function listScreeningWorklist(input: {
  principal: RequestPrincipal;
  limit?: number;
}): Promise<ScreeningWorklistRecord[]> {
  const limit = Math.max(1, Math.min(input.limit ?? 250, 500));
  const result = await getPostgresPool().query<ScreeningQueueRow>(
    `${queueSql()} ORDER BY package.updated_at DESC, package.id LIMIT $4`,
    [input.principal.tenantId, input.principal.workspaceId, input.principal.environment, limit],
  );
  return result.rows.map(mapQueueRow);
}

async function updateWorkflow(input: {
  principal: RequestPrincipal;
  packageId: string;
  state: "SCREENING_RUNNING" | "SCREENING_REVIEW";
  payload: Record<string, unknown>;
  eventType: string;
  outcome: string;
  proof: LeaseProof;
}): Promise<void> {
  const client = await getPostgresPool().connect();
  try {
    await client.query("BEGIN");
    await requireMutationLease(client,input.packageId,input.principal,"SCREENING",input.proof);
    await client.query(
      `UPDATE literature_packages SET status = $3, updated_at = now()
       WHERE id = $1 AND tenant_id = $2`,
      [input.packageId, input.principal.tenantId, input.state],
    );
    await client.query(
      `UPDATE literature_workflow_state
       SET workflow_state = $3, state_version = state_version + 1,
           state_payload = state_payload || $4::jsonb,
           updated_by = $5, updated_at = now()
       WHERE package_id = $1 AND tenant_id = $2`,
      [
        input.packageId,
        input.principal.tenantId,
        input.state,
        JSON.stringify(input.payload),
        input.principal.userId,
      ],
    );
    await client.query(
      `INSERT INTO audit_events (
         tenant_id, package_id, actor_id, event_type,
         event_category, outcome, details
       ) VALUES ($1, $2, $3, $4, 'LITERATURE_SCREENING', $5, $6::jsonb)`,
      [
        input.principal.tenantId,
        input.packageId,
        input.principal.userId,
        input.eventType,
        input.outcome,
        JSON.stringify(input.payload),
      ],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function executeScreening(input: {
  principal: RequestPrincipal;
  request: ExecuteScreeningInput & Partial<LeaseProof>;
}): Promise<ScreeningWorklistRecord> {
  const auditReason = validateAuditReason(input.request.reason);
  if (!auditReason.valid) {
    throw new Error(auditReason.message || "A specific audit reason is required.");
  }

  const row = await queueRow({ principal: input.principal, packageId: input.request.packageId });
  if (row.workflow_state !== "HITS_COMPLETE" && row.workflow_state !== "SCREENING_REVIEW") {
    throw new Error(`Screening cannot run from workflow state ${row.workflow_state}.`);
  }
  const correlationId = `screening-${randomUUID()}`;
  await updateWorkflow({
    principal: input.principal,
    packageId: row.package_id,
    state: "SCREENING_RUNNING",
    payload: {
      screeningStartedAt: new Date().toISOString(),
      correlationId,
      reason: auditReason.reason,
    },
    eventType: "SCREENING_EXECUTION_STARTED",
    outcome: "started",
    proof: {lock_token:input.request.lock_token??"",fencing_token:input.request.fencing_token??""},
  });

  const request: ScreeningRequest = {
    tenantId: input.principal.tenantId,
    correlationId,
    article: {
      pmid: row.source_pmid || row.external_reference || row.package_key,
      doi: row.source_doi || undefined,
      title: row.source_title || text(row.article_identity?.title, "Untitled article"),
      abstract: row.source_abstract || "",
      authors: list(row.source_authors),
      journal: row.source_journal || undefined,
      publicationDate: row.source_publication_date || undefined,
      country: text(row.product_context?.countryOfInterest) || undefined,
    },
  };

  try {
    const aiResponse = await screeningAgent.screen(request);
    const validated = screeningValidator.validate(aiResponse);
    const client = await getPostgresPool().connect();

    try {
      await client.query("BEGIN");
      await requireMutationLease(client,row.package_id,input.principal,"SCREENING",{lock_token:input.request.lock_token??"",fencing_token:input.request.fencing_token??""});
      const execution = await client.query<{ id: string }>(
        `INSERT INTO ai_executions (
           tenant_id, package_id, execution_type, provider, model, request_id,
           input_sha256, status, latency_ms, token_usage, created_at, completed_at
         ) VALUES ($1, $2, 'screening', $3, $4, $5, $6, 'succeeded', $7, $8::jsonb, now(), now())
         RETURNING id`,
        [
          input.principal.tenantId,
          row.package_id,
          aiResponse.aiExecution.provider,
          aiResponse.aiExecution.model,
          aiResponse.aiExecution.requestId,
          createHash("sha256").update(JSON.stringify(request.article)).digest("hex"),
          aiResponse.aiExecution.latencyMs,
          JSON.stringify({
            promptTokens: aiResponse.aiExecution.promptTokens,
            completionTokens: aiResponse.aiExecution.completionTokens,
            totalTokens: aiResponse.aiExecution.totalTokens,
            attempts: aiResponse.aiExecution.attempts,
          }),
        ],
      );
      const version = await client.query<{ next_version: number }>(
        `SELECT COALESCE(MAX(result_version), 0) + 1 AS next_version
         FROM screening_results WHERE package_id = $1`,
        [row.package_id],
      );
      const nextVersion = Number(version.rows[0].next_version);
      const stored = await client.query<{ id: string }>(
        `INSERT INTO screening_results (
           tenant_id, package_id, execution_id, result_version,
           decision, result_payload, confidence
         ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7) RETURNING id`,
        [
          input.principal.tenantId,
          row.package_id,
          execution.rows[0].id,
          nextVersion,
          validated.decision,
          JSON.stringify({
            result: validated,
            aiExecution: aiResponse.aiExecution,
            generatedAt: validated.screenedAt,
            article: request.article,
          }),
          validated.confidence / 100,
        ],
      );
      await client.query(
        `UPDATE literature_packages SET status = 'SCREENING_REVIEW', updated_at = now()
         WHERE id = $1 AND tenant_id = $2`,
        [row.package_id, input.principal.tenantId],
      );
      await client.query(
        `UPDATE literature_workflow_state
         SET workflow_state = 'SCREENING_REVIEW', state_version = state_version + 1,
             state_payload = state_payload || $3::jsonb,
             updated_by = $4, updated_at = now()
         WHERE package_id = $1 AND tenant_id = $2`,
        [
          row.package_id,
          input.principal.tenantId,
          JSON.stringify({
            screeningResultId: stored.rows[0].id,
            screeningResultVersion: nextVersion,
            screeningDecision: validated.decision,
            screeningExecutionReason: auditReason.reason,
            screeningCompletedAt: validated.screenedAt,
            screeningExecutionFailed: false,
            error: null,
            correlationId,
          }),
          input.principal.userId,
        ],
      );
      await client.query(
        `INSERT INTO audit_events (
           tenant_id, package_id, actor_id, event_type, event_category,
           outcome, request_id, correlation_id, details
         ) VALUES ($1, $2, $3, 'SCREENING_EXECUTION_COMPLETED',
           'LITERATURE_SCREENING', 'success', $4, $5, $6::jsonb)`,
        [
          input.principal.tenantId,
          row.package_id,
          input.principal.userId,
          aiResponse.aiExecution.requestId,
          correlationId,
          JSON.stringify({
            screeningResultId: stored.rows[0].id,
            resultVersion: nextVersion,
            decision: validated.decision,
            confidence: validated.confidence,
          }),
        ],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown Screening execution error.";
    await updateWorkflow({
      principal: input.principal,
      packageId: row.package_id,
      state: "SCREENING_REVIEW",
      payload: {
        screeningExecutionFailed: true,
        screeningFailedAt: new Date().toISOString(),
        qcRequired: true,
        error: message,
        correlationId,
      },
      eventType: "SCREENING_EXECUTION_FAILED",
      outcome: "failure",
      proof: {lock_token:input.request.lock_token??"",fencing_token:input.request.fencing_token??""},
    });
    throw error;
  }

  return mapQueueRow(await queueRow({ principal: input.principal, packageId: row.package_id }));
}


const assessmentKeys = ["articleType","suspectProducts","safetyInformation","countriesOfIncidence","inclusionCriteria","exclusionReason","specialSituations","aggregateInclusion","fullTextRequired","patients","causality","icsrValidity","screeningDecision","qcRationale"] as const;
type AssessmentKey = typeof assessmentKeys[number];
const arrayKeys = new Set<string>(["suspectProducts","countriesOfIncidence","inclusionCriteria","specialSituations"]);
function validValue(key:AssessmentKey,v:unknown):boolean {
 if(v===null)return true;
 if(arrayKeys.has(key))return Array.isArray(v)&&v.every(x=>typeof x==="string");
 if(key==="patients"||key==="causality"||key==="icsrValidity"){
  if(!Array.isArray(v))return false;
  return v.every(x=>isRecord(x)&&typeof x.patientId==="string"&&x.patientId.trim().length>0&&
   (key==="patients"?Object.keys(x).every(k=>["patientId","information","identifiability"].includes(k))&&[x.information,x.identifiability].every(y=>y===null||typeof y==="string"):
   typeof x.assessment==="string"&&(key==="icsrValidity"?Object.keys(x).every(k=>["patientId","assessment"].includes(k)):typeof x.productId==="string"&&typeof x.eventId==="string"&&Object.keys(x).every(k=>["patientId","productId","eventId","assessment"].includes(k)))));
 }
 return typeof v==="string"&&(key!=="screeningDecision"||["INCLUDE","EXCLUDE","REVIEW"].includes(v));
}
export function validHumanAssessment(v:unknown):v is HumanAssessment {
 return isRecord(v)&&v.schemaVersion===1&&Object.keys(v).length===assessmentKeys.length+1&&assessmentKeys.every(k=>{
  const f=v[k];return isRecord(f)&&Object.keys(f).length===3&&validValue(k,f.value)&&typeof f.verified==="boolean"&&(f.correctionReason===null||typeof f.correctionReason==="string");
 });
}
function canonical(v:unknown):string {
 if(Array.isArray(v))return "["+v.map(canonical).join(",")+"]";
 if(isRecord(v))return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}";
 return JSON.stringify(v)??"null";
}
function normalizeAssessment(next:HumanAssessment,previous:unknown):HumanAssessment {
 const old=recordValue(previous);
 const result={schemaVersion:1} as HumanAssessment;
 for(const k of assessmentKeys){
  const field=next[k] as QCField<unknown>;
  const prior=recordValue(old[k]);
  const changed=!Object.hasOwn(prior,"value")||canonical(prior.value)!==canonical(field.value);
  if(changed&&Object.hasOwn(prior,"value")&&!field.correctionReason?.trim())throw new LeaseError(409,"CORRECTION_REASON_REQUIRED","Correction reason required for "+k);
  Object.assign(result,{[k]:{value:field.value,verified:changed?false:field.verified,correctionReason:field.correctionReason?.trim()||null}});
 }
 return result;
}

export async function saveScreeningReview(input: {
  principal: RequestPrincipal;
  review: SaveScreeningReviewInput & Partial<LeaseProof>;
}): Promise<ScreeningWorkflowMutation> {
  const review = input.review;
  const draft=review.mode==="draft";
  if(review.mode!==undefined&&review.mode!=="draft"&&review.mode!=="submit")throw new LeaseError(409,"INVALID_MODE","Invalid review mode.");
  if(review.humanAssessment!==undefined&&!validHumanAssessment(review.humanAssessment))throw new LeaseError(409,"INVALID_ASSESSMENT","Invalid human assessment.");
  if (!review.packageId?.trim() || !review.screeningResultId?.trim()) {
    throw new Error("packageId and screeningResultId are required.");
  }
  if (!review.comments?.trim() || review.comments.trim().length < 3) {
    throw new Error("A screening review rationale is required.");
  }
  if (!["pending", "approved", "excluded", "flagged"].includes(review.status)) {
    throw new Error("Invalid screening review status.");
  }
  if (review.status === "approved" && review.finalDecision !== "INCLUDE") {
    throw new Error("Only an INCLUDE Screening decision can be finalized as approved.");
  }
  if (review.status === "excluded" && review.finalDecision !== "EXCLUDE") {
    throw new Error("Excluded Screening review must carry a final EXCLUDE decision.");
  }
  if (
    (review.status === "flagged" || review.status === "pending") &&
    review.finalDecision !== "REVIEW"
  ) {
    throw new Error("Pending or flagged Screening review must remain REVIEW.");
  }
  const workflowState =
    draft ? "SCREENING_REVIEW" : review.status === "approved"
      ? "REVIEW_READY"
      : review.status === "excluded"
        ? "SCREENING_COMPLETE"
        : "SCREENING_REVIEW";
  const client = await getPostgresPool().connect();

  try {
    await client.query("BEGIN");
    await requireMutationLease(client,review.packageId,input.principal,"SCREENING",{lock_token:review.lock_token??"",fencing_token:review.fencing_token??""});
    const target = await client.query<{
      id: string;
      result_payload: Record<string, unknown>;
    }>(
      `SELECT result.id, result.result_payload
       FROM screening_results result
       JOIN literature_packages package ON package.id = result.package_id
       WHERE result.tenant_id = $1 AND package.tenant_id = $1 AND package.id = $2 AND result.id = $3
       AND package.workspace_id = $4 AND package.environment = $5
       AND NOT EXISTS (SELECT 1 FROM screening_results newer WHERE newer.tenant_id=result.tenant_id AND newer.package_id=result.package_id AND newer.result_version>result.result_version)
       AND EXISTS (SELECT 1 FROM literature_workflow_state w WHERE w.package_id=package.id AND w.tenant_id=package.tenant_id AND w.workflow_state='SCREENING_REVIEW')
       FOR UPDATE OF result, package`,
      [input.principal.tenantId, review.packageId, review.screeningResultId,input.principal.workspaceId,input.principal.environment],
    );
    if (!target.rows[0]) throw new LeaseError(409,"STALE_RESULT","Screening result is no longer available for QC.");

    // Follow-up: reconcile this eligibility gate with Human QC; it currently reads stored AI assessments.
    if (!draft && review.status === "approved" && review.finalDecision === "INCLUDE") {
      const storedPayload = recordValue(target.rows[0].result_payload);
      const storedResult = recordValue(storedPayload.result);
      const companyAssessments = Array.isArray(storedResult.companySuspectAssessments)
        ? (storedResult.companySuspectAssessments.filter(isRecord) as unknown as Parameters<typeof finalIncludeEligibility>[0])
        : [];
      const eligibility = finalIncludeEligibility(companyAssessments);
      if (!eligibility.eligible) {
        throw new Error(
          `Screening INCLUDE cannot be finalized: ${eligibility.reason}`,
        );
      }
    }

    const existing = await client.query<{ review_version: number;final_decision:string;comments:string|null;review_status:string;human_assessment:unknown }>(
      `SELECT review_version,final_decision,comments,review_status,human_assessment FROM screening_reviews
       WHERE tenant_id = $1 AND package_id = $2 AND screening_result_id = $3
       FOR UPDATE`,
      [input.principal.tenantId, review.packageId, review.screeningResultId],
    );
    const currentVersion = existing.rows[0]?.review_version ?? 0;
    if (!Number.isSafeInteger(review.expectedVersion) || review.expectedVersion !== currentVersion) {
      throw new LeaseError(409,"VERSION_CONFLICT",
        `Screening review version conflict. Expected ${review.expectedVersion}, current version is ${currentVersion}.`,
      );
    }
    const priorAssessment=existing.rows[0]?.human_assessment;
    const assessment=review.humanAssessment?normalizeAssessment(review.humanAssessment,priorAssessment):undefined;
    if(!draft&&((assessment&&assessmentKeys.some(k=>!assessment[k].verified))||(!assessment&&Object.keys(recordValue(priorAssessment)).length>0)))throw new LeaseError(409,"VERIFICATION_REQUIRED","Explicit verification of all assessment fields is required.");
    if(assessment&&!draft&&(assessment.screeningDecision.value!==review.finalDecision||assessment.qcRationale.value!==review.comments.trim()))throw new LeaseError(409,"ASSESSMENT_MISMATCH","Assessment disposition and rationale must match review.");
    const saved = await client.query<{ review_version: number }>(
      `INSERT INTO screening_reviews (
         tenant_id, package_id, screening_result_id, review_status,
         final_decision, comments, reviewed_by, reviewed_at, review_version, human_assessment
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, now(), 1, COALESCE($8::jsonb,'{}'::jsonb))
       ON CONFLICT (tenant_id, package_id, screening_result_id)
       DO UPDATE SET
         human_assessment = COALESCE($8::jsonb,screening_reviews.human_assessment),
         review_status = EXCLUDED.review_status,
         final_decision = EXCLUDED.final_decision,
         comments = EXCLUDED.comments,
         reviewed_by = EXCLUDED.reviewed_by,
         reviewed_at = now(),
         review_version = screening_reviews.review_version + 1,
         updated_at = now()
       RETURNING review_version`,
      [
        input.principal.tenantId,
        review.packageId,
        review.screeningResultId,
        draft ? "pending" : review.status,
        draft ? "REVIEW" : review.finalDecision,
        review.comments.trim(),
        input.principal.userId,
        assessment?JSON.stringify(assessment):null,
      ],
    );
    if(!draft){
    await client.query(
      `UPDATE literature_packages SET status = $3, updated_at = now()
       WHERE id = $1 AND tenant_id = $2`,
      [review.packageId, input.principal.tenantId, workflowState],
    );
    await client.query(
      `UPDATE literature_workflow_state
       SET workflow_state = $3, state_version = state_version + 1,
           state_payload = state_payload || $4::jsonb,
           updated_by = $5, updated_at = now()
       WHERE package_id = $1 AND tenant_id = $2`,
      [
        review.packageId,
        input.principal.tenantId,
        workflowState,
        JSON.stringify({
          screeningReviewStatus: review.status,
          screeningFinalDecision: review.finalDecision,
          screeningReviewVersion: saved.rows[0].review_version,
          screeningReviewedAt: new Date().toISOString(),
        }),
        input.principal.userId,
      ],
    );
    if (review.status === "approved" && review.finalDecision === "INCLUDE") {
      const workspace = await client.query<{ id: string }>(
        `INSERT INTO literature_review_workspaces (
           tenant_id, package_id, screening_result_id, status,
           patient_segmentation_status, labeling_status, causality_status,
           mr_review_status, created_by, updated_by
         ) VALUES ($1, $2, $3, 'READY', 'PENDING', 'NOT_CONFIGURED',
           'NOT_CONFIGURED', 'PENDING', $4, $4)
         ON CONFLICT (tenant_id, package_id, screening_result_id)
         DO UPDATE SET updated_by = EXCLUDED.updated_by, updated_at = now()
         RETURNING id`,
        [
          input.principal.tenantId,
          review.packageId,
          review.screeningResultId,
          input.principal.userId,
        ],
      );
      await client.query(
        `INSERT INTO audit_events (
           tenant_id, package_id, actor_id, event_type,
           event_category, outcome, details
         ) VALUES ($1, $2, $3, 'REVIEW_WORKSPACE_CREATED',
           'LITERATURE_REVIEW', 'success', $4::jsonb)`,
        [
          input.principal.tenantId,
          review.packageId,
          input.principal.userId,
          JSON.stringify({
            reviewWorkspaceId: workspace.rows[0].id,
            screeningResultId: review.screeningResultId,
            workflowState: "REVIEW_READY",
            patientSegmentationStatus: "PENDING",
            labelingStatus: "NOT_CONFIGURED",
            causalityStatus: "NOT_CONFIGURED",
            mrReviewStatus: "PENDING",
          }),
        ],
      );
    }

    }
    await client.query(
      `INSERT INTO audit_events (
         tenant_id, package_id, actor_id, event_type,
         event_category, outcome, details
       ) VALUES ($1, $2, $3, 'SCREENING_REVIEW_SAVED',
         'LITERATURE_SCREENING', 'success', $4::jsonb)`,
      [
        input.principal.tenantId,
        review.packageId,
        input.principal.userId,
        JSON.stringify({
          screeningResultId: review.screeningResultId,
          reviewStatus: review.status,
          finalDecision: review.finalDecision,
          reviewVersion: saved.rows[0].review_version,
          workflowState,
          comments: review.comments.trim(),
        }),
      ],
    );
    const previous=existing.rows[0];
    const actor=await client.query<{display_name:string}>(`SELECT display_name FROM application_users WHERE id=$1`,[input.principal.userId]);
    if(assessment){
      for(const key of assessmentKeys){
        const old=recordValue(recordValue(priorAssessment)[key]);
        const next=assessment[key];
        if(canonical(old.value)===canonical(next.value)&&(old.verified===true)===next.verified&&old.correctionReason===next.correctionReason)continue;
        await client.query(`INSERT INTO audit_events(tenant_id,package_id,actor_id,event_type,event_category,outcome,details)
          VALUES($1,$2,$3,'SCREENING_FIELD_REVISION','LITERATURE_SCREENING','success',$4::jsonb)`,
          [input.principal.tenantId,review.packageId,input.principal.userId,JSON.stringify({
            workspaceId:input.principal.workspaceId,environment:input.principal.environment,
            screeningResultId:review.screeningResultId,revisionNumber:saved.rows[0].review_version,
            actor:{kind:"human",id:input.principal.userId,name:actor.rows[0]?.display_name||input.principal.userId},
            fieldId:key,fieldLabel:key,previousValue:old.value??null,newValue:next.value,
            previousVerified:old.verified===true,newVerified:next.verified,reason:next.correctionReason,
            timestamp:new Date().toISOString(),mode:draft?"draft":"submit"
          })]);
      }
    }
    for(const [fieldId,fieldLabel,previousValue,newValue] of [
      ["decision","Screening decision",previous?.final_decision??null,draft?"REVIEW":review.finalDecision],
      ["review-note","Human review rationale",previous?.comments??null,review.comments.trim()],
      ["status","Review status",previous?.review_status??null,draft?"pending":review.status],
    ]){
      if(previousValue===newValue)continue;
      await client.query(`INSERT INTO audit_events(tenant_id,package_id,actor_id,event_type,event_category,outcome,details)
        VALUES($1,$2,$3,'SCREENING_FIELD_REVISION','LITERATURE_SCREENING','success',$4::jsonb)`,
        [input.principal.tenantId,review.packageId,input.principal.userId,JSON.stringify({
          workspaceId:input.principal.workspaceId,environment:input.principal.environment,
          screeningResultId:review.screeningResultId,revisionNumber:saved.rows[0].review_version,
          actor:{kind:"human",id:input.principal.userId,name:actor.rows[0]?.display_name||input.principal.userId},
          fieldId,fieldLabel,previousValue,newValue,reason:review.comments.trim(),status:review.status
        })]);
    }
    await client.query("COMMIT");

    return {
      packageId: review.packageId,
      screeningResultId: review.screeningResultId,
      workflowState,
      reviewStatus: draft?"pending":review.status,
      finalDecision: draft?"REVIEW":review.finalDecision,
      reviewVersion: saved.rows[0].review_version,
      mode:draft?"draft":"submit",
      humanAssessment:assessment,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
