const pool = require('./config/database');

const templates = [
  {
    name: 'forgot_password',
    type: 'forgot_password',
    subject: 'Reset Your Password - Fluid.live',
    html: `<!DOCTYPE html>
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
    <body style="margin: 0; padding: 0; font-family: 'Inter', 'Segoe UI', -apple-system, sans-serif;">
        <div class="email-container" style="max-width: 600px; margin: 0 auto; background: #ffffff;">
            <div style="background: linear-gradient(135deg, #4285F4 0%, #0060FF 100%); padding: 40px 32px; text-align: center;">
                <h1 style="color: #ffffff; font-size: 28px; font-weight: 700; margin: 0; letter-spacing: -0.5px;">Fluid.live</h1>
                <p style="color: rgba(255, 255, 255, 0.95); font-size: 14px; margin: 8px 0 0 0; font-weight: 500;">Talent Management Platform</p>
            </div>
            <div class="content-section" style="padding: 48px 32px; background: #ffffff;">
                <h2 class="text-primary" style="color: #0f172a; font-size: 24px; font-weight: 600; margin: 0 0 16px 0;">Password Reset Request</h2>
                <p class="text-secondary" style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 24px 0;">Hello {{candidate_name}},</p>
                <p class="text-secondary" style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 32px 0;">We received a request to reset your password. Use the verification code below to proceed:</p>
                <div class="code-box" style="background: #f8fafc; border: 2px solid #e2e8f0; border-radius: 16px; padding: 32px; text-align: center; margin: 0 0 32px 0;">
                    <p style="color: #64748b; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 1.5px; margin: 0 0 16px 0;">Verification Code</p>
                    <h1 style="color: #4285F4; font-size: 48px; font-weight: 700; margin: 0; letter-spacing: 12px; font-family: 'SF Mono', 'Courier New', monospace;">{{reset_code}}</h1>
                </div>
                <div style="background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%); border-left: 4px solid #f59e0b; border-radius: 8px; padding: 16px 20px; margin: 0 0 24px 0;">
                    <p style="color: #92400e; font-size: 14px; line-height: 1.5; margin: 0;">⏱️ This code expires in <strong>10 minutes</strong></p>
                </div>
                <p class="text-secondary" style="color: #64748b; font-size: 14px; line-height: 1.6; margin: 0;">If you didn't request this, please ignore this email or contact our support team.</p>
            </div>
            <div class="footer-section" style="background: #f8fafc; padding: 32px; text-align: center; border-top: 1px solid #e2e8f0;">
                <p style="color: #94a3b8; font-size: 13px; margin: 0 0 8px 0; font-weight: 500;">© 2024 Fluid.live. All rights reserved.</p>
                <p style="color: #cbd5e1; font-size: 12px; margin: 0;">This is an automated message, please do not reply.</p>
            </div>
        </div>
    </body>
    </html>`,
    text: 'Password Reset Code: {{reset_code}}. This code will expire in 10 minutes.',
    variables: ['candidate_name', 'reset_code']
  },
  {
    name: 'application_confirmation',
    type: 'application_confirmation',
    subject: 'Application Received - {{job_title}} | Fluid.live',
    html: `<!DOCTYPE html>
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
    <body style="margin: 0; padding: 0; font-family: 'Inter', 'Segoe UI', -apple-system, sans-serif;">
        <div class="email-container" style="max-width: 600px; margin: 0 auto; background: #ffffff;">
            <div style="background: linear-gradient(135deg, #4285F4 0%, #0060FF 100%); padding: 40px 32px; text-align: center;">
                <h1 style="color: #ffffff; font-size: 28px; font-weight: 700; margin: 0; letter-spacing: -0.5px;">Fluid.live</h1>
                <p style="color: rgba(255, 255, 255, 0.95); font-size: 14px; margin: 8px 0 0 0; font-weight: 500;">Talent Management Platform</p>
            </div>
            <div style="text-align: center; padding: 40px 32px 24px 32px; background: #ffffff;" class="content-section">
                <div style="display: inline-block; background: linear-gradient(135deg, #10b981 0%, #059669 100%); width: 72px; height: 72px; border-radius: 50%; line-height: 72px; text-align: center;">
                    <span style="color: #ffffff; font-size: 40px; font-weight: bold;">✓</span>
                </div>
            </div>
            <div class="content-section" style="padding: 0 32px 48px 32px; background: #ffffff;">
                <h2 class="text-primary" style="color: #0f172a; font-size: 26px; font-weight: 600; text-align: center; margin: 0 0 24px 0;">Application Received!</h2>
                <p class="text-secondary" style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 16px 0;">Hello {{candidate_name}},</p>
                <p class="text-secondary" style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 28px 0;">Thank you for applying to the <strong class="text-primary" style="color: #0f172a; font-weight: 600;">{{job_title}}</strong> position at <strong style="color: #4285F4; font-weight: 600;">{{company_name}}</strong>.</p>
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
            <div class="footer-section" style="background: #f8fafc; padding: 32px; text-align: center; border-top: 1px solid #e2e8f0;">
                <p style="color: #94a3b8; font-size: 13px; margin: 0 0 8px 0; font-weight: 500;">© 2024 Fluid.live. All rights reserved.</p>
                <p style="color: #cbd5e1; font-size: 12px; margin: 0;">This is an automated message, please do not reply.</p>
            </div>
        </div>
    </body>
    </html>`,
    text: 'Application Received for {{job_title}} at {{company_name}}. We will review your application and get back to you soon.',
    variables: ['candidate_name', 'job_title', 'company_name']
  }
];

async function updateTemplates() {
  try {
    console.log('🔄 Updating email templates...');
    
    for (const template of templates) {
      await pool.query(`
        INSERT INTO email_templates (
          template_name,
          template_type,
          subject,
          html_body,
          text_body,
          required_variables
        ) VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (template_name) DO UPDATE SET
          subject = EXCLUDED.subject,
          html_body = EXCLUDED.html_body,
          text_body = EXCLUDED.text_body,
          required_variables = EXCLUDED.required_variables,
          updated_at = NOW()
      `, [
        template.name,
        template.type,
        template.subject,
        template.html,
        template.text,
        JSON.stringify(template.variables)
      ]);
      
      console.log(`✅ Updated template: ${template.name}`);
    }
    
    console.log('✅ All templates updated successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error updating templates:', error);
    process.exit(1);
  }
}

updateTemplates();
