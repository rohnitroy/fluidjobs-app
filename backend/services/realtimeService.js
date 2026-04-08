/**
 * Server-Sent Events (SSE) real-time service.
 * Manages connected clients and broadcasts events with RBAC filtering.
 */

// Map of clientId -> { res, userId, role, accountIds: Set }
const clients = new Map();

let clientIdCounter = 0;

/**
 * Register a new SSE client.
 * @param {object} res - Express response object
 * @param {string} userId
 * @param {string} role - 'SuperAdmin'|'superadmin'|'Admin'|'Recruiter'|'HR'|'Sales'|'Interviewer'
 * @param {number[]} accountIds - accounts this user has access to
 * @returns {string} clientId
 */
function addClient(res, userId, role, accountIds) {
  const clientId = ++clientIdCounter;
  clients.set(clientId, {
    res,
    userId,
    role: (role || '').toLowerCase(),
    accountIds: new Set(accountIds || [])
  });
  return clientId;
}

function removeClient(clientId) {
  clients.delete(clientId);
}

/**
 * Emit an event to all relevant connected clients.
 * @param {string} eventType - e.g. 'candidate_stage_moved'
 * @param {object} payload - { accountId, ...data }
 */
function emit(eventType, payload) {
  const accountId = payload.accountId ? Number(payload.accountId) : null;
  const data = JSON.stringify({ type: eventType, ...payload, ts: Date.now() });

  for (const [clientId, client] of clients) {
    try {
      const isSuperAdmin = client.role === 'superadmin';
      // SuperAdmin receives everything; others only receive events for their accounts
      if (isSuperAdmin || !accountId || client.accountIds.has(accountId)) {
        client.res.write(`data: ${data}\n\n`);
      }
    } catch (err) {
      // Dead connection — clean up
      clients.delete(clientId);
    }
  }
}

module.exports = { addClient, removeClient, emit };
