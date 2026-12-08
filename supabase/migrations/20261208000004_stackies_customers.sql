-- Stackies Customer Portal accounts (centralized consented profiles + PIN auth)
CREATE TABLE IF NOT EXISTS public.stackies_customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  temp_reset_code_hash TEXT,
  temp_reset_expires_at TIMESTAMPTZ,
  marketing_consent BOOLEAN NOT NULL DEFAULT TRUE,
  marketing_consent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  registered_shop_slug TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stackies_customers_phone ON public.stackies_customers(phone);

ALTER TABLE public.stackies_customers ENABLE ROW LEVEL SECURITY;
