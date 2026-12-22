/**
 * AG17 Safety Detection Adapter
 *
 * Wraps AG17 PvSafetyAssessment for use in ScreeningWorkflowService.
 * Provides: seriousness assessment, safety relevance determination, special situations detection.
 */

// Types defined inline to avoid import issues
interface ScreeningResult {
  output: ScreeningOutput;
  tier: string;
  modelName: string;
  modelHash: string;
}

interface ScreeningOutput {
  decision: string;
  confidence: number;
  adverse_events: Array<{ meddra_llt: string; verbatim_text: string; seriousness: string }>;
  verbatim_quotes: string[];
  seriousness_flag: boolean;
  special_situations: string[];
}

// ============================================================================
// TYPES (matching AG17's types.ts)
// ============================================================================

export interface ProductSafetyAssessmentInput {
  productId: string;
  role: 'SUSPECT' | 'CO_SUSPECT' | 'CONCOMITANT' | 'TREATMENT' | 'PRODUCT_MENTION' | 'COMBINATION_INGREDIENT';
  eventRelation: 'SUPPORTED' | 'NOT_SUPPORTED' | 'UNKNOWN';
  authorCausality: 'ATTRIBUTED' | 'POSSIBLY_RELATED' | 'RULED_OUT' | 'ATTRIBUTED_TO_OTHER_CAUSE' | 'UNKNOWN';
  alternativeCausePresent: 'PRESENT' | 'ABSENT' | 'UNKNOWN';
}

export interface PvSafetyAssessmentInput {
  products: ProductSafetyAssessmentInput[];
  seriousnessInput?: {
    death: boolean;
    lifeThreatening: boolean;
    hospitalization: boolean;
    disability: boolean;
    congenitalAnomaly: boolean;
    medicallySignificant: boolean;
  };
  humanPopulation: 'PRESENT' | 'ABSENT' | 'CONFLICTING' | 'UNKNOWN';
  identifiablePatient: 'PRESENT' | 'ABSENT' | 'CONFLICTING' | 'UNKNOWN';
  adverseEventOrReaction: 'PRESENT' | 'ABSENT' | 'CONFLICTING' | 'UNKNOWN';
  specialSituations: string[];
  aggregateSafetyEvidence?: string[];
  sourceCoverage: 'FULL_TEXT' | 'ABSTRACT_ONLY' | 'TITLE_ONLY';
  publicationType: string;
  finalDiagnosis?: string;
  symptoms?: string[];
  eventEvidence?: string[];
}

export interface PvSafetyAssessmentResult {
  seriousness?: {
    manualReviewRequired: boolean;
    criteriaMet: string[];
  };
  sourceCoverage: string;
  publicationType: string;
  safetyRelevance: 'CASE_SAFETY' | 'AGGREGATE_SAFETY' | 'BOTH' | 'NONE' | 'UNRESOLVED';
  caseSafetyPresent: boolean | null;
  aggregateSafetyPresent: boolean | null;
  fullScreeningRequired: boolean;
  exclusionCanBeFinalized: boolean;
  manualReviewRequired: boolean;
  productAssessments: Array<{
    productId: string;
    suspectForEvent: boolean | null;
    rationale: string[];
  }>;
  specialSituations: string[];
  finalDiagnosis?: string;
  symptoms: string[];
  rationale: string[];
  appliedKnowledgeObjectIds: string[];
  knowledgeGaps: string[];
}

// ============================================================================
// ADAPTER
// ============================================================================

export class AG17SafetyAdapter {
  private safetyService: any;
  private initialized = false;

  private async ensureInitialized(): Promise<void> {
    if (this.initialized) return;

    this.safetyService = await import('../../../../Agentic_AI/AG17_Safety_Information_Detection/src/canonical/frontend/lib/pv-safety-assessment/assessment-engine.js');
    this.initialized = true;
  }

  /**
   * Assess safety relevance and seriousness for a screening decision
   */
  async assessSafety(input: PvSafetyAssessmentInput): Promise<PvSafetyAssessmentResult> {
    await this.ensureInitialized();

    return this.safetyService.assessPvSafety(input);
  }

  /**
   * Quick seriousness check for screening decision
   */
  async checkSeriousness(adverseEvents: Array<{ meddra_llt: string; verbatim_text: string; seriousness: string }>): Promise<{
    seriousnessFlag: boolean;
    criteriaMet: string[];
    manualReviewRequired: boolean;
  }> {
    if (!adverseEvents || adverseEvents.length === 0) {
      return { seriousnessFlag: false, criteriaMet: [], manualReviewRequired: false };
    }

    const criteriaMet: string[] = [];
    let manualReviewRequired = false;

    for (const ae of adverseEvents) {
      if (ae.seriousness === 'serious') {
        manualReviewRequired = true;
      }
      // Check verbatim text for seriousness indicators
      const text = ae.verbatim_text.toLowerCase();
      if (text.includes('death') || text.includes('fatal')) criteriaMet.push('DEATH');
      if (text.includes('life threat') || text.includes('life-threat')) criteriaMet.push('LIFE_THREATENING');
      if (text.includes('hospitaliz') || text.includes('admit')) criteriaMet.push('HOSPITALIZATION');
      if (text.includes('disab') || text.includes('permanent')) criteriaMet.push('DISABILITY');
      if (text.includes('congenital') || text.includes('birth defect')) criteriaMet.push('CONGENITAL_ANOMALY');
      if (text.includes('medically significant') || text.includes('important medical')) criteriaMet.push('MEDICALLY_SIGNIFICANT');
    }

    return {
      seriousnessFlag: criteriaMet.length > 0,
      criteriaMet: [...new Set(criteriaMet)],
      manualReviewRequired,
    };
  }

  /**
   * Determine safety relevance for screening decision
   */
  async determineSafetyRelevance(input: PvSafetyAssessmentInput): Promise<{
    safetyRelevance: 'CASE_SAFETY' | 'AGGREGATE_SAFETY' | 'BOTH' | 'NONE' | 'UNRESOLVED';
    caseSafetyPresent: boolean | null;
    aggregateSafetyPresent: boolean | null;
    fullScreeningRequired: boolean;
    exclusionCanBeFinalized: boolean;
    manualReviewRequired: boolean;
  }> {
    const { safetyRelevance, caseSafetyPresent, aggregateSafetyPresent, fullScreeningRequired,
      exclusionCanBeFinalized, manualReviewRequired } = await this.assessSafety(input);
    return { safetyRelevance, caseSafetyPresent, aggregateSafetyPresent, fullScreeningRequired,
      exclusionCanBeFinalized, manualReviewRequired };
  }
}

// FACTORY
// ============================================================================

export function createAG17SafetyAdapter(): AG17SafetyAdapter {
  return new AG17SafetyAdapter();
}