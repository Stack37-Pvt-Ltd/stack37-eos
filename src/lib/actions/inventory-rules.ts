'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

export async function toggleBranchNegativeStock(
  branchId: string,
  allowNegativeStock: boolean,
  tenantSlug?: string
) {
  const supabase = await createClient();
  const { error } = await supabase
    .from('branches')
    .update({ allow_negative_stock: allowNegativeStock })
    .eq('id', branchId);

  if (error) {
    return { ok: false as const, error: error.message };
  }

  if (tenantSlug) {
    revalidatePath(`/w/${tenantSlug}/inventory`);
    revalidatePath(`/w/${tenantSlug}/settings`);
  }
  return { ok: true as const };
}

export async function reconcilePhysicalStockCount(input: {
  organizationId: string;
  branchId: string;
  productId: string;
  countedQty: number;
  reason?: string;
  tenantSlug?: string;
}) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('reconcile_physical_stock_count', {
    p_organization_id: input.organizationId,
    p_branch_id: input.branchId,
    p_product_id: input.productId,
    p_counted_qty: input.countedQty,
    p_reason: input.reason ?? 'Physical Stock Count',
  });

  if (error) {
    return { ok: false as const, error: error.message };
  }

  if (input.tenantSlug) {
    revalidatePath(`/w/${input.tenantSlug}/inventory`);
    revalidatePath(`/w/${input.tenantSlug}/retail`);
  }

  return { ok: true as const, data };
}

export async function upsertProductUom(input: {
  organizationId: string;
  productId: string;
  uomName: string;
  conversionFactor: number;
  barcode?: string | null;
  sellingPrice?: number | null;
}) {
  const supabase = await createClient();
  const { error } = await supabase.from('product_uom_conversions').upsert(
    {
      organization_id: input.organizationId,
      product_id: input.productId,
      uom_name: input.uomName.trim(),
      conversion_factor: input.conversionFactor,
      barcode: input.barcode?.trim() || null,
      selling_price: input.sellingPrice ?? null,
    },
    { onConflict: 'product_id,uom_name' }
  );

  if (error) {
    return { ok: false as const, error: error.message };
  }
  return { ok: true as const };
}

export async function upsertInventoryBatch(input: {
  organizationId: string;
  branchId: string;
  productId: string;
  batchNumber: string;
  expiryDate?: string | null;
  quantity: number;
  costPrice?: number | null;
}) {
  const supabase = await createClient();
  const { error } = await supabase.from('inventory_batches').upsert(
    {
      organization_id: input.organizationId,
      branch_id: input.branchId,
      product_id: input.productId,
      batch_number: input.batchNumber.trim(),
      expiry_date: input.expiryDate || null,
      quantity: input.quantity,
      cost_price: input.costPrice ?? null,
    },
    { onConflict: 'branch_id,product_id,batch_number' }
  );

  if (error) {
    return { ok: false as const, error: error.message };
  }
  return { ok: true as const };
}

export async function upsertProductBomItem(input: {
  organizationId: string;
  parentProductId: string;
  componentProductId: string;
  quantityRequired: number;
}) {
  const supabase = await createClient();
  const { error } = await supabase.from('product_bom_items').upsert(
    {
      organization_id: input.organizationId,
      parent_product_id: input.parentProductId,
      component_product_id: input.componentProductId,
      quantity_required: input.quantityRequired,
    },
    { onConflict: 'parent_product_id,component_product_id' }
  );

  if (error) {
    return { ok: false as const, error: error.message };
  }
  return { ok: true as const };
}
