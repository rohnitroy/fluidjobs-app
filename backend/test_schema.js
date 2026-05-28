const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:5432/fluidjobs' });
pool.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'candidates'").then(res => {
  console.log(res.rows.map(r=>r.column_name).join(', '));
  process.exit();
}).catch(e => {
  console.error(e);
  process.exit(1);
});
