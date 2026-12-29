const pool = require('../config/database');

// A restricted candidate can still be taken out of a pipeline, just not moved along it
const EXIT_STAGES = ['Rejected', 'Dropped', 'No Show', 'On Hold'];

// The last 10 digits, so "+91 98450 00000" and "9845000000" match. Placeholders like 9999999999 don't count.
const last10 = expr => `(SELECT d FROM RIGHT(REGEXP_REPLACE(${expr}, '\\D', '', 'g'), 10) d WHERE LENGTH(d) = 10 AND d !~ '^(\\d)\\1{9}$')`;

// A restriction covers the person, not one profile: another profile with the same email or phone number counts too.
// Pass the email and phone when they come from a form, because the id may be missing or not match.
const isRestricted = async (candidateId, email = null, phone = null) => {
  const { rowCount } = await pool.query(
    `SELECT 1 FROM candidate_restrictions r
     LEFT JOIN candidates c ON c.candidate_id = r.candidate_id
     WHERE r.is_active = true AND (r.candidate_id = $1::text
       OR LOWER(c.email) = LOWER(TRIM($2::text))
       OR ${last10('c.phone_number')} IN (
         ${last10('$3::text')},
         (SELECT ${last10('me.phone_number')} FROM candidates me WHERE me.candidate_id = $1::text LIMIT 1)))
     LIMIT 1`,
    [candidateId, email, phone]
  );
  return rowCount > 0;
};

const RESTRICTED = 'This candidate is restricted (or shares an email or phone number with someone who is)';
const LIFT_FIRST = 'An Admin or SuperAdmin has to remove the restriction first.';

/** The reason this move isn't allowed, or null if it is. */
const restrictedMoveError = async (candidateId, newStage) =>
  !EXIT_STAGES.includes(newStage) && await isRestricted(candidateId)
    ? `${RESTRICTED} and cannot be moved forward. ${LIFT_FIRST}`
    : null;

module.exports = { isRestricted, restrictedMoveError, last10, RESTRICTED, LIFT_FIRST };
