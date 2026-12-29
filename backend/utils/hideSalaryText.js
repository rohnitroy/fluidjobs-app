// Takes salary sentences out of a job description when the recruiter chose not to show the salary.
// Only what the public sees is changed; the saved description stays as written.
// ponytail: pattern matching, so an unusual wording ("twelve lakhs") gets through. Add patterns here if that happens.

const BLOCK = /(<\/?(?:p|div|li|ul|ol|h[1-6]|br|tr|td|th|table|tbody|blockquote)\b[^>]*>|\r?\n)/i;
const SENTENCE = /((?<=[.!?])(?<!\bRs\.)\s+)/i;

const CURRENCY = /(?:₹|\brs\.?|\binr|\$|\busd)\s*\d/i;
const LAKHS = /\d\s*(?:-|–|to)?\s*(?:lpa|lakhs?|lacs?|l)\b/i;
const PERIOD = /(?:\bper\s+(?:annum|month|year)\b|\/\s*(?:annum|month|year|yr)\b|\bp\.?a\b|\bannually\b|\bmonthly\b)/i;
const SALARY_WORD = /\b(?:salary|salaries|ctc|compensation|remuneration|stipend)\b/i;
const PLAIN_AMOUNT = /\b\d{1,2}(?:,\d{2})+,\d{3}\b|\b\d{5,}\b|\b\d{2,3},\d{3}\b|\b\d+\s*k\b/i;
const SALARY_HEADING = /^(?:[a-z]+\s+){0,2}(?:salary|ctc|compensation|remuneration|stipend|pay)(?:\s+(?:range|package|details|offered|and benefits|& benefits))?\s*:?$/i;

const plain = html => html.replace(/<[^>]*>/g, ' ').replace(/&#8377;|&#x20b9;/gi, '₹').replace(/&nbsp;/gi, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();

const mentionsSalary = text =>
  /\d\s*lpa\b/i.test(text) ||
  (CURRENCY.test(text) && (SALARY_WORD.test(text) || PERIOD.test(text) || /\bpay\b/i.test(text) || LAKHS.test(text))) ||
  (SALARY_WORD.test(text) && (LAKHS.test(text) || PLAIN_AMOUNT.test(text)));

const hideSalaryText = (description) => {
  if (typeof description !== 'string' || !/\d/.test(description)) return description;
  // Some descriptions are stored as escaped HTML; the careers page unescapes them the same way
  const source = description.includes('&lt;')
    ? description.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    : description;

  const parts = source.split(BLOCK).flatMap(part => BLOCK.test(part) ? [part] : part.split(SENTENCE));
  const drop = i => { parts[i] = (parts[i].match(/<[^>]*>/g) || []).join(''); }; // keep the tags so the page stays well formed
  let heading = -1, changed = false;
  parts.forEach((part, i) => {
    const text = plain(part);
    if (!text) return;
    if (SALARY_HEADING.test(text)) { heading = i; return; }
    // Under a "Salary" heading a bare amount is enough
    if (mentionsSalary(text) || (heading >= 0 && (CURRENCY.test(text) || LAKHS.test(text) || PLAIN_AMOUNT.test(text)))) {
      drop(i);
      if (heading >= 0) drop(heading);
      changed = true;
    }
    heading = -1;
  });
  if (!changed) return description;

  let out = parts.join('');
  for (let before = null; before !== out;) { before = out; out = out.replace(/<(li|p|h[1-6]|strong|b|em|i|u|span|ul|ol)\b[^>]*>\s*<\/\1>/gi, ''); }
  return out;
};

module.exports = { hideSalaryText };

// Self-check: node utils/hideSalaryText.js
if (require.main === module) {
  const assert = require('assert');
  const gone = ['Salary: ₹12-18 LPA', 'CTC: Rs. 12,00,000 - 18,00,000 per annum', 'Stipend of 25k', 'Compensation: 12 to 15 lakhs', 'Pay: ₹50,000 per month',
    'We offer INR 80,000/month', 'Range ₹12L - ₹18L', 'Up to 20 LPA', 'Salary 50,000', '<strong>Salary:</strong> &#8377;12 lakhs'];
  const kept = ['Process salary for 500 employees', 'Manage a budget of ₹5 crore', 'Serve 10 lakh users', '2-4 years of experience', 'Competitive salary',
    'Handle 50,000 requests per second', 'Salary benchmarking for 3 regions', 'Founded in 2015', 'Build payroll for 10,000 people', 'Raised $20 million'];
  gone.forEach(t => assert.strictEqual(plain(hideSalaryText(`<p>Hello.</p><p>${t}</p>`)), 'Hello.', t));
  kept.forEach(t => assert.strictEqual(hideSalaryText(`<p>${t}</p>`), `<p>${t}</p>`, t));
  assert.strictEqual(hideSalaryText('<h3>Role</h3><ul><li>Code</li><li>Salary: 12 LPA</li></ul>'), '<h3>Role</h3><ul><li>Code</li></ul>');
  assert.strictEqual(hideSalaryText('<h3>Salary</h3><p>12,00,000</p><h3>Role</h3>'), '<h3>Role</h3>');
  assert.strictEqual(hideSalaryText('<h3>Competitive salary</h3><p>Lead a team of 12</p>'), '<h3>Competitive salary</h3><p>Lead a team of 12</p>');
  assert.strictEqual(hideSalaryText('Great team. Salary is ₹10 lakhs. Apply now.'), 'Great team.  Apply now.');
  assert.strictEqual(hideSalaryText('&lt;p&gt;Hi&lt;/p&gt;&lt;p&gt;12 LPA&lt;/p&gt;'), '<p>Hi</p>');
  assert.strictEqual(hideSalaryText(null), null);
  console.log('ok');
}
