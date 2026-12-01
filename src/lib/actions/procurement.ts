'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '../supabase/server';

export async function upsertSupplierAction(input: {
  organizationId: string;
  supplierId?: string | null;
  name: string;
  phone?: string | null;
  email?: string | null;
}) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('upsert_supplier', {
    p_organization_id: input.organizationId,
    p_supplier_id: input.supplierId || null,
    p_name: input.name,
    p_phone: input.phone || null,
    p_email: input.email || null,
  });
  if (error) return { success: false, error: error.message || 'Could not save supplier.' };
  return { success: true, supplierId: data as string };
}

export async function createPurchaseOrderAction(input: {
  organizationId: string;
  branchId: string;
  supplierId: string;
  note?: string | null;
  lines: Array<{ productId: string; quantity: number; unitCost: number }>;
}) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_purchase_order', {
    p_organization_id: input.organizationId,
    p_branch_id: input.branchId,
    p_supplier_id: input.supplierId,
    p_note: input.note || null,
    p_lines: input.lines,
  });
  if (error) return { success: false, error: error.message || 'Could not create purchase order.' };
  return {
    success: true,
    data: data as { purchaseOrderId: string; poNumber: string; totalAmount: number },
  };
}

export async function receivePurchaseOrderGrnAction(organizationId: string, purchaseOrderId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('receive_purchase_order_grn', {
    p_organization_id: organizationId,
    p_purchase_order_id: purchaseOrderId,
  });
  if (error) return { success: false, error: error.message || 'Could not receive goods.' };

  const { data: org } = await supabase
    .from('organizations')
    .select('slug')
    .eq('id', organizationId)
    .maybeSingle();
  if (org?.slug) {
    revalidatePath(`/tenant/${org.slug}/retail`);
    revalidatePath(`/w/${encodeURIComponent(org.slug)}/retail`);
  }

  return {
    success: true,
    data: data as { grnNumber: string; purchaseOrderId: string; status: string },
  };
}
