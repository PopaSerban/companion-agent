CREATE OR REPLACE FUNCTION public.increment_user_generations(
  p_user_id UUID,
  p_amount INTEGER DEFAULT 1
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE users
  SET generation_stats = COALESCE(generation_stats, 0) + p_amount
  WHERE id = p_user_id;
END;
$$;
