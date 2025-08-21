// controllers/user/userProfileController.js
const { z } = require('zod');
const { issueUserToken } = require('../../utils/jwt');
const { revokeSession, createSession } = require('../../services/mongoDb/sessionsService');
const { findUserById, findUserByEmail, updateUserById } = require('../../services/mongoDb/usersService');
const { sanitizeUser } = require('../../utils/sanitize');

// Zod schema with passthrough to allow arbitrary additional properties
const updateSchema = z
  .object({
    name: z.string().min(1).max(200).optional(),
    surname: z.string().min(1).max(200).optional(),
    dateOfBirth: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    email: z.string().email().optional(),
  })
  .passthrough(); // allow additional custom props at root level

const FORBIDDEN_KEYS = new Set([
  '_id', 'id', 'password', 'passwordHash', 'role', 'createdAt', 'passwordChangedAt'
]);

function isKeyAllowed(key) {
  if (!key || typeof key !== 'string') return false;
  if (FORBIDDEN_KEYS.has(key)) return false;
  // Prevent Mongo operator injection and path traversal
  if (key.startsWith('$')) return false;
  if (key.includes('.')) return false;
  return true;
}

async function getMe(req, res, next) {
  try {
    const userId = (req.session && req.session.userId) || req.user?.id;
    try {
      console.log('[userProfile.getMe] userId', { userId: String(userId) });
    } catch (_) {}
    const user = await findUserById(userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.status(200).json(sanitizeUser(user));
  } catch (err) {
    next(err);
  }
}

async function updateMe(req, res, next) {
  try {
    const userId = (req.session && req.session.userId) || req.user?.id;
    try {
      console.log('[userProfile.updateMe] begin', { userId: String(userId) });
    } catch (_) {}
    const currentUser = await findUserById(userId);
    if (!currentUser) return res.status(404).json({ error: 'User not found' });

    const parsed = updateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      try {
        console.log('[userProfile.updateMe] zod_error', parsed.error.flatten());
      } catch (_) {}
      return res.status(400).json({ error: 'Invalid request', details: parsed.error.flatten() });
    }
    const body = parsed.data;

    // Build $set with allowed keys (excluding email for now to handle uniqueness)
    const setPayload = {};
    let emailChanged = false;
    let newEmail = undefined;

    for (const [key, value] of Object.entries(body)) {
      if (key === 'email') continue; // handle separately
      if (!isKeyAllowed(key)) continue;
      // Only set defined values
      if (typeof value !== 'undefined') {
        setPayload[key] = value;
      }
    }
    try {
      console.log('[userProfile.updateMe] setPayloadKeys', Object.keys(setPayload));
    } catch (_) {}

    if (typeof body.email === 'string' && body.email !== currentUser.email) {
      // Ensure email uniqueness
      const existing = await findUserByEmail(body.email);
      if (existing && String(existing._id) !== String(currentUser._id)) {
        try {
          console.log('[userProfile.updateMe] email_conflict', { attempted: body.email });
        } catch (_) {}
        return res.status(409).json({ error: 'Email already in use' });
      }
      setPayload.email = body.email;
      newEmail = body.email;
      emailChanged = true;
      try {
        console.log('[userProfile.updateMe] email_change', { newEmail });
      } catch (_) {}
    }

    if (Object.keys(setPayload).length === 0) {
      // Nothing to update
      return res.status(200).json({ success: true, user: sanitizeUser(currentUser) });
    }

    const updated = await updateUserById(userId, { $set: setPayload }, { returnDocument: 'after' });
    if (!updated) {
      try {
        console.log('[userProfile.updateMe] update_failed', { userId: String(userId), setKeys: Object.keys(setPayload) });
      } catch (_) {}
      return res.status(500).json({ error: 'Failed to update user' });
    }

    let response = { success: true, user: sanitizeUser(updated) };

    if (emailChanged) {
      // Rotate token: revoke current session, issue new token and session
      try {
        if (req.session?.jti) {
          await revokeSession(req.session.jti);
          try { console.log('[userProfile.updateMe] session_revoked', { jti: req.session.jti }); } catch (_) {}
        }
      } catch (_) {
        // best-effort
      }
      const { token, jti } = issueUserToken({ ...updated, _id: updated._id });
      try {
        await createSession({ userId: updated._id, jti });
        try { console.log('[userProfile.updateMe] session_created', { jti }); } catch (_) {}
      } catch (_) {
        // best-effort
      }
      response.token = token;
    }

    return res.status(200).json(response);
  } catch (err) {
    next(err);
  }
}

module.exports = { getMe, updateMe };
