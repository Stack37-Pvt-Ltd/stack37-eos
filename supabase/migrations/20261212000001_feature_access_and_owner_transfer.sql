ALTER TABLE public.invitations
  ADD COLUMN IF NOT EXISTS feature_access TEXT[] DEFAULT ARRAY['pos']::TEXT[];

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS pending_owner_membership_id UUID,
  ADD COLUMN IF NOT EXISTS owner_transfer_requested_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS owner_transfer_effective_at TIMESTAMPTZ;
