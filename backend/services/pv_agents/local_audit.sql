-- One-time development prerequisite for PostgresAuditStore, separate from frontend migrations.
DO $$
BEGIN
  IF current_database() <> 'clinixai_dev' OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet THEN
    RAISE EXCEPTION 'Local development database required';
  END IF;
  CREATE TABLE public.pv_agent_service_audit (
    audit_id uuid PRIMARY KEY,
    tenant_id text NOT NULL, client_id text NOT NULL, workspace_id text NOT NULL,
    request_id text NOT NULL, agent text NOT NULL,
    input_sha256 text NOT NULL CHECK (input_sha256 ~ '^[0-9a-f]{64}$'),
    output_json jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (tenant_id, client_id, request_id)
  );
  REVOKE ALL ON public.pv_agent_service_audit FROM PUBLIC;
END $$;
