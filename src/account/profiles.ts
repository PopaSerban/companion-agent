import type { SupabaseClient } from '@supabase/supabase-js';
import { HttpError } from '../http/errors.ts';
import { newWeek, weeklyChange, type GenerationStats } from './weeklyStats.ts';

/** Only what the web app may see. The table also has fields for the server alone. */
const VISIBLE = 'id, email, name, surname, date_of_birth, role, credits, subscription, created_at';
const UNIQUE_VIOLATION = '23505';

export type Profile = {
  id: string;
  email: string;
  name: string | null;
  surname: string | null;
  date_of_birth: string | null;
  role: string;
  credits: { total?: number } | null;
  subscription: object | null;
  created_at: string;
};
type NewProfile = { id: string; email: string; name: string; surname: string; dateOfBirth: string };
export type ProfileChanges = { name?: string; surname?: string; date_of_birth?: string };

const noProfile = () => new HttpError(403, 'no_profile', 'This account has no profile.');

export class Profiles {
  private readonly supabase: SupabaseClient;

  constructor(supabase: SupabaseClient) {
    this.supabase = supabase;
  }

  /** Everybody starts as a basic user without credits. More comes only from billing. */
  async create({ id, email, name, surname, dateOfBirth }: NewProfile): Promise<void> {
    const { error } = await this.supabase.from('users').insert({
      id,
      email,
      name,
      surname,
      date_of_birth: dateOfBirth,
      role: 'basic',
      credits: { total: 0, lifetimeSpent: 0, lastUpdated: new Date() },
    });
    if (error?.code === UNIQUE_VIOLATION) throw new HttpError(409, 'email_taken', 'An account with this email already exists.');
    if (error) throw error;
  }

  async get(userId: string): Promise<Profile> {
    const { data, error } = await this.supabase.from('users').select(VISIBLE).eq('id', userId).maybeSingle<Profile>();
    if (error) throw error;
    if (!data) throw noProfile();
    return data;
  }

  async update(userId: string, changes: ProfileChanges): Promise<Profile> {
    const { data, error } = await this.supabase.from('users').update(changes).eq('id', userId).select(VISIBLE).maybeSingle<Profile>();
    if (error) throw error;
    if (!data) throw noProfile();
    return data;
  }

  async dashboard(userId: string) {
    const { data: user, error } = await this.supabase
      .from('users')
      .select('name, surname, role, credits, generation_stats')
      .eq('id', userId)
      .maybeSingle<Pick<Profile, 'name' | 'surname' | 'role' | 'credits'> & { generation_stats: GenerationStats | null }>();
    if (error) throw error;
    if (!user) throw noProfile();

    const stats = await this.thisWeek(userId, user.generation_stats);
    return {
      name: user.name ?? '',
      surname: user.surname ?? '',
      ai_generations: stats.total_generations ?? 0,
      generations_weekly_change: weeklyChange(stats),
      credits_remaining: user.credits?.total ?? 0,
      account_tier: user.role,
    };
  }

  private async thisWeek(userId: string, saved: GenerationStats | null): Promise<GenerationStats> {
    const stats = saved ?? { current_week_count: 0, previous_week_count: 0, last_updated_at: null };
    const next = newWeek(stats, new Date());
    if (!next || !saved?.last_updated_at) return next ?? stats;

    // The condition keeps a picture that was counted since we read the row.
    const { error } = await this.supabase
      .from('users')
      .update({ generation_stats: next })
      .eq('id', userId)
      .eq('generation_stats->>last_updated_at', saved.last_updated_at);
    if (error) throw error;
    return next;
  }
}
