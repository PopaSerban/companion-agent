ALTER TABLE public.users ADD COLUMN generation_stats JSONB DEFAULT '{
  "current_week_count": 0,
  "previous_week_count": 0,
  "last_updated_at": null
}';
