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

export interface DexieSetting {
  id: string; // `${organization_id}:${branch_id || 'org'}`
  organization_id: string;
  branch_id: string | null;
  data: Record<string, unknown>;
  updated_at: string;
}

export interface DexieSyncCursor {
  id: string; // `${resource}:${organization_id}:${branch_id || 'all'}`
  resource: string;
  organization_id: string;
  branch_id: string | null;
  last_synced_at: string;
}

export interface DexieOfflineQueueItem {
  id: string;
  organization_id: string;
  branch_id: string | null;
  action: string;
  payload: Record<string, unknown>;
  created_at: string;
  attempts: number;
}

class StackiesDexie extends Dexie {
  products!: Table<DexieProduct, string>;
  inventory_balances!: Table<DexieInventoryBalance, string>;
  customers!: Table<DexieCustomer, string>;
  recent_sales!: Table<DexieRecentSale, string>;
  settings!: Table<DexieSetting, string>;
  sync_cursors!: Table<DexieSyncCursor, string>;
  offline_queue!: Table<DexieOfflineQueueItem, string>;

  constructor() {
    super('stackies_eos_db');
    this.version(1).stores({
      products: 'id, organization_id, sku, barcode, category, updated_at',
      inventory_balances: 'id, organization_id, branch_id, product_id, updated_at',
      customers: 'id, organization_id, phone, name, updated_at',
      recent_sales: 'id, organization_id, receipt_number, created_at, status',
    });
    this.version(2).stores({
      products: 'id, organization_id, sku, barcode, category, updated_at',
      inventory_balances: 'id, organization_id, branch_id, product_id, updated_at',
      customers: 'id, organization_id, phone, name, updated_at',
      recent_sales: 'id, organization_id, receipt_number, created_at, status',
      settings: 'id, organization_id, branch_id, updated_at',
      sync_cursors: 'id, resource, organization_id, branch_id, last_synced_at',
      offline_queue: 'id, organization_id, branch_id, action, created_at',
    });
  }
}

export const stackiesDb = typeof window !== 'undefined' ? new StackiesDexie() : (null as unknown as StackiesDexie);
