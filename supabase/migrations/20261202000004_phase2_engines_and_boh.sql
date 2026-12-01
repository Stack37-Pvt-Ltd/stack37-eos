-- Phase 2: Engines 2-7 & Back-Office Operational Tables
-- Covers: Engine 2 (B2B Docs), Engine 3 (Floor Map & KOT), Engine 4 (Bookings),
-- Engine 5 (Job Cards), Engine 6 (Clinical Queue), Engine 7 (Memberships & Retainers)

-- Engine 2: B2B Quotes, Sales Orders, Delivery Notes & Tax Invoices
CREATE TABLE IF NOT EXISTS public.b2b_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  doc_number TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'QUOTE' CHECK (stage IN ('QUOTE', 'SALES_ORDER', 'DELIVERY_NOTE', 'TAX_INVOICE')),
  customer_name TEXT NOT NULL,
  price_tier TEXT NOT NULL DEFAULT 'Retail',
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_by UUID NOT NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Engine 3: Hospitality Floor Map Tables & KOTs
CREATE TABLE IF NOT EXISTS public.dining_tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  zone TEXT NOT NULL DEFAULT 'Main Hall',
  table_label TEXT NOT NULL,
  seats INT NOT NULL DEFAULT 4,
  status TEXT NOT NULL DEFAULT 'VACANT' CHECK (status IN ('VACANT', 'SEATED', 'KOT_SENT', 'BILL_PRINTED')),
  running_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Engine 4: Calendar, Space & Asset Bookings
CREATE TABLE IF NOT EXISTS public.resource_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  resource_name TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  deposit_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'RESERVED' CHECK (status IN ('RESERVED', 'CHECKED_IN', 'COMPLETED', 'CLEANING')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Engine 5: Job Cards & Workshops
CREATE TABLE IF NOT EXISTS public.job_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  job_number TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  asset_label TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'INTAKE' CHECK (stage IN ('INTAKE', 'DIAGNOSIS', 'IN_PROGRESS', 'READY', 'DELIVERED')),
  estimate_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Engine 6: Clinical Queue & Lab Desk
CREATE TABLE IF NOT EXISTS public.clinical_encounters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  token_number TEXT NOT NULL,
  patient_name TEXT NOT NULL,
  practitioner_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING', 'IN_ROOM', 'COMPLETED')),
  billable_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Engine 7: Memberships, Attendance & Recurring Contracts
CREATE TABLE IF NOT EXISTS public.member_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  member_name TEXT NOT NULL,
  card_code TEXT NOT NULL,
  plan_name TEXT NOT NULL,
  billing_cycle TEXT NOT NULL DEFAULT 'Monthly',
  next_due_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'GRACE', 'OVERDUE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.b2b_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dining_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_encounters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_contracts ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'b2b_documents',
    'dining_tables',
    'resource_bookings',
    'job_cards',
    'clinical_encounters',
    'member_contracts'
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
