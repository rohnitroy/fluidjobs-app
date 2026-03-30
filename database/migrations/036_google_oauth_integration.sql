-- Migration: Google OAuth Integration for Gmail & Calendar
-- This migration creates tables for storing OAuth tokens and email logs

-- Create user_google_tokens table (stores OAuth tokens for Gmail + Calendar)
CREATE TABLE IF NOT EXISTS user_google_tokens (
    token_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    encrypted_access_token TEXT NOT NULL,
    encrypted_refresh_token TEXT NOT NULL,
    token_expiry TIMESTAMPTZ NOT NULL,
    connected_email VARCHAR(255) NOT NULL,
    scopes TEXT[] NOT NULL,
    last_sync_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    CONSTRAINT valid_scopes CHECK (
        'https://www.googleapis.com/auth/gmail.send' = ANY(scopes) AND
        'https://www.googleapis.com/auth/gmail.readonly' = ANY(scopes) AND
        'https://www.googleapis.com/auth/calendar.events' = ANY(scopes) AND
        'https://www.googleapis.com/auth/calendar.readonly' = ANY(scopes)
    )
);

-- Create indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_google_tokens_user ON user_google_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_google_tokens_expiry ON user_google_tokens(token_expiry);
CREATE INDEX IF NOT EXISTS idx_google_tokens_email ON user_google_tokens(connected_email);

-- Create email_logs table (tracks all sent emails)
CREATE TABLE IF NOT EXISTS email_logs (
    email_log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id VARCHAR(255) REFERENCES candidates(candidate_id) ON DELETE SET NULL,
    sender_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    sender_email VARCHAR(255) NOT NULL,
    recipient_email VARCHAR(255) NOT NULL,
    email_type VARCHAR(100) NOT NULL,
    template_name VARCHAR(200),
    subject VARCHAR(500) NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    delivery_status VARCHAR(50) NOT NULL DEFAULT 'pending',
    gmail_message_id VARCHAR(255),
    error_message TEXT,
    retry_count INTEGER NOT NULL DEFAULT 0,
    
    CONSTRAINT valid_email_type CHECK (email_type IN (
        'application_confirmation',
        'mental_test_assignment', 
        'interview_confirmation',
        'forgot_password',
        'reset_password',
        'user_invite',
        'candidate_invite'
    )),
    CONSTRAINT valid_delivery_status CHECK (delivery_status IN (
        'pending', 'sent', 'failed'
    )),
    CONSTRAINT valid_retry_count CHECK (retry_count >= 0 AND retry_count <= 3)
);

-- Create indexes for email_logs
CREATE INDEX IF NOT EXISTS idx_email_logs_candidate ON email_logs(candidate_id);
CREATE INDEX IF NOT EXISTS idx_email_logs_sender_user ON email_logs(sender_user_id);
CREATE INDEX IF NOT EXISTS idx_email_logs_sender_email ON email_logs(sender_email);
CREATE INDEX IF NOT EXISTS idx_email_logs_status ON email_logs(delivery_status);
CREATE INDEX IF NOT EXISTS idx_email_logs_sent_at ON email_logs(sent_at);
CREATE INDEX IF NOT EXISTS idx_email_logs_type ON email_logs(email_type);
CREATE INDEX IF NOT EXISTS idx_email_logs_gmail_id ON email_logs(gmail_message_id);

