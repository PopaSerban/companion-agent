ALTER TABLE public.billing_events ADD COLUMN user_id UUID REFERENCES public.users(id) ON DELETE SET NULL;
