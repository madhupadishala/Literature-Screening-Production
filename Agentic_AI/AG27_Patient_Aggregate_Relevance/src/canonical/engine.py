import re
from Agentic_AI.shared.execution.source_evidence import _source, _span, _result

_PATIENT = re.compile(r"\b(?:a|one|the)\s+(?:\d{1,3}[- ]year[- ]old\s+)?"
                      r"(?:patient|man|woman|boy|girl|infant)\b", re.I)
_AGGREGATE = re.compile(r"\b(?:retrospective cohort|meta-analysis|systematic review|"
                        r"population-based study|aggregate data|pooled analysis|case series)\b", re.I)

def patient_aggregate(evidence: dict, pack) -> dict:
    """AG27: classify explicit document clues, never manufacture patient-level cases."""
    text = _source(evidence)
    patients = [_span(text, m, "patient_descriptor", m.group(0)) for m in _PATIENT.finditer(text)]
    aggregates = [_span(text, m, "aggregate_descriptor", m.group(0)) for m in _AGGREGATE.finditer(text)]
    relation = ("mixed_review" if patients and aggregates else
                "possible_patient_level" if patients else
                "possible_aggregate" if aggregates else "unresolved")
    result = _result("AG27", patients + aggregates, ["human_patient_linkage_review_required"])
    result["classification"] = relation
    return result
