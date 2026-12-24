const jwt = require('jsonwebtoken');

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'Access token required', code: 'NO_TOKEN' });
  }
  
  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      // Provide more specific error messages
      let errorMessage = 'Invalid token';
      let errorCode = 'INVALID_TOKEN';
      
      if (err.name === 'TokenExpiredError') {
        errorMessage = 'Token expired. Please login again.';
        errorCode = 'TOKEN_EXPIRED';
      } else if (err.name === 'JsonWebTokenError') {
        errorMessage = 'Invalid token. Please login again.';
        errorCode = 'TOKEN_INVALID';
      } else if (err.name === 'NotBeforeError') {
        errorMessage = 'Token not yet valid';
        errorCode = 'TOKEN_NOT_ACTIVE';
      }
      
      console.log(`[AUTH] Token verification failed: ${err.name} - ${err.message}`);
      return res.status(403).json({ error: errorMessage, code: errorCode });
    }
    // Candidates have no staff id. Everything behind this check is for staff.
    if (!user.id) {
      return res.status(403).json({ error: 'This is only available to staff', code: 'STAFF_ONLY' });
    }
    req.user = user;
    next();
  });
};

module.exports = { authenticateToken };