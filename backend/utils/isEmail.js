/** Looks like a real email address: one @, no spaces, and a domain ending such as .com */
const isEmail = value =>
  typeof value === 'string' && value.length <= 255 && /^[^\s@,;<>()]+@([^\s@.,;<>()]+\.)+[^\s@.,;<>()\d]{2,}$/.test(value);

module.exports = { isEmail };

// Self-check: node utils/isEmail.js
if (require.main === module) {
  const assert = require('assert');
  ['a@b.com', 'first.last+tag@mail.co.in', "o'neil@x-y.org"].forEach(e => assert(isEmail(e), e));
  ['abc', 'a@b', 'a@b.c', 'a b@c.com', 'a@@b.com', 'a@b..com', 'a@b.com, c@d.com', '@b.com', '', null].forEach(e => assert(!isEmail(e), String(e)));
  console.log('ok');
}
