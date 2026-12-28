// services/supabase/creditsService.js
const supabase = require('./supabaseAdmin');

class InsufficientCreditsError extends Error {
  constructor(message = 'Insufficient credits') {
    super(message);
    this.name = 'InsufficientCreditsError';
  }
}

async function addCredits({ userId, amount, reason }) {
  if (!userId || typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || !reason) {
    throw new Error('userId, a positive amount, and reason are required.');
  }

  const { error } = await supabase.rpc('add_credits', {
    p_user_id: userId,
    p_amount: amount,
    p_reason: reason,
  });

  if (error) {
    console.error('Error adding credits:', error.message);
    throw new Error(error.message);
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

async function checkCredits({ userId, amount }) {
  if (!userId || typeof amount !== 'number' || amount < 0) {
    throw new Error('userId and a non-negative amount are required.');
  }

  const { data, error } = await supabase
    .from('users')
    .select('credits')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.error('Error checking credits:', error.message);
    throw new Error(error.message);
  }

  const total = data?.credits?.total ?? 0;
  if (total < amount) {
    throw new InsufficientCreditsError();
  }

  return total;
}

module.exports = {
  addCredits,
  spendCredits,
  checkCredits,
  InsufficientCreditsError,
};
