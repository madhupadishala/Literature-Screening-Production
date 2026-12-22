-- Run as the schema owner with CREATEROLE. Assign the group only to a
-- dedicated unprivileged login. Never run the service as the table owner.
CREATE TABLE IF NOT EXISTS public.pv_agent_service_audit (
  audit_id uuid PRIMARY KEY,
  tenant_id text NOT NULL, client_id text NOT NULL, workspace_id text NOT NULL,
  request_id text NOT NULL, agent text NOT NULL,
  input_sha256 text NOT NULL CHECK (input_sha256 ~ '^[0-9a-f]{64}$'),
  output_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (tenant_id, client_id, request_id)
);

DO $audit$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'clinixai_audit_writer') THEN
    CREATE ROLE clinixai_audit_writer NOLOGIN;
  END IF;
  IF EXISTS (
    SELECT FROM pg_roles r WHERE rolname = 'clinixai_audit_writer'
      AND (rolsuper OR rolcreaterole OR rolcreatedb OR rolcanlogin OR rolreplication
           OR rolbypassrls OR EXISTS (SELECT FROM pg_auth_members WHERE member = r.oid)
           OR r.oid = (SELECT relowner FROM pg_class WHERE oid = 'public.pv_agent_service_audit'::regclass))
  ) THEN
    RAISE EXCEPTION 'Unsafe audit writer role';
  END IF;
END $audit$;

REVOKE ALL ON public.pv_agent_service_audit FROM PUBLIC, clinixai_audit_writer;
GRANT USAGE ON SCHEMA public TO clinixai_audit_writer;
-- SELECT 1 ... LIMIT 0 requires read access to at least one column.
GRANT SELECT (audit_id), INSERT (audit_id, tenant_id, client_id, workspace_id,
  request_id, agent, input_sha256, output_json)
  ON public.pv_agent_service_audit TO clinixai_audit_writer;

-- Protect existing grants too, including accidental broad DML grants.
CREATE OR REPLACE FUNCTION public.reject_service_audit_change()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Service audit is append-only' USING ERRCODE = '55000';
END $$;

CREATE OR REPLACE TRIGGER service_audit_append_only
BEFORE UPDATE OR DELETE OR TRUNCATE ON public.pv_agent_service_audit
FOR EACH STATEMENT EXECUTE FUNCTION public.reject_service_audit_change();
