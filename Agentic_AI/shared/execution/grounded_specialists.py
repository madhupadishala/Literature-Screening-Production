"""Conservative source-grounded native engines for AG05, AG07, AG16, AG27.

No autonomous clinical decisions. No LLM or external service. No invented facts.
These processors expose only supported textual evidence and always request PV review.
"""
from __future__ import annotations
import re
from .source_evidence import _source, _span, _result
from Agentic_AI.AG07_Laboratory_Data_Extraction.src.canonical.engine import laboratory
from Agentic_AI.AG16_AESI_Special_Situations.src.canonical.engine import aesi
from Agentic_AI.AG27_Patient_Aggregate_Relevance.src.canonical.engine import patient_aggregate

def indication(evidence: dict, pack) -> dict:
    """AG05: explicit prescribed-for / indicated-for observations, not inferred use."""
    text = _source(evidence)
    products = []
    for product in getattr(pack, "product_master_matches", []):
        for key in ("trade_name", "generic_name"):
            v = product.get(key) if isinstance(product, dict) else None
            if isinstance(v, str) and len(v) >= 2:
                products.append(v)
    spans = []
    for drug in sorted(set(products), key=len, reverse=True):
        rx = re.compile(r"\b" + re.escape(drug) +
                        r"\b\s+(?:was\s+)?(?:prescribed|given|used|indicated)\s+for\s+" +
                        r"(?P<indication>[A-Za-z][A-Za-z0-9 /-]{2,80})(?=[.;,\n]|$)", re.I)
        for m in rx.finditer(text):
            spans.append({**_span(text, m, "indication", m.group("indication").strip()),
                          "product": drug})
    return _result("AG05", spans, [] if spans else ["no_explicit_indication_evidence"])

GROUNDED_BINDINGS = {
    "AG05": indication, "AG07": laboratory, "AG16": aesi, "AG27": patient_aggregate,
}
