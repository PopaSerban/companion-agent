// services/supabase/creditsService.js
const supabase = require('./supabaseClient');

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

module.exports = {
  addCredits,
  spendCredits,
  InsufficientCreditsError,
};
