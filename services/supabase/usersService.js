// services/supabase/usersService.js
const supabase = require('./supabaseAdmin');
const { USER_ROLES } = require('../../models/User');

async function findUserById(userId) {
  if (!userId) return null;
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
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
    .maybeSingle();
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
    .maybeSingle();
  if (error) {
    console.error('[usersService.findUserByStripeCustomerId] Error:', error.message);
    return null;
  }
  return data;
}

async function getProfileById(userId) {
  if (!userId) return null;
  const { data, error } = await supabase
    .from('users')
    .select('id, folder_tree')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.error('[usersService.getProfileById] Error:', error.message);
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
    .select()
    .maybeSingle();

  if (error) {
    console.error('[usersService.updateUserById] Error:', error.message);
    return null;
  }
  return data;
}

async function incrementUserGenerations(userId, count = 1) {
  if (!userId) return null;
  
  // Primary method: Use RPC if available
  const { data: rpcData, error: rpcError } = await supabase.rpc('increment_user_generations', {
    p_user_id: userId,
    p_amount: count
  });

  if (rpcError) {
    console.warn('[usersService.incrementUserGenerations] RPC failed, updating generation_stats:', rpcError.message);
    
    // Fallback: Update 'generation_stats' JSONB field in 'users' table
    const { data: user, error: fetchError } = await supabase
      .from('users')
      .select('generation_stats')
      .eq('id', userId)
      .maybeSingle();
    
    if (fetchError) {
      console.error('[usersService.incrementUserGenerations] Fetch user failed:', fetchError.message);
      return null;
    }

    const stats = user.generation_stats || {
      current_week_count: 0,
      previous_week_count: 0,
      last_updated_at: new Date().toISOString(),
      total_generations: 0
    };
    
    stats.current_week_count = (stats.current_week_count || 0) + count;
    stats.total_generations = (stats.total_generations || 0) + count;
    stats.last_updated_at = new Date().toISOString();

    const { data, error: updateError } = await supabase
      .from('users')
      .update({ generation_stats: stats })
      .eq('id', userId)
      .select();

    if (updateError) {
      console.error('[usersService.incrementUserGenerations] generation_stats update failed:', updateError.message);
      return null;
    }
    return data && data[0];
  }
  
  return rpcData;
}

module.exports = { 
  USER_ROLES, 
  findUserById, 
  findUserByEmail, 
  findUserByStripeCustomerId, 
  updateUserById, 
  getProfileById,
  incrementUserGenerations
};
