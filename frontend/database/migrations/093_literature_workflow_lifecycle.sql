ALTER TABLE literature_packages
    ADD COLUMN IF NOT EXISTS hits_qc_bypass_snapshot BOOLEAN,
    ADD COLUMN IF NOT EXISTS workflow_config_version INTEGER,
    ADD COLUMN IF NOT EXISTS hits_qc_bypassed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS finalized_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS finalized_by UUID
        REFERENCES application_users(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS final_disposition TEXT,
    ADD COLUMN IF NOT EXISTS finalization_reason TEXT,
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS archived_by UUID
        REFERENCES application_users(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS archive_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_literature_finalized_scope
    ON literature_packages
    (tenant_id, workspace_id, environment, finalized_at DESC)
    WHERE finalized_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_literature_archived_scope
    ON literature_packages
    (tenant_id, workspace_id, environment, archived_at DESC)
    WHERE archived_at IS NOT NULL;

COMMENT ON COLUMN literature_packages.hits_qc_bypass_snapshot
    IS 'Captured workspace policy. NULL legacy values mean bypass disabled.';

COMMENT ON COLUMN literature_packages.workflow_config_version
    IS 'Workspace configuration version captured for workflow execution.';

COMMENT ON COLUMN literature_packages.archived_at
    IS 'Logical archival timestamp. Source records and audit history retained.';
