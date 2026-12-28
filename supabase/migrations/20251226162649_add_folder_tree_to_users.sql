ALTER TABLE public.users ADD COLUMN IF NOT EXISTS folder_tree JSONB DEFAULT '{}'::jsonb;
