-- Add missing created_by column to public.products expected by create_custom_product RPC.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id);
