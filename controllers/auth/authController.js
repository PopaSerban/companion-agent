// controllers/auth/authController.js
const bcrypt = require('bcrypt');
const { connectToDatabase } = require('../../utils/db');
const { getUserCollection, buildUser, USER_ROLES } = require('../../models/User');
const { signUserToken } = require('../../utils/jwt');

// POST /signup
async function signup(req, res, next) {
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
    const { passwordHash: _, ...userSafe } = user;
    res.status(201).json({ user: userSafe });
  } catch (err) {
    next(err);
  }
}

// POST /login
async function login(req, res, next) {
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
    const { passwordHash, ...userSafe } = user;
    const token = signUserToken({ ...userSafe, _id: user._id });
    res.json({ id: user._id, role: user.role, token });
  } catch (err) {
    next(err);
  }
}

module.exports = { signup, login };
