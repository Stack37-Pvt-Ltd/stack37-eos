import type { Product } from '../components/tenant/retail-live-workspace';

export type CachedProductMeta = Omit<Product, 'quantity' | 'expiry_date'>;

type CatalogCachePayload = {
  updatedAt: string;
  items: CachedProductMeta[];
};

const CACHE_PREFIX = 'stack37_catalog_cache_v1';

function getCacheKey(organizationId: string, branchId: string | null): string {
  return `${CACHE_PREFIX}:${organizationId}:${branchId || 'hq'}`;
}

export function readCatalogCache(
  organizationId: string,
  branchId: string | null
): CachedProductMeta[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getCacheKey(organizationId, branchId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CatalogCachePayload;
    if (!Array.isArray(parsed?.items)) return null;
    return parsed.items;
  } catch {
    return null;
  }
}

export function writeCatalogCache(
  organizationId: string,
  branchId: string | null,
  products: Product[]
): void {
  if (typeof window === 'undefined' || !products.length) return;
  try {
    const items: CachedProductMeta[] = products.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      category_name: p.category_name,
      selling_price: p.selling_price,
      cost_price: p.cost_price,
      created_at: p.created_at,
    }));
    const payload: CatalogCachePayload = {
      updatedAt: new Date().toISOString(),
      items,
    };
    window.localStorage.setItem(
      getCacheKey(organizationId, branchId),
      JSON.stringify(payload)
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
