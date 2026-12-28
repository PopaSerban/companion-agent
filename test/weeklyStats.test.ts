import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newWeek, weeklyChange } from '../src/account/weeklyStats.ts';

const wednesday = new Date('2026-12-30T12:00:00Z');
const stats = (last_updated_at: string | null) => ({ current_week_count: 6, previous_week_count: 4, total_generations: 50, last_updated_at });
const counts = (last: string | null) => {
  const next = newWeek(stats(last), wednesday);
  return next && [next.previous_week_count, next.current_week_count, next.total_generations];
};

test('the weekly counters move on when a new week begins', () => {
  assert.equal(counts('2026-12-27T00:00:00Z'), null, 'Sunday belongs to this week');
  assert.deepEqual(counts('2026-12-26T23:59:59Z'), [6, 0, 50]);
  assert.deepEqual(counts('2026-12-01T00:00:00Z'), [0, 0, 50], 'last week was empty');
  assert.deepEqual(counts(null), [0, 0, 50]);
});

test('the change is a percentage and never divides by zero', () => {
  assert.equal(weeklyChange(stats(null)), 50);
  assert.equal(weeklyChange({ ...stats(null), previous_week_count: 0 }), 100);
  assert.equal(weeklyChange({ ...stats(null), previous_week_count: 0, current_week_count: 0 }), 0);
});
