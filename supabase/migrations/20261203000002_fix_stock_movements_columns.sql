ALTER TABLE public.stock_movements
  ADD COLUMN IF NOT EXISTS balance_after NUMERIC,
  ADD COLUMN IF NOT EXISTS created_by UUID;

ALTER TABLE public.stock_movements
  ALTER COLUMN actor_user_id DROP NOT NULL,
  ALTER COLUMN actor_user_id SET DEFAULT auth.uid();
