'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  Barcode,
  Trash2,
  Plus,
  Minus,
  Printer,
  Clock,
  TrendingUp,
  ShoppingBag,
  RotateCcw,
  Eye,
  EyeOff,
  DollarSign,
  CheckCircle2,
} from 'lucide-react';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import {
  addScannedProduct,
  calculateDiscountedTotal,
  calculateProviderCommission,
  findProductByBarcode,
  sumTenderAmounts,
  toMinorUnits,
} from '../../lib/retail/checkout';
import type { RetailTenderMethod } from '../../lib/retail/checkout';
import { recordRetailSaleAction, getCashierSalesMetricsAction, createCustomProductAction } from '../../lib/actions/retail';
import { PosShiftDrawer } from './pos-shift-drawer';
import { maskCustomerPhone } from '../../lib/tax/country-tax-pack';
import { connectWebSerialScale } from '../../lib/hardware/scale-driver';
import { buildEscPosBytes, formatInvoiceNumber, kickCashDrawerViaSerial, printThermalReceiptIframe, sendBytesViaWebSerial } from '../../lib/hardware/escpos-bridge';
import { cacheEdgeCatalog, listPendingOfflineSales } from '../../lib/offline/edge-db';

export type Product = {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  category_name?: string | null;
  selling_price: number;
  cost_price?: number;
  quantity: number;
};

type Tender = { method: RetailTenderMethod; amount: string };

type Receipt = {
  saleId: string;
  receiptNumber: string;
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  taxTotal: number;
  total: number;
  customer: { id: string; name: string; phone: string } | null;
  tenders: Array<{ method: RetailTenderMethod; amount: number }>;
  providerSettlements: Array<{
    provider: 'uber' | 'pickme';
    commissionRate: number;
    grossAmount: number;
    commissionAmount: number;
    netSettlement: number;
  }>;
  lines: Array<{
    productId: string;
    name: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  createdAt: string;
  replayed: boolean;
};

export type SalesMetrics = {
  salesToday: number;
  grossSalesToday: number;
  salesYesterday: number;
  mySalesCountToday: number;
  totalSalesCount: number;
  currency?: string;
};

const tenderMethods: Array<{ id: RetailTenderMethod; label: string }> = [
  { id: 'cash', label: 'Cash' },
  { id: 'card', label: 'Card (processed externally)' },
  { id: 'uber', label: 'Uber' },
  { id: 'pickme', label: 'PickMe' },
];

const QUICK_DISCOUNTS = [0, 5, 10, 15, 20];

function formatReceiptTime(value: string) {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Colombo',
  }).format(new Date(value));
}

