DROP FUNCTION IF EXISTS public.increment_user_generations(UUID, INTEGER);

CREATE OR REPLACE FUNCTION public.increment_user_generations(
  p_user_id UUID,
  p_amount INTEGER DEFAULT 1
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  current_stats JSONB;
BEGIN
  -- Get current generation_stats
  SELECT generation_stats INTO current_stats
  FROM users
  WHERE id = p_user_id;
  
  -- Initialize if null
  IF current_stats IS NULL THEN
    current_stats := jsonb_build_object(
      'current_week_count', 0,
      'previous_week_count', 0,
      'total_generations', 0,
      'last_updated_at', NOW()
    );
  END IF;
  
  -- Update the stats
  current_stats := jsonb_set(
    current_stats,
    '{current_week_count}',
    to_jsonb(COALESCE((current_stats->>'current_week_count')::INTEGER, 0) + p_amount)
  );
  
  current_stats := jsonb_set(
    current_stats,
    '{total_generations}',
    to_jsonb(COALESCE((current_stats->>'total_generations')::INTEGER, 0) + p_amount)
  );
  
  current_stats := jsonb_set(
    current_stats,
    '{last_updated_at}',
    to_jsonb(NOW())
  );
  
  -- Update the user record
  UPDATE users
  SET generation_stats = current_stats
  WHERE id = p_user_id;
END;
$$;
