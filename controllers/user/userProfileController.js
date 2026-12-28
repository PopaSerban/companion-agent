// controllers/user/userProfileController.js
const { z } = require('zod');
const { findUserById, updateUserById } = require('../../services/supabase/usersService');
const { updateOwnAccount } = require('../../services/supabase/authClient');
const { getBearerToken } = require('../../utils/bearerToken');
const { sanitizeUser } = require('../../utils/sanitize');

// Everything a user may change. Zod drops all other fields, such as credits and role.
const updateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  surname: z.string().min(1).max(200).optional(),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  email: z.string().email().optional(),
});

// Supabase Auth holds the confirmed email, so its value wins over the stored copy.
function toProfile(user, authUser) {
  return { ...sanitizeUser(user), email: authUser.email };
}

async function getMe(req, res, next) {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    console.log('[userProfile.getMe] userId', { userId });
    const user = await findUserById(userId);
    if (!user) return res.status(401).json({ error: 'User not found' });

    return res.status(200).json(toProfile(user, req.user));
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
    const { email, dateOfBirth, ...names } = parsed.data;

    if (email && email !== req.user.email) {
      // Supabase Auth owns the address and may ask the user to confirm it first.
      const { error } = await updateOwnAccount(getBearerToken(req), { email });
      if (error) {
        const message = error.code === 'email_exists' ? 'Email already in use' : `Failed to update email: ${error.message}`;
        return res.status(error.code === 'email_exists' ? 409 : error.status).json({ error: message });
      }
    }

    const profile = { ...names, ...(dateOfBirth && { date_of_birth: dateOfBirth }) };
    const hasProfileChanges = Object.keys(profile).length > 0;
    const updatedUser = hasProfileChanges ? await updateUserById(userId, profile) : await findUserById(userId);
    if (!updatedUser) {
      return res.status(500).json({ error: 'Failed to update user profile' });
    }

    const response = { success: true, user: toProfile(updatedUser, req.user) };
    return res.status(200).json(response);

  } catch (err) {
    next(err);
  }
}

module.exports = { getMe, updateMe };
