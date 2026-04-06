const { sendEmail } = require('./emailService');

// ─── Shared helpers ───────────────────────────────────────────────────────────

function wrap(inner) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f1f5f9;">
<div style="max-width:580px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.08);">
${inner}
</div></body></html>`;
}

function blueHeader({ subtitle = 'Recruitment Platform', badgeText = '', extraHtml = '' } = {}) {
  const badge = badgeText
    ? `<span style="background:rgba(255,255,255,0.18);color:#fff;font-size:12px;font-weight:600;padding:5px 14px;border-radius:20px;white-space:nowrap;">${badgeText}</span>`
    : '';
  return `<div style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);padding:20px 28px;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="vertical-align:middle;">
      <table cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="vertical-align:middle;padding-right:10px;">
          <img src="https://fluidjobs.ai/images/Rectange-Logo-1500px-Colored-Transparent.png" alt="Fluid.live" style="height:36px;width:auto;display:block;" />
        </td>
        <td style="vertical-align:middle;">
          <div style="color:rgba(255,255,255,0.75);font-size:12px;">${subtitle}</div>
        </td>
      </tr></table>
    </td>
    <td style="text-align:right;vertical-align:middle;">${badge}</td>
  </tr></table>
  ${extraHtml}
</div>`;
}

function stdFooter({ left = '&copy; 2026 Fluid.live &middot; Pune, India', links = 'Unsubscribe &nbsp; Privacy' } = {}) {
  return `<div style="background:#f8fafc;border-top:1px solid #e5e7eb;padding:14px 28px;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="font-size:11px;color:#9ca3af;">${left}</td>
    <td style="text-align:right;font-size:11px;color:#9ca3af;">${links}</td>
  </tr></table>
</div>`;
}

function detailRow(label, value) {
  return `<tr>
  <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;width:38%;font-size:13px;color:#6b7280;vertical-align:top;">${label}</td>
  <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;font-size:14px;color:#111827;font-weight:500;">${value}</td>
</tr>`;
}

function tipsBox(title, tips) {
  const rows = tips.map(t => `<div style="margin-bottom:6px;font-size:13px;color:#16a34a;">&#8594;&nbsp;${t}</div>`).join('');
  return `<div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:18px 20px;margin:20px 0;">
  <div style="font-size:13px;font-weight:700;color:#16a34a;margin-bottom:10px;">${title}</div>${rows}
</div>`;
}

function ctaButton(text, href) {
  return `<div style="margin:24px 0 8px;">
  <a href="${href}" style="display:block;text-align:center;padding:14px 24px;background:#2563EB;color:#fff;text-decoration:none;border-radius:10px;font-size:15px;font-weight:700;">${text}</a>
</div>`;
}

function infoCard(titleLabel, rows) {
  return `<div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;padding:20px 22px;margin:20px 0;">
  <div style="font-size:11px;font-weight:700;color:#2563EB;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:14px;">${titleLabel}</div>
  <table width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>
</div>`;
}

// ─── Template 1: Interview Invitation ────────────────────────────────────────

