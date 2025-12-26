// services/supabase/usersService.js
const supabase = require('./supabaseClient');
const { USER_ROLES } = require('../../models/User');

async function findUserById(userId) {
  if (!userId) return null;
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .single();
  if (error) {
    console.error('[usersService.findUserById] Error:', error.message);
    return null;
  }
  return data;
}

async function findUserByEmail(email) {
  if (!email) return null;
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('email', email)
    .single();
  if (error) {
    console.error('[usersService.findUserByEmail] Error:', error.message);
    return null;
  }
  return data;
}

async function findUserByStripeCustomerId(stripeCustomerId) {
  if (!stripeCustomerId) return null;
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('stripe_customer_id', stripeCustomerId)
    .single();
  if (error) {
    console.error('[usersService.findUserByStripeCustomerId] Error:', error.message);
    return null;
  }
  return data;
}

async function updateUserById(userId, update) {
  if (!userId || !update) return null;
  const { data, error } = await supabase
    .from('users')
    .update(update)
    .eq('id', userId)
    .select();

  if (error) {
    console.error('[usersService.updateUserById] Error:', error.message);
    return null;
  }
  return data && data[0];
}

module.exports = { USER_ROLES, findUserById, findUserByEmail, findUserByStripeCustomerId, updateUserById };
