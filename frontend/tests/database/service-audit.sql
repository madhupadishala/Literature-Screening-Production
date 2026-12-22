-- Run with psql -X on a disposable local cluster as the test administrator.
\set ON_ERROR_STOP on
BEGIN;
DO $$
BEGIN
  IF current_database() <> 'clinixai_cleanup_test' OR
     (inet_server_addr() IS NOT NULL AND inet_server_addr() NOT IN ('127.0.0.1'::inet, '::1'::inet)) OR
     to_regclass('public.pv_agent_service_audit') IS NOT NULL THEN
    RAISE EXCEPTION 'Requires a fresh local clinixai_cleanup_test database';
  END IF;
END $$;
\ir ../../database/migrations/044_service_audit.sql
\ir ../../database/migrations/044_service_audit.sql
CREATE ROLE clinixai_cleanup_runtime NOLOGIN IN ROLE clinixai_audit_writer;
SET LOCAL ROLE clinixai_cleanup_runtime;
SELECT 1 FROM public.pv_agent_service_audit LIMIT 0;
DO $$
DECLARE
  rel regclass := 'public.pv_agent_service_audit';
BEGIN
  IF has_table_privilege(rel, 'DELETE,TRUNCATE,TRIGGER,UPDATE') OR
     has_any_column_privilege(rel, 'UPDATE') OR
     has_column_privilege(rel, 'output_json', 'SELECT') OR
     has_column_privilege(rel, 'created_at', 'INSERT') THEN
    RAISE EXCEPTION 'Writer privileges too broad';
  END IF;
  INSERT INTO public.pv_agent_service_audit
    (audit_id, tenant_id, client_id, workspace_id, request_id, agent, input_sha256, output_json)
    VALUES (gen_random_uuid(), 't', 'c', 'w', 'r', 'synthetic', repeat('0',64), '{}');
  BEGIN
    INSERT INTO public.pv_agent_service_audit
      (audit_id, tenant_id, client_id, workspace_id, request_id, agent, input_sha256, output_json)
      VALUES (gen_random_uuid(), 't', 'c', 'w', 'r', 'synthetic', repeat('0',64), '{}');
    RAISE EXCEPTION 'Replay accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
END $$;
ROLLBACK;
