// controllers/auth/logoutController.js
const supabase = require('../../services/supabase/supabaseClient');

async function logout(req, res, next) {
  try {
    const { error } = await supabase.auth.signOut();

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
