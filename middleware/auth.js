// middleware/auth.js
// Enforces JWT bearer auth with 15-minute inactivity (sliding window)

const { verifyToken } = require('../utils/jwt');
const {
  findSessionByJti,
  touchSession,
  hasExpired
} = require('../services/mongoDb/sessionsService');

module.exports = async function authMiddleware(req, res, next) {
  try {
    // Allow CORS preflight
    if (req.method === 'OPTIONS') return next();

    // Allowlist of public endpoints
    const path = req.path || req.originalUrl || '';
    const method = (req.method || 'GET').toUpperCase();
    const isPublic = (
      // Root
      (path === '/') ||
      // Signup/Login
      (path === '/api/auth/signup' && method === 'POST') ||
      (path === '/api/auth/login' && method === 'POST') ||
      // Password recovery endpoints
      (path === '/api/auth/recover/request' && method === 'POST') ||
      (path === '/api/auth/recover/validate' && method === 'GET') ||
      (path === '/api/auth/recover/confirm' && method === 'POST') ||
      // Stripe webhook
      (path === '/webhook/stripe' && method === 'POST')
    );
    if (isPublic) return next();

    const authHeader = req.headers['authorization'] || req.headers['Authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const token = authHeader.substring('Bearer '.length).trim();

    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (e) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const jti = decoded.jti;
    if (!jti) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const session = await findSessionByJti(jti);
    if (!session) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (hasExpired(session.expiresAt)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Ensure session belongs to the same user as in JWT
    if (String(session.userId) !== String(decoded.sub)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Update last activity (sliding window)
    await touchSession(jti);

    // Attach user info to request for downstream handlers
    req.user = {
      id: decoded.sub,
      email: decoded.email,
      role: decoded.role,
      name: decoded.name,
      surname: decoded.surname
    };
    req.session = session;

    next();
  } catch (err) {
    // Do not leak details
    return res.status(401).json({ error: 'Unauthorized' });
  }
};
