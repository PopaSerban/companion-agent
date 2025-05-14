// JWT utility for signing and verifying tokens
const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_this';
const JWT_EXPIRES_IN = '7d';

function signUserToken(user) {
  // Only include safe fields
  const payload = {
    sub: user._id,
    email: user.email,
    role: user.role,
    name: user.name,
    surname: user.surname
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

module.exports = { signUserToken, verifyToken };
