import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

// The same list as models/User.js.
export const ROLES = ['basic', 'pro', 'ultrapro', 'admin'] as const;
export type Role = (typeof ROLES)[number];
export type Account = { id: string; email: string; role: string | null; credits: { total?: number } | null };

export async function findAccount(supabase: SupabaseClient, email: string): Promise<Account> {
  const { data, error } = await supabase.from('users').select('id, email, role, credits').eq('email', email).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error(`No account uses ${email}. Sign up in the web app first.`);

  // The profile only holds a copy of the address, and anyone can sign up with an address they do not own.
  const login = await supabase.auth.admin.getUserById(data.id);
  if (login.error) throw login.error;
  const { email: loginEmail, email_confirmed_at: confirmed } = login.data.user;
  if (!confirmed || loginEmail?.toLowerCase() !== email.toLowerCase()) {
    throw new Error(`The login of this account has not confirmed ${email}.`);
  }
  return data;
}

/** Brings the balance to an exact number. The credit history shows the difference like any other change. */
export async function setCredits(supabase: SupabaseClient, account: Account, total: number): Promise<void> {
  const difference = total - (account.credits?.total ?? 0);
  if (difference === 0) return;

  const { error } =
    difference > 0
      ? await supabase.rpc('grant_credits', {
          p_user_id: account.id,
          p_amount: difference,
          p_reason: 'pack_purchase',
          p_source: `admin:${randomUUID()}`,
        })
      : await supabase.rpc('spend_credits', { p_user_id: account.id, p_amount: -difference, p_reason: 'image_generation' });
  if (error) throw error;
}

export async function setRole(supabase: SupabaseClient, account: Account, role: Role): Promise<void> {
  const { error } = await supabase.from('users').update({ role }).eq('id', account.id);
  if (error) throw error;
}
