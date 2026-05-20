-- Migration 044: Add IP-based location tracking for career page applicants
-- Captures the detected location from the candidate's IP address at time of application

-- Add ip_location column (city, region, country from IP geolocation)
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS ip_location VARCHAR(255);

-- Add ip_address column (raw IP for reference)
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS ip_address VARCHAR(45);

-- Add comments
COMMENT ON COLUMN candidates.ip_location IS 'Detected location from IP geolocation at time of application (e.g. Delhi, India)';
COMMENT ON COLUMN candidates.ip_address IS 'IP address captured at time of application submission';
