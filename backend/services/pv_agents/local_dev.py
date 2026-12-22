"""Local AG01 only. Keep provider secrets out of the WSGI environment."""
import json
import os
from pathlib import Path
import secrets
import tempfile
from urllib.parse import urlsplit

import httpx
import psycopg
from dotenv import dotenv_values

from . import run_staging

ROOT = Path(__file__).resolve().parents[3]


def settings():
    env = dotenv_values(ROOT / "frontend/.env.local", interpolate=False)
    db = urlsplit(env["DATABASE_URL"])
    if (db.scheme not in ("postgres", "postgresql") or db.hostname != "127.0.0.1"
            or db.port not in (None, 5432) or db.path != "/clinixai_dev" or db.query or db.fragment
            or env["OLLAMA_BASE_URL"].rstrip("/") != "http://127.0.0.1:11434"
            or env["KNOWLEDGE_EMBEDDING_PROVIDER"] != "ollama"):
        raise RuntimeError("Local development targets required")
    return {k: env[k] for k in ("DATABASE_URL", "OLLAMA_BASE_URL", "KNOWLEDGE_TENANT_KEY",
                                "KNOWLEDGE_EMBEDDING_MODEL")}


class LocalReferences:
    """Return citation identifiers only. Literature chunks are never decision rules."""
    def __init__(self, config):
        self.config = config

    def retrieve_relevant_rules(self, query, agent_name, tenant_id, **scope):
        cfg = self.config
        if (tenant_id != cfg["KNOWLEDGE_TENANT_KEY"] or scope.get("client_id") != "synthetic"
                or agent_name != "drug_role_classification" or scope.get("knowledge_types")):
            raise ValueError("Unsupported local retrieval scope")
        model = cfg["KNOWLEDGE_EMBEDDING_MODEL"]
        response = httpx.post(cfg["OLLAMA_BASE_URL"].rstrip("/") + "/api/embed",
                              json={"model": model, "input": query, "truncate": False},
                              trust_env=False, timeout=30)
        response.raise_for_status()
        vector = response.json()["embeddings"][0]
        if len(vector) != 1024 or not any(vector):
            raise ValueError("Invalid local embedding")
        with psycopg.connect(cfg["DATABASE_URL"], connect_timeout=3) as db:
            db.execute("SET TRANSACTION READ ONLY")
            rows = db.execute("""
                SELECT d.document_key, c.chunk_key, c.content_sha256
                FROM tenants t JOIN controlled_knowledge_repositories r ON r.tenant_id=t.id
                JOIN knowledge_documents d ON d.controlled_repository_id=r.id AND d.tenant_id=t.id
                JOIN knowledge_chunks c ON c.document_id=d.id AND c.tenant_id=t.id
                WHERE t.tenant_key=%s AND t.status='active'
                  AND r.repository_key='clinixai-literature-knowledge' AND r.lifecycle_status='active'
                  AND d.governance_status='effective' AND d.production_eligible IS TRUE
                  AND d.document_key NOT LIKE 'CDS-%%'
                  AND c.metadata->>'status'='Approved' AND c.metadata->>'effectiveForProduction'='true'
                  AND r.embedding_model=%s AND c.embedding_model=r.embedding_model
                  AND r.embedding_dimensions=1024 AND c.embedding_dimensions=1024
                  AND vector_dims(c.embedding)=1024 AND vector_norm(c.embedding)>0
                ORDER BY c.embedding <=> %s::vector LIMIT 3
            """, (tenant_id, model, json.dumps(vector, allow_nan=False))).fetchall()
        if not rows:
            raise RuntimeError("No eligible local references")
        return [dict(rule_id=key, source_document=doc, source_section=digest,
                     knowledge_type="literature_reference") for doc, key, digest in rows]


def main():
    os.umask(0o077)
    for name in list(os.environ):
        if name.startswith(("PG", "NEXUS_", "GROQ_", "OTEL_", "LANGCHAIN_", "LANGSMITH_")):
            del os.environ[name]
    cfg = settings()
    scope = dict(tenant_id=cfg["KNOWLEDGE_TENANT_KEY"], client_id="synthetic", workspace_id="local")
    token = secrets.token_urlsafe(36)
    os.environ.update(NEXUS_PV_AGENTS_ENABLED="true", NEXUS_PV_AUDIT_BACKEND="postgres",
                      NEXUS_PV_AUDIT_DATABASE_URL=cfg["DATABASE_URL"],
                      NEXUS_PV_SERVICE_TOKEN_SCOPES=json.dumps({token: [scope]}),
                      ANONYMIZED_TELEMETRY="False", OTEL_SDK_DISABLED="true", HF_HUB_OFFLINE="1")
    with tempfile.TemporaryDirectory(prefix="clinix-pv-") as directory:
        path = Path(directory) / "session.json"
        path.write_text(json.dumps(dict(token=token, scope=scope)))
        print("Private local session file", path, flush=True)
        run_staging.main(retriever=LocalReferences(cfg))


if __name__ == "__main__":
    main()
