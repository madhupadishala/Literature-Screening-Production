/**
 * AG08 Country of Incident Adapter
 *
 * Wraps AG08 COI Agent for use in ScreeningWorkflowService.
 * Provides: event country determination from text segments.
 */



// ============================================================================
// TYPES (matching AG08's COI agent types)
// ============================================================================

export interface COISegment {
  id: string;
  text: string;
  locator: string; // e.g., "abstract:120-200" or "fulltext:section3"
}

export interface COICandidate {
  patientId: string;
  eventId: string;
  country: string;
  role: 'event' | 'reporter' | 'residence' | 'site' | 'other';
  segmentId: string;
  quote: string;
  basis: 'explicit' | 'inferred';
  rationale: string;
}

export interface COIExtraction {
  candidates: COICandidate[];
  eventIds: string[];
  incomplete: boolean;
}

export interface COIDecision {
  patientId: string;
  eventId: string;
  countryCode: string | null;
  status: 'unknown' | 'conflicting' | 'explicit' | 'inferred';
  reviewRequired: boolean;
  evidence: Array<{
    patientId: string;
    eventId: string;
    country: string;
    role: string;
    segmentId: string;
    quote: string;
    basis: string;
    rationale: string;
    locator: string;
  }>;
}

export interface COIResult {
  schemaVersion: string;
  agentVersion: string;
  sourceSha256: string;
  automaticRelease: boolean;
  qualified: boolean;
  warnings: string[];
  decisions: COIDecision[];
}

// ============================================================================
// ADAPTER
// ============================================================================

export class AG08COIAdapter {
  constructor(private readonly run?: (segments: COISegment[], pmid?: string) => Promise<COIResult>) {}

  /**
   * Determine event countries from article text
   */
  async determineCountries(
    articleTitle: string,
    articleAbstract: string,
    articleFullText?: string,
    pmid?: string
  ): Promise<{
    eventCountries: Array<{
      eventId: string;
      countryCode: string | null;
      status: 'unknown' | 'conflicting' | 'explicit' | 'inferred';
      reviewRequired: boolean;
      evidence: Array<{
        patientId: string;
        eventId: string;
        country: string;
        role: string;
        quote: string;
        locator: string;
      }>;
    }>;
    warnings: string[];
    sourceSha256: string;
  }> {
    if (!this.run) throw new Error("AG08 country provider unavailable");
    const segments = this.buildSegments(articleTitle, articleAbstract, articleFullText);
    return this.parseCOIResult(await this.run(segments, pmid));
  }

  /**
   * Quick country check for screening decision
   * Returns the primary event country for regulatory routing
   */
  async getPrimaryEventCountry(
    articleTitle: string,
    articleAbstract: string,
    articleFullText?: string
  ): Promise<{
    countryCode: string | null;
    status: 'unknown' | 'conflicting' | 'explicit' | 'inferred';
    reviewRequired: boolean;
    evidenceCount: number;
  }> {
    const result = await this.determineCountries(articleTitle, articleAbstract, articleFullText);

    // Get the first event with a country
    for (const event of result.eventCountries) {
      if (event.countryCode) {
        return {
          countryCode: event.countryCode,
          status: event.status,
          reviewRequired: event.reviewRequired,
          evidenceCount: event.evidence.length,
        };
      }
    }

    return { countryCode: null, status: 'unknown', reviewRequired: true, evidenceCount: 0 };
  }

  // ============================================================================
  // PRIVATE METHODS
  // ============================================================================

  private buildSegments(title: string, abstract: string, fullText?: string): COISegment[] {
    const segments: COISegment[] = [];
    let locatorIndex = 0;

    if (title) {
      segments.push({
        id: `seg-${locatorIndex++}`,
        text: title,
        locator: 'title',
      });
    }

    if (abstract) {
      // Split abstract into chunks of ~2000 chars
      const abstractChunks = this.chunkText(abstract, 2000);
      for (let i = 0; i < abstractChunks.length; i++) {
        segments.push({
          id: `seg-${locatorIndex++}`,
          text: abstractChunks[i],
          locator: `abstract:${i * 2000}-${(i + 1) * 2000}`,
        });
      }
    }

    if (fullText) {
      const fullTextChunks = this.chunkText(fullText, 4000);
      for (let i = 0; i < fullTextChunks.length; i++) {
        segments.push({
          id: `seg-${locatorIndex++}`,
          text: fullTextChunks[i],
          locator: `fulltext:${i * 4000}-${(i + 1) * 4000}`,
        });
      }
    }

    return segments;
  }

  private chunkText(text: string, maxLength: number): string[] {
    if (text.length <= maxLength) return [text];
    const chunks: string[] = [];
    for (let i = 0; i < text.length; i += maxLength) {
      chunks.push(text.slice(i, i + maxLength));
    }
    return chunks;
  }

  private parseCOIResult(result: COIResult, pmid?: string) {
    const eventCountries = result.decisions.map(d => ({
      eventId: d.eventId,
      countryCode: d.countryCode,
      status: d.status,
      reviewRequired: d.reviewRequired,
      evidence: d.evidence.map(e => ({
        patientId: e.patientId,
        eventId: e.eventId,
        country: e.country,
        role: e.role,
        quote: e.quote,
        locator: e.locator,
      })),
    }));

    return {
      eventCountries,
      warnings: result.warnings,
      sourceSha256: result.sourceSha256,
    };
  }

}

// FACTORY
// ============================================================================

export function createAG08COIAdapter(): AG08COIAdapter {
  return new AG08COIAdapter();
}