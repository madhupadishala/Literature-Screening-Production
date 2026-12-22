import json

from backend.agents.product_resolver_agent import build_search_terms, resolve_product
from backend.agents.search_builder_agent import build_pubmed_query
from Agentic_AI.support_agents.backend.search_builder_agent import build_pubmed_query as canonical


def test_catalog_search():
    assert canonical is build_pubmed_query
    for value in ("pid-001", " Paracetamol ", "ACETAMINOPHEN", "tylenol", "apap"):
        result = build_pubmed_query(value)
        assert result["product_resolved"] and '"Calpol"' in result["generated_query"]
        terms = build_search_terms(result["product"])
        assert len(terms) == len(set(map(str.casefold, terms)))


def test_fail_closed(tmp_path):
    assert not resolve_product("Tylenol", "other")["resolved"]
    for query in ("", "tyle", "unknown"):
        assert not build_pubmed_query(query)["generated_query"]
    path = tmp_path / "products.json"
    rows = [dict(tenant_id="t", product_id=str(i), inn="shared", status="Active") for i in range(2)]
    path.write_text(json.dumps(rows))
    assert resolve_product("shared", "t", path)["match_type"] == "ambiguous"
    rows[0]["status"] = "Draft"
    path.write_text(json.dumps(rows))
    assert resolve_product("shared", "t", path)["product"]["product_id"] == "1"
