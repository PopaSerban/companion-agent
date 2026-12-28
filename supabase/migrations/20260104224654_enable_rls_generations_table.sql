-- Enable Row Level Security on public.generations
ALTER TABLE public.generations ENABLE ROW LEVEL SECURITY;

-- Policy: Users can read only their own generations
CREATE POLICY "generations_select_own" 
ON public.generations 
FOR SELECT 
TO authenticated 
USING (user_id = (SELECT auth.uid()));

-- Policy: Users can insert only their own generations
CREATE POLICY "generations_insert_own" 
ON public.generations 
FOR INSERT 
TO authenticated 
WITH CHECK (user_id = (SELECT auth.uid()));

-- Policy: Users can update only their own generations
CREATE POLICY "generations_update_own" 
ON public.generations 
FOR UPDATE 
TO authenticated 
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));

-- Policy: Users can delete only their own generations
CREATE POLICY "generations_delete_own" 
ON public.generations 
FOR DELETE 
TO authenticated 
USING (user_id = (SELECT auth.uid()));
