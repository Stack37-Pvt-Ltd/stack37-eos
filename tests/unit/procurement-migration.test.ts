import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';

describe('Procurement & Stock Transfers Migration', () => {
  let db: PGlite | undefined;
  afterEach(async () => {
    await db?.close();
    db = undefined;
  });

  it('creates supplier, purchase order, and receives GRN atomically into branch inventory', async () => {
    const database = new PGlite();
    db = database;

    await database.exec(`
      CREATE SCHEMA auth;
      CREATE SCHEMA private;
      CREATE ROLE anon;
      CREATE ROLE authenticated;

      CREATE TABLE auth.users (id UUID PRIMARY KEY, email TEXT);
      CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::UUID;
      $$;

      CREATE TABLE public.organizations (id UUID PRIMARY KEY, name TEXT NOT NULL);
      CREATE TABLE public.branches (id UUID PRIMARY KEY, organization_id UUID NOT NULL, name TEXT NOT NULL);
      CREATE TABLE public.organization_members (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        user_id UUID NOT NULL,
        status TEXT NOT NULL DEFAULT 'active'
      );
      CREATE TABLE public.products (id UUID PRIMARY KEY, organization_id UUID NOT NULL, name TEXT NOT NULL);
      CREATE TABLE public.inventory_balances (
        organization_id UUID NOT NULL,
        branch_id UUID NOT NULL,
        product_id UUID NOT NULL,
        quantity NUMERIC(14,3) NOT NULL DEFAULT 0,
        PRIMARY KEY (organization_id, branch_id, product_id)
      );
      CREATE FUNCTION private.has_permission(p_org UUID, p_perm TEXT)
      RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
        SELECT EXISTS (
          SELECT 1 FROM public.organization_members
          WHERE organization_id = p_org AND user_id = auth.uid() AND status = 'active'
        );
      $$;
    `);

    const sql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/20261202000001_procurement_and_transfers.sql'),
      'utf8'
    );
    await database.exec(sql);

    const userId = '11111111-1111-1111-1111-111111111111';
    const orgId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    const branchId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    const productId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

    await database.exec(`
      INSERT INTO auth.users VALUES ('${userId}', 'owner@uksuper.lk');
      INSERT INTO public.organizations VALUES ('${orgId}', 'UK Super');
      INSERT INTO public.branches VALUES ('${branchId}', '${orgId}', 'HQ');
      INSERT INTO public.organization_members (organization_id, user_id, status) VALUES ('${orgId}', '${userId}', 'active');
      INSERT INTO public.products VALUES ('${productId}', '${orgId}', 'Anchor Butter 200g');
      SELECT set_config('request.jwt.claim.sub', '${userId}', false);
    `);

    const supRes = await database.query<{ upsert_supplier: string }>(
      `SELECT public.upsert_supplier('${orgId}', NULL, 'Ceylon Dairy', '0112448800', 'sales@dairy.lk')`
    );
    const supplierId = supRes.rows[0].upsert_supplier;

    const poRes = await database.query<{ create_purchase_order: { purchaseOrderId: string; totalAmount: number } }>(
      `SELECT public.create_purchase_order('${orgId}', '${branchId}', '${supplierId}', 'Weekly restock', '[{"productId":"${productId}","quantity":50,"unitCost":680}]'::jsonb)`
    );
    expect(poRes.rows[0].create_purchase_order.totalAmount).toBe(34000);

    const grnRes = await database.query<{ receive_purchase_order_grn: { status: string } }>(
      `SELECT public.receive_purchase_order_grn('${orgId}', '${poRes.rows[0].create_purchase_order.purchaseOrderId}')`
    );
    expect(grnRes.rows[0].receive_purchase_order_grn.status).toBe('RECEIVED');

    const stockRes = await database.query<{ quantity: string }>(
      `SELECT quantity FROM public.inventory_balances WHERE organization_id = '${orgId}' AND branch_id = '${branchId}' AND product_id = '${productId}'`
    );
    expect(Number(stockRes.rows[0].quantity)).toBe(50);
  }, 30000);
});
