const express = require('express');
const router = express.Router();
const { touchSession } = require('../../services/mongoDb/sessionsService');

router.post('/session/tick', async (req, res) => {
  try {
    if (!req.session || !req.session.jti) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    await touchSession(req.session.jti);
    return res.status(204).end();
  } catch (e) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
});

module.exports = router;
