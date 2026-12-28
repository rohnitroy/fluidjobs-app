const pool = require('../config/database');

// A restricted candidate can still be taken out of a pipeline, just not moved along it
const EXIT_STAGES = ['Rejected', 'Dropped', 'No Show', 'On Hold'];

// Pass the email too when something is about to be sent to it: the id may be missing or not match
const isRestricted = async (candidateId, email = null) => {
  const { rowCount } = await pool.query(
    `SELECT 1 FROM candidate_restrictions
     WHERE is_active = true AND (candidate_id = $1
       OR candidate_id IN (SELECT candidate_id FROM candidates WHERE LOWER(email) = LOWER(TRIM($2))))
     LIMIT 1`,
    [candidateId, email]
  );
  return rowCount > 0;
};

/** The reason this move isn't allowed, or null if it is. */
const restrictedMoveError = async (candidateId, newStage) =>
  !EXIT_STAGES.includes(newStage) && await isRestricted(candidateId)
    ? 'This candidate is restricted and cannot be moved forward. Remove the restriction first.'
    : null;

module.exports = { isRestricted, restrictedMoveError };
