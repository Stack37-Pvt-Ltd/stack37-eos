'use client';

import * as React from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '../supabase/client';
import { stackiesDb } from '../db/dexie';

const activeChannels = new Map<string, RealtimeChannel>();

export type OrgSyncEvent =
  | { type: 'stock:updated'; productIds: string[] }
  | { type: 'customer:updated'; customerId: string }
  | { type: 'sale:changed'; saleId: string };

/**
 * Broadcasts a tiny delta signal to all other open devices/tabs in the same organization.
 */
export async function broadcastOrgSync(organizationId: string, event: OrgSyncEvent): Promise<void> {
  if (typeof window === 'undefined' || !organizationId) return;
  try {
    const existing = activeChannels.get(organizationId);
    if (existing) {
      await existing.send({
        type: 'broadcast',
        event: event.type,
        payload: event,
      });
      return;
    }
    const supabase = createClient();
    const channel = supabase.channel(`org:${organizationId}`);
    await new Promise<void>((resolve) => {
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') resolve();
      });
    });
    await channel.send({
      type: 'broadcast',
      event: event.type,
      payload: event,
    });
    void supabase.removeChannel(channel);
  } catch {
    // Non-fatal: fallback delta sync on focus/mount will catch up
  }
}

/**
 * Subscribes to the organization's Supabase Realtime Broadcast channel and
 * upserts only the changed rows into Dexie.js.
 */
export function useOrgRealtimeSync(
  organizationId: string,
  branchId?: string | null,
  onSaleChanged?: () => void,
  callbacks?: { onStockUpdated?: () => void; onCustomerUpdated?: () => void }
) {
  React.useEffect(() => {
    if (!organizationId || typeof window === 'undefined' || !stackiesDb) return;
    const supabase = createClient();
    const channel = supabase.channel(`org:${organizationId}`);

    channel
      .on('broadcast', { event: 'stock:updated' }, async ({ payload }) => {
        const productIds: string[] = Array.isArray(payload?.productIds) ? payload.productIds : [];
        if (!branchId || productIds.length === 0) return;
        const { data } = await supabase
          .from('inventory_balances')
          .select('product_id, quantity, updated_at')
          .eq('branch_id', branchId)
          .in('product_id', productIds);
        if (!data?.length) return;
        await stackiesDb.inventory_balances.bulkPut(
          data.map((r: any) => ({
            id: `${branchId}:${r.product_id}`,
            organization_id: organizationId,
            branch_id: branchId,
            product_id: String(r.product_id),
            quantity: Number(r.quantity || 0),
            updated_at: String(r.updated_at || new Date().toISOString()),
          }))
        );
        callbacks?.onStockUpdated?.();
      })
      .on('broadcast', { event: 'customer:updated' }, async ({ payload }) => {
        const customerId = payload?.customerId;
        if (!customerId) return;
        const { data } = await supabase
          .from('customers')
          .select('id, organization_id, name, phone, loyalty_points, store_credit_balance, updated_at')
          .eq('id', customerId)
          .maybeSingle();
        if (!data) return;
        await stackiesDb.customers.put({
          id: data.id,
          organization_id: data.organization_id,
          name: data.name,
          phone: data.phone || null,
          loyalty_points: Number(data.loyalty_points || 0),
          store_credit_balance: Number((data as any).store_credit_balance || 0),
          updated_at: data.updated_at || new Date().toISOString(),
        });
        callbacks?.onCustomerUpdated?.();
      })
      .on('broadcast', { event: 'sale:changed' }, async ({ payload }) => {
        const saleId = payload?.saleId;
        if (!saleId) return;
        const { data } = await supabase
          .from('retail_sales')
          .select('id, organization_id, receipt_number, total, status, payment_method, customer_id, created_at, customers(name)')
          .eq('id', saleId)
          .maybeSingle();
        if (!data) return;
        const cust = Array.isArray((data as any).customers) ? (data as any).customers[0] : (data as any).customers;
        await stackiesDb.recent_sales.put({
          id: data.id,
          organization_id: data.organization_id,
          receipt_number: data.receipt_number,
          total: Number(data.total || 0),
          status: data.status || 'completed',
          payment_method: data.payment_method || 'cash',
          customer_id: data.customer_id || null,
          customer_name: cust?.name || null,
          created_at: data.created_at,
        });
        onSaleChanged?.();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          activeChannels.set(organizationId, channel);
        }
      });

    return () => {
      if (activeChannels.get(organizationId) === channel) {
        activeChannels.delete(organizationId);
      }
      void supabase.removeChannel(channel);
    };
  }, [organizationId, branchId]);
}
