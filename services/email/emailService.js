// services/email/emailService.js
// Email service using Nodemailer. Supports Gmail via SMTP using env variables.
// Falls back to console logging if SMTP is not configured.

const nodemailer = require('nodemailer');

function buildTransport() {
  const service = process.env.SMTP_SERVICE || 'gmail';
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!user || !pass) return null;

  // For Gmail, using service simplifies configuration.
  return nodemailer.createTransport({
    service,
    auth: { user, pass }
  });
}

function getFrom() {
  return process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@example.com';
}

/**
 * Send a password change notification.
 * @param {string} to - recipient email
 * @param {{ ip?: string, userAgent?: string, time?: string }} meta - metadata
 */
async function sendPasswordChangedNotification(to, meta = {}) {
  const { ip, userAgent, time } = meta;
  const subject = 'Your password was changed';
  const text = `Your password was changed on ${time || new Date().toISOString()} from IP ${ip || 'unknown'} using ${userAgent || 'unknown UA'}. If this wasn't you, please contact support immediately.`;

  const transporter = buildTransport();
  if (!transporter) {
    console.log('[emailService] Password change notification (LOG ONLY)', { to, subject, text });
    return { ok: true, logged: true };
  }
  await transporter.sendMail({ from: getFrom(), to, subject, text });
  return { ok: true };
}

/**
 * Send a password reset email containing a recover link.
 * @param {string} to - recipient email
 * @param {string} link - password reset URL including token
 * @param {{ expiresAt?: Date }} meta - optional metadata
 */
async function sendPasswordResetEmail(to, link, meta = {}) {
  const subject = 'Password reset instructions';
  const text = `We received a request to reset your password. If this was you, click the link below to reset your password. This link will expire ${meta.expiresAt ? 'at ' + new Date(meta.expiresAt).toISOString() : 'soon'}.

${link}

If you did not request a password reset, you can safely ignore this email.`;

  const transporter = buildTransport();
  if (!transporter) {
    console.log('[emailService] Password reset email (LOG ONLY)', { to, subject, text });
    return { ok: true, logged: true };
  }
  await transporter.sendMail({ from: getFrom(), to, subject, text, html: `<p>We received a request to reset your password.</p><p><a href="${link}">Reset your password</a></p><p>This link will expire ${meta.expiresAt ? 'at ' + new Date(meta.expiresAt).toLocaleString() : 'soon'}.</p><p>If you did not request this, ignore this email.</p>` });
  return { ok: true };
}

module.exports = { sendPasswordChangedNotification, sendPasswordResetEmail };
