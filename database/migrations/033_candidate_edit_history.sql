-- Migration 033: Candidate edit history for clean change tracking
-- Tracks only meaningful field changes made to candidate details

CREATE TABLE IF NOT EXISTS candidate_edit_history (
  id            SERIAL PRIMARY KEY,
  candidate_id  VARCHAR(50)  NOT NULL,
  job_id        INTEGER,
  field_name    VARCHAR(100) NOT NULL,
  field_label   VARCHAR(100) NOT NULL,  -- Human-readable label e.g. "Current CTC"
  old_value     TEXT,
  new_value     TEXT,
  edited_by_id  VARCHAR(50),
  edited_by     VARCHAR(200) NOT NULL DEFAULT 'System',
  edited_by_role VARCHAR(100),
  edited_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ceh_candidate_id ON candidate_edit_history(candidate_id);
CREATE INDEX IF NOT EXISTS idx_ceh_edited_at    ON candidate_edit_history(edited_at);
