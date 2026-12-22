def validity(evidence: dict, pack) -> dict:
    """AG25: deterministic ICSR minimum-criteria assessment, no LLM guesswork."""
    from Agentic_AI.shared.kimi8_core.schemas import ICSR
    raw = evidence.get("case")
    if not isinstance(raw, dict) or raw.get("case_id") != evidence.get("document_id"):
        raise ValueError("authorized structured ICSR required")
    case = ICSR.model_validate(raw)
    missing = case.missing_minimum_criteria()
    return {
        "agent": "AG25", "case_id": case.case_id,
        "minimum_criteria_met": not missing,
        "missing_criteria": missing,
        "decision": "review_required" if missing else "criteria_present_pending_reviewer",
        "requires_human_review": True,
    }
