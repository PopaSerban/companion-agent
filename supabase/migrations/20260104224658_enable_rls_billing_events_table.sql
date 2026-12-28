-- Enable Row Level Security on public.billing_events
ALTER TABLE public.billing_events ENABLE ROW LEVEL SECURITY;

-- Policy: Users can read only their own billing events
CREATE POLICY "billing_events_select_own" 
ON public.billing_events 
FOR SELECT 
TO authenticated 
USING (user_id = (SELECT auth.uid()));

-- Policy: Prevent direct inserts (handled by service_role/webhook only)
-- No INSERT policy for authenticated users

-- Policy: Prevent updates (events are immutable)
-- No UPDATE policy

-- Policy: Prevent deletes (events are permanent audit records)
-- No DELETE policy
