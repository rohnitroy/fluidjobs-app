const jwt = require('jsonwebtoken');
const pool = require('../config/database');

const refuse = (status, code, message) => Object.assign(new Error(message), { status, code });

/**
 * Turn a login token into the staff member it belongs to, or throw { status, code, message }.
 * The account is looked up every time, so deleting someone or changing their role takes effect at once.
 */
const verifyStaffToken = async (token) => {
  if (!token) throw refuse(401, 'NO_TOKEN', 'Access token required');

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    console.log(`[AUTH] Token verification failed: ${err.name} - ${err.message}`);
    if (err.name === 'TokenExpiredError') throw refuse(403, 'TOKEN_EXPIRED', 'Token expired. Please login again.');
    throw refuse(403, 'TOKEN_INVALID', 'Invalid token. Please login again.');
  }

  // Candidates have no staff id. Everything behind this check is for staff.
  if (!payload.id) throw refuse(403, 'STAFF_ONLY', 'This is only available to staff');

  const { rows: [staff] } = await pool.query('SELECT name, email, role, is_active FROM users WHERE id = $1', [payload.id]);
  if (!staff || staff.is_active === false) {
    throw refuse(401, 'ACCOUNT_DISABLED', 'This account is no longer active. Please contact your administrator.');
  }

  // SuperAdmin logins carry the role as 'superadmin', and some routes rely on that spelling
  const stillSuperAdmin = staff.role === 'SuperAdmin' && String(payload.role).toLowerCase() === 'superadmin';
  return { ...payload, name: staff.name, email: staff.email, role: stillSuperAdmin ? payload.role : staff.role };
};

const authenticateToken = async (req, res, next) => {
  if (req.staffVerified) return next(); // already checked for this request by requireStaffLogin
  try {
    req.user = await verifyStaffToken(req.headers['authorization']?.split(' ')[1]);
    req.staffVerified = true;
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message, code: err.code });
    console.error('[AUTH] Could not check login:', err.message);
    return res.status(500).json({ error: 'Could not check your login. Please try again.' });
  }
  next();
};

/** Allow only these roles (lower case). Use after the login check. */
const requireRole = (...roles) => (req, res, next) => {
  if (roles.includes(String(req.user?.role).toLowerCase())) return next();
  const error = 'Your role does not have permission to do this.';
  res.status(403).json({ success: false, error, message: error });
};

module.exports = { authenticateToken, verifyStaffToken, requireRole };
