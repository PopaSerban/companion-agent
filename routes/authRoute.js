// Auth routes: /signup endpoint
const express = require('express');
const bcrypt = require('bcrypt');
const { connectToDatabase } = require('../utils/db');
const { getUserCollection, buildUser, USER_ROLES } = require('../models/User');
const { signUserToken } = require('../utils/jwt');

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

// POST /login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const db = await connectToDatabase();
    const users = getUserCollection(db);
    const user = await users.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    // Do not return passwordHash
    const { passwordHash, ...userSafe } = user;
    // Issue JWT
    const token = signUserToken({ ...userSafe, _id: user._id });
    res.json({ id: user._id, role: user.role, token });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

module.exports = router;
