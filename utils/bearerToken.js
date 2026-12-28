const PREFIX = 'Bearer ';

/** Returns the token of an "Authorization: Bearer ..." header, or null. */
function getBearerToken(req) {
  const header = req.headers.authorization;
  return header && header.startsWith(PREFIX) ? header.slice(PREFIX.length).trim() || null : null;
}

module.exports = { getBearerToken };
