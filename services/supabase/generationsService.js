// services/supabase/generationsService.js
const supabase = require('./supabaseAdmin');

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

module.exports = { upsertGenerationByUserAndFolder };
