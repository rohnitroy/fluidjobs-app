-- Add source column to candidates table for tracking how candidates were added
ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS source VARCHAR(100) DEFAULT 'Database';

-- Update existing candidates that came from bulk import (if any have generated_password set from old bulk import)
-- This is a best-effort backfill; new imports will have source set correctly
UPDATE public.candidates SET source = 'Database' WHERE source IS NULL;
