import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';

describe('Stackies v1.0 Core Migration & Security Guards', () => {
  let db: PGlite | undefined;
  afterEach(async () => {
    await db?.close();
    db = undefined;
  });

  const setupAndApply = async () => {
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

      CREATE TABLE public.profiles (
        id UUID PRIMARY KEY REFERENCES auth.users(id),
        email TEXT,
        full_name TEXT
      );

      CREATE TABLE public.organizations (
        id UUID PRIMARY KEY,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE
      );

      CREATE TABLE public.branches (
        id UUID PRIMARY KEY,
        organization_id UUID NOT NULL REFERENCES public.organizations(id),
        name TEXT NOT NULL
      );

      CREATE TABLE public.organization_members (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL REFERENCES public.organizations(id),
        user_id UUID NOT NULL REFERENCES auth.users(id),
        is_owner BOOLEAN NOT NULL DEFAULT false,
        status TEXT NOT NULL DEFAULT 'active'
      );

      CREATE TABLE public.customers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL REFERENCES public.organizations(id),
        name TEXT NOT NULL
      );

      CREATE TABLE public.sales (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        branch_id UUID NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE public.sale_tenders (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        sale_id UUID NOT NULL REFERENCES public.sales(id),
        method TEXT NOT NULL,
        amount NUMERIC(14,2) NOT NULL
      );

      CREATE TABLE private.audit_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID,
        user_id UUID,
        action TEXT NOT NULL,
        target_table TEXT,
        target_id UUID,
        metadata JSONB
      );

      CREATE FUNCTION private.has_permission(p_org UUID, p_perm TEXT)
      RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
        SELECT EXISTS (
          SELECT 1 FROM public.organization_members
          WHERE organization_id = p_org
            AND user_id = auth.uid()
            AND status = 'active'
        );
      $$;
    `);

    const sql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/20261201000001_stackies_v1_core.sql'),
      'utf8'
    );
    await database.exec(sql);
    return database;
  };

  it('enforces reserved stackies slugs, per-user accent theme, owner-only tax/credit settings, voucher carryover, and blind shift close', async () => {
    const database = await setupAndApply();
    const ownerId = '11111111-1111-1111-1111-111111111111';
    const staffId = '22222222-2222-2222-2222-222222222222';
    const orgId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    const branchId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    await database.exec(`
      INSERT INTO auth.users VALUES ('${ownerId}', 'owner@uksuper.lk'), ('${staffId}', 'cashier@uksuper.lk');
      INSERT INTO public.profiles (id, email, full_name) VALUES ('${ownerId}', 'owner@uksuper.lk', 'Nimal'), ('${staffId}', 'cashier@uksuper.lk', 'Kamal');
      INSERT INTO public.organizations (id, name, slug) VALUES ('${orgId}', 'UK Super', 'uk-super');
      INSERT INTO public.branches (id, organization_id, name) VALUES ('${branchId}', '${orgId}', 'HQ');
      INSERT INTO public.organization_members (organization_id, user_id, is_owner, status)
        VALUES ('${orgId}', '${ownerId}', true, 'active'), ('${orgId}', '${staffId}', false, 'active');
    `);

    // 1. Reserved 'stackies' slug rejected
    await expect(
      database.exec(`INSERT INTO public.organizations (id, name, slug) VALUES ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'Fake', 'stackies')`)
    ).rejects.toThrow();

    // 2. Per-user UI accent update
    await database.exec(`SELECT set_config('request.jwt.claim.sub', '${ownerId}', false);`);
    const accentRes = await database.query<{ update_user_ui_accent: string }>(
      `SELECT public.update_user_ui_accent('green')`
    );
    expect(accentRes.rows[0]?.update_user_ui_accent).toBe('green');

    // 3. Non-owner blocked from changing organization tax/credit settings
    await database.exec(`SELECT set_config('request.jwt.claim.sub', '${staffId}', false);`);
    await expect(
      database.query(`SELECT public.update_stackies_org_settings('${orgId}', true, false, true, true, 3, 2.2, NULL, 300, '0112448800', '{}'::jsonb)`)
    ).rejects.toThrow(/Primary Owner/i);

    // Owner succeeds with independent VAT ON, SSCL OFF
    await database.exec(`SELECT set_config('request.jwt.claim.sub', '${ownerId}', false);`);
    await database.query(`SELECT public.update_stackies_org_settings('${orgId}', true, false, true, true, 3, 2.2, NULL, 300, '0112448800', '{}'::jsonb)`);
    const orgCheck = await database.query<{ vat_registered: boolean; sscl_registered: boolean }>(
      `SELECT vat_registered, sscl_registered FROM public.organizations WHERE id = '${orgId}'`
    );
    expect(orgCheck.rows[0]).toEqual({ vat_registered: true, sscl_registered: false });

    // 4. Gift voucher partial balance carryover
    await database.exec(`
      INSERT INTO public.gift_vouchers (organization_id, code, initial_amount, remaining_amount, created_by)
      VALUES ('${orgId}', 'GV-2026-100', 5000.00, 5000.00, '${ownerId}');
    `);
    const redeemRes = await database.query<{ redeem_gift_voucher: { appliedAmount: number; remainingAmount: number } }>(
      `SELECT public.redeem_gift_voucher('${orgId}', 'gv-2026-100', 3200.00)`
    );
    expect(redeemRes.rows[0]?.redeem_gift_voucher.appliedAmount).toBe(3200);
    expect(redeemRes.rows[0]?.redeem_gift_voucher.remainingAmount).toBe(1800);

    // 5. Blind Shift Cash Count calculates expected & variance accurately
    const shiftOpen = await database.query<{ open_pos_shift: string }>(
      `SELECT public.open_pos_shift('${orgId}', '${branchId}', 10000.00)`
    );
    const shiftId = shiftOpen.rows[0]?.open_pos_shift;
    await database.exec(`
      INSERT INTO public.sales (id, organization_id, branch_id) VALUES ('dddddddd-dddd-dddd-dddd-dddddddddddd', '${orgId}', '${branchId}');
      INSERT INTO public.sale_tenders (sale_id, method, amount) VALUES ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'cash', 4500.00);
    `);
    const shiftClose = await database.query<{ close_pos_shift_blind: { expectedCash: number; countedCash: number; variance: number } }>(
      `SELECT public.close_pos_shift_blind('${shiftId}', 14450.00)`
    );
    expect(shiftClose.rows[0]?.close_pos_shift_blind).toMatchObject({
      expectedCash: 14500,
      countedCash: 14450,
      variance: -50,
    });
  }, 30000);
});
