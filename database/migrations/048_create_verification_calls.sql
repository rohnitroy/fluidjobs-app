-- AI verification calls placed through the Fluid.live calling agent.
-- One row per verification: created when FluidJobs asks for a call, updated
-- by each call result. Corrections heard on a call wait in proposed_changes
-- until an Admin or SuperAdmin approves or rejects them.
CREATE TABLE IF NOT EXISTS verification_calls (
  id                SERIAL PRIMARY KEY,
  candidate_id      VARCHAR(50) NOT NULL,
  job_id            INTEGER,
  reason            VARCHAR(30),                       -- applied | data_changed
  status            VARCHAR(30) NOT NULL DEFAULT 'requested',
                    -- requested | not_sent | calling | retry_scheduled | callback | completed | exhausted | dnc_blocked
  outcome           VARCHAR(40),
  attempt_count     INTEGER,
  max_attempts      INTEGER,
  next_attempt_at   TIMESTAMPTZ,
  external_call_id  VARCHAR(120),
  summary           TEXT,
  proposed_changes  JSONB,                             -- { column: { label, from, to } }
  review_status     VARCHAR(20) NOT NULL DEFAULT 'none', -- none | pending | approved | rejected
  reviewed_by       VARCHAR(255),
  reviewed_at       TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Every phone call made for this verification, oldest first:
-- [{ callId, at, durationSeconds, outcome, answers, transcript: [{ speaker, text }] }]
ALTER TABLE verification_calls ADD COLUMN IF NOT EXISTS call_log JSONB NOT NULL DEFAULT '[]';

CREATE INDEX IF NOT EXISTS idx_verification_calls_candidate ON verification_calls (candidate_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_verification_calls_review ON verification_calls (review_status) WHERE review_status = 'pending';
