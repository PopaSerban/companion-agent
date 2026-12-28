CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT,
    name TEXT,
    surname TEXT,
    date_of_birth DATE,
    role TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    stripe_customer_id TEXT,
    subscription JSONB,
    credits JSONB
);
