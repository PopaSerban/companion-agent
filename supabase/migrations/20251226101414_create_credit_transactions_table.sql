CREATE TYPE credit_transaction_type AS ENUM ('add', 'spend');
CREATE TYPE credit_transaction_reason AS ENUM ('subscription_renewal', 'image_generation', 'pack_purchase');

CREATE TABLE credit_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    type credit_transaction_type NOT NULL,
    reason credit_transaction_reason NOT NULL,
    amount NUMERIC NOT NULL,
    "timestamp" TIMESTAMPTZ DEFAULT now()
);
