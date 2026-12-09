-- Manager PIN on organization_members + void/edit audit columns on retail_sales
ALTER TABLE public.organization_members
  ADD COLUMN IF NOT EXISTS manager_pin_hash TEXT;

ALTER TABLE public.retail_sales
  ADD COLUMN IF NOT EXISTS void_reason TEXT,
  ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_edited_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_edit_note TEXT;
