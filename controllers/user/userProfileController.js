// controllers/user/userProfileController.js
const { z } = require('zod');
const { findUserById, findUserByEmail, updateUserById } = require('../../services/supabase/usersService');
const { sanitizeUser } = require('../../utils/sanitize');
const supabase = require('../../services/supabase/supabaseClient');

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
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    console.log('[userProfile.getMe] userId', { userId });
    const user = await findUserById(userId);
    if (!user) return res.status(401).json({ error: 'User not found' });

    return res.status(200).json(sanitizeUser(user));
  } catch (err) {
    next(err);
  }
}

async function updateMe(req, res, next) {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    console.log('[userProfile.updateMe] begin', { userId });

    const parsed = updateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      console.log('[userProfile.updateMe] zod_error', parsed.error.flatten());
      return res.status(400).json({ error: 'Invalid request', details: parsed.error.flatten() });
    }
    const body = parsed.data;

    const updatePayload = {};
    for (const [key, value] of Object.entries(body)) {
      if (isKeyAllowed(key) && typeof value !== 'undefined') {
        updatePayload[key] = value;
      }
    }

    if (Object.keys(updatePayload).length === 0) {
      const currentUser = await findUserById(userId);
      return res.status(200).json({ success: true, user: sanitizeUser(currentUser) });
    }

    // If email is being changed, update it via Supabase Auth
    if (updatePayload.email) {
      const { data: authUser, error: authError } = await supabase.auth.updateUser({ email: updatePayload.email });
      if (authError) {
        if (authError.message.includes('unique constraint')) {
          return res.status(409).json({ error: 'Email already in use' });
        }
        return res.status(500).json({ error: `Failed to update email: ${authError.message}` });
      }
    }

    // Update the rest of the fields in the public.users table
    const updatedUser = await updateUserById(userId, updatePayload);
    if (!updatedUser) {
      return res.status(500).json({ error: 'Failed to update user profile' });
    }

    const response = { success: true, user: sanitizeUser(updatedUser) };
    return res.status(200).json(response);

  } catch (err) {
    next(err);
  }
}

module.exports = { getMe, updateMe };
