-- Migration 037: Align interviews table with the interview scheduling system

ALTER TABLE interviews
  ADD COLUMN IF NOT EXISTS interview_stage VARCHAR(100),
  ADD COLUMN IF NOT EXISTS scheduled_by INTEGER,
  ADD COLUMN IF NOT EXISTS interviewer_email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS interviewer_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS start_time TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS end_time TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS meeting_title VARCHAR(500),
  ADD COLUMN IF NOT EXISTS additional_notes TEXT,
  ADD COLUMN IF NOT EXISTS meet_link TEXT,
  ADD COLUMN IF NOT EXISTS email_message_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS feedback TEXT,
  ADD COLUMN IF NOT EXISTS rating INTEGER,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

UPDATE interviews SET
  interview_stage = interview_round,
  scheduled_by = created_by,
  start_time = scheduled_datetime,
  end_time = scheduled_datetime + (COALESCE(duration_minutes, 60) || ' minutes')::interval,
  meet_link = meeting_link
WHERE interview_stage IS NULL;

CREATE TABLE IF NOT EXISTS email_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER,
  recipient_email VARCHAR(255) NOT NULL,
  sender_email VARCHAR(255),
  subject TEXT,
  message_id VARCHAR(255),
  status VARCHAR(50) NOT NULL DEFAULT 'sent',
  error_message TEXT,
  sent_via VARCHAR(50) DEFAULT 'gmail_api',
  sent_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_logs_user_id ON email_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_email_logs_sent_at ON email_logs(sent_at DESC);
