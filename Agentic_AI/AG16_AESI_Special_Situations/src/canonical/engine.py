import json
import re
from Agentic_AI.shared.execution.source_evidence import _source, _span, _result

def aesi(evidence: dict, pack) -> dict:
    """AG16: explicit matches against SIGNED, approved AESI lists in the scoped KB."""
    text = _source(evidence)
    approved = [d for d in getattr(pack, "approved_documents", [])
                if d.get("knowledge_type") == "aesi_list"]
    if not approved:
        return dict(_result("AG16", [], ["no_approved_client_scoped_aesi_list"]), available=False)
    observations = []
    invalid = False
    for document in approved:
        try:
            terms = json.loads(document["content"])["aesi_terms"]
        except (ValueError, TypeError, KeyError):
            invalid = True
            continue
        if not isinstance(terms, list) or not terms:
            invalid = True
            continue
        for term in terms:
            if not isinstance(term, str) or not 3 <= len(term.strip()) <= 120:
                invalid = True
                continue
            for m in re.finditer(r"(?<!\w)" + re.escape(term) + r"(?!\w)", text, re.I):
                prefix = text[max(0, m.start() - 30):m.start()]
                if re.search(r"\b(no|denies|without|negative for)\s*$", prefix, re.I):
                    continue
                observations.append({**_span(text, m, "possible_aesi", term),
                                    "knowledge_document_id": document["rule_id"],
                                    "knowledge_sha256": document["content_sha256"]})
    if invalid:
        return dict(_result("AG16", observations, ["invalid_aesi_list_incomplete_assessment"]), available=False)
    return _result("AG16", observations,
                   ["list_match_requires_clinical_review"] if observations
                   else ["no_positive_list_match_does_not_exclude_aesi"])