-- Create interviews table (stores scheduled interviews)
CREATE TABLE IF NOT EXISTS interviews (
    interview_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id VARCHAR(255) NOT NULL REFERENCES candidates(candidate_id) ON DELETE CASCADE,
    job_id INTEGER NOT NULL REFERENCES jobs_enhanced(id) ON DELETE CASCADE,
    interviewer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    interview_round VARCHAR(100) NOT NULL,
    scheduled_datetime TIMESTAMPTZ NOT NULL,
    duration_minutes INTEGER NOT NULL DEFAULT 60,
    timezone VARCHAR(100) NOT NULL DEFAULT 'UTC',
    meeting_link TEXT,
    calendar_event_id VARCHAR(255),
    status VARCHAR(50) NOT NULL DEFAULT 'scheduled',
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by INTEGER REFERENCES users(id),
    
    CONSTRAINT valid_status CHECK (status IN ('scheduled', 'completed', 'cancelled', 'rescheduled')),
    CONSTRAINT valid_duration CHECK (duration_minutes > 0 AND duration_minutes <= 480),
    CONSTRAINT future_datetime CHECK (scheduled_datetime >= CURRENT_TIMESTAMP - INTERVAL '1 day')
);

-- Create indexes for interviews
CREATE INDEX IF NOT EXISTS idx_interviews_candidate ON interviews(candidate_id);
CREATE INDEX IF NOT EXISTS idx_interviews_job ON interviews(job_id);
CREATE INDEX IF NOT EXISTS idx_interviews_interviewer ON interviews(interviewer_user_id);
CREATE INDEX IF NOT EXISTS idx_interviews_status ON interviews(status);
CREATE INDEX IF NOT EXISTS idx_interviews_scheduled_datetime ON interviews(scheduled_datetime);
CREATE INDEX IF NOT EXISTS idx_interviews_calendar_event ON interviews(calendar_event_id);

-- Create email_templates table (stores email templates)
CREATE TABLE IF NOT EXISTS email_templates (
    template_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_name VARCHAR(200) NOT NULL UNIQUE,
    template_type VARCHAR(100) NOT NULL,
    subject VARCHAR(500) NOT NULL,
    html_body TEXT NOT NULL,
    text_body TEXT NOT NULL,
    required_variables JSONB NOT NULL DEFAULT '[]',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by INTEGER REFERENCES users(id),
    
    CONSTRAINT valid_template_type CHECK (template_type IN (
        'application_confirmation',
        'mental_test_assignment',
        'interview_confirmation',
        'forgot_password',
        'reset_password',
        'user_invite',
        'candidate_invite'
    ))
);

-- Create indexes for email_templates
CREATE INDEX IF NOT EXISTS idx_email_templates_name ON email_templates(template_name);
CREATE INDEX IF NOT EXISTS idx_email_templates_type ON email_templates(template_type);
CREATE INDEX IF NOT EXISTS idx_email_templates_active ON email_templates(is_active);

