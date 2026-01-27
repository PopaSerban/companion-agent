// services/supabase/billingEventsService.js
const supabase = require('./supabaseClient');

async function findBillingEventById(stripeEventId) {
  const { data, error } = await supabase
    .from('billing_events')
    .select('*')
    .eq('stripe_event_id', stripeEventId)
    .maybeSingle();

  if (error && error.code !== 'PGRST116') { // Ignore 'Not a single row' error
    console.error('Error finding billing event:', error.message);
    throw error;
  }
  return data;
}

async function insertBillingEvent({ userId, stripeEventId, type, data }) {
  const { error } = await supabase
    .from('billing_events')
    .insert([
      { user_id: userId, stripe_event_id: stripeEventId, type, data, processed: false, timestamp: new Date() },
    ], { onConflict: 'stripe_event_id' }); // Assumes ON CONFLICT DO NOTHING

  if (error) {
    console.error('Error inserting billing event:', error.message);
    throw error;
  }
}

async function markBillingEventProcessed(stripeEventId) {
  const { error } = await supabase
    .from('billing_events')
    .update({ processed: true })
    .eq('stripe_event_id', stripeEventId);

  if (error) {
    console.error('Error marking billing event as processed:', error.message);
    throw error;
  }
}

module.exports = {
  findBillingEventById,
  insertBillingEvent,
  markBillingEventProcessed,
};
