"""Additional canonical specialist bindings with explicit execution gates.

Only bind specialist logic with real execution paths; never fabricate outcomes.
"""
from __future__ import annotations
from Agentic_AI.AG25_ICSR_Validity.src.canonical.engine import validity


def translation(evidence: dict, pack) -> dict:
    """AG10: approved private provider required for cross-language translation."""
    from Agentic_AI.AG10_Translation.translation_agent import translate_article
    source_language = evidence.get("source_language")
    target_language = evidence.get("target_language", "English")
    if not isinstance(source_language, str):
        raise ValueError("source_language must be specified by an authorized source")
    text = evidence.get("text", "")
    if not isinstance(text, str) or not text.strip():
        raise ValueError("translation source text is required")
    result = translate_article(
        text, source_language=source_language, target_language=target_language,
        tenant_id=pack.tenant_id, client_id=pack.client_id,
    )
    return result.to_dict()


ADDITIONAL_BINDINGS = {"AG10": translation, "AG25": validity}
