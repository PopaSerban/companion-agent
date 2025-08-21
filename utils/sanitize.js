// utils/sanitize.js
// Helpers to sanitize database documents before returning to clients

function sanitizeUser(userDoc) {
  if (!userDoc || typeof userDoc !== 'object') return null;
  const {
    _id, // excluded
    passwordHash, // excluded
    ...rest
  } = userDoc;
  return rest;
}

module.exports = { sanitizeUser };
