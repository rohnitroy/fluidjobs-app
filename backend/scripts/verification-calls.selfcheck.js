// Self-check for the AI verification call logic. Run: node scripts/verification-calls.selfcheck.js
// No database or network needed.
const assert = require('assert');
const { proposeChanges } = require('../routes/verificationCalls');
const { confirmedFieldChanged, toE164India, isApproverRole } = require('../utils/callingAgent');

const current = { experience_years: '4.0', notice_period: '30 days', mode_of_job: null };

// Only real differences become proposed corrections; "same"/blank answers are ignored.
assert.deepStrictEqual(
  proposeChanges({ confirmed_experience: '4 years', confirmed_notice_period: '60 days', confirmed_work_mode: 'Hybrid' }, current),
  {
    notice_period: { label: 'Notice Period', from: '30 days', to: '60 days' },
    mode_of_job: { label: 'Work Mode', from: null, to: 'Hybrid' },
  }
);
assert.deepStrictEqual(proposeChanges({ confirmed_notice_period: 'Same', confirmed_experience: 'not specified' }, current), {});
assert.deepStrictEqual(proposeChanges({ corrected_experience: 'about 5.5 yrs' }, current).experience_years.to, 5.5);
assert.deepStrictEqual(proposeChanges({ confirmed_notice_period: '30 DAYS' }, current), {}, 'case-insensitive match');
assert.deepStrictEqual(proposeChanges({ discrepancy_detected: true }, current), {});

// Only edits to confirmed fields trigger a call.
assert.strictEqual(confirmedFieldChanged(current, { notice_period: '30 days', location: 'Pune' }), false);
assert.strictEqual(confirmedFieldChanged(current, { experience_years: 4 }), false, '4 equals 4.0');
assert.strictEqual(confirmedFieldChanged(current, { notice_period: '15 days' }), true);

assert.strictEqual(toE164India('98450 02742'), '+919845002742');
assert.strictEqual(toE164India('+91-98450-02742'), '+919845002742');
assert.strictEqual(toE164India('123'), null);
assert.ok(isApproverRole('superadmin') && isApproverRole('Admin') && !isApproverRole('HR'));

console.log('verification call checks passed');
process.exit(0);
