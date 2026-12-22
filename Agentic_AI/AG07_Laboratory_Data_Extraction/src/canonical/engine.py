import re
from Agentic_AI.shared.execution.source_evidence import _source, _span, _result

_LAB = re.compile(
    r"\b(?P<analyte>ALT|AST|ALP|bilirubin|creatinine|haemoglobin|hemoglobin|platelets|"
    r"potassium|sodium|glucose|INR|WBC|HbA1c)\b"
    r"\s*(?:[:=]|was|of)?\s*(?P<value>\d{1,5}(?:\.\d{1,3})?)"
    r"\s*(?P<unit>U/L|IU/L|mg/dL|mmol/L|g/dL|g/L|%|10\^9/L|x10\^9/L)?\b", re.I)

def laboratory(evidence: dict, pack) -> dict:
    """AG07: report verbatim numerical lab observations without classifying abnormality."""
    text = _source(evidence)
    observations = []
    for m in _LAB.finditer(text):
        observations.append({**_span(text, m, "laboratory_value", m.group("value")),
                             "analyte": m.group("analyte"),
                             "unit_as_reported": m.group("unit")})
    return _result("AG07", observations,
                   ["reference_range_and_clinical_interpretation_required"] if observations
                   else ["no_supported_lab_observation"])
