import "server-only";

import { getPostgresPool } from "@/lib/database/postgres";
import { activeReviewReferenceData } from "@/lib/literature/review/review-reference-service";
import type { PatientExtractionExecution } from "@/lib/literature/review/patient-extraction-types";
import type { RequestPrincipal } from "@/lib/rbac/request-principal";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

export interface ReviewWorklistRecord {
  workspaceId: string;
  packageId: string;
  packageKey: string;
  pmid: string;
  title: string;
  workflowState: string;
  workspaceStatus: string;
  patientSegmentationStatus: string;
  patientCount?: number;
  labelingStatus: string;
  causalityStatus: string;
  mrReviewStatus: string;
  products: string[];
  clinicalEvents: string[];
  screeningDecision: string;
  screeningReviewedAt?: string;
  screeningReviewedBy?: string;
}

export async function listReviewWorklist(input: {
  principal: RequestPrincipal;
  limit?: number;
}): Promise<ReviewWorklistRecord[]> {
  const limit = Math.max(1, Math.min(input.limit ?? 250, 500));
  const result = await getPostgresPool().query<Record<string, unknown>>(
    `
      WITH latest_screening AS (
        SELECT DISTINCT ON (package_id)
          id, tenant_id, package_id, result_version, result_payload, created_at
        FROM screening_results
        WHERE tenant_id = $1
        ORDER BY package_id, result_version DESC, created_at DESC
      )
      SELECT
        workspace.id AS workspace_id,
        workspace.status AS workspace_status,
        workspace.patient_segmentation_status,
        workspace.patient_count,
        workspace.labeling_status,
        workspace.causality_status,
        workspace.mr_review_status,
        package.id AS package_id,
        package.package_key,
        package.external_reference,
        package.article_identity,
        workflow.workflow_state,
        screening.result_payload,
        review.final_decision AS screening_final_decision,
        review.reviewed_at::text AS screening_reviewed_at,
        reviewer.display_name AS screening_reviewed_by
      FROM literature_review_workspaces workspace
      JOIN literature_packages package
        ON package.id = workspace.package_id
       AND package.tenant_id = workspace.tenant_id
      JOIN literature_workflow_state workflow
        ON workflow.package_id = package.id
       AND workflow.tenant_id = package.tenant_id
      JOIN latest_screening screening
        ON screening.id = workspace.screening_result_id
       AND screening.tenant_id = workspace.tenant_id
      JOIN screening_reviews review
        ON review.tenant_id = workspace.tenant_id
       AND review.package_id = package.id
       AND review.screening_result_id = screening.id
      LEFT JOIN application_users reviewer ON reviewer.id = review.reviewed_by
      WHERE workspace.tenant_id = $1
        AND package.workspace_id = $2
        AND package.environment = $3
        AND review.review_status = 'approved'
        AND review.final_decision = 'INCLUDE'
      ORDER BY workspace.updated_at DESC
      LIMIT $4
    `,
    [input.principal.tenantId, input.principal.workspaceId, input.principal.environment, limit],
  );

  return result.rows.map((row) => {
    const article = isRecord(row.article_identity) ? row.article_identity : {};
    const payload = isRecord(row.result_payload) ? row.result_payload : {};
    const screening = isRecord(payload.result) ? payload.result : {};
    const companyAssessments = Array.isArray(screening.companySuspectAssessments)
      ? screening.companySuspectAssessments.filter(isRecord)
      : [];
    const products = [
      ...new Set(
        companyAssessments
          .map((assessment) => text(assessment.reportedProduct))
          .filter(Boolean),
      ),
    ];
    const regulatoryEvidence = isRecord(screening.regulatoryEvidence)
      ? screening.regulatoryEvidence
      : {};
    const clinicalEvents = Array.isArray(regulatoryEvidence.clinicalEvents)
      ? regulatoryEvidence.clinicalEvents
          .filter(isRecord)
          .map((event) => text(event.event))
          .filter(Boolean)
      : stringList(screening.detectedEvents);

    return {
      workspaceId: String(row.workspace_id),
      packageId: String(row.package_id),
      packageKey: String(row.package_key),
      pmid:
        text(article.pmid) ||
        text(row.external_reference, "—"),
      title: text(article.title, "Untitled article"),
      workflowState: text(row.workflow_state, "REVIEW_READY"),
      workspaceStatus: text(row.workspace_status, "READY"),
      patientSegmentationStatus: text(row.patient_segmentation_status, "PENDING"),
      patientCount:
        row.patient_count === null || row.patient_count === undefined
          ? undefined
          : Number(row.patient_count),
      labelingStatus: text(row.labeling_status, "NOT_CONFIGURED"),
      causalityStatus: text(row.causality_status, "NOT_CONFIGURED"),
      mrReviewStatus: text(row.mr_review_status, "PENDING"),
      products,
      clinicalEvents,
      screeningDecision: text(row.screening_final_decision, "INCLUDE"),
      screeningReviewedAt: text(row.screening_reviewed_at) || undefined,
      screeningReviewedBy: text(row.screening_reviewed_by) || undefined,
    };
  });
}


