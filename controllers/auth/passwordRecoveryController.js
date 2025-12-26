// controllers/auth/passwordRecoveryController.js
const supabase = require('../../services/supabase/supabaseClient');

const FRONTEND_RESET_URL = process.env.FRONTEND_RESET_URL || 'http://localhost:3001/recoverPassword';

async function requestRecovery(req, res, next) {
  try {
    const { email } = req.body || {};
    if (!email) {
      return res.status(200).json({ message: 'If an account with that email exists, a password reset link will be sent.' });
    }

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: FRONTEND_RESET_URL,
    });

    if (error) {
      // Do not reveal if the user exists or not.
      console.error('Password reset request error:', error.message);
    }

    return res.status(200).json({ message: 'If an account with that email exists, a password reset link will be sent.' });
  } catch (err) {
    next(err);
  }
}

async function confirmRecovery(req, res, next) {
  try {
    const { newPassword } = req.body || {};
    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      return res.status(401).json({ error: 'Unauthorized or invalid token' });
    }

    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({ error: 'A new password is required and must be at least 8 characters long.' });
    }

    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });

    if (updateError) {
      return res.status(500).json({ error: updateError.message });
    }

    return res.status(200).json({ message: 'Password has been reset successfully.' });
  } catch (err) {
    next(err);
  }
}

module.exports = { requestRecovery, confirmRecovery };
