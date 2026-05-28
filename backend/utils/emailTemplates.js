const { sendEmail } = require('./emailService');

function wrap(inner) {
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head><body style="margin:0;padding:20px;font-family:Arial,sans-serif;background:#f1f5f9;"><div style="max-width:580px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.08);">' + inner + '</div></body></html>';
}

function whiteHeader(opts) {
  opts = opts || {};
  var subtitle = opts.subtitle || 'Recruitment Platform';
  var badgeText = opts.badgeText || '';
  var badge = badgeText ? '<table cellpadding="0" cellspacing="0" style="display:inline-block;vertical-align:middle;"><tr><td style="background:#f1f5f9;color:#1e293b;font-size:12px;font-weight:600;padding:5px 14px;border-radius:20px;border:1px solid #e2e8f0;white-space:nowrap;">' + badgeText + '</td></tr></table>' : '';
  return '<div style="background:#ffffff;padding:20px 28px;border-bottom:1px solid #e5e7eb;"><table width="100%" cellpadding="0" cellspacing="0"><tr><td><img src="https://fluidjobs.ai/images/Rectange-Logo-1500px-Colored-Transparent.png" alt="Fluid.live" style="height:36px;width:auto;" />&nbsp;<span style="color:#64748b;font-size:12px;">' + subtitle + '</span></td><td style="text-align:right;">' + badge + '</td></tr></table></div>';
}

function stdFooter(opts) {
  opts = opts || {};
  var left = opts.left || '&copy; 2026 Fluid.live';
  var links = opts.links !== undefined ? opts.links : 'Unsubscribe';
  return '<div style="background:#f8fafc;border-top:1px solid #e5e7eb;padding:14px 28px;"><table width="100%" cellpadding="0" cellspacing="0"><tr><td style="font-size:11px;color:#9ca3af;">' + left + '</td><td style="text-align:right;font-size:11px;color:#9ca3af;">' + links + '</td></tr></table></div>';
}

function detailRow(label, value) {
  return '<tr><td style="padding:10px 0;border-bottom:1px solid #f1f5f9;width:38%;font-size:13px;color:#6b7280;">' + label + '</td><td style="padding:10px 0;border-bottom:1px solid #f1f5f9;font-size:14px;color:#111827;font-weight:500;">' + value + '</td></tr>';
}

function infoCard(titleLabel, rows) {
  return '<div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;padding:20px 22px;margin:20px 0;"><div style="font-size:11px;font-weight:700;color:#2563EB;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:14px;">' + titleLabel + '</div><table width="100%" cellpadding="0" cellspacing="0">' + rows + '</table></div>';
}

function ctaButton(text, href) {
  return '<div style="margin:24px 0 8px;"><a href="' + href + '" style="display:block;text-align:center;padding:14px 24px;background:#2563EB;color:#fff;text-decoration:none;border-radius:10px;font-size:15px;font-weight:700;">' + text + '</a></div>';
}