export async function listMedicalReviewComparison(input: {
  principal: RequestPrincipal; limit: number; offset: number;
}) {
  const {principal,limit,offset}=input;
  if(!principal.workspaceId || !principal.environment) throw new Error("Active workspace required.");
  const result=await getPostgresPool().query<Record<string,unknown>>(
    `SELECT w.id, p.id AS package_id,p.article_identity,s.result_payload,s.result_version,
      q.final_decision AS qc_decision,q.comments AS qc_comments,q.review_version AS qc_version,
      w.mr_review_status,workflow.workflow_state,
      m.review_version,m.final_decision AS medical_decision,m.comments AS medical_comments,
      m.reviewed_by, u.display_name AS reviewer_name
    FROM literature_review_workspaces w
    JOIN literature_packages p ON p.id=w.package_id AND p.tenant_id=w.tenant_id
    JOIN literature_workflow_state workflow ON workflow.package_id=p.id AND workflow.tenant_id=p.tenant_id
    JOIN screening_results s ON s.id=w.screening_result_id AND s.package_id=p.id AND s.tenant_id=p.tenant_id
    JOIN screening_reviews q ON q.screening_result_id=s.id AND q.package_id=p.id AND q.tenant_id=p.tenant_id
    LEFT JOIN literature_medical_reviews m ON m.review_workspace_id=w.id AND m.tenant_id=w.tenant_id
    LEFT JOIN application_users u ON u.id=m.reviewed_by
    WHERE p.tenant_id=$1 AND p.workspace_id=$2 AND p.environment=$3
      AND q.review_status='approved' AND q.final_decision='INCLUDE'
      AND NOT EXISTS (SELECT 1 FROM screening_results newer
        WHERE newer.tenant_id=p.tenant_id AND newer.package_id=p.id
        AND (newer.result_version,newer.created_at)>(s.result_version,s.created_at))
    ORDER BY w.updated_at DESC,w.id DESC LIMIT $4 OFFSET $5`,
    [principal.tenantId,principal.workspaceId,principal.environment,limit,offset]);
  return result.rows.map(row=>{
    const article=isRecord(row.article_identity)?row.article_identity:{};
    const payload=isRecord(row.result_payload)?row.result_payload:{};
    const ai=isRecord(payload.result)?payload.result:{};
    const abstract=text(article.abstractText);
    const evidence=abstract?[{id:"abstract",label:"Stored source abstract",text:abstract}]:[];
    const field=(id:string,label:string,a:unknown,q:unknown,m:unknown)=>({
      id,label,category:"other" as const,ai:text(a)||null,qc:text(q)||null,medical:text(m)||null,evidenceIds:[] as string[]
    });
    return {
      id:String(row.id),articleId:String(row.package_id),title:text(article.title,"Untitled article"),
      version:Number(row.review_version??0),aiVersion:String(row.result_version),
      qcVersion:Number(row.qc_version),reviewStatus:text(row.mr_review_status),workflowState:text(row.workflow_state),
      aiSummary:text(ai.reason)||null,
      reviewer:row.reviewed_by?{id:String(row.reviewed_by),name:text(row.reviewer_name,String(row.reviewed_by))}:undefined,
      fields:[
        field("decision","Screening decision / medical disposition",ai.decision,row.qc_decision,row.medical_decision),
        field("rationale","Assessment rationale",ai.reason,row.qc_comments,row.medical_comments),
      ],
      evidence
    };
  });
}

