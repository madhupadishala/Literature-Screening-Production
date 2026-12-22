"""Tenant-scoped resolution for the local literature search catalog."""
import json
from pathlib import Path

PRODUCT_MASTER_PATH = Path(__file__).resolve().parents[3] / "backend/knowledge/product_master/products.json"


def load_products(path=PRODUCT_MASTER_PATH):
    products = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(products, list):
        raise ValueError("Expected a tenant-scoped product list")
    return products


def normalize(value: str) -> str:
    return value.strip().casefold()


def build_search_terms(product: dict) -> list[str]:
    unique = {}
    for field in ("product_name", "inn", "generic_name", "brand_names", "synonyms",
                  "trade_names", "chemical_names", "salt", "salt_forms"):
        values = product.get(field) or []
        for term in ([values] if isinstance(values, str) else values):
            if not isinstance(term, str) or '"' in term or '\n' in term or '\r' in term:
                raise ValueError("Invalid catalog search term")
            if term.strip():
                unique.setdefault(normalize(term), term.strip())
    return list(unique.values())


def resolve_product(query: str, tenant_id="demo-tenant", path=PRODUCT_MASTER_PATH) -> dict:
    needle = normalize(query)
    matches = []
    if needle and tenant_id and tenant_id.strip():
        for product in load_products(path):
            if product.get("tenant_id") != tenant_id or product.get("status") != "Active":
                continue
            terms = build_search_terms(product)
            if not terms:
                continue
            for term in [product.get("product_id", ""), *terms]:
                if needle == normalize(term):
                    matches.append((term, product))
                    break
    if len(matches) != 1:
        return dict(resolved=False, match_type="ambiguous" if matches else "none",
                    matched_term=None, product=None)
    term, product = matches[0]
    return dict(resolved=True, match_type="exact", matched_term=term, product=product)
