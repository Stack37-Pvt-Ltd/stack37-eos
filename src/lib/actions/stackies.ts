'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '../supabase/server';

export type UiAccentColor = 'blue' | 'green' | 'orange' | 'purple';

export async function updateUserUiAccentAction(accent: UiAccentColor) {
  if (!['blue', 'green', 'orange', 'purple'].includes(accent)) {
    return { success: false, error: 'Invalid accent color.' };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('update_user_ui_accent', { p_accent: accent });
  if (error) {
    return { success: false, error: 'Could not save your theme preference.' };
  }
  return { success: true, accent: data as UiAccentColor };
}

export async function updateStackiesOrgSettingsAction(input: {
  organizationId: string;
  vatRegistered: boolean;
  ssclRegistered: boolean;
  taxInclusivePricing: boolean;
  creditSalesEnabled: boolean;
  creditMinCompletedOrders: number;
  cardMdrPercent: number;
  periodLockDate: string | null;
  usdFxRate: number | null;
  mainHelpline: string | null;
  storeWorkflowToggles: Record<string, boolean>;
}) {
  const supabase = await createClient();
  const { error } = await supabase.rpc('update_stackies_org_settings', {
    p_organization_id: input.organizationId,
    p_vat_registered: input.vatRegistered,
    p_sscl_registered: input.ssclRegistered,
    p_tax_inclusive_pricing: input.taxInclusivePricing,
    p_credit_sales_enabled: input.creditSalesEnabled,
    p_credit_min_completed_orders: input.creditMinCompletedOrders,
    p_card_mdr_percent: input.cardMdrPercent,
    p_period_lock_date: input.periodLockDate || null,
    p_usd_fx_rate: input.usdFxRate,
    p_main_helpline: input.mainHelpline,
    p_store_workflow_toggles: input.storeWorkflowToggles,
  });

  if (error) {
    return { success: false, error: error.message || 'Could not update store settings.' };
  }

  const { data: org } = await supabase
    .from('organizations')
    .select('slug')
    .eq('id', input.organizationId)
    .maybeSingle();
  if (org?.slug) {
    revalidatePath(`/tenant/${org.slug}/settings`);
    revalidatePath(`/w/${encodeURIComponent(org.slug)}/settings`);
  }

  return { success: true };
}

export async function openPosShiftAction(organizationId: string, branchId: string, openingFloat: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('open_pos_shift', {
    p_organization_id: organizationId,
    p_branch_id: branchId,
    p_opening_float: openingFloat,
  });
  if (error) return { success: false, error: 'Could not open shift.' };
  return { success: true, shiftId: data as string };
}

export async function closePosShiftBlindAction(shiftId: string, countedCash: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('close_pos_shift_blind', {
    p_shift_id: shiftId,
    p_counted_cash: countedCash,
  });
  if (error) return { success: false, error: 'Could not close shift.' };
  return {
    success: true,
    summary: data as { shiftId: string; expectedCash: number; countedCash: number; variance: number },
  };
}
