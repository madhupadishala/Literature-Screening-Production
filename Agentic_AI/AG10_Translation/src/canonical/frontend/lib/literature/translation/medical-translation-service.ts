import { languageDetector } from "./language-detector";

import type {
  MedicalTranslationRequest,
  MedicalTranslationResult,
  TranslationStatus,
} from "./translation-types";

function createTranslationId() {
  return `translation_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

class MedicalTranslationService {
  private history: MedicalTranslationResult[] = [];

  translate(request: MedicalTranslationRequest): MedicalTranslationResult {
    const detected = request.sourceLanguage
      ? {
          language: request.sourceLanguage,
          confidence: 100,
        }
      : languageDetector.detect({
          text: request.sourceText,
        });

    const targetLanguage = request.targetLanguage ?? "en";

    if (!request.sourceLanguage || detected.language !== targetLanguage) {
      throw new Error("AG10 requires an approved cross-language provider or human translation");
    }
    const result: MedicalTranslationResult = {
      tenantId: request.tenantId,
      id: createTranslationId(),
      sourceLanguage: detected.language,
      targetLanguage,
      originalText: request.sourceText,
      translatedText: request.sourceText,
      preservedTerms: request.preserveTerms ?? [],
      confidence: detected.confidence,
      translatedAt: new Date().toISOString(),
    };

    this.history.unshift(result);

    return result;
  }

  listForTenant(tenantId: string, limit = 20) {
    return this.history
      .filter((item) => item.tenantId === tenantId)
      .slice(0, limit);
  }

  getStatusForTenant(tenantId: string): TranslationStatus {
    const tenantHistory = this.history.filter((item) => item.tenantId === tenantId);
    const totalTranslations = tenantHistory.length;

    return {
      totalTranslations,
      averageConfidence:
        totalTranslations === 0
          ? 0
          : Number(
              (
                tenantHistory.reduce((sum, item) => sum + item.confidence, 0) /
                totalTranslations
              ).toFixed(2),
            ),
    };
  }
}

export const medicalTranslationService = new MedicalTranslationService();