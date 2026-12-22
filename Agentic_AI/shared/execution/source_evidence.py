"""Shared source checks and review-only evidence spans."""
import re


def _source(evidence: dict) -> str:
    text = evidence.get("text")
    if not isinstance(text, str) or not text.strip() or len(text) > 100_000:
        raise ValueError("bounded source document text required")
    return text

def _span(text: str, match: re.Match, field: str, value: str) -> dict:
    return {"field": field, "value": value, "quote": match.group(0),
            "start": match.start(), "end": match.end()}

def _result(agent: str, observations: list[dict], warnings: list[str]) -> dict:
    return {"agent": agent, "status": "review_required", "requires_human_review": True,
            "observations": observations, "warnings": warnings,
            "autonomous_decision": False}

