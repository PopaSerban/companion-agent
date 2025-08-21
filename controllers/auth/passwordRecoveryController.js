// controllers/auth/passwordRecoveryController.js
const bcrypt = require('bcrypt');
const { connectToDatabase } = require('../../utils/db');
const { getUserCollection } = require('../../models/User');
const {
  deleteActiveTokensForUser,
  createResetTokenForUser,
  findValidToken,
  deleteTokenByHash,
  hashToken,
} = require('../../services/mongoDb/passwordResetService');
const { revokeAllSessionsForUser } = require('../../services/mongoDb/sessionsService');
const { sendPasswordResetEmail } = require('../../services/email/emailService');

const FRONTEND_RESET_URL = process.env.FRONTEND_RESET_URL || 'http://localhost:3001/recoverPassword';

function sanitizeGenericResponse(res) {
  return res.status(200).json({ message: 'If the email exists, you will receive further instructions shortly.' });
}

async function requestRecovery(req, res, next) {
  try {
    const { email } = req.body || {};
    if (!email) {
      // Still return 200 to avoid user enumeration
      return sanitizeGenericResponse(res);
    }

    const db = await connectToDatabase();
    const users = getUserCollection(db);
    const user = await users.findOne({ email });

    if (!user) {
      return sanitizeGenericResponse(res);
    }

    await deleteActiveTokensForUser(user._id);
    const { rawToken, expiresAt } = await createResetTokenForUser(user._id);

    const link = `${FRONTEND_RESET_URL}?token=${encodeURIComponent(rawToken)}`;
    try {
      await sendPasswordResetEmail(user.email, link, { expiresAt });
    } catch (e) {
      // Do not reveal errors to client
      console.error('[passwordRecovery] email send error', e);
    }

    return sanitizeGenericResponse(res);
  } catch (err) {
    next(err);
  }
}

async function validateRecoveryToken(req, res, next) {
  try {
    const { token } = req.query || {};
    if (!token) return res.status(400).json({ error: 'Invalid token' });
    const doc = await findValidToken(token);
    if (!doc) return res.status(400).json({ error: 'Invalid or expired token' });
    return res.status(200).json({ valid: true });
  } catch (err) {
    next(err);
  }
}

async function confirmRecovery(req, res, next) {
  try {
    const { token, newPassword } = req.body || {};
    if (!token || !newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({ error: 'Invalid request' });
    }

    const tokenDoc = await findValidToken(token);
    if (!tokenDoc) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    const db = await connectToDatabase();
    const users = getUserCollection(db);
    const user = await users.findOne({ _id: tokenDoc.userId });
    if (!user) {
      // Clean up token just in case
      await deleteTokenByHash(tokenDoc.hashedToken || hashToken(token));
      return res.status(400).json({ error: 'Invalid token' });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await users.updateOne(
      { _id: user._id },
      { $set: { passwordHash: newHash, passwordChangedAt: new Date() } }
    );

    // Revoke all sessions for this user
    await revokeAllSessionsForUser(user._id);

    // Delete token document to keep DB clean
    await deleteTokenByHash(tokenDoc.hashedToken || hashToken(token));

    return res.status(200).json({ message: 'Password has been reset successfully.' });
  } catch (err) {
    next(err);
  }
}

module.exports = { requestRecovery, validateRecoveryToken, confirmRecovery };
