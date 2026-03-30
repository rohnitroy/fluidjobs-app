-- Migration 037: Add Soft Delete Support for Users and Accounts
-- This migration adds is_active columns to enable soft delete functionality

-- Add is_active column to users table (default TRUE for existing users)
ALTER TABLE users 
ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE NOT NULL;

-- Add is_active column to accounts table (default TRUE for existing accounts)
ALTER TABLE accounts 
ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE NOT NULL;

-- Create index for faster queries on active users
CREATE INDEX IF NOT EXISTS idx_users_is_active ON users(is_active);

-- Create index for faster queries on active accounts
CREATE INDEX IF NOT EXISTS idx_accounts_is_active ON accounts(is_active);

-- Add comment to document the soft delete behavior
COMMENT ON COLUMN users.is_active IS 'Soft delete flag: FALSE means user is deleted but preserved for audit trail';
COMMENT ON COLUMN accounts.is_active IS 'Soft delete flag: FALSE means account is inactive and cannot create jobs';