-- Insert default email templates with Fluid.live branding (Dark/Light mode adaptive)
INSERT INTO email_templates (template_name, template_type, subject, html_body, text_body, required_variables) VALUES
(
    'forgot_password',
    'forgot_password',
    'Reset Your Password - Fluid.live',
    '<!DOCTYPE html>
    <html>
    <head>
        <meta name="color-scheme" content="light dark">
        <meta name="supported-color-schemes" content="light dark">
        <style>
            @media (prefers-color-scheme: dark) {
                .email-container { background: #0f172a !important; }
                .content-section { background: #1e293b !important; }
                .text-primary { color: #f1f5f9 !important; }
                .text-secondary { color: #cbd5e1 !important; }
                .code-box { background: #1e293b !important; border-color: #334155 !important; }
                .footer-section { background: #1e293b !important; border-color: #334155 !important; }
            }
        </style>
    </head>
    <body style="margin: 0; padding: 0; font-family: ''Inter'', ''Segoe UI'', -apple-system, sans-serif;">
        <div class="email-container" style="max-width: 600px; margin: 0 auto; background: #ffffff;">
            <!-- Header with gradient -->
            <div style="background: linear-gradient(135deg, #4285F4 0%, #0060FF 100%); padding: 40px 32px; text-align: center;">
                <h1 style="color: #ffffff; font-size: 28px; font-weight: 700; margin: 0; letter-spacing: -0.5px;">Fluid.live</h1>
                <p style="color: rgba(255, 255, 255, 0.95); font-size: 14px; margin: 8px 0 0 0; font-weight: 500;">Talent Management Platform</p>
            </div>
            
            <!-- Content -->
            <div class="content-section" style="padding: 48px 32px; background: #ffffff;">
                <h2 class="text-primary" style="color: #0f172a; font-size: 24px; font-weight: 600; margin: 0 0 16px 0;">Password Reset Request</h2>
                <p class="text-secondary" style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 24px 0;">Hello {{candidate_name}},</p>
                <p class="text-secondary" style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 32px 0;">We received a request to reset your password. Use the verification code below to proceed:</p>
                
                <!-- Code Box -->
                <div class="code-box" style="background: #f8fafc; border: 2px solid #e2e8f0; border-radius: 16px; padding: 32px; text-align: center; margin: 0 0 32px 0;">
                    <p style="color: #64748b; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 1.5px; margin: 0 0 16px 0;">Verification Code</p>
                    <h1 style="color: #4285F4; font-size: 48px; font-weight: 700; margin: 0; letter-spacing: 12px; font-family: ''SF Mono'', ''Courier New'', monospace;">{{reset_code}}</h1>
                </div>
                
                <div style="background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%); border-left: 4px solid #f59e0b; border-radius: 8px; padding: 16px 20px; margin: 0 0 24px 0;">
                    <p style="color: #92400e; font-size: 14px; line-height: 1.5; margin: 0;">⏱️ This code expires in <strong>10 minutes</strong></p>
                </div>
                
                <p class="text-secondary" style="color: #64748b; font-size: 14px; line-height: 1.6; margin: 0;">If you didn''t request this, please ignore this email or contact our support team.</p>
            </div>
            
            <!-- Footer -->
            <div class="footer-section" style="background: #f8fafc; padding: 32px; text-align: center; border-top: 1px solid #e2e8f0;">
                <p style="color: #94a3b8; font-size: 13px; margin: 0 0 8px 0; font-weight: 500;">© 2024 Fluid.live. All rights reserved.</p>
                <p style="color: #cbd5e1; font-size: 12px; margin: 0;">This is an automated message, please do not reply.</p>
            </div>
        </div>
    </body>
    </html>',
    'Password Reset Code: {{reset_code}}. This code will expire in 10 minutes. If you didn''t request this, please ignore this email.',
    '["candidate_name", "reset_code"]'
),
(
    'application_confirmation',
    'application_confirmation',
    'Application Received - {{job_title}} | Fluid.live',
    '<!DOCTYPE html>
    <html>
    <head>
        <meta name="color-scheme" content="light dark">
        <meta name="supported-color-schemes" content="light dark">
        <style>
            @media (prefers-color-scheme: dark) {
                .email-container { background: #0f172a !important; }
                .content-section { background: #1e293b !important; }
                .text-primary { color: #f1f5f9 !important; }
                .text-secondary { color: #cbd5e1 !important; }
                .info-box { background: #1e293b !important; border-color: #4285F4 !important; }
                .footer-section { background: #1e293b !important; border-color: #334155 !important; }
            }
        </style>
    </head>
    <body style="margin: 0; padding: 0; font-family: ''Inter'', ''Segoe UI'', -apple-system, sans-serif;">
        <div class="email-container" style="max-width: 600px; margin: 0 auto; background: #ffffff;">
            <!-- Header -->
            <div style="background: linear-gradient(135deg, #4285F4 0%, #0060FF 100%); padding: 40px 32px; text-align: center;">
                <h1 style="color: #ffffff; font-size: 28px; font-weight: 700; margin: 0; letter-spacing: -0.5px;">Fluid.live</h1>
                <p style="color: rgba(255, 255, 255, 0.95); font-size: 14px; margin: 8px 0 0 0; font-weight: 500;">Talent Management Platform</p>
            </div>
            
            <!-- Success Icon -->
            <div style="text-align: center; padding: 40px 32px 24px 32px; background: #ffffff;" class="content-section">
                <div style="display: inline-block; background: linear-gradient(135deg, #10b981 0%, #059669 100%); width: 72px; height: 72px; border-radius: 50%; line-height: 72px; text-align: center;">
                    <span style="color: #ffffff; font-size: 40px; font-weight: bold;">✓</span>
                </div>
            </div>
            
            <!-- Content -->
            <div class="content-section" style="padding: 0 32px 48px 32px; background: #ffffff;">
                <h2 class="text-primary" style="color: #0f172a; font-size: 26px; font-weight: 600; text-align: center; margin: 0 0 24px 0;">Application Received!</h2>
                <p class="text-secondary" style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 16px 0;">Hello {{candidate_name}},</p>
                <p class="text-secondary" style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 28px 0;">Thank you for applying to the <strong class="text-primary" style="color: #0f172a; font-weight: 600;">{{job_title}}</strong> position at <strong style="color: #4285F4; font-weight: 600;">{{company_name}}</strong>.</p>
                
                <!-- Info Box -->
                <div class="info-box" style="background: #f8fafc; border-left: 4px solid #4285F4; border-radius: 8px; padding: 20px 24px; margin: 0 0 28px 0;">
                    <p style="color: #64748b; font-size: 15px; line-height: 1.6; margin: 0;">
                        <span style="font-size: 20px; margin-right: 8px;">📋</span>
                        Your application has been received and is currently under review by our recruitment team.
                    </p>
                </div>
                
                <p class="text-secondary" style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 24px 0;">We will carefully review your profile and get back to you soon regarding the next steps.</p>
                
                <div style="border-top: 1px solid #e2e8f0; padding-top: 24px; margin-top: 32px;">
                    <p class="text-secondary" style="color: #64748b; font-size: 14px; line-height: 1.6; margin: 0;">Best regards,</p>
                    <p class="text-primary" style="color: #0f172a; font-size: 15px; font-weight: 600; margin: 8px 0 0 0;">{{company_name}} Recruitment Team</p>
                </div>
            </div>
            
            <!-- Footer -->
            <div class="footer-section" style="background: #f8fafc; padding: 32px; text-align: center; border-top: 1px solid #e2e8f0;">
                <p style="color: #94a3b8; font-size: 13px; margin: 0 0 8px 0; font-weight: 500;">© 2024 Fluid.live. All rights reserved.</p>
                <p style="color: #cbd5e1; font-size: 12px; margin: 0;">This is an automated message, please do not reply.</p>
            </div>
        </div>
    </body>
    </html>',
    'Application Received for {{job_title}} at {{company_name}}. We will review your application and get back to you soon.',
    '["candidate_name", "job_title", "company_name"]'
)
ON CONFLICT (template_name) DO UPDATE SET
    subject = EXCLUDED.subject,
    html_body = EXCLUDED.html_body,
    text_body = EXCLUDED.text_body,
    required_variables = EXCLUDED.required_variables,
    updated_at = NOW();

-- Add trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_user_google_tokens_updated_at BEFORE UPDATE ON user_google_tokens
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_interviews_updated_at BEFORE UPDATE ON interviews
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_email_templates_updated_at BEFORE UPDATE ON email_templates
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON user_google_tokens TO fluidadmin;
GRANT SELECT, INSERT, UPDATE, DELETE ON email_logs TO fluidadmin;
GRANT SELECT, INSERT, UPDATE, DELETE ON interviews TO fluidadmin;
GRANT SELECT, INSERT, UPDATE, DELETE ON email_templates TO fluidadmin;

-- Migration complete
COMMENT ON TABLE user_google_tokens IS 'Stores encrypted OAuth tokens for Gmail and Calendar access';
COMMENT ON TABLE email_logs IS 'Tracks all emails sent through the system';
COMMENT ON TABLE interviews IS 'Stores scheduled interview information';
COMMENT ON TABLE email_templates IS 'Stores email templates with variable substitution';
