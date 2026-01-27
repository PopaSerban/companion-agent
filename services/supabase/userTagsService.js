const supabase = require('./supabaseClient');

/**
 * Default tags that all users should have
 * These match the actual tags used in generation endpoints
 */
const DEFAULT_TAGS = ['cover', 'drawing', 'a+', 'edited'];

/**
 * Get user's current tags array
 * @param {string} userId - User ID
 * @returns {Promise<string[]>} - Array of tags
 */
async function getUserTags(userId) {
  const { data, error } = await supabase
    .from('users')
    .select('tags')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.error('[USER TAGS] Failed to fetch user tags:', error.message);
    return [...DEFAULT_TAGS];
  }

  // If tags is null or not an array, return defaults
  if (!data.tags || !Array.isArray(data.tags)) {
    return [...DEFAULT_TAGS];
  }

  return data.tags;
}

/**
 * Add tags to user's tags array if they don't already exist
 * @param {string} userId - User ID
 * @param {string[]} newTags - Tags to add
 * @returns {Promise<string[]>} - Updated tags array
 */
async function addUserTags(userId, newTags) {
  if (!Array.isArray(newTags) || newTags.length === 0) {
    return await getUserTags(userId);
  }
  
  // Get current tags
  const currentTags = await getUserTags(userId);
  
  // Add new tags that don't exist
  const tagsToAdd = newTags.filter(tag => !currentTags.includes(tag));
  
  if (tagsToAdd.length === 0) {
    // No new tags to add
    return currentTags;
  }

  const updatedTags = [...currentTags, ...tagsToAdd];
  
  // Update user's tags
  const { error } = await supabase
    .from('users')
    .update({ tags: updatedTags })
    .eq('id', userId);

  if (error) {
    console.error('[USER TAGS] Failed to update user tags:', error.message);
    return currentTags;
  }

  console.log(`[USER TAGS] Added tags to user ${userId}:`, tagsToAdd);
  return updatedTags;
}

/**
 * Initialize user tags with defaults if not set
 * @param {string} userId - User ID
 * @returns {Promise<string[]>} - Tags array
 */
async function initializeUserTags(userId) {
  const { data, error } = await supabase
    .from('users')
    .select('tags')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.error('[USER TAGS] Failed to check user tags:', error.message);
    return [...DEFAULT_TAGS];
  }

  // If tags already exist and is an array, return them
  if (data.tags && Array.isArray(data.tags) && data.tags.length > 0) {
    return data.tags;
  }

  // Initialize with defaults
  const { error: updateError } = await supabase
    .from('users')
    .update({ tags: DEFAULT_TAGS })
    .eq('id', userId);

  if (updateError) {
    console.error('[USER TAGS] Failed to initialize user tags:', updateError.message);
  } else {
    console.log(`[USER TAGS] Initialized tags for user ${userId}`);
  }

  return [...DEFAULT_TAGS];
}

/**
 * Verify and add tags to user before using them for image upload
 * This ensures the user has all tags they're using in their tags array
 * @param {string} userId - User ID
 * @param {string[]} tagsToUse - Tags that will be used for image upload
 * @returns {Promise<string[]>} - Verified tags array
 */
async function verifyAndAddTags(userId, tagsToUse) {
  if (!Array.isArray(tagsToUse) || tagsToUse.length === 0) {
    return [];
  }

  // Get current user tags
  const currentTags = await getUserTags(userId);
  
  // Find tags that user doesn't have yet
  const newTags = tagsToUse.filter(tag => !currentTags.includes(tag));
  
  if (newTags.length > 0) {
    // Add missing tags to user
    await addUserTags(userId, newTags);
    console.log(`[USER TAGS] Added new tags for user ${userId}:`, newTags);
  }

  return tagsToUse;
}

module.exports = {
  getUserTags,
  addUserTags,
  initializeUserTags,
  verifyAndAddTags,
  DEFAULT_TAGS
};