export function RetailPointOfSale({
  organizationId,
  branchId,
  organizationName,
  branchName,
  products,
  currency,
  salesPermission,
  settingsHref,
  uberCommissionRate,
  pickmeCommissionRate,
  showStockBalances = true,
  initialMetrics,
}: {
  organizationId: string;
  branchId: string | null;
  organizationName: string;
  branchName: string;
  products: Product[];
  currency: string;
  salesPermission: boolean;
  settingsHref: string;
  uberCommissionRate: number | null;
  pickmeCommissionRate: number | null;
  showStockBalances?: boolean;
  initialMetrics?: SalesMetrics;
}) {
  const router = useRouter();
  const [basket, setBasket] = React.useState<Record<string, number>>({});
  const basketRef = React.useRef<Record<string, number>>({});
  const [query, setQuery] = React.useState('');
  const deferredQuery = React.useDeferredValue(query);
  const [activeCategory, setActiveCategory] = React.useState('All');
  const [heldCarts, setHeldCarts] = React.useState<Array<{ id: string; label: string; basket: Record<string, number> }>>([]);
  const [scaleWeight, setScaleWeight] = React.useState(0);
  const [scaleTare, setScaleTare] = React.useState(0);
  const [numpadValue, setNumpadValue] = React.useState('');
  const [counterMode, setCounterMode] = React.useState<'supermarket' | 'pharmacy' | 'liquor' | 'bookstore'>('supermarket');
  const [depositCount, setDepositCount] = React.useState(0);
  const [ageVerified, setAgeVerified] = React.useState(false);
  const [doctorNote, setDoctorNote] = React.useState('');
  const [isOnline, setIsOnline] = React.useState(true);
  const [pendingOfflineCount, setPendingOfflineCount] = React.useState(0);
  const [scaleConnected, setScaleConnected] = React.useState(false);
  const [printPhysicalBill, setPrintPhysicalBill] = React.useState(true);
  const [billPreviewOpen, setBillPreviewOpen] = React.useState(false);
  const [lastReceiptCash, setLastReceiptCash] = React.useState<{ given: number; balance: number } | null>(null);
  const [lastScannedCode, setLastScannedCode] = React.useState<string | null>(null);
  const [printerStatus, setPrinterStatus] = React.useState<'idle' | 'ok' | 'error'>('idle');
  const [unmatchedBarcode, setUnmatchedBarcode] = React.useState<string | null>(null);
  const [quickName, setQuickName] = React.useState('');
  const [quickPrice, setQuickPrice] = React.useState('');
  const [quickStock, setQuickStock] = React.useState('0');
  const [quickBusy, setQuickBusy] = React.useState(false);
  const [extraProducts, setExtraProducts] = React.useState<Product[]>([]);
  const allProducts = React.useMemo(() => [...extraProducts, ...products], [extraProducts, products]);

  React.useEffect(() => {
    void cacheEdgeCatalog(organizationId, products);
    void listPendingOfflineSales().then((rows) => setPendingOfflineCount(rows.length));
    const syncNet = () => setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    syncNet();
    window.addEventListener('online', syncNet);
    window.addEventListener('offline', syncNet);
    return () => {
      window.removeEventListener('online', syncNet);
      window.removeEventListener('offline', syncNet);
    };
  }, [organizationId, products]);
  const [discountPercent, setDiscountPercent] = React.useState('0');
  const [includeCustomer, setIncludeCustomer] = React.useState(false);
  const [customerName, setCustomerName] = React.useState('');
  const [customerPhone, setCustomerPhone] = React.useState('');
  const [tenders, setTenders] = React.useState<Tender[]>([{ method: 'cash', amount: '0.00' }]);
  const [cashTendered, setCashTendered] = React.useState<string>('');
  const [showStock, setShowStock] = React.useState(showStockBalances);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<Receipt | null>(null);
  const [shiftModalOpen, setShiftModalOpen] = React.useState(false);
  const [metrics, setMetrics] = React.useState<SalesMetrics | null>(initialMetrics || null);
  const [colomboTime, setColomboTime] = React.useState('');
  const [justAddedId, setJustAddedId] = React.useState<string | null>(null);

  const scanInput = React.useRef<HTMLInputElement>(null);
  const customerPhoneInput = React.useRef<HTMLInputElement>(null);
  const payButtonRef = React.useRef<HTMLButtonElement>(null);
  const printAfterSave = React.useRef(false);

  // Live Colombo Clock
  React.useEffect(() => {
    function updateClock() {
      const now = new Date();
      setColomboTime(
        now.toLocaleTimeString('en-GB', {
          timeZone: 'Asia/Colombo',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      );
    }
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  // Fetch live cashier metrics
  const refreshMetrics = React.useCallback(async () => {
    if (!branchId) return;
    try {
      const res = await getCashierSalesMetricsAction({ organizationId, branchId });
      if (res.success && res.data) {
        setMetrics(res.data);
      }
    } catch {
      // Non-blocking
    }
  }, [organizationId, branchId]);

  React.useEffect(() => {
    if (branchId && !initialMetrics) {
      void refreshMetrics();
    }
  }, [branchId, initialMetrics, refreshMetrics]);

  const formatter = React.useMemo(
    () => new Intl.NumberFormat('en-GB', { style: 'currency', currency }),
    [currency]
  );

  // Fast O(1) Barcode & SKU Index
  const productIndex = React.useMemo(() => {
    const byBarcode = new Map<string, Product>();
    const bySku = new Map<string, Product>();
    for (const p of allProducts) {
      if (p.barcode) byBarcode.set(p.barcode.trim().toLowerCase(), p);
      if (p.sku) bySku.set(p.sku.trim().toLowerCase(), p);
    }
    return { byBarcode, bySku };
  }, [allProducts]);

  // Extract distinct categories
  const categories = React.useMemo(() => {
    const set = new Set<string>();
    for (const p of allProducts) {
      if (p.category_name && p.category_name.trim()) {
        set.add(p.category_name.trim());
      }
    }
    return ['All', ...Array.from(set).sort()];
  }, [allProducts]);

  // Cart Lines calculation
  const cartLines = React.useMemo(
    () =>
      allProducts
        .filter((product) => (basket[product.id] || 0) > 0)
        .map((product) => ({ product, quantity: basket[product.id] })),
    [basket, allProducts]
  );

  const subtotal =
    cartLines.reduce(
      (sum, line) => sum + Math.round(Number(line.product.selling_price) * line.quantity * 100),
      0
    ) / 100;

  const discount = calculateDiscountedTotal(subtotal, Number(discountPercent));

  const tenderRows =
    tenders.length === 1
      ? [{ ...tenders[0], amount: discount.total.toFixed(2) }]
      : tenders;

  const tenderedTotal = sumTenderAmounts(tenderRows);
  const remaining = Math.round((discount.total - tenderedTotal) * 100) / 100;

  // Cash change calculation
  const cashChangeDue = React.useMemo(() => {
    if (tenders.length !== 1 || tenders[0].method !== 'cash') return null;
    const tenderedVal = Number.parseFloat(cashTendered);
    if (!Number.isFinite(tenderedVal) || tenderedVal < discount.total) return null;
    return Math.round((tenderedVal - discount.total) * 100) / 100;
  }, [tenders, cashTendered, discount.total]);

  const providerSettlements = tenderRows.flatMap((tender) => {
    if (tender.method !== 'uber' && tender.method !== 'pickme') return [];
    const rate = tender.method === 'uber' ? uberCommissionRate : pickmeCommissionRate;
    const settlement = calculateProviderCommission(tender.amount, rate);
    return [{ provider: tender.method, rate, amount: Number(tender.amount) || 0, settlement }];
  });

  const missingProviderRate = providerSettlements.some((row) => row.rate === null);

  // Fast filtered catalog search
  const filteredProducts = React.useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return products.filter((product) => {
      const matchesCat = activeCategory === 'All' || product.category_name === activeCategory;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.sku.toLowerCase().includes(q) ||
        (product.barcode && product.barcode.toLowerCase().includes(q))
      );
    });
  }, [products, deferredQuery, activeCategory]);

  const holdCurrentCart = React.useCallback(() => {
    const entries = Object.keys(basketRef.current);
    if (entries.length === 0) return;
    const nextNum = heldCarts.length + 1;
    setHeldCarts((prev) => [
      ...prev,
      { id: `hold-${Date.now()}`, label: `Hold #0${nextNum}`, basket: { ...basketRef.current } },
    ]);
    basketRef.current = {};
    setBasket({});
    setNotice(`Active cart parked to Hold #0${nextNum}.`);
  }, [heldCarts.length]);

  const recallHeldCart = React.useCallback((holdId?: string) => {
    setHeldCarts((prev) => {
      if (prev.length === 0) return prev;
      const target = holdId ? prev.find((h) => h.id === holdId) : prev[0];
      if (!target) return prev;
      basketRef.current = { ...target.basket };
      setBasket({ ...target.basket });
      setNotice(`Recalled ${target.label}.`);
      return prev.filter((h) => h.id !== target.id);
    });
  }, []);

  // Zero-Mouse POS Hotkeys (TASK-4.1.3 / TASK-4.3.1)
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'F1') {
        e.preventDefault();
        scanInput.current?.focus();
      } else if (e.key === 'F2') {
        e.preventDefault();
        setIncludeCustomer(true);
        setTimeout(() => customerPhoneInput.current?.focus(), 20);
      } else if (e.key === 'F4') {
        e.preventDefault();
        const keys = Object.keys(basketRef.current);
        if (keys.length > 0) {
          const lastKey = keys[keys.length - 1];
          const next = { ...basketRef.current };
          delete next[lastKey];
          basketRef.current = next;
          setBasket(next);
        }
      } else if (e.key === 'F8') {
        e.preventDefault();
        holdCurrentCart();
      } else if (e.key === 'F9') {
        e.preventDefault();
        recallHeldCart();
      } else if (e.key === 'F10') {
        e.preventDefault();
        setDepositCount((c) => c + 1);
      } else if (e.key === 'F11') {
        e.preventDefault();
        setTenders((prev) => [{ method: 'card', amount: prev[0]?.amount || '0.00' }]);
      } else if (e.key === 'F12') {
        e.preventDefault();
        setTenders((prev) => [{ method: 'pickme', amount: prev[0]?.amount || '0.00' }]);
      } else if (e.key === ' ' && !inField) {
        e.preventDefault();
        payButtonRef.current?.click();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [holdCurrentCart, recallHeldCart]);

  React.useEffect(() => {
    if (!receipt || !printAfterSave.current) return;
    printAfterSave.current = false;
    printThermalReceiptIframe({
      storeName: organizationName,
      branchName,
      storePhone: '076 996 1564',
      receiptNumber: receipt.receiptNumber,
      createdAt: receipt.createdAt,
      currency,
      lines: receipt.lines,
      subtotal: receipt.subtotal,
      discountAmount: receipt.discountAmount,
      total: receipt.total,
      customerName: receipt.customer?.name || null,
      customerPhone: receipt.customer?.phone || null,
      tenders: receipt.tenders,
      cashTendered: lastReceiptCash?.given ?? null,
      changeDue: lastReceiptCash?.balance ?? null,
      paperWidth: 80,
    });
  }, [receipt, organizationName, branchName, currency, lastReceiptCash]);

  function triggerAddFeedback(productId: string) {
    setJustAddedId(productId);
    setTimeout(() => setJustAddedId(null), 300);
  }

  function addProduct(product: Product) {
    const result = addScannedProduct(basketRef.current, product);
    if (!result.added) {
      setError(
        result.reason === 'out_of_stock'
          ? `${product.name} is out of stock at this branch.`
          : `Only ${product.quantity} unit(s) of ${product.name} are available.`
      );
      return;
    }
    setError(null);
    basketRef.current = result.basket;
    setBasket(result.basket);
    triggerAddFeedback(product.id);
  }

  function scanBarcode(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const rawVal = event.currentTarget.value.trim();
    if (!rawVal) return;
    setLastScannedCode(rawVal);

    const lower = rawVal.toLowerCase();
    // Embedded Scale Barcode Decoder (20xxxxx / 28xxxxx 13-digit EAN)
    if (/^(20|28)\d{11}$/.test(rawVal)) {
      const plu = rawVal.slice(2, 7).replace(/^0+/, '');
      const weightKg = Math.max(0.001, Number(rawVal.slice(7, 12)) / 1000);
      const scaleMatch =
        productIndex.bySku.get(plu.toLowerCase()) ||
        productIndex.bySku.get(`uks-${plu.toLowerCase()}`) ||
        products.find((p) => p.sku.endsWith(plu) || p.barcode === rawVal);
      if (scaleMatch) {
        event.currentTarget.value = '';
        setScaleWeight(weightKg);
        const nextQty = (basketRef.current[scaleMatch.id] || 0) + weightKg;
        const updated = { ...basketRef.current, [scaleMatch.id]: Math.round(nextQty * 1000) / 1000 };
        basketRef.current = updated;
        setBasket(updated);
        triggerAddFeedback(scaleMatch.id);
        return;
      }
    }

    // Fast O(1) exact lookup by barcode or SKU
    const matched =
      productIndex.byBarcode.get(lower) ||
      productIndex.bySku.get(lower) ||
      findProductByBarcode(products, rawVal);

    event.currentTarget.value = '';

    if (!matched) {
      const partialMatches = products.filter(
        (p) =>
          p.sku.toLowerCase().includes(lower) ||
          (p.barcode && p.barcode.toLowerCase().includes(lower)) ||
          p.name.toLowerCase().includes(lower)
      );
      if (partialMatches.length === 1) {
        addProduct(partialMatches[0]);
        setQuery('');
        return;
      }
      if (partialMatches.length > 1) {
        setActiveCategory('All');
        setQuery(rawVal);
        setError(null);
        return;
      }
      setUnmatchedBarcode(rawVal);
      setQuickName('');
      setQuickPrice('');
      setQuickStock('0');
      setError(`No active product matches barcode or SKU “${rawVal}”. Quick-add it below.`);
      return;
    }
    addProduct(matched);
  }

  function changeQuantity(product: Product, delta: number) {
    const next = (basketRef.current[product.id] || 0) + delta;
    const updated = { ...basketRef.current };
    if (next <= 0) delete updated[product.id];
    else updated[product.id] = next;
    basketRef.current = updated;
    setBasket(updated);
    setError(null);
  }

  function removeProductFromCart(productId: string) {
    const updated = { ...basketRef.current };
    delete updated[productId];
    basketRef.current = updated;
    setBasket(updated);
    setError(null);
  }

  function clearBill() {
    basketRef.current = {};
    setBasket({});
    setDiscountPercent('0');
    setCashTendered('');
    setError(null);
    setNotice(null);
    if (scanInput.current) {
      scanInput.current.focus();
    }
  }

  function addTender() {
    if (tenders.length >= tenderMethods.length) return;
    const nextMethod = tenderMethods.find(
      ({ id }) => !tenders.some((tender) => tender.method === id)
    )?.id;
    if (!nextMethod) return;
    if (tenders.length === 1) {
      const firstCents = Math.floor(toMinorUnits(discount.total) / 2);
      const secondCents = toMinorUnits(discount.total) - firstCents;
      setTenders([
        { method: tenders[0].method, amount: (firstCents / 100).toFixed(2) },
        { method: nextMethod, amount: (secondCents / 100).toFixed(2) },
      ]);
      return;
    }
    const outstanding = Math.max(
      0,
      toMinorUnits(discount.total) -
        tenders.reduce((sum, tender) => sum + toMinorUnits(tender.amount), 0)
    );
    setTenders([...tenders, { method: nextMethod, amount: (outstanding / 100).toFixed(2) }]);
  }

  function updateTender(index: number, changes: Partial<Tender>) {
    setTenders((current) =>
      current.map((tender, row) => (row === index ? { ...tender, ...changes } : tender))
    );
  }

  function removeTender(index: number) {
    setTenders((current) => current.filter((_, row) => row !== index));
  }

  async function checkout(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!branchId || !salesPermission || !cartLines.length || busy) return;
    if (remaining !== 0) {
      setError(
        remaining > 0
          ? `Payment is short by ${formatter.format(remaining)}.`
          : `Payment exceeds the bill by ${formatter.format(Math.abs(remaining))}.`
      );
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await recordRetailSaleAction({
        organizationId,
        branchId,
        idempotencyKey: crypto.randomUUID(),
        discountPercent: Number(discountPercent),
        customer: includeCustomer ? { name: customerName, phone: customerPhone } : null,
        tenders: tenderRows.map(({ method, amount }) => ({ method, amount: Number(amount) })),
        lines: cartLines.map(({ product, quantity }) => ({ productId: product.id, quantity })),
      });
      if (!result.success || !result.data) {
        setError(result.error || 'Checkout could not be completed. No sale was recorded.');
        return;
      }
      const savedReceipt = result.data as Receipt;
      const givenVal = cashTendered ? Number(cashTendered) : savedReceipt.total;
      const balanceVal = cashChangeDue != null ? cashChangeDue : Math.max(0, Math.round((givenVal - savedReceipt.total) * 100) / 100);
      setLastReceiptCash({ given: givenVal, balance: balanceVal });
      setReceipt(savedReceipt);
      setBillPreviewOpen(true);
      printAfterSave.current = printPhysicalBill;
      basketRef.current = {};
      setBasket({});
      setDiscountPercent('0');
      setCashTendered('');
      setIncludeCustomer(false);
      setCustomerName('');
      setCustomerPhone('');
      setTenders([{ method: 'cash', amount: '0.00' }]);
      setQuery('');
      setNotice(
        `Sale recorded as ${savedReceipt.receiptNumber}. The receipt is ready to print again below.`
      );
      void refreshMetrics();
      router.refresh();
    } catch {
      setError('Checkout could not be completed. Refresh the page and try again.');
    } finally {
      setBusy(false);
      if (scanInput.current) {
        scanInput.current.focus();
      }
    }
  }

  return (
    <>
      <section className="print:hidden space-y-4" aria-labelledby="retail-pos-title">
        {/* Top Cashier Sales Metrics Strip - Inspired by TCloudEats */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <div className="border-r border-slate-200 pr-4">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Today&apos;s Sales
              </span>
              <span className="text-base font-bold text-brand-navy">
                {formatter.format(metrics?.grossSalesToday ?? 0)}
              </span>
              <span className="ml-1.5 text-xs text-slate-500">
                ({metrics?.salesToday ?? 0} sales)
              </span>
            </div>
            <div className="border-r border-slate-200 pr-4">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Yesterday&apos;s Sales
              </span>
              <span className="text-sm font-semibold text-slate-700">
                {formatter.format(metrics?.salesYesterday ?? 0)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Total Store Sales
              </span>
              <span className="text-sm font-semibold text-slate-700">
                {metrics?.totalSalesCount ?? 0} orders
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {colomboTime && (
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-mono font-medium text-slate-700">
                <Clock className="h-3.5 w-3.5 text-brand-blue" />
                <span>{colomboTime} • COLOMBO</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShiftModalOpen(true)}
              className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <DollarSign className="h-3.5 w-3.5" /> <span>Shift Cash Count</span>
            </button>
            <button
              type="button"
              onClick={() => setShowStock((prev) => !prev)}
              title={showStock ? 'Hide stock quantities' : 'Show stock quantities'}
              className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              {showStock ? (
                <>
                  <Eye className="h-3.5 w-3.5" /> <span>Stock visible</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5" /> <span>Stock hidden</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="sr-only">
          <h2 id="retail-pos-title">Point of sale</h2>
          <p>Scan each barcode or search the catalogue. Completed sales reduce stock atomically.</p>
        </div>

        <Alert variant="info" title="Payment and receipt">
          Cash, card, Uber and PickMe are recorded as cashier-selected payment methods. Card charges and delivery-provider payments happen outside STACK37. This prints a sales receipt; tax is not calculated.
        </Alert>

        {!salesPermission && (
          <Alert variant="warning">
            Your role does not have checkout permission. An administrator can assign the Cashier role.
          </Alert>
        )}
        {!branchId && <Alert variant="warning">Choose an assigned branch before checkout.</Alert>}
        {error && <Alert variant="error" title="Checkout needs attention">{error}</Alert>}
        {unmatchedBarcode && branchId && (
          <div className="rounded-xl border border-brand-blue/40 bg-blue-50/60 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-brand-navy">
                Quick Import Scanned Barcode: <span className="font-mono text-brand-blue">{unmatchedBarcode}</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  setUnmatchedBarcode(null);
                  setError(null);
                }}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Dismiss
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_130px_100px_auto]">
              <input
                type="text"
                autoFocus
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
                placeholder="Product Name (e.g. Anchor Milk 400g)"
                className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs outline-none focus:border-brand-blue"
              />
              <input
                type="number"
                step="0.01"
                min="0"
                value={quickPrice}
                onChange={(e) => setQuickPrice(e.target.value)}
                placeholder={`Price (${currency})`}
                className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-mono outline-none focus:border-brand-blue"
              />
              <input
                type="number"
                step="1"
                min="0"
                value={quickStock}
                onChange={(e) => setQuickStock(e.target.value)}
                placeholder="Stock"
                className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-mono outline-none focus:border-brand-blue"
              />
              <Button
                type="button"
                size="sm"
                disabled={quickBusy || !quickName.trim() || !quickPrice}
                onClick={async () => {
                  const parsedPrice = Number(quickPrice);
                  if (!quickName.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 0) return;
                  setQuickBusy(true);
                  const res = await createCustomProductAction({
                    organizationId,
                    branchId,
                    name: quickName.trim(),
                    sellingPrice: parsedPrice,
                    costPrice: 0,
                    barcode: unmatchedBarcode,
                    sku: null,
                    categoryName: null,
                    initialStock: Number(quickStock) || 0,
                  });
                  setQuickBusy(false);
                  if (res.success && res.data) {
                    const created: Product = {
                      id: String(res.data.id),
                      name: String(res.data.name || quickName.trim()),
                      sku: String(res.data.sku || unmatchedBarcode),
                      barcode: unmatchedBarcode,
                      selling_price: parsedPrice,
                      quantity: Number(quickStock) || 0,
                    };
                    setExtraProducts((prev) => [created, ...prev]);
                    addProduct(created);
                    setUnmatchedBarcode(null);
                    setError(null);
                    setNotice(`Imported “${created.name}” and added to bill.`);
                    router.refresh();
                  } else {
                    setError(res.error || 'Could not import product.');
                  }
                }}
              >
                {quickBusy ? 'Saving…' : 'Save & Add to Bill'}
              </Button>
            </div>
          </div>
        )}
        {notice && (
          <Alert variant="success" title="Sale completed">
            {notice}
            {receipt && (
              <Button type="button" variant="outline" className="ml-3" onClick={() => window.print()}>
                Print receipt again
              </Button>
            )}
          </Alert>
        )}

        <div className="grid gap-4 lg:grid-cols-[62%_38%]">
          {/* Left Column: Fast Barcode Scanner, Search, Categories, & Catalog */}
          <div className="min-w-0 space-y-3">
            {/* Held Carts & Hotkeys Bar (TASK-4.3.1) */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-brand-blue px-2.5 py-1 font-semibold text-white">
                  Cart #01
                </span>
                {heldCarts.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => recallHeldCart(h.id)}
                    className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    {h.label} ({Object.keys(h.basket).length})
                  </button>
                ))}
                <button
                  type="button"
                  onClick={holdCurrentCart}
                  disabled={Object.keys(basket).length === 0}
                  className="rounded-md border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Hold [F8]
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500">
                <select
                  aria-label="Counter mode"
                  value={counterMode}
                  onChange={(e) => {
                    setCounterMode(e.target.value as any);
                    setAgeVerified(false);
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 font-sans text-[11px] font-semibold text-slate-700"
                >
                  <option value="supermarket">Supermarket</option>
                  <option value="pharmacy">Pharmacy (FEFO)</option>
                  <option value="liquor">Wine &amp; Liquor (18+)</option>
                  <option value="bookstore">Bookstore (ISBN)</option>
                </select>
                <span>[F1] Scan</span>
                <span>[F2] Cust</span>
                <span>[F4] Void</span>
                <span>[F10] Deposit</span>
                <span>[F11] Card</span>
                <span>[F12] QR</span>
              </div>
            </div>

            {/* High-speed Barcode Scanner Box */}
            <div className="relative rounded-xl border-2 border-brand-blue bg-white p-3 shadow-xs">
              <label htmlFor="pos-barcode-scanner" className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-blue">
                <Barcode className="h-4 w-4" /> Scan barcode or SKU
              </label>
              <div className="relative mt-1">
                <input
                  id="pos-barcode-scanner"
                  ref={scanInput}
                  autoFocus
                  type="text"
                  aria-label="Scan barcode"
                  placeholder="Scan a product barcode and press Enter"
                  onKeyDown={scanBarcode}
                  className="min-h-11 w-full rounded-lg border border-slate-300 bg-slate-50/50 px-3 pr-10 text-base font-mono outline-none focus:border-brand-blue focus:bg-white focus:ring-2 focus:ring-brand-blue/20"
                />
                <span className="pointer-events-none absolute right-3 top-3 text-xs font-semibold text-slate-400">
                  ↵ Enter
                </span>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                aria-label="Search name, SKU or barcode"
                placeholder="Search products by name, SKU or barcode..."
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
              />
            </div>

            {/* Category Filter Strip */}
            {categories.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
                {categories.map((cat) => {
                  const active = activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-brand-blue text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Product Grid / Cards Catalog */}
            <div className="max-h-[58vh] overflow-y-auto rounded-xl border border-brand-line bg-slate-50/50 p-2">
              <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-2.5">
                {filteredProducts.slice(0, 60).map((product) => {
                  const qtyInCart = basket[product.id] || 0;
                  const isPulsing = justAddedId === product.id;
                  const isOutOfStock = product.quantity <= 0;
                  const isMaxInCart = qtyInCart >= product.quantity;

                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={!salesPermission}
                      onClick={() => addProduct(product)}
                      className={`relative flex flex-col justify-between rounded-xl border bg-white p-3 text-left transition-all cursor-pointer active:scale-[0.98] min-h-[96px] ${
                        isOutOfStock
                          ? 'border-amber-200 hover:border-brand-blue hover:shadow-xs'
                          : 'border-slate-200 hover:border-brand-blue hover:shadow-xs'
                      } ${isPulsing ? 'ring-2 ring-emerald-500 scale-[0.97]' : ''}`}
                    >
                      {qtyInCart > 0 && (
                        <span className="absolute right-2 top-2 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-blue px-1.5 text-[11px] font-bold text-white shadow-xs">
                          {qtyInCart}
                        </span>
                      )}
                      <div>
                        <h4 className="line-clamp-2 pr-5 text-xs font-semibold text-brand-navy">
                          {product.name}
                        </h4>
                        <p className="mt-1 text-[11px] font-mono text-slate-500">
                          {product.sku}
                        </p>
                      </div>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="text-xs font-bold text-slate-900">
                          {formatter.format(Number(product.selling_price))}
                        </span>
                        {showStock && (
                          <span
                            className={`text-[10px] font-semibold ${
                              isOutOfStock
                                ? 'text-rose-600'
                                : product.quantity <= 5
                                ? 'text-amber-600'
                                : 'text-slate-500'
                            }`}
                          >
                            {isOutOfStock ? 'Out of stock' : `${product.quantity} in stock`}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
              {!filteredProducts.length && (
                <div className="p-8 text-center text-sm text-slate-500">
                  No matching active products at this branch.
                </div>
              )}
            </div>
          </div>

          {/* Right Column: UK Super Bill & Checkout Form */}
          <form
            onSubmit={checkout}
            className="flex flex-col justify-between rounded-xl border border-brand-line bg-white p-4 shadow-xs"
          >
            <div className="space-y-4">
              {/* Live Scale Strip & Tactile Numpad (TASK-4.3.1) */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 font-mono font-semibold text-slate-800">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span>{Math.max(0, scaleWeight - scaleTare).toFixed(3)} kg</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setScaleWeight(0);
                        setScaleTare(0);
                      }}
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Zero
                    </button>
                    <button
                      type="button"
                      onClick={() => setScaleTare(scaleWeight)}
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Tare
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await connectWebSerialScale((r) => setScaleWeight(r.weightKg));
                          setScaleConnected(true);
                        } catch (err: any) {
                          setError(err?.message || 'Scale connection cancelled.');
                        }
                      }}
                      className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                        scaleConnected
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {scaleConnected ? 'Scale Live' : 'Scale'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void kickCashDrawerViaSerial()}
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Drawer
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const testBytes = buildEscPosBytes({
                            storeName: organizationName,
                            branchName,
                            receiptNumber: 'TEST-PRINT-OK',
                            createdAt: new Date().toISOString(),
                            currency,
                            lines: [{ name: 'Printer Hardware Test', quantity: 1, unitPrice: 0, lineTotal: 0 }],
                            subtotal: 0,
                            discountAmount: 0,
                            total: 0,
                            paperWidth: 80,
                            openDrawer: false,
                          });
                          const sent = await sendBytesViaWebSerial(testBytes);
                          if (!sent) {
                            printThermalReceiptIframe({
                              storeName: organizationName,
                              branchName,
                              receiptNumber: 'TEST-PRINT-OK',
                              createdAt: new Date().toISOString(),
                              currency,
                              lines: [{ name: 'XP-365B Printer Test', quantity: 1, unitPrice: 0, lineTotal: 0 }],
                              subtotal: 0,
                              discountAmount: 0,
                              total: 0,
                              paperWidth: 80,
                            });
                          }
                          setPrinterStatus('ok');
                          setNotice('Printer test sent successfully.');
                        } catch {
                          printThermalReceiptIframe({
                            storeName: organizationName,
                            branchName,
                            receiptNumber: 'TEST-PRINT-OK',
                            createdAt: new Date().toISOString(),
                            currency,
                            lines: [{ name: 'XP-365B Printer Test', quantity: 1, unitPrice: 0, lineTotal: 0 }],
                            subtotal: 0,
                            discountAmount: 0,
                            total: 0,
                            paperWidth: 80,
                          });
                          setPrinterStatus('ok');
                        }
                      }}
                      className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                        printerStatus === 'ok'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {printerStatus === 'ok' ? 'Printer OK' : 'Test Print'}
                    </button>
                    <span
                      title={lastScannedCode ? `Last scan: ${lastScannedCode}` : 'Scan any barcode into the scanner box to test'}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        lastScannedCode ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {lastScannedCode ? `Scanner OK (${lastScannedCode.slice(0, 10)})` : 'Scanner Ready'}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        isOnline ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {isOnline ? 'Edge Online' : `Offline (${pendingOfflineCount})`}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    readOnly
                    value={numpadValue}
                    placeholder="Qty / Disc"
                    className="h-8 w-24 rounded border border-slate-300 bg-white px-2 font-mono text-xs text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = Number(numpadValue);
                      const keys = Object.keys(basketRef.current);
                      if (Number.isFinite(val) && val > 0 && keys.length > 0) {
                        const lastId = keys[keys.length - 1];
                        const updated = { ...basketRef.current, [lastId]: val };
                        basketRef.current = updated;
                        setBasket(updated);
                      }
                      setNumpadValue('');
                    }}
                    className="h-8 rounded border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    QTY ×
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const val = Number(numpadValue);
                      if (Number.isFinite(val) && val >= 0 && val <= 100) {
                        setDiscountPercent(String(val));
                      }
                      setNumpadValue('');
                    }}
                    className="h-8 rounded border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Disc %
                  </button>
                  <button
                    type="button"
                    onClick={() => setNumpadValue('')}
                    className="h-8 rounded border border-slate-300 bg-white px-2 text-[11px] font-medium text-slate-500 hover:bg-slate-100"
                  >
                    C
                  </button>
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.', '⌫'].map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        setNumpadValue((prev) => (k === '⌫' ? prev.slice(0, -1) : prev + k))
                      }
                      className="h-7 rounded border border-slate-200 bg-white font-mono text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      {k}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bill Header */}
              <div className="flex items-center justify-between border-b border-brand-line pb-3">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-5 w-5 text-brand-blue" />
                  <h3 className="font-bold text-brand-navy">UK Super Bill</h3>
                  <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-bold text-brand-blue">
                    {cartLines.length} {cartLines.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                {cartLines.length > 0 && (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        printThermalReceiptIframe({
                          storeName: organizationName,
                          branchName,
                          receiptNumber: 'BILL-PREVIEW',
                          createdAt: new Date().toISOString(),
                          currency,
                          lines: cartLines.map(({ product, quantity }) => ({
                            name: product.name,
                            quantity,
                            unitPrice: product.selling_price,
                            lineTotal: Math.round(product.selling_price * quantity * 100) / 100,
                          })),
                          subtotal,
                          discountAmount: discount.discountAmount,
                          total: discount.total,
                          customerName: includeCustomer ? customerName || null : null,
                          customerPhone: includeCustomer ? customerPhone || null : null,
                          cashTendered: cashTendered ? Number(cashTendered) : null,
                          changeDue: cashChangeDue,
                          paperWidth: 80,
                        })
                      }
                      className="flex items-center gap-1 text-xs font-semibold text-brand-blue hover:underline cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" /> Print Bill
                    </button>
                    <button
                      type="button"
                      onClick={clearBill}
                      className="flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-800 transition cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Clear Bill
                    </button>
                  </div>
                )}
              </div>

              {/* Bill Cart Items */}
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {cartLines.length ? (
                  cartLines.map(({ product, quantity }) => (
                    <div
                      key={product.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/60 p-2 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-brand-navy">
                          {product.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatter.format(Number(product.selling_price))} ea
                        </p>
                      </div>

                      {/* Quantity Stepper */}
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Remove one ${product.name}`}
                          onClick={() => changeQuantity(product, -1)}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-6 text-center text-xs font-bold font-mono">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Add one ${product.name}`}
                          disabled={quantity >= product.quantity}
                          onClick={() => changeQuantity(product, 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      {/* Line Total & Remove Item Button */}
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="min-w-16 text-right text-xs font-bold text-slate-900 font-mono">
                          {formatter.format(Number(product.selling_price) * quantity)}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${product.name} from bill`}
                          onClick={() => removeProductFromCart(product.id)}
                          className="text-slate-400 hover:text-rose-600 transition p-1 cursor-pointer"
                          title="Remove from cart"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center">
                    <p className="text-sm font-medium text-slate-500">
                      Scan or select products to build bill
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Hardware barcode scanner is live and ready
                    </p>
                  </div>
                )}
              </div>

              {/* Customer Details Accordion (Optional) */}
              <fieldset className="space-y-2 border-t border-brand-line pt-3">
                <legend className="font-semibold text-xs uppercase tracking-wider text-slate-600">
                  Customer details (optional)
                </legend>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={Object.keys(basket).length === 0}
                    checked={includeCustomer}
                    onChange={(event) => setIncludeCustomer(event.target.checked)}
                    className="h-3.5 w-3.5 rounded-sm accent-brand-blue disabled:opacity-40"
                  />
                  <span>
                    {Object.keys(basket).length === 0
                      ? 'Scan at least 1 item to attach a customer (Default: Customer Walking)'
                      : 'Add a customer to this receipt (Default: Customer Walking)'}
                  </span>
                </label>
                {includeCustomer && (
                  <div className="grid gap-2 pt-1 sm:grid-cols-2">
                    <label className="block space-y-1 text-xs font-medium text-slate-600">
                      Customer name
                      <input
                        ref={customerPhoneInput}
                        required
                        minLength={1}
                        maxLength={160}
                        autoComplete="name"
                        value={customerName}
                        onChange={(event) => setCustomerName(event.target.value)}
                        className="min-h-9 w-full rounded-md border border-slate-300 px-2 text-xs"
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-medium text-slate-600">
                      Phone number
                      <input
                        ref={customerPhoneInput}
                        required
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={customerPhone}
                        onChange={(event) => setCustomerPhone(event.target.value)}
                        className="min-h-9 w-full rounded-md border border-slate-300 px-2 text-xs"
                        placeholder="+94 77 123 4567"
                      />
                    </label>
                  </div>
                )}
              </fieldset>

              {/* Discount Selector */}
              <div className="space-y-1.5 border-t border-brand-line pt-3">
                <div className="flex items-center justify-between">
                  <label htmlFor="pos-discount-input" className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Order discount (%)
                  </label>
                  <div className="flex gap-1">
                    {QUICK_DISCOUNTS.map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setDiscountPercent(String(pct))}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                          discountPercent === String(pct)
                            ? 'bg-brand-blue text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  id="pos-discount-input"
                  type="number"
                  min="0"
                  max="20"
                  step="0.01"
                  value={discountPercent}
                  onChange={(event) => setDiscountPercent(event.target.value)}
                  className="min-h-9 w-full rounded-md border border-slate-300 px-2 text-xs"
                />
              </div>

              {/* Subtotal, Discount & Total Due Summary */}
              <div className="space-y-1 rounded-lg bg-slate-50 p-2.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatter.format(subtotal)}</span>
                </div>
                {Number(discountPercent) > 0 && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>
                      Discount ({Math.min(20, Math.max(0, Number(discountPercent) || 0))}%)
                    </span>
                    <span>−{formatter.format(discount.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-bold text-brand-navy">
                  <span>Total due</span>
                  <span className="text-base text-brand-blue">
                    {formatter.format(discount.total)}
                  </span>
                </div>
              </div>

              {/* Payment Tender Selection */}
              <fieldset className="space-y-2 border-t border-brand-line pt-2">
                <legend className="font-semibold text-xs uppercase tracking-wider text-slate-600">
                  Payment
                </legend>
                {tenders.map((tender, index) => (
                  <div
                    key={tender.method}
                    className="grid grid-cols-[minmax(0,1fr)_minmax(95px,0.8fr)_auto] items-end gap-2"
                  >
                    <label className="min-w-0 space-y-1 text-xs font-medium text-slate-600">
                      <span>{tenders.length > 1 ? `Payment ${index + 1}` : 'Payment method'}</span>
                      <select
                        value={tender.method}
                        onChange={(event) =>
                          updateTender(index, { method: event.target.value as RetailTenderMethod })
                        }
                        className="min-h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-xs"
                      >
                        {tenderMethods
                          .filter(
                            ({ id }) =>
                              id === tender.method ||
                              !tenders.some((row, rowIndex) => rowIndex !== index && row.method === id)
                          )
                          .map(({ id, label }) => (
                            <option key={id} value={id}>
                              {label}
                            </option>
                          ))}
                      </select>
                    </label>

                    <label className="min-w-0 space-y-1 text-xs font-medium text-slate-600">
                      <span>Amount</span>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        disabled={tenders.length === 1}
                        value={tenders.length === 1 ? discount.total.toFixed(2) : tender.amount}
                        onChange={(event) => updateTender(index, { amount: event.target.value })}
                        className="min-h-9 w-full rounded-md border border-slate-300 px-2 text-xs disabled:bg-slate-100"
                      />
                    </label>

                    {tenders.length > 1 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`Remove payment ${index + 1}`}
                        onClick={() => removeTender(index)}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                ))}

                {/* Cash Change Calculator (Single Cash Tender) */}
                {tenders.length === 1 && tenders[0].method === 'cash' && discount.total > 0 && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-700">Cash Given by Customer:</span>
                      <input
                        type="number"
                        min={discount.total}
                        step="0.01"
                        placeholder={discount.total.toFixed(2)}
                        value={cashTendered}
                        onChange={(e) => setCashTendered(e.target.value)}
                        className="w-24 rounded border border-slate-300 bg-white px-2 py-0.5 text-right font-mono text-xs"
                      />
                    </div>
                    {cashChangeDue !== null && (
                      <div className="flex items-center justify-between font-bold text-emerald-800 pt-1 border-t border-slate-200">
                        <span>Change to Return:</span>
                        <span className="text-sm">{formatter.format(cashChangeDue)}</span>
                      </div>
                    )}
                  </div>
                )}

                {tenders.length < tenderMethods.length && (
                  <Button type="button" variant="outline" size="sm" onClick={addTender}>
                    Add split payment
                  </Button>
                )}

                {tenders.length > 1 && (
                  <p
                    role="status"
                    className={`text-xs ${
                      remaining === 0 ? 'text-emerald-800' : 'text-amber-800'
                    }`}
                  >
                    {remaining === 0
                      ? 'Payment matches the bill.'
                      : remaining > 0
                      ? `${formatter.format(remaining)} still due.`
                      : `${formatter.format(Math.abs(remaining))} over the bill.`}
                  </p>
                )}

                {providerSettlements.length > 0 && (
                  <div className="space-y-1 border-t border-brand-line pt-2 text-xs">
                    <p className="font-medium text-brand-navy">Provider commission and payout</p>
                    {providerSettlements.map((row) => (
                      <div key={row.provider} className="space-y-0.5">
                        <p className="font-medium capitalize text-slate-700">
                          {row.provider}{' '}
                          {row.rate === null ? 'rate not set' : `(${row.rate}%)`}
                        </p>
                        {row.settlement ? (
                          <>
                            <p className="flex justify-between text-slate-500">
                              <span>Commission</span>
                              <span>−{formatter.format(row.settlement.commission)}</span>
                            </p>
                            <p className="flex justify-between font-semibold text-slate-800">
                              <span>Estimated payout</span>
                              <span>{formatter.format(row.settlement.netSettlement)}</span>
                            </p>
                          </>
                        ) : (
                          <p className="text-amber-800">
                            Set this provider’s rate in{' '}
                            <Link href={settingsHref} className="font-medium underline">
                              Settings
                            </Link>{' '}
                            before checkout.
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </fieldset>
            </div>

            {/* Industry-Adaptive Counter Controls & Deposit Return (TASK-4.3.1) */}
            {(depositCount > 0 || counterMode === 'liquor' || counterMode === 'pharmacy') && (
              <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs">
                {depositCount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700 font-semibold">
                    <span>Empty Bottle / Crate Deposit Return (×{depositCount})</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono">-{(depositCount * 50).toFixed(2)}</span>
                      <button
                        type="button"
                        onClick={() => setDepositCount(0)}
                        className="text-[11px] text-rose-600 hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}
                {counterMode === 'pharmacy' && (
                  <input
                    type="text"
                    value={doctorNote}
                    onChange={(e) => setDoctorNote(e.target.value)}
                    placeholder="Prescribing Doctor / Rx Note (optional)"
                    className="min-h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs"
                  />
                )}
                {counterMode === 'liquor' && (
                  <label className="flex items-center gap-2 font-semibold text-amber-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ageVerified}
                      onChange={(e) => setAgeVerified(e.target.checked)}
                      className="h-4 w-4 accent-brand-blue"
                    />
                    <span>Customer Age Verified (18+ / 21+ Legal Gate)</span>
                  </label>
                )}
              </div>
            )}

            {/* Complete Sale Action */}
            <div className="mt-4 pt-3 border-t border-brand-line space-y-2">
              <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                <span className="font-medium">Print Physical Bill on Checkout</span>
                <input
                  type="checkbox"
                  checked={printPhysicalBill}
                  onChange={(e) => setPrintPhysicalBill(e.target.checked)}
                  className="h-4 w-4 accent-brand-blue"
                />
              </label>
              <Button
                ref={payButtonRef}
                type="submit"
                className="w-full min-h-11 font-bold text-sm bg-brand-blue hover:bg-blue-700 shadow-md transition"
                disabled={
                  !salesPermission ||
                  !branchId ||
                  !cartLines.length ||
                  (counterMode === 'liquor' && !ageVerified) ||
                  (includeCustomer && (!customerName.trim() || !customerPhone.trim())) ||
                  remaining !== 0 ||
                  missingProviderRate ||
                  busy
                }
                isLoading={busy}
              >
                {printPhysicalBill ? 'Complete Sale & Print Physical Bill [SPACE]' : 'Complete Sale (Paperless) [SPACE]'}
              </Button>
              {receipt && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      printThermalReceiptIframe({
                        storeName: organizationName,
                        branchName,
                        receiptNumber: receipt.receiptNumber,
                        createdAt: receipt.createdAt,
                        currency,
                        lines: receipt.lines,
                        subtotal: receipt.subtotal,
                        discountAmount: receipt.discountAmount,
                        total: receipt.total,
                        customerName: receipt.customer?.name || null,
                        customerPhone: receipt.customer?.phone || null,
                        tenders: receipt.tenders,
                        paperWidth: 80,
                      })
                    }
                  >
                    <Printer className="h-3.5 w-3.5 mr-1" /> Physical Bill
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      const bytes = buildEscPosBytes({
                        storeName: organizationName,
                        branchName,
                        receiptNumber: receipt.receiptNumber,
                        createdAt: receipt.createdAt,
                        currency,
                        lines: receipt.lines,
                        subtotal: receipt.subtotal,
                        discountAmount: receipt.discountAmount,
                        total: receipt.total,
                        paperWidth: 80,
                        openDrawer: true,
                      });
                      await sendBytesViaWebSerial(bytes);
                    }}
                  >
                    <Printer className="h-3.5 w-3.5 mr-1" /> ESC/POS 80mm
                  </Button>
                </div>
              )}
            </div>
          </form>
        </div>
      </section>

      {/* On-Screen Bill Preview Modal */}
      {receipt && billPreviewOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4 print:hidden">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-brand-navy">Bill Preview</h3>
              <button
                type="button"
                onClick={() => setBillPreviewOpen(false)}
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-4 font-mono text-xs text-slate-900 space-y-2">
              <div className="text-center">
                <img
                  src="/bella-italia-bw.png"
                  alt="Bella Italia"
                  className="mx-auto mb-1.5 max-h-14 w-auto grayscale contrast-150"
                />
                <p className="text-sm font-bold">{organizationName}</p>
                <p className="text-[11px] text-slate-600">{branchName}</p>
                <p className="text-[11px] text-slate-600">Tel: 076 996 1564</p>
                <p className="mt-1 font-bold">{formatInvoiceNumber(receipt.receiptNumber)}</p>
                <p className="text-[10px] text-slate-500">{formatReceiptTime(receipt.createdAt)}</p>
                {receipt.customer && (
                  <p className="mt-1 text-[11px]">
                    Customer: {receipt.customer.name} ({maskCustomerPhone(receipt.customer.phone)})
                  </p>
                )}
              </div>
              <div className="border-t border-dashed border-slate-300 pt-2 space-y-1">
                {receipt.lines.map((l) => (
                  <div key={l.productId} className="flex justify-between gap-2">
                    <span className="truncate">
                      {l.name} ({l.quantity}×{l.unitPrice.toFixed(2)})
                    </span>
                    <span className="shrink-0 font-semibold">{l.lineTotal.toFixed(2)}</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-dashed border-slate-300 pt-2 space-y-1">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{currency} {receipt.subtotal.toFixed(2)}</span>
                </div>
                {receipt.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span>-{currency} {receipt.discountAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold border-t border-slate-300 pt-1">
                  <span>TOTAL</span>
                  <span>{currency} {receipt.total.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-700">
                  <span>Paid By</span>
                  <span className="font-bold uppercase">
                    {receipt.tenders.map((t) => t.method).join(' + ')}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-700">
                  <span>Given Money</span>
                  <span>{currency} {(lastReceiptCash?.given ?? receipt.total).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-xs font-bold text-slate-900">
                  <span>Balance</span>
                  <span>{currency} {(lastReceiptCash?.balance ?? 0).toFixed(2)}</span>
                </div>
              </div>
              <div className="border-t border-dashed border-slate-300 pt-2 text-center text-[11px] font-bold">
                Thank you for shopping with us!
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                onClick={() =>
                  void printThermalReceiptIframe({
                    storeName: organizationName,
                    branchName,
                    storePhone: '076 996 1564',
                    receiptNumber: receipt.receiptNumber,
                    createdAt: receipt.createdAt,
                    currency,
                    lines: receipt.lines,
                    subtotal: receipt.subtotal,
                    discountAmount: receipt.discountAmount,
                    total: receipt.total,
                    customerName: receipt.customer?.name || null,
                    customerPhone: receipt.customer?.phone || null,
                    tenders: receipt.tenders,
                    cashTendered: lastReceiptCash?.given ?? null,
                    changeDue: lastReceiptCash?.balance ?? null,
                    paperWidth: 80,
                  })
                }
              >
                <Printer className="h-3.5 w-3.5 mr-1" /> Print Physical Bill
              </Button>
              <Button type="button" variant="outline" onClick={() => setBillPreviewOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Receipt */}
      {receipt && (
        <section
          id="retail-sale-receipt"
          aria-label="Printable sale receipt"
          className="hidden print:block print:p-5"
        >
          <header className="mb-5 text-center">
            <p className="text-lg font-bold">{organizationName}</p>
            <p>{branchName}</p>
            <h2 className="mt-4 text-xl font-bold">Sales receipt</h2>
            <p className="mt-2">{receipt.receiptNumber}</p>
            <p>{formatReceiptTime(receipt.createdAt)}</p>
          </header>
          {receipt.customer ? (
            <section className="mb-4 border-y border-black py-3">
              <p>Customer: {receipt.customer.name}</p>
              <p>Phone: {maskCustomerPhone(receipt.customer.phone)}</p>
            </section>
          ) : (
            <section className="mb-4 border-y border-black py-3">
              <p>Customer: Customer Walking</p>
            </section>
          )}
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-black text-left">
                <th className="py-2">Item</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Price</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {receipt.lines.map((line) => (
                <tr key={`${receipt.saleId}-${line.productId}`} className="border-b border-slate-300">
                  <td className="py-2 pr-2">
                    {line.name}
                    <span className="block text-xs">{line.sku}</span>
                  </td>
                  <td className="py-2 text-right">{line.quantity}</td>
                  <td className="py-2 text-right">{formatter.format(line.unitPrice)}</td>
                  <td className="py-2 text-right">{formatter.format(line.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="ml-auto mt-4 max-w-64 space-y-1 text-sm">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd>{formatter.format(receipt.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Discount ({receipt.discountPercent}%)</dt>
              <dd>−{formatter.format(receipt.discountAmount)}</dd>
            </div>
            <div className="flex justify-between border-t border-black pt-2 text-base font-bold">
              <dt>Total</dt>
              <dd>{formatter.format(receipt.total)}</dd>
            </div>
          </dl>
          <section className="mt-5 border-t border-black pt-3 text-sm">
            <p className="mb-2 font-semibold">Payment</p>
            {receipt.tenders.map((tender) => (
              <p
                key={`${receipt.saleId}-${tender.method}`}
                className="flex justify-between"
              >
                <span>
                  {tenderMethods.find(({ id }) => id === tender.method)?.label || tender.method}
                </span>
                <span>{formatter.format(tender.amount)}</span>
              </p>
            ))}
          </section>
          {receipt.providerSettlements.length > 0 && (
            <section className="mt-4 border-t border-black pt-3 text-sm">
              <p className="mb-2 font-semibold">Provider commission (store record)</p>
              {receipt.providerSettlements.map((settlement) => (
                <div key={`${receipt.saleId}-${settlement.provider}`}>
                  <p className="flex justify-between">
                    <span>
                      {settlement.provider === 'uber' ? 'Uber' : 'PickMe'} commission (
                      {settlement.commissionRate}%)
                    </span>
                    <span>{formatter.format(settlement.commissionAmount)}</span>
                  </p>
                  <p className="flex justify-between">
                    <span>Estimated payout</span>
                    <span>{formatter.format(settlement.netSettlement)}</span>
                  </p>
                </div>
              ))}
            </section>
          )}
          <footer className="mt-8 border-t border-black pt-4 text-center text-xs">
            <p>Thank you for shopping with us.</p>
            <p className="mt-2">This is a sales receipt, not a tax invoice.</p>
          </footer>
        </section>
      )}
      {shiftModalOpen && branchId && (
        <PosShiftDrawer
          organizationId={organizationId}
          branchId={branchId}
          currency={currency}
          onClose={() => setShiftModalOpen(false)}
        />
      )}
    </>
  );
}
