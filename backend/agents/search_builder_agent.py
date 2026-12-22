"""Legacy module and CLI for the canonical search builder."""
if __name__ == "__main__":
    import runpy
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    runpy.run_module("Agentic_AI.support_agents.backend.search_builder_agent", run_name="__main__")
else:
    from Agentic_AI.support_agents.backend.search_builder_agent import (
        TEMPLATE_PATH, build_date_filter, build_pubmed_query, get_template, load_templates, quote_terms,
    )
