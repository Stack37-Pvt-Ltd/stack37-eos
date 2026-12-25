'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Minus,
  Edit2,
  Search,
  Package,
  ShoppingBag,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  X,
} from 'lucide-react';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { RetailPointOfSale } from './retail-point-of-sale';
import { idbGet, idbSet } from '../../lib/cache/idb-cache';
import { useLiveQuery } from 'dexie-react-hooks';
import { stackiesDb } from '../../lib/db/dexie';
import { useOrgRealtimeSync } from '../../lib/realtime/org-sync';
import { createClient } from '../../lib/supabase/client';
import { getBillSettings } from '../../lib/hardware/bill-settings';
import { getInventoryCatalogAction, getInventoryCatalogDeltaAction } from '../../lib/actions/retail';
import { writeCatalogCache } from '../../lib/retail-catalog-cache';
import { lookupBarcodeDetails } from '../../lib/barcode-lookup';
import {
  adjustInventoryAction,
  recordBulkOpeningStockAction,
  createCustomProductAction,
  updateCustomProductAction,
  deactivateCustomProductAction,
  getPriceHistoryAction,
  type PriceHistoryEntry,
} from '../../lib/actions/retail';

type Branch = { id: string; name: string };
export type Product = {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  category_name?: string | null;
  selling_price: number;
  cost_price?: number;
  quantity: number;
  expiry_date?: string | null;
  created_at?: string | null;
};
type Dashboard = {
  salesToday: number;
  grossSalesToday: number;
  itemsSoldToday: number;
  activeProducts: number;
  lowStockProducts: number;
  pendingDraftReviews: number;
  currency: string;
};

type WorkstationTab = 'pos' | 'inventory';