export interface ReviewWorkspaceDetail extends ReviewWorklistRecord {
  patientSegments: unknown[];
  labelAssessments: Array<{
    id: string;
    patientSegmentKey: string;
    reportedProduct: string;
    clinicalEvent: string;
    conclusion: string;
    referenceLabelKey?: string;
    referenceLabelVersion?: string;
    referenceEffectiveDate?: string;
    evidence?: string;
    rationale?: string;
  }>;
  causalityAssessments: Array<{
    id: string;
    patientSegmentKey: string;
    reportedProduct: string;
    clinicalEvent: string;
    methodKey?: string;
    methodVersion?: string;
    conclusion: string;
    evidence?: string;
    rationale?: string;
  }>;
  medicalReview?: {
    reviewStatus: string;
    finalDecision?: string;
    comments?: string;
    reviewedBy?: string;
    reviewedAt?: string;
    reviewVersion: number;
  };
  article: Record<string, unknown>;
  screeningResult: Record<string, unknown>;
  labelReferences: Awaited<ReturnType<typeof activeReviewReferenceData>>["labelReferences"];
  causalityMethods: Awaited<ReturnType<typeof activeReviewReferenceData>>["causalityMethods"];
  latestPatientExtraction?: PatientExtractionExecution;
}

export async function getReviewWorkspaceDetail(input: {
  principal: RequestPrincipal;
  workspaceId: string;
}): Promise<ReviewWorkspaceDetail> {
  const worklist = await listReviewWorklist({ principal: input.principal, limit: 500 });
  const base = worklist.find((record) => record.workspaceId === input.workspaceId);
  if (!base) throw new Error("Review workspace was not found in the active tenant.");

  const pool = getPostgresPool();
  const referenceData = await activeReviewReferenceData(input.principal.tenantId);
  const detail = await pool.query<Record<string, unknown>>(
    `SELECT
       workspace.patient_segments,
       package.article_identity,
       package.product_context,
       screening.result_payload,
       medical_review.review_status,
       medical_review.final_decision,
       medical_review.comments,
       medical_review.review_version,
       medical_review.reviewed_at::text AS medical_reviewed_at,
       mr.display_name AS medical_reviewer
     FROM literature_review_workspaces workspace
     JOIN literature_packages package
       ON package.id = workspace.package_id
      AND package.tenant_id = workspace.tenant_id
     JOIN screening_results screening
       ON screening.id = workspace.screening_result_id
      AND screening.tenant_id = workspace.tenant_id
     LEFT JOIN literature_medical_reviews medical_review
       ON medical_review.tenant_id = workspace.tenant_id
      AND medical_review.review_workspace_id = workspace.id
     LEFT JOIN application_users mr ON mr.id = medical_review.reviewed_by
     WHERE workspace.tenant_id = $1 AND workspace.id = $2
     LIMIT 1`,
    [input.principal.tenantId, input.workspaceId],
  );
  if (!detail.rows[0]) throw new Error("Review workspace detail was not found.");

  const labels = await pool.query<Record<string, unknown>>(
    `SELECT id, patient_segment_key, reported_product, clinical_event,
            conclusion, reference_label_key, reference_label_version,
            reference_effective_date::text AS reference_effective_date,
            evidence, rationale
     FROM literature_label_assessments
     WHERE tenant_id = $1 AND review_workspace_id = $2
     ORDER BY assessed_at, id`,
    [input.principal.tenantId, input.workspaceId],
  );

  const causality = await pool.query<Record<string, unknown>>(
    `SELECT id, patient_segment_key, reported_product, clinical_event,
            method_key, method_version, conclusion, evidence, rationale
     FROM literature_causality_assessments
     WHERE tenant_id = $1 AND review_workspace_id = $2
     ORDER BY assessed_at, id`,
    [input.principal.tenantId, input.workspaceId],
  );

  const extraction = await pool.query<Record<string, unknown>>(
    `SELECT id, run_version, extraction_payload, source_sha256,
            provider, model, request_id, created_at::text AS created_at
     FROM literature_patient_extraction_runs
     WHERE tenant_id = $1 AND review_workspace_id = $2
     ORDER BY run_version DESC, created_at DESC
     LIMIT 1`,
    [input.principal.tenantId, input.workspaceId],
  );

  const row = detail.rows[0];
  const payload = isRecord(row.result_payload) ? row.result_payload : {};
  const screeningResult = isRecord(payload.result) ? payload.result : {};
  const productContext = isRecord(row.product_context) ? row.product_context : {};
  const articleIdentity = isRecord(row.article_identity) ? row.article_identity : {};
  const validationFixture =
    productContext.validationFixture === true ||
    articleIdentity.validationFixture === true;
  const allowedUsageScope = validationFixture ? "VALIDATION_ONLY" : "PRODUCTION";
  const evidenceText = (value: unknown) => {
    if (!isRecord(value)) return undefined;
    return text(value.sourceText) || undefined;
  };

  return {
    ...base,
    patientSegments: Array.isArray(row.patient_segments) ? row.patient_segments : [],
    article: articleIdentity,
    screeningResult,
    labelAssessments: labels.rows.map((label) => ({
      id: String(label.id),
      patientSegmentKey: text(label.patient_segment_key),
      reportedProduct: text(label.reported_product),
      clinicalEvent: text(label.clinical_event),
      conclusion: text(label.conclusion, "UNRESOLVED"),
      referenceLabelKey: text(label.reference_label_key) || undefined,
      referenceLabelVersion: text(label.reference_label_version) || undefined,
      referenceEffectiveDate: text(label.reference_effective_date) || undefined,
      evidence: evidenceText(label.evidence),
      rationale: text(label.rationale) || undefined,
    })),
    causalityAssessments: causality.rows.map((assessment) => ({
      id: String(assessment.id),
      patientSegmentKey: text(assessment.patient_segment_key),
      reportedProduct: text(assessment.reported_product),
      clinicalEvent: text(assessment.clinical_event),
      methodKey: text(assessment.method_key) || undefined,
      methodVersion: text(assessment.method_version) || undefined,
      conclusion: text(assessment.conclusion, "UNRESOLVED"),
      evidence: evidenceText(assessment.evidence),
      rationale: text(assessment.rationale) || undefined,
    })),
    labelReferences: referenceData.labelReferences.filter(
      (reference) => reference.usageScope === allowedUsageScope,
    ),
    causalityMethods: referenceData.causalityMethods.filter(
      (method) => method.usageScope === allowedUsageScope,
    ),
    latestPatientExtraction: (() => {
      const extractionRow = extraction.rows[0];
      if (!extractionRow) return undefined;
      const payload = isRecord(extractionRow.extraction_payload)
        ? extractionRow.extraction_payload
        : {};
      const result = isRecord(payload.result) ? payload.result : {};
      return {
        runId: String(extractionRow.id),
        runVersion: Number(extractionRow.run_version || 0),
        sourceSha256: text(extractionRow.source_sha256),
        provider: text(extractionRow.provider),
        model: text(extractionRow.model),
        requestId: text(extractionRow.request_id),
        createdAt: text(extractionRow.created_at),
        classification: text(result.classification, "UNRESOLVED") as PatientExtractionExecution["classification"],
        confidence: Number(result.confidence || 0),
        rationale: text(result.rationale),
        patients: Array.isArray(result.patients)
          ? (result.patients as PatientExtractionExecution["patients"])
          : [],
        warnings: Array.isArray(result.warnings)
          ? result.warnings.map((value) => text(value)).filter(Boolean)
          : [],
        sourceGovernanceCorrections: Array.isArray(result.sourceGovernanceCorrections)
          ? result.sourceGovernanceCorrections.map((value) => text(value)).filter(Boolean)
          : [],
      };
    })(),
    medicalReview: row.review_status
      ? {
          reviewStatus: text(row.review_status),
          finalDecision: text(row.final_decision) || undefined,
          comments: text(row.comments) || undefined,
          reviewedBy: text(row.medical_reviewer) || undefined,
          reviewedAt: text(row.medical_reviewed_at) || undefined,
          reviewVersion: Number(row.review_version || 0),
        }
      : undefined,
  };
}
