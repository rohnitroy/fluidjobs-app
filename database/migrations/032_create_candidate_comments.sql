-- Candidate internal reviewer comments
-- Scoped per candidate + job so comments are contextual to the hiring pipeline

CREATE TABLE IF NOT EXISTS candidate_comments (
  id            SERIAL PRIMARY KEY,
  candidate_id  VARCHAR(50) NOT NULL,
  job_id        INTEGER,
  comment_text  TEXT NOT NULL,
  author_id     VARCHAR(50),
  author_name   VARCHAR(255) NOT NULL DEFAULT 'Unknown',
  author_role   VARCHAR(100),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_candidate_comments_candidate ON candidate_comments(candidate_id);
CREATE INDEX IF NOT EXISTS idx_candidate_comments_job ON candidate_comments(job_id);
