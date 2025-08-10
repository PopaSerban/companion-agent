// Protected logout route: /api/auth/logout
const express = require('express');
const router = express.Router();
const { revokeSession } = require('../../services/mongoDb/sessionsService');

router.post('/auth/logout', async (req, res) => {
  try {
    // auth middleware ensures req.session exists
    if (!req.session || !req.session.jti) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    await revokeSession(req.session.jti);
    return res.status(204).end();
  } catch (e) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
});

module.exports = router;
