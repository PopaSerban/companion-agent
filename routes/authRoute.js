// Auth routes: /signup endpoint
const express = require('express');
const bcrypt = require('bcrypt');
const { connectToDatabase } = require('../utils/db');
const { getUserCollection, buildUser, USER_ROLES } = require('../models/User');

const router = express.Router();

// POST /signup
router.post('/signup', async (req, res) => {
  try {
    const { email, password, name, surname, dateOfBirth, role } = req.body;
    if (!email || !password || !name || !surname || !dateOfBirth || !role) {
      return res.status(400).json({ error: 'All fields are required.' });
    }
    if (!USER_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }
    const db = await connectToDatabase();
    const users = getUserCollection(db);
    const existing = await users.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: 'User already exists.' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = buildUser({ email, passwordHash, name, surname, dateOfBirth, role });
    await users.insertOne(user);
    // Do not return passwordHash
    const { passwordHash: _, ...userSafe } = user;
    res.status(201).json({ user: userSafe });
  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

module.exports = router;
