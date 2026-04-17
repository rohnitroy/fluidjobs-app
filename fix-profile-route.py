import re

with open('backend/routes/superadmin.js', 'r', encoding='utf-8') as f:
    content = f.read()

new_route = """router.put('/profile', authenticateToken, async (req, res) => {
  try {
    const { id, name, email, currentPassword, newPassword, profilePicture } = req.body;
    const requesterId = req.user?.id || req.user?.adminId;
    const targetId = id || requesterId;
    if (!targetId) return res.status(400).json({ error: 'User ID is required' });

    const adminResult = await pool.query('SELECT * FROM users WHERE id = $1', [targetId]);
    if (adminResult.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const admin = adminResult.rows[0];

    if (email && email !== admin.email) {
      const emailCheck = await pool.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id != $2', [email, targetId]);
      if (emailCheck.rows.length > 0) return res.status(400).json({ error: 'Email already in use' });
    }

    if (newPassword) {
      if (!currentPassword) return res.status(400).json({ error: 'Current password is required' });
      const validPassword = await bcrypt.compare(currentPassword, admin.password_hash);
      if (!validPassword) return res.status(400).json({ error: 'Current password is incorrect' });
      if (newPassword.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
    }

    const updateFields = [];
    const updateValues = [];
    let p = 1;
    if (name !== undefined) { updateFields.push('name = $' + p++); updateValues.push(name); }
    if (email !== undefined) { updateFields.push('email = $' + p++); updateValues.push(email); }
    if (newPassword) { const h = await bcrypt.hash(newPassword, 10); updateFields.push('password_hash = $' + p++); updateValues.push(h); }
    if (profilePicture !== undefined) { updateFields.push('profile_picture = $' + p++); updateValues.push(profilePicture); }

    if (updateFields.length === 0) return res.status(400).json({ error: 'No fields to update' });

    updateValues.push(targetId);
    const result = await pool.query(
      'UPDATE users SET ' + updateFields.join(', ') + ' WHERE id = $' + p + ' RETURNING id, name, email, role, profile_picture',
      updateValues
    );

    await logAudit(requesterId, result.rows[0].name, 'PROFILE_UPDATED', 'Profile updated for: ' + result.rows[0].name, 'user', targetId, req);
    res.json({ success: true, message: 'Profile updated successfully', admin: result.rows[0], user: result.rows[0] });
  } catch (error) {
    console.error('Error updating profile:', error);
    res.status(500).json({ error: error.message });
  }
});"""

pattern = r"router\.put\('/profile'.*?^\}\);"
match = re.search(pattern, content, re.DOTALL | re.MULTILINE)
if match:
    content = content[:match.start()] + new_route + content[match.end():]
    with open('backend/routes/superadmin.js', 'w', encoding='utf-8') as f:
        f.write(content)
    print('SUCCESS')
else:
    print('PATTERN NOT FOUND')
    print('First 100 chars around profile:', content[content.find("router.put('/profile'"):content.find("router.put('/profile'")+100])
