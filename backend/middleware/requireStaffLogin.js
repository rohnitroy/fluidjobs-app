const { authenticateToken } = require('./auth');

// The only API addresses that work without logging in. Anything not listed needs a login,
// so a new route is protected by default.
const PUBLIC = [
  // Logging in, resetting a password, accepting an invitation
  ['POST', /^\/superadmin\/login$/],
  ['POST', /^\/auth\/(admin\/login|login|signup|forgot-password|verify-reset-code|reset-password|accept-invite)$/],
  ['GET', /^\/auth\/(validate-invite\/[^/]+|(google|linkedin)(\/callback)?)$/],
  ['POST', /^\/forgot-password\/(send-code|verify-code|reset-password)$/],
  // Careers pages
  ['GET', /^\/jobs(-enhanced)?(\/published|\/\d+)?$/],
  ['GET', /^\/suggestions\/(skills|locations)$/],
  ['POST', /^\/job-applications\/(public-apply|check-rejected)$/],
  // Opened by the browser itself, which can't send the login header. These two check a token in the address.
  ['GET', /^\/realtime\/events$/],
  ['GET', /^\/google-oauth\/(authorize|callback)$/],
  // Call results from the AI calling agent, which proves itself with a shared secret instead of a login
  ['POST', /^\/integrations\/calling-agent\/result$/],
  // Job cover images only, from our own storage
  ['GET', /^\/image-proxy$/],
];

const isPublic = (method, path) => {
  const p = path.replace(/\/+$/, '');
  return PUBLIC.some(([m, re]) => m === method && re.test(p));
};

const requireStaffLogin = (req, res, next) =>
  isPublic(req.method, req.path) ? next() : authenticateToken(req, res, next);

module.exports = { requireStaffLogin, isPublic };

// Self-check: node middleware/requireStaffLogin.js
if (require.main === module) {
  const assert = require('assert');
  const open = ['GET /jobs-enhanced/published', 'GET /jobs/4', 'GET /jobs-enhanced/', 'POST /superadmin/login', 'POST /job-applications/public-apply',
    'POST /integrations/calling-agent/result'];
  const closed = ['PUT /jobs-enhanced/4', 'PUT /jobs-enhanced/update-status/4', 'GET /jobs/4/activity', 'GET /jobs-enhanced/list', 'GET /audit-logs',
    'POST /candidate-restrictions/restrict', 'POST /ai/generate-jd', 'GET /candidates', 'GET /superadmin/login', 'POST /auth/login/x', 'POST /database/setup', 'GET /',
    'GET /verification-calls/pending', 'POST /verification-calls/1/approve'];
  const check = r => isPublic(...r.split(' '));
  open.forEach(r => assert(check(r), `${r} should be public`));
  closed.forEach(r => assert(!check(r), `${r} should need a login`));
  console.log('ok');
}
