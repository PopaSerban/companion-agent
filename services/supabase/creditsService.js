// services/supabase/creditsService.js
const { randomUUID } = require('node:crypto');
const supabase = require('./supabaseAdmin');

// Admins test the app, so their balance fills up again before it runs low.
const ADMIN_LOW = 100;
const ADMIN_FULL = 500;

class InsufficientCreditsError extends Error {
  constructor(message = 'Insufficient credits') {
    super(message);
    this.name = 'InsufficientCreditsError';
  }
}

async function spendCredits({ userId, amount, reason }) {
  if (!userId || typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || !reason) {
    throw new Error('userId, a positive amount, and reason are required.');
  }

  const { error } = await supabase.rpc('spend_credits', {
    p_user_id: userId,
    p_amount: amount,
    p_reason: reason,
  });

  if (error) {
    if (error.message.includes('Insufficient credits')) {
      throw new InsufficientCreditsError();
    }
    console.error('Error spending credits:', error.message);
    throw new Error(error.message);
  }
}

async function topUp(userId, from, to) {
  const { error } = await supabase.rpc('grant_credits', {
    p_user_id: userId,
    p_amount: to - from,
    p_reason: 'pack_purchase',
    p_source: `admin-top-up:${randomUUID()}`,
  });
  if (error) throw new Error(error.message);
  return to;
}

async function checkCredits({ userId, amount }) {
  if (!userId || typeof amount !== 'number' || amount < 0) {
    throw new Error('userId and a non-negative amount are required.');
  }

  const { data, error } = await supabase
    .from('users')
    .select('role, credits')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.error('Error checking credits:', error.message);
    throw new Error(error.message);
  }

  let total = data?.credits?.total ?? 0;
  if (data?.role === 'admin' && total - amount < ADMIN_LOW) {
    total = await topUp(userId, total, ADMIN_FULL + amount);
  }
  if (total < amount) {
    throw new InsufficientCreditsError();
  }

  return total;
}

module.exports = {
  spendCredits,
  checkCredits,
  InsufficientCreditsError,
};
