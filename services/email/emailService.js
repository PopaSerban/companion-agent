// services/email/emailService.js
// Minimal email notification service. In production, integrate an SMTP provider.

/**
 * Send a password change notification.
 * This implementation logs to console to avoid requiring external deps.
 * @param {string} to - recipient email
 * @param {{ ip?: string, userAgent?: string, time?: string }} meta - metadata
 */
async function sendPasswordChangedNotification(to, meta = {}) {
  const { ip, userAgent, time } = meta;
  const message = {
    to,
    subject: 'Your password was changed',
    text: `Your password was changed on ${time || new Date().toISOString()} from IP ${ip || 'unknown'} using ${userAgent || 'unknown UA'}. If this wasn't you, please contact support immediately.`,
  };
  // Replace this with real mailer (e.g., nodemailer, SendGrid, SES)
  console.log('[emailService] Password change notification', message);
  return { ok: true };
}

module.exports = { sendPasswordChangedNotification };
