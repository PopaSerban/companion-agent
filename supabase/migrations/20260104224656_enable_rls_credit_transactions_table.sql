-- Enable Row Level Security on public.credit_transactions
ALTER TABLE public.credit_transactions ENABLE ROW LEVEL SECURITY;

-- Policy: Users can read only their own credit transactions
CREATE POLICY "credit_transactions_select_own" 
ON public.credit_transactions 
FOR SELECT 
TO authenticated 
USING (user_id = (SELECT auth.uid()));

-- Policy: Prevent direct inserts (handled by service_role/billing service only)
-- No INSERT policy for authenticated users

-- Policy: Prevent updates (transactions are immutable)
-- No UPDATE policy

-- Policy: Prevent deletes (transactions are permanent records)
-- No DELETE policy
