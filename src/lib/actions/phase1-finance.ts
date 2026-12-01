'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

export async function ensureChartOfAccounts(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('seed_default_chart_of_accounts', {
    p_organization_id: organizationId,
  });

  if (error) {
    return { ok: false as const, error: error.message };
  }
  return { ok: true as const, seededCount: Number(data ?? 0) };
}

export async function getChartOfAccounts(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('chart_of_accounts')
    .select('id, code, name, account_group, is_system_locked')
    .eq('organization_id', organizationId)
    .order('code');

  if (error) {
    return { ok: false as const, error: error.message, accounts: [] };
  }
  return { ok: true as const, accounts: data ?? [] };
}

export async function postJournalEntry(input: {
  organizationId: string;
  branchId?: string | null;
  entryDate: string;
  referenceType: string;
  referenceId?: string | null;
  description: string;
  lines: Array<{ accountId: string; debit: number; credit: number }>;
  tenantSlug?: string;
}) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('post_balanced_journal_entry', {
    p_organization_id: input.organizationId,
    p_branch_id: input.branchId ?? null,
    p_entry_date: input.entryDate,
    p_reference_type: input.referenceType,
    p_reference_id: input.referenceId ?? null,
    p_description: input.description,
    p_lines: input.lines.map((l) => ({
      account_id: l.accountId,
      debit: l.debit,
      credit: l.credit,
    })),
  });

  if (error) {
    return { ok: false as const, error: error.message };
  }

  if (input.tenantSlug) {
    revalidatePath(`/w/${input.tenantSlug}`);
  }
  return { ok: true as const, journalEntryId: data as string };
}

export async function reverseJournalEntry(input: {
  organizationId: string;
  journalEntryId: string;
  reason: string;
  entryDate?: string;
  tenantSlug?: string;
}) {
  const supabase = await createClient();
  const { data: orig, error: origErr } = await supabase
    .from('journal_entries')
    .select('id, branch_id, reference_type, reference_id, description, journal_lines(account_id, debit, credit)')
    .eq('organization_id', input.organizationId)
    .eq('id', input.journalEntryId)
    .maybeSingle();

  if (origErr || !orig) {
    return { ok: false as const, error: origErr?.message || 'Original journal entry not found.' };
  }

  const origLines = (orig.journal_lines as Array<{ account_id: string; debit: number; credit: number }>) || [];
  const reversedLines = origLines.map((l) => ({
    account_id: l.account_id,
    debit: Number(l.credit),
    credit: Number(l.debit),
  }));

  const { data, error } = await supabase.rpc('post_balanced_journal_entry', {
    p_organization_id: input.organizationId,
    p_branch_id: orig.branch_id ?? null,
    p_entry_date: input.entryDate || new Date().toISOString().slice(0, 10),
    p_reference_type: `${orig.reference_type}_REVERSAL`,
    p_reference_id: orig.reference_id ?? orig.id,
    p_description: `Reversal: ${orig.description} — ${input.reason}`,
    p_lines: reversedLines,
    p_is_reversal: true,
    p_reversed_entry_id: orig.id,
  });

  if (error) {
    return { ok: false as const, error: error.message };
  }

  if (input.tenantSlug) {
    revalidatePath(`/w/${input.tenantSlug}`);
  }
  return { ok: true as const, reversalEntryId: data as string };
}

export async function updateFiscalPeriodLock(
  organizationId: string,
  lockDate: string | null,
  tenantSlug?: string
) {
  const supabase = await createClient();
  const { error } = await supabase
    .from('organizations')
    .update({ fiscal_period_lock_date: lockDate || null })
    .eq('id', organizationId);

  if (error) {
    return { ok: false as const, error: error.message };
  }
  if (tenantSlug) {
    revalidatePath(`/w/${tenantSlug}/settings`);
  }
  return { ok: true as const };
}

export async function upsertPromoCoupon(input: {
  organizationId: string;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minSpend?: number;
  expiresAt?: string | null;
}) {
  const supabase = await createClient();
  const { error } = await supabase.from('promo_coupons').upsert(
    {
      organization_id: input.organizationId,
      code: input.code.trim().toUpperCase(),
      discount_type: input.discountType,
      discount_value: input.discountValue,
      min_spend: input.minSpend ?? 0,
      expires_at: input.expiresAt ?? null,
      is_active: true,
    },
    { onConflict: 'organization_id,code' }
  );

  if (error) {
    return { ok: false as const, error: error.message };
  }
  return { ok: true as const };
}
