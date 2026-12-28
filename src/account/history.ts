import type { SupabaseClient } from '@supabase/supabase-js';
import type { Batch } from '../images/coloringPages.ts';

const together = (old: string[] | null | undefined, added: string[]) => [...new Set([...(old ?? []), ...added])];

/** What users have made: the numbers on the dashboard and the batches of coloring pages. */
export class History {
  private readonly supabase: SupabaseClient;

  constructor(supabase: SupabaseClient) {
    this.supabase = supabase;
  }

  async count(userId: string, amount: number): Promise<void> {
    const { error } = await this.supabase.rpc('increment_user_generations', { p_user_id: userId, p_amount: amount });
    if (error) throw error;
  }

  /** A second batch in the same folder is added to the first one. */
  async rememberBatch({ userId, folder, scenes, files }: Batch): Promise<void> {
    await this.count(userId, files.length);

    const place = { user_id: userId, folder_path: `batch/${folder}` };
    const { data: earlier, error } = await this.supabase
      .from('generations')
      .select('descriptions, image_urls')
      .match(place)
      .maybeSingle<{ descriptions: string[] | null; image_urls: string[] | null }>();
    if (error) throw error;

    const saved = await this.supabase.from('generations').upsert({
      ...place,
      folder_name: folder,
      generation_type: 'bookImages',
      descriptions: together(earlier?.descriptions, scenes),
      image_urls: together(earlier?.image_urls, files.map(({ url }) => url)),
      updated_at: new Date(),
    }, { onConflict: 'user_id,folder_path' });
    if (saved.error) throw saved.error;
  }
}
