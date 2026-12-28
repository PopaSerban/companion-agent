CREATE TABLE billing_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stripe_event_id TEXT UNIQUE NOT NULL,
    type TEXT NOT NULL,
    data JSONB,
    processed BOOLEAN DEFAULT false,
    "timestamp" TIMESTAMPTZ DEFAULT now()
);
