// controllers/auth/logoutController.js
const supabaseAdmin = require('../../services/supabase/supabaseAdmin');
const { getBearerToken } = require('../../utils/bearerToken');

async function logout(req, res, next) {
  try {
    const token = getBearerToken(req);
    if (!token) return res.status(401).json({ error: 'Unauthorized' });

    // 'local' ends this session only and leaves the user's other devices signed in.
    const { error } = await supabaseAdmin.auth.admin.signOut(token, 'local');

    if (error) {
      // Even if there's an error, we can attempt to clear the client-side session
      console.error('Error during Supabase signout:', error.message);
      return res.status(500).json({ error: 'An error occurred during logout.' });
    }

    res.status(200).json({ message: 'Successfully logged out' });
  } catch (err) {
    next(err);
  }
}

module.exports = { logout };