function buildInterviewInvitationHtml({ candidateName, jobTitle, interviewStage, interviewerName,
  interviewerRole = 'Interviewer', dateStr, timeStr, duration, meetLink, additionalNotes }) {
  const initials = (interviewerName || 'IN').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
  const shortLink = meetLink ? meetLink.replace(/^https?:\/\//, '') : '';

  const detailsCard = infoCard('Interview Details',
    detailRow('Date &amp; Time', `${dateStr} &middot; ${timeStr} IST`) +
    detailRow('Position', `${jobTitle} &nbsp;<span style="background:#dbeafe;color:#1d4ed8;font-size:11px;font-weight:600;padding:2px 8px;border-radius:20px;">${interviewStage}</span>`) +
    detailRow('Format', 'Google Meet (video call)') +
    detailRow('Duration', `${duration} minutes`) +
    (additionalNotes ? detailRow('Notes', additionalNotes) : '')
  );

  const interviewerCard = `<div style="background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:16px 20px;margin:16px 0;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="vertical-align:middle;width:44px;"><div style="width:38px;height:38px;background:#dbeafe;border-radius:50%;text-align:center;line-height:38px;font-size:13px;font-weight:700;color:#1d4ed8;">${initials}</div></td>
    <td style="vertical-align:middle;padding-left:12px;"><div style="font-size:14px;font-weight:600;color:#111827;">${interviewerName || 'Interviewer'}</div><div style="font-size:12px;color:#6b7280;">${interviewerRole} &middot; Fluid.live</div></td>
    <td style="text-align:right;vertical-align:middle;"><span style="background:#dcfce7;color:#16a34a;font-size:12px;font-weight:600;padding:4px 12px;border-radius:20px;">Confirmed</span></td>
  </tr></table>
</div>`;

  const body = `<div style="padding:28px 28px 8px;">
  <p style="margin:0 0 6px;font-size:17px;font-weight:700;color:#111827;">Hi ${candidateName},</p>
  <p style="margin:0 0 4px;font-size:14px;color:#374151;line-height:1.6;">You have been invited to an interview at <strong>Fluid.live</strong>. Please review the details below and confirm your attendance.</p>
  ${detailsCard}
  ${interviewerCard}
  ${meetLink ? ctaButton('Join with Google Meet &rarr;', meetLink) : ''}
  ${meetLink ? `<p style="text-align:center;font-size:13px;color:#6b7280;margin:6px 0 20px;">Meeting link: <a href="${meetLink}" style="color:#2563EB;text-decoration:none;">${shortLink}</a></p>` : ''}
  ${tipsBox('Before your interview', ['Test your camera and microphone beforehand', 'Join from a quiet space with stable internet', 'Have your resume ready to share if asked'])}
  <p style="font-size:13px;color:#6b7280;margin:20px 0 0;line-height:1.7;">Need to reschedule? Reply to this email at least 24 hours before the interview.<br>Questions? Contact <a href="mailto:hr@fluid.live" style="color:#2563EB;text-decoration:none;">hr@fluid.live</a></p>
</div>`;

  return wrap(blueHeader({ subtitle: 'Recruitment Platform', badgeText: interviewStage }) + body + stdFooter());
}

// ─── Template 2: Password Reset OTP ──────────────────────────────────────────

function buildPasswordResetHtml({ userName, verificationCode }) {
  const body = `<div style="padding:28px;">
  <p style="margin:0 0 6px;font-size:17px;font-weight:700;color:#111827;">Hi ${userName},</p>
  <p style="margin:0 0 24px;font-size:14px;color:#374151;line-height:1.6;">We received a request to reset your Fluid.live password. Use the code below - it expires in <span style="color:#dc2626;font-weight:700;">10 minutes</span>.</p>
  <div style="background:#eff6ff;border:2px dashed #93c5fd;border-radius:12px;padding:28px 20px;text-align:center;margin:0 0 20px;">
    <div style="font-size:11px;font-weight:700;color:#2563EB;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:14px;">Verification Code</div>
    <div style="font-size:36px;font-weight:800;color:#1d4ed8;letter-spacing:14px;font-family:'Courier New',Courier,monospace;">${verificationCode}</div>
    <div style="font-size:12px;color:#6b7280;margin-top:12px;">Expires in 10 minutes - Single use only</div>
  </div>
  <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:16px 18px;margin:0 0 20px;">
    <div style="font-size:13px;font-weight:700;color:#dc2626;margin-bottom:6px;">Didn't request this?</div>
    <div style="font-size:13px;color:#dc2626;line-height:1.6;">Ignore this email - your password will remain unchanged. If you are concerned, <a href="https://fluidjobs.ai/login" style="color:#dc2626;">secure your account</a>.</div>
  </div>
  <p style="font-size:13px;color:#6b7280;margin:0;">Need help? Contact <a href="mailto:hr@fluid.live" style="color:#2563EB;text-decoration:none;">hr@fluid.live</a></p>
</div>`;
  return wrap(blueHeader({ subtitle: 'Account Security' }) + body + `<div style="background:#f8fafc;border-top:1px solid #e5e7eb;padding:14px 28px;text-align:center;font-size:11px;color:#9ca3af;">&copy; 2026 Fluid.live - This is an automated security email</div>`);
}

// ─── Template 3: Assessment Invitation (blue) ────────────────────────────────

function buildAssessmentInvitationHtml({ candidateName, jobTitle, testName, testLink, deadline, instructions }) {
  const shortLink = testLink ? testLink.replace(/^https?:\/\//, '').slice(0, 42) + '...' : '';
  const deadlinePill = deadline ? `<div style="margin-top:12px;display:inline-block;background:rgba(255,255,255,0.18);color:#fff;font-size:12px;font-weight:600;padding:5px 14px;border-radius:20px;">Complete by: ${deadline}</div>` : '';

  const header = `<div style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);padding:22px 28px 20px;">
  <table cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="vertical-align:middle;padding-right:12px;"><img src="https://fluidjobs.ai/images/Rectange-Logo-1500px-Colored-Transparent.png" alt="Fluid.live" style="height:36px;width:auto;display:block;" /></td>
    <td style="vertical-align:middle;"><div style="color:#fff;font-size:17px;font-weight:700;line-height:1.2;">Fluid.live</div></td>
  </tr></table>
  <div style="margin-top:14px;">
    <div style="color:#fff;font-size:18px;font-weight:700;">Technical Assessment: ${jobTitle}</div>
    <div style="color:rgba(255,255,255,0.75);font-size:12px;margin-top:4px;">Assessment invited by Fluid.live Recruitment Team</div>
    ${deadlinePill}
  </div>
</div>`;

  const chips = `<div style="margin:20px 0 16px;">
  <span style="display:inline-block;border:1px solid #bfdbfe;color:#2563EB;font-size:12px;font-weight:600;padding:5px 14px;border-radius:20px;margin-right:8px;margin-bottom:6px;">~30 min to complete</span>
  <span style="display:inline-block;border:1px solid #bfdbfe;color:#2563EB;font-size:12px;font-weight:600;padding:5px 14px;border-radius:20px;margin-right:8px;margin-bottom:6px;">Technical Assessment</span>
  <span style="display:inline-block;border:1px solid #bfdbfe;color:#2563EB;font-size:12px;font-weight:600;padding:5px 14px;border-radius:20px;margin-bottom:6px;">Online - Any device</span>
</div>`;

  const instructionsCard = infoCard('Instructions', `<tr><td colspan="2" style="padding:4px 0;font-size:14px;color:#374151;line-height:1.7;">${instructions || 'Complete the technical challenge as described on the assessment page. Ensure you have a stable internet connection before starting. You may not pause once begun.'}</td></tr>`);

  const body = `<div style="padding:28px 28px 8px;">
  <p style="margin:0 0 6px;font-size:17px;font-weight:700;color:#111827;">Hi ${candidateName},</p>
  <p style="margin:0 0 4px;font-size:14px;color:#374151;line-height:1.6;">As part of your application for <strong>${jobTitle}</strong> at Fluid.live, you have been invited to complete a technical assessment.</p>
  ${chips}
  ${instructionsCard}
  ${ctaButton('Start Assessment &rarr;', testLink || '#')}
  ${testLink ? `<p style="text-align:center;font-size:13px;color:#6b7280;margin:6px 0 20px;">Or copy the link: <a href="${testLink}" style="color:#2563EB;text-decoration:none;">${shortLink}</a></p>` : ''}
  ${tipsBox('Quick tips', ['Use a desktop or laptop for best experience', 'Complete in one sitting - timer starts on open', 'Results are reviewed by the hiring team within 2 days'])}
  <p style="font-size:13px;color:#6b7280;margin:20px 0 0;">Questions? Email <a href="mailto:hr@fluid.live" style="color:#2563EB;text-decoration:none;">hr@fluid.live</a></p>
</div>`;

  return wrap(header + body + stdFooter({ left: '&copy; 2026 Fluid.live Recruitment Platform', links: 'Unsubscribe' }));
}

// ─── Template 4: New Application Notification (Internal) ─────────────────────

function buildNewApplicationHtml({ fullName, email, phone, experience, currentCompany, location,
  jobTitle, appliedAt, profileUrl, scheduleUrl, resumeUrl, dashboardUrl }) {
  dashboardUrl = dashboardUrl || 'https://fluidjobs.ai';
  const initials = fullName.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
  const expStr = experience ? experience + ' yrs exp' : '';
  const summary = [expStr, currentCompany, location].filter(Boolean).join(' &middot; ');
  const appliedStr = appliedAt
    ? new Date(appliedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' IST'
    : new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' IST';

  const header = '<div style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);padding:22px 28px 20px;">' +
    '<table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
    '<td style="vertical-align:middle;"><table cellpadding="0" cellspacing="0" border="0"><tr>' +
    '<td style="vertical-align:middle;padding-right:12px;"><img src="https://fluidjobs.ai/images/Rectange-Logo-1500px-Colored-Transparent.png" alt="Fluid.live" style="height:36px;width:auto;display:block;" /></td>' +
    '<td style="vertical-align:middle;"><div style="color:#fff;font-size:17px;font-weight:700;line-height:1.2;">Fluid.live</div><div style="color:rgba(255,255,255,0.75);font-size:12px;">New Application Alert</div></td>' +
    '</tr></table></td>' +
    '<td style="text-align:right;vertical-align:middle;"><span style="background:rgba(255,255,255,0.18);color:#fff;font-size:12px;font-weight:600;padding:5px 14px;border-radius:20px;">' + jobTitle + '</span></td>' +
    '</tr></table>' +
    '<div style="margin-top:18px;"><table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
    '<td style="vertical-align:middle;width:52px;"><div style="width:44px;height:44px;background:rgba(255,255,255,0.22);border-radius:50%;text-align:center;line-height:44px;font-size:15px;font-weight:700;color:#fff;">' + initials + '</div></td>' +
    '<td style="vertical-align:middle;padding-left:12px;"><div style="color:#fff;font-size:17px;font-weight:700;">' + fullName + '</div><div style="color:rgba(255,255,255,0.75);font-size:12px;margin-top:2px;">' + summary + '</div></td>' +
    '<td style="text-align:right;vertical-align:middle;"><span style="background:rgba(255,255,255,0.22);color:#fff;font-size:11px;font-weight:700;padding:4px 12px;border-radius:20px;">New</span></td>' +
    '</tr></table></div></div>';

  const rows = detailRow('Email', '<a href="mailto:' + email + '" style="color:#2563EB;text-decoration:none;">' + email + '</a>') +
    detailRow('Phone', phone || 'Not provided') +
    detailRow('Experience', experience ? experience + ' years' + (currentCompany ? ' &middot; Currently at ' + currentCompany : '') : 'Not specified') +
    detailRow('Location', location || 'Not specified') +
    detailRow('Status', '<span style="color:#d97706;font-weight:600;font-size:13px;">Awaiting review</span>');

  const body = '<div style="padding:22px 28px 8px;">' +
    '<div style="font-size:12px;color:#6b7280;margin-bottom:18px;padding:10px 14px;border:1px solid #e5e7eb;border-radius:8px;">Applied via: Fluid.live careers page &middot; ' + appliedStr + '</div>' +
    infoCard('Applicant Details', rows) +
    (resumeUrl ? '<div style="margin:0 0 20px;"><a href="' + resumeUrl + '" style="display:inline-block;padding:11px 24px;background:#fff;color:#111827;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;border:1px solid #d1d5db;">Download resume</a></div>' : '') +
    '<p style="font-size:12px;color:#6b7280;line-height:1.7;margin:0 0 4px;">This notification was sent to all team members assigned to the <strong>' + jobTitle + '</strong> opening.<br>Manage notification preferences in your <a href="' + dashboardUrl + '" style="color:#2563EB;text-decoration:none;">Fluid.live dashboard</a>.</p>' +
    '</div>';

  return wrap(header + body + stdFooter({ left: '&copy; 2026 Fluid.live Hiring Platform', links: 'Unsubscribe &nbsp; Settings' }));
}

// ─── Template 5: User Invite ──────────────────────────────────────────────────

function buildUserInviteHtml({ name, role, inviteLink, inviterName }) {
  inviterName = inviterName || 'The Fluid.live Team';
  const roleColors = { SuperAdmin: '#1d4ed8', Admin: '#1d4ed8', Recruiter: '#15803d', HR: '#be185d', Interviewer: '#b45309', Sales: '#7e22ce' };
  const roleBgs = { SuperAdmin: '#dbeafe', Admin: '#dbeafe', Recruiter: '#dcfce7', HR: '#fce7f3', Interviewer: '#fef3c7', Sales: '#f3e8ff' };
  const rc = roleColors[role] || '#374151';
  const rb = roleBgs[role] || '#f1f5f9';

  const body = '<div style="padding:28px;">' +
    '<p style="margin:0 0 6px;font-size:17px;font-weight:700;color:#111827;">Hi ' + name + ',</p>' +
    '<p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;"><strong>' + inviterName + '</strong> has invited you to join Fluid.live. You have been assigned the role of <span style="background:' + rb + ';color:' + rc + ';font-size:12px;font-weight:700;padding:2px 10px;border-radius:20px;">' + role + '</span>.</p>' +
    infoCard('What you can do',
      '<tr><td colspan="2" style="padding:4px 0;font-size:13px;color:#374151;line-height:1.9;">' +
      '<div>&#8594;&nbsp; Accept the invitation and set your password</div>' +
      '<div>&#8594;&nbsp; Access the Fluid.live hiring dashboard</div>' +
      '<div>&#8594;&nbsp; Collaborate with your team on candidates and jobs</div>' +
      '</td></tr>'
    ) +
    '<div style="margin:24px 0 8px;"><a href="' + inviteLink + '" style="display:block;text-align:center;padding:14px 24px;background:#2563EB;color:#fff;text-decoration:none;border-radius:10px;font-size:15px;font-weight:700;">Accept Invitation &rarr;</a></div>' +
    '<p style="text-align:center;font-size:12px;color:#6b7280;margin:8px 0 20px;word-break:break-all;">' + inviteLink + '</p>' +
    '<p style="font-size:12px;color:#9ca3af;margin:0;">This invitation link will expire in 48 hours. If you did not expect this email, you can safely ignore it.</p>' +
    '</div>';

  return wrap(blueHeader({ subtitle: 'Team Invitation' }) + body + stdFooter());
}

// ─── Template 6: Candidate Invite ────────────────────────────────────────────

function buildCandidateInviteHtml({ name, inviteLink, jobTitle }) {
  const jobSection = jobTitle
    ? infoCard('Position', detailRow('Role', jobTitle) + detailRow('Company', 'Fluid.live'))
    : '';

  const body = '<div style="padding:28px;">' +
    '<p style="margin:0 0 6px;font-size:17px;font-weight:700;color:#111827;">Hi ' + name + ',</p>' +
    '<p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;">You have been invited to the Fluid.live candidate portal. Click below to set up your account and get started.</p>' +
    jobSection +
    infoCard('Next steps',
      '<tr><td colspan="2" style="padding:4px 0;font-size:13px;color:#374151;line-height:1.9;">' +
      '<div>&#8594;&nbsp; Accept the invitation and create your password</div>' +
      '<div>&#8594;&nbsp; Complete your candidate profile</div>' +
      '<div>&#8594;&nbsp; Track your application status in real time</div>' +
      '</td></tr>'
    ) +
    '<div style="margin:24px 0 8px;"><a href="' + inviteLink + '" style="display:block;text-align:center;padding:14px 24px;background:#2563EB;color:#fff;text-decoration:none;border-radius:10px;font-size:15px;font-weight:700;">Access Portal &rarr;</a></div>' +
    '<p style="text-align:center;font-size:12px;color:#6b7280;margin:8px 0 20px;word-break:break-all;">' + inviteLink + '</p>' +
    '<p style="font-size:12px;color:#9ca3af;margin:0;">This link will expire in 72 hours.</p>' +
    '</div>';

  return wrap(blueHeader({ subtitle: 'Candidate Portal' }) + body + stdFooter());
}

// ─── Template 7: Application Confirmation ────────────────────────────────────

const sendApplicationConfirmation = async (email, candidateName, jobTitle, companyName) => {
  companyName = companyName || 'Fluid.live';
  const body = '<div style="padding:28px;">' +
    '<p style="margin:0 0 6px;font-size:17px;font-weight:700;color:#111827;">Hi ' + candidateName + ',</p>' +
    '<p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;">Thank you for applying for the <strong>' + jobTitle + '</strong> position at <strong>' + companyName + '</strong>. We have received your application and our team will review it shortly.</p>' +
    '<p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;">If shortlisted, you will receive an assessment test link followed by an interview invitation.</p>' +
    '<p style="font-size:13px;color:#6b7280;margin:20px 0 0;">Questions? Contact <a href="mailto:hr@fluid.live" style="color:#2563EB;text-decoration:none;">hr@fluid.live</a></p>' +
    '</div>';
  return sendEmail({ to: email, subject: 'Application Received - ' + jobTitle, html: wrap(blueHeader({ subtitle: 'Recruitment Platform' }) + body + stdFooter({ left: '&copy; 2026 Fluid.live', links: '' })) });
};

// ─── Template 8: Stage Update ────────────────────────────────────────────────

const sendStageUpdate = async ({ to, candidateName, jobTitle, newStage }) => {
  const msgs = {
    'Screening': 'Your application is now under review by our screening team.',
    'L1 Interview': 'Congratulations! You have been shortlisted for a first-round interview.',
    'L2 Interview': 'Great news! You have advanced to the second-round interview.',
    'L3 Interview': 'You have been selected for a third-round interview.',
    'HR Round': 'You have been shortlisted for an HR discussion.',
    'Management Round': 'You have been selected for a management round interview.',
    'Selected': 'Congratulations! We are pleased to inform you that you have been selected.',
    'Rejected': 'Thank you for your interest. After careful consideration, we will not be moving forward at this time.',
    'On Hold': 'Your application is currently on hold. We will update you soon.',
  };
  const message = msgs[newStage] || 'Your application status has been updated to: ' + newStage + '.';
  const body = '<div style="padding:28px;">' +
    '<p style="margin:0 0 6px;font-size:17px;font-weight:700;color:#111827;">Hi ' + candidateName + ',</p>' +
    '<p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;">' + message + '</p>' +
    infoCard('Application Update',
      detailRow('Position', jobTitle) +
      detailRow('Status', '<span style="background:#dbeafe;color:#1d4ed8;font-size:12px;font-weight:600;padding:3px 10px;border-radius:20px;">' + newStage + '</span>')
    ) +
    '<p style="font-size:13px;color:#6b7280;margin:20px 0 0;">Questions? Contact <a href="mailto:hr@fluid.live" style="color:#2563EB;text-decoration:none;">hr@fluid.live</a></p>' +
    '</div>';
  return sendEmail({ to, subject: 'Application Update - ' + jobTitle, html: wrap(blueHeader({ subtitle: 'Recruitment Platform' }) + body + stdFooter()) });
};


// ─── Candidate Job Invitation (direct link to job page, no password setup) ───

function buildCandidateJobInviteHtml({ name, jobTitle, jobUrl, jobLocation, inviterName }) {
  inviterName = inviterName || 'Fluid.live Team';
  const locationStr = jobLocation ? ' &middot; ' + jobLocation : '';

  const jobCard = jobTitle ? `
  <div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;padding:20px 22px;margin:20px 0;">
    <div style="font-size:11px;font-weight:700;color:#2563EB;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:10px;">Open Position</div>
    <div style="font-size:18px;font-weight:700;color:#111827;margin-bottom:4px;">${jobTitle}</div>
    <div style="font-size:13px;color:#6b7280;">Fluid.live${locationStr}</div>
  </div>` : `
  <div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;padding:20px 22px;margin:20px 0;">
    <div style="font-size:14px;color:#374151;">We have exciting opportunities that match your profile. Explore our current openings.</div>
  </div>`;

  const body = '<div style="padding:28px;">' +
    '<p style="margin:0 0 6px;font-size:17px;font-weight:700;color:#111827;">Hi ' + name + ',</p>' +
    '<p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;"><strong>' + inviterName + '</strong> from Fluid.live has personally invited you to explore a career opportunity.</p>' +
    jobCard +
    '<div style="margin:24px 0 8px;"><a href="' + jobUrl + '" style="display:block;text-align:center;padding:14px 24px;background:#2563EB;color:#fff;text-decoration:none;border-radius:10px;font-size:15px;font-weight:700;">' + (jobTitle ? 'View Job Opening &rarr;' : 'Explore Openings &rarr;') + '</a></div>' +
    '<p style="text-align:center;font-size:12px;color:#6b7280;margin:8px 0 20px;word-break:break-all;">' + jobUrl + '</p>' +
    '<p style="font-size:13px;color:#6b7280;margin:20px 0 0;">Questions? Contact <a href="mailto:hr@fluid.live" style="color:#2563EB;text-decoration:none;">hr@fluid.live</a></p>' +
    '</div>';

  return wrap(blueHeader({ subtitle: 'Career Opportunity' }) + body + stdFooter());
}

module.exports = {
  buildInterviewInvitationHtml,
  buildPasswordResetHtml,
  buildAssessmentInvitationHtml,
  buildNewApplicationHtml,
  buildUserInviteHtml,
  buildCandidateInviteHtml,
  buildCandidateJobInviteHtml,
  sendApplicationConfirmation,
  sendStageUpdate,
};
