import Dexie, { type Table } from 'dexie';

export interface DexieProduct {
  id: string;
  organization_id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  category: string | null;
  selling_price: number;
  cost_price?: number | null;
  updated_at?: string;
}

export interface DexieInventoryBalance {
  id: string; // `${branch_id}:${product_id}`
  organization_id: string;
  branch_id: string;
  product_id: string;
  quantity: number;
  updated_at: string;
}

export interface DexieCustomer {
  id: string;
  organization_id: string;
  name: string;
  phone: string | null;
  loyalty_points: number;
  store_credit_balance: number;
  updated_at?: string;
}

export interface DexieRecentSale {
  id: string;
  organization_id: string;
  receipt_number: string;
  total: number;
  status: string;
  payment_method: string;
  customer_id: string | null;
  customer_name: string | null;
  created_at: string;
}

class StackiesDexie extends Dexie {
  products!: Table<DexieProduct, string>;
  inventory_balances!: Table<DexieInventoryBalance, string>;
  customers!: Table<DexieCustomer, string>;
  recent_sales!: Table<DexieRecentSale, string>;

  constructor() {
    super('stackies_eos_db');
    this.version(1).stores({
      products: 'id, organization_id, sku, barcode, category, updated_at',
      inventory_balances: 'id, organization_id, branch_id, product_id, updated_at',
      customers: 'id, organization_id, phone, name, updated_at',
      recent_sales: 'id, organization_id, receipt_number, created_at, status',
    });
  }
}

export const stackiesDb = typeof window !== 'undefined' ? new StackiesDexie() : (null as unknown as StackiesDexie);
