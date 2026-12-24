const rateLimit = require('express-rate-limit');

// Blocks an email address for 15 minutes after several wrong guesses, wherever they come from.
// Only wrong guesses count: the route marks one with res.locals.wrongGuess = true.
// ponytail: counts are kept in memory, so they restart with the server and aren't shared between
// several servers. Use a shared store (e.g. Redis) if the backend ever runs as more than one process.
const blockAfter = (max, error) => rateLimit({
  windowMs: 15 * 60 * 1000,
  max,
  keyGenerator: (req) => String(req.body?.email || '').trim().toLowerCase(),
  skipSuccessfulRequests: true,
  requestWasSuccessful: (req, res) => !res.locals.wrongGuess,
  message: { error },
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = {
  // The login page tries the SuperAdmin login and then the staff login, so a wrong SuperAdmin password counts twice
  passwordGuessLimiter: blockAfter(10, 'Too many wrong passwords. Please try again in 15 minutes.'),
  codeGuessLimiter: blockAfter(5, 'Too many wrong codes. Please try again in 15 minutes.'),
};
