CREATE OR REPLACE FUNCTION add_credits(p_user_id UUID, p_amount NUMERIC, p_reason credit_transaction_reason)
RETURNS void AS $$
DECLARE
  new_credits JSONB;
BEGIN
  UPDATE users
  SET credits = jsonb_set(
    jsonb_set(credits, '{total}', (COALESCE(credits->>'total', '0')::NUMERIC + p_amount)::TEXT::JSONB),
    '{lastUpdated}', to_jsonb(now()))
  WHERE id = p_user_id
  RETURNING credits INTO new_credits;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found for credit update';
  END IF;

  INSERT INTO credit_transactions (user_id, type, reason, amount)
  VALUES (p_user_id, 'add', p_reason, p_amount);
END;
$$ LANGUAGE plpgsql;
