// middleware/auth.js
// Enforces JWT bearer auth using Supabase

const supabase = require('../services/supabase/supabaseClient');

module.exports = async function authMiddleware(req, res, next) {
  try {
    // Allow CORS preflight
    if (req.method === 'OPTIONS') return next();

    // Allowlist of public endpoints
    const path = req.path || req.originalUrl || '';
    const method = (req.method || 'GET').toUpperCase();
    const isPublic = (
      (path === '/') ||
      (path === '/api/auth/signup' && method === 'POST') ||
      (path === '/api/auth/login' && method === 'POST') ||
      (path === '/webhook/stripe' && method === 'POST')
    );
    if (isPublic) return next();

    const authHeader = req.headers['authorization'] || req.headers['Authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const token = authHeader.substring('Bearer '.length).trim();

    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (error) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    req.user = user;

    next();
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
};
