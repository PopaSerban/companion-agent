const { createClient } = require('@supabase/supabase-js');
const { SUPABASE_URL, SUPABASE_ANON_KEY } = require('../../config');

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error('Supabase URL and Anon Key are required.');
}

/**
 * Returns a new client for signing one person up or in.
 *
 * A client remembers whoever signed in last. Sharing one between requests would
 * run one user's requests as another user, so never keep the result.
 */
function createAuthClient() {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Changes the email or password of the token's owner.
 *
 * supabase-js can only do this for the user it has signed in, and the server has
 * just the token, so this calls Supabase Auth directly.
 *
 * @returns {Promise<{ error: null | { status: number, code?: string, message: string } }>}
 */
async function updateOwnAccount(token, changes) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    method: 'PUT',
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(changes),
  });
  if (response.ok) return { error: null };

  const body = await response.json().catch(() => ({}));
  return {
    error: { status: response.status, code: body.error_code, message: body.msg || 'Supabase Auth refused the change.' },
  };
}

module.exports = { createAuthClient, updateOwnAccount };