export function RetailLiveWorkspace({
  organizationId,
  organizationSlug,
  organizationName,
  branchId,
  branches,
  products: initialProducts,
  dashboard,
  initialRecentBills = [],
  isOwner = false,
  inventoryPermission = true,
  salesPermission = true,
  customerReadPermission = true,
  customerManagePermission = true,
  customerWritesEnabled = true,
  uberCommissionRate = null,
  pickmeCommissionRate = null,
  loadError,
  initialTab = 'pos',
  hideTabSwitcher = false,
}: {
  organizationId: string;
  organizationSlug: string;
  organizationName: string;
  branchId: string | null;
  branches: Branch[];
  products: Product[];
  dashboard: Dashboard | null;
  initialRecentBills?: Array<{ id: string; receipt_number: string; created_at: string; total: number; customer_name: string | null; payment_method?: string | null }>;
  isOwner?: boolean;
  inventoryPermission?: boolean;
  salesPermission?: boolean;
  loadError?: string;
  customerReadPermission?: boolean;
  customerManagePermission?: boolean;
  customerWritesEnabled?: boolean;
  uberCommissionRate?: number | null;
  pickmeCommissionRate?: number | null;
  initialTab?: WorkstationTab;
  hideTabSwitcher?: boolean;
}) {
  const router = useRouter();
  const mountedAtRef = React.useRef(Date.now());
  const [products, setProducts] = React.useState<Product[]>(initialProducts);
  React.useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);
  const stockSyncDebounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  useOrgRealtimeSync(organizationId, branchId, undefined, {
    onStockUpdated: () => {
      if (!branchId) return;
      if (stockSyncDebounceRef.current) clearTimeout(stockSyncDebounceRef.current);
      stockSyncDebounceRef.current = setTimeout(() => {
        void getInventoryCatalogAction(organizationId, branchId).then((res) => {
          if (res.success && res.data) {
            setProducts(res.data);
            void idbSet(`catalog:${organizationId}:${branchId}`, res.data);
          }
        });
      }, 500);
    },
  });
  React.useEffect(() => {
    return () => {
      if (stockSyncDebounceRef.current) clearTimeout(stockSyncDebounceRef.current);
    };
  }, []);
  const liveBalances = useLiveQuery(
    () =>
      branchId && stackiesDb
        ? stackiesDb.inventory_balances.where('branch_id').equals(branchId).toArray()
        : [],
    [branchId]
  );

  React.useEffect(() => {
    if (!liveBalances || liveBalances.length === 0) return;
    const qtyById = new Map<string, number>();
    for (const b of liveBalances) {
      const updatedMs = Date.parse(b.updated_at || '');
      if (!Number.isNaN(updatedMs) && updatedMs >= mountedAtRef.current - 2000) {
        qtyById.set(b.product_id, b.quantity);
      }
    }
    if (qtyById.size === 0) return;
    setProducts((prev) =>
      prev.map((p) => (qtyById.has(p.id) ? { ...p, stock_quantity: qtyById.get(p.id)! } : p))
    );
  }, [liveBalances]);

  React.useEffect(() => {
    if (!branchId) return;
    const syncKey = `stack37:stock_sync:${branchId}`;
    const syncDeltaStock = async () => {
      try {
        const since =
          window.localStorage.getItem(syncKey) ||
          new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const supabase = createClient();
        const { data } = await supabase
          .from('inventory_balances')
          .select('product_id, quantity, updated_at')
          .eq('branch_id', branchId)
          .gt('updated_at', since)
          .limit(200);
        if (!data || data.length === 0) return;
        let maxUpdated = since;
        const qtyById = new Map<string, number>();
        for (const r of data as any[]) {
          qtyById.set(String(r.product_id), Number(r.quantity || 0));
          if (r.updated_at && String(r.updated_at) > maxUpdated) {
            maxUpdated = String(r.updated_at);
          }
        }
        window.localStorage.setItem(syncKey, maxUpdated);
        setProducts((prev) =>
          prev.map((p) => (qtyById.has(p.id) ? { ...p, stock_quantity: qtyById.get(p.id)! } : p))
        );
      } catch {}
    };
    const timer = setTimeout(() => void syncDeltaStock(), 350);
    const onFocus = () => void syncDeltaStock();
    window.addEventListener('focus', onFocus);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [branchId]);
  const syncCatalogDelta = React.useCallback(async (baseList?: Product[]) => {
    if (!branchId) return;
    const key = `catalog:${organizationId}:${branchId}`;
    const syncKey = `catalog_sync:${organizationId}:${branchId}`;
    const lastSynced = (await idbGet<string>(syncKey)) || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const res = await getInventoryCatalogDeltaAction(organizationId, branchId, lastSynced);
    if (!res.success || !res.data) return;
    const { updatedProducts, removedIds, balanceUpdates, syncedAt } = res.data;
    if (updatedProducts.length === 0 && removedIds.length === 0 && balanceUpdates.length === 0) {
      await idbSet(syncKey, syncedAt);
      return;
    }
    const removedSet = new Set(removedIds);
    const updatedMap = new Map(updatedProducts.map((p) => [p.id, p]));
    const balMap = new Map(balanceUpdates.map((b) => [b.product_id, b.quantity]));

    setProducts((prev) => {
      const source = baseList && baseList.length > 0 ? baseList : prev;
      const merged: Product[] = [];
      const seen = new Set<string>();
      for (const item of source) {
        if (removedSet.has(item.id)) continue;
        seen.add(item.id);
        const upd = updatedMap.get(item.id);
        if (upd) {
          merged.push(upd);
        } else if (balMap.has(item.id)) {
          merged.push({ ...item, quantity: balMap.get(item.id)! });
        } else {
          merged.push(item);
        }
      }
      for (const upd of updatedProducts) {
        if (!seen.has(upd.id)) merged.unshift(upd);
      }
      void idbSet(key, merged);
      return merged;
    });
    await idbSet(syncKey, syncedAt);
  }, [organizationId, branchId]);

  React.useEffect(() => {
    const key = `catalog:${organizationId}:${branchId || 'default'}`;
    const syncKey = `catalog_sync:${organizationId}:${branchId || 'default'}`;
    if (products.length > 0) {
      void idbSet(key, products);
    } else {
      void idbGet<Product[]>(key).then(async (cached) => {
        if (cached && cached.length > 0) {
          setProducts(cached);
        }
        if (branchId) {
          const res = await getInventoryCatalogAction(organizationId, branchId);
          if (res.success && res.data) {
            setProducts(res.data);
            void idbSet(key, res.data);
            void idbSet(syncKey, new Date().toISOString());
          }
        }
      });
    }
  }, [products, organizationId, branchId, syncCatalogDelta]);

  const lastDeltaFocusAtRef = React.useRef<number>(0);
  const catalogChannelRef = React.useRef<ReturnType<ReturnType<typeof createClient>['channel']> | null>(null);

  const broadcastCatalogEvent = React.useCallback(
    (payload: { type: 'upsert'; product: Product } | { type: 'stock'; productId: string; quantity: number } | { type: 'remove'; productId: string }) => {
      if (!catalogChannelRef.current) return;
      void catalogChannelRef.current.send({
        type: 'broadcast',
        event: 'catalog_update',
        payload,
      });
    },
    []
  );

  React.useEffect(() => {
    if (!branchId) return;
    const sb = createClient();
    const channel = sb.channel(`catalog_${organizationId}_${branchId}`);
    channel
      .on('broadcast', { event: 'catalog_update' }, ({ payload }) => {
        const msg = payload as
          | { type: 'upsert'; product: Product }
          | { type: 'stock'; productId: string; quantity: number }
          | { type: 'remove'; productId: string };
        const key = `catalog:${organizationId}:${branchId}`;
        setProducts((prev) => {
          let next = prev;
          if (msg.type === 'upsert' && msg.product) {
            const exists = prev.some((p) => p.id === msg.product.id);
            next = exists
              ? prev.map((p) => (p.id === msg.product.id ? msg.product : p))
              : [msg.product, ...prev];
          } else if (msg.type === 'stock') {
            next = prev.map((p) => (p.id === msg.productId ? { ...p, quantity: msg.quantity } : p));
          } else if (msg.type === 'remove') {
            next = prev.filter((p) => p.id !== msg.productId);
          }
          void idbSet(key, next);
          return next;
        });
      })
      .subscribe();
    catalogChannelRef.current = channel;
    return () => {
      void sb.removeChannel(channel);
      catalogChannelRef.current = null;
    };
  }, [organizationId, branchId]);

  React.useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        // Safety-net delta sync every 10 minutes; live changes arrive in <200ms via Realtime broadcast
        if (now - lastDeltaFocusAtRef.current < 10 * 60_000) return;
        lastDeltaFocusAtRef.current = now;
        void syncCatalogDelta();
      }
    };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [syncCatalogDelta]);
  React.useEffect(() => {
    if (initialProducts.length > 0) {
      setProducts(initialProducts);
    }
  }, [initialProducts]);
  const [activeTab, setActiveTab] = React.useState<WorkstationTab>(initialTab);
  const [notice, setNotice] = React.useState<{ kind: 'success' | 'error'; message: string } | null>(
    null
  );

  // Modal States
  const [addStockTarget, setAddStockTarget] = React.useState<Product | null>(null);
  const [addStockOpen, setAddStockOpen] = React.useState(false);

  const [stockRemovalTarget, setStockRemovalTarget] = React.useState<Product | null>(null);
  const [stockRemovalOpen, setStockRemovalOpen] = React.useState(false);

  const [addProductOpen, setAddProductOpen] = React.useState(false);
  const [prefillBarcode, setPrefillBarcode] = React.useState('');

  // Auto-reload stale tabs when a new deployment goes live and no modal is open
  const initialVersionRef = React.useRef<string | null>(null);
  const [updateAvailable, setUpdateAvailable] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    const checkVersion = async () => {
      try {
        const res = await fetch('/api/version', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { version?: string };
        if (!active || !data.version) return;
        if (!initialVersionRef.current) {
          initialVersionRef.current = data.version;
        } else if (data.version !== initialVersionRef.current) {
          setUpdateAvailable(true);
        }
      } catch {
        // Ignore transient network errors
      }
    };

    void checkVersion();
    const interval = window.setInterval(checkVersion, 3 * 60 * 1000);
    const onFocus = () => {
      if (document.visibilityState === 'visible') void checkVersion();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, []);

  React.useEffect(() => {
    if (!updateAvailable) return;
    if (addStockOpen || stockRemovalOpen || addProductOpen) return;
    window.location.reload();
  }, [updateAvailable, addStockOpen, stockRemovalOpen, addProductOpen]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const addBarcode = params.get('addBarcode');
    if (addBarcode && addBarcode.trim()) {
      setPrefillBarcode(addBarcode.trim());
      setActiveTab('inventory');
      setAddProductOpen(true);
    }
  }, []);
  const [editProductTarget, setEditProductTarget] = React.useState<Product | null>(null);
  const [deactivateTarget, setDeactivateTarget] = React.useState<Product | null>(null);
  const [stocktakeOpen, setStocktakeOpen] = React.useState(false);
  const [priceHistoryOpen, setPriceHistoryOpen] = React.useState(false);
  const [stickerModalOpen, setStickerModalOpen] = React.useState(false);
  const [stickerQuery, setStickerQuery] = React.useState('');
  const [stickerProduct, setStickerProduct] = React.useState<Product | null>(null);
  const [stickerQty, setStickerQty] = React.useState('1');
  const [stickerMfd, setStickerMfd] = React.useState('');
  const [stickerExp, setStickerExp] = React.useState('');
  const [stickerSeeOnPack, setStickerSeeOnPack] = React.useState(true);
  const [stickerAddress, setStickerAddress] = React.useState('');
  const [stickerPhone, setStickerPhone] = React.useState('');
  const [stickerLogo, setStickerLogo] = React.useState('');

  // Inventory Table Search & Category Filter
  const [inventorySearch, setInventorySearch] = React.useState('');
  const [showAllInventory, setShowAllInventory] = React.useState(false);
  const [stockFilter, setStockFilter] = React.useState<
    'all' | 'low' | 'out' | 'negative' | 'errors' | 'expiring'
  >('all');
  const deferredInventorySearch = React.useDeferredValue(inventorySearch);
  const [selectedCategory, setSelectedCategory] = React.useState('All');
  const [inventorySort, setInventorySort] = React.useState<'name' | 'newest'>('name');

  React.useEffect(() => {
    writeCatalogCache(organizationId, branchId, products);
  }, [organizationId, branchId, products]);

  const currency = dashboard?.currency || 'LKR';
  const formatter = React.useMemo(
    () => new Intl.NumberFormat('en-GB', { style: 'currency', currency }),
    [currency]
  );

  // Extract distinct categories
  const categories = React.useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category_name && p.category_name.trim()) {
        set.add(p.category_name.trim());
      }
    }
    return ['All', ...Array.from(set).sort()];
  }, [products]);

  // Filtered & Sorted Inventory Products
  const filteredInventoryProducts = React.useMemo(() => {
    const q = deferredInventorySearch.trim().toLowerCase();
    return products
      .filter((p) => {
        const matchesSearch =
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q)) ||
          (p.category_name && p.category_name.toLowerCase().includes(q));

        const matchesCategory =
          selectedCategory === 'All' || p.category_name === selectedCategory;

        const qty = p.quantity ?? 0;
        const matchesStock =
          stockFilter === 'all' ||
          (stockFilter === 'low' && qty > 0 && qty <= 5) ||
          (stockFilter === 'out' && qty <= 0) ||
          (stockFilter === 'negative' && qty < 0) ||
          (stockFilter === 'errors' && getProductValidationErrors(p).length > 0) ||
          (stockFilter === 'expiring' && (() => {
            if (!p.expiry_date) return false;
            const exp = Date.parse(p.expiry_date);
            if (!Number.isFinite(exp)) return false;
            const cutoff = Date.now() + 30 * 24 * 60 * 60 * 1000;
            return exp <= cutoff;
          })());

        return matchesSearch && matchesCategory && matchesStock;
      })
      .sort((a, b) => {
        if (inventorySort === 'newest') {
          const timeA = a.created_at ? Date.parse(a.created_at) : 0;
          const timeB = b.created_at ? Date.parse(b.created_at) : 0;
          if (timeB !== timeA) return timeB - timeA;
          return a.name.localeCompare(b.name);
        }
        return a.name.localeCompare(b.name);
      });
  }, [products, deferredInventorySearch, selectedCategory, stockFilter, inventorySort]);

  const activeBranchName =
    branches.find((branch) => branch.id === branchId)?.name || 'Headquarters';

  const [inventoryRenderLimit, setInventoryRenderLimit] = React.useState(60);
  const inventorySentinelRef = React.useRef<HTMLTableRowElement | null>(null);

  React.useEffect(() => {
    setInventoryRenderLimit(60);
  }, [filteredInventoryProducts]);

  React.useEffect(() => {
    const el = inventorySentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInventoryRenderLimit((prev) => Math.min(prev + 80, filteredInventoryProducts.length));
        }
      },
      { rootMargin: '400px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [filteredInventoryProducts.length, inventoryRenderLimit]);

  const visibleInventoryProducts = React.useMemo(
    () => filteredInventoryProducts.slice(0, inventoryRenderLimit),
    [filteredInventoryProducts, inventoryRenderLimit]
  );

  return (
    <div className="min-w-0 space-y-5">
      {/* Workstation Header (hidden on POS for zero-scroll viewport fit) */}
      {activeTab !== 'pos' && activeTab !== 'inventory' && (
      <header className="print:hidden flex flex-col gap-4 border-b border-brand-line pb-4 sm:flex-row sm:items-center sm:justify-between">
        {activeTab !== 'inventory' && (
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-brand-blue">
              Store Operations
            </span>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs font-medium text-slate-500">
              {products.length} Products Active
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-brand-navy">
            Inventory &amp; Catalog
          </h1>
          <p className="text-xs text-slate-500">
            Operating Branch: <strong className="text-slate-700">{activeBranchName}</strong>
          </p>
        </div>
        )}

        {/* Tab Switcher & Branch Selector */}
        <div className="flex flex-wrap items-center gap-3">
          {!hideTabSwitcher && (
          <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('pos')}
              className={`flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                (activeTab as string) === 'pos'
                  ? 'bg-white text-brand-blue shadow-xs'
                  : 'text-slate-600 hover:text-brand-navy'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Point of Sale
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('inventory')}
              className={`flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                activeTab === 'inventory'
                  ? 'bg-white text-brand-blue shadow-xs'
                  : 'text-slate-600 hover:text-brand-navy'
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              Inventory &amp; Stock
            </button>
          </div>
          )}

          {branches.length > 1 && (
            <select
              aria-label="Operating branch"
              value={branchId || ''}
              onChange={(e) =>
                router.push(
                  `/w/${encodeURIComponent(organizationSlug)}/retail?branch=${encodeURIComponent(
                    e.target.value
                  )}`
                )
              }
              className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-brand-navy"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </header>
      )}

      {/* Global Alerts & Feedback */}
      {notice && (
        <div className="print:hidden">
          <Alert variant={notice.kind} title={notice.kind === 'success' ? 'Completed' : 'Attention'}>
            <div className="flex items-center justify-between">
              <span>{notice.message}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="ml-3 text-xs opacity-75 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </Alert>
        </div>
      )}
      {loadError && (
        <div className="print:hidden">
          <Alert variant="warning" title="Notice">
            {loadError}
          </Alert>
        </div>
      )}

      {/* TAB 1: POINT OF SALE */}
      {activeTab === 'pos' && (
        <div className="space-y-4">
          <RetailPointOfSale
            initialRecentBills={initialRecentBills}
            organizationId={organizationId}
            branchId={branchId}
            organizationName={organizationName}
            branchName={activeBranchName}
            products={products}
            currency={currency}
            salesPermission={salesPermission}
            settingsHref={`/w/${encodeURIComponent(organizationSlug)}/settings`}
            uberCommissionRate={uberCommissionRate}
            pickmeCommissionRate={pickmeCommissionRate}
            showStockBalances={true}
          />
        </div>
      )}

      {/* TAB 2: INVENTORY & STOCK */}
      {activeTab === 'inventory' && (
        <section className="space-y-6">
          {/* Inventory Actions Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-sky-100 bg-white px-5 py-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-bold text-slate-900">Inventory Management</h2>
              <span className="inline-flex items-center rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-600">
                {products.length}
              </span>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setStickerQuery('');
                  setStickerProduct(null);
                  setStickerQty('1');
                  setStickerMfd('');
                  setStickerExp('');
                  setStickerSeeOnPack(true);
                  const bs = getBillSettings(organizationId);
                  const orgLower = (organizationName || '').toLowerCase();
                  const isBellaItalia = orgLower.includes('bella italia');
                  const isUkSuper = orgLower.includes('uk super');
                  setStickerAddress(
                    bs.storeAddress ||
                      (isBellaItalia ? 'No 47 Pagoda Road, Nugegoda' : isUkSuper ? '272 Kotte Rd, Nugegoda' : '')
                  );
                  setStickerPhone(
                    bs.storePhone ||
                      (isBellaItalia ? '074 255 1725' : isUkSuper ? '078 381 7872 / 077 166 6661' : '')
                  );
                  setStickerLogo(
                    bs.logoDataUrl ||
                      (typeof window !== 'undefined'
                        ? isBellaItalia
                          ? `${window.location.origin}/bella-italia-bw.png`
                          : isUkSuper
                          ? `${window.location.origin}/logos/uk-super-receipt.png`
                          : ''
                        : '')
                  );
                  setStickerModalOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-brand-blue hover:bg-sky-100 transition cursor-pointer"
              >
                Print Stickers
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddStockTarget(null);
                  setAddStockOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
              >
                <ArrowUpRight className="h-3.5 w-3.5" /> Add Stock
              </button>

              <button
                type="button"
                onClick={() => {
                  setStockRemovalTarget(null);
                  setStockRemovalOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
              >
                <ArrowDownRight className="h-3.5 w-3.5" /> Stock Removal
              </button>

              <button
                type="button"
                onClick={() => setPriceHistoryOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition cursor-pointer"
              >
                Price History
              </button>

              <button
                type="button"
                onClick={() => setAddProductOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-600 transition cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> New Product
              </button>
            </div>
          </div>

          {/* Quick Search & Category Filter */}
          <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-sky-100 bg-white p-3.5 shadow-2xs">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                type="search"
                placeholder="Search product, SKU, or barcode..."
                value={inventorySearch}
                onChange={(e) => setInventorySearch(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-sky-400 focus:bg-white"
              />
            </div>

            {categories.length > 2 && (
              <select
                aria-label="Filter category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="h-10 rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm text-slate-700 sm:w-44 focus:border-sky-400 focus:bg-white focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label="Sort inventory"
              value={inventorySort}
              onChange={(e) => setInventorySort(e.target.value as 'name' | 'newest')}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm text-slate-700 sm:w-40 focus:border-sky-400 focus:bg-white focus:outline-none"
            >
              <option value="name">Sort: Name (A–Z)</option>
              <option value="newest">Sort: Newly Added</option>
            </select>

            <div className="flex flex-wrap items-center gap-1.5 xl:ml-auto">
              {([
                ['all', 'All', 'bg-sky-500 text-white'],
                ['low', 'Low', 'bg-amber-500 text-white'],
                ['out', 'Out', 'bg-rose-500 text-white'],
                ['negative', 'Negative', 'bg-rose-500 text-white'],
                ['errors', 'Errors', 'bg-rose-500 text-white'],
                ['expiring', 'Expiring', 'bg-amber-500 text-white'],
              ] as const).map(([key, label, activeClass]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStockFilter(key)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition ${
                    stockFilter === key
                      ? activeClass
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Inventory Table */}
          <div className="overflow-x-auto rounded-2xl border border-sky-100 bg-white shadow-2xs">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="sr-only">
                <tr>
                  <th className="px-4 py-3">Product Name</th>
                  <th className="px-4 py-3">SKU &amp; Barcode</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Expiry Date</th>
                  <th className="px-4 py-3">On Hand</th>
                  <th className="px-4 py-3">Selling Price</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleInventoryProducts.map((product) => {
                  const qty = product.quantity ?? 0;
                  const validationErrors = getProductValidationErrors(product);
                  return (
                    <tr
                      key={product.id}
                      style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 56px' }}
                      className="hover:bg-slate-50/70 transition"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-brand-navy">{product.name}</p>
                          {validationErrors.length > 0 && (
                            <span
                              title={validationErrors.join(' • ')}
                              className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white"
                            >
                              !
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        <div>{product.sku}</div>
                        {product.barcode && (
                          <div className="text-[11px] text-slate-400">{product.barcode}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {product.category_name || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {product.expiry_date || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex whitespace-nowrap items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                            qty <= 0
                              ? 'bg-rose-100 text-rose-700'
                              : qty <= 5
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {qty} units
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        {formatter.format(Number(product.selling_price))}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Quick Add Stock button for this product */}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setAddStockTarget(product);
                              setAddStockOpen(true);
                            }}
                            title="Add stock"
                            className="text-emerald-700 hover:bg-emerald-50 border-emerald-200"
                          >
                            <Plus className="h-3 w-3 mr-0.5" /> Stock
                          </Button>

                          {/* Quick Remove Stock button for this product */}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setStockRemovalTarget(product);
                              setStockRemovalOpen(true);
                            }}
                            title="Remove stock / write-off"
                            className="text-rose-700 hover:bg-rose-50 border-rose-200"
                          >
                            <Minus className="h-3 w-3 mr-0.5" /> Remove
                          </Button>

                          {/* Edit Product */}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setEditProductTarget(product)}
                            title="Edit product details"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {inventoryRenderLimit < filteredInventoryProducts.length && (
                  <tr ref={inventorySentinelRef}>
                    <td colSpan={7} className="py-4 text-center text-xs text-slate-400">
                      Loading more products...
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {filteredInventoryProducts.length === 0 && (
              <p className="p-8 text-center text-sm text-slate-500">
                {products.length === 0
                  ? 'No active products are available in this catalog.'
                  : 'No products match your search.'}
              </p>
            )}

          </div>
        </section>
      )}

      {stickerModalOpen && (() => {
        const q = stickerQuery.trim().toLowerCase();
        const matches = q
          ? products
              .filter(
                (p) =>
                  p.name.toLowerCase().includes(q) ||
                  (p.barcode || '').toLowerCase().includes(q) ||
                  (p.sku || '').toLowerCase().includes(q)
              )
              .slice(0, 8)
          : [];
        const count = Math.max(1, Math.min(200, Math.floor(Number(stickerQty) || 1)));
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Print Product Stickers</h3>
                  <p className="text-[11px] text-slate-500">Includes shop name, product, MRP, MFD/EXP &amp; address</p>
                </div>
                <button
                  type="button"
                  onClick={() => setStickerModalOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Product *</label>
                  {stickerProduct ? (
                    <div className="flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50 px-3 py-2">
                      <div>
                        <div className="font-bold text-slate-900">{stickerProduct.name}</div>
                        <div className="text-[11px] text-brand-blue font-semibold">
                          MRP: {currency} {Number(stickerProduct.selling_price || 0).toFixed(2)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStickerProduct(null)}
                        className="text-[11px] font-semibold text-brand-blue hover:underline cursor-pointer"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <input
                        type="search"
                        autoFocus
                        placeholder="Search product name..."
                        value={stickerQuery}
                        onChange={(e) => setStickerQuery(e.target.value)}
                        className="min-h-9 w-full rounded-lg border border-slate-300 px-3 text-xs outline-none focus:border-brand-blue"
                      />
                      {matches.length > 0 && (
                        <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                          {matches.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setStickerProduct(p);
                                setStickerExp((p as any).expiry_date || '');
                              }}
                              className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-slate-50 cursor-pointer"
                            >
                              <span className="font-semibold text-slate-900 truncate">{p.name}</span>
                              <span className="ml-2 shrink-0 font-mono text-slate-600">
                                {currency} {Number(p.selling_price || 0).toFixed(2)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Stickers</label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={stickerQty}
                      onChange={(e) => setStickerQty(e.target.value)}
                      className="min-h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs font-mono outline-none focus:border-brand-blue"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">MFD</label>
                    <input
                      type="date"
                      disabled={stickerSeeOnPack}
                      value={stickerMfd}
                      onChange={(e) => setStickerMfd(e.target.value)}
                      className="min-h-9 w-full rounded-lg border border-slate-300 px-2 text-xs outline-none focus:border-brand-blue disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">EXP</label>
                    <input
                      type="date"
                      disabled={stickerSeeOnPack}
                      value={stickerExp}
                      onChange={(e) => setStickerExp(e.target.value)}
                      className="min-h-9 w-full rounded-lg border border-slate-300 px-2 text-xs outline-none focus:border-brand-blue disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={stickerSeeOnPack}
                    onChange={(e) => setStickerSeeOnPack(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-brand-blue focus:ring-brand-blue"
                  />
                  MFD &amp; EXP: See on packaging
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Address (Marketed by {organizationName})</label>
                    <input
                      type="text"
                      placeholder="e.g. 272 Kotte Rd, Nugegoda"
                      value={stickerAddress}
                      onChange={(e) => setStickerAddress(e.target.value)}
                      className="min-h-9 w-full rounded-lg border border-slate-300 px-3 text-xs outline-none focus:border-brand-blue"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                    <input
                      type="text"
                      placeholder="e.g. 078 381 7872"
                      value={stickerPhone}
                      onChange={(e) => setStickerPhone(e.target.value)}
                      className="min-h-9 w-full rounded-lg border border-slate-300 px-3 text-xs outline-none focus:border-brand-blue"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setStickerModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!stickerProduct}
                  onClick={() => {
                    if (!stickerProduct) return;
                    const logoHtml = stickerLogo
                      ? `<img src="${stickerLogo}" alt="" style="max-height:5.5mm;max-width:12mm;object-fit:contain;filter:grayscale(100%) contrast(150%);flex-shrink:0;" />`
                      : '';
                    const datesHtml = stickerSeeOnPack
                      ? `<div style="display:flex;align-items:center;gap:1.5mm;font-size:7px;line-height:1.25;">
                           <div style="font-weight:700;"><div>MFD -</div><div>EXP -</div></div>
                           <div style="font-weight:700;font-size:7.5px;">See on<br/>packaging</div>
                         </div>`
                      : `<div style="font-size:7px;line-height:1.35;font-weight:700;">
                           <div>MFD: ${stickerMfd || '—'}</div>
                           <div>EXP: ${stickerExp || '—'}</div>
                         </div>`;
                    const makeLabelHtml = (isLast: boolean) => `
                      <div style="width:50mm;height:30mm;padding:1.5mm 2.5mm;box-sizing:border-box;font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff;display:flex;flex-direction:column;justify-content:space-between;${isLast ? '' : 'page-break-after:always;'}">
                        <div style="display:flex;align-items:center;justify-content:center;gap:1.5mm;border-bottom:1px solid #000;padding-bottom:1mm;">
                          ${logoHtml}
                          <div style="font-size:9.5px;font-weight:800;line-height:1.1;text-align:center;overflow:hidden;max-height:6mm;word-break:break-word;">${stickerProduct.name}</div>
                        </div>
                        <div style="display:flex;align-items:stretch;border-bottom:1px solid #000;flex:1;min-height:0;">
                          <div style="flex:1.15;display:flex;align-items:center;padding-right:1.5mm;border-right:1px solid #000;">
                            ${datesHtml}
                          </div>
                          <div style="flex:0.85;display:flex;flex-direction:column;align-items:center;justify-content:center;padding-left:1.5mm;line-height:1.1;">
                            <div style="font-size:7px;font-weight:700;">M.R.P</div>
                            <div style="font-size:11px;font-weight:900;">${currency} ${Number(stickerProduct.selling_price || 0).toFixed(2)}</div>
                          </div>
                        </div>
                        <div style="padding-top:1mm;font-size:6.5px;line-height:1.25;">
                          <div style="font-weight:800;font-size:7px;">Marketed By : ${organizationName}</div>
                          ${stickerAddress ? `<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${stickerAddress}</div>` : ''}
                          ${stickerPhone ? `<div>Contact: ${stickerPhone}</div>` : ''}
                        </div>
                      </div>`;
                    const allLabelsHtml = Array.from({ length: count }, (_, idx) =>
                      makeLabelHtml(idx === count - 1)
                    ).join('');
                    const iframe = document.createElement('iframe');
                    iframe.style.position = 'fixed';
                    iframe.style.right = '0';
                    iframe.style.bottom = '0';
                    iframe.style.width = '0';
                    iframe.style.height = '0';
                    iframe.style.border = '0';
                    document.body.appendChild(iframe);
                    const doc = iframe.contentWindow?.document;
                    if (!doc || !iframe.contentWindow) {
                      iframe.remove();
                      return;
                    }
                    doc.open();
                    doc.write(`<!DOCTYPE html><html><head><style>@page{size:50mm 30mm;margin:0;}body{margin:0;padding:0;background:#fff;}</style></head><body>${allLabelsHtml}</body></html>`);
                    doc.close();
                    setTimeout(() => {
                      const win = iframe.contentWindow;
                      if (!win) return;
                      const cleanup = () => {
                        if (iframe.parentNode) iframe.remove();
                        window.focus();
                      };
                      win.addEventListener('afterprint', cleanup, { once: true });
                      win.focus();
                      win.print();
                      setTimeout(cleanup, 60000);
                    }, 300);
                  }}
                  className="rounded-lg bg-brand-blue px-4 py-2 text-xs font-semibold text-white hover:bg-brand-blue/90 disabled:opacity-40 cursor-pointer"
                >
                  Print {count} {count === 1 ? 'Sticker' : 'Stickers'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL 1: Add Stock */}
      {addStockOpen && branchId && (
        <AddStockModal
          products={products}
          organizationId={organizationId}
          branchId={branchId}
          defaultProduct={addStockTarget}
          onClose={() => {
            setAddStockOpen(false);
            setAddStockTarget(null);
          }}
          onSuccess={({ productName, newQty }) => {
            const targetId = addStockTarget?.id;
            if (targetId) {
              setProducts((prev) =>
                prev.map((p) => (p.id === targetId ? { ...p, quantity: newQty } : p))
              );
              broadcastCatalogEvent({ type: 'stock', productId: targetId, quantity: newQty });
            }
            setAddStockOpen(false);
            setAddStockTarget(null);
            setNotice({
              kind: 'success',
              message: `Stock added to “${productName}”. New balance: ${newQty} units.`,
            });
          }}
        />
      )}

      {priceHistoryOpen && (
        <PriceHistoryModal
          organizationId={organizationId}
          onClose={() => setPriceHistoryOpen(false)}
        />
      )}

      {/* MODAL 2: Stock Removal */}
      {stockRemovalOpen && branchId && (
        <StockRemovalModal
          products={products}
          organizationId={organizationId}
          branchId={branchId}
          defaultProduct={stockRemovalTarget}
          onClose={() => {
            setStockRemovalOpen(false);
            setStockRemovalTarget(null);
          }}
          onSuccess={({ productName, newQty }) => {
            const targetId = stockRemovalTarget?.id;
            if (targetId) {
              setProducts((prev) =>
                prev.map((p) => (p.id === targetId ? { ...p, quantity: newQty } : p))
              );
              broadcastCatalogEvent({ type: 'stock', productId: targetId, quantity: newQty });
            }
            setStockRemovalOpen(false);
            setStockRemovalTarget(null);
            setNotice({
              kind: 'success',
              message: `Stock removed from “${productName}”. New balance: ${newQty} units.`,
            });
          }}
        />
      )}

      {priceHistoryOpen && (
        <PriceHistoryModal
          organizationId={organizationId}
          onClose={() => setPriceHistoryOpen(false)}
        />
      )}

      {/* MODAL 3: Add Custom Product */}
      {addProductOpen && branchId && (
        <AddProductModal
          organizationId={organizationId}
          branchId={branchId}
          initialBarcode={prefillBarcode}
          categories={categories.filter((c) => c !== 'All')}
          onClose={() => {
            setAddProductOpen(false);
            setPrefillBarcode('');
          }}
          onSuccess={(newProduct) => {
            setProducts((prev) => [newProduct, ...prev]);
            broadcastCatalogEvent({ type: 'upsert', product: newProduct });
            setAddProductOpen(false);
            setPrefillBarcode('');
            setNotice({
              kind: 'success',
              message: `Product “${newProduct.name}” created successfully.`,
            });
          }}
        />
      )}

      {priceHistoryOpen && (
        <PriceHistoryModal
          organizationId={organizationId}
          onClose={() => setPriceHistoryOpen(false)}
        />
      )}

      {/* MODAL 4: Edit Product */}
      {editProductTarget && (
        <EditProductModal
          organizationId={organizationId}
          branchId={branchId}
          product={editProductTarget}
          categories={categories.filter((c) => c !== 'All')}
          onClose={() => setEditProductTarget(null)}
          onSuccess={(updatedProduct) => {
            setProducts((prev) =>
              prev.map((p) => (p.id === updatedProduct.id ? updatedProduct : p))
            );
            broadcastCatalogEvent({ type: 'upsert', product: updatedProduct });
            setEditProductTarget(null);
            setNotice({
              kind: 'success',
              message: `Product “${updatedProduct.name}” updated successfully.`,
            });
          }}
        />
      )}

      {priceHistoryOpen && (
        <PriceHistoryModal
          organizationId={organizationId}
          onClose={() => setPriceHistoryOpen(false)}
        />
      )}

      {/* MODAL 5: Deactivate Product */}
      {deactivateTarget && (
        <DeactivateProductModal
          organizationId={organizationId}
          product={deactivateTarget}
          onClose={() => setDeactivateTarget(null)}
          onSuccess={() => {
            const removedId = deactivateTarget.id;
            const removedName = deactivateTarget.name;
            setProducts((prev) => prev.filter((p) => p.id !== removedId));
            broadcastCatalogEvent({ type: 'remove', productId: removedId });
            setDeactivateTarget(null);
            setNotice({
              kind: 'success',
              message: `Product “${removedName}” removed from active catalog.`,
            });
          }}
        />
      )}

      {priceHistoryOpen && (
        <PriceHistoryModal
          organizationId={organizationId}
          onClose={() => setPriceHistoryOpen(false)}
        />
      )}

      {/* MODAL 6: Bulk Opening Stocktake */}
      {stocktakeOpen && branchId && (
        <OpeningStocktakeModal
          products={products}
          organizationId={organizationId}
          branchId={branchId}
          branchName={activeBranchName}
          onClose={() => setStocktakeOpen(false)}
          onSuccess={(count) => {
            setStocktakeOpen(false);
            setNotice({
              kind: 'success',
              message: `Opening stock recorded for ${count} product${count === 1 ? '' : 's'}.`,
            });
            router.refresh();
          }}
        />
      )}

      {priceHistoryOpen && (
        <PriceHistoryModal
          organizationId={organizationId}
          onClose={() => setPriceHistoryOpen(false)}
        />
      )}
    </div>
  );
}

// ============================================================================
// Modal: Quick Add Stock
// ============================================================================
function AddStockModal({
  products,
  organizationId,
  branchId,
  defaultProduct,
  onClose,
  onSuccess,
}: {
  products: Product[];
  organizationId: string;
  branchId: string;
  defaultProduct: Product | null;
  onClose: () => void;
  onSuccess: (updated: { productName: string; newQty: number }) => void;
}) {
  const [selectedProductId, setSelectedProductId] = React.useState(
    defaultProduct?.id || (products[0]?.id ?? '')
  );
  const [search, setSearch] = React.useState('');
  const [quantity, setQuantity] = React.useState('');
  const [reason, setReason] = React.useState('Stock replenishment / intake');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const selectedProduct = React.useMemo(() => {
    return products.find((p) => p.id === selectedProductId) || null;
  }, [products, selectedProductId]);

  const filtered = React.useMemo(() => {
    if (!search.trim()) return products.slice(0, 50);
    const q = search.toLowerCase();
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q))
      )
      .slice(0, 50);
  }, [products, search]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProduct) {
      setError('Please select a product.');
      return;
    }
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Enter a valid positive quantity to add.');
      return;
    }
    if (!reason.trim() || reason.trim().length < 3) {
      setError('Reason must be at least 3 characters.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await adjustInventoryAction({
        organizationId,
        branchId,
        productId: selectedProduct.id,
        quantityDelta: qty,
        reason: reason.trim(),
      });
      if (res.success && res.data) {
        onSuccess({ productName: selectedProduct.name, newQty: res.data.quantity });
      } else {
        setError(res.error || 'Failed to add stock.');
      }
    } catch {
      setError('An unexpected error occurred while adding stock.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/45 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-stock-title"
        className="w-full max-w-lg space-y-4 rounded-xl border border-slate-300 bg-white p-6 shadow-xl"
      >
        <div className="border-b border-brand-line pb-3">
          <h2 id="add-stock-title" className="text-xl font-bold text-emerald-700 flex items-center gap-2">
            <ArrowUpRight className="h-5 w-5" /> Add Stock Intake
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Increase inventory count for goods received or restocked.
          </p>
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Product Picker */}
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase text-slate-700">Product *</label>
            {defaultProduct ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="font-semibold text-brand-navy">{defaultProduct.name}</p>
                <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                  <span>SKU: {defaultProduct.sku}</span>
                  <span>·</span>
                  <span>Current on-hand: {defaultProduct.quantity ?? 0}</span>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Filter product by name or barcode..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="min-h-9 w-full rounded-lg border border-slate-300 px-3 text-xs outline-none focus:border-brand-blue"
                />
                <select
                  required
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-brand-navy outline-none focus:border-brand-blue"
                >
                  {filtered.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku}) — Current: {p.quantity ?? 0}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Quantity to Add */}
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase text-slate-700">
              Quantity to Add *
            </label>
            <input
              required
              type="number"
              min="0.001"
              step="any"
              placeholder="e.g. 50"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          {/* Intake Reason */}
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase text-slate-700">Reason / Reference *</label>
            <input
              required
              minLength={3}
              maxLength={300}
              placeholder="e.g. Supplier delivery, stock replenishment"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-blue"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-brand-line">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy} className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
              Add Stock
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

// ============================================================================
// Modal: Quick Stock Removal
// ============================================================================
function StockRemovalModal({
  products,
  organizationId,
  branchId,
  defaultProduct,
  onClose,
  onSuccess,
}: {
  products: Product[];
  organizationId: string;
  branchId: string;
  defaultProduct: Product | null;
  onClose: () => void;
  onSuccess: (updated: { productName: string; newQty: number }) => void;
}) {
  const [selectedProductId, setSelectedProductId] = React.useState(
    defaultProduct?.id || (products[0]?.id ?? '')
  );
  const [search, setSearch] = React.useState('');
  const [quantity, setQuantity] = React.useState('');
  const [reasonCategory, setReasonCategory] = React.useState('Damaged goods');
  const [customReason, setCustomReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const selectedProduct = React.useMemo(() => {
    return products.find((p) => p.id === selectedProductId) || null;
  }, [products, selectedProductId]);

  const filtered = React.useMemo(() => {
    if (!search.trim()) return products.slice(0, 50);
    const q = search.toLowerCase();
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q))
      )
      .slice(0, 50);
  }, [products, search]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProduct) {
      setError('Please select a product.');
      return;
    }
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Enter a valid positive quantity to remove.');
      return;
    }
    if (qty > (selectedProduct.quantity ?? 0)) {
      setError(
        `Cannot remove ${qty} units. Current on-hand stock is only ${selectedProduct.quantity ?? 0}.`
      );
      return;
    }

    const fullReason = customReason.trim()
      ? `${reasonCategory}: ${customReason.trim()}`
      : reasonCategory;

    if (fullReason.length < 3) {
      setError('Reason must be at least 3 characters.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await adjustInventoryAction({
        organizationId,
        branchId,
        productId: selectedProduct.id,
        quantityDelta: -qty,
        reason: fullReason,
      });
      if (res.success && res.data) {
        onSuccess({ productName: selectedProduct.name, newQty: res.data.quantity });
      } else {
        setError(res.error || 'Failed to remove stock.');
      }
    } catch {
      setError('An unexpected error occurred while removing stock.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/45 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="stock-removal-title"
        className="w-full max-w-lg space-y-4 rounded-xl border border-slate-300 bg-white p-6 shadow-xl"
      >
        <div className="border-b border-brand-line pb-3">
          <h2 id="stock-removal-title" className="text-xl font-bold text-rose-700 flex items-center gap-2">
            <ArrowDownRight className="h-5 w-5" /> Stock Removal &amp; Write-Off
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Deduct stock due to damaged items, expiration, write-off, or return.
          </p>
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Product Picker */}
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase text-slate-700">Product *</label>
            {defaultProduct ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="font-semibold text-brand-navy">{defaultProduct.name}</p>
                <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                  <span>SKU: {defaultProduct.sku}</span>
                  <span>·</span>
                  <span className="font-semibold text-brand-navy">
                    Current on-hand: {defaultProduct.quantity ?? 0}
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Filter product by name or barcode..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="min-h-9 w-full rounded-lg border border-slate-300 px-3 text-xs outline-none focus:border-brand-blue"
                />
                <select
                  required
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-brand-navy outline-none focus:border-brand-blue"
                >
                  {filtered.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku}) — Current: {p.quantity ?? 0}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Quantity to Deduct */}
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase text-slate-700">
              Quantity to Remove *
            </label>
            <input
              required
              type="number"
              min="0.001"
              step="any"
              placeholder="e.g. 5"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
            />
          </div>

          {/* Removal Reason Category */}
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase text-slate-700">Removal Reason *</label>
            <select
              value={reasonCategory}
              onChange={(e) => setReasonCategory(e.target.value)}
              className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-brand-navy outline-none focus:border-brand-blue"
            >
              <option value="Damaged goods">Damaged goods</option>
              <option value="Expired product">Expired product</option>
              <option value="Return to vendor">Return to vendor</option>
              <option value="Inventory write-off / lost">Inventory write-off / lost</option>
              <option value="Wastage / Spoilage">Wastage / Spoilage</option>
              <option value="Other">Other</option>
            </select>
          </div>

          {/* Optional Details */}
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase text-slate-700">
              Additional Notes (Optional)
            </label>
            <input
              maxLength={200}
              placeholder="e.g. Batch #492 torn during unloading"
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-blue"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-brand-line">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy} className="bg-rose-600 hover:bg-rose-700 text-white font-semibold">
              Confirm Removal
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

// ============================================================================
// Modal: Add Custom Product
// ============================================================================
function AddProductModal({
  organizationId,
  branchId,
  initialBarcode = '',
  categories = [],
  onClose,
  onSuccess,
}: {
  organizationId: string;
  branchId: string;
  initialBarcode?: string;
  categories?: string[];
  onClose: () => void;
  onSuccess: (product: any) => void;
}) {
  const [name, setName] = React.useState('');
  const [categoryName, setCategoryName] = React.useState('');
  const [sellingPrice, setSellingPrice] = React.useState('');
  const [costPrice, setCostPrice] = React.useState('');
  const [barcode, setBarcode] = React.useState(initialBarcode);
  const [sku, setSku] = React.useState('');
  const [initialStock, setInitialStock] = React.useState('');
  const [expiryDate, setExpiryDate] = React.useState('');
  const [noExpiry, setNoExpiry] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [lookingUp, setLookingUp] = React.useState(false);
  const [lookupNote, setLookupNote] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function handleBarcodeLookup() {
    if (!barcode.trim()) return;
    setLookingUp(true);
    setLookupNote(null);
    const res = await lookupBarcodeDetails(barcode);
    setLookingUp(false);
    if (res.found) {
      if (res.name) setName(res.name);
      if (res.category && !categoryName.trim()) setCategoryName(res.category);
      setLookupNote(`Loaded from ${res.source}`);
    } else {
      setLookupNote('Not found — enter details manually');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsedSelling = Number(sellingPrice);
    if (!name.trim()) {
      setError('Product name is required.');
      return;
    }
    if (!Number.isFinite(parsedSelling) || parsedSelling < 0) {
      setError('Enter a valid selling price.');
      return;
    }
    if (costPrice && Number(costPrice) > parsedSelling) {
      setError('Cost price cannot be higher than selling price.');
      return;
    }

    setBusy(true);
    try {
      const res = await createCustomProductAction({
        organizationId,
        branchId,
        name: name.trim(),
        sellingPrice: parsedSelling,
        costPrice: costPrice ? Number(costPrice) : 0,
        barcode: barcode.trim() || null,
        sku: sku.trim() || null,
        categoryName: categoryName.trim() || null,
        expiryDate: noExpiry ? null : (expiryDate || null),
        initialStock: initialStock ? Number(initialStock) : 0,
      });

      if (res.success && res.data) {
        onSuccess(res.data);
      } else {
        setError(res.error || 'Failed to create product.');
      }
    } catch {
      setError('An unexpected error occurred.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/45 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-product-title"
        className="w-full max-w-lg space-y-4 rounded-xl border border-slate-300 bg-white p-6 shadow-xl"
      >
        <div className="border-b border-brand-line pb-3">
          <h2 id="add-product-title" className="text-xl font-bold text-brand-navy">
            Add New Product
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Create a custom product in your store catalog and assign initial branch stock.
          </p>
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase text-slate-700">
              Product Name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Anchor Full Cream Milk Powder 400g"
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-blue"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-slate-700">
                Selling Price (LKR) *
              </label>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                placeholder="1050.00"
                className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-blue"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-slate-700">
                Cost Price (LKR)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="950.00"
                className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-blue"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-slate-700">Barcode</label>
              <div className="flex gap-1.5">
                <input
                  value={barcode}
                  onChange={(e) => {
                    setBarcode(e.target.value);
                    setLookupNote(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault();
                  }}
                  placeholder="e.g. 4791234567890"
                  className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-mono outline-none focus:border-brand-blue"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!barcode.trim() || lookingUp}
                  isLoading={lookingUp}
                  onClick={handleBarcodeLookup}
                  className="shrink-0"
                >
                  Lookup
                </Button>
              </div>
              {lookupNote && <p className="text-[11px] text-slate-500">{lookupNote}</p>}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-slate-700">SKU (Locked)</label>
              <input
                value={sku}
                readOnly
                disabled
                placeholder="Auto-generated (SKU-0001...)"
                className="min-h-10 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm font-mono text-slate-500 cursor-not-allowed outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-slate-700">Category</label>
              <input
                list="retail-add-category-options"
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
                placeholder="e.g. Dairy & Eggs"
                className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-blue"
              />
              <datalist id="retail-add-category-options">
                {categories.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-slate-700">
                Initial Stock Count *
              </label>
              <input
                required
                type="number"
                min="0"
                step="0.001"
                value={initialStock}
                onChange={(e) => setInitialStock(e.target.value)}
                placeholder="0"
                className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-blue"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold uppercase text-slate-700">
                Expiry Date {!noExpiry && '*'}
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={noExpiry}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setNoExpiry(checked);
                    if (checked) setExpiryDate('');
                  }}
                  className="h-3.5 w-3.5 accent-brand-blue"
                />
                <span>This product doesn&apos;t have an expiry date</span>
              </label>
            </div>
            <input
              required={!noExpiry}
              disabled={noExpiry}
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-blue disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-brand-line">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy} className="bg-brand-blue hover:bg-blue-700">
              Save Product
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

// ============================================================================
// Modal: Edit Custom Product
// ============================================================================
function getProductValidationErrors(product: Product): string[] {
  const errs: string[] = [];
  if (!product.barcode?.trim()) errs.push('Missing barcode');
  if ((product.selling_price ?? 0) <= 0) errs.push('Selling price must be greater than 0');
  if ((product.cost_price ?? 0) > (product.selling_price ?? 0) && (product.selling_price ?? 0) > 0) {
    errs.push('Cost price exceeds selling price');
  }
  if ((product.quantity ?? 0) < 0) errs.push('Negative stock balance');
  return errs;
}

function EditProductModal({
  organizationId,
  branchId,
  product,
  categories = [],
  onClose,
  onSuccess,
}: {
  organizationId: string;
  branchId: string | null;
  product: Product;
  categories?: string[];
  onClose: () => void;
  onSuccess: (product: any) => void;
}) {
  const validationErrors = getProductValidationErrors(product);
  const [name, setName] = React.useState(product.name);
  const [categoryName, setCategoryName] = React.useState(product.category_name || '');
  const [sellingPrice, setSellingPrice] = React.useState(String(product.selling_price));
  const [costPrice, setCostPrice] = React.useState(
    product.cost_price != null ? String(product.cost_price) : ''
  );
  const [barcode, setBarcode] = React.useState(product.barcode || '');
  const [sku] = React.useState(product.sku);
  const [expiryDate, setExpiryDate] = React.useState(
    (product as { expiry_date?: string | null }).expiry_date
      ? String((product as { expiry_date?: string | null }).expiry_date).slice(0, 10)
      : ''
  );
  const [noExpiry, setNoExpiry] = React.useState(
    !(product as { expiry_date?: string | null }).expiry_date
  );
  const [priceChangeReason, setPriceChangeReason] = React.useState<'typo' | 'price_change' | null>(null);
  const [addedQuantity, setAddedQuantity] = React.useState('');
  const [newBatchExpiryDate, setNewBatchExpiryDate] = React.useState('');
  const priceChanged =
    Number(sellingPrice) !== Number(product.selling_price) ||
    (costPrice !== '' ? Number(costPrice) : null) !== (product.cost_price ?? null);
  const [busy, setBusy] = React.useState(false);
  const [lookingUp, setLookingUp] = React.useState(false);
  const [lookupNote, setLookupNote] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function handleBarcodeLookup() {
    if (!barcode.trim()) return;
    setLookingUp(true);
    setLookupNote(null);
    const res = await lookupBarcodeDetails(barcode);
    setLookingUp(false);
    if (res.found) {
      if (res.name) setName(res.name);
      if (res.category && !categoryName.trim()) setCategoryName(res.category);
      setLookupNote(`Loaded from ${res.source}`);
    } else {
      setLookupNote('Not found — enter details manually');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsedSelling = Number(sellingPrice);
    if (!name.trim()) {
      setError('Product name is required.');
      return;
    }
    if (!Number.isFinite(parsedSelling) || parsedSelling < 0) {
      setError('Enter a valid selling price.');
      return;
    }
    if (costPrice && Number(costPrice) > parsedSelling) {
      setError('Cost price cannot be higher than selling price.');
      return;
    }
    if (priceChanged && !priceChangeReason) {
      setError('Please select a reason for changing the price.');
      return;
    }

    setBusy(true);
    try {
      const res = await updateCustomProductAction({
        organizationId,
        productId: product.id,
        name: name.trim(),
        sellingPrice: parsedSelling,
        costPrice: costPrice ? Number(costPrice) : null,
        barcode: barcode.trim() || null,
        sku: sku.trim() || null,
        categoryName: categoryName.trim() || null,
        expiryDate: noExpiry ? null : expiryDate || null,
        priceChangeReason: priceChanged ? (priceChangeReason ?? undefined) : undefined,
        addedQuantity: priceChanged && priceChangeReason === 'price_change' && addedQuantity ? Number(addedQuantity) : 0,
        newBatchExpiryDate: priceChanged && priceChangeReason === 'price_change' ? (newBatchExpiryDate || null) : null,
        branchId,
      });

      if (res.success && res.data) {
        onSuccess(res.data);
      } else {
        setError(res.error || 'Failed to update product.');
      }
    } catch {
      setError('An unexpected error occurred.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/45 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-product-title"
        className="w-full max-w-lg space-y-4 rounded-xl border border-slate-300 bg-white p-6 shadow-xl"
      >
        {validationErrors.length > 0 && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            <p className="font-semibold">Product validation issues:</p>
            <ul className="mt-1 list-disc pl-4">
              {validationErrors.map((errMsg) => (
                <li key={errMsg}>{errMsg}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="border-b border-brand-line pb-3">
          <h2 id="edit-product-title" className="text-xl font-bold text-brand-navy">
            Edit Product
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Update product details, selling price, barcode, or category.
          </p>
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase text-slate-700">
              Product Name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-blue"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-slate-700">
                Selling Price (LKR) *
              </label>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-blue"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-slate-700">
                Cost Price (LKR)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-blue"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-slate-700">Barcode</label>
              <div className="flex gap-1.5">
                <input
                  value={barcode}
                  onChange={(e) => {
                    setBarcode(e.target.value);
                    setLookupNote(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault();
                  }}
                  placeholder="e.g. 4791234567890"
                  className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-mono outline-none focus:border-brand-blue"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!barcode.trim() || lookingUp}
                  isLoading={lookingUp}
                  onClick={handleBarcodeLookup}
                  className="shrink-0"
                >
                  Lookup
                </Button>
              </div>
              {lookupNote && <p className="text-[11px] text-slate-500">{lookupNote}</p>}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-slate-500">SKU (Locked)</label>
              <input
                value={sku}
                readOnly
                disabled
                className="min-h-10 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm font-mono text-slate-500 cursor-not-allowed"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-slate-700">Category</label>
              <input
                list="retail-edit-category-options"
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
                placeholder="e.g. Dairy & Eggs"
                className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-blue"
              />
              <datalist id="retail-edit-category-options">
                {categories.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-slate-700">Expiry Date</label>
              <input
                type="date"
                value={noExpiry ? '' : expiryDate}
                disabled={noExpiry}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-blue disabled:bg-slate-100 disabled:text-slate-400"
              />
              <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={noExpiry}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setNoExpiry(checked);
                    if (checked) setExpiryDate('');
                  }}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-brand-blue"
                />
                This product doesn&apos;t have an expiry date
              </label>
            </div>
          </div>

          {priceChanged && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 space-y-2.5">
              <p className="text-xs font-semibold uppercase text-brand-navy">
                Price Change Reason
              </p>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    name="priceChangeReason"
                    checked={priceChangeReason === 'typo'}
                    onChange={() => setPriceChangeReason('typo')}
                    className="text-brand-blue"
                  />
                  Typo / Mistake
                </label>
                <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    name="priceChangeReason"
                    checked={priceChangeReason === 'price_change'}
                    onChange={() => setPriceChangeReason('price_change')}
                    className="text-brand-blue"
                  />
                  Price Increase / Decrease
                </label>
              </div>
              {priceChangeReason === 'price_change' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase text-slate-700">
                      New Stock Quantity to Add (Optional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.001"
                      value={addedQuantity}
                      onChange={(e) => setAddedQuantity(e.target.value)}
                      placeholder="0"
                      className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-blue"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase text-slate-700">
                      New Stock Expiry Date (Optional)
                    </label>
                    <input
                      type="date"
                      value={newBatchExpiryDate}
                      onChange={(e) => setNewBatchExpiryDate(e.target.value)}
                      className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-blue"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-brand-line">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy} className="bg-brand-blue hover:bg-blue-700">
              Save Changes
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

// ============================================================================
// Modal: Deactivate / Remove Product
// ============================================================================
function DeactivateProductModal({
  organizationId,
  product,
  onClose,
  onSuccess,
}: {
  organizationId: string;
  product: Product;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleConfirm() {
    setBusy(true);
    setError(null);
    try {
      const res = await deactivateCustomProductAction({
        organizationId,
        productId: product.id,
      });

      if (res.success) {
        onSuccess();
      } else {
        setError(res.error || 'Failed to remove product.');
      }
    } catch {
      setError('An unexpected error occurred.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/45 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="deactivate-product-title"
        className="w-full max-w-md space-y-4 rounded-xl border border-slate-300 bg-white p-6 shadow-xl"
      >
        <div className="border-b border-brand-line pb-3">
          <h2 id="deactivate-product-title" className="text-xl font-bold text-rose-700">
            Remove Product
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Deactivate product from live catalog and cashier POS.
          </p>
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        <p className="text-sm text-slate-700 leading-relaxed">
          Are you sure you want to remove <strong>{product.name}</strong> ({product.sku}) from the
          active inventory? It will no longer appear in POS or stock lists.
        </p>

        <div className="flex justify-end gap-2 pt-3 border-t border-brand-line">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            isLoading={busy}
            onClick={handleConfirm}
            className="bg-rose-600 hover:bg-rose-700 text-white font-semibold"
          >
            Remove Product
          </Button>
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// Modal: Bulk Opening Stocktake
// ============================================================================
function OpeningStocktakeModal({
  products,
  organizationId,
  branchId,
  branchName,
  onClose,
  onSuccess,
}: {
  products: Product[];
  organizationId: string;
  branchId: string;
  branchName: string;
  onClose: () => void;
  onSuccess: (count: number) => void;
}) {
  const [quantities, setQuantities] = React.useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const p of products) {
      map[p.id] = String(p.quantity ?? 0);
    }
    return map;
  });
  const [zeroOnly, setZeroOnly] = React.useState(true);
  const [quickFill, setQuickFill] = React.useState('50');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const displayedProducts = React.useMemo(() => {
    if (!zeroOnly) return products;
    return products.filter((p) => (p.quantity ?? 0) === 0);
  }, [products, zeroOnly]);

  function applyQuickFill() {
    const num = Number(quickFill);
    if (Number.isNaN(num) || num < 0) return;
    setQuantities((prev) => {
      const next = { ...prev };
      for (const p of products) {
        if ((p.quantity ?? 0) === 0) {
          next[p.id] = String(num);
        }
      }
      return next;
    });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const itemsToUpdate: Array<{ productId: string; quantity: number }> = [];
    for (const p of products) {
      const valStr = quantities[p.id];
      const val = Number(valStr);
      if (!Number.isNaN(val) && val >= 0 && val !== (p.quantity ?? 0)) {
        itemsToUpdate.push({ productId: p.id, quantity: val });
      }
    }

    if (itemsToUpdate.length === 0) {
      setError('No quantity changes detected.');
      return;
    }

    setBusy(true);
    try {
      const res = await recordBulkOpeningStockAction({
        organizationId,
        branchId,
        items: itemsToUpdate,
      });

      if (res.success && res.data) {
        onSuccess(res.data.updatedCount);
      } else {
        setError(res.error || 'Failed to record opening stocktake.');
      }
    } catch {
      setError('An unexpected error occurred.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/45 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="stocktake-title"
        className="w-full max-w-2xl space-y-4 rounded-xl border border-slate-300 bg-white p-6 max-h-[90vh] flex flex-col shadow-xl"
      >
        <div className="border-b border-brand-line pb-3">
          <h2 id="stocktake-title" className="text-xl font-bold text-brand-navy">
            Bulk Opening Stocktake
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Branch: {branchName} · Set initial on-hand quantities for active products.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-700">Quick fill zero-stock items:</span>
            <input
              type="number"
              min="0"
              max="1000000"
              value={quickFill}
              onChange={(e) => setQuickFill(e.target.value)}
              className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
            />
            <Button type="button" variant="outline" size="sm" onClick={applyQuickFill}>
              Apply
            </Button>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={zeroOnly}
              onChange={(e) => setZeroOnly(e.target.checked)}
              className="rounded border-slate-300"
            />
            Show zero-stock only ({products.filter((p) => (p.quantity ?? 0) === 0).length})
          </label>
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 space-y-4">
          <div className="flex-1 overflow-y-auto border border-brand-line rounded-lg">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 sticky top-0">
                <tr>
                  <th className="px-4 py-2">Product</th>
                  <th className="px-4 py-2">SKU</th>
                  <th className="px-4 py-2">Current</th>
                  <th className="px-4 py-2 w-32">New Quantity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedProducts.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2 font-medium text-slate-800">{p.name}</td>
                    <td className="px-4 py-2 text-xs text-slate-500">{p.sku}</td>
                    <td className="px-4 py-2 text-slate-600">{p.quantity ?? 0}</td>
                    <td className="px-4 py-2">
                      <input
                        type="number"
                        min="0"
                        max="1000000"
                        step="0.001"
                        value={quantities[p.id] ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setQuantities((prev) => ({ ...prev, [p.id]: val }));
                        }}
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </td>
                  </tr>
                ))}
                {displayedProducts.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-4 text-center text-sm text-slate-500">
                      No matching products.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-brand-line">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy} className="bg-brand-blue hover:bg-blue-700">
              Save Opening Stock
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

function PriceHistoryModal({
  organizationId,
  onClose,
}: {
  organizationId: string;
  onClose: () => void;
}) {
  const [rows, setRows] = React.useState<PriceHistoryEntry[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reasonFilter, setReasonFilter] = React.useState<'all' | 'typo' | 'price_change'>('all');

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    getPriceHistoryAction(organizationId).then((res) => {
      if (!active) return;
      if (res.success && res.data) {
        setRows(res.data);
      } else {
        setError(res.error || 'Could not load price history.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [organizationId]);

  const filtered = rows.filter((r) => reasonFilter === 'all' || r.reason === reasonFilter);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <section className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-brand-line px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-brand-navy">Price History</h2>
            <p className="text-xs text-slate-500">
              Audit log of product price edits (typos vs. actual price changes).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={reasonFilter}
              onChange={(e) => setReasonFilter(e.target.value as any)}
              className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:border-brand-blue"
            >
              <option value="all">All Reasons</option>
              <option value="typo">Typo / Mistake</option>
              <option value="price_change">Price Increase / Decrease</option>
            </select>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-4">
          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500">Loading price history...</p>
          ) : error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No price changes recorded yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2">Reason</th>
                  <th className="px-3 py-2">Selling Price</th>
                  <th className="px-3 py-2">Cost Price</th>
                  <th className="px-3 py-2">New Stock / Expiry</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                      {new Date(row.created_at).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-brand-navy">{row.product_name}</p>
                      <p className="font-mono text-[11px] text-slate-400">{row.product_sku}</p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          row.reason === 'price_change'
                            ? 'bg-blue-50 text-brand-blue'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {row.reason === 'price_change' ? 'Price Change' : 'Typo / Mistake'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                      <span className="text-slate-400">{row.old_selling_price}</span>
                      {' → '}
                      <span className="font-semibold text-slate-900">{row.new_selling_price}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                      <span className="text-slate-400">{row.old_cost_price ?? '—'}</span>
                      {' → '}
                      <span className="font-semibold text-slate-900">{row.new_cost_price ?? '—'}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                      {row.added_quantity > 0 ? `+${row.added_quantity} units` : '—'}
                      {row.new_expiry_date ? ` · Exp: ${row.new_expiry_date}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
