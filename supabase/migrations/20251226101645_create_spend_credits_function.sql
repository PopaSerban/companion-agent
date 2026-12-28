CREATE OR REPLACE FUNCTION spend_credits(p_user_id UUID, p_amount NUMERIC, p_reason credit_transaction_reason)
RETURNS void AS $$
DECLARE
  current_total NUMERIC;
  new_credits JSONB;
BEGIN
  SELECT (credits->>'total')::NUMERIC INTO current_total FROM users WHERE id = p_user_id;

  IF current_total IS NULL OR current_total < p_amount THEN
    RAISE EXCEPTION 'Insufficient credits';
  END IF;

  UPDATE users
  SET credits = jsonb_set(
    jsonb_set(
      jsonb_set(credits, '{total}', (current_total - p_amount)::TEXT::JSONB),
      '{lifetimeSpent}', (COALESCE(credits->>'lifetimeSpent', '0')::NUMERIC + p_amount)::TEXT::JSONB),
    '{lastUpdated}', to_jsonb(now()))
  WHERE id = p_user_id
  RETURNING credits INTO new_credits;

  INSERT INTO credit_transactions (user_id, type, reason, amount)
  VALUES (p_user_id, 'spend', p_reason, -p_amount);
END;
$$ LANGUAGE plpgsql;
