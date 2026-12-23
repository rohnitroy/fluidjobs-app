// Removes salary details from a job description (HTML or plain text) when the recruiter keeps salary hidden.
// ponytail: pattern-based, so a money figure that isn't pay ("manage a Rs 5 crore budget") goes too, and
// amounts with no currency or unit ("pay: 28 to 38") are only caught by the prompt. Prefers hiding over leaking.

const LABEL = '(?:expected |annual |monthly |gross |fixed )?(?:compensation|salary|ctc|stipend|pay|remuneration)';
const EXTRAS = '(?:\\s|&amp;|&|/|:|-|and|range|details|package|benefits|perks|offered)*';

const SECTION = new RegExp(`<h[1-6][^>]*>(?:\\s|<(?!/h)[^>]+>)*${LABEL}${EXTRAS}(?:</(?!h)[^>]+>|\\s)*</h[1-6]>[\\s\\S]*?(?=<h[1-6]|$)`, 'gi');
const MONEY = /(?:₹|\bINR|\bRs\b\.?|[$€£])\s*\d|\d\s*(?:LPA|L\.?P\.?A|lakhs?|lacs?|crores?)\b|\bCTC\b|\b(?:salary|stipend|remuneration)\b[^.]*\d/i;
const LABEL_ONLY = new RegExp(`^${LABEL}${EXTRAS}$`, 'i');

function stripSalary(text) {
  return text
    .replace(SECTION, '')
    // Text between tags: drop only the sentence, line or "|" part that states pay
    .replace(/[^<>]+(?=<|$)/g, node => MONEY.test(node)
      ? node.split(/(?<=\n)|(?<=[!?;|]|(?<!\bRs)\.)(?=\s)/i).filter(part => !MONEY.test(part)).join('').replace(/\s*\|\s*$/, '')
      : node)
    // Items left empty, or with just the "Salary:" label
    .replace(/<(li|p)>((?:(?!<\/?(?:li|p|ul|ol)\b)[\s\S])*)<\/\1>/gi, (item, _tag, inner) => {
      const left = inner.replace(/<[^>]+>|&nbsp;/g, '').trim();
      return !left || LABEL_ONLY.test(left) ? '' : item;
    })
    .trim();
}

module.exports = { stripSalary };

// Self-check: node utils/stripSalary.js
if (require.main === module) {
  const assert = require('assert');
  const gone = (input, keep = []) => {
    const out = stripSalary(input);
    assert(!/28|38|CTC|salary/i.test(out), `leaked: ${out}`);
    keep.forEach(k => assert(out.includes(k), `lost "${k}": ${out}`));
  };
  gone('<h3>Role</h3><p>Build APIs.</p><h3>Compensation</h3><p>INR 28,00,000 to INR 38,00,000 per year</p><h3>Skills</h3><ul><li>SQL</li></ul>', ['Build APIs.', 'Skills', 'SQL']);
  gone('<h3><strong>Salary &amp; Benefits:</strong></h3><ul><li>28 LPA</li></ul>');
  gone('<p>Location: Pune | CTC: 28-38 LPA | Experience: 5-8 years</p>', ['Location: Pune', 'Experience: 5-8 years']);
  gone('<ul><li><strong>Salary:</strong> Rs. 28,00,000 per year</li><li>Node.js</li></ul>', ['Node.js']);
  gone('<p>You will own the API. The role pays ₹28 lakhs. You will mentor two engineers.</p>', ['own the API.', 'mentor two engineers.']);
  gone('Backend Engineer\nSalary: 28 to 38 lakhs\nLocation: Pune', ['Backend Engineer', 'Location: Pune']);
  const safe = '<h3>Compensation Analyst</h3><p>Tune tables with over 50 million rows, 5-8 years. Build payroll and salary tools.</p>';
  assert.strictEqual(stripSalary(safe), safe);
  console.log('stripSalary ok');
}
