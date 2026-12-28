/** The counters in users.generation_stats. The database function increment_user_generations adds to them. */
export type GenerationStats = {
  current_week_count: number;
  previous_week_count: number;
  total_generations?: number;
  last_updated_at: string | null;
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Weeks start on Sunday at midnight UTC. */
function startOfWeek(now: Date): number {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - now.getUTCDay());
}

/** Moves the counters on when a new week has begun. Returns null while they are up to date. */
export function newWeek(stats: GenerationStats, now: Date): GenerationStats | null {
  const thisWeek = startOfWeek(now);
  const lastUpdate = stats.last_updated_at ? Date.parse(stats.last_updated_at) : 0;
  if (lastUpdate >= thisWeek) return null;
  return {
    ...stats,
    // Every new picture sets the date, so an old date means none this week.
    current_week_count: 0,
    previous_week_count: lastUpdate >= thisWeek - WEEK_MS ? stats.current_week_count : 0,
    last_updated_at: now.toISOString(),
  };
}

/** In percent. After a week without pictures, any picture counts as 100% more. */
export function weeklyChange({ current_week_count: current, previous_week_count: previous }: GenerationStats): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
}
