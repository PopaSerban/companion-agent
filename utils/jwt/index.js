// JWT utility for signing and verifying tokens
const jwt = require('jsonwebtoken');
const { randomBytes } = require('crypto');
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_this';
const JWT_EXPIRES_IN = '7d';

function generateJti() {
  return randomBytes(16).toString('hex');
}

function issueUserToken(user) {
  // Only include safe fields
  const payload = {
    sub: String(user._id),
    email: user.email,
    role: user.role,
    name: user.name,
    surname: user.surname
  };
  const jti = generateJti();
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN, jwtid: jti });
  return { token, jti };
}

function signUserToken(user) {
  // Backwards compatible helper returning only the token string
  const { token } = issueUserToken(user);
  return token;
}

function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

module.exports = { signUserToken, issueUserToken, verifyToken };
