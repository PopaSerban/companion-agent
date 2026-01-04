// services/dashboard/dashboardService.js
const { findUserById, updateUserById } = require('../supabase/usersService');
const { countGenerationsByUser, countGenerationsByUserSince } = require('../supabase/generationsService');

// Helper to get the start of the current week (assuming Sunday is the first day)
function getStartOfWeek(date = new Date()) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day;
  return new Date(d.setDate(diff));
}

// Helper to calculate the percentage change
function calculatePercentageChange(current, previous) {
  if (previous === 0) {
    return current > 0 ? 100 : 0; // If previous is 0, any increase is "infinite" but we'll show 100%
  }
  return ((current - previous) / previous) * 100;
}

async function getDashboardData(userId) {
  if (!userId) {
    throw new Error('User ID is required to get dashboard data.');
  }

  let user = await findUserById(userId);
  if (!user) {
    return null;
  }

  // --- Weekly Generation Stats Logic ---
  const now = new Date();
  const startOfWeek = getStartOfWeek(now);
  const stats = user.generation_stats || {
    current_week_count: 0,
    previous_week_count: 0,
    last_updated_at: null,
  };

  const lastUpdated = stats.last_updated_at ? new Date(stats.last_updated_at) : null;

  // Check if the stats need to be updated (i.e., last update was before the start of this week)
  if (!lastUpdated || lastUpdated < startOfWeek) {
    // Shift current to previous
    stats.previous_week_count = stats.current_week_count;
    
    // Recalculate current week's count
    stats.current_week_count = await countGenerationsByUserSince(userId, startOfWeek.toISOString());
    
    // Update the timestamp
    stats.last_updated_at = now.toISOString();

    // Save the updated stats back to the user
    await updateUserById(userId, { generation_stats: stats });
  }
  
  const totalGenerationCount = user.generation_stats?.total_generations || await countGenerationsByUser(userId);
  const weeklyChange = calculatePercentageChange(stats.current_week_count, stats.previous_week_count);

  return {
    name: user.name,
    surname: user.surname,
    ai_generations: totalGenerationCount,
    generations_weekly_change: weeklyChange,
    credits_remaining: user.credits ? user.credits.total : 0,
    account_tier: user.role,
  };
}

module.exports = { getDashboardData };
