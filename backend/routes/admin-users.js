const express = require('express');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { sendEmail } = require('../utils/emailService');
const { buildUserInviteHtml } = require('../utils/emailTemplates');
const router = express.Router();
const pool = require('../config/database');
const { authenticateAdmin } = require('../middleware/adminAuth');
const { checkPermission, getUserPermissions, getRolePermissions, setUserPermission } = require('../middleware/permissions');
const { logAudit } = require('../middleware/auditLogger');
const { emit } = require('../services/realtimeService');

// Check if email exists in users table - NO AUTH REQUIRED (public endpoint for form validation)
router.post('/check-email', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    // Check if email exists in users table (case-insensitive)
    const result = await pool.query(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND (is_active = true OR is_active IS NULL)',
      [email]
    );

    res.json({ exists: result.rows.length > 0 });
  } catch (error) {
    console.error('Check email error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Alias: /users/check-email (called by AdminCreateUser.tsx)
router.post('/users/check-email', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });
    const result = await pool.query(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND (is_active = true OR is_active IS NULL)',
      [email]
    );
    res.json({ exists: result.rows.length > 0 });
  } catch (error) {
    console.error('Check email error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Apply admin authentication to all routes AFTER check-email
router.use(authenticateAdmin);

// Get all users (Admin can see users below their level)
router.get('/users', checkPermission('view_users'), async (req, res) => {
  try {
    const { search, role } = req.query;
    const currentUserRole = req.user?.role;

    // Define role hierarchy
    const roleHierarchy = {
      'SuperAdmin': ['SuperAdmin', 'Admin', 'Recruiter', 'Sales', 'Interviewer', 'HR'],
      'Admin': ['Admin', 'Recruiter', 'Sales', 'Interviewer', 'HR']
    };

    const allowedRoles = roleHierarchy[currentUserRole] || [];

    let query = `
      SELECT u.id, u.name, u.email, u.role, u.phone, u.created_at, u.is_active,
             COUNT(au.account_id) as assigned_accounts
      FROM users u
      LEFT JOIN account_users au ON au.user_id = u.id
      WHERE u.role = ANY($1)
        AND (
          u.is_active = true
          OR u.is_active IS NULL
          OR (
            u.is_active = false
            AND EXISTS (
              SELECT 1 FROM user_invites ui
              WHERE LOWER(ui.email) = LOWER(u.email)
                AND ui.used = false
                AND ui.expires_at > NOW()
            )
          )
        )
    `;
    let params = [allowedRoles];
    let paramCount = 2;

    if (search) {
      query += ` AND (u.name ILIKE $${paramCount} OR u.email ILIKE $${paramCount})`;
      params.push(`%${search}%`);
      paramCount++;
    }

    if (role && allowedRoles.includes(role)) {
      query += ` AND u.role = $${paramCount}`;
      params.push(role);
      paramCount++;
    }

    query += ` GROUP BY u.id, u.name, u.email, u.role, u.created_at ORDER BY u.created_at DESC LIMIT 50`;

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get user permissions (all permissions with current user state)
router.get('/users/:id/permissions', checkPermission('view_users'), async (req, res) => {
  try {
    const { id } = req.params;

    // Get user details
    const userResult = await pool.query('SELECT role FROM users WHERE id = $1', [id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const userRole = userResult.rows[0].role;

    // Return ALL permissions with effective state (role default + user override)
    const result = await pool.query(`
      SELECT
        p.name,
        p.description,
        p.category,
        COALESCE(up.granted, rp.is_default, false) AS has_permission,
        CASE
          WHEN up.granted IS NOT NULL THEN 'custom'
          WHEN rp.is_default IS NOT NULL THEN 'role_default'
          ELSE 'none'
        END AS source
      FROM permissions p
      LEFT JOIN role_permissions rp ON rp.permission_id = p.id AND rp.role = $2
      LEFT JOIN user_permissions up ON up.permission_id = p.id AND up.user_id = $1
      ORDER BY p.category, p.name
    `, [id, userRole]);

    res.json({
      userId: id,
      role: userRole,
      permissions: result.rows
    });
  } catch (error) {
    console.error('Error fetching user permissions:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get ALL permissions with role defaults pre-applied (for user creation form)
router.get('/users/role-defaults/:role', async (req, res) => {
  try {
    const { role } = req.params;

    // Get all permissions with role default flag
    const result = await pool.query(`
      SELECT
        p.name,
        p.description,
        p.category,
        COALESCE(rp.is_default, false) AS has_permission,
        'role_default' AS source
      FROM permissions p
      LEFT JOIN role_permissions rp ON rp.permission_id = p.id AND rp.role = $1
      ORDER BY p.category, p.name
    `, [role]);

    res.json({ role, permissions: result.rows });
  } catch (error) {
    console.error('Error fetching role defaults:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get role default permissions
router.get('/roles/:role/permissions', async (req, res) => {
  try {
    const { role } = req.params;
    const permissions = await getRolePermissions(role);

    // Transform permissions to match expected format
    const transformedPermissions = permissions.map(p => ({
      name: p.name,
      description: p.description,
      category: p.category,
      has_permission: p.is_default || false,
      source: 'role'
    }));

    res.json({
      role: role,
      permissions: transformedPermissions
    });
  } catch (error) {
    console.error('Error fetching role permissions:', error);
    res.status(500).json({ error: error.message });
  }
});

// Update user permissions
router.put('/users/:id/permissions', checkPermission('edit_users'), async (req, res) => {
  try {
    const { id } = req.params;
    const { permissions } = req.body; // Array of {name, granted}
    const grantedBy = req.user?.id;

    if (!permissions || !Array.isArray(permissions)) {
      return res.status(400).json({ error: 'Permissions array is required' });
    }

    // Get user details
    const userResult = await pool.query('SELECT name, role FROM users WHERE id = $1', [id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];

    if (req.user.role !== 'SuperAdmin' && ['SuperAdmin', 'Admin'].includes(user.role)) {
      return res.status(403).json({ error: "You do not have permission to change this user's permissions" });
    }

    // Update each permission
    for (const perm of permissions) {
      await setUserPermission(id, perm.name, perm.granted, grantedBy);
    }

    await logAudit(
      grantedBy,
      req.user?.name,
      'USER_PERMISSIONS_UPDATED',
      `Updated permissions for user: ${user.name} (${user.role})`,
      'user',
      id,
      req
    );

    res.json({ message: 'Permissions updated successfully' });
  } catch (error) {
    console.error('Error updating user permissions:', error);
    res.status(500).json({ error: error.message });
  }
});

// Create new user
router.post('/users', checkPermission('create_users'), async (req, res) => {
  try {
    const { name, email, role, phone, useDefaultPermissions, customPermissions } = req.body;
    const createdBy = req.user?.id;

    if (!name || !email || !role) {
      return res.status(400).json({ error: 'Name, email, and role are required' });
    }

    // Check if current user can create this role
    const currentUserRole = req.user?.role;
    const allowedRoles = {
      'SuperAdmin': ['SuperAdmin', 'Admin', 'Recruiter', 'Sales', 'Interviewer', 'HR'],
      'Admin': ['Recruiter', 'Sales', 'Interviewer', 'HR']
    };

    if (!allowedRoles[currentUserRole]?.includes(role)) {
      return res.status(403).json({ error: 'Cannot create user with this role' });
    }

    // Check if active user with this email already exists
    const activeCheck = await pool.query(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND (is_active = true OR is_active IS NULL)',
      [email]
    );
    if (activeCheck.rows.length > 0) {
      return res.status(400).json({ error: 'Email already exists' });
    }

    // Check if a soft-deleted user exists — reactivate instead of inserting
    const deletedCheck = await pool.query(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND is_active = false',
      [email]
    );

    const tempPassword = crypto.randomBytes(16).toString('hex');
    const hashedPassword = await bcrypt.hash(tempPassword, 10);

    let userId;
    if (deletedCheck.rows.length > 0) {
      // Reactivate the soft-deleted user with new details
      const result = await pool.query(
        'UPDATE users SET name = $1, role = $2, password_hash = $3, phone = $4, is_active = false, created_at = NOW() WHERE id = $5 RETURNING id',
        [name, role, hashedPassword, phone || null, deletedCheck.rows[0].id]
      );
      userId = result.rows[0].id;
    } else {
      // Create new user
      const result = await pool.query(
        'INSERT INTO users (name, email, role, password_hash, phone, is_active, created_at) VALUES ($1, $2, $3, $4, $5, false, NOW()) RETURNING id',
        [name, email, role, hashedPassword, phone || null]
      );
      userId = result.rows[0].id;
    }

    // Apply permissions — save ALL custom permissions (both granted and denied)
    // This ensures unchecked permissions are explicitly stored as false, not reverted to role defaults
    try {
      const permsToApply = useDefaultPermissions
        ? (await getRolePermissions(role)).map(p => ({ name: p.name, granted: p.is_default || false }))
        : (customPermissions || []).map(p => ({ name: p.name, granted: p.has_permission || false }));

      if (permsToApply.length > 0) {
        await Promise.allSettled(
          permsToApply.map(p => setUserPermission(userId, p.name, p.granted, createdBy))
        );
      }
    } catch (permErr) {
      console.warn('Permission setup warning (non-fatal):', permErr.message);
    }

    // DO NOT auto-assign account - only assign if explicitly provided in request
    // Assign to accounts if provided
    const { accountIds } = req.body;
    if (accountIds && Array.isArray(accountIds) && accountIds.length > 0) {
      try {
        // Verify the creator has access to these accounts (Admin can only assign their own accounts)
        const creatorAccounts = await pool.query(
          'SELECT account_id FROM account_users WHERE user_id = $1',
          [createdBy]
        );
        const allowedAccountIds = new Set(creatorAccounts.rows.map(r => r.account_id));
        const validAccountIds = accountIds.filter(id =>
          req.user?.role === 'SuperAdmin' || allowedAccountIds.has(id)
        );
        if (validAccountIds.length > 0) {
          await Promise.allSettled(
            validAccountIds.map(accountId =>
              pool.query(
                'INSERT INTO account_users (account_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
                [accountId, userId]
              )
            )
          );
        }
      } catch (accErr) {
        console.warn('Account assignment warning (non-fatal):', accErr.message);
      }
    }

    // Generate and store invite token
    const inviteToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 48); // 48 hour expiration

    // Store invite token synchronously, send email asynchronously (non-blocking)
    let emailSent = false;
    let emailSendError = null;
    try {
      await pool.query(
        'INSERT INTO user_invites (email, token, role, invited_by, expires_at) VALUES ($1, $2, $3, $4, $5)',
        [email, inviteToken, role, createdBy, expiresAt]
      );
    } catch (inviteErr) {
      console.error('Failed to store invite token:', inviteErr);
    }

    // Send email in background — don't block the response
    const inviteLink = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/accept-invite?token=${inviteToken}`;
    const inviterName = req.user?.name || 'An Admin';
    try {
      const emailResult = await sendEmail({
        to: email,
        subject: `You've been invited to join Fluid.live as a ${role}`,
        html: buildUserInviteHtml({ name, role, inviteLink, inviterName })
      });
      if (emailResult.success) {
        console.log(`✅ Invite email sent to ${email}`);
        emailSent = true;
      } else {
        console.error('Failed to send invite email:', emailResult.error);
        emailSendError = emailResult.error;
      }
    } catch (e) {
      console.error('Invite email error:', e.message);
      emailSendError = e.message;
    }

    await logAudit(
      createdBy,
      req.user?.name,
      'USER_CREATED',
      `Created user: ${name} (${email}) with role ${role}${useDefaultPermissions ? ' with default permissions' : ' with custom permissions'}`,
      'user',
      userId,
      req
    );

    emit('user_created', { accountId: null, userId, userName: name, role });

    res.json({
      message: 'User created successfully',
      userId: userId,
      tempPassword: tempPassword,
      inviteLink,
      emailSent,
      emailError: emailSendError || undefined
    });
  } catch (error) {
    console.error('Error creating user:', error);
    res.status(500).json({ error: error.message });
  }
});

// Update user
router.put('/users/:id', checkPermission('edit_users'), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, role } = req.body;
    const updatedBy = req.user?.id;

    // Get current user data
    const currentUser = await pool.query('SELECT name, email, role FROM users WHERE id = $1 AND (is_active = true OR is_active IS NULL)', [id]);
    if (currentUser.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const currentUserRole = req.user?.role;
    const canManage = {
      'SuperAdmin': ['SuperAdmin', 'Admin', 'Recruiter', 'Sales', 'Interviewer', 'HR'],
      'Admin': ['Recruiter', 'Sales', 'Interviewer', 'HR']
    };
    const manageable = canManage[currentUserRole] || [];

    // Check Admin can manage the target user's current role
    if (!manageable.includes(currentUser.rows[0].role)) {
      return res.status(403).json({ error: 'You do not have permission to edit this user' });
    }
    // Check Admin can assign the new role
    if (!manageable.includes(role)) {
      return res.status(403).json({ error: 'Cannot assign this role' });
    }

    // Update user
    await pool.query(
      'UPDATE users SET name = $1, email = $2, role = $3 WHERE id = $4',
      [name, email, role, id]
    );

    await logAudit(
      updatedBy,
      req.user?.name,
      'USER_UPDATED',
      `Updated user: ${name} (${email}) - Role: ${role}`,
      'user',
      id,
      req
    );

    res.json({ message: 'User updated successfully' });
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get user's assigned accounts
router.get('/users/:id/accounts', checkPermission('view_users'), async (req, res) => {
  try {
    const { id } = req.params;
    const currentUserId = req.user?.id;
    const currentUserRole = req.user?.role;

    // Get user details
    const userResult = await pool.query('SELECT name, email, role FROM users WHERE id = $1', [id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Admin can only see accounts they have access to
    let accountsQuery;
    let params;
    
    if (currentUserRole === 'Admin') {
      // Get accounts that both the admin and target user have access to
      accountsQuery = `
        SELECT DISTINCT a.account_id, a.account_name
        FROM account_users au
        JOIN accounts a ON a.account_id = au.account_id
        WHERE au.user_id = $1
          AND EXISTS (
            SELECT 1 FROM account_users au2 
            WHERE au2.account_id = a.account_id 
            AND au2.user_id = $2
          )
        ORDER BY a.account_name
      `;
      params = [id, currentUserId];
    } else {
      // SuperAdmin can see all accounts
      accountsQuery = `
        SELECT a.account_id, a.account_name
        FROM account_users au
        JOIN accounts a ON a.account_id = au.account_id
        WHERE au.user_id = $1
        ORDER BY a.account_name
      `;
      params = [id];
    }

    const result = await pool.query(accountsQuery, params);
    res.json({ accounts: result.rows });
  } catch (error) {
    console.error('Error fetching user accounts:', error);
    res.status(500).json({ error: error.message });
  }
});

// Transfer accounts from one user to another (Admin version with restrictions)
router.post('/users/:id/transfer-accounts', checkPermission('delete_users'), async (req, res) => {
  try {
    const { id } = req.params;
    const { targetUserId } = req.body;
    const currentUserId = req.user?.id;
    const currentUserRole = req.user?.role;

    // If no target specified, assign to current admin
    const finalTargetUserId = targetUserId || currentUserId;

    if (!finalTargetUserId) {
      return res.status(400).json({ error: 'Target user ID is required' });
    }

    // Get source user details
    const sourceUser = await pool.query('SELECT name, email, role FROM users WHERE id = $1', [id]);
    if (sourceUser.rows.length === 0) {
      return res.status(404).json({ error: 'Source user not found' });
    }

    // Get target user details
    const targetUser = await pool.query('SELECT name, email, role FROM users WHERE id = $1', [finalTargetUserId]);
    if (targetUser.rows.length === 0) {
      return res.status(404).json({ error: 'Target user not found' });
    }

    // Admin restrictions
    if (currentUserRole === 'Admin') {
      // Admin cannot transfer from SuperAdmin or other Admins
      if (['SuperAdmin', 'Admin'].includes(sourceUser.rows[0].role)) {
        return res.status(403).json({ error: 'Cannot transfer accounts from this user' });
      }
      // Admin cannot transfer to SuperAdmin
      if (targetUser.rows[0].role === 'SuperAdmin') {
        return res.status(403).json({ error: 'Cannot transfer accounts to SuperAdmin' });
      }
      // Admin can only transfer accounts they have access to
      const adminAccounts = await pool.query(
        'SELECT account_id FROM account_users WHERE user_id = $1',
        [currentUserId]
      );
      const adminAccountIds = new Set(adminAccounts.rows.map(r => r.account_id));
      
      const sourceAccounts = await pool.query(
        'SELECT account_id FROM account_users WHERE user_id = $1',
        [id]
      );
      
      // Check if all source accounts are accessible to the admin
      for (const acc of sourceAccounts.rows) {
        if (!adminAccountIds.has(acc.account_id)) {
          return res.status(403).json({ error: 'You do not have access to all accounts assigned to this user' });
        }
      }
    }

    // Get accounts to transfer
    const accountsResult = await pool.query(
      'SELECT account_id, (SELECT account_name FROM accounts WHERE account_id = au.account_id) as account_name FROM account_users au WHERE user_id = $1',
      [id]
    );

    if (accountsResult.rows.length === 0) {
      return res.json({ message: 'No accounts to transfer' });
    }

    // Transfer accounts — handle case where target already has some accounts
    for (const acc of accountsResult.rows) {
      // Try to assign to target, skip if already exists
      await pool.query(
        'INSERT INTO account_users (account_id, user_id) VALUES ($1, $2) ON CONFLICT (account_id, user_id) DO NOTHING',
        [acc.account_id, finalTargetUserId]
      );
    }
    // Remove all from source user
    await pool.query('DELETE FROM account_users WHERE user_id = $1', [id]);

    const accountNames = accountsResult.rows.map(r => r.account_name).join(', ');
    await logAudit(
      currentUserId,
      req.user?.name,
      'ACCOUNTS_TRANSFERRED',
      `Transferred accounts (${accountNames}) from user ${sourceUser.rows[0].name} to user ${targetUser.rows[0].name}`,
      'user',
      parseInt(id),
      req
    );

    emit('accounts_transferred', { 
      fromUserId: id, 
      toUserId: finalTargetUserId, 
      accountCount: accountsResult.rows.length 
    });

    res.json({ message: 'Accounts transferred successfully' });
  } catch (error) {
    console.error('Transfer accounts error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Delete user
router.delete('/users/:id', checkPermission('delete_users'), async (req, res) => {
  try {
    const { id } = req.params;
    const deletedBy = req.user?.id;
    const currentUserRole = req.user?.role;

    // Get user details before deletion
    const userResult = await pool.query('SELECT name, email, role FROM users WHERE id = $1', [id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];

    // Admin cannot delete SuperAdmin or other Admins
    if (currentUserRole === 'Admin' && ['SuperAdmin', 'Admin'].includes(user.role)) {
      return res.status(403).json({ error: 'You do not have permission to delete this user' });
    }

    // Remove account assignments (soft delete — user can be reactivated later)
    await pool.query('DELETE FROM account_users WHERE user_id = $1', [id]);

    // Soft delete — set is_active = false to preserve FK references
    await pool.query('UPDATE users SET is_active = false WHERE id = $1', [id]);

    // Also invalidate any pending invites for this user
    await pool.query('UPDATE user_invites SET used = true WHERE LOWER(email) = LOWER($1) AND used = false', [user.email]);

    await logAudit(
      deletedBy,
      req.user?.name,
      'USER_DELETED',
      `Deleted user: ${user.name} (${user.email})`,
      'user',
      id,
      req
    );

    emit('user_deleted', { accountId: null, userId: id, userName: user.name });

    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get available roles for current user
router.get('/available-roles', checkPermission('create_users'), async (req, res) => {
  try {
    const currentUserRole = req.user?.role;

    const availableRoles = {
      'SuperAdmin': [
        { value: 'SuperAdmin', label: 'Super Admin', description: 'Full system access' },
        { value: 'Admin', label: 'Admin', description: 'Company-level management' },
        { value: 'Recruiter', label: 'Recruiter', description: 'Job creation and candidate management' },
        { value: 'Sales', label: 'Sales', description: 'Job creation only' },
        { value: 'Interviewer', label: 'Interviewer', description: 'Interview and candidate evaluation' },
        { value: 'HR', label: 'HR', description: 'HR operations and candidate management' }
      ],
      'Admin': [
        { value: 'Recruiter', label: 'Recruiter', description: 'Job creation and candidate management' },
        { value: 'Sales', label: 'Sales', description: 'Job creation only' },
        { value: 'Interviewer', label: 'Interviewer', description: 'Interview and candidate evaluation' },
        { value: 'HR', label: 'HR', description: 'HR operations and candidate management' }
      ]
    };

    res.json(availableRoles[currentUserRole] || []);
  } catch (error) {
    console.error('Error fetching available roles:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get accounts accessible to the current admin (for user creation account assignment)
router.get('/accounts', async (req, res) => {
  try {
    const userId = req.user?.id || req.user?.adminId;
    const userRole = req.user?.role;

    let result;
    if (userRole === 'SuperAdmin') {
      result = await pool.query(
        `SELECT account_id, account_name FROM accounts
         WHERE (is_active = true OR is_active IS NULL)
           AND status = 'Active'
         ORDER BY account_name`,
      );
    } else {
      result = await pool.query(
        `SELECT a.account_id, a.account_name
         FROM accounts a
         JOIN account_users au ON au.account_id = a.account_id
         WHERE au.user_id = $1
           AND (a.is_active = true OR a.is_active IS NULL)
           AND a.status = 'Active'
         ORDER BY a.account_name`,
        [userId]
      );
    }
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching accounts:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;