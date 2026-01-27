// services/supabase/generationsService.js
const supabase = require('./supabaseClient');

function normalizeStringArray(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.map(v => (v == null ? '' : String(v))).map(s => s.trim()).filter(Boolean);
}

async function upsertGenerationByUserAndFolder(generationDoc) {
  const { userId, folderPath, folderName, descriptions, imageUrls, generationType } = generationDoc;

  const { data: existing, error: fetchError } = await supabase
    .from('generations')
    .select('*')
    .eq('user_id', userId)
    .eq('folder_path', folderPath)
    .maybeSingle();

  if (fetchError && fetchError.code !== 'PGRST116') { // PGRST116: 'Not a single row was returned'
    console.error('Error fetching generation:', fetchError.message);
    throw fetchError;
  }

  const newDescriptions = normalizeStringArray(descriptions);
  const newImageUrls = normalizeStringArray(imageUrls);

  let upsertData;
  if (existing) {
    const allDescriptions = [...new Set([...(existing.descriptions || []), ...newDescriptions])];
    const allImageUrls = [...new Set([...(existing.image_urls || []), ...newImageUrls])];
    upsertData = {
      ...existing,
      folder_name: folderName || existing.folder_name,
      descriptions: allDescriptions,
      image_urls: allImageUrls,
      updated_at: new Date(),
    };
  } else {
    upsertData = {
      user_id: userId,
      folder_path: folderPath,
      folder_name: folderName,
      descriptions: newDescriptions,
      image_urls: newImageUrls,
      generation_type: generationType,
      created_at: new Date(),
    };
  }

  const { data, error } = await supabase.from('generations').upsert(upsertData).select();

  if (error) {
    console.error('Error upserting generation:', error.message);
    throw error;
  }

  return data;
}

async function listGenerationsByUser(userId, { limit = 20, before } = {}) {
  let query = supabase
    .from('generations')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(Math.max(1, Math.min(100, limit)));

  if (before) {
    query = query.lt('created_at', before);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error listing generations:', error.message);
    throw error;
  }

  return data;
}

async function getGenerationById(id) {
  const { data, error } = await supabase
    .from('generations')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    console.error('Error getting generation by id:', error.message);
    return null;
  }

  return data;
}

async function countGenerationsByUser(userId) {
  if (!userId) return 0;

  const { count, error } = await supabase
    .from('generations')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId);

  if (error) {
    console.error('Error counting generations:', error.message);
    return 0;
  }

  return count || 0;
}

async function countGenerationsByUserSince(userId, since) {
  if (!userId || !since) return 0;

  const { count, error } = await supabase
    .from('generations')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gt('created_at', since);

  if (error) {
    console.error('Error counting generations since:', error.message);
    return 0;
  }

  return count || 0;
}

module.exports = {
  upsertGenerationByUserAndFolder,
  listGenerationsByUser,
  getGenerationById,
  countGenerationsByUser,
  countGenerationsByUserSince,
};