function buildInterviewInvitationHtml(p) {
  var candidateName = p.candidateName || 'Candidate';
  var jobTitle = p.jobTitle || '';
  var interviewStage = p.interviewStage || 'Interview';
  var interviewerName = p.interviewerName || 'Interviewer';
  var dateStr = p.dateStr || '';
  var timeStr = p.timeStr || '';
  var duration = p.duration || '';
  var meetLink = p.meetLink || '';
  var additionalNotes = p.additionalNotes || '';
  var shortLink = meetLink ? meetLink.replace(/^https?:\/\//, '') : '';
  var details = infoCard('Interview Details',
    detailRow('Date & Time', dateStr + ' &middot; ' + timeStr + ' IST') +
    detailRow('Position', jobTitle) +
    detailRow('Stage', interviewStage) +
    detailRow('Format', 'Google Meet (video call)') +
    detailRow('Duration', duration + ' minutes') +
    (additionalNotes ? detailRow('Notes', additionalNotes) : '')
  );
  var guidelines = '<div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:16px 20px;margin:16px 0;"><div style="font-size:13px;font-weight:700;color:#1d4ed8;margin-bottom:8px;">Interview Guidelines</div><div style="font-size:13px;color:#1e40af;margin-bottom:4px;">&#8594; Join on time with a stable internet connection.</div><div style="font-size:13px;color:#1e40af;margin-bottom:4px;">&#8594; Test your camera and microphone beforehand.</div><div style="font-size:13px;color:#1e40af;">&#8594; Avoid AI tools or unfair assistance during the interview.</div></div>';
  var body = '<div style="padding:28px 28px 8px;"><p style="margin:0 0 6px;font-size:17px;font-weight:700;color:#111827;">Hi ' + candidateName + ',</p><p style="margin:0 0 4px;font-size:14px;color:#374151;line-height:1.6;">You have been invited to an interview at <strong>Fluid.live</strong>.</p>' + details + (meetLink ? ctaButton('Join with Google Meet &rarr;', meetLink) : '') + (meetLink ? '<p style="text-align:center;font-size:13px;color:#6b7280;margin:6px 0 20px;"><a href="' + meetLink + '" style="color:#2563EB;">' + shortLink + '</a></p>' : '') + guidelines + '<p style="font-size:13px;color:#6b7280;margin:20px 0 0;">Questions? Contact <a href="mailto:hrteam@fluid.live" style="color:#2563EB;">hrteam@fluid.live</a></p></div>';
  return wrap(whiteHeader({ subtitle: 'Recruitment Platform', badgeText: interviewStage }) + body + stdFooter());
}

function buildPasswordResetHtml(p) {
  var userName = p.userName || 'User';
  var verificationCode = p.verificationCode || '';
  var body = '<div style="padding:28px;"><p style="margin:0 0 6px;font-size:17px;font-weight:700;color:#111827;">Hi ' + userName + ',</p><p style="margin:0 0 24px;font-size:14px;color:#374151;line-height:1.6;">Use the code below to reset your password. It expires in <span style="color:#dc2626;font-weight:700;">10 minutes</span>.</p><div style="background:#eff6ff;border:2px dashed #93c5fd;border-radius:12px;padding:28px 20px;text-align:center;margin:0 0 20px;"><div style="font-size:11px;font-weight:700;color:#2563EB;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:14px;">Verification Code</div><div style="font-size:36px;font-weight:800;color:#1d4ed8;letter-spacing:14px;font-family:monospace;">' + verificationCode + '</div><div style="font-size:12px;color:#6b7280;margin-top:12px;">Expires in 10 minutes - Single use only</div></div><p style="font-size:13px;color:#6b7280;margin:0;">Need help? Contact <a href="mailto:hrteam@fluid.live" style="color:#2563EB;">hrteam@fluid.live</a></p></div>';
  return wrap(whiteHeader({ subtitle: 'Password Reset' }) + body + stdFooter());
}

function buildAssessmentInvitationHtml(p) {
  var candidateName = p.candidateName || 'Candidate';
  var jobTitle = p.jobTitle || '';
  var testName = p.testName || 'Assessment';
  var testLink = p.testLink || '';
  var deadline = p.deadline || '';
  var instructions = p.instructions || '';
  var shortLink = testLink ? testLink.replace(/^https?:\/\//, '') : '';
  var deadlineSection = deadline ? '<div style="background:#fef3c7;border:1px solid #fde68a;border-radius:10px;padding:14px 18px;margin:16px 0;"><div style="font-size:13px;font-weight:700;color:#92400e;margin-bottom:4px;">Submission Deadline</div><div style="font-size:13px;color:#92400e;">' + deadline + '</div></div>' : '';
  var instructionsCard = infoCard('Instructions', '<tr><td colspan="2" style="padding:4px 0;font-size:14px;color:#374151;line-height:1.7;">' + (instructions || 'Complete the technical challenge as described. You may not pause once begun.') + '</td></tr>');
  var guidelines = '<div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:16px 20px;margin:16px 0;"><div style="font-size:13px;font-weight:700;color:#16a34a;margin-bottom:8px;">Assessment Guidelines</div><div style="font-size:13px;color:#15803d;margin-bottom:4px;">&#8594; Complete before the deadline.</div><div style="font-size:13px;color:#15803d;margin-bottom:4px;">&#8594; Ensure a stable internet connection before starting.</div><div style="font-size:13px;color:#15803d;">&#8594; The timer starts on open.</div></div>';
  var body = '<div style="padding:28px 28px 8px;"><p style="margin:0 0 6px;font-size:17px;font-weight:700;color:#111827;">Hi ' + candidateName + ',</p><p style="margin:0 0 4px;font-size:14px;color:#374151;line-height:1.6;">You have been invited to complete a technical assessment for <strong>' + jobTitle + '</strong> at Fluid.live.</p>' + deadlineSection + instructionsCard + guidelines + (testLink ? ctaButton('Start Assessment &rarr;', testLink) : '<p style="color:#dc2626;font-size:14px;font-weight:600;">Assessment link not provided.</p>') + (testLink ? '<p style="text-align:center;font-size:13px;color:#6b7280;margin:6px 0 20px;"><a href="' + testLink + '" style="color:#2563EB;">' + shortLink + '</a></p>' : '') + '<p style="font-size:13px;color:#6b7280;margin:20px 0 0;">Questions? Email <a href="mailto:hrteam@fluid.live" style="color:#2563EB;">hrteam@fluid.live</a></p></div>';
  return wrap(whiteHeader({ subtitle: 'Technical Assessment', badgeText: testName }) + body + stdFooter({ left: '&copy; 2026 Fluid.live', links: 'Unsubscribe' }));
}

function buildNewApplicationHtml(p) {
  var fullName = p.fullName || '';
  var email = p.email || '';
  var phone = p.phone || '';
  var experience = p.experience || '';
  var currentCompany = p.currentCompany || '';
  var location = p.location || '';
  var jobTitle = p.jobTitle || '';
  var resumeUrl = p.resumeUrl || '';
  var dashboardUrl = p.dashboardUrl || 'https://fluidjobs.ai';
  var initials = fullName.split(' ').map(function(w) { return w[0]; }).join('').toUpperCase().slice(0, 2) || 'NA';
  var rows = detailRow('Email', '<a href="mailto:' + email + '" style="color:#2563EB;">' + email + '</a>') +
    detailRow('Phone', phone || 'Not provided') +
    detailRow('Experience', experience ? experience + ' years' + (currentCompany ? ' at ' + currentCompany : '') : 'Not specified') +
    detailRow('Location', location || 'Not specified') +
    detailRow('Status', '<span style="color:#d97706;font-weight:600;">Awaiting review</span>');
  var candidateBlock = '<div style="padding:0 28px 16px;"><div style="display:flex;align-items:center;"><div style="width:44px;height:44px;background:#e2e8f0;border-radius:50%;text-align:center;line-height:44px;font-size:15px;font-weight:700;color:#475569;flex-shrink:0;">' + initials + '</div><div style="margin-left:12px;"><div style="color:#111827;font-size:17px;font-weight:700;">' + fullName + '</div></div></div></div>';
  var body = '<div style="padding:22px 28px 8px;">' + infoCard('Applicant Details', rows) + (resumeUrl ? '<div style="margin:0 0 20px;"><a href="' + resumeUrl + '" style="display:inline-block;padding:11px 24px;background:#fff;color:#111827;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;border:1px solid #d1d5db;">Download resume</a></div>' : '') + '<p style="font-size:12px;color:#6b7280;margin:0;">Manage in your <a href="' + dashboardUrl + '" style="color:#2563EB;">Fluid.live dashboard</a>.</p></div>';
  return wrap(whiteHeader({ subtitle: 'New Application Alert', badgeText: jobTitle }) + candidateBlock + body + stdFooter({ left: '&copy; 2026 Fluid.live', links: 'Unsubscribe' }));
}

function buildNewApplicationNotificationHtml(p) {
  return buildNewApplicationHtml(p);
}

function buildUserInviteHtml(p) {
  var name = p.name || 'User';
  var role = p.role || 'User';
  var inviteLink = p.inviteLink || '#';
  var inviterName = p.inviterName || 'The Fluid.live Team';
  var roleColors = { SuperAdmin: '#1d4ed8', Admin: '#1d4ed8', Recruiter: '#15803d', HR: '#be185d', Interviewer: '#b45309', Sales: '#7e22ce' };
  var roleBgs = { SuperAdmin: '#dbeafe', Admin: '#dbeafe', Recruiter: '#dcfce7', HR: '#fce7f3', Interviewer: '#fef3c7', Sales: '#f3e8ff' };
  var rc = roleColors[role] || '#374151';
  var rb = roleBgs[role] || '#f1f5f9';
  var body = '<div style="padding:28px;"><p style="margin:0 0 6px;font-size:17px;font-weight:700;color:#111827;">Hi ' + name + ',</p><p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;"><strong>' + inviterName + '</strong> has invited you to join Fluid.live as <span style="background:' + rb + ';color:' + rc + ';font-size:12px;font-weight:700;padding:2px 10px;border-radius:20px;">' + role + '</span>.</p>' + infoCard('What you can do', '<tr><td colspan="2" style="padding:4px 0;font-size:13px;color:#374151;line-height:1.9;"><div>&#8594; Accept the invitation and set your password</div><div>&#8594; Access the Fluid.live hiring dashboard</div><div>&#8594; Collaborate with your team on candidates and jobs</div></td></tr>') + ctaButton('Accept Invitation &rarr;', inviteLink) + '<p style="text-align:center;font-size:12px;color:#6b7280;margin:8px 0 20px;word-break:break-all;">' + inviteLink + '</p><p style="font-size:12px;color:#9ca3af;margin:0;">This invitation expires in 48 hours.</p></div>';
  return wrap(whiteHeader({ subtitle: 'Team Invitation' }) + body + stdFooter());
}

function buildCandidateInviteHtml(p) {
  var name = p.name || 'Candidate';
  var inviteLink = p.inviteLink || '#';
  var jobTitle = p.jobTitle || '';
  var jobSection = jobTitle ? infoCard('Position', detailRow('Role', jobTitle) + detailRow('Company', 'Fluid.live')) : '';
  var body = '<div style="padding:28px;"><p style="margin:0 0 6px;font-size:17px;font-weight:700;color:#111827;">Hi ' + name + ',</p><p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;">You have been invited to the Fluid.live candidate portal.</p>' + jobSection + infoCard('Next steps', '<tr><td colspan="2" style="padding:4px 0;font-size:13px;color:#374151;line-height:1.9;"><div>&#8594; Accept the invitation and create your password</div><div>&#8594; Complete your candidate profile</div><div>&#8594; Track your application status in real time</div></td></tr>') + ctaButton('Access Portal &rarr;', inviteLink) + '<p style="text-align:center;font-size:12px;color:#6b7280;margin:8px 0 20px;word-break:break-all;">' + inviteLink + '</p><p style="font-size:12px;color:#9ca3af;margin:0;">This link expires in 72 hours.</p></div>';
  return wrap(whiteHeader({ subtitle: 'Candidate Portal' }) + body + stdFooter());
}

function buildCandidateJobInviteHtml(p) {
  var name = p.name || 'Candidate';
  var jobTitle = p.jobTitle || '';
  var jobUrl = p.jobUrl || 'https://fluidjobs.ai/careers';
  var jobLocation = p.jobLocation || '';
  var inviterName = p.inviterName || 'Fluid.live Team';
  var locationStr = jobLocation ? ' &middot; ' + jobLocation : '';
  var jobCard = jobTitle
    ? '<div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;padding:20px 22px;margin:20px 0;"><div style="font-size:11px;font-weight:700;color:#2563EB;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:10px;">Open Position</div><div style="font-size:18px;font-weight:700;color:#111827;margin-bottom:4px;">' + jobTitle + '</div><div style="font-size:13px;color:#6b7280;">Fluid.live' + locationStr + '</div></div>'
    : '<div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;padding:20px 22px;margin:20px 0;"><div style="font-size:14px;color:#374151;">We have exciting opportunities that match your profile.</div></div>';
  var body = '<div style="padding:28px;"><p style="margin:0 0 6px;font-size:17px;font-weight:700;color:#111827;">Hi ' + name + ',</p><p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;"><strong>' + inviterName + '</strong> from Fluid.live has personally invited you to explore a career opportunity.</p>' + jobCard + ctaButton((jobTitle ? 'View Job Opening &rarr;' : 'Explore Openings &rarr;'), jobUrl) + '<p style="text-align:center;font-size:12px;color:#6b7280;margin:8px 0 20px;word-break:break-all;">' + jobUrl + '</p><p style="font-size:13px;color:#6b7280;margin:20px 0 0;">Questions? Contact <a href="mailto:hrteam@fluid.live" style="color:#2563EB;">hrteam@fluid.live</a></p></div>';
  return wrap(whiteHeader({ subtitle: 'Career Opportunity' }) + body + stdFooter());
}

var sendApplicationConfirmation = async function(email, candidateName, jobTitle, companyName) {
  companyName = companyName || 'Fluid.live';
  var careersUrl = 'https://fluid.live/careers';
  var initials = (candidateName || 'A').split(' ').map(function(w) { return w[0]; }).join('').toUpperCase().slice(0, 2) || 'A';

  var avatarBlock = '<div style="display:flex;align-items:center;padding:0 28px 20px;">'
    + '<div style="width:48px;height:48px;background:linear-gradient(135deg,#2563EB,#4F8CFF);border-radius:50%;text-align:center;line-height:48px;font-size:16px;font-weight:700;color:#fff;flex-shrink:0;">' + initials + '</div>'
    + '<div style="margin-left:14px;">'
    + '<div style="font-size:17px;font-weight:700;color:#111827;">' + candidateName + '</div>'
    + '<div style="font-size:13px;color:#6b7280;margin-top:1px;">Application submitted successfully</div>'
    + '</div></div>';

  var tickIcon = '<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table cellpadding="0" cellspacing="0"><tr><td align="center" valign="middle" style="width:52px;height:52px;background:#ecfdf5;border-radius:50%;font-size:24px;color:#16a34a;margin-bottom:20px;">&#10004;</td></tr></table></td></tr></table>';

  var detailsCard = infoCard('Application Details',
    detailRow('Position', '<strong>' + jobTitle + '</strong>') +
    detailRow('Company', companyName) +
    detailRow('Status', '<span style="background:#dbeafe;color:#1d4ed8;font-size:12px;font-weight:600;padding:3px 10px;border-radius:20px;">Under Review</span>') +
    detailRow('Submitted', new Date().toLocaleDateString('en-IN', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' }))
  );

  var nextSteps = '<div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;padding:20px 22px;margin:20px 0;">'
    + '<div style="font-size:11px;font-weight:700;color:#2563EB;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:14px;">What Happens Next?</div>'
    + '<div style="font-size:13px;color:#374151;line-height:1.9;">'
    + '<div>&#8594; Our team will review your profile within <strong>3–5 business days</strong>.</div>'
    + '<div>&#8594; If shortlisted, you\'ll receive an email with next steps.</div>'
    + '<div>&#8594; You may also explore other openings at <a href="' + careersUrl + '" style="color:#2563EB;">' + careersUrl + '</a></div>'
    + '</div></div>';

  var body = '<div style="padding:28px 28px 8px;">'
    + '<div style="margin-bottom:8px;">' + tickIcon + '</div>'
    + '<p style="margin:0 0 4px;font-size:17px;font-weight:700;color:#111827;text-align:center;">Application Received!</p>'
    + '<p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;text-align:center;">Hi ' + candidateName + ', thank you for applying to <strong>' + jobTitle + '</strong> at <strong>' + companyName + '</strong>. We\'ve received your application and our team will be in touch.</p>'
    + '</div>';

  var bodyFull = '<div style="padding:0 28px 8px;">' + detailsCard + nextSteps
    + ctaButton('Explore More Openings &rarr;', careersUrl)
    + '<p style="font-size:13px;color:#6b7280;margin:16px 0 8px;text-align:center;">Questions? Reach us at <a href="mailto:hrteam@fluid.live" style="color:#2563EB;">hrteam@fluid.live</a></p>'
    + '</div>';

  var html = wrap(whiteHeader({ subtitle: 'Application Confirmation', badgeText: jobTitle }) + avatarBlock + body + bodyFull + stdFooter({ left: '&copy; 2026 Fluid.live', links: '' }));

  return sendEmail({ to: email, subject: 'Application Received — ' + jobTitle + ' | Fluid.live', html });
};

var sendStageUpdate = async function(p) {
  var msgs = { 'Screening': 'Your application is now under review.', 'L1 Interview': 'You have been shortlisted for a first-round interview.', 'L2 Interview': 'You have advanced to the second-round interview.', 'HR Round': 'You have been shortlisted for an HR discussion.', 'Selected': 'Congratulations! You have been selected.', 'Rejected': 'Thank you for your interest. We will not be moving forward at this time.', 'On Hold': 'Your application is currently on hold.' };
  var message = msgs[p.newStage] || 'Your application status has been updated to: ' + p.newStage + '.';
  var body = '<div style="padding:28px;"><p style="margin:0 0 6px;font-size:17px;font-weight:700;color:#111827;">Hi ' + p.candidateName + ',</p><p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;">' + message + '</p>' + infoCard('Application Update', detailRow('Position', p.jobTitle) + detailRow('Status', '<span style="background:#dbeafe;color:#1d4ed8;font-size:12px;font-weight:600;padding:3px 10px;border-radius:20px;">' + p.newStage + '</span>')) + '<p style="font-size:13px;color:#6b7280;margin:20px 0 0;">Questions? Contact <a href="mailto:hrteam@fluid.live" style="color:#2563EB;">hrteam@fluid.live</a></p></div>';
  return sendEmail({ to: p.to, subject: 'Application Update - ' + p.jobTitle, html: wrap(whiteHeader({ subtitle: 'Recruitment Platform' }) + body + stdFooter()) });
};

module.exports = {
  buildInterviewInvitationHtml,
  buildPasswordResetHtml,
  buildAssessmentInvitationHtml,
  buildNewApplicationHtml,
  buildNewApplicationNotificationHtml,
  buildUserInviteHtml,
  buildCandidateInviteHtml,
  buildCandidateJobInviteHtml,
  sendApplicationConfirmation,
  sendStageUpdate
};
