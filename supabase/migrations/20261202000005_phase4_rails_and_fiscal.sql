-- Phase 4: External Rails, Digital Invoices, Notification Outbox, Bank Slip Queue & Webhooks
-- Covers: TASK-6.1.1 (Non-Guessable Invoices), TASK-6.1.3 (Retry Queue),
-- TASK-6.2.1 (SaaS Bank Slip Queue), TASK-6.4.2 (Open API Webhooks)

-- 1. Non-Guessable Digital Invoices (inv-yymmdd-001-[rand3])
CREATE TABLE IF NOT EXISTS public.digital_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  sale_id UUID,
  public_slug TEXT NOT NULL UNIQUE,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'LKR',
  fiscal_qr_tlv TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Omni-Channel Notification Outbox & Retry Queue (WhatsApp / SMS / Email)
CREATE TABLE IF NOT EXISTS public.notification_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'sms', 'email')),
  recipient TEXT NOT NULL,
  template_name TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'SENT', 'FAILED')),
  retry_count INT NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Dual-Rail SaaS Billing & Bank Slip Verification Queue
CREATE TABLE IF NOT EXISTS public.saas_bank_slips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'LKR',
  bank_reference TEXT NOT NULL,
  slip_url TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Open API & E-Commerce Webhooks
CREATE TABLE IF NOT EXISTS public.webhook_endpoints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  target_url TEXT NOT NULL,
  event_type TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.digital_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_bank_slips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_endpoints ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'digital_invoices',
    'notification_outbox',
    'saas_bank_slips',
    'webhook_endpoints'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE tablename = t AND policyname = t || '_org_isolation'
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I USING (organization_id IN (SELECT organization_id FROM public.organization_memberships WHERE user_id = auth.uid() AND status = ''active''))',
        t || '_org_isolation',
        t
      );
    END IF;
  END LOOP;
END $$;
