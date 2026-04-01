require('dotenv').config();
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const pool = new Pool({ host: '72.60.103.151', port: 5432, user: 'fluidadmin', password: 'admin123', database: 'fluiddb' });

async function run() {
  const r = await pool.query("SELECT id, email, role, password_hash FROM users WHERE role != 'SuperAdmin' ORDER BY id");
  const passwords = ['Admin@123', 'admin123', 'Fluid@123', 'fluid123', 'Fluid123', 'Admin123', 'Password@123', 'Recruiter@123', 'Hr@123', 'Meet@123', 'Deepak@123', 'Ram@123', 'Raj@123'];
  
  for (const user of r.rows) {
    let found = null;
    for (const p of passwords) {
      const ok = await bcrypt.compare(p, user.password_hash);
      if (ok) { found = p; break; }
    }
    console.log(user.id, user.email, user.role, '->', found || 'NOT FOUND in list');
  }
  await pool.end();
}
run().catch(e => { console.error(e.message); process.exit(1); });
