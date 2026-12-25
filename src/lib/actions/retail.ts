'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '../supabase/server';
import {
  AdjustInventorySchema,
  BulkOpeningStockSchema,
  CompleteRetailCheckoutSchema,
  CreateCustomProductSchema,
  DeactivateCustomProductSchema,
  GetCashierSalesMetricsSchema,
  SearchRetailCustomersSchema,
  UpdateCustomProductSchema,
  UpdateRetailCommissionRatesSchema,
  UpsertRetailCustomerSchema,
} from '../validations/retail';

function toTitleCase(value: string): string {
  return value
    .trim()
    .replace(/\S+/g, (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
}

export interface RetailActionResult<T = Record<string, unknown>> {
  success: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

export async function updateRetailCommissionRatesAction(rawInput: unknown): Promise<RetailActionResult<{ saved: true }>> {
  const parsed = UpdateRetailCommissionRatesSchema.safeParse(rawInput);
  if (!parsed.success) return { success: false, error: 'Check both provider percentages.', fieldErrors: parsed.error.flatten().fieldErrors };
  const { organizationId, uberCommissionRate, pickmeCommissionRate } = parsed.data;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { success: false, error: 'Authentication required. Please sign in.' };
  const { data: membership, error: memberError } = await supabase
    .from('organization_members')
    .select('id, is_owner, status')
    .eq('organization_id', organizationId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (memberError || !membership || membership.status !== 'active' || !membership.is_owner) {
    return { success: false, error: 'Only the active Primary Owner can change provider rates.' };
  }
  const { error } = await supabase.rpc('update_retail_commission_rates', {
    p_organization_id: organizationId,
    p_uber_commission_rate: uberCommissionRate,
    p_pickme_commission_rate: pickmeCommissionRate,
  });
  if (error) return { success: false, error: 'Provider rates could not be saved. Refresh Settings and try again.' };
  const { data: organization } = await supabase.from('organizations').select('slug').eq('id', organizationId).maybeSingle();
  if (organization?.slug) {
    revalidatePath(`/tenant/${organization.slug}/settings`);
    revalidatePath(`/tenant/${organization.slug}/retail`);
    revalidatePath(`/w/${encodeURIComponent(organization.slug)}/settings`);
    revalidatePath(`/w/${encodeURIComponent(organization.slug)}/retail`);
  }
  return { success: true, data: { saved: true } };
}

function previewMutationBlocked(scope: 'customer' | 'sale' | 'inventory' = 'inventory'): RetailActionResult | null {
  if (process.env.VERCEL_ENV !== 'preview') return null;
  return scope === 'customer' || scope === 'sale'
    ? null
    : { success: false, error: 'Inventory adjustments are disabled in Preview to protect shared live stock.' };
}

async function verifyActiveMember(organizationId: string) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { supabase, error: 'Authentication required. Please sign in.' };
  const { data: membership, error } = await supabase
    .from('organization_members')
    .select('id, status')
    .eq('organization_id', organizationId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (error || !membership || membership.status !== 'active') {
    return { supabase, error: 'Active workspace membership is required.' };
  }
  return { supabase, user, membership, error: undefined };
}

export async function recordRetailSaleAction(rawInput: unknown): Promise<RetailActionResult<{
  saleId: string;
  receiptNumber: string;
  itemCount: number;
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  taxTotal: number;
  total: number;
  paymentMethod: 'cash' | 'external_card' | 'credit' | 'bank_transfer' | 'uber' | 'pickme' | 'cheque' | 'mixed';
  customer: { id: string; name: string; phone: string } | null;
  tenders: Array<{ method: 'cash' | 'card' | 'credit' | 'bank_transfer' | 'uber' | 'pickme' | 'cheque'; amount: number }>;
  providerSettlements: Array<{ provider: 'uber' | 'pickme'; commissionRate: number; grossAmount: number; commissionAmount: number; netSettlement: number }>;
  lines: Array<{ productId: string; name: string; sku: string; quantity: number; unitPrice: number; lineTotal: number }>;
  createdAt: string;
  replayed: boolean;
}>> {
  const previewBlock = previewMutationBlocked('sale');
  if (previewBlock) return { success: false, error: previewBlock.error };
  const parsed = CompleteRetailCheckoutSchema.safeParse(rawInput);
  if (!parsed.success) {
    const customMsg = parsed.error.issues[0]?.message;
    return {
      success: false,
      error: customMsg || 'Check the basket, customer, discount and tender amounts.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }
  const { organizationId, branchId, idempotencyKey, discountPercent, customer, tenders, lines, cashTendered, changeDue, providerInvoiceNumber, chequeNumber, chequeBank, chequeDate } = parsed.data;
  const { supabase, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  const { data, error } = await supabase.rpc('complete_retail_checkout', {
    p_organization_id: organizationId,
    p_branch_id: branchId,
    p_idempotency_key: idempotencyKey,
    p_discount_percent: discountPercent,
    p_customer_name: customer?.name ? toTitleCase(customer.name) : null,
    p_customer_phone: customer?.phone || null,
    p_tenders: tenders,
    p_lines: lines.map(({ productId, quantity }) => ({ product_id: productId, quantity })),
    p_cash_tendered: cashTendered ?? null,
    p_change_due: changeDue ?? null,
    p_provider_invoice_number: providerInvoiceNumber || null,
    p_cheque_number: chequeNumber || null,
    p_cheque_bank: chequeBank || null,
    p_cheque_date: chequeDate || null,
    p_loyalty_points_redeemed: parsed.data.loyaltyPointsRedeemed ?? 0,
    p_store_credit_used: parsed.data.storeCreditUsed ?? 0,
  });
  if (error || !data) {
    return {
      success: false,
      error: error?.message || 'The sale could not be completed. Check the customer, payment amounts and stock, then try again.',
    };
  }

  const salePayload = data as any;
  if (salePayload?.customer?.id) {
    const { data: loyaltyMap } = await supabase.rpc('get_cross_system_loyalty_points', {
      p_organization_id: parsed.data.organizationId,
    });
    const pts =
      loyaltyMap && typeof (loyaltyMap as any)[salePayload.customer.id] === 'number'
        ? Number((loyaltyMap as any)[salePayload.customer.id])
        : Array.isArray(loyaltyMap)
        ? Number(
            (loyaltyMap.find((r: any) => r.customer_id === salePayload.customer.id) as any)?.loyalty_points ??
              (loyaltyMap.find((r: any) => r.customer_id === salePayload.customer.id) as any)?.points ??
              NaN
          )
        : NaN;
    if (!Number.isNaN(pts)) {
      salePayload.customer.loyalty_points = pts;
    }
  }

  return { success: true, data: salePayload as RetailActionResult['data'] & {
    saleId: string; receiptNumber: string; itemCount: number; subtotal: number; discountPercent: number; discountAmount: number; taxTotal: number;
    total: number; paymentMethod: 'cash' | 'external_card' | 'uber' | 'pickme' | 'mixed';
    customer: { id: string; name: string; phone: string; loyalty_points?: number } | null;
    tenders: Array<{ method: 'cash' | 'card' | 'uber' | 'pickme'; amount: number }>;
    providerSettlements: Array<{ provider: 'uber' | 'pickme'; commissionRate: number; grossAmount: number; commissionAmount: number; netSettlement: number }>;
    lines: Array<{ productId: string; name: string; sku: string; quantity: number; unitPrice: number; lineTotal: number }>;
    createdAt: string; replayed: boolean;
  } };
}

export type RetailCustomer = {
  id: string;
  name: string;
  phone: string | null;
  createdAt: string;
  updatedAt: string;
  lastPurchaseAt: string | null;
};

export async function searchRetailCustomersAction(rawInput: unknown): Promise<RetailActionResult<RetailCustomer[]>> {
  const parsed = SearchRetailCustomersSchema.safeParse(rawInput);
  if (!parsed.success) return { success: false, error: 'Check the customer search.', fieldErrors: parsed.error.flatten().fieldErrors };
  const { organizationId, query, limit } = parsed.data;
  const { supabase, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  let request = supabase.from('customers')
    .select('id, name, phone, created_at, updated_at')
    .eq('organization_id', organizationId)
    .order('name', { ascending: true })
    .limit(1000);
  if (query) request = request.ilike('name', `%${query}%`);
  const { data: nameMatches, error } = await request;
  if (error) return { success: false, error: 'Customer records could not be loaded.' };

  let data = nameMatches || [];
  if (query) {
    const { data: phoneMatches, error: phoneError } = await supabase.from('customers')
      .select('id, name, phone, created_at, updated_at')
      .eq('organization_id', organizationId)
      .ilike('phone', `%${query}%`)
      .order('name', { ascending: true })
      .limit(1000);
    if (phoneError) return { success: false, error: 'Customer records could not be loaded.' };
    const seen = new Set(data.map((customer) => customer.id));
    data = [...data, ...(phoneMatches || []).filter((customer) => !seen.has(customer.id))].slice(0, limit);
  }

  const customers = data.map((customer) => ({
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    createdAt: customer.created_at,
    updatedAt: customer.updated_at,
    lastPurchaseAt: null as string | null,
  }));
  if (customers.length) {
    const { data: sales } = await supabase.from('retail_sales')
      .select('customer_id, created_at')
      .eq('organization_id', organizationId)
      .in('customer_id', customers.map((customer) => customer.id))
      .order('created_at', { ascending: false })
      .limit(1000);
    const lastPurchase = new Map<string, string>();
    for (const sale of sales || []) {
      if (sale.customer_id && !lastPurchase.has(sale.customer_id)) lastPurchase.set(sale.customer_id, sale.created_at);
    }
    for (const customer of customers) customer.lastPurchaseAt = lastPurchase.get(customer.id) || null;
  }
  return { success: true, data: customers };
}

export async function getInventoryCatalogAction(
  organizationId: string,
  branchId: string
): Promise<RetailActionResult<Array<{
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  selling_price: number;
  cost_price?: number;
  category_name?: string;
  expiry_date?: string | null;
  created_at?: string | null;
  quantity: number;
}>>> {
  const { supabase, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  const { data: catalogData, error } = await supabase.rpc('get_branch_pos_catalog', {
    p_organization_id: organizationId,
    p_branch_id: branchId,
  });
  if (error) return { success: false, error: 'Inventory catalog could not be loaded.' };

  const rows = Array.isArray(catalogData) ? catalogData : [];
  return {
    success: true,
    data: rows.map((p: any) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      barcode: p.barcode ?? null,
      selling_price: Number(p.selling_price),
      cost_price: p.cost_price != null ? Number(p.cost_price) : undefined,
      category_name: p.category_name ?? undefined,
      expiry_date: p.expiry_date ?? null,
      created_at: p.created_at ?? null,
      quantity: Number(p.quantity ?? 0),
    })),
  };
}

export async function getInventoryCatalogDeltaAction(
  organizationId: string,
  branchId: string,
  sinceIso: string
): Promise<RetailActionResult<{
  updatedProducts: Array<{
    id: string;
    name: string;
    sku: string;
    barcode: string | null;
    selling_price: number;
    cost_price?: number;
    category_name?: string;
    expiry_date?: string | null;
    created_at?: string | null;
    quantity: number;
  }>;
  removedIds: string[];
  balanceUpdates: Array<{ product_id: string; quantity: number }>;
  syncedAt: string;
}>> {
  const { supabase, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  const syncedAt = new Date().toISOString();
  const [{ data: changedProducts, error: pErr }, { data: changedBalances, error: bErr }] = await Promise.all([
    supabase
      .from('products')
      .select('id, name, sku, barcode, selling_price, cost_price, category_name, expiry_date, created_at, is_active')
      .eq('organization_id', organizationId)
      .gt('updated_at', sinceIso)
      .limit(500),
    supabase
      .from('inventory_balances')
      .select('product_id, quantity')
      .eq('organization_id', organizationId)
      .eq('branch_id', branchId)
      .gt('updated_at', sinceIso)
      .limit(500),
  ]);

  if (pErr || bErr) return { success: false, error: 'Delta sync failed.' };

  const activeChanged = (changedProducts || []).filter((p: any) => p.is_active !== false);
  const removedIds = (changedProducts || []).filter((p: any) => p.is_active === false).map((p: any) => p.id as string);

  let balanceMap = new Map<string, number>();
  for (const b of changedBalances || []) {
    balanceMap.set(b.product_id, Number(b.quantity ?? 0));
  }
  if (activeChanged.length > 0) {
    const missingBalIds = activeChanged.map((p: any) => p.id).filter((id: string) => !balanceMap.has(id));
    if (missingBalIds.length > 0) {
      const { data: extraBals } = await supabase
        .from('inventory_balances')
        .select('product_id, quantity')
        .eq('organization_id', organizationId)
        .eq('branch_id', branchId)
        .in('product_id', missingBalIds);
      for (const b of extraBals || []) {
        balanceMap.set(b.product_id, Number(b.quantity ?? 0));
      }
    }
  }

  return {
    success: true,
    data: {
      updatedProducts: activeChanged.map((p: any) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        barcode: p.barcode ?? null,
        selling_price: Number(p.selling_price),
        cost_price: p.cost_price != null ? Number(p.cost_price) : undefined,
        category_name: p.category_name ?? undefined,
        expiry_date: p.expiry_date ?? null,
        created_at: p.created_at ?? null,
        quantity: balanceMap.get(p.id) ?? 0,
      })),
      removedIds,
      balanceUpdates: (changedBalances || []).map((b: any) => ({
        product_id: b.product_id,
        quantity: Number(b.quantity ?? 0),
      })),
      syncedAt,
    },
  };
}

export async function getCustomersFingerprintAction(organizationId: string): Promise<RetailActionResult<string>> {
  const { supabase, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  const [{ count }, { data: latestCustomer }, { data: latestSale }] = await Promise.all([
    supabase.from('customers').select('id', { count: 'exact', head: true }).eq('organization_id', organizationId),
    supabase.from('customers').select('updated_at').eq('organization_id', organizationId).order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('retail_sales').select('created_at').eq('organization_id', organizationId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);

  return {
    success: true,
    data: `${count ?? 0}:${latestCustomer?.updated_at ?? ''}:${latestSale?.created_at ?? ''}`,
  };
}

export async function upsertRetailCustomerAction(rawInput: unknown): Promise<RetailActionResult<RetailCustomer>> {
  const previewBlock = previewMutationBlocked('customer');
  if (previewBlock) return { success: false, error: previewBlock.error };
  const parsed = UpsertRetailCustomerSchema.safeParse(rawInput);
  if (!parsed.success) return { success: false, error: 'Check the customer name.', fieldErrors: parsed.error.flatten().fieldErrors };
  const { organizationId, customerId, name, phone } = parsed.data;
  const { supabase, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  const { data, error } = await supabase.rpc('upsert_retail_customer', {
    p_organization_id: organizationId,
    p_customer_id: customerId || null,
    p_name: toTitleCase(name),
    p_phone: phone,
  });
  if (error || !data) return { success: false, error: 'The customer could not be saved. Check your customer permissions and try again.' };
  await revalidateRetailPaths(supabase, organizationId);
  const saved = data as { id: string; name: string; phone: string; createdAt: string; updatedAt: string };
  return { success: true, data: { ...saved, lastPurchaseAt: null } };
}

export async function adjustInventoryAction(rawInput: unknown): Promise<RetailActionResult<{ quantity: number }>> {
  const previewBlock = previewMutationBlocked();
  if (previewBlock) return { success: false, error: previewBlock.error };
  const parsed = AdjustInventorySchema.safeParse(rawInput);
  if (!parsed.success) return { success: false, error: 'Check the stock adjustment details.', fieldErrors: parsed.error.flatten().fieldErrors };
  const { organizationId, branchId, productId, quantityDelta, reason } = parsed.data;
  const { supabase, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  const { data, error } = await supabase.rpc('adjust_inventory', {
    p_organization_id: organizationId,
    p_branch_id: branchId,
    p_product_id: productId,
    p_quantity_delta: quantityDelta,
    p_reason: reason,
  });
  if (error || !data) return { success: false, error: error?.message || 'The stock adjustment could not be saved.' };
  await revalidateRetailPaths(supabase, organizationId);
  return { success: true, data: data as { quantity: number } };
}

export async function recordBulkOpeningStockAction(
  rawInput: unknown
): Promise<RetailActionResult<{ updatedCount: number }>> {
  const previewBlock = previewMutationBlocked();
  if (previewBlock) return { success: false, error: previewBlock.error };

  const parsed = BulkOpeningStockSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: 'Check the stocktake items and quantities.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { organizationId, branchId, items } = parsed.data;
  const { supabase, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  const payload = items.map((item) => ({
    product_id: item.productId,
    quantity: item.quantity,
  }));

  const { data, error } = await supabase.rpc('bulk_record_opening_stock', {
    p_organization_id: organizationId,
    p_branch_id: branchId,
    p_items: payload,
  });

  if (error || !data) {
    return {
      success: false,
      error: error?.message || 'The opening stocktake could not be saved.',
    };
  }

  const result = data as { success: boolean; updated_count: number };
  await revalidateRetailPaths(supabase, organizationId);

  return {
    success: true,
    data: { updatedCount: result.updated_count },
  };
}

async function revalidateRetailPaths(supabase: Awaited<ReturnType<typeof createClient>>, organizationId: string) {
  const { data: organization } = await supabase.from('organizations').select('slug').eq('id', organizationId).maybeSingle();
  if (organization?.slug) {
    revalidatePath(`/tenant/${organization.slug}/retail`);
    revalidatePath(`/w/${encodeURIComponent(organization.slug)}/retail`);
    revalidatePath(`/tenant/${organization.slug}/inventory`);
    revalidatePath(`/w/${encodeURIComponent(organization.slug)}/inventory`);
  }
}

export async function createCustomProductAction(rawInput: unknown): Promise<RetailActionResult<Record<string, unknown>>> {
  const parsed = CreateCustomProductSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: 'Check product details.', fieldErrors: parsed.error.flatten().fieldErrors };
  }
  const { organizationId, branchId, name, sellingPrice, costPrice, barcode, sku, categoryName, expiryDate, initialStock } = parsed.data;
  const { supabase, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  const { data, error } = await supabase.rpc('create_custom_product', {
    p_organization_id: organizationId,
    p_name: toTitleCase(name),
    p_selling_price: sellingPrice,
    p_cost_price: costPrice,
    p_barcode: barcode || null,
    p_sku: sku || null,
    p_category_name: categoryName ? toTitleCase(categoryName) : null,
    p_branch_id: branchId || null,
    p_initial_stock: initialStock,
    p_expiry_date: expiryDate || null,
  });

  if (error || !data) {
    return { success: false, error: error?.message || 'Product could not be created.' };
  }

  await revalidateRetailPaths(supabase, organizationId);
  return { success: true, data: data as Record<string, unknown> };
}

export async function updateCustomProductAction(rawInput: unknown): Promise<RetailActionResult<Record<string, unknown>>> {
  const extra = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Record<string, unknown> & {
    priceChangeReason?: 'typo' | 'price_change';
    addedQuantity?: number;
    newBatchExpiryDate?: string | null;
    branchId?: string | null;
  };
  const parsed = UpdateCustomProductSchema.safeParse({
    organizationId: extra.organizationId,
    productId: extra.productId,
    name: extra.name,
    sellingPrice: extra.sellingPrice,
    costPrice: extra.costPrice,
    barcode: extra.barcode,
    sku: extra.sku,
    categoryName: extra.categoryName,
    expiryDate: extra.expiryDate,
  });
  if (!parsed.success) {
    const flat = parsed.error.flatten();
    const firstErr = flat.formErrors[0] || Object.values(flat.fieldErrors).flat()[0];
    return {
      success: false,
      error: firstErr || 'Check product details.',
      fieldErrors: flat.fieldErrors,
    };
  }
  const { organizationId, productId, name, sellingPrice, costPrice, barcode, sku, categoryName, expiryDate } = parsed.data;
  const priceChangeReason =
    extra.priceChangeReason === 'typo' || extra.priceChangeReason === 'price_change'
      ? extra.priceChangeReason
      : undefined;
  const addedQuantity =
    typeof extra.addedQuantity === 'number' && Number.isFinite(extra.addedQuantity) && extra.addedQuantity > 0
      ? extra.addedQuantity
      : 0;
  const newBatchExpiryDate =
    typeof extra.newBatchExpiryDate === 'string' && extra.newBatchExpiryDate.trim()
      ? extra.newBatchExpiryDate.trim()
      : null;
  const branchId = typeof extra.branchId === 'string' && extra.branchId ? extra.branchId : null;

  const { supabase, user, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  let oldPrices: { selling_price: number; cost_price: number | null } | null = null;
  if (priceChangeReason) {
    const { data: prev } = await supabase
      .from('products')
      .select('selling_price, cost_price')
      .eq('id', productId)
      .eq('organization_id', organizationId)
      .maybeSingle();
    if (prev) {
      oldPrices = {
        selling_price: Number(prev.selling_price),
        cost_price: prev.cost_price != null ? Number(prev.cost_price) : null,
      };
    }
  }

  const { data, error } = await supabase.rpc('update_custom_product', {
    p_organization_id: organizationId,
    p_product_id: productId,
    p_name: toTitleCase(name),
    p_selling_price: sellingPrice,
    p_cost_price: costPrice ?? null,
    p_barcode: barcode || null,
    p_sku: sku || null,
    p_category_name: categoryName ? toTitleCase(categoryName) : null,
    p_expiry_date: expiryDate || null,
  });

  if (error || !data) {
    return { success: false, error: error?.message || 'Product could not be updated.' };
  }

  if (priceChangeReason && oldPrices) {
    await supabase.from('product_price_history').insert({
      organization_id: organizationId,
      product_id: productId,
      old_selling_price: oldPrices.selling_price,
      new_selling_price: sellingPrice,
      old_cost_price: oldPrices.cost_price,
      new_cost_price: costPrice ?? null,
      reason: priceChangeReason,
      added_quantity: priceChangeReason === 'price_change' ? addedQuantity : 0,
      new_expiry_date: priceChangeReason === 'price_change' ? newBatchExpiryDate : null,
      changed_by: user?.id ?? null,
    });
  }

  if (priceChangeReason === 'price_change' && addedQuantity > 0 && branchId) {
    await supabase.rpc('adjust_inventory', {
      p_organization_id: organizationId,
      p_branch_id: branchId,
      p_product_id: productId,
      p_quantity_delta: addedQuantity,
      p_reason: 'Price change new stock batch',
    });
  }

  await revalidateRetailPaths(supabase, organizationId);
  return { success: true, data: data as Record<string, unknown> };
}

export async function deactivateCustomProductAction(rawInput: unknown): Promise<RetailActionResult<{ success: boolean; productId: string }>> {
  const parsed = DeactivateCustomProductSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: 'Invalid product.' };
  }
  const { organizationId, productId } = parsed.data;
  const { supabase, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  const { data, error } = await supabase.rpc('deactivate_custom_product', {
    p_organization_id: organizationId,
    p_product_id: productId,
  });

  if (error || !data) {
    return { success: false, error: error?.message || 'Product could not be removed.' };
  }

  await revalidateRetailPaths(supabase, organizationId);
  return { success: true, data: data as { success: boolean; productId: string } };
}

export async function getCashierSalesMetricsAction(rawInput: unknown): Promise<RetailActionResult<{
  salesToday: number;
  grossSalesToday: number;
  salesYesterday: number;
  mySalesCountToday: number;
  totalSalesCount: number;
  currency: string;
}>> {
  const parsed = GetCashierSalesMetricsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: 'Invalid branch parameters.' };
  }
  const { organizationId, branchId } = parsed.data;
  const { supabase, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  const { data, error } = await supabase.rpc('get_cashier_sales_metrics', {
    p_organization_id: organizationId,
    p_branch_id: branchId,
  });

  if (error || !data) {
    return { success: false, error: error?.message || 'Could not load sales metrics.' };
  }

  return { success: true, data: data as any };
}


export type PriceHistoryEntry = {
  id: string;
  product_id: string;
  product_name: string;
  product_sku: string;
  old_selling_price: number;
  new_selling_price: number;
  old_cost_price: number | null;
  new_cost_price: number | null;
  reason: 'typo' | 'price_change';
  added_quantity: number;
  new_expiry_date: string | null;
  created_at: string;
};

export async function getPriceHistoryAction(
  organizationId: string
): Promise<RetailActionResult<PriceHistoryEntry[]>> {
  const { supabase, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  const { data, error } = await supabase
    .from('product_price_history')
    .select(
      'id, product_id, old_selling_price, new_selling_price, old_cost_price, new_cost_price, reason, added_quantity, new_expiry_date, created_at, products(name, sku)'
    )
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    return { success: false, error: error.message || 'Could not load price history.' };
  }

  const rows: PriceHistoryEntry[] = (data || []).map((row: any) => {
    const prod = Array.isArray(row.products) ? row.products[0] : row.products;
    return {
      id: row.id,
      product_id: row.product_id,
      product_name: prod?.name || 'Unknown Product',
      product_sku: prod?.sku || '—',
      old_selling_price: Number(row.old_selling_price),
      new_selling_price: Number(row.new_selling_price),
      old_cost_price: row.old_cost_price != null ? Number(row.old_cost_price) : null,
      new_cost_price: row.new_cost_price != null ? Number(row.new_cost_price) : null,
      reason: row.reason === 'price_change' ? 'price_change' : 'typo',
      added_quantity: Number(row.added_quantity || 0),
      new_expiry_date: row.new_expiry_date || null,
      created_at: row.created_at,
    };
  });

  return { success: true, data: rows };
}

export type CreditBillEntry = {
  id: string;
  receipt_number: string;
  customer_id: string | null;
  customer_name: string;
  customer_phone: string | null;
  total: number;
  paid_amount: number;
  balance_due: number;
  credit_due_date: string | null;
  created_at: string;
};

export type CreditPaymentEntry = {
  id: string;
  receipt_number: string;
  customer_name: string;
  customer_phone: string | null;
  amount: number;
  payment_method: string;
  balance_due: number;
  created_at: string;
};

export type CreditSummary = {
  totalOwed: number;
  totalCreditCustomers: number;
  totalUnpaidBills: number;
  openBills: CreditBillEntry[];
  recentPayments: CreditPaymentEntry[];
  loyaltyPointsByPhone: Record<string, number>;
};

export async function getCreditSummaryAction(
  organizationId: string
): Promise<RetailActionResult<CreditSummary>> {
  const { supabase, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  const { data, error } = await supabase
    .from('retail_sales')
    .select(
      'id, receipt_number, customer_id, total, paid_amount, balance_due, credit_due_date, status, created_at, customers(name, phone)'
    )
    .eq('organization_id', organizationId)
    .eq('payment_method', 'credit')
    .neq('status', 'voided')
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    return { success: false, error: error.message || 'Could not load credit summary.' };
  }

  const openBills: CreditBillEntry[] = [];
  const customerIds = new Set<string>();
  let totalOwed = 0;

  for (const row of (data || []) as any[]) {
    const total = Number(row.total || 0);
    const paid = Number(row.paid_amount || 0);
    const balance = row.balance_due != null ? Number(row.balance_due) : Math.max(0, total - paid);
    if (balance <= 0.009) continue;

    const cust = Array.isArray(row.customers) ? row.customers[0] : row.customers;
    if (row.customer_id) customerIds.add(row.customer_id);
    totalOwed += balance;

    openBills.push({
      id: row.id,
      receipt_number: row.receipt_number,
      customer_id: row.customer_id || null,
      customer_name: cust?.name || 'Walk-in',
      customer_phone: cust?.phone || null,
      total,
      paid_amount: paid,
      balance_due: balance,
      credit_due_date: row.credit_due_date || null,
      created_at: row.created_at,
    });
  }

  const { data: payRows } = await supabase
    .from('customer_credit_payments')
    .select(
      'id, amount, payment_method, created_at, retail_sales(receipt_number, balance_due), customers(name, phone)'
    )
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .limit(50);

  const recentPayments: CreditPaymentEntry[] = ((payRows || []) as any[]).map((p) => {
    const sale = Array.isArray(p.retail_sales) ? p.retail_sales[0] : p.retail_sales;
    const cust = Array.isArray(p.customers) ? p.customers[0] : p.customers;
    return {
      id: p.id,
      receipt_number: sale?.receipt_number || '—',
      customer_name: cust?.name || 'Walk-in',
      customer_phone: cust?.phone || null,
      amount: Number(p.amount || 0),
      payment_method: p.payment_method,
      balance_due: Number(sale?.balance_due || 0),
      created_at: p.created_at,
    };
  });

  const { data: loyaltyMap } = await supabase.rpc('get_cross_system_loyalty_points', {
    p_organization_id: organizationId,
  });

  const loyaltyPointsByPhone: Record<string, number> = {};
  if (loyaltyMap && typeof loyaltyMap === 'object') {
    for (const [phone, pts] of Object.entries(loyaltyMap as Record<string, unknown>)) {
      loyaltyPointsByPhone[phone] = Number(pts || 0);
    }
  }

  return {
    success: true,
    data: {
      totalOwed,
      totalCreditCustomers: customerIds.size,
      totalUnpaidBills: openBills.length,
      openBills,
      recentPayments,
      loyaltyPointsByPhone,
    },
  };
}

export async function recordCreditPaymentAction(input: {
  organizationId: string;
  saleId: string;
  customerId: string | null;
  amount: number;
  paymentMethod: 'cash' | 'card' | 'bank_transfer' | 'cheque';
}): Promise<RetailActionResult<{ balanceDue: number }>> {
  const { organizationId, saleId, customerId, amount, paymentMethod } = input;
  if (!['cash', 'card', 'bank_transfer', 'cheque'].includes(paymentMethod)) {
    return { success: false, error: 'Select a valid non-credit payment method.' };
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return { success: false, error: 'Enter a valid payment amount.' };
  }

  const { supabase, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  const { data, error } = await supabase.rpc('record_credit_payment', {
    p_organization_id: organizationId,
    p_sale_id: saleId,
    p_customer_id: customerId,
    p_amount: amount,
    p_payment_method: paymentMethod,
  });

  if (error) {
    return { success: false, error: error.message || 'Could not record payment.' };
  }

  await revalidateRetailPaths(supabase, organizationId);
  return {
    success: true,
    data: { balanceDue: Number((data as { balance_due?: number } | null)?.balance_due ?? 0) },
  };
}

export type CustomerBillEntry = {
  id: string;
  receipt_number: string;
  total: number;
  payment_method: string;
  status: string;
  created_at: string;
  receipt_token: string | null;
};

export async function getCustomerBillsAction(
  organizationId: string,
  customerId: string
): Promise<RetailActionResult<CustomerBillEntry[]>> {
  const { supabase, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  const { data, error } = await supabase.rpc('get_customer_bills', {
    p_organization_id: organizationId,
    p_customer_id: customerId,
  });

  if (error) {
    return { success: false, error: error.message || 'Could not load customer bills.' };
  }

  return {
    success: true,
    data: (Array.isArray(data) ? data : []).map((row: any) => ({
      id: row.id,
      receipt_number: row.receipt_number,
      total: Number(row.total || 0),
      payment_method: row.payment_method,
      status: row.status,
      created_at: row.created_at,
      receipt_token: row.receipt_token || null,
    })),
  };
}

export async function recordCashDropAction(input: {
  organizationId: string;
  branchId: string;
  reason: string;
  amount: number;
  note?: string;
}): Promise<RetailActionResult<{ id: string }>> {
  const { supabase, user, error: accessError } = await verifyActiveMember(input.organizationId);
  if (accessError) return { success: false, error: accessError };
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return { success: false, error: 'Enter a valid amount greater than zero.' };
  }
  const { data, error } = await supabase
    .from('cash_drops')
    .insert({
      organization_id: input.organizationId,
      branch_id: input.branchId,
      reason: input.reason || 'safe_drop',
      amount: Math.round(input.amount * 100) / 100,
      note: input.note?.trim() || null,
      recorded_by: user?.id || null,
    })
    .select('id')
    .single();
  if (error) {
    return { success: false, error: error.message || 'Could not record cash drop.' };
  }
  return { success: true, data: { id: data.id } };
}

export async function recordInternalExpenseAction(input: {
  organizationId: string;
  branchId: string;
  category: string;
  staffName?: string;
  note?: string;
  items: Array<{ product_id: string; quantity: number }>;
}): Promise<RetailActionResult<{ expenseId: string; totalCost: number }>> {
  const { supabase, error: accessError } = await verifyActiveMember(input.organizationId);
  if (accessError) return { success: false, error: accessError };

  const { data, error } = await supabase.rpc('record_internal_expense', {
    p_organization_id: input.organizationId,
    p_branch_id: input.branchId,
    p_category: input.category || 'staff_tea_meals',
    p_staff_name: input.staffName || null,
    p_note: input.note || null,
    p_items: input.items,
  });

  if (error) {
    return { success: false, error: error.message || 'Could not record staff expense.' };
  }
  const result = (data || {}) as { expense_id?: string; total_cost?: number };
  return {
    success: true,
    data: {
      expenseId: result.expense_id || '',
      totalCost: Number(result.total_cost || 0),
    },
  };
}

export async function recordManualReturnAction(input: {
  organizationId: string;
  branchId: string;
  productId: string;
  quantity: number;
  refundAmount: number;
  note?: string;
}): Promise<RetailActionResult<{ success: boolean }>> {
  const { organizationId, branchId, productId, quantity, refundAmount, note } = input;
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return { success: false, error: 'Enter a valid return quantity.' };
  }
  if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
    return { success: false, error: 'Enter a valid refund amount.' };
  }

  const { supabase, user, error: accessError } = await verifyActiveMember(organizationId);
  if (accessError) return { success: false, error: accessError };

  const { error: invErr } = await supabase.rpc('adjust_inventory', {
    p_organization_id: organizationId,
    p_branch_id: branchId,
    p_product_id: productId,
    p_quantity_delta: quantity,
    p_reason: note?.trim() || 'Manual customer return',
  });

  if (invErr) {
    return { success: false, error: invErr.message || 'Could not restock product.' };
  }

  const { error: saleErr } = await supabase.from('retail_sales').insert({
    organization_id: organizationId,
    branch_id: branchId,
    cashier_id: user?.id ?? null,
    receipt_number: `RET-${Date.now().toString().slice(-6)}`,
    subtotal: -Math.abs(refundAmount),
    tax_total: 0,
    total: -Math.abs(refundAmount),
    payment_method: 'cash',
    status: 'refunded',
    notes: note?.trim() || 'Manual customer return',
  });

  if (saleErr) {
    return { success: false, error: saleErr.message || 'Restocked, but could not log refund in sales.' };
  }

  await revalidateRetailPaths(supabase, organizationId);
  return { success: true, data: { success: true } };
}

export async function processRetailRefundAction(input: {
  organizationId: string;
  branchId: string;
  saleId: string;
  shiftId?: string | null;
  customerId?: string | null;
  refundMethod: 'cash' | 'store_credit';
  restock: boolean;
  reason?: string;
  authorizedBy?: string | null;
  items: Array<{ saleItemId: string; quantity: number }>;
}): Promise<
  RetailActionResult<{
    refundId: string;
    refundNumber: string;
    refundAmount: number;
    refundMethod: 'cash' | 'store_credit';
    loyaltyPointsReversed: number;
    newLoyaltyPoints: number;
    newStoreCreditBalance: number;
    saleStatus: string;
  }>
> {
  const previewBlock = previewMutationBlocked('sale');
  if (previewBlock) return { success: false, error: previewBlock.error };

  const { supabase, error: accessError } = await verifyActiveMember(input.organizationId);
  if (accessError) return { success: false, error: accessError };

  const { data, error } = await supabase.rpc('process_retail_refund', {
    p_organization_id: input.organizationId,
    p_branch_id: input.branchId,
    p_sale_id: input.saleId,
    p_shift_id: input.shiftId ?? null,
    p_customer_id: input.customerId ?? null,
    p_refund_method: input.refundMethod,
    p_restock: input.restock,
    p_reason: input.reason?.trim() || null,
    p_authorized_by: input.authorizedBy ?? null,
    p_items: input.items,
  });

  if (error) {
    return { success: false, error: error.message || 'Could not process refund.' };
  }

  return { success: true, data: data as any };
}
