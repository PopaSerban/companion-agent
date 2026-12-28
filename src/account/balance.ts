import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

/** Admins test the app, so their balance fills up again before it runs low. */
const ADMIN_LOW = 100;
const ADMIN_FULL = 500;

/** Tells how many credits a user has before spending some. Fills up the balance of an admin first. */
export type Balance = (userId: string, toSpend: number) => Promise<number>;

export const balanceIn = (supabase: SupabaseClient): Balance => async (userId, toSpend) => {
  const { data, error } = await supabase
    .from('users')
    .select('role, credits')
    .eq('id', userId)
    .maybeSingle<{ role: string | null; credits: { total?: number } | null }>();
  if (error) throw error;

  const total = data?.credits?.total ?? 0;
  if (data?.role !== 'admin' || total - toSpend >= ADMIN_LOW) return total;

  const full = ADMIN_FULL + toSpend;
  const grant = await supabase.rpc('grant_credits', {
    p_user_id: userId,
    p_amount: full - total,
    p_reason: 'pack_purchase',
    p_source: `admin-top-up:${randomUUID()}`,
  });
  if (grant.error) throw grant.error;
  return full;
};
