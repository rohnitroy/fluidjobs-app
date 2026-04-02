with open('backend/routes/superadmin.js', 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Find the audit-logs GET route
start = None
end = None
for i, line in enumerate(lines):
    if "router.get('/audit-logs'" in line and start is None:
        start = i
    if start is not None and i > start and line.strip() == '});' and end is None:
        end = i + 1
        break

print(f"Route: lines {start+1} to {end}")
print("First line:", lines[start].rstrip())
print("Last line:", lines[end-1].rstrip())

new_route = """router.get('/audit-logs', async (req, res) => {
  try {
    const { search, actionType, startDate, endDate, page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;

    let conditions = 'WHERE 1=1';
    let params = [];
    let paramCount = 1;

    if (search) {
      conditions += ` AND (al.user_name ILIKE $${paramCount} OR al.action_description ILIKE $${paramCount})`;
      params.push(`%${search}%`);
      paramCount++;
    }
    if (actionType) {
      conditions += ` AND al.action_type = $${paramCount}`;
      params.push(actionType);
      paramCount++;
    }
    if (startDate) {
      conditions += ` AND al.created_at >= $${paramCount}`;
      params.push(startDate);
      paramCount++;
    }
    if (endDate) {
      conditions += ` AND al.created_at <= $${paramCount}`;
      params.push(endDate);
      paramCount++;
    }

    const query = `
      SELECT al.*,
             COALESCE(u.name, al.user_name) as user_name,
             u.role as user_role
      FROM audit_logs al
      LEFT JOIN users u ON u.id = al.user_id
      ${conditions}
      ORDER BY al.created_at DESC
      LIMIT $${paramCount} OFFSET $${paramCount + 1}
    `;
    const countQuery = `SELECT COUNT(*) FROM audit_logs al ${conditions}`;
    params.push(limit, offset);

    const [logs, count] = await Promise.all([
      pool.query(query, params),
      pool.query(countQuery, params.slice(0, -2))
    ]);

    res.json({
      logs: logs.rows,
      total: parseInt(count.rows[0].count),
      page: parseInt(page),
      totalPages: Math.ceil(count.rows[0].count / limit)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
"""

new_lines = lines[:start] + [new_route] + lines[end:]
with open('backend/routes/superadmin.js', 'w', encoding='utf-8') as f:
    f.writelines(new_lines)
print(f"Done. Replaced lines {start+1}-{end} with new route.")
