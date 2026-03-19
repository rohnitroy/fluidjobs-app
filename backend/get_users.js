const pool = require('./config/database');
const fs = require('fs');

(async () => {
    try {
        const users = await pool.query('SELECT role, email FROM users LIMIT 10');
        const superadmins = await pool.query('SELECT email FROM superadmins LIMIT 5');
        const candidates = await pool.query('SELECT email FROM candidates LIMIT 5');
        
        const out = `
=== SUPERADMINS ===
${JSON.stringify(superadmins.rows, null, 2)}

=== ADMINS/HR (users table) ===
${JSON.stringify(users.rows, null, 2)}

=== CANDIDATES ===
${JSON.stringify(candidates.rows, null, 2)}
`;
        fs.writeFileSync('users_list.txt', out);
        console.log('Wrote to users_list.txt');
    } catch(e) {
        fs.writeFileSync('users_list.txt', e.toString());
    } finally {
        process.exit(0);
    }
})();
