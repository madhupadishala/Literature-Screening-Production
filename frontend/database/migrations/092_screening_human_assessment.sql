ALTER TABLE screening_reviews ADD COLUMN IF NOT EXISTS human_assessment JSONB NOT NULL DEFAULT '{}'::jsonb;
