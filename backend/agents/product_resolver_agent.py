"""Compatibility exports for the consolidated product resolver."""
from Agentic_AI.support_agents.backend.product_resolver_agent import (
    PRODUCT_MASTER_PATH, build_search_terms, load_products, normalize, resolve_product,
)

__all__ = ["PRODUCT_MASTER_PATH", "build_search_terms", "load_products", "normalize", "resolve_product"]
