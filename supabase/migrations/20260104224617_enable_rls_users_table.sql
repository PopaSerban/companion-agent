-- Enable Row Level Security on public.users
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Policy: Users can read only their own record
CREATE POLICY "users_select_own" 
ON public.users 
FOR SELECT 
TO authenticated 
USING (id = (SELECT auth.uid()));

-- Policy: Users can update only their own record
-- Excludes sensitive fields via application logic, but allows row access
CREATE POLICY "users_update_own" 
ON public.users 
FOR UPDATE 
TO authenticated 
USING (id = (SELECT auth.uid()))
WITH CHECK (id = (SELECT auth.uid()));

-- Policy: Prevent direct inserts (handled by auth service/service_role only)
-- No INSERT policy for authenticated users means inserts are denied

-- Policy: Prevent deletes (users cannot delete their own accounts via API)
-- No DELETE policy means deletes are denied

-- Note: service_role bypasses RLS and can perform all operations
