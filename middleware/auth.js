// middleware/auth.js
// Enforces JWT bearer auth with 15-minute inactivity (sliding window)

const { verifyToken } = require('../utils/jwt');
const {
  findSessionByJti,
  touchSession,
  isInactive
} = require('../services/mongoDb/sessionsService');

module.exports = async function authMiddleware(req, res, next) {
  try {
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
    if (!session || session.revoked) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (isInactive(session.lastActivity)) {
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
