/**
 * AG10 Translation Adapter
 *
 * Wraps AG10 MedicalTranslationService for use in ScreeningWorkflowService.
 * Provides medical translation with AG10's service.
 */

import type { SupportedLanguage } from '../../../../Agentic_AI/AG10_Translation/src/canonical/frontend/lib/literature/translation/translation-types';

function supported(value: string | undefined): value is SupportedLanguage {
  return !!value && ["en","ja","ko","zh","es","pt","fr","de","ru"].includes(value);
}

export class AG10TranslationAdapter {
  constructor(private readonly tenantId?: string) {}

  /**
   * Translate text using AG10 MedicalTranslationService
   */
  async translate(
    text: string,
    targetLanguage: string,
    sourceLanguage?: string
  ): Promise<{
    originalText: string;
    translatedText: string;
    sourceLanguage: string;
    targetLanguage: string;
    translationStatus: 'SUCCESS' | 'ERROR';
    confidence: number; // 0-1
    preservedTerms: string[];
  }> {
    if (!this.tenantId) throw new Error("AG10 tenant scope required");
    if (!supported(sourceLanguage) || !supported(targetLanguage)) throw new Error("Unsupported translation language");
    const { medicalTranslationService } = await import('../../../../Agentic_AI/AG10_Translation/src/canonical/frontend/lib/literature/translation/medical-translation-service.js');
    const result = medicalTranslationService.translate({
      tenantId: this.tenantId, sourceText: text, targetLanguage, sourceLanguage, preserveTerms: [],
    });

    return {
      originalText: result.originalText,
      translatedText: result.translatedText,
      sourceLanguage: result.sourceLanguage,
      targetLanguage: result.targetLanguage,
      translationStatus: 'SUCCESS',
      confidence: result.confidence / 100, // AG10 uses 0-100, we use 0-1
      preservedTerms: result.preservedTerms || [],
    };
  }

  /**
   * Detect language (uses heuristic since AG10's detector is internal)
   */
  async detectLanguage(text: string): Promise<{ language: string; confidence: number }> {


    // Simple heuristic fallback
    const lang = this.heuristicDetect(text);
    return { language: lang, confidence: 0.8 };
  }

  private heuristicDetect(text: string): string {
    // Simple language detection heuristics
    const patterns: Record<string, RegExp> = {
      es: /[áéíóúñ¿¡]/,
      fr: /[àâçéèêëîïôûùüÿæœ]/,
      de: /[äöüß]/,
      zh: /[一-鿿]/,
      ja: /[぀-ゟ゠-ヿ]/,
      ko: /[가-힯]/,
      ru: /[а-яё]/,
      pt: /[ãõç]/,
      it: /[àèéìíîòóù]/,
    };

    for (const [lang, pattern] of Object.entries(patterns)) {
      if (pattern.test(text)) return lang;
    }
    return 'en'; // Default
  }
}

// ============================================================================
// FACTORY
// ============================================================================

export function createAG10TranslationAdapter(tenantId?: string): AG10TranslationAdapter {
  return new AG10TranslationAdapter(tenantId);
}