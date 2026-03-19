const pool = require('./config/database');
const bcrypt = require('bcrypt');

(async () => {
    try {
        const passwordHash = await bcrypt.hash('password123', 10);
        
        const updateUsers = await pool.query(
            "UPDATE users SET password = $1 WHERE email IN ('ram@fluid.live', 'raj@fluid.live', 'meetpandya@fluid.live')",
            [passwordHash]
        );
        console.log(`Updated ${updateUsers.rowCount} users with password 'password123'`);

        const updateSuperadmins = await pool.query(
            "UPDATE superadmins SET password = $1 WHERE email IN ('sodhi@fluid.live')",
            [passwordHash]
        );
        console.log(`Updated ${updateSuperadmins.rowCount} superadmins with password 'password123'`);
        
    } catch(e) {
        console.error(e.message);
    } finally {
        process.exit(0);
    }
})();
