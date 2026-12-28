const pool = require('../config/database');

// A restricted candidate can still be taken out of a pipeline, just not moved along it
const EXIT_STAGES = ['Rejected', 'Dropped', 'No Show', 'On Hold'];

const isRestricted = async (candidateId) => {
  const { rowCount } = await pool.query(
    'SELECT 1 FROM candidate_restrictions WHERE candidate_id = $1 AND is_active = true LIMIT 1',
    [candidateId]
  );
  return rowCount > 0;
};

/** The reason this move isn't allowed, or null if it is. */
const restrictedMoveError = async (candidateId, newStage) =>
  !EXIT_STAGES.includes(newStage) && await isRestricted(candidateId)
    ? 'This candidate is restricted and cannot be moved forward. Remove the restriction first.'
    : null;

module.exports = { isRestricted, restrictedMoveError };
