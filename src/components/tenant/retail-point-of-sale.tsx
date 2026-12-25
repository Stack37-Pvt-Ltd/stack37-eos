'use client';

import * as React from 'react';
import { lookupBarcodeDetails } from '../../lib/barcode-lookup';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { getSaleForEditAction, updateRetailSaleAction } from '../../lib/actions/sales-manager';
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
  Keyboard,
  X,
  Banknote,
  CreditCard,
  UserCheck,
  Landmark,
  Bike,
  Car,
  FileText,
  Layers,
  Coffee,
  Play,
  Square,
  ArrowUpFromLine,
  Tag,
  Lock,
} from 'lucide-react';
import { createClient } from '../../lib/supabase/client';
import { idbGet } from '../../lib/cache/idb-cache';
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
import { processRetailRefundAction, recordRetailSaleAction, getCashierSalesMetricsAction, createCustomProductAction, upsertRetailCustomerAction, recordInternalExpenseAction, recordCashDropAction } from '../../lib/actions/retail';
import { PosShiftDrawer } from './pos-shift-drawer';
import { maskCustomerPhone } from '../../lib/tax/country-tax-pack';
import { connectWebSerialScale } from '../../lib/hardware/scale-driver';
import { buildEscPosBytes, connectWebUsbPrinter, getConnectedUsbPrinterLabel, hasCachedSilentPrinter, kickCashDrawerViaSerial, preloadReceiptLogo, printThermalReceiptIframe, sendBytesViaWebSerial } from '../../lib/hardware/escpos-bridge';
import { buildSaleReceiptPayload } from '../../lib/hardware/receipt-builder';
import { BillPreviewModal } from '../shared/bill-preview-modal';
import { getBillSettings } from '../../lib/hardware/bill-settings';
import { broadcastOrgSync, useOrgRealtimeSync } from '../../lib/realtime/org-sync';
import { getCustomerDisplaySettings } from '../../lib/hardware/display-settings';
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
  providerInvoiceNumber?: string | null;
  chequeNumber?: string | null;
  chequeBank?: string | null;
  chequeDate?: string | null;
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
  { id: 'card', label: 'Card' },
  { id: 'credit', label: 'Credit' },
  { id: 'bank_transfer', label: 'Account Transfer' },
  { id: 'pickme', label: 'PickMe' },
  { id: 'uber', label: 'Uber' },
  { id: 'cheque', label: 'Cheque' },
];

const QUICK_DISCOUNTS = [0, 5, 7.5, 10];
const DEFAULT_CASHIER_DISCOUNT_LIMIT = 10;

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
  initialRecentBills = [],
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
  initialRecentBills?: Array<{ id: string; receipt_number: string; created_at: string; total: number; customer_name: string | null; customer_phone?: string | null; customer_loyalty_points?: number | null; payment_method?: string | null }>;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editSaleId = searchParams?.get('editSaleId') || null;
  const [editingSale, setEditingSale] = React.useState<{ id: string; receiptNumber: string } | null>(null);

  React.useEffect(() => {
    if (!editSaleId) {
      setEditingSale(null);
      return;
    }
    let cancelled = false;
    void getSaleForEditAction(organizationId, editSaleId).then((res) => {
      if (cancelled) return;
      if (!res.sale) {
        setError(res.error || 'Could not load invoice for editing.');
        return;
      }
      const nextBasket: Record<string, number> = {};
      for (const it of res.sale.items) {
        if (it.product_id && it.quantity > 0) {
          nextBasket[it.product_id] = it.quantity;
        }
      }
      setBasket(nextBasket);
      if (res.sale.customer_id) setIncludeCustomer(true);
      if (res.sale.customer_name) setCustomerName(res.sale.customer_name);
      if (res.sale.customer_phone) setCustomerPhone(res.sale.customer_phone);
      if (res.sale.cash_tendered != null && res.sale.cash_tendered > 0) {
        setCashTendered(String(res.sale.cash_tendered));
      }
      if (res.sale.tenders && res.sale.tenders.length > 0) {
        setTenders(
          res.sale.tenders.map((t) => ({
            method: t.payment_method as any,
            amount: String(t.amount),
          }))
        );
      }
      setEditingSale({ id: res.sale.id, receiptNumber: res.sale.receipt_number });
    });
    return () => {
      cancelled = true;
    };
  }, [editSaleId, organizationId]);
  const [usbPrinterLabel, setUsbPrinterLabel] = React.useState<string | null>(null);
  const [usbStatusHint, setUsbStatusHint] = React.useState<string | null>(null);
  const [showMetroKeyboard, setShowMetroKeyboard] = React.useState(false);
  const [keyboardTab, setKeyboardTab] = React.useState<'abc' | '123' | 'sym'>('abc');
  const [recentBills, setRecentBills] = React.useState<
    Array<{ id: string; receipt_number: string; created_at: string; total: number; customer_name: string | null; customer_phone?: string | null; customer_loyalty_points?: number | null; payment_method?: string | null }>
  >(initialRecentBills);
  const [recentBillsLoading, setRecentBillsLoading] = React.useState(initialRecentBills.length === 0);
  const [previewBill, setPreviewBill] = React.useState<{
    id: string;
    receipt_number: string;
    created_at: string;
    payment_method: string;
    subtotal: number;
    discount_amount: number;
    loyalty_points_redeemed?: number;
    store_credit_used?: number;
    total: number;
    cash_tendered: number;
    change_due: number;
    customer_name: string | null;
    customer_phone?: string | null;
    provider_invoice_number?: string | null;
    cheque_number?: string | null;
    cheque_bank?: string | null;
    cheque_date?: string | null;
    tenders?: Array<{ payment_method: string; amount: number }>;
    items: Array<{ product_name: string; quantity: number; unit_price: number; line_total: number }>;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = React.useState(false);

  async function openRecentBillPreview(saleId: string) {
    setPreviewLoading(true);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from('retail_sales')
        .select(
          'id, receipt_number, created_at, payment_method, provider_invoice_number, cheque_number, cheque_bank, cheque_date, subtotal, discount_amount, loyalty_points_redeemed, store_credit_used, total, cash_tendered, change_due, customer_id, customers(name, phone), retail_sale_items(product_name, quantity, unit_price, line_total), retail_sale_tenders(payment_method, amount)'
        )
        .eq('id', saleId)
        .single();
      if (data) {
        const row = data as any;
        const customerObj = Array.isArray(row.customers) ? row.customers[0] : row.customers;
        let resolvedCustomerName: string | null = customerObj?.name || null;
        if (!resolvedCustomerName && !row.customer_id) {
          // Compute exact Walk-in-XXX index for that Colombo local day to match Sales Log & POS Checkout
          const saleDate = new Date(row.created_at);
          const colomboDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(saleDate);
          const dayStartIso = new Date(`${colomboDateStr}T00:00:00+05:30`).toISOString();
          const { count } = await supabase
            .from('retail_sales')
            .select('id', { count: 'exact', head: true })
            .eq('organization_id', organizationId)
            .is('customer_id', null)
            .gte('created_at', dayStartIso)
            .lte('created_at', row.created_at);
          const walkinNum = Math.max(1, count || 1);
          resolvedCustomerName = `Walk-in-${String(walkinNum).padStart(3, '0')}`;
        }
        setPreviewBill({
          id: row.id,
          receipt_number: row.receipt_number,
          created_at: row.created_at,
          payment_method: row.payment_method || 'cash',
          subtotal: Number(row.subtotal || 0),
          discount_amount: Number(row.discount_amount || 0),
          loyalty_points_redeemed: Number(row.loyalty_points_redeemed || 0),
          store_credit_used: Number(row.store_credit_used || 0),
          total: Number(row.total || 0),
          cash_tendered: Number(row.cash_tendered ?? row.total ?? 0),
          change_due: Number(row.change_due || 0),
          customer_name: resolvedCustomerName,
          customer_phone: customerObj?.phone || null,
          provider_invoice_number: row.provider_invoice_number || null,
          cheque_number: row.cheque_number || null,
          cheque_bank: row.cheque_bank || null,
          cheque_date: row.cheque_date || null,
          tenders: Array.isArray(row.retail_sale_tenders) ? row.retail_sale_tenders : [],
          items: Array.isArray(row.retail_sale_items) ? row.retail_sale_items : [],
        });
      }
    } catch {
    } finally {
      setPreviewLoading(false);
    }
  }

  React.useEffect(() => {
    let active = true;
    const cacheKey = `stackies_recent_bills_${organizationId}`;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setRecentBills(parsed);
          setRecentBillsLoading(false);
        }
      }
    } catch {}
    (async () => {
      try {
        const supabase = createClient();
        const { data } = await supabase
          .from('retail_sales')
          .select('id, receipt_number, created_at, total, payment_method, customers(name, phone, loyalty_points)')
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: false })
          .limit(20);
        if (!active) return;
        const mapped = (data || []).map((row: any) => ({
          id: row.id,
          receipt_number: row.receipt_number,
          created_at: row.created_at,
          total: Number(row.total || 0),
          customer_name: Array.isArray(row.customers) ? row.customers[0]?.name || null : row.customers?.name || null,
          customer_phone: Array.isArray(row.customers) ? row.customers[0]?.phone || null : row.customers?.phone || null,
          customer_loyalty_points: Array.isArray(row.customers)
            ? (row.customers[0]?.loyalty_points ?? null)
            : (row.customers?.loyalty_points ?? null),
          payment_method: row.payment_method || null,
        }));
        setRecentBills(mapped);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(mapped));
        } catch {}
      } catch {
        if (active) setRecentBills([]);
      } finally {
        if (active) setRecentBillsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [organizationId]);

  function handleMetroKeyPress(key: string) {
    const activeEl = document.activeElement;
    const target =
      activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement
        ? activeEl
        : scanInput.current;
    if (!target) return;

    const start = target.selectionStart ?? target.value.length;
    const end = target.selectionEnd ?? target.value.length;

    let nextVal = target.value;
    let nextPos = start;

    if (key === 'BACKSPACE') {
      if (start !== end) {
        nextVal = target.value.slice(0, start) + target.value.slice(end);
        nextPos = start;
      } else if (start > 0) {
        nextVal = target.value.slice(0, start - 1) + target.value.slice(end);
        nextPos = start - 1;
      }
    } else if (key === 'CLEAR') {
      nextVal = '';
      nextPos = 0;
    } else if (key === 'ENTER') {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
      return;
    } else {
      nextVal = target.value.slice(0, start) + key + target.value.slice(end);
      nextPos = start + key.length;
    }

    const proto = target instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    setter?.call(target, nextVal);
    target.dispatchEvent(new Event('input', { bubbles: true }));
    target.focus();
    try {
      target.setSelectionRange(nextPos, nextPos);
    } catch {}
  }

  React.useEffect(() => {
    let active = true;
    const syncUsb = () => {
      void getConnectedUsbPrinterLabel().then((label) => {
        if (active) setUsbPrinterLabel(label);
      });
    };
    syncUsb();
    const usbApi = typeof navigator !== 'undefined' ? (navigator as any).usb : null;
    usbApi?.addEventListener?.('connect', syncUsb);
    usbApi?.addEventListener?.('disconnect', syncUsb);
    return () => {
      active = false;
      usbApi?.removeEventListener?.('connect', syncUsb);
      usbApi?.removeEventListener?.('disconnect', syncUsb);
    };
  }, []);

  async function handleConnectPrinterClick() {
    setUsbStatusHint(null);
    const res = await connectWebUsbPrinter();
    if (res.ok) {
      setUsbPrinterLabel(res.label || 'USB Printer');
      setUsbStatusHint(`Connected: ${res.label || 'USB Printer'}`);
      setTimeout(() => setUsbStatusHint(null), 4000);
    } else if (!res.cancelled && res.message) {
      setUsbPrinterLabel(null);
      setUsbStatusHint(res.message);
      setTimeout(() => setUsbStatusHint(null), 7000);
    }
  }
  const [basket, setBasket] = React.useState<Record<string, number>>(() => {
    if (typeof window === 'undefined' || !organizationId) return {};
    try {
      const raw = window.localStorage.getItem(`stack37:active_cart:${organizationId}`);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  });
  const basketRef = React.useRef<Record<string, number>>(basket);

  React.useEffect(() => {
    basketRef.current = basket;
    if (typeof window === 'undefined' || !organizationId) return;
    try {
      if (Object.keys(basket).length === 0) {
        window.localStorage.removeItem(`stack37:active_cart:${organizationId}`);
      } else {
        window.localStorage.setItem(`stack37:active_cart:${organizationId}`, JSON.stringify(basket));
      }
    } catch {}
  }, [basket, organizationId]);
  const [query, setQuery] = React.useState('');
  const deferredQuery = React.useDeferredValue(query);
  const [activeCategory, setActiveCategory] = React.useState('Recent');
  const [recentProductIds, setRecentProductIds] = React.useState<string[]>([]);

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(`stackies_recent_pos_${organizationId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setRecentProductIds(parsed.filter((id) => typeof id === 'string'));
      }
    } catch {}
  }, [organizationId]);
  const [heldCarts, setHeldCarts] = React.useState<Array<{ id: string; label: string; basket: Record<string, number> }>>(() => {
    if (typeof window === 'undefined' || !organizationId) return [];
    try {
      const raw = window.localStorage.getItem(`stack37:held_bills:${organizationId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  React.useEffect(() => {
    if (typeof window === 'undefined' || !organizationId) return;
    try {
      window.localStorage.setItem(`stack37:held_bills:${organizationId}`, JSON.stringify(heldCarts));
    } catch {}
  }, [heldCarts, organizationId]);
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
  const [lastReceiptCash, setLastReceiptCash] = React.useState<{ given: number; balance: number } | null>(null);
  const [lastScannedCode, setLastScannedCode] = React.useState<string | null>(null);
  const [printerStatus, setPrinterStatus] = React.useState<'idle' | 'ok' | 'error'>('idle');
  const [unmatchedBarcode, setUnmatchedBarcode] = React.useState<string | null>(null);
  const [quickName, setQuickName] = React.useState('');
  const [quickPrice, setQuickPrice] = React.useState('');
  const [quickCostPrice, setQuickCostPrice] = React.useState('');
  const [quickCategory, setQuickCategory] = React.useState('');
  const [quickStock, setQuickStock] = React.useState('1');
  const [quickExpiryDate, setQuickExpiryDate] = React.useState('');
  const [quickNoExpiry, setQuickNoExpiry] = React.useState(false);
  const [quickBusy, setQuickBusy] = React.useState(false);
  const [creditPaidNow, setCreditPaidNow] = React.useState('');
  const [creditPartialMethod, setCreditPartialMethod] = React.useState<'cash' | 'card' | 'bank_transfer' | 'cheque'>('cash');
  const [creditDueDate, setCreditDueDate] = React.useState('');
  const [quickLookingUp, setQuickLookingUp] = React.useState(false);
  const [quickLookupNote, setQuickLookupNote] = React.useState<string | null>(null);

  React.useEffect(() => {
    setQuickLookupNote(null);
  }, [unmatchedBarcode]);

  async function handleQuickBarcodeLookup() {
    if (!unmatchedBarcode) return;
    setQuickLookingUp(true);
    setQuickLookupNote(null);
    const res = await lookupBarcodeDetails(unmatchedBarcode);
    setQuickLookingUp(false);
    if (res.found) {
      if (res.name) setQuickName((prev) => (prev.trim() ? prev : res.name!));
      if (res.category) setQuickCategory((prev) => (prev.trim() ? prev : res.category!));
      setQuickLookupNote(`Loaded from ${res.source}`);
    } else {
      setQuickLookupNote('Not found — enter details manually');
    }
  }
  const [extraProducts, setExtraProducts] = React.useState<Product[]>([]);
  const [soldDeltaById, setSoldDeltaById] = React.useState<Record<string, number>>({});
  React.useEffect(() => {
    setSoldDeltaById({});
  }, [products]);
  const allProducts = React.useMemo(() => {
    const merged = [...extraProducts, ...products];
    if (Object.keys(soldDeltaById).length === 0) return merged;
    return merged.map((p) =>
      soldDeltaById[p.id] ? { ...p, quantity: Math.round((p.quantity - soldDeltaById[p.id]) * 1000) / 1000 } : p
    );
  }, [extraProducts, products, soldDeltaById]);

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
  const [showDiscount, setShowDiscount] = React.useState(false);
  const [pendingDiscountPct, setPendingDiscountPct] = React.useState(0);
  const [managerPinInput, setManagerPinInput] = React.useState('');
  const [managerPinError, setManagerPinError] = React.useState<string | null>(null);

  const [showSplitModal, setShowSplitModal] = React.useState(false);
  const [splitCashAmount, setSplitCashAmount] = React.useState('');
  const [splitCardAmount, setSplitCardAmount] = React.useState('');
  const [splitRows, setSplitRows] = React.useState<Array<{ method: RetailTenderMethod; amount: string }>>([
    { method: 'cash', amount: '' },
    { method: 'card', amount: '' },
  ]);
  const [splitError, setSplitError] = React.useState<string | null>(null);

  const [showXReportModal, setShowXReportModal] = React.useState(false);
  useOrgRealtimeSync(organizationId, branchId);
  const [showCloseShiftModal, setShowCloseShiftModal] = React.useState(false);
  const [closeShiftLoading, setCloseShiftLoading] = React.useState(false);
  const [closeShiftSummary, setCloseShiftSummary] = React.useState<{
    date: string;
    startingBalance: number;
    cashSales: number;
    cardSales: number;
    bankTransferSales: number;
    creditSales: number;
    chequeSales: number;
    uberSales: number;
    pickmeSales: number;
    voidedSales: number;
    voidedCount: number;
    voidedInvoices: string[];
    editedInvoices: string[];
    loyaltyRedeemed: number;
    storeCreditUsed: number;
    totalSales: number;
  } | null>(null);
  const [showHeldBillsModal, setShowHeldBillsModal] = React.useState(false);
  const [showLoyaltyModal, setShowLoyaltyModal] = React.useState(false);
  const [activeSplitRowIdx, setActiveSplitRowIdx] = React.useState(0);
  const [showRefundModal, setShowRefundModal] = React.useState(false);
  const [showStackiesPrintersModal, setShowStackiesPrintersModal] = React.useState(false);
  const [printerTab, setPrinterTab] = React.useState<'windows' | 'android'>('windows');
  const [vbsDownloadState, setVbsDownloadState] = React.useState<'idle' | 'downloading' | 'done'>('idle');
  const [bridgeConnected, setBridgeConnected] = React.useState(false);
  const [bridgePrinters, setBridgePrinters] = React.useState<string[]>([]);
  const [bridgeReceiptPrinter, setBridgeReceiptPrinter] = React.useState('');
  const [bridgeStickerPrinter, setBridgeStickerPrinter] = React.useState('');
  const [refundStep, setRefundStep] = React.useState<'pin' | 'refund'>('pin');
  const [refundPin, setRefundPin] = React.useState('');
  const [refundPinError, setRefundPinError] = React.useState<string | null>(null);
  const [refundAuthorizedBy, setRefundAuthorizedBy] = React.useState<string | null>(null);
  const [refundInvoiceQuery, setRefundInvoiceQuery] = React.useState('');
  const [refundSearchBusy, setRefundSearchBusy] = React.useState(false);
  const [refundSale, setRefundSale] = React.useState<{
    id: string;
    receipt_number: string;
    created_at: string;
    subtotal: number;
    discount_amount: number;
    total: number;
    status: string;
    customer_id: string | null;
    customer_name: string | null;
    customer_phone: string | null;
    items: Array<{
      id: string;
      product_id: string;
      product_name: string;
      quantity: number;
      refunded_qty: number;
      unit_price: number;
    }>;
  } | null>(null);
  const [refundQtys, setRefundQtys] = React.useState<Record<string, number>>({});
  const [refundMethod, setRefundMethod] = React.useState<'cash' | 'store_credit'>('cash');
  const [refundRestock, setRefundRestock] = React.useState(true);
  const [refundReason, setRefundReason] = React.useState('');
  const [refundError, setRefundError] = React.useState<string | null>(null);
  const [refundBusy, setRefundBusy] = React.useState(false);
  const [autoApplyLoyaltyCredit, setAutoApplyLoyaltyCredit] = React.useState(false);
  const [attachedCustomerLoyaltyPoints, setAttachedCustomerLoyaltyPoints] = React.useState<number | null>(null);
  const [attachedCustomerIsNew, setAttachedCustomerIsNew] = React.useState(false);
  const [availableStoreCredit] = React.useState(0);
  const [storeCreditAppliedInput, setStoreCreditAppliedInput] = React.useState('0');
  const [loyaltyPointsRedeemedInput, setLoyaltyPointsRedeemedInput] = React.useState('0');
  const [xReportLoading, setXReportLoading] = React.useState(false);
  const [xReportSales, setXReportSales] = React.useState<
    Array<{
      id: string;
      receipt_number: string;
      total: number;
      discount_amount?: number;
      loyalty_points_redeemed?: number;
      store_credit_used?: number;
      payment_method: string;
      status?: string | null;
      payment_edited_at?: string | null;
      tenders: Array<{ method: string; amount: number }>;
    }>
  >([]);
  const [xReportSelectedMethods, setXReportSelectedMethods] = React.useState<string[]>([]);

  const openXReportModal = async () => {
    setShowXReportModal(true);
    setXReportLoading(true);
    try {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const supabase = createClient();
      const { data } = await supabase
        .from('retail_sales')
        .select('id, receipt_number, total, discount_amount, loyalty_points_redeemed, store_credit_used, payment_method, status, payment_edited_at, retail_sale_tenders(payment_method, amount)')
        .eq('organization_id', organizationId)
        .gte('created_at', startOfDay.toISOString())
        .order('created_at', { ascending: false });

      const mapped = (data || []).map((row: any) => {
        const rawTenders = Array.isArray(row.retail_sale_tenders) ? row.retail_sale_tenders : [];
        const tenders =
          rawTenders.length > 0
            ? rawTenders.map((t: any) => ({
                method: String(t.payment_method || row.payment_method || 'cash'),
                amount: Number(t.amount || 0),
              }))
            : [{ method: String(row.payment_method || 'cash'), amount: Number(row.total || 0) }];
        return {
          id: row.id,
          receipt_number: row.receipt_number,
          total: Number(row.total || 0),
          discount_amount: Number(row.discount_amount || 0),
          loyalty_points_redeemed: Number(row.loyalty_points_redeemed || 0),
          store_credit_used: Number(row.store_credit_used || 0),
          payment_method: String(row.payment_method || 'cash'),
          status: row.status || null,
          payment_edited_at: row.payment_edited_at || null,
          tenders,
        };
      });
      setXReportSales(mapped);
      const methods = Array.from(
        new Set([
          ...mapped.flatMap((s) => s.tenders.map((t: { method: string; amount: number }) => t.method)),
          ...(mapped.some((s) => (s.discount_amount || 0) > 0) ? ['discount'] : []),
          ...(mapped.some((s) => (s.loyalty_points_redeemed || 0) > 0) ? ['loyalty'] : []),
          ...(mapped.some((s) => (s.store_credit_used || 0) > 0) ? ['store_credit'] : []),
          ...(mapped.some((s) => s.status === 'voided') ? ['voided'] : []),
        ])
      );
      setXReportSelectedMethods(methods);
    } catch {
      setXReportSales([]);
      setXReportSelectedMethods([]);
    } finally {
      setXReportLoading(false);
    }
  };

  const [includeCustomer, setIncludeCustomer] = React.useState(false);
  const [showCustomerModal, setShowCustomerModal] = React.useState(false);
  const [showPaymentModal, setShowPaymentModal] = React.useState(false);
  const [paymentModalMethod, setPaymentModalMethod] = React.useState<RetailTenderMethod>('cash');
  const [creditAddCustomerOpen, setCreditAddCustomerOpen] = React.useState(false);
  const [needsReload, setNeedsReload] = React.useState(false);
  const [customerSearchQuery, setCustomerSearchQuery] = React.useState('');
  const [customerSearchResults, setCustomerSearchResults] = React.useState<
    Array<{ id: string; name: string; phone: string | null }>
  >([]);
  const [customerSearchBusy, setCustomerSearchBusy] = React.useState(false);
  const [newCustomerBusy, setNewCustomerBusy] = React.useState(false);
  const [newCustomerError, setNewCustomerError] = React.useState<string | null>(null);
  const [customerName, setCustomerName] = React.useState('');
  const [customerPhone, setCustomerPhone] = React.useState('');

  React.useEffect(() => {
    if (
      !showCustomerModal &&
      !(showLoyaltyModal && !includeCustomer) &&
      !(showPaymentModal && (paymentModalMethod === 'credit' || paymentModalMethod === 'cheque')) &&
      !(showSplitModal && splitRows.some((r) => r.method === 'credit' || r.method === 'cheque'))
    ) return;
    let active = true;
    const term = customerSearchQuery.trim();
    const normalized = term.replace(/[\s().-]/g, '');
    if (normalized.length < 7) {
      setCustomerSearchResults([]);
      setCustomerSearchBusy(false);
      return;
    }
    const timer = setTimeout(async () => {
      setCustomerSearchBusy(true);
      try {
        const sb = createClient();
        const { data } = await sb
          .from('customers')
          .select('id, name, phone')
          .eq('organization_id', organizationId)
          .in('phone', Array.from(new Set([term, normalized])))
          .limit(5);
        if (active) setCustomerSearchResults(data || []);
      } finally {
        if (active) setCustomerSearchBusy(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [showCustomerModal, showPaymentModal, paymentModalMethod, customerSearchQuery, organizationId]);

  async function handleSaveNewCustomer(): Promise<boolean> {
    const name = customerName.trim();
    const phone = customerPhone.trim();
    if (!name || !phone) {
      setNewCustomerError('Please enter both customer name and phone number.');
      return false;
    }
    setNewCustomerBusy(true);
    setNewCustomerError(null);
    try {
      const res = await upsertRetailCustomerAction({ organizationId, name, phone });
      if (!res.success || !res.data) {
        setNewCustomerError(res.error || 'Customer could not be saved.');
        return false;
      }
      setCustomerName(res.data.name);
      setCustomerPhone(res.data.phone || phone);
      setIncludeCustomer(true);
      setShowCustomerModal(false);
      setCreditAddCustomerOpen(false);
      return true;
    } finally {
      setNewCustomerBusy(false);
    }
  }

  function applyDiscountFromModal(pct: number) {
    if (pct > DEFAULT_CASHIER_DISCOUNT_LIMIT) {
      const slugMatch = typeof window !== 'undefined' ? window.location.pathname.match(/^\/w\/([^/]+)/) : null;
      const expectedPin = getCustomerDisplaySettings(slugMatch?.[1] || organizationId).pin;
      if (!expectedPin) {
        setManagerPinError('No Manager PIN configured in Settings.');
        return;
      }
      if (managerPinInput.trim() !== expectedPin) {
        setManagerPinError(`Valid Manager PIN is required for discounts above ${DEFAULT_CASHIER_DISCOUNT_LIMIT}%.`);
        return;
      }
    }
    setDiscountPercent(String(pct));
    setManagerPinError(null);
    setShowDiscount(false);
  }
  const [tenders, setTenders] = React.useState<Tender[]>([{ method: 'cash', amount: '0.00' }]);
  const [cashTendered, setCashTendered] = React.useState<string>('');
  const [cashRequiredModal, setCashRequiredModal] = React.useState<string | null>(null);
  const cashTenderedInputRef = React.useRef<HTMLInputElement>(null);
  const [providerInvoiceNumber, setProviderInvoiceNumber] = React.useState<string>('');
  const [providerInvoiceModal, setProviderInvoiceModal] = React.useState<{
    provider: 'uber' | 'pickme';
    tenderIndex: number;
    prevMethod: RetailTenderMethod;
  } | null>(null);
  const [providerInvoiceDraft, setProviderInvoiceDraft] = React.useState<string>('');
  const [chequeNumber, setChequeNumber] = React.useState<string>('');
  const [chequeBank, setChequeBank] = React.useState<string>('');
  const [chequeDate, setChequeDate] = React.useState<string>('');
  const [chequeNumberDraft, setChequeNumberDraft] = React.useState<string>('');
  const [chequeBankDraft, setChequeBankDraft] = React.useState<string>('');
  const [chequeDateDraft, setChequeDateDraft] = React.useState<string>('');
  const cartMetaHydratedRef = React.useRef(false);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !organizationId) return;
    if (!cartMetaHydratedRef.current) {
      cartMetaHydratedRef.current = true;
      try {
        const raw = window.localStorage.getItem(`stack37:active_cart_meta:${organizationId}`);
        if (raw) {
          const meta = JSON.parse(raw);
          if (meta && typeof meta === 'object') {
            if (typeof meta.discountPercent === 'string') setDiscountPercent(meta.discountPercent);
            if (typeof meta.storeCreditAppliedInput === 'string') setStoreCreditAppliedInput(meta.storeCreditAppliedInput);
            if (typeof meta.loyaltyPointsRedeemedInput === 'string') setLoyaltyPointsRedeemedInput(meta.loyaltyPointsRedeemedInput);
            if (Array.isArray(meta.tenders) && meta.tenders.length > 0) setTenders(meta.tenders);
            if (typeof meta.cashTendered === 'string') setCashTendered(meta.cashTendered);
            if (typeof meta.providerInvoiceNumber === 'string') setProviderInvoiceNumber(meta.providerInvoiceNumber);
            if (typeof meta.chequeNumber === 'string') setChequeNumber(meta.chequeNumber);
            if (typeof meta.chequeBank === 'string') setChequeBank(meta.chequeBank);
            if (typeof meta.chequeDate === 'string') setChequeDate(meta.chequeDate);
            if (typeof meta.includeCustomer === 'boolean') setIncludeCustomer(meta.includeCustomer);
            if (typeof meta.customerName === 'string') setCustomerName(meta.customerName);
            if (typeof meta.customerPhone === 'string') setCustomerPhone(meta.customerPhone);
            if (typeof meta.attachedCustomerLoyaltyPoints === 'number' || meta.attachedCustomerLoyaltyPoints === null) {
              setAttachedCustomerLoyaltyPoints(meta.attachedCustomerLoyaltyPoints);
            }
          }
        }
      } catch {}
    }
  }, [organizationId]);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !organizationId || !cartMetaHydratedRef.current) return;
    try {
      if (Object.keys(basket).length === 0) {
        window.localStorage.removeItem(`stack37:active_cart_meta:${organizationId}`);
      } else {
        window.localStorage.setItem(
          `stack37:active_cart_meta:${organizationId}`,
          JSON.stringify({
            discountPercent,
            storeCreditAppliedInput,
            loyaltyPointsRedeemedInput,
            tenders,
            cashTendered,
            providerInvoiceNumber,
            chequeNumber,
            chequeBank,
            chequeDate,
            includeCustomer,
            customerName,
            customerPhone,
            attachedCustomerLoyaltyPoints,
          })
        );
      }
    } catch {}
  }, [
    organizationId,
    basket,
    discountPercent,
    storeCreditAppliedInput,
    loyaltyPointsRedeemedInput,
    tenders,
    cashTendered,
    providerInvoiceNumber,
    chequeNumber,
    chequeBank,
    chequeDate,
    includeCustomer,
    customerName,
    customerPhone,
    attachedCustomerLoyaltyPoints,
  ]);

  React.useEffect(() => {
    if (attachedCustomerLoyaltyPoints === null || (!customerPhone && !customerName)) return;
    setRecentCustomersList((prev) => {
      let changed = false;
      const next = prev.map((c) => {
        const phoneMatch = customerPhone && c.phone && c.phone === customerPhone;
        const nameMatch = customerName && c.name && c.name.toLowerCase() === customerName.toLowerCase();
        if ((phoneMatch || nameMatch) && c.loyaltyPoints !== attachedCustomerLoyaltyPoints) {
          changed = true;
          return { ...c, loyaltyPoints: attachedCustomerLoyaltyPoints };
        }
        return c;
      });
      return changed ? next : prev;
    });
  }, [attachedCustomerLoyaltyPoints, customerPhone, customerName]);
  const [paymentModalError, setPaymentModalError] = React.useState<string | null>(null);
  const [showStock, setShowStock] = React.useState(showStockBalances);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<Receipt | null>(null);
  const [shiftModalOpen, setShiftModalOpen] = React.useState(false);
  const [activeShift, setActiveShift] = React.useState<{
    shiftId: string;
    startedAt: string;
    openingFloat: number;
  } | null>(null);

  React.useEffect(() => {
    if (!branchId) return;
    try {
      const raw = window.localStorage.getItem(`stackies_active_shift_${organizationId}_${branchId}`);
      if (raw) setActiveShift(JSON.parse(raw));
    } catch {}
  }, [organizationId, branchId]);

  const [cashDropOpen, setCashDropOpen] = React.useState(false);
  const [cashDropAmount, setCashDropAmount] = React.useState('');
  const [cashDropReason, setCashDropReason] = React.useState<'safe_drop' | 'supplier_cod' | 'petty_cash' | 'other'>('safe_drop');
  const [cashDropNote, setCashDropNote] = React.useState('');
  const [cashDropBusy, setCashDropBusy] = React.useState(false);
  const [cashDropError, setCashDropError] = React.useState<string | null>(null);

  const [priceCheckOpen, setPriceCheckOpen] = React.useState(false);
  const [priceCheckQuery, setPriceCheckQuery] = React.useState('');
  const [priceCheckResult, setPriceCheckResult] = React.useState<Product | null>(null);

  const [middlePanelTab, setMiddlePanelTab] = React.useState<'bills' | 'customers'>('customers');
  const [confirmClearOpen, setConfirmClearOpen] = React.useState(false);
  const [recentCustomersList, setRecentCustomersList] = React.useState<
    Array<{ id: string; name: string; phone: string | null; lastPurchaseAt?: string | null; loyaltyPoints?: number | null }>
  >([]);

  React.useEffect(() => {
    let active = true;
    const loadCachedCustomers = async () => {
      try {
        const raw = window.localStorage.getItem(`customers_sync:${organizationId}`);
        let list: Array<{ id: string; name: string; phone: string | null; lastPurchaseAt?: string | null }> = [];
        let loyaltyByPhone: Record<string, number> = {};
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) list = parsed;
        }
        const cached = await idbGet<{
          customers?: Array<{ id: string; name: string; phone: string | null; lastPurchaseAt?: string | null }>;
        }>(`customers:${organizationId}`);
        if (list.length === 0 && cached?.customers) {
          list = cached.customers;
        }
        try {
          const creditRaw = window.localStorage.getItem(`customers_credit_sync:${organizationId}`);
          if (creditRaw) {
            const parsedCredit = JSON.parse(creditRaw);
            if (parsedCredit?.loyaltyPointsByPhone) {
              loyaltyByPhone = parsedCredit.loyaltyPointsByPhone;
            }
          }
        } catch {}
        if (Object.keys(loyaltyByPhone).length === 0) {
          const creditCached = await idbGet<{ loyaltyPointsByPhone?: Record<string, number> }>(
            `customers_credit:${organizationId}`
          );
          if (creditCached?.loyaltyPointsByPhone) {
            loyaltyByPhone = creditCached.loyaltyPointsByPhone;
          }
        }
        if (!active) return;

        // Merge named customers from live recentBills (zero extra egress)
        const byName = new Map<string, { id: string; name: string; phone: string | null; lastPurchaseAt?: string | null; loyaltyPoints?: number | null }>();
        for (const c of list) {
          if (!c?.name) continue;
          const pts = (c.phone && loyaltyByPhone[c.phone] != null)
            ? Number(loyaltyByPhone[c.phone])
            : ((c as any).loyaltyPoints ?? (c as any).loyalty_points ?? null);
          byName.set(c.name.trim().toLowerCase(), {
            ...c,
            loyaltyPoints: pts,
          });
        }
        for (const bill of recentBills) {
          const rawName = bill.customer_name?.trim();
          if (!rawName || /^walk-in/i.test(rawName)) continue;
          const key = rawName.toLowerCase();
          const existing = byName.get(key);
          const billTime = bill.created_at ? Date.parse(bill.created_at) : 0;
          const existingTime = existing?.lastPurchaseAt ? Date.parse(existing.lastPurchaseAt) : 0;
          const phone = bill.customer_phone ?? existing?.phone ?? null;
          const pts = (phone && loyaltyByPhone[phone] != null)
            ? Number(loyaltyByPhone[phone])
            : (bill.customer_loyalty_points ?? existing?.loyaltyPoints ?? null);
          if (!existing) {
            byName.set(key, {
              id: `bill-${bill.id}`,
              name: rawName,
              phone,
              lastPurchaseAt: bill.created_at,
              loyaltyPoints: pts,
            });
          } else if (billTime >= existingTime) {
            byName.set(key, {
              ...existing,
              phone,
              lastPurchaseAt: bill.created_at,
              loyaltyPoints: pts,
            });
          }
        }

        const merged = Array.from(byName.values());
        if (merged.length === 0) return;
        const sorted = merged.sort((a, b) => {
          const tA = a.lastPurchaseAt ? Date.parse(a.lastPurchaseAt) : 0;
          const tB = b.lastPurchaseAt ? Date.parse(b.lastPurchaseAt) : 0;
          return tB - tA;
        });
        const top5 = sorted.slice(0, 5);
        setRecentCustomersList(top5);

        // Fetch real-time loyalty points (tiny RPC, ~200-500 bytes)
        try {
          const supabase = createClient();
          const { data: loyaltyMap } = await supabase.rpc('get_cross_system_loyalty_points', {
            p_organization_id: organizationId,
          });
          if (!active || !loyaltyMap || typeof loyaltyMap !== 'object') return;
          const liveMap = loyaltyMap as Record<string, unknown>;
          setRecentCustomersList((prev) =>
            prev.map((c) =>
              c.phone && liveMap[c.phone] != null
                ? { ...c, loyaltyPoints: Number(liveMap[c.phone] || 0) }
                : c
            )
          );
        } catch {}
      } catch {}
    };
    void loadCachedCustomers();
    return () => {
      active = false;
    };
  }, [organizationId, recentBills]);
  const [staffExpenseOpen, setStaffExpenseOpen] = React.useState(false);
  const [staffExpenseItems, setStaffExpenseItems] = React.useState<Array<{ product: Product; quantity: number }>>([]);
  const [staffExpenseQuery, setStaffExpenseQuery] = React.useState('');
  const [staffExpenseCategory, setStaffExpenseCategory] = React.useState<'staff_tea_meals' | 'store_supplies' | 'owner_use' | 'damaged_writeoff'>('staff_tea_meals');
  const [staffExpenseStaffName, setStaffExpenseStaffName] = React.useState('');
  const [staffExpenseNote, setStaffExpenseNote] = React.useState('');
  const [staffExpenseBusy, setStaffExpenseBusy] = React.useState(false);
  const [staffExpenseMsg, setStaffExpenseMsg] = React.useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [staffExpenseFromCart, setStaffExpenseFromCart] = React.useState(false);
  const [metrics, setMetrics] = React.useState<SalesMetrics | null>(initialMetrics || null);
  const [colomboTime, setColomboTime] = React.useState('');
  const [justAddedId, setJustAddedId] = React.useState<string | null>(null);

  const scanInput = React.useRef<HTMLInputElement>(null);
  const customerPhoneInput = React.useRef<HTMLInputElement>(null);
  const payButtonRef = React.useRef<HTMLButtonElement>(null);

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
    return ['Recent', ...Array.from(set).sort()];
  }, [allProducts]);

  // Cart Lines calculation (newest added item at the top)
  const cartLines = React.useMemo(() => {
    const byId = new Map(allProducts.map((p) => [p.id, p]));
    return Object.entries(basket)
      .filter(([, qty]) => qty > 0)
      .reverse()
      .flatMap(([id, quantity]) => {
        const product = byId.get(id);
        return product ? [{ product, quantity }] : [];
      });
  }, [basket, allProducts]);

  // Flash + auto-scroll to the most recently added/incremented cart line
  const prevQtyMapRef = React.useRef<Record<string, number>>({});
  const cartRowRefs = React.useRef<Record<string, HTMLDivElement | null>>({});
  const [flashLineId, setFlashLineId] = React.useState<string | null>(null);
  React.useEffect(() => {
    const prev = prevQtyMapRef.current;
    let changedId: string | null = null;
    const next: Record<string, number> = {};
    for (const { product, quantity } of cartLines) {
      next[product.id] = quantity;
      if (quantity > (prev[product.id] ?? 0) && !changedId) changedId = product.id;
    }
    prevQtyMapRef.current = next;
    if (!changedId) return;
    setFlashLineId(changedId);
    cartRowRefs.current[changedId]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const t = window.setTimeout(() => setFlashLineId(null), 900);
    return () => window.clearTimeout(t);
  }, [cartLines]);

  React.useEffect(() => {
    if (!showCustomerModal || includeCustomer) return;
    const typedDigits = customerPhone.replace(/\D/g, '');
    if (typedDigits.length < 10) return;
    const exactMatch = customerSearchResults.find((c) => {
      const cDigits = (c.phone || '').replace(/\D/g, '');
      return cDigits === typedDigits || (typedDigits.length >= 9 && cDigits.endsWith(typedDigits.slice(-9)));
    });
    if (exactMatch) {
      setCustomerName(exactMatch.name);
      setCustomerPhone(exactMatch.phone || customerPhone);
      setIncludeCustomer(true);
      setShowCustomerModal(false);
    }
  }, [showCustomerModal, includeCustomer, customerPhone, customerSearchResults]);

  const subtotal =
    cartLines.reduce(
      (sum, line) => sum + Math.round(Number(line.product.selling_price) * line.quantity * 100),
      0
    ) / 100;

  const discount = calculateDiscountedTotal(subtotal, Number(discountPercent), 50);

  React.useEffect(() => {
    if (!includeCustomer || !customerPhone.trim()) {
      setAttachedCustomerLoyaltyPoints(null);
      setAttachedCustomerIsNew(false);
      return;
    }
    let active = true;
    const phone = customerPhone.trim();
    const supabase = createClient();
    void (async () => {
      try {
        const { data: loyaltyMap } = await supabase.rpc('get_cross_system_loyalty_points', {
          p_organization_id: organizationId,
        });
        if (!active || !loyaltyMap || typeof loyaltyMap !== 'object') return;
        const raw = (loyaltyMap as Record<string, unknown>)[phone];
        if (raw == null) {
          setAttachedCustomerLoyaltyPoints(0);
          setAttachedCustomerIsNew(true);
        } else {
          setAttachedCustomerLoyaltyPoints(Number(raw));
          setAttachedCustomerIsNew(false);
        }
      } catch {}
    })();
    return () => {
      active = false;
    };
  }, [includeCustomer, customerPhone, organizationId]);
  const storeCreditApplied = Math.max(
    0,
    Math.min(Number(storeCreditAppliedInput) || 0, availableStoreCredit, discount.total)
  );
  const loyaltyPointsRedeemed = Math.max(
    0,
    Math.min(
      Math.floor(Number(loyaltyPointsRedeemedInput) || 0),
      attachedCustomerLoyaltyPoints ?? 0,
      Math.floor(discount.total - storeCreditApplied)
    )
  );
  const netTotalDue = Math.max(
    0,
    Math.round((discount.total - storeCreditApplied - loyaltyPointsRedeemed) * 100) / 100
  );

  const tenderRows =
    tenders.length === 1
      ? [{ ...tenders[0], amount: netTotalDue.toFixed(2) }]
      : tenders;

  const tenderedTotal = sumTenderAmounts(tenderRows);
  const remaining = Math.round((netTotalDue - tenderedTotal) * 100) / 100;

  // Cash change calculation
  const cashChangeDue = React.useMemo(() => {
    if (tenders.length !== 1 || tenders[0].method !== 'cash') return null;
    const tenderedVal = Number.parseFloat(cashTendered);
    if (!Number.isFinite(tenderedVal) || tenderedVal < netTotalDue) return null;
    return Math.round((tenderedVal - netTotalDue) * 100) / 100;
  }, [tenders, cashTendered, netTotalDue]);

  const providerSettlements = tenderRows.flatMap((tender) => {
    if (tender.method !== 'uber' && tender.method !== 'pickme') return [];
    const rate = (tender.method === 'uber' ? uberCommissionRate : pickmeCommissionRate) ?? 11;
    const settlement = calculateProviderCommission(tender.amount, rate);
    return [{ provider: tender.method, rate, amount: Number(tender.amount) || 0, settlement }];
  });

  const missingProviderRate = providerSettlements.some((row) => row.rate === null);
  const hasCreditTender = tenderRows.some((tender) => tender.method === 'credit');
  const hasValidCustomer = includeCustomer && Boolean(customerName.trim()) && Boolean(customerPhone.trim());
  const creditMissingCustomer = hasCreditTender && !hasValidCustomer;

  // Broadcast live cart to dual-screen Customer Display (local + Supabase Realtime)
  const displayChannelRef = React.useRef<ReturnType<ReturnType<typeof createClient>['channel']> | null>(null);
  const lastDisplayPayloadRef = React.useRef<string>('');

  React.useEffect(() => {
    const slugMatch = typeof window !== 'undefined' ? window.location.pathname.match(/^\/w\/([^/]+)/) : null;
    const displaySlug = slugMatch?.[1] || organizationId;
    const sb = createClient();
    const ch = sb.channel(`customer_display_${displaySlug}`);
    ch.subscribe();
    displayChannelRef.current = ch;
    return () => {
      void sb.removeChannel(ch);
      displayChannelRef.current = null;
    };
  }, [organizationId]);

  React.useEffect(() => {
    const slugMatch = typeof window !== 'undefined' ? window.location.pathname.match(/^\/w\/([^/]+)/) : null;
    const displaySlug = slugMatch?.[1] || organizationId;
    const key = `stackies_customer_display_${displaySlug}`;
    const payload = {
      storeName: organizationName,
      currency,
      lines: cartLines.map(({ product, quantity }) => ({
        name: product.name,
        quantity,
        unitPrice: Number(product.selling_price),
        lineTotal: Math.round(Number(product.selling_price) * quantity * 100) / 100,
      })),
      subtotal,
      discountAmount: discount.discountAmount,
      total: discount.total,
      status: cartLines.length > 0 ? 'scanning' : receipt ? 'completed' : 'idle',
      receiptNumber: receipt?.receiptNumber,
      customerName: includeCustomer && customerName.trim() ? customerName.trim() : null,
    };
    try {
      window.localStorage.setItem(key, JSON.stringify(payload));
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(key);
        ch.postMessage(payload);
        ch.close();
      }
    } catch {}
    const serialized = JSON.stringify(payload);
    if (serialized === lastDisplayPayloadRef.current) return;
    lastDisplayPayloadRef.current = serialized;
    const timer = window.setTimeout(() => {
      if (displayChannelRef.current) {
        void displayChannelRef.current.send({
          type: 'broadcast',
          event: 'cart',
          payload,
        });
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [organizationId, organizationName, currency, cartLines, subtotal, discount.discountAmount, discount.total, receipt, includeCustomer, customerName]);

  // Fast filtered catalog search
  const filteredProducts = React.useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const list = products.filter((product) => {
      const matchesCat = activeCategory === 'Recent' || product.category_name === activeCategory;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.sku.toLowerCase().includes(q) ||
        (product.barcode && product.barcode.toLowerCase().includes(q))
      );
    });
    if (activeCategory === 'Recent' && !q && recentProductIds.length > 0) {
      const rank = new Map(recentProductIds.map((id, idx) => [id, idx]));
      return [...list].sort((a, b) => {
        const ra = rank.get(a.id);
        const rb = rank.get(b.id);
        if (ra !== undefined && rb !== undefined) return ra - rb;
        if (ra !== undefined) return -1;
        if (rb !== undefined) return 1;
        return 0;
      });
    }
    return list;
  }, [products, deferredQuery, activeCategory, recentProductIds]);

  const holdCurrentCart = React.useCallback(() => {
    const activeBasket = Object.keys(basket).length > 0 ? basket : basketRef.current;
    const entries = Object.keys(activeBasket);
    if (entries.length === 0) return;
    const nextNum = heldCarts.length + 1;
    setHeldCarts((prev) => [
      ...prev,
      { id: `hold-${Date.now()}`, label: `Hold #0${nextNum}`, basket: { ...activeBasket } },
    ]);
    basketRef.current = {};
    setBasket({});
    setNotice(`Active cart parked to Hold #0${nextNum}.`);
  }, [basket, heldCarts.length]);

  const recallHeldCart = React.useCallback((holdId?: string) => {
    const target = holdId ? heldCarts.find((h) => h.id === holdId) : heldCarts[0];
    if (!target) return;
    const currentEntries = Object.keys(basketRef.current);
    const currentSnapshot = currentEntries.length > 0 ? { ...basketRef.current } : null;

    basketRef.current = { ...target.basket };
    setBasket({ ...target.basket });
    setNotice(`Recalled ${target.label}.`);
    setHeldCarts((prev) => {
      const remaining = prev.filter((h) => h.id !== target.id);
      if (currentSnapshot) {
        const nextNum = remaining.length + 1;
        return [
          ...remaining,
          { id: `hold-${Date.now()}`, label: `Hold #0${nextNum}`, basket: currentSnapshot },
        ];
      }
      return remaining;
    });
  }, [heldCarts]);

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
      } else if (e.key === ' ' && !inField && tag !== 'BUTTON') {
        e.preventDefault();
        payButtonRef.current?.click();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [holdCurrentCart, recallHeldCart]);

  const isBellaItalia = organizationName.toLowerCase().includes('bella');
  const isUkSuper = organizationName.toLowerCase().includes('uk');
  const receiptBranding = React.useMemo(() => {
    const custom = getBillSettings(organizationId);
    const defaultAddress = isBellaItalia
      ? 'No 47 Pagoda Road, Nugegoda'
      : isUkSuper
      ? '272 Kotte Rd, Nugegoda'
      : undefined;
    const defaultPhone = isBellaItalia ? '074 255 1725' : isUkSuper ? '078 381 7872 / 077 166 6661' : undefined;
    const defaultLogo =
      typeof window !== 'undefined'
        ? isBellaItalia
          ? `${window.location.origin}/bella-italia-bw.png`
          : isUkSuper
          ? `${window.location.origin}/logos/uk-super-receipt.png`
          : undefined
        : undefined;
    return {
      storeAddress: custom.storeAddress || defaultAddress,
      storePhone: custom.storePhone || defaultPhone,
      logoUrl: custom.logoDataUrl || defaultLogo,
      bottomMarginMm: custom.bottomMarginMm,
    };
  }, [organizationId, isBellaItalia, isUkSuper]);

  const printReceiptNow = React.useCallback(
    (
      targetReceipt: Receipt,
      givenVal: number | null,
      balanceVal: number | null
    ) => {
      return printThermalReceiptIframe(
        buildSaleReceiptPayload({
          organizationId,
          storeName: organizationName,
          branchName,
          currency,
          receiptNumber: targetReceipt.receiptNumber,
          createdAt: targetReceipt.createdAt,
          lines: targetReceipt.lines,
          subtotal: targetReceipt.subtotal,
          discountAmount: targetReceipt.discountAmount,
          loyaltyPointsRedeemed: (targetReceipt as any).loyaltyPointsRedeemed ?? 0,
          storeCreditUsed: (targetReceipt as any).storeCreditUsed ?? 0,
          total: targetReceipt.total,
          customerName: targetReceipt.customer?.name || null,
          customerPhone: targetReceipt.customer?.phone || null,
          tenders: targetReceipt.tenders,
          cashTendered: givenVal,
          changeDue: balanceVal,
          providerInvoiceNumber: targetReceipt.providerInvoiceNumber || null,
          chequeNumber: targetReceipt.chequeNumber || null,
          chequeBank: targetReceipt.chequeBank || null,
          chequeDate: targetReceipt.chequeDate || null,
          paperWidth: 80,
        })
      );
    },
    [organizationName, branchName, currency, receiptBranding]
  );

  React.useEffect(() => {
    void preloadReceiptLogo(receiptBranding.logoUrl);
  }, [receiptBranding.logoUrl]);

  const anyModalOpen =
    showCustomerModal ||
    showPaymentModal ||
    showDiscount ||
    showSplitModal ||
    shiftModalOpen ||
    Boolean(providerInvoiceModal);

  const focusScanner = React.useCallback(() => {
    if (anyModalOpen) return;
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
      if (document.activeElement !== scanInput.current) return;
    }
    scanInput.current?.focus({ preventScroll: true });
  }, [anyModalOpen]);

  React.useEffect(() => {
    if (!anyModalOpen) {
      const timer = setTimeout(() => {
        scanInput.current?.focus({ preventScroll: true });
      }, 20);
      return () => clearTimeout(timer);
    }
  }, [anyModalOpen]);

  React.useEffect(() => {
    const onWinFocus = () => focusScanner();
    window.addEventListener('focus', onWinFocus);
    window.addEventListener('stackies-after-print', onWinFocus);
    return () => {
      window.removeEventListener('focus', onWinFocus);
      window.removeEventListener('stackies-after-print', onWinFocus);
    };
  }, [focusScanner]);

  async function handleReprintLastBill() {
    if (receipt) {
      void printReceiptNow(
        receipt,
        lastReceiptCash?.given ?? null,
        lastReceiptCash?.balance ?? null
      );
      return;
    }
    const lastId = recentBills[0]?.id;
    if (!lastId) return;
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from('retail_sales')
        .select(
          'id, receipt_number, created_at, payment_method, provider_invoice_number, cheque_number, cheque_bank, cheque_date, subtotal, discount_amount, loyalty_points_redeemed, store_credit_used, total, cash_tendered, change_due, customer_id, customers(name, phone), retail_sale_items(product_name, quantity, unit_price, line_total), retail_sale_tenders(payment_method, amount)'
        )
        .eq('id', lastId)
        .single();
      if (!data) return;
      const row = data as any;
      const customerObj = Array.isArray(row.customers) ? row.customers[0] : row.customers;
      const lines = (row.retail_sale_items || []).map((item: any) => ({
        name: item.product_name,
        quantity: Number(item.quantity || 0),
        unitPrice: Number(item.unit_price || 0),
        lineTotal: Number(item.line_total || 0),
      }));
      const tenders = (row.retail_sale_tenders || []).map((t: any) => ({
        method: t.payment_method,
        amount: Number(t.amount || 0),
      }));
      void printThermalReceiptIframe(
        buildSaleReceiptPayload({
          organizationId,
          storeName: organizationName,
          branchName,
          currency,
          receiptNumber: row.receipt_number,
          createdAt: row.created_at,
          lines,
          subtotal: Number(row.subtotal || 0),
          discountAmount: Number(row.discount_amount || 0),
          loyaltyPointsRedeemed: Number(row.loyalty_points_redeemed || 0),
          storeCreditUsed: Number(row.store_credit_used || 0),
          total: Number(row.total || 0),
          customerName: customerObj?.name || null,
          customerPhone: customerObj?.phone || null,
          tenders: tenders.length ? tenders : [{ method: row.payment_method || 'cash', amount: Number(row.total || 0) }],
          cashTendered: row.cash_tendered != null ? Number(row.cash_tendered) : null,
          changeDue: row.change_due != null ? Number(row.change_due) : null,
          providerInvoiceNumber: row.provider_invoice_number || null,
          chequeNumber: row.cheque_number || null,
          chequeBank: row.cheque_bank || null,
          chequeDate: row.cheque_date || null,
          paperWidth: 80,
        })
      );
    } catch {}
  }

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
    setQuery('');
        setQuery('');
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
    setQuery('');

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
        setActiveCategory('Recent');
        const soldIds = cartLines.map((l) => l.product.id);
        if (soldIds.length > 0) {
          setRecentProductIds((prev) => {
            const next = [...soldIds, ...prev.filter((id) => !soldIds.includes(id))].slice(0, 30);
            try {
              window.localStorage.setItem(`stackies_recent_pos_${organizationId}`, JSON.stringify(next));
            } catch {}
            return next;
          });
        }
        setQuery(rawVal);
        setError(null);
        return;
      }
      setUnmatchedBarcode(rawVal);
      setQuickName('');
      setQuickPrice('');
      setQuickStock('0');
      setError(null);
      return;
    }
    addProduct(matched);
  }

  function changeQuantity(product: Product, delta: number) {
    const next = Math.round(((basketRef.current[product.id] || 0) + delta) * 1000) / 1000;
    const updated = { ...basketRef.current };
    if (next <= 0) delete updated[product.id];
    else updated[product.id] = next;
    basketRef.current = updated;
    setBasket(updated);
    setError(null);
  }

  function setExactQuantity(product: Product, rawValue: string) {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const clamped = Math.round(parsed * 1000) / 1000;
    const updated = { ...basketRef.current, [product.id]: clamped };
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
    setProviderInvoiceNumber('');
    setChequeNumber('');
    setChequeBank('');
    setChequeDate('');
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
    if (creditMissingCustomer) {
      setError('Credit orders require a registered customer. Click "+ Add Customer" to select or register one.');
      return;
    }
    if (tenders.length === 1 && tenders[0].method === 'cash' && netTotalDue > 0) {
      const cashVal = Number.parseFloat(cashTendered);
      if (!cashTendered.trim() || !Number.isFinite(cashVal)) {
        setCashRequiredModal('Please enter or select the cash amount received from the customer before completing this sale.');
        return;
      }
      if (cashVal < netTotalDue) {
        setCashRequiredModal(`Cash received (${formatter.format(cashVal)}) is less than the total due (${formatter.format(netTotalDue)}).`);
        return;
      }
    }

    // Pause auto-fullscreen right inside user gesture before saving if browser print may open
    if (printPhysicalBill && typeof window !== 'undefined' && !hasCachedSilentPrinter()) {
      window.dispatchEvent(new Event('stackies-before-print'));
    }

    setBusy(true);
    setError(null);
    setNeedsReload(false);
    setNotice(null);
    try {
      const tenderedInput = cashTendered ? Number(cashTendered) : discount.total;
      const changeDueInput = cashChangeDue != null ? cashChangeDue : Math.max(0, Math.round((tenderedInput - discount.total) * 100) / 100);
      if (editingSale) {
        const upd = await updateRetailSaleAction({
          organizationId,
          saleId: editingSale.id,
          customerId: null,
          subtotal,
          discountAmount: discount.discountAmount,
          loyaltyPointsRedeemed,
          storeCreditUsed: storeCreditApplied,
          taxTotal: 0,
          total: discount.total,
          paymentMethod: tenderRows.length > 1 ? 'split' : (tenderRows[0]?.method || 'cash'),
          items: cartLines.map(({ product, quantity }) => ({
            productId: product.id,
            productName: product.name,
            sku: product.sku || null,
            quantity,
            unitPrice: product.selling_price,
            costPrice: product.cost_price ?? 0,
          })),
          tenders: tenderRows.map(({ method, amount }) => ({ method, amount: Number(amount) })),
        });
        if (!upd.ok) {
          setError(upd.error || 'Could not update order.');
          return;
        }
        void broadcastOrgSync(organizationId, { type: 'sale:changed', saleId: editingSale.id });
        if (upd.productIds?.length) {
          void broadcastOrgSync(organizationId, { type: 'stock:updated', productIds: upd.productIds });
        }
        for (const cid of upd.customerIds || []) {
          void broadcastOrgSync(organizationId, { type: 'customer:updated', customerId: cid });
        }
        setEditingSale(null);
        router.back();
        return;
      }
      const result = await recordRetailSaleAction({
        organizationId,
        branchId,
        idempotencyKey: crypto.randomUUID(),
        discountPercent: Number(discountPercent),
        managerApproved: Number(discountPercent) > DEFAULT_CASHIER_DISCOUNT_LIMIT,
        cashTendered: tenderedInput,
        changeDue: changeDueInput,
        providerInvoiceNumber: providerInvoiceNumber.trim() || null,
        chequeNumber: chequeNumber.trim() || null,
        chequeBank: chequeBank.trim() || null,
        chequeDate: chequeDate.trim() || null,
        customer: includeCustomer ? { name: customerName, phone: customerPhone } : null,
        loyaltyPointsRedeemed,
        storeCreditUsed: storeCreditApplied,
        tenders: tenderRows.map(({ method, amount }) => ({ method, amount: Number(amount) })),
        lines: cartLines.map(({ product, quantity }) => ({ productId: product.id, quantity })),
      });
      if (!result.success || !result.data) {
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('stackies-after-print'));
        setError(result.error || 'Checkout could not be completed. No sale was recorded.');
        return;
      }
      const savedReceipt = result.data as Receipt;
      const givenVal = cashTendered ? Number(cashTendered) : savedReceipt.total;
      const balanceVal = cashChangeDue != null ? cashChangeDue : Math.max(0, Math.round((givenVal - savedReceipt.total) * 100) / 100);
      setLastReceiptCash({ given: givenVal, balance: balanceVal });
      setReceipt(savedReceipt);
      if (printPhysicalBill) {
        void printReceiptNow(savedReceipt, givenVal, balanceVal);
      } else if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('stackies-after-print'));
      }
      basketRef.current = {};
      setBasket({});
      setDiscountPercent('0');
      setStoreCreditAppliedInput('0');
      setLoyaltyPointsRedeemedInput('0');
      setAttachedCustomerLoyaltyPoints(null);
      setCashTendered('');
      setIncludeCustomer(false);
      setCustomerName('');
      setCustomerPhone('');
      setTenders([{ method: 'cash', amount: '0.00' }]);
      setProviderInvoiceNumber('');
      setChequeNumber('');
      setChequeBank('');
      setChequeDate('');
      setQuery('');
      setNotice(
        `Sale recorded as ${savedReceipt.receiptNumber}. The receipt is ready to print again below.`
      );
      setSoldDeltaById((prev) => {
        const next = { ...prev };
        for (const line of savedReceipt.lines || []) {
          next[line.productId] = (next[line.productId] || 0) + Number(line.quantity || 0);
        }
        return next;
      });
      void broadcastOrgSync(organizationId, {
        type: 'stock:updated',
        productIds: (savedReceipt.lines || []).map((l) => l.productId).filter(Boolean),
      });
      void broadcastOrgSync(organizationId, { type: 'sale:changed', saleId: savedReceipt.saleId });
      if (savedReceipt.customer?.id) {
        const updatedPts =
          typeof (savedReceipt.customer as any).loyalty_points === 'number'
            ? (savedReceipt.customer as any).loyalty_points
            : typeof (savedReceipt.customer as any).loyaltyPoints === 'number'
            ? (savedReceipt.customer as any).loyaltyPoints
            : null;
        if (updatedPts !== null) {
          setRecentCustomersList((prev) => {
            const next = prev.map((c) =>
              c.id === savedReceipt.customer?.id ? { ...c, loyalty_points: updatedPts } : c
            );
            try {
              const raw = window.localStorage.getItem(`stackies_recent_pos_${organizationId}`);
              if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                  window.localStorage.setItem(
                    `stackies_recent_pos_${organizationId}`,
                    JSON.stringify({ ...parsed, customers: next })
                  );
                }
              }
            } catch {}
            return next;
          });
          try {
            const syncRaw = window.localStorage.getItem(`customers_sync:${organizationId}`);
            if (syncRaw) {
              const syncParsed = JSON.parse(syncRaw);
              if (Array.isArray(syncParsed)) {
                const nextSync = syncParsed.map((c: any) =>
                  c.id === savedReceipt.customer?.id ? { ...c, loyalty_points: updatedPts } : c
                );
                window.localStorage.setItem(`customers_sync:${organizationId}`, JSON.stringify(nextSync));
              }
            }
          } catch {}
        }
        void broadcastOrgSync(organizationId, { type: 'customer:updated', customerId: savedReceipt.customer.id });
      }
      void refreshMetrics();
    } catch (caught) {
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('stackies-after-print'));
      const msg = caught instanceof Error ? caught.message : '';
      const isActionMismatch =
        msg.includes('Failed to find Server Action') ||
        msg.includes('older or newer deployment') ||
        msg.includes('NEXT_NOT_FOUND');
      setNeedsReload(isActionMismatch);
      setError(
        isActionMismatch
          ? 'A newer POS version was deployed. Click "Reload POS" below to sync without signing out.'
          : 'Checkout could not be completed. Refresh the page and try again.'
      );
    } finally {
      setBusy(false);
      if (scanInput.current) {
        scanInput.current.focus();
      }
    }
  }

  return (
    <>
      <section
        className="print:hidden space-y-2"
        aria-labelledby="retail-pos-title"
        onClick={(e) => {
          const target = e.target as HTMLElement | null;
          if (!target?.closest?.('input, textarea, select, button, a')) {
            focusScanner();
          }
        }}
      >
        <div className="sr-only">
          <h2 id="retail-pos-title">Point of sale</h2>
          <p>Scan each barcode or search the catalogue. Completed sales reduce stock atomically.</p>
        </div>

        {!salesPermission && (
          <Alert variant="warning">
            Your role does not have checkout permission. An administrator can assign the Cashier role.
          </Alert>
        )}
        {!branchId && <Alert variant="warning">Choose an assigned branch before checkout.</Alert>}
        {error && !unmatchedBarcode && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-2rem)] shadow-lg">
            <Alert variant="error" title="Checkout needs attention">
              <div className="space-y-2">
                <p>{error}</p>
                {needsReload && (
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="rounded-lg bg-rose-700 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-800 cursor-pointer"
                  >
                    Reload POS
                  </button>
                )}
              </div>
            </Alert>
          </div>
        )}
        <div className="grid gap-3 lg:[zoom:0.85] lg:grid-cols-[1fr_440px_320px] xl:grid-cols-[1fr_520px_360px] lg:h-[calc((100dvh-28px)/0.85)] lg:overflow-hidden">
          {/* Left Column: Fast Barcode Scanner, Search, Categories, & Catalog */}
          <div className="min-w-0 min-h-0 flex flex-col justify-between gap-2.5 overflow-y-auto pr-0.5 lg:order-1">
            <div className="flex flex-col gap-2.5 shrink-0">
            {/* High-speed Barcode Scanner & Search Box (hidden while adding a new product or customer) */}
            {!unmatchedBarcode && !showCustomerModal && (
            <div className="relative rounded-xl border-2 border-brand-blue bg-white p-3 shadow-xs">
              <label htmlFor="pos-barcode-scanner" className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-blue">
                <Barcode className="h-4 w-4" /> Scan barcode, SKU or search product
              </label>
              <div className="relative mt-1">
                <input
                  id="pos-barcode-scanner"
                  ref={scanInput}
                  autoFocus
                  type="text"
                  aria-label="Scan barcode or search product"
                  placeholder="Scan barcode (auto-adds) or type to search..."
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={scanBarcode}
                  className="min-h-11 w-full rounded-lg border border-slate-300 bg-slate-50/50 px-3 pr-16 text-base font-mono outline-none focus:border-brand-blue focus:bg-white focus:ring-2 focus:ring-brand-blue/20"
                />
                <span className="pointer-events-none absolute right-3 top-3 text-xs font-semibold text-slate-400">
                  ↵ Enter
                </span>

                {query.trim().length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
                    {filteredProducts.length === 0 ? (
                      <div className="px-3 py-3 text-xs text-slate-500">
                        No matching products for &ldquo;{query.trim()}&rdquo;
                      </div>
                    ) : (
                      filteredProducts.slice(0, 12).map((product) => (
                        <button
                          key={product.id}
                          type="button"
                          disabled={!salesPermission}
                          onClick={() => {
                            addProduct(product);
                            setQuery('');
                            scanInput.current?.focus();
                          }}
                          className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">{product.name}</p>
                            <p className="truncate text-xs text-slate-500">
                              {product.sku}
                              {product.barcode ? ` · ${product.barcode}` : ''}
                              {` · Stock: ${product.quantity}`}
                            </p>
                          </div>
                          <span className="shrink-0 text-sm font-bold text-brand-blue">
                            {formatter.format(Number(product.selling_price))}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
            )}

            {/* Inline Horizontal Add New Product (when scanned barcode is not in inventory) */}
            {cashRequiredModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 print:hidden">
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4 text-center">
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-slate-900">Cash Amount Required</h3>
                <p className="text-xs text-slate-600">{cashRequiredModal}</p>
              </div>
              <div className="flex justify-center">
                <Button
                  type="button"
                  size="sm"
                  autoFocus
                  onClick={() => {
                    setCashRequiredModal(null);
                    setTimeout(() => cashTenderedInputRef.current?.focus(), 20);
                  }}
                  className="min-h-9 px-6"
                >
                  Close
                </Button>
              </div>
            </div>
          </div>
        )}

        {unmatchedBarcode && branchId && (
              <div className="rounded-xl border-2 border-brand-blue/40 bg-blue-50/40 p-3 space-y-2.5">
                {error && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                    {error}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-brand-navy truncate">
                      Add New Product — Barcode <span className="font-mono text-brand-blue">{unmatchedBarcode}</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Save directly to inventory and add to the current bill.
                      {quickLookupNote && (
                        <span className="ml-2 font-medium text-brand-blue">{quickLookupNote}</span>
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      isLoading={quickLookingUp}
                      disabled={quickLookingUp || quickBusy}
                      onClick={handleQuickBarcodeLookup}
                    >
                      Lookup
                    </Button>
                    <button
                      type="button"
                      onClick={() => {
                        setUnmatchedBarcode(null);
                        setError(null);
                        scanInput.current?.focus();
                      }}
                      className="min-h-8 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <Button
                      type="button"
                      size="sm"
                      isLoading={quickBusy}
                      disabled={quickBusy}
                      onClick={async () => {
                        const trimmedName = quickName.trim();
                        const parsedPrice = Number(quickPrice);
                        if (!trimmedName || !quickPrice.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
                          setError('Enter a valid product name and selling price.');
                          return;
                        }
                        if (!quickNoExpiry && !quickExpiryDate) {
                          setError('Select an expiry date or tick "No expiry".');
                          return;
                        }
                        setQuickBusy(true);
                        setError(null);
                        try {
                          const res = await createCustomProductAction({
                            organizationId,
                            branchId,
                            name: trimmedName,
                            sellingPrice: parsedPrice,
                            costPrice: quickCostPrice ? Number(quickCostPrice) : 0,
                            barcode: unmatchedBarcode,
                            sku: null,
                            categoryName: quickCategory.trim() || null,
                            expiryDate: quickNoExpiry ? null : (quickExpiryDate || null),
                            initialStock: quickStock ? Number(quickStock) : 1,
                          });
                          if (!res.success || !res.data) {
                            setError(res.error || 'Could not add product.');
                            return;
                          }
                          const created = res.data as {
                            id: string;
                            name: string;
                            sku: string;
                            barcode: string | null;
                            selling_price: number;
                            cost_price?: number;
                            category_name?: string;
                            quantity?: number;
                          };
                          const newProd: Product = {
                            id: created.id,
                            name: created.name,
                            sku: created.sku,
                            barcode: created.barcode,
                            selling_price: Number(created.selling_price),
                            cost_price: created.cost_price != null ? Number(created.cost_price) : undefined,
                            category_name: created.category_name || undefined,
                            quantity: Number(created.quantity ?? (quickStock ? Number(quickStock) : 1)),
                          };
                          setExtraProducts((prev) => [newProd, ...prev]);
                          const nextBasket = { ...basketRef.current, [newProd.id]: (basketRef.current[newProd.id] || 0) + 1 };
                          basketRef.current = nextBasket;
                          setBasket(nextBasket);
                          setUnmatchedBarcode(null);
                          setQuickName('');
                          setQuickPrice('');
                          setQuickCostPrice('');
                          setQuickCategory('');
                          setQuickStock('1');
                          setQuickExpiryDate('');
                          setQuickNoExpiry(false);
                          setQuery('');
                          scanInput.current?.focus();
                        } finally {
                          setQuickBusy(false);
                        }
                      }}
                      className="min-h-8 px-4"
                    >
                      Continue
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="col-span-2 space-y-0.5">
                    <label className="text-[10px] font-semibold uppercase text-slate-600">Product Name *</label>
                    <input
                      type="text"
                      autoFocus
                      placeholder="e.g. Anchor Milk 400g"
                      value={quickName}
                      onChange={(e) => setQuickName(e.target.value)}
                      className="min-h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-brand-blue"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <label className="text-[10px] font-semibold uppercase text-slate-600">Selling Price *</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="1050.00"
                      value={quickPrice}
                      onChange={(e) => setQuickPrice(e.target.value)}
                      className="min-h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono outline-none focus:border-brand-blue"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <label className="text-[10px] font-semibold uppercase text-slate-600">Cost Price</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="950.00"
                      value={quickCostPrice}
                      onChange={(e) => setQuickCostPrice(e.target.value)}
                      className="min-h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono outline-none focus:border-brand-blue"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <label className="text-[10px] font-semibold uppercase text-slate-600">Category</label>
                    <input
                      type="text"
                      placeholder="e.g. Dairy"
                      value={quickCategory}
                      onChange={(e) => setQuickCategory(e.target.value)}
                      className="min-h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-brand-blue"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <label className="text-[10px] font-semibold uppercase text-slate-600">Initial Stock *</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={quickStock}
                      onChange={(e) => setQuickStock(e.target.value)}
                      className="min-h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono outline-none focus:border-brand-blue"
                    />
                  </div>
                  <div className="col-span-2 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[10px] font-semibold uppercase text-slate-600">
                        Expiry Date {!quickNoExpiry && '*'}
                      </label>
                      <label className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={quickNoExpiry}
                          onChange={(e) => {
                            setQuickNoExpiry(e.target.checked);
                            if (e.target.checked) setQuickExpiryDate('');
                          }}
                          className="h-3 w-3 accent-brand-blue"
                        />
                        No expiry
                      </label>
                    </div>
                    <input
                      type="date"
                      disabled={quickNoExpiry}
                      value={quickExpiryDate}
                      onChange={(e) => setQuickExpiryDate(e.target.value)}
                      className="min-h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-brand-blue disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Inline Horizontal Select or Add Customer */}
            {showCustomerModal && (
              <div className="rounded-xl border-2 border-brand-blue/40 bg-blue-50/40 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-brand-navy truncate">
                      Select or Add Customer
                    </h3>
                    {newCustomerError && (
                      <p className="text-[11px] font-medium text-rose-600">{newCustomerError}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {includeCustomer && (
                      <button
                        type="button"
                        onClick={() => {
                          setIncludeCustomer(false);
                          setCustomerName('');
                          setCustomerPhone('');
                          setCustomerSearchQuery('');
                          setShowCustomerModal(false);
                        }}
                        className="min-h-8 rounded-lg border border-rose-200 bg-white px-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowCustomerModal(false)}
                      className="min-h-8 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    {customerSearchQuery.trim().replace(/[\s().-]/g, '').length >= 10 &&
                      !customerSearchBusy &&
                      customerSearchResults.length === 0 && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={newCustomerBusy}
                          isLoading={newCustomerBusy}
                          onClick={() => void handleSaveNewCustomer()}
                          className="min-h-8 px-4"
                        >
                          Save &amp; Select
                        </Button>
                      )}
                  </div>
                </div>

                {(() => {
                  const cleanDigits = customerSearchQuery.trim().replace(/[\s().-]/g, '');
                  const showNameInput =
                    cleanDigits.length >= 10 && !customerSearchBusy && customerSearchResults.length === 0;
                  return (
                    <div className={`grid grid-cols-1 gap-2 ${showNameInput ? 'sm:grid-cols-2' : ''}`}>
                      <div className="space-y-0.5">
                        <label className="text-[10px] font-semibold uppercase text-slate-600">
                          Phone Number *
                        </label>
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                          <input
                            type="tel"
                            autoFocus
                            placeholder="Type phone number..."
                            value={customerPhone}
                            onChange={(e) => {
                              const val = e.target.value;
                              setCustomerPhone(val);
                              setCustomerSearchQuery(val);
                              if (includeCustomer) setIncludeCustomer(false);
                            }}
                            className="min-h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 text-xs outline-none focus:border-brand-blue"
                          />
                        </div>
                      </div>
                      {showNameInput && (
                        <div className="space-y-0.5">
                          <label className="text-[10px] font-semibold uppercase text-slate-600">
                            Customer Name *
                          </label>
                          <input
                            type="text"
                            autoFocus
                            placeholder="New customer — enter name"
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            className="min-h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-brand-blue"
                          />
                        </div>
                      )}
                    </div>
                  );
                })()}

                {customerSearchQuery.trim().length > 0 && (
                  <div className="max-h-28 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                    {customerSearchBusy ? (
                      <p className="p-2 text-xs text-slate-500">Verifying...</p>
                    ) : customerSearchResults.length === 0 ? (
                      <p className="p-2 text-xs text-slate-500">
                        {customerSearchQuery.trim().replace(/[\s().-]/g, '').length < 7
                          ? 'Type the full phone number to verify customer.'
                          : 'No customer found with this phone number.'}
                      </p>
                    ) : (
                      customerSearchResults.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setCustomerName(c.name);
                            setCustomerPhone(c.phone || '');
                            setIncludeCustomer(true);
                            setShowCustomerModal(false);
                          }}
                          className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs hover:bg-slate-50 cursor-pointer"
                        >
                          <span className="font-semibold text-slate-900">
                            {c.name} {c.phone ? `(${c.phone})` : ''}
                          </span>
                          <span className="text-[11px] text-emerald-700 font-medium">Select ✓</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Metro Action Tiles (5-button Row 1 + 6-button Row 2) */}
            <div className="space-y-2.5 pt-1">
              {/* Row 1: 5 equal-sized primary controls */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    setShowCloseShiftModal(true);
                    setCloseShiftLoading(true);
                    try {
                      const colomboDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date());
                      const dayStartIso = new Date(`${colomboDate}T00:00:00+05:30`).toISOString();
                      const supabase = createClient();
                      const { data } = await supabase
                        .from('retail_sales')
                        .select('id, receipt_number, total, status, payment_edited_at, payment_method, loyalty_points_redeemed, store_credit_used, retail_sale_tenders(payment_method, amount)')
                        .eq('organization_id', organizationId)
                        .gte('created_at', dayStartIso);

                      const rows = (data || []) as any[];
                      const active = rows.filter((r) => r.status !== 'voided');
                      const voided = rows.filter((r) => r.status === 'voided');
                      const sumMethod = (methods: string[]) =>
                        active.reduce((sum, r) => {
                          const ts = Array.isArray(r.retail_sale_tenders) ? r.retail_sale_tenders : [];
                          if (ts.length > 0) {
                            return (
                              sum +
                              ts
                                .filter((t: any) => methods.includes(String(t.payment_method || '')))
                                .reduce((s: number, t: any) => s + Number(t.amount || 0), 0)
                            );
                          }
                          return methods.includes(String(r.payment_method || '')) ? sum + Number(r.total || 0) : sum;
                        }, 0);

                      setCloseShiftSummary({
                        date: colomboDate,
                        startingBalance: Number(activeShift?.openingFloat || 0),
                        cashSales: sumMethod(['cash']),
                        cardSales: sumMethod(['card', 'external_card']),
                        bankTransferSales: sumMethod(['bank_transfer']),
                        creditSales: sumMethod(['credit']),
                        chequeSales: sumMethod(['cheque']),
                        uberSales: sumMethod(['uber']),
                        pickmeSales: sumMethod(['pickme']),
                        voidedSales: voided.reduce((s, r) => s + Number(r.total || 0), 0),
                        voidedCount: voided.length,
                        voidedInvoices: voided.map((r) => String(r.receipt_number || '')).filter(Boolean),
                        editedInvoices: active.filter((r) => Boolean(r.payment_edited_at)).map((r) => String(r.receipt_number || '')).filter(Boolean),
                        loyaltyRedeemed: active.reduce((s, r) => s + Number(r.loyalty_points_redeemed || 0), 0),
                        storeCreditUsed: active.reduce((s, r) => s + Number(r.store_credit_used || 0), 0),
                        totalSales: active.reduce((s, r) => s + Number(r.total || 0), 0),
                      });
                    } catch {
                      setCloseShiftSummary(null);
                    } finally {
                      setCloseShiftLoading(false);
                    }
                  }}
                  className="flex flex-col justify-between rounded-xl border-2 border-brand-blue/50 bg-sky-50 p-3.5 min-h-[116px] text-left shadow-sm hover:bg-sky-100/70 transition cursor-pointer"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-blue text-white">
                    <Lock className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold tracking-tight text-slate-900">Close Shift</div>
                    <div className="text-[10px] font-semibold text-brand-blue">End of day summary</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => void openXReportModal()}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 min-h-[116px] text-left hover:border-sky-300 hover:bg-sky-50/40 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between w-full">
                    <TrendingUp className="w-5 h-5 text-slate-800" strokeWidth={1.6} />
                    <span className="text-[11px] font-semibold text-brand-blue">View →</span>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 leading-tight">Shift Summary</div>
                    <div className="text-[10px] text-slate-500">X-Report</div>
                  </div>
                </button>

                <div
                  aria-disabled="true"
                  className="flex flex-col justify-between text-left rounded-xl border border-slate-200/80 bg-white/80 p-3.5 min-h-[116px] select-none cursor-default opacity-75"
                >
                  <Lock className="w-5 h-5 text-slate-400" strokeWidth={1.6} />
                  <div>
                    <div className="text-xs font-semibold text-slate-700">Lock Shift</div>
                    <div className="text-[10px] text-slate-400">Coming soon</div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowStackiesPrintersModal(true);
                    if (typeof window !== 'undefined') {
                      setBridgeReceiptPrinter(window.localStorage.getItem('stackies:receipt_printer') || '');
                      setBridgeStickerPrinter(window.localStorage.getItem('stackies:sticker_printer') || '');
                    }
                    fetch('http://127.0.0.1:19100/printers')
                      .then((r) => (r.ok ? r.json() : null))
                      .then((data) => {
                        if (Array.isArray(data?.printers)) {
                          setBridgeConnected(true);
                          setBridgePrinters(data.printers);
                        } else {
                          setBridgeConnected(false);
                        }
                      })
                      .catch(() => setBridgeConnected(false));
                  }}
                  title={usbStatusHint || usbPrinterLabel || 'Stackies Printers'}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 min-h-[116px] text-left cursor-pointer transition ${
                    usbPrinterLabel || bridgeConnected
                      ? 'border-sky-300 bg-sky-50/90 hover:bg-sky-100/80'
                      : 'border-slate-200 bg-white hover:bg-sky-50/60 hover:border-sky-300'
                  }`}
                >
                  <Printer
                    className={`w-5 h-5 ${usbPrinterLabel || bridgeConnected ? 'text-brand-blue' : 'text-slate-800'}`}
                    strokeWidth={1.6}
                  />
                  <div>
                    <div className={`text-xs font-semibold ${usbPrinterLabel || bridgeConnected ? 'text-sky-950' : 'text-slate-900'}`}>
                      {typeof window !== 'undefined' && (new URLSearchParams(window.location.search).get('kiosk') === '1' || window.sessionStorage.getItem('stackies:kiosk') === '1')
                        ? 'Desktop Mode'
                        : 'Download App'}
                    </div>
                    <div className={`text-[10px] truncate ${usbPrinterLabel || bridgeConnected ? 'text-sky-700' : 'text-slate-500'}`}>
                      {bridgeConnected ? 'Stackies Bridge' : usbPrinterLabel ? 'Silent Print Active' : 'Silent print & app'}
                    </div>
                  </div>
                </button>

                <div
                  aria-disabled="true"
                  className="flex flex-col justify-between text-left rounded-xl border border-slate-200/80 bg-white/80 p-3.5 min-h-[116px] select-none cursor-default"
                >
                  <Tag className="w-5 h-5 text-slate-800" strokeWidth={1.6} />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">Price Check</div>
                    <div className="text-[10px] text-slate-400">Scan price &amp; stock</div>
                  </div>
                </div>
              </div>

              {/* Row 2: 6 equal-sized cashier tools */}
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowHeldBillsModal(true)}
                  className={`flex flex-col justify-between text-left rounded-xl border p-3.5 min-h-[108px] transition cursor-pointer ${
                    heldCarts.length > 0
                      ? 'border-sky-300 bg-sky-50/70 hover:bg-sky-50'
                      : 'border-slate-200/80 bg-white/80 hover:border-sky-300 hover:bg-sky-50/40'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <FileText className="w-5 h-5 text-slate-800" strokeWidth={1.6} />
                    {heldCarts.length > 0 && (
                      <span className="rounded-full bg-brand-blue px-2 py-0.5 text-[10px] font-bold text-white">
                        {heldCarts.length}
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-800">View Hold Bills</div>
                    <div className="text-[10px] text-slate-400">Resume [F9]</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRefundStep('pin');
                    setRefundPin('');
                    setRefundPinError(null);
                    setRefundAuthorizedBy(null);
                    setRefundInvoiceQuery('');
                    setRefundSale(null);
                    setRefundQtys({});
                    setRefundMethod('cash');
                    setRefundRestock(true);
                    setRefundReason('');
                    setRefundError(null);
                    setShowRefundModal(true);
                  }}
                  className="flex flex-col justify-between text-left rounded-xl border border-slate-200/80 bg-white/80 hover:border-sky-300 hover:bg-sky-50/40 p-3.5 min-h-[108px] transition cursor-pointer"
                >
                  <RotateCcw className="w-5 h-5 text-slate-800" strokeWidth={1.6} />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">Refunds</div>
                    <div className="text-[10px] text-slate-500">Return &amp; credit</div>
                  </div>
                </button>

                <div
                  aria-disabled="true"
                  className="flex flex-col justify-between text-left rounded-xl border border-slate-200/80 bg-white/80 p-3.5 min-h-[108px] select-none cursor-default"
                >
                  <ArrowUpFromLine className="w-5 h-5 text-slate-800" strokeWidth={1.6} />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">Cash Drop</div>
                    <div className="text-[10px] text-slate-400">Safe drop &amp; paid out</div>
                  </div>
                </div>

                <div
                  aria-disabled="true"
                  className="flex flex-col justify-between text-left rounded-xl border border-slate-200/80 bg-white/80 p-3.5 min-h-[108px] select-none cursor-default opacity-75"
                >
                  <Coffee className="w-5 h-5 text-slate-400" strokeWidth={1.6} />
                  <div>
                    <div className="text-xs font-semibold text-slate-700">Staff Expense</div>
                    <div className="text-[10px] text-slate-400">Coming soon</div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowMetroKeyboard((v) => !v)}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 min-h-[108px] text-left cursor-pointer transition ${
                    showMetroKeyboard
                      ? 'border-sky-400 bg-sky-50/90'
                      : 'border-slate-200 bg-white hover:bg-sky-50/60 hover:border-sky-300'
                  }`}
                >
                  <Keyboard className="w-5 h-5 text-slate-800" strokeWidth={1.6} />
                  <div>
                    <div className="text-xs font-semibold text-slate-900 leading-tight">Keyboard</div>
                    <div className="text-[10px] text-slate-500">{showMetroKeyboard ? 'Hide' : 'Open'}</div>
                  </div>
                </button>

                <div className="relative group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 min-h-[108px] hover:border-sky-300 hover:bg-sky-50/40 transition cursor-default">
                  <div className="hidden group-hover:block absolute bottom-full right-0 mb-2 z-40 w-56 rounded-xl border border-slate-200 bg-white p-3 shadow-xl text-xs space-y-1.5">
                    <p className="font-bold text-brand-navy border-b border-slate-100 pb-1">POS Shortcuts</p>
                    <div className="grid grid-cols-[64px_1fr] gap-y-1 text-[11px]">
                      <span className="font-mono font-semibold text-brand-blue">F1</span><span className="text-slate-700">Scan / Search</span>
                      <span className="font-mono font-semibold text-brand-blue">F2</span><span className="text-slate-700">Customer</span>
                      <span className="font-mono font-semibold text-brand-blue">F4</span><span className="text-slate-700">Void Last Item</span>
                      <span className="font-mono font-semibold text-brand-blue">F8</span><span className="text-slate-700">Hold Cart</span>
                      <span className="font-mono font-semibold text-brand-blue">F9</span><span className="text-slate-700">Recall Cart</span>
                      <span className="font-mono font-semibold text-brand-blue">F10</span><span className="text-slate-700">Deposit Return</span>
                      <span className="font-mono font-semibold text-brand-blue">F11</span><span className="text-slate-700">Card Payment</span>
                      <span className="font-mono font-semibold text-brand-blue">F12</span><span className="text-slate-700">QR / PickMe</span>
                      <span className="font-mono font-semibold text-brand-blue">Space</span><span className="text-slate-700">Pay &amp; Print</span>
                    </div>
                  </div>
                  <Keyboard className="w-5 h-5 text-slate-800" strokeWidth={1.6} />
                  <div>
                    <div className="text-xs font-semibold text-slate-900 leading-tight">Shortcuts</div>
                    <div className="text-[10px] text-slate-500">Hotkeys</div>
                  </div>
                </div>
              </div>
            </div>
            </div>

            {/* Bottom Zone: Keyboard */}
            <div className="flex flex-col gap-2.5 shrink-0">

            {/* Embedded Large 3-Mode On-Screen Keyboard */}
            {showMetroKeyboard && (
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {([
                      { id: 'abc', label: 'A-Z' },
                      { id: '123', label: '1-0' },
                      { id: 'sym', label: '#+=' },
                    ] as const).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setKeyboardTab(tab.id)}
                        className={`px-4 py-1.5 rounded-lg text-sm font-semibold cursor-pointer transition ${
                          keyboardTab === tab.id
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleMetroKeyPress('CLEAR')}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-100 text-sm font-medium text-slate-700 hover:bg-slate-200 cursor-pointer"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleMetroKeyPress('BACKSPACE')}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-100 text-sm font-medium text-slate-700 hover:bg-slate-200 cursor-pointer"
                    >
                      ⌫
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleMetroKeyPress('ENTER')}
                      className="px-4 py-1.5 rounded-lg bg-sky-600 text-sm font-semibold text-white hover:bg-sky-700 cursor-pointer"
                    >
                      Enter
                    </button>
                  </div>
                </div>

                {keyboardTab === 'abc' && (
                  <div className="space-y-2">
                    {[
                      ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
                      ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
                      ['Z', 'X', 'C', 'V', 'B', 'N', 'M', ' '],
                    ].map((row, idx) => (
                      <div key={idx} className="flex flex-wrap gap-2">
                        {row.map((k) => (
                          <button
                            key={k === ' ' ? 'SPACE' : k}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleMetroKeyPress(k)}
                            className={`h-16 rounded-lg border border-slate-200 bg-slate-50 text-base font-bold text-slate-800 hover:bg-sky-50 hover:border-sky-300 active:bg-sky-100 cursor-pointer ${
                              k === ' ' ? 'flex-1 min-w-[110px]' : 'flex-1 min-w-[36px]'
                            }`}
                          >
                            {k === ' ' ? 'Space' : k}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}

                {keyboardTab === '123' && (
                  <div className="grid grid-cols-6 gap-2">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', ' ', 'SKU-'].map((k) => (
                      <button
                        key={k === ' ' ? 'SPACE' : k}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleMetroKeyPress(k)}
                        className="h-20 rounded-lg border border-slate-200 bg-slate-50 text-lg font-bold text-slate-800 hover:bg-sky-50 hover:border-sky-300 active:bg-sky-100 cursor-pointer"
                      >
                        {k === ' ' ? 'Space' : k === 'SKU-' ? 'SKU' : k}
                      </button>
                    ))}
                  </div>
                )}

                {keyboardTab === 'sym' && (
                  <div className="grid grid-cols-8 sm:grid-cols-11 gap-2">
                    {[
                      '~', '`', '!', '@', '#', '$', '%', '^', '&', '*', '(',
                      ')', '_', '+', '-', '=', '{', '}', '|', '[', ']', '\\',
                      ':', '"', '<', '>', '?', '/', '.', ',', "'", ';',
                    ].map((k) => (
                      <button
                        key={k}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleMetroKeyPress(k)}
                        className="h-16 rounded-lg border border-slate-200 bg-slate-50 text-base font-bold text-slate-800 hover:bg-sky-50 hover:border-sky-300 active:bg-sky-100 cursor-pointer"
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            </div>

          </div>

          {/* Far Right Column: Recent Bills / Recent Customers Switcher + Bottom Action Buttons */}
          <div className="flex flex-col justify-between gap-3 min-h-0 h-full overflow-y-auto pr-0.5 lg:order-3">
            <div className="flex flex-col gap-2.5 shrink-0">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 h-fit">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100/80 p-1">
              <button
                type="button"
                onClick={() => setMiddlePanelTab('customers')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer ${
                  middlePanelTab === 'customers'
                    ? 'bg-white text-sky-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Recent Customers</span>
              </button>
              <button
                type="button"
                onClick={() => setMiddlePanelTab('bills')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer ${
                  middlePanelTab === 'bills'
                    ? 'bg-white text-sky-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Recent Bills</span>
              </button>
            </div>

            {middlePanelTab === 'bills' ? (
              recentBillsLoading ? (
                <div className="py-4 text-center text-xs text-slate-500">Loading recent bills...</div>
              ) : recentBills.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-500">No recent bills found.</div>
              ) : (
                <div className="space-y-2">
                  {recentBills.slice(0, 5).map((bill) => (
                    <div
                      key={bill.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200/80 px-3.5 py-2.5 hover:bg-slate-50/70 transition"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate">
                          {bill.receipt_number}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {bill.customer_name || 'Walk-in'} &middot;{' '}
                          {new Date(bill.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {bill.payment_method ? ` · ${(bill.payment_method === 'external_card' ? 'card' : bill.payment_method).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0 ml-3">
                        <div className="text-sm font-bold text-slate-900">
                          LKR {Number(bill.total || 0).toFixed(2)}
                        </div>
                        <button
                          type="button"
                          onClick={() => void openRecentBillPreview(bill.id)}
                          className="text-xs font-medium text-sky-600 hover:underline cursor-pointer"
                        >
                          View bill &rarr;
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : recentCustomersList.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No recent customers cached yet.
              </div>
            ) : (
              <div className="space-y-2">
                {recentCustomersList.map((c) => {
                  const isAttached = includeCustomer && customerPhone && c.phone === customerPhone;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setCustomerName(c.name);
                        setCustomerPhone(c.phone || '');
                        setIncludeCustomer(true);
                      }}
                      className={`w-full flex items-center justify-between text-left rounded-xl border px-3.5 py-2.5 transition cursor-pointer ${
                        isAttached
                          ? 'border-sky-300 bg-sky-50/70'
                          : 'border-slate-200/80 hover:border-sky-200 hover:bg-sky-50/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate">{c.name}</div>
                        <div className="text-xs text-slate-500 truncate">
                          {c.phone || 'No phone'}
                          {c.lastPurchaseAt
                            ? (() => {
                                const d = new Date(c.lastPurchaseAt);
                                const now = new Date();
                                const isToday =
                                  d.getFullYear() === now.getFullYear() &&
                                  d.getMonth() === now.getMonth() &&
                                  d.getDate() === now.getDate();
                                return ` · ${
                                  isToday
                                    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                    : d.toLocaleDateString([], { month: 'short', day: 'numeric' })
                                }`;
                              })()
                            : ''}
                          {c.loyaltyPoints != null ? (
                            <span className="ml-1.5 font-semibold text-sky-600">
                              · {Number(c.loyaltyPoints).toLocaleString()} pts
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <span className="shrink-0 ml-2 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700">
                        {isAttached ? 'Selected' : 'Attach'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

            {/* Quick Action Buttons: Add Customer & Add Discount */}
            <div className="grid grid-cols-2 gap-2 shrink-0 w-full">
              <button
                type="button"
                onClick={() => {
                  setNewCustomerError(null);
                  setShowCustomerModal(true);
                }}
                className={`w-full flex min-h-[68px] items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
                  includeCustomer && customerName
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-950 shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-sm'
                }`}
              >
                <UserCheck
                  className={`h-4 w-4 shrink-0 ${
                    includeCustomer && customerName ? 'text-emerald-600' : 'text-slate-500'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  {includeCustomer && customerName ? (
                    <>
                      <div className="text-[11px] font-semibold text-emerald-700 leading-tight">Customer ✓</div>
                      <div className="text-xs font-bold text-emerald-950 leading-snug line-clamp-2 break-words">
                        {customerName}
                      </div>
                    </>
                  ) : (
                    <div className="text-sm font-bold text-slate-700">Add Customer</div>
                  )}
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingDiscountPct(Number(discountPercent) || 0);
                  setManagerPinError(null);
                  setShowDiscount(true);
                }}
                className={`w-full flex min-h-[68px] items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
                  Number(discountPercent) > 0
                    ? 'border-sky-500 bg-sky-50 text-sky-950 shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-sm'
                }`}
              >
                <Tag
                  className={`h-4 w-4 shrink-0 ${
                    Number(discountPercent) > 0 ? 'text-sky-600' : 'text-slate-500'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  {Number(discountPercent) > 0 ? (
                    <>
                      <div className="text-xs font-bold text-sky-950 leading-tight">
                        Discount ({discountPercent}%)
                      </div>
                      <div className="text-[11px] font-semibold text-sky-700 leading-snug">
                        -LKR {discount.discountAmount.toFixed(2)}
                      </div>
                    </>
                  ) : (
                    <div className="text-sm font-bold text-slate-700">Add Discount</div>
                  )}
                </div>
              </button>
            </div>

            {/* Secondary Quick Action Row: Loyalty / Store Credits & Hold Bill */}
            <div className="grid grid-cols-2 gap-2 shrink-0 w-full">
              <button
                type="button"
                onClick={() => {
                  setShowLoyaltyModal(true);
                  if (includeCustomer && customerPhone.trim()) {
                    const phone = customerPhone.trim();
                    const supabase = createClient();
                    void (async () => {
                      try {
                        const { data: loyaltyMap } = await supabase.rpc('get_cross_system_loyalty_points', {
                          p_organization_id: organizationId,
                        });
                        if (loyaltyMap && typeof loyaltyMap === 'object') {
                          const pts = (loyaltyMap as Record<string, unknown>)[phone];
                          setAttachedCustomerLoyaltyPoints(pts != null ? Number(pts) : 0);
                        }
                      } catch {}
                    })();
                  } else {
                    setAttachedCustomerLoyaltyPoints(null);
                  }
                }}
                className="w-full flex min-h-[68px] items-center gap-2.5 rounded-xl border border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/40 px-3.5 py-2.5 text-left transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 shadow-sm"
              >
                <Landmark className="h-4 w-4 shrink-0 text-slate-800" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-800 leading-tight">Loyalty / Store Credits</div>
                  <div className={`text-[11px] leading-snug ${includeCustomer && customerPhone.trim() ? 'font-bold text-brand-blue' : 'text-slate-500'}`}>
                    {includeCustomer && customerPhone.trim()
                      ? attachedCustomerIsNew
                        ? 'New'
                        : `${(attachedCustomerLoyaltyPoints ?? 0).toLocaleString()} pts`
                      : autoApplyLoyaltyCredit
                        ? 'Auto-apply ON'
                        : 'Tap to manage'}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={holdCurrentCart}
                disabled={!cartLines.length || busy}
                className="w-full flex min-h-[68px] items-center gap-2.5 rounded-xl border border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/40 px-3.5 py-2.5 text-left transition cursor-pointer disabled:border-slate-200/80 disabled:bg-white/80 disabled:opacity-60 disabled:cursor-not-allowed shadow-sm"
              >
                <ShoppingBag className={`h-4 w-4 shrink-0 ${cartLines.length ? 'text-slate-800' : 'text-slate-400'}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-800 leading-tight">Hold Bill</div>
                  <div className="text-[11px] text-slate-500 leading-snug">Pause [F8]</div>
                </div>
              </button>
            </div>
            </div>

            {/* Bottom Group: Billing / Payment Card + Print/Complete Sale */}
            <div className="flex flex-col gap-2.5 shrink-0">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 overflow-hidden">
                    {tenders.length === 1 && tenders[0].method === 'pickme' ? (
                      <img src="/logos/pickme.png" alt="PickMe" className="h-8 w-8 object-cover" />
                    ) : tenders.length === 1 && tenders[0].method === 'uber' ? (
                      <img src="/logos/uber.png" alt="Uber" className="h-8 w-8 object-cover bg-black" />
                    ) : tenders.length === 1 && tenders[0].method === 'card' ? (
                      <CreditCard className="h-4 w-4" />
                    ) : (
                      <Banknote className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-500 leading-tight">Payment</p>
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {tenders.length === 1
                        ? tenderMethods.find((m) => m.id === tenders[0].method)?.label || tenders[0].method
                        : 'Split Payment'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPaymentModalMethod(tenders[0]?.method || 'cash');
                    setProviderInvoiceDraft(providerInvoiceNumber);
                    setChequeNumberDraft(chequeNumber);
                    setChequeBankDraft(chequeBank);
                    setChequeDateDraft(chequeDate);
                    setPaymentModalError(null);
                    setShowPaymentModal(true);
                  }}
                  className="shrink-0 rounded-lg border border-brand-blue/30 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-brand-blue hover:bg-blue-100 transition cursor-pointer"
                >
                  Change
                </button>
              </div>

              {tenders.length === 1 && tenders[0].method === 'cash' && discount.total > 0 && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700">Cash Given:</span>
                    <input
                      ref={cashTenderedInputRef}
                      type="number"
                      min={discount.total}
                      step="0.01"
                      placeholder=""
                      value={cashTendered}
                      onChange={(e) => setCashTendered(e.target.value)}
                      className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-right font-mono text-sm font-semibold text-slate-700 outline-none focus:border-brand-blue"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(discount.total < 500
                      ? [500, 1000, 5000]
                      : discount.total <= 1000
                        ? [1000, 5000]
                        : discount.total <= 1500
                          ? [1500, 2000, 5000]
                          : discount.total <= 5000
                            ? [2000, 5000]
                            : [10000]
                    ).filter((amt) => amt >= discount.total).map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setCashTendered(String(amt))}
                        className={`rounded border px-2 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                          cashTendered === String(amt)
                            ? 'border-brand-blue bg-brand-blue text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {amt.toLocaleString()}
                      </button>
                    ))}
                  </div>
                  {cashChangeDue !== null && (
                    <div className="flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2.5 font-bold text-emerald-900">
                      <span className="text-xs font-bold uppercase tracking-wide">Balance:</span>
                      <span className="text-xl font-black">{formatter.format(cashChangeDue)}</span>
                    </div>
                  )}
                </div>
              )}

              {tenders.length > 1 && (
                <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-600">
                  {tenders
                    .map((t) => `${tenderMethods.find((m) => m.id === t.method)?.label || t.method}: ${formatter.format(Number(t.amount) || 0)}`)
                    .join(' · ')}
                </div>
              )}

              {!(tenders.length === 1 && tenders[0].method === 'cash' && discount.total > 0) && (
                <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                  <span className="font-semibold text-slate-600">Total Due:</span>
                  <span className="font-bold text-slate-900">{formatter.format(discount.total)}</span>
                </div>
              )}
            </div>

            {/* Bottom Action Row inside Far Right Column: Stacked Print Bill / Reprint Last Bill on left, Complete Sale on right */}
            <div className="grid grid-cols-12 gap-3 shrink-0 items-stretch min-h-[124px]">
              <div className="col-span-5 flex flex-col gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={printPhysicalBill}
                  onClick={() => setPrintPhysicalBill((v) => !v)}
                  className={`flex-1 flex flex-col justify-between rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                    printPhysicalBill
                      ? 'border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100/80'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <Printer className={`w-4 h-4 ${printPhysicalBill ? 'text-sky-600' : 'text-slate-400'}`} strokeWidth={1.7} />
                    <span
                      className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                        printPhysicalBill ? 'bg-sky-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition-transform ${
                          printPhysicalBill ? 'translate-x-3.5' : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold leading-tight">Print Bill</div>
                    <div className={`text-[10px] font-bold uppercase ${printPhysicalBill ? 'text-sky-600' : 'text-slate-400'}`}>
                      {printPhysicalBill ? 'On' : 'Off'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleReprintLastBill()}
                  className="flex-1 flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 px-2.5 py-2.5 text-center shadow-xs transition cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-slate-600" strokeWidth={1.7} />
                  <span className="text-[11px] font-semibold text-slate-800 leading-tight">Reprint Last Bill</span>
                </button>
              </div>

              <button
                ref={payButtonRef}
                type="submit"
                form="pos-checkout-form"
                disabled={
                  !salesPermission ||
                  !branchId ||
                  !cartLines.length ||
                  (counterMode === 'liquor' && !ageVerified) ||
                  (includeCustomer && (!customerName.trim() || !customerPhone.trim())) ||
                  creditMissingCustomer ||
                  remaining !== 0 ||
                  missingProviderRate ||
                  busy
                }
                className="col-span-7 flex flex-col items-center justify-center gap-2 rounded-xl border border-sky-400 bg-sky-600 hover:bg-sky-700 text-white px-4 py-4 shadow-sm transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-sky-600"
              >
                <CheckCircle2 className="w-7 h-7 text-white" strokeWidth={1.8} />
                <div className="text-center">
                  <div className="text-base font-bold tracking-tight leading-tight">
                    {busy ? 'Processing...' : editingSale ? 'Update Sale' : 'Complete Sale'}
                  </div>
                  <div className="text-[11px] text-sky-100 mt-0.5">
                    {printPhysicalBill ? 'Pay & print [SPACE]' : 'Pay & finish [SPACE]'}
                  </div>
                </div>
              </button>
            </div>
            </div>
          </div>

          {/* Middle Column: Bill & Checkout Form */}
          <form
            id="pos-checkout-form"
            onSubmit={checkout}
            className="flex min-h-0 flex-col justify-between overflow-hidden rounded-xl border border-brand-line bg-white p-3.5 shadow-xs lg:order-2"
          >
            <div className="flex flex-1 min-h-0 flex-col space-y-3">

              {/* Bill Header */}
              <div className="flex items-center justify-between border-b border-brand-line pb-3">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-5 w-5 text-brand-blue" />
                  <h3 className="font-bold text-brand-navy">
                    {editingSale ? `Editing ${editingSale.receiptNumber}` : 'Current Bill'}
                  </h3>
                  {editingSale && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSale(null);
                        setBasket({});
                        router.back();
                      }}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      Cancel
                    </button>
                  )}
                  <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-bold text-brand-blue">
                    {cartLines.length} {cartLines.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  {receipt && (
                    <button
                      type="button"
                      onClick={handleReprintLastBill}
                      className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-brand-blue hover:text-brand-blue transition cursor-pointer"
                      title={`Reprint ${receipt.receiptNumber}`}
                    >
                      <Printer className="h-3 w-3" /> Reprint
                    </button>
                  )}
                  {cartLines.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setConfirmClearOpen(true)}
                      className="flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-800 transition cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Clear Bill
                    </button>
                  )}
                </div>
              </div>

              {confirmClearOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
                  <div className="w-full max-w-xs rounded-2xl bg-white p-5 shadow-xl space-y-4">
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-slate-900">Clear Current Bill?</h3>
                      <p className="text-xs text-slate-600">
                        Remove all {cartLines.length} {cartLines.length === 1 ? 'item' : 'items'} from the current bill?
                      </p>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmClearOpen(false)}
                        className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          clearBill();
                          setConfirmClearOpen(false);
                        }}
                        className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                      >
                        Clear Bill
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Bill Cart Items */}
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pr-1 [scrollbar-width:thin] [scrollbar-color:#cbd5e1_transparent]">
                {cartLines.length ? (
                  <div className="divide-y divide-slate-100">
                  {cartLines.map(({ product, quantity }) => (
                    <div
                      key={product.id}
                      ref={(el) => {
                        cartRowRefs.current[product.id] = el;
                      }}
                      className={`group grid grid-cols-[minmax(0,1fr)_auto_96px_20px] items-center gap-2 px-1.5 py-1.5 rounded-md transition-colors duration-500 ${
                        flashLineId === product.id ? 'bg-sky-100' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-brand-navy" title={product.name}>
                          {product.name}
                        </p>
                        <p className="text-[10px] text-slate-400 leading-tight">
                          {formatter.format(Number(product.selling_price))}
                        </p>
                      </div>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          aria-label={quantity <= 1 ? `Remove ${product.name} from bill` : `Remove one ${product.name}`}
                          onClick={() => (quantity <= 1 ? removeProductFromCart(product.id) : changeQuantity(product, -1))}
                          className={`flex h-6 w-6 items-center justify-center rounded-md border bg-white transition cursor-pointer ${
                            quantity <= 1
                              ? 'border-rose-200 text-rose-500 hover:bg-rose-50'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {quantity <= 1 ? <Trash2 className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
                        </button>
                        <input
                          type="number"
                          min="0.001"
                          step="any"
                          aria-label={`Quantity for ${product.name}`}
                          value={quantity}
                          onChange={(e) => setExactQuantity(product, e.target.value)}
                          className="w-9 rounded border border-transparent bg-transparent px-0.5 py-0.5 text-center text-xs font-bold font-mono hover:border-slate-200 focus:border-brand-blue focus:bg-white focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label={`Add one ${product.name}`}
                          onClick={() => changeQuantity(product, 1)}
                          className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <span className="text-right text-xs font-semibold text-slate-900 font-mono tabular-nums">
                        {formatter.format(Number(product.selling_price) * quantity)}
                      </span>

                      <button
                        type="button"
                        aria-label={`Remove ${product.name} from bill`}
                        onClick={() => removeProductFromCart(product.id)}
                        className="flex h-5 w-5 items-center justify-center text-slate-300 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-rose-600 transition cursor-pointer"
                        title="Remove from cart"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  </div>
                ) : (
                  <div className="py-8 text-center space-y-2.5">
                    <p className="text-lg font-semibold text-slate-600">
                      Scan or select products to build bill
                    </p>
                    {receipt && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={handleReprintLastBill}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-brand-blue/30 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-brand-blue hover:bg-blue-100 transition cursor-pointer"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Reprint Last Bill ({receipt.receiptNumber})
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Discount Slider Popup */}
              {showDiscount && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
                  <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-slate-900">Apply Discount</h3>
                      <button
                        type="button"
                        onClick={() => setShowDiscount(false)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-600">Discount Percentage</span>
                        <span className="text-lg font-bold text-brand-blue">{pendingDiscountPct}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={50}
                        step={0.5}
                        value={pendingDiscountPct}
                        onChange={(e) => {
                          setPendingDiscountPct(Number(e.target.value));
                          setManagerPinError(null);
                        }}
                        className="w-full accent-brand-blue cursor-pointer"
                      />
                      <p className="text-[11px] text-slate-500">
                        Slide right to apply discounts above 10% (Manager PIN required).
                      </p>
                      <div className="flex justify-between gap-1.5">
                        {QUICK_DISCOUNTS.map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => applyDiscountFromModal(pct)}
                            className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
                              pendingDiscountPct === pct
                                ? 'bg-brand-blue text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>

                      {pendingDiscountPct > DEFAULT_CASHIER_DISCOUNT_LIMIT && (
                        <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 p-3">
                          <label className="block text-xs font-semibold text-amber-900">
                            Manager PIN required (over {DEFAULT_CASHIER_DISCOUNT_LIMIT}%)
                          </label>
                          <input
                            type="password"
                            inputMode="numeric"
                            placeholder="Enter Manager PIN"
                            value={managerPinInput}
                            onChange={(e) => {
                              setManagerPinInput(e.target.value);
                              setManagerPinError(null);
                            }}
                            className="min-h-9 w-full rounded-md border border-amber-300 bg-white px-2.5 text-xs"
                          />
                          {managerPinError && (
                            <p className="text-xs text-rose-600">{managerPinError}</p>
                          )}
                          <div className="grid grid-cols-3 gap-1.5 pt-1">
                            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((key) => (
                              <button
                                key={key}
                                type="button"
                                onClick={() => {
                                  setManagerPinError(null);
                                  if (key === 'C') setManagerPinInput('');
                                  else if (key === '⌫') setManagerPinInput((prev) => prev.slice(0, -1));
                                  else setManagerPinInput((prev) => prev + key);
                                }}
                                className="h-9 rounded-lg border border-amber-200 bg-white text-xs font-bold text-slate-800 hover:bg-amber-100/60 active:scale-95 transition cursor-pointer"
                              >
                                {key}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowDiscount(false)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => applyDiscountFromModal(pendingDiscountPct)}
                        className="rounded-lg bg-brand-blue px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-blue/90"
                      >
                        Apply Discount
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Subtotal, Discount & Total Due Summary */}
              <div className="space-y-1 rounded-lg bg-slate-50 p-2.5 text-xs">
                {cartLines.length > 0 && (
                  <div className="flex justify-between text-[11px] text-slate-400 pb-0.5">
                    <span>
                      {cartLines.length} {cartLines.length === 1 ? 'item' : 'items'} ·{' '}
                      {cartLines.reduce((s, l) => s + l.quantity, 0)} units
                    </span>
                  </div>
                )}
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
                {(() => {
                  const sc = Math.max(0, Math.min(Number(storeCreditAppliedInput) || 0, availableStoreCredit, discount.total));
                  const lp = Math.max(0, Math.min(Math.floor(Number(loyaltyPointsRedeemedInput) || 0), attachedCustomerLoyaltyPoints ?? 0, Math.floor(discount.total - sc)));
                  const netDue = Math.max(0, discount.total - sc - lp);
                  return (
                    <>
                      {sc > 0 && (
                        <div className="flex justify-between text-brand-blue font-medium">
                          <span>Store Credit</span>
                          <span>−{formatter.format(sc)}</span>
                        </div>
                      )}
                      {lp > 0 && (
                        <div className="flex justify-between text-brand-blue font-medium">
                          <span>Loyalty ({lp} pts)</span>
                          <span>−{formatter.format(lp)}</span>
                        </div>
                      )}
                      <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-bold text-brand-navy">
                        <span>Total due</span>
                        <span className="text-base text-brand-blue">
                          {formatter.format(netDue)}
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* Payment Modals (Split / Provider / Cheque) */}
              <div className="contents">
                {false && (<>
                {tenders.length === 1 ? (
                  <div className="hidden" />
                ) : (
                  <div className="space-y-2">
                    {tenders.map((tender, index) => (
                      <div
                        key={tender.method}
                        className="grid grid-cols-[minmax(0,1fr)_minmax(95px,0.8fr)_auto] items-end gap-2"
                      >
                        <div className="min-w-0 space-y-1 text-xs font-medium text-slate-600">
                          <span>Payment {index + 1}</span>
                          <div className="min-h-9 flex items-center rounded-md border border-slate-300 bg-slate-50 px-2 text-xs font-semibold text-slate-800">
                            {tenderMethods.find((m) => m.id === tender.method)?.label || tender.method}
                          </div>
                        </div>
                        <label className="min-w-0 space-y-1 text-xs font-medium text-slate-600">
                          <span>Amount</span>
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            required
                            value={tender.amount}
                            onChange={(event) => updateTender(index, { amount: event.target.value })}
                            className="min-h-9 w-full rounded-md border border-slate-300 px-2 text-xs"
                          />
                        </label>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`Remove payment ${index + 1}`}
                          onClick={() => removeTender(index)}
                        >
                          Remove
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                {hasCreditTender && (
                  <div className="space-y-2">
                  <div
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                      hasValidCustomer
                        ? 'border-emerald-200 bg-emerald-50/70'
                        : 'border-rose-200 bg-rose-50/80'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 truncate">
                        {hasValidCustomer
                          ? `Credit Customer: ${customerName}`
                          : 'Customer required for Credit order'}
                      </p>
                      {hasValidCustomer && (
                        <p className="text-[11px] text-slate-600 truncate">{customerPhone}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNewCustomerError(null);
                        setShowCustomerModal(true);
                      }}
                      className="shrink-0 rounded-md border border-brand-blue/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-brand-blue hover:bg-blue-50 cursor-pointer"
                    >
                      {hasValidCustomer ? 'Change' : '+ Add Customer'}
                    </button>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-2 text-xs">
                    <div className="space-y-1">
                      <label className="block text-[10px] font-semibold uppercase text-slate-600">
                        Preferred Settlement Date &amp; Time
                      </label>
                      <input
                        type="datetime-local"
                        value={creditDueDate}
                        onChange={(e) => setCreditDueDate(e.target.value)}
                        className="min-h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-xs outline-none focus:border-brand-blue"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="block text-[10px] font-semibold uppercase text-slate-600">
                          Partial Paid Now (LKR)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={creditPaidNow}
                          onChange={(e) => setCreditPaidNow(e.target.value)}
                          placeholder="0.00"
                          className="min-h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-xs outline-none focus:border-brand-blue"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[10px] font-semibold uppercase text-slate-600">
                          Paid Via
                        </label>
                        <select
                          value={creditPartialMethod}
                          onChange={(e) => setCreditPartialMethod(e.target.value as any)}
                          className="min-h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-xs outline-none focus:border-brand-blue"
                        >
                          <option value="cash">Cash</option>
                          <option value="card">Card</option>
                          <option value="bank_transfer">Bank Transfer</option>
                          <option value="cheque">Cheque</option>
                        </select>
                      </div>
                    </div>
                  </div>
                  </div>
                )}

                {tenders.some((t) => t.method === 'uber' || t.method === 'pickme') && (
                  <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-xs">
                    <span className="font-semibold text-slate-700 truncate">
                      {tenders.some((t) => t.method === 'uber') ? 'Uber' : 'PickMe'} Invoice #:{' '}
                      <span className="font-mono text-brand-blue">
                        {providerInvoiceNumber || 'Not set'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const method = tenders.some((t) => t.method === 'uber') ? 'uber' : 'pickme';
                        setPaymentModalMethod(method);
                        setProviderInvoiceDraft(providerInvoiceNumber);
                        setPaymentModalError(null);
                        setShowPaymentModal(true);
                      }}
                      className="shrink-0 text-[11px] font-semibold text-brand-blue hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                )}

                {tenders.some((t) => t.method === 'cheque') && (
                  <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-xs">
                    <span className="font-semibold text-slate-700 truncate">
                      Cheque: <span className="font-mono text-slate-900">{chequeNumber || 'Not set'}</span>
                      {chequeBank ? ` · ${chequeBank}` : ''}
                      {chequeDate ? ` (${chequeDate})` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentModalMethod('cheque');
                        setChequeNumberDraft(chequeNumber);
                        setChequeBankDraft(chequeBank);
                        setChequeDateDraft(chequeDate);
                        setPaymentModalError(null);
                        setShowPaymentModal(true);
                      }}
                      className="shrink-0 text-[11px] font-semibold text-brand-blue hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                )}

                {/* Cash Given moved to Far Right Billing card */}

                </>)}

                {showSplitModal && (() => {
                  const splitAllowed: Array<{ id: RetailTenderMethod; label: string }> = [
                    { id: 'cash', label: 'Cash' },
                    { id: 'card', label: 'Card' },
                    { id: 'credit', label: 'Credit' },
                    { id: 'bank_transfer', label: 'Account Transfer' },
                    { id: 'cheque', label: 'Cheque' },
                  ];
                  const splitSum = splitRows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
                  const splitRemaining = discount.total - splitSum;
                  const needsCustomer = splitRows.some((r) => r.method === 'credit' || r.method === 'cheque');
                  const needsCheque = splitRows.some((r) => r.method === 'cheque');
                  const usedMethods = new Set(splitRows.map((r) => r.method));
                  const nextAvailable = splitAllowed.find((m) => !usedMethods.has(m.id));
                  return (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
                    <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-xl space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-bold text-slate-900">Split Payment</h3>
                        <button
                          type="button"
                          onClick={() => setShowSplitModal(false)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                        <span className="text-slate-600">
                          Total due: <span className="font-bold text-slate-900">{formatter.format(discount.total)}</span>
                        </span>
                        <span className={`font-bold ${Math.abs(splitRemaining) <= 0.01 ? 'text-brand-blue' : 'text-slate-700'}`}>
                          Remaining: {formatter.format(splitRemaining)}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {splitRows.map((row, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <select
                              value={row.method}
                              onChange={(e) => {
                                const nextMethod = e.target.value as RetailTenderMethod;
                                setSplitRows((prev) => prev.map((r, i) => (i === idx ? { ...r, method: nextMethod } : r)));
                                setSplitError(null);
                              }}
                              className="min-h-9 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-brand-blue"
                            >
                              {splitAllowed.map((m) => (
                                <option
                                  key={m.id}
                                  value={m.id}
                                  disabled={m.id !== row.method && usedMethods.has(m.id)}
                                >
                                  {m.label}
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0.00"
                              value={row.amount}
                              onFocus={() => setActiveSplitRowIdx(idx)}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSplitRows((prev) => {
                                  const updated = prev.map((r, i) => (i === idx ? { ...r, amount: val } : r));
                                  if (updated.length === 2 && idx === 0) {
                                    const n = Number(val);
                                    if (Number.isFinite(n) && n >= 0 && n <= discount.total) {
                                      updated[1] = { ...updated[1], amount: (discount.total - n).toFixed(2) };
                                    }
                                  }
                                  return updated;
                                });
                                setSplitError(null);
                              }}
                              className="min-h-9 w-32 rounded-lg border border-slate-300 px-3 text-right text-xs font-mono outline-none focus:border-brand-blue"
                            />
                            {splitRows.length > 2 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSplitRows((prev) => prev.filter((_, i) => i !== idx));
                                  setSplitError(null);
                                }}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                title="Remove method"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        ))}

                        {splitRows.length < 5 && nextAvailable && (
                          <button
                            type="button"
                            onClick={() => {
                              setSplitRows((prev) => [...prev, { method: nextAvailable.id, amount: '' }]);
                              setSplitError(null);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-blue hover:underline cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" /> Add method
                          </button>
                        )}
                      </div>

                      {needsCheque && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                          <p className="text-xs font-bold text-slate-800">Cheque Details *</p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              placeholder="Cheque No. *"
                              value={chequeNumberDraft}
                              onChange={(e) => {
                                setChequeNumberDraft(e.target.value);
                                setSplitError(null);
                              }}
                              className="min-h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-brand-blue"
                            />
                            <input
                              type="text"
                              placeholder="Bank"
                              value={chequeBankDraft}
                              onChange={(e) => setChequeBankDraft(e.target.value)}
                              className="min-h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-brand-blue"
                            />
                            <input
                              type="date"
                              value={chequeDateDraft}
                              onChange={(e) => setChequeDateDraft(e.target.value)}
                              className="min-h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-brand-blue"
                            />
                          </div>
                        </div>
                      )}

                      {needsCustomer && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 space-y-2">
                          <p className="text-xs font-bold text-slate-800">
                            Registered Customer (Required) *
                          </p>
                          {hasValidCustomer ? (
                            <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs">
                              <div className="min-w-0">
                                <p className="font-bold text-slate-900 truncate">{customerName}</p>
                                <p className="text-[11px] text-slate-600 truncate">{customerPhone}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setIncludeCustomer(false);
                                  setCustomerName('');
                                  setCustomerPhone('');
                                  setCustomerSearchQuery('');
                                }}
                                className="shrink-0 text-[11px] font-semibold text-brand-blue hover:underline cursor-pointer"
                              >
                                Change
                              </button>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <div className="relative">
                                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                                <input
                                  type="tel"
                                  placeholder="Type phone number..."
                                  value={customerSearchQuery}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setCustomerSearchQuery(val);
                                    setCustomerPhone(val);
                                    setSplitError(null);
                                  }}
                                  className="min-h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-xs outline-none focus:border-brand-blue"
                                />
                              </div>
                              {customerSearchQuery.trim().length > 0 && (
                                customerSearchBusy ? (
                                  <p className="text-xs text-slate-500">Searching...</p>
                                ) : customerSearchResults.length > 0 ? (
                                  <div className="max-h-28 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                                    {customerSearchResults.map((c) => (
                                      <button
                                        key={c.id}
                                        type="button"
                                        onClick={() => {
                                          setCustomerName(c.name);
                                          setCustomerPhone(c.phone || '');
                                          setIncludeCustomer(true);
                                          setSplitError(null);
                                        }}
                                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-50 cursor-pointer"
                                      >
                                        <span className="font-semibold text-slate-900">
                                          {c.name} {c.phone ? `(${c.phone})` : ''}
                                        </span>
                                        <span className="text-[11px] text-emerald-700 font-medium">Select ✓</span>
                                      </button>
                                    ))}
                                  </div>
                                ) : customerSearchQuery.trim().replace(/[\s().-]/g, '').length >= 7 ? (
                                  <input
                                    type="text"
                                    placeholder="New customer — enter name *"
                                    value={customerName}
                                    onChange={(e) => {
                                      setCustomerName(e.target.value);
                                      setSplitError(null);
                                    }}
                                    className="min-h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs outline-none focus:border-brand-blue"
                                  />
                                ) : (
                                  <p className="text-[11px] text-slate-500">Enter full phone number to search or add.</p>
                                )
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {splitError && <p className="text-xs text-rose-600">{splitError}</p>}

                      <div className="grid grid-cols-4 gap-1.5 pt-1">
                        {['1', '2', '3', '⌫', '4', '5', '6', 'C', '7', '8', '9', '.', '0', '00'].map((key) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              const targetIdx = Math.min(activeSplitRowIdx, splitRows.length - 1);
                              const curVal = splitRows[targetIdx]?.amount || '';
                              let nextVal = curVal;
                              if (key === 'C') nextVal = '';
                              else if (key === '⌫') nextVal = curVal.slice(0, -1);
                              else if (key === '.') {
                                if (!curVal.includes('.')) nextVal = (curVal || '0') + '.';
                              } else {
                                nextVal = curVal + key;
                              }
                              setSplitRows((prev) => {
                                const updated = prev.map((r, i) => (i === targetIdx ? { ...r, amount: nextVal } : r));
                                if (updated.length === 2 && targetIdx === 0) {
                                  const n = Number(nextVal);
                                  if (Number.isFinite(n) && n >= 0 && n <= discount.total) {
                                    updated[1] = { ...updated[1], amount: (discount.total - n).toFixed(2) };
                                  }
                                }
                                return updated;
                              });
                              setSplitError(null);
                            }}
                            className={`h-9 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 hover:bg-sky-50 hover:border-sky-200 active:scale-95 transition cursor-pointer ${
                              key === '0' ? 'col-span-2' : ''
                            }`}
                          >
                            {key}
                          </button>
                        ))}
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowSplitModal(false)}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (splitRows.some((r) => !(Number(r.amount) > 0))) {
                              setSplitError('All payment amounts must be greater than 0.');
                              return;
                            }
                            if (Math.abs(splitRemaining) > 0.01) {
                              setSplitError(`Amounts must equal ${formatter.format(discount.total)}.`);
                              return;
                            }
                            if (needsCheque && !chequeNumberDraft.trim()) {
                              setSplitError('Cheque number is required.');
                              return;
                            }
                            if (needsCustomer && (!customerName.trim() || !customerPhone.trim())) {
                              setSplitError('Registered customer (name and phone) is required for Credit or Cheque.');
                              return;
                            }
                            if (needsCustomer) {
                              setIncludeCustomer(true);
                            }
                            if (needsCheque) {
                              setChequeNumber(chequeNumberDraft.trim());
                              setChequeBank(chequeBankDraft.trim());
                              setChequeDate(chequeDateDraft);
                            }
                            setCashTendered('');
                            setTenders(
                              splitRows.map((r) => ({
                                method: r.method,
                                amount: Number(r.amount).toFixed(2),
                              }))
                            );
                            setShowSplitModal(false);
                          }}
                          className="rounded-lg bg-brand-blue px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-blue/90"
                        >
                          Save Split Payment
                        </button>
                      </div>
                    </div>
                  </div>
                  );
                })()}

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
              </div>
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

          </form>
        </div>
      </section>

      {showStackiesPrintersModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setShowStackiesPrintersModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                  <Printer className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Stackies Printers</h3>
                  <p className="text-[11px] text-slate-500">Silent printing for receipts &amp; 50×30mm stickers</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowStackiesPrintersModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(() => {
              const isKioskPos =
                typeof window !== 'undefined' &&
                (new URLSearchParams(window.location.search).get('kiosk') === '1' ||
                  window.sessionStorage.getItem('stackies:kiosk') === '1');
              if (isKioskPos) {
                return (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 space-y-2.5">
                      <div className="text-sm font-bold text-slate-900">Ready for Work</div>
                      <div className="space-y-1.5 text-xs text-slate-700">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-brand-blue text-[10px] font-bold text-white">✓</span>
                          <span>Desktop Mode Active</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-brand-blue text-[10px] font-bold text-white">✓</span>
                          <span>Popup-Free Silent Billing</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-brand-blue text-[10px] font-bold text-white">✓</span>
                          <span>Live Database Sync Active</span>
                        </div>
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600 text-center">
                      Make sure your thermal printer is set as the <strong>Default Printer</strong> in Windows Settings.
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowStackiesPrintersModal(false)}
                      className="w-full rounded-xl bg-brand-blue py-2.5 text-xs font-semibold text-white hover:bg-brand-blue/90 cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                );
              }
              return (
                <>
                  <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setPrinterTab('windows')}
                      className={`rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer ${
                        printerTab === 'windows' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Windows
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrinterTab('android')}
                      className={`rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer ${
                        printerTab === 'android' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Android
                    </button>
                  </div>

            {printerTab === 'windows' ? (
              <div className="space-y-3">
                {bridgeConnected && bridgePrinters.length > 0 ? (
                  <div className="space-y-2 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Receipt Printer (80mm)</label>
                      <select
                        value={bridgeReceiptPrinter}
                        onChange={(e) => {
                          setBridgeReceiptPrinter(e.target.value);
                          window.localStorage.setItem('stackies:receipt_printer', e.target.value);
                        }}
                        className="min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-brand-blue"
                      >
                        <option value="">Default Windows Printer</option>
                        {bridgePrinters.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Sticker Printer (50×30mm)</label>
                      <select
                        value={bridgeStickerPrinter}
                        onChange={(e) => {
                          setBridgeStickerPrinter(e.target.value);
                          window.localStorage.setItem('stackies:sticker_printer', e.target.value);
                        }}
                        className="min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-brand-blue"
                      >
                        <option value="">Default Windows Printer</option>
                        {bridgePrinters.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <ol className="space-y-1.5 text-xs text-slate-600 pl-1">
                      <li><span className="font-bold text-slate-900">1.</span> Click <strong>Download for Windows</strong> and run the file once.</li>
                      <li><span className="font-bold text-slate-900">2.</span> Open <strong>Stackies</strong> from your Desktop (also auto-starts on boot).</li>
                      <li><span className="font-bold text-slate-900">3.</span> Bills &amp; stickers print <strong>silently</strong> with no popup.</li>
                    </ol>
                    <button
                      type="button"
                      onClick={() => {
                        setVbsDownloadState('downloading');
                        const originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://stackies.stack37.com';
                        const posUrl = `${originUrl}/?kiosk=1`;
                        const psCmd = `try { $appDir=Join-Path $env:LOCALAPPDATA 'StackiesApp'; if(!(Test-Path $appDir)){New-Item -ItemType Directory -Path $appDir|Out-Null}; $b=@("$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe","\${env:ProgramFiles(x86)}\\Google\\Chrome\\Application\\chrome.exe","\${env:ProgramFiles(x86)}\\Microsoft\\Edge\\Application\\msedge.exe","$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe")|Where-Object{Test-Path $_}|Select-Object -First 1; if(-not $b){exit}; try{Invoke-WebRequest -Uri '${originUrl}/icon.png' -OutFile (Join-Path $appDir 'stackies.png') -UseBasicParsing; $png=[System.IO.File]::ReadAllBytes((Join-Path $appDir 'stackies.png')); $ms=New-Object System.IO.MemoryStream; $bw=New-Object System.IO.BinaryWriter($ms); $bw.Write([uint16]0); $bw.Write([uint16]1); $bw.Write([uint16]1); $bw.Write([byte]0); $bw.Write([byte]0); $bw.Write([byte]0); $bw.Write([byte]0); $bw.Write([uint16]1); $bw.Write([uint16]32); $bw.Write([uint32]$png.Length); $bw.Write([uint32]22); $bw.Write($png); [System.IO.File]::WriteAllBytes((Join-Path $appDir 'stackies-v2.ico'), $ms.ToArray())}catch{}; $ws=New-Object -COM WScript.Shell; $ico=Join-Path $appDir 'stackies-v2.ico'; $args="--kiosk --kiosk-printing --user-data-dir=\`"$appDir\`" ${posUrl}"; foreach($f in @('Desktop','Startup')){$p=Join-Path ([Environment]::GetFolderPath($f)) 'Stackies.lnk'; $s=$ws.CreateShortcut($p); $s.TargetPath=$b; $s.Arguments=$args; $s.WindowStyle=3; if(Test-Path $ico){$s.IconLocation=$ico}; $s.Save()}; Start-Process -FilePath $b -ArgumentList $args } catch {}`;
                        const utf16Bytes = new Uint8Array(psCmd.length * 2);
                        for (let i = 0; i < psCmd.length; i++) {
                          const code = psCmd.charCodeAt(i);
                          utf16Bytes[i * 2] = code & 0xff;
                          utf16Bytes[i * 2 + 1] = code >> 8;
                        }
                        let binStr = '';
                        for (let i = 0; i < utf16Bytes.length; i++) binStr += String.fromCharCode(utf16Bytes[i]);
                        const encodedPs = btoa(binStr);
                        const vbs = `Set sh = CreateObject("WScript.Shell")\r\nsh.Run "powershell -NoProfile -WindowStyle Hidden -EncodedCommand ${encodedPs}", 0, False\r\n`;
                        const blob = new Blob([vbs], { type: 'text/vbscript' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'Stackies-Setup.vbs';
                        a.click();
                        URL.revokeObjectURL(url);
                        setTimeout(() => setVbsDownloadState('done'), 600);
                      }}
                      className="w-full rounded-xl bg-brand-blue py-2.5 text-xs font-semibold text-white hover:bg-brand-blue/90 cursor-pointer"
                    >
                      {vbsDownloadState === 'downloading' ? 'Downloading...' : 'Download for Windows'}
                    </button>
                    {vbsDownloadState === 'downloading' && (
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full w-2/3 animate-pulse rounded-full bg-brand-blue" />
                      </div>
                    )}
                    {vbsDownloadState === 'done' && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-800">
                        Download complete! Open <strong>Stackies-Setup.vbs</strong> from your Downloads folder.
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  Plug in your USB thermal printer (via OTG cable) and tap below to print receipts silently on Android.
                </p>
                <button
                  type="button"
                  onClick={() => void handleConnectPrinterClick()}
                  className="w-full rounded-xl bg-brand-blue py-2.5 text-xs font-semibold text-white hover:bg-brand-blue/90 cursor-pointer"
                >
                  {usbPrinterLabel ? 'Reconnect USB Printer' : 'Connect USB Printer'}
                </button>
              </div>
            )}
                </>
              );
            })()}
          </div>
        </div>
      )}

      {showRefundModal && (() => {
        const discountRatio =
          refundSale && refundSale.subtotal > 0
            ? Math.max(0, Math.min(1, (refundSale.subtotal - (refundSale.discount_amount || 0)) / refundSale.subtotal))
            : 1;
        const selectedRefundItems = refundSale
          ? refundSale.items
              .filter((it) => (refundQtys[it.id] || 0) > 0)
              .map((it) => ({
                saleItemId: it.id,
                quantity: refundQtys[it.id] || 0,
                lineTotal: Math.round(it.unit_price * (refundQtys[it.id] || 0) * discountRatio * 100) / 100,
              }))
          : [];
        const refundTotal = selectedRefundItems.reduce((sum, it) => sum + it.lineTotal, 0);

        async function handleVerifyRefundPin() {
          const entered = refundPin.trim();
          if (!entered) {
            setRefundPinError('Enter Branch Manager PIN.');
            return;
          }
          try {
            const supabase = createClient();
            const { data } = await supabase
              .from('organization_members')
              .select('user_id, role, pin_code')
              .eq('organization_id', organizationId)
              .eq('status', 'active')
              .in('role', ['owner', 'admin', 'branch_manager']);
            const matched = (data || []).find((m: any) => m.pin_code && String(m.pin_code) === entered);
            const hasAnyPin = (data || []).some((m: any) => Boolean(m.pin_code));
            if (matched || (!hasAnyPin && entered === '1234')) {
              setRefundAuthorizedBy(matched?.user_id || null);
              setRefundPinError(null);
              setRefundStep('refund');
            } else {
              setRefundPinError('Invalid Branch Manager PIN.');
            }
          } catch {
            setRefundPinError('Could not verify PIN.');
          }
        }

        async function handleLookupRefundInvoice() {
          const q = refundInvoiceQuery.trim();
          if (!q) return;
          setRefundSearchBusy(true);
          setRefundError(null);
          try {
            const supabase = createClient();
            const { data: salesData } = await supabase
              .from('retail_sales')
              .select(
                'id, receipt_number, created_at, subtotal, discount_amount, total, status, customer_id, customers(name, phone), retail_sale_items(id, product_id, product_name, quantity, unit_price)'
              )
              .eq('organization_id', organizationId)
              .ilike('receipt_number', `%${q}%`)
              .order('created_at', { ascending: false })
              .limit(1);

            const row = salesData?.[0] as any;
            if (!row) {
              setRefundSale(null);
              setRefundError(`No bill found matching "${q}".`);
              return;
            }
            if (row.status === 'voided') {
              setRefundSale(null);
              setRefundError('This bill is voided and cannot be refunded.');
              return;
            }

            const { data: priorRefunds } = await supabase
              .from('retail_refund_items')
              .select('sale_item_id, quantity, retail_refunds!inner(sale_id)')
              .eq('retail_refunds.sale_id', row.id);

            const refundedMap: Record<string, number> = {};
            for (const r of priorRefunds || []) {
              const sid = (r as any).sale_item_id;
              refundedMap[sid] = (refundedMap[sid] || 0) + Number((r as any).quantity || 0);
            }

            const customerObj = Array.isArray(row.customers) ? row.customers[0] : row.customers;
            const items = (row.retail_sale_items || []).map((it: any) => ({
              id: it.id,
              product_id: it.product_id,
              product_name: it.product_name,
              quantity: Number(it.quantity || 0),
              refunded_qty: refundedMap[it.id] || 0,
              unit_price: Number(it.unit_price || 0),
            }));

            setRefundSale({
              id: row.id,
              receipt_number: row.receipt_number,
              created_at: row.created_at,
              subtotal: Number(row.subtotal || 0),
              discount_amount: Number(row.discount_amount || 0),
              total: Number(row.total || 0),
              status: row.status,
              customer_id: row.customer_id || null,
              customer_name: customerObj?.name || null,
              customer_phone: customerObj?.phone || null,
              items,
            });
            setRefundQtys({});
            setRefundMethod(row.customer_id ? 'store_credit' : 'cash');
          } catch {
            setRefundError('Failed to look up invoice.');
          } finally {
            setRefundSearchBusy(false);
          }
        }

        async function handleSubmitRefund() {
          if (!refundSale || selectedRefundItems.length === 0 || refundTotal <= 0) return;
          setRefundBusy(true);
          setRefundError(null);
          try {
            const res = await processRetailRefundAction({
              organizationId,
              branchId: branchId || '',
              saleId: refundSale.id,
              shiftId: activeShift?.shiftId || null,
              customerId: refundSale.customer_id,
              refundMethod,
              restock: refundRestock,
              reason: refundReason,
              authorizedBy: refundAuthorizedBy,
              items: selectedRefundItems.map((it) => ({ saleItemId: it.saleItemId, quantity: it.quantity })),
            });
            if (!res.success || !res.data) {
              setRefundError(res.error || 'Could not process refund.');
              return;
            }
            const r = res.data;
            void printThermalReceiptIframe(
              buildSaleReceiptPayload({
                organizationId,
                storeName: organizationName,
                branchName,
                currency,
                receiptNumber: `${r.refundNumber} (REFUND: ${refundSale.receipt_number})`,
                createdAt: new Date().toISOString(),
                lines: selectedRefundItems.map((si) => {
                  const orig = refundSale.items.find((x) => x.id === si.saleItemId);
                  return {
                    name: orig?.product_name || 'Item',
                    quantity: si.quantity,
                    unitPrice: orig?.unit_price || 0,
                    lineTotal: -si.lineTotal,
                  };
                }),
                subtotal: -r.refundAmount,
                discountAmount: 0,
                total: -r.refundAmount,
                customerName: refundSale.customer_name,
                customerPhone: refundSale.customer_phone,
                paymentMethod: r.refundMethod === 'store_credit' ? 'credit' : 'cash',
                tenders: [{ method: r.refundMethod === 'store_credit' ? 'credit' : 'cash', amount: r.refundAmount }],
                paperWidth: 80,
              })
            );
            void broadcastOrgSync(organizationId, { type: 'sale:changed', saleId: refundSale.id });
            if (refundRestock) {
              void broadcastOrgSync(organizationId, {
                type: 'stock:updated',
                productIds: refundSale.items
                  .filter((it) => (refundQtys[it.id] || 0) > 0)
                  .map((it) => it.product_id),
              });
            }
            if (refundSale.customer_id) {
              void broadcastOrgSync(organizationId, { type: 'customer:updated', customerId: refundSale.customer_id });
            }
            setShowRefundModal(false);
          } catch {
            setRefundError('Could not process refund.');
          } finally {
            setRefundBusy(false);
          }
        }

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
            onClick={() => setShowRefundModal(false)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                    <RotateCcw className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Process Refund</h3>
                    <p className="text-[11px] text-slate-500">
                      {refundStep === 'pin' ? 'Branch Manager authorization required' : 'Scan barcode or enter invoice number'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRefundModal(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {refundStep === 'pin' ? (
                <div className="space-y-3">
                  <input
                    type="password"
                    inputMode="numeric"
                    autoFocus
                    placeholder="Enter Branch Manager PIN"
                    value={refundPin}
                    onChange={(e) => {
                      setRefundPin(e.target.value);
                      setRefundPinError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleVerifyRefundPin();
                    }}
                    className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-center text-sm font-mono tracking-widest outline-none focus:border-brand-blue"
                  />
                  {refundPinError && <p className="text-xs font-medium text-rose-600 text-center">{refundPinError}</p>}
                  <div className="grid grid-cols-3 gap-1.5">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setRefundPinError(null);
                          if (key === 'C') setRefundPin('');
                          else if (key === '⌫') setRefundPin((prev) => prev.slice(0, -1));
                          else setRefundPin((prev) => prev + key);
                        }}
                        className="h-10 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 hover:bg-sky-50 hover:border-sky-200 active:scale-95 transition cursor-pointer"
                      >
                        {key}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleVerifyRefundPin()}
                    className="w-full rounded-xl bg-brand-blue py-2.5 text-xs font-semibold text-white hover:bg-brand-blue/90 cursor-pointer"
                  >
                    Verify Manager PIN
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      autoFocus
                      placeholder="Scan barcode or type invoice (e.g. 003)..."
                      value={refundInvoiceQuery}
                      onChange={(e) => setRefundInvoiceQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleLookupRefundInvoice();
                      }}
                      className="min-h-9 flex-1 rounded-xl border border-slate-300 px-3 text-xs outline-none focus:border-brand-blue"
                    />
                    <button
                      type="button"
                      disabled={refundSearchBusy}
                      onClick={() => void handleLookupRefundInvoice()}
                      className="rounded-xl bg-brand-blue px-3.5 text-xs font-semibold text-white hover:bg-brand-blue/90 disabled:opacity-50 cursor-pointer"
                    >
                      {refundSearchBusy ? '...' : 'Find'}
                    </button>
                  </div>

                  {refundError && <p className="text-xs font-medium text-rose-600">{refundError}</p>}

                  {refundSale && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                        <div>
                          <div className="font-bold text-slate-900">{refundSale.receipt_number}</div>
                          <div className="text-[11px] text-slate-500">
                            {refundSale.customer_name ? `${refundSale.customer_name} (${refundSale.customer_phone || ''})` : 'Walk-in Customer'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const all: Record<string, number> = {};
                            for (const it of refundSale.items) {
                              const rem = Math.max(0, it.quantity - it.refunded_qty);
                              if (rem > 0) all[it.id] = rem;
                            }
                            setRefundQtys(all);
                          }}
                          className="text-[11px] font-semibold text-brand-blue hover:underline cursor-pointer"
                        >
                          Select All
                        </button>
                      </div>

                      <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                        {refundSale.items.map((it) => {
                          const remaining = Math.max(0, it.quantity - it.refunded_qty);
                          const cur = refundQtys[it.id] || 0;
                          return (
                            <div key={it.id} className="flex items-center justify-between px-3 py-2 text-xs">
                              <div className="min-w-0 pr-2">
                                <div className="font-semibold text-slate-900 truncate">{it.product_name}</div>
                                <div className="text-[11px] text-slate-500">
                                  {formatter.format(it.unit_price)} · Rem: {remaining}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={cur <= 0}
                                  onClick={() => setRefundQtys((p) => ({ ...p, [it.id]: Math.max(0, (p[it.id] || 0) - 1) }))}
                                  className="h-7 w-7 rounded-lg border border-slate-200 text-xs font-bold disabled:opacity-30 cursor-pointer"
                                >
                                  -
                                </button>
                                <span className="w-6 text-center font-mono font-bold">{cur}</span>
                                <button
                                  type="button"
                                  disabled={cur >= remaining}
                                  onClick={() => setRefundQtys((p) => ({ ...p, [it.id]: Math.min(remaining, (p[it.id] || 0) + 1) }))}
                                  className="h-7 w-7 rounded-lg border border-slate-200 text-xs font-bold disabled:opacity-30 cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setRefundMethod('cash')}
                          className={`rounded-xl border py-2 text-xs font-semibold transition cursor-pointer ${
                            refundMethod === 'cash'
                              ? 'border-brand-blue bg-sky-50 text-brand-blue'
                              : 'border-slate-200 text-slate-600'
                          }`}
                        >
                          Drawer Cash
                        </button>
                        <button
                          type="button"
                          disabled={!refundSale.customer_id}
                          onClick={() => setRefundMethod('store_credit')}
                          className={`rounded-xl border py-2 text-xs font-semibold transition disabled:opacity-40 cursor-pointer ${
                            refundMethod === 'store_credit'
                              ? 'border-brand-blue bg-sky-50 text-brand-blue'
                              : 'border-slate-200 text-slate-600'
                          }`}
                        >
                          Store Credit
                        </button>
                      </div>

                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={refundRestock}
                          onChange={(e) => setRefundRestock(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-brand-blue"
                        />
                        Restock returned items to inventory
                      </label>

                      <input
                        type="text"
                        placeholder="Refund reason (optional)..."
                        value={refundReason}
                        onChange={(e) => setRefundReason(e.target.value)}
                        className="min-h-9 w-full rounded-xl border border-slate-300 px-3 text-xs outline-none focus:border-brand-blue"
                      />

                      <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                        <div>
                          <div className="text-[11px] text-slate-500">Refund Total</div>
                          <div className="text-base font-extrabold text-slate-900 font-mono">{formatter.format(refundTotal)}</div>
                        </div>
                        <button
                          type="button"
                          disabled={refundBusy || refundTotal <= 0}
                          onClick={() => void handleSubmitRefund()}
                          className="rounded-xl bg-brand-blue px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-blue/90 disabled:opacity-40 cursor-pointer"
                        >
                          {refundBusy ? 'Processing...' : 'Confirm Refund'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {showLoyaltyModal && (() => {
        const attachedCustomer = recentCustomersList.find(
          (c) => (customerPhone && c.phone === customerPhone) || (customerName && c.name === customerName)
        );
        const pts = attachedCustomerLoyaltyPoints ?? attachedCustomer?.loyaltyPoints ?? 0;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-brand-blue">
                    <Landmark className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900 leading-tight">Loyalty &amp; Store Credits</h3>
                    <p className="text-[11px] text-slate-500 truncate">
                      {includeCustomer && customerName ? `${customerName} (${customerPhone || 'No phone'})` : 'No customer attached'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLoyaltyModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <p className="text-[11px] font-bold text-slate-700">Registered Customer</p>
                {includeCustomer ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-200 bg-white px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900">{customerName}</p>
                      {customerPhone && <p className="text-[11px] text-slate-500">{customerPhone}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIncludeCustomer(false);
                        setCustomerName('');
                        setCustomerPhone('');
                        setCustomerSearchQuery('');
                      }}
                      className="shrink-0 text-[11px] font-semibold text-brand-blue hover:underline cursor-pointer"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="tel"
                        autoFocus
                        placeholder="Type phone number..."
                        value={customerSearchQuery}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomerSearchQuery(val);
                          setCustomerPhone(val);
                        }}
                        className="min-h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-xs outline-none focus:border-brand-blue"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            let next = customerSearchQuery;
                            if (key === 'C') next = '';
                            else if (key === '⌫') next = next.slice(0, -1);
                            else next = next + key;
                            setCustomerSearchQuery(next);
                            setCustomerPhone(next);
                          }}
                          className="h-8 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800 hover:bg-sky-50 hover:border-sky-200 active:scale-95 transition cursor-pointer"
                        >
                          {key}
                        </button>
                      ))}
                    </div>
                    {customerSearchQuery.trim().length > 0 && (
                      customerSearchBusy ? (
                        <p className="text-xs text-slate-500">Searching...</p>
                      ) : customerSearchResults.length > 0 ? (
                        <div className="max-h-28 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                          {customerSearchResults.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                setCustomerName(c.name);
                                setCustomerPhone(c.phone || '');
                                setIncludeCustomer(true);
                                setCustomerSearchQuery('');
                              }}
                              className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-sky-50 cursor-pointer"
                            >
                              <span className="font-semibold text-slate-900">
                                {c.name} {c.phone ? `(${c.phone})` : ''}
                              </span>
                              <span className="text-[11px] font-semibold text-brand-blue">Select ✓</span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">No matching customer found.</p>
                      )
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                  <div>
                    <p className="text-[11px] font-semibold text-slate-500">Store Credits</p>
                    <p className="text-lg font-extrabold text-slate-900 font-mono">{formatter.format(availableStoreCredit)}</p>
                  </div>
                  {availableStoreCredit > 0 ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        max={Math.min(availableStoreCredit, discount.total)}
                        step="0.01"
                        disabled={autoApplyLoyaltyCredit}
                        value={storeCreditAppliedInput}
                        onChange={(e) => setStoreCreditAppliedInput(e.target.value)}
                        className="min-h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-mono outline-none focus:border-brand-blue disabled:bg-slate-100"
                      />
                      <button
                        type="button"
                        disabled={autoApplyLoyaltyCredit}
                        onClick={() => setStoreCreditAppliedInput(String(Math.min(availableStoreCredit, discount.total)))}
                        className="shrink-0 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-brand-blue hover:bg-sky-50 disabled:opacity-40 cursor-pointer"
                      >
                        Max
                      </button>
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-400">No balance</p>
                  )}
                </div>
                <div className="flex flex-col justify-between rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 space-y-2.5">
                  <div>
                    <p className="text-[11px] font-semibold text-sky-700">Loyalty Points</p>
                    <p className="text-lg font-extrabold text-brand-blue font-mono">{Number(pts).toLocaleString()} pts</p>
                  </div>
                  {Number(pts) > 0 ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        max={Math.min(Number(pts), Math.floor(discount.total))}
                        step="1"
                        disabled={autoApplyLoyaltyCredit}
                        value={loyaltyPointsRedeemedInput}
                        onChange={(e) => {
                          const raw = Math.max(0, Math.floor(Number(e.target.value) || 0));
                          const maxAllowed = Math.min(Number(pts), Math.floor(discount.total));
                          setLoyaltyPointsRedeemedInput(e.target.value === '' ? '' : String(Math.min(raw, maxAllowed)));
                        }}
                        className="min-h-8 w-full rounded-lg border border-sky-300 bg-white px-2 text-xs font-mono outline-none focus:border-brand-blue disabled:bg-slate-100"
                      />
                      <button
                        type="button"
                        disabled={autoApplyLoyaltyCredit}
                        onClick={() => setLoyaltyPointsRedeemedInput(String(Math.min(Number(pts), Math.floor(discount.total))))}
                        className="shrink-0 rounded-lg border border-sky-300 bg-white px-2 py-1 text-[10px] font-bold text-brand-blue hover:bg-sky-100 disabled:opacity-40 cursor-pointer"
                      >
                        Max
                      </button>
                    </div>
                  ) : (
                    <p className="text-[10px] text-sky-600/70">1 pt = LKR 1</p>
                  )}
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={autoApplyLoyaltyCredit}
                onClick={() => setAutoApplyLoyaltyCredit((v) => !v)}
                className={`w-full flex items-center justify-between rounded-xl border px-4 py-3 text-left transition cursor-pointer ${
                  autoApplyLoyaltyCredit
                    ? 'border-sky-300 bg-sky-50 text-sky-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="text-xs font-bold">Auto-Apply</div>
                  <div className="text-[11px] text-slate-500">Automatically apply available credits &amp; points</div>
                </div>
                <span
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    autoApplyLoyaltyCredit ? 'bg-brand-blue' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      autoApplyLoyaltyCredit ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowLoyaltyModal(false)}
                  className="rounded-lg bg-brand-blue px-4 py-2 text-xs font-semibold text-white hover:bg-brand-blue/90 cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {showHeldBillsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Held Bills ({heldCarts.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowHeldBillsModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {heldCarts.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">No held bills right now.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {heldCarts.map((held) => {
                  const heldAmount = Object.entries(held.basket).reduce((sum, [pid, q]) => {
                    const prod = allProducts.find((p) => p.id === pid);
                    return sum + (prod ? Number(prod.selling_price || 0) * Number(q || 0) : 0);
                  }, 0);
                  return (
                    <div
                      key={held.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-slate-900">{held.label}</span>
                        <span className="ml-2 font-mono font-semibold text-brand-blue">
                          {formatter.format(heldAmount)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          recallHeldCart(held.id);
                          setShowHeldBillsModal(false);
                        }}
                        className="shrink-0 rounded-lg bg-brand-blue px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-brand-blue/90 transition-colors cursor-pointer"
                      >
                        Recall [F9]
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {showCloseShiftModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setShowCloseShiftModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Close Shift Summary {closeShiftSummary ? `(${closeShiftSummary.date})` : ''}
              </h3>
              <button
                type="button"
                onClick={() => setShowCloseShiftModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {closeShiftLoading || !closeShiftSummary ? (
              <p className="py-8 text-center text-xs text-slate-500">Loading shift summary...</p>
            ) : (
              <>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-xs">
                  <div className="flex items-center justify-between bg-slate-50 px-3 py-1.5">
                    <span className="text-slate-600">Starting Balance (Locked)</span>
                    <span className="font-semibold font-mono text-slate-900">{formatter.format(closeShiftSummary.startingBalance)}</span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-1.5">
                    <span className="text-slate-600">Cash Sales</span>
                    <span className="font-semibold font-mono text-slate-900">{formatter.format(closeShiftSummary.cashSales)}</span>
                  </div>
                  <div className="flex items-center justify-between bg-emerald-50/70 px-3 py-1.5 font-semibold">
                    <span className="text-emerald-800">Cash in Drawer</span>
                    <span className="font-mono text-emerald-800">
                      {formatter.format(closeShiftSummary.startingBalance + closeShiftSummary.cashSales)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-1">
                    <span className="text-slate-600">Card Sales</span>
                    <span className="font-semibold font-mono text-slate-900">{formatter.format(closeShiftSummary.cardSales)}</span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-1">
                    <span className="text-slate-600">Account Transfer</span>
                    <span className="font-semibold font-mono text-slate-900">{formatter.format(closeShiftSummary.bankTransferSales)}</span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-1">
                    <span className="text-slate-600">Credit Sales</span>
                    <span className="font-semibold font-mono text-slate-900">{formatter.format(closeShiftSummary.creditSales)}</span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-1">
                    <span className="text-slate-600">Cheque Sales</span>
                    <span className="font-semibold font-mono text-slate-900">{formatter.format(closeShiftSummary.chequeSales)}</span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-1">
                    <span className="text-slate-600">Uber Sales</span>
                    <span className="font-semibold font-mono text-slate-900">{formatter.format(closeShiftSummary.uberSales)}</span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-1">
                    <span className="text-slate-600">PickMe Sales</span>
                    <span className="font-semibold font-mono text-slate-900">{formatter.format(closeShiftSummary.pickmeSales)}</span>
                  </div>
                  <div className="flex items-center justify-between bg-rose-50/70 px-3 py-1">
                    <span className="text-rose-700">
                      Voided Sales (Excluded · {closeShiftSummary.voidedCount} {closeShiftSummary.voidedCount === 1 ? 'bill' : 'bills'})
                    </span>
                    <span className="font-semibold font-mono text-rose-700">{formatter.format(closeShiftSummary.voidedSales)}</span>
                  </div>
                  <div className="flex items-center justify-between bg-sky-50/70 px-3 py-1">
                    <span className="text-sky-700">Loyalty Redeemed</span>
                    <span className="font-semibold font-mono text-sky-700">{formatter.format(closeShiftSummary.loyaltyRedeemed)}</span>
                  </div>
                  <div className="flex items-center justify-between bg-sky-50/70 px-3 py-1">
                    <span className="text-sky-700">Store Credit Used</span>
                    <span className="font-semibold font-mono text-sky-700">{formatter.format(closeShiftSummary.storeCreditUsed)}</span>
                  </div>
                  <div className="flex items-center justify-between bg-slate-50 px-3 py-1.5 font-bold">
                    <span className="text-slate-800">Total Sales</span>
                    <span className="font-mono text-brand-blue">{formatter.format(closeShiftSummary.totalSales)}</span>
                  </div>
                </div>
                <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowCloseShiftModal(false)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const s = closeShiftSummary;
                      const summaryLines = [
                        { name: 'Starting Balance', quantity: 1, unitPrice: s.startingBalance, lineTotal: s.startingBalance },
                        { name: 'Cash Sales', quantity: 1, unitPrice: s.cashSales, lineTotal: s.cashSales },
                        { name: 'Cash in Drawer', quantity: 1, unitPrice: s.startingBalance + s.cashSales, lineTotal: s.startingBalance + s.cashSales },
                        { name: 'Card Sales', quantity: 1, unitPrice: s.cardSales, lineTotal: s.cardSales },
                        { name: 'Account Transfer', quantity: 1, unitPrice: s.bankTransferSales, lineTotal: s.bankTransferSales },
                        { name: 'Credit Sales', quantity: 1, unitPrice: s.creditSales, lineTotal: s.creditSales },
                        { name: 'Cheque Sales', quantity: 1, unitPrice: s.chequeSales, lineTotal: s.chequeSales },
                        { name: 'Uber Sales', quantity: 1, unitPrice: s.uberSales, lineTotal: s.uberSales },
                        { name: 'PickMe Sales', quantity: 1, unitPrice: s.pickmeSales, lineTotal: s.pickmeSales },
                        { name: `Voided (Excl. · ${s.voidedCount})`, quantity: 1, unitPrice: s.voidedSales, lineTotal: s.voidedSales },
                        { name: 'Loyalty Redeemed', quantity: 1, unitPrice: s.loyaltyRedeemed, lineTotal: s.loyaltyRedeemed },
                        { name: 'Store Credit Used', quantity: 1, unitPrice: s.storeCreditUsed, lineTotal: s.storeCreditUsed },
                      ];
                      if (s.voidedInvoices.length > 0) {
                        summaryLines.push({ name: `Voided: ${s.voidedInvoices.join(', ')}`, quantity: 1, unitPrice: 0, lineTotal: 0 });
                      }
                      if (s.editedInvoices.length > 0) {
                        summaryLines.push({ name: `Edited: ${s.editedInvoices.join(', ')}`, quantity: 1, unitPrice: 0, lineTotal: 0 });
                      }
                      const closePayload = buildSaleReceiptPayload({
                        organizationId,
                        storeName: organizationName,
                        branchName,
                        currency,
                        receiptNumber: `CLOSE-SHIFT (${s.date})`,
                        createdAt: new Date().toISOString(),
                        lines: summaryLines,
                        subtotal: s.totalSales,
                        discountAmount: 0,
                        total: s.totalSales,
                        paymentMethod: 'cash',
                        tenders: [{ method: 'cash', amount: s.totalSales }],
                        paperWidth: 80,
                      });
                      (closePayload as any).isReport = true;
                      void printThermalReceiptIframe(closePayload);
                      setShowCloseShiftModal(false);
                    }}
                    className="rounded-lg bg-brand-blue px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-blue/90 cursor-pointer"
                  >
                    Confirm Close Shift
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {showXReportModal && (() => {
        const availableMethods = Array.from(
          new Set([
            ...xReportSales.flatMap((s) => s.tenders.map((t) => t.method)),
            ...(xReportSales.some((s) => (s.discount_amount || 0) > 0) ? ['discount'] : []),
            ...(xReportSales.some((s) => (s.loyalty_points_redeemed || 0) > 0) ? ['loyalty'] : []),
            ...(xReportSales.some((s) => (s.store_credit_used || 0) > 0) ? ['store_credit'] : []),
            ...(xReportSales.some((s) => s.status === 'voided') ? ['voided'] : []),
          ])
        );
        const allSelected =
          availableMethods.length > 0 &&
          availableMethods.every((m) => xReportSelectedMethods.includes(m));
        const filteredBills = xReportSales
          .map((s) => {
            const isVoided = s.status === 'voided';
            const tenderMatched = s.tenders
              .filter((t) => xReportSelectedMethods.includes(t.method))
              .reduce((sum, t) => sum + t.amount, 0);
            const extraMatched =
              (xReportSelectedMethods.includes('discount') && (s.discount_amount || 0) > 0) ||
              (xReportSelectedMethods.includes('loyalty') && (s.loyalty_points_redeemed || 0) > 0) ||
              (xReportSelectedMethods.includes('store_credit') && (s.store_credit_used || 0) > 0) ||
              (xReportSelectedMethods.includes('voided') && isVoided);
            const amount = tenderMatched > 0 ? tenderMatched : extraMatched ? s.total : 0;
            const isSplit = s.tenders.length > 1 || s.payment_method === 'mixed';
            const rawMethod = s.tenders[0]?.method || s.payment_method || 'cash';
            const shortMethod = isSplit
              ? 'SPL'
              : rawMethod === 'cash'
              ? 'CSH'
              : rawMethod === 'card' || rawMethod === 'external_card'
              ? 'CRD'
              : rawMethod === 'credit'
              ? 'CDT'
              : rawMethod === 'bank_transfer'
              ? 'TRF'
              : rawMethod === 'uber'
              ? 'UBR'
              : rawMethod === 'pickme'
              ? 'PKM'
              : rawMethod === 'cheque'
              ? 'CHQ'
              : rawMethod.slice(0, 3).toUpperCase();
            return {
              id: s.id,
              receipt_number: s.receipt_number,
              amount,
              shortMethod,
              loyalty_points_redeemed: s.loyalty_points_redeemed || 0,
              status: s.status || null,
              payment_edited_at: s.payment_edited_at || null,
            };
          })
          .filter((b) => b.amount > 0 && (b.status !== 'voided' || xReportSelectedMethods.includes('voided')));
        const activeFilteredBills = filteredBills.filter((b) => b.status !== 'voided');
        const voidedFilteredCount = filteredBills.filter((b) => b.status === 'voided').length;
        const filteredTotal = activeFilteredBills.reduce((sum, b) => sum + b.amount, 0);
        const labelForMethod = (m: string) =>
          m === 'discount'
            ? 'Discount'
            : m === 'loyalty'
            ? 'Loyalty'
            : m === 'store_credit'
            ? 'Store Credits'
            : m === 'voided'
            ? 'Voided'
            : tenderMethods.find((tm) => tm.id === m)?.label ||
              (m === 'bank_transfer' ? 'Account Transfer' : m.charAt(0).toUpperCase() + m.slice(1));

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-md max-h-[85vh] flex flex-col rounded-2xl bg-white p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Shift Summary (X-Report)</h3>
                  <p className="text-[11px] text-slate-500">Today&apos;s bills by payment method</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowXReportModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {xReportLoading ? (
                <p className="py-8 text-center text-xs text-slate-500">Loading today&apos;s bills...</p>
              ) : availableMethods.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">No sales recorded today yet.</p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    <label
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition ${
                        allSelected
                          ? 'border-sky-500 bg-sky-50 text-sky-900'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={() =>
                          setXReportSelectedMethods(allSelected ? [] : availableMethods)
                        }
                        className="accent-sky-600"
                      />
                      All
                    </label>
                    {availableMethods.map((method) => {
                      const checked = xReportSelectedMethods.includes(method);
                      return (
                        <label
                          key={method}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition ${
                            checked
                              ? 'border-sky-500 bg-sky-50 text-sky-900'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setXReportSelectedMethods((prev) =>
                                prev.includes(method)
                                  ? prev.filter((m) => m !== method)
                                  : [...prev, method]
                              )
                            }
                            className="accent-sky-600"
                          />
                          {labelForMethod(method)}
                        </label>
                      );
                    })}
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 [scrollbar-width:thin] [scrollbar-color:#cbd5e1_transparent]">
                    {filteredBills.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">
                        Select a payment method above.
                      </p>
                    ) : (
                      filteredBills.map((b) => {
                        const isVoided = b.status === 'voided';
                        const isEdited = !isVoided && Boolean(b.payment_edited_at);
                        return (
                          <div
                            key={b.id}
                            className="flex items-center justify-between px-3.5 py-2 text-xs gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={`font-mono font-semibold ${isVoided ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                                {b.receipt_number}
                              </span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                                {b.shortMethod}
                              </span>
                              {b.loyalty_points_redeemed > 0 && (
                                <span className="rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                                  {b.loyalty_points_redeemed} pts
                                </span>
                              )}
                              {isVoided && (
                                <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                                  Voided
                                </span>
                              )}
                              {isEdited && (
                                <span className="rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-semibold text-brand-blue">
                                  Edited
                                </span>
                              )}
                            </div>
                            <span className={`font-mono font-bold tabular-nums ${isVoided ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                              {formatter.format(b.amount)}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
                    <div className="font-semibold text-slate-600">
                      <span>{activeFilteredBills.length} active</span>
                      {voidedFilteredCount > 0 && (
                        <span className="text-rose-600"> · {voidedFilteredCount} voided excluded</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Net Sales</div>
                        <span className="text-sm font-extrabold text-slate-900 font-mono">
                          {formatter.format(filteredTotal)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const xPayload = buildSaleReceiptPayload({
                            organizationId,
                            storeName: organizationName,
                            branchName,
                            currency,
                            receiptNumber: `X-REPORT (${activeFilteredBills.length} active)`,
                            createdAt: new Date().toISOString(),
                            lines: filteredBills.map((b) => {
                              const pts = b.loyalty_points_redeemed > 0 ? ` (${b.loyalty_points_redeemed} pts)` : '';
                              const tag = b.status === 'voided' ? ' [VOID]' : b.payment_edited_at ? ' [EDITED]' : '';
                              return {
                                name: `${b.receipt_number} · ${b.shortMethod}${pts}${tag}`,
                                quantity: 1,
                                unitPrice: b.amount,
                                lineTotal: b.amount,
                              };
                            }),
                            subtotal: filteredTotal,
                            discountAmount: 0,
                            total: filteredTotal,
                            paymentMethod: 'cash',
                            tenders: [{ method: 'cash', amount: filteredTotal }],
                            paperWidth: 80,
                          });
                          (xPayload as any).isReport = true;
                          void printThermalReceiptIframe(xPayload);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-blue px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-brand-blue/90 cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" /> Print
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })()}

      <BillPreviewModal
        loading={previewLoading}
        bill={
          previewBill
            ? {
                vendorName: previewBill.customer_name || organizationName,
                receiptNumber: previewBill.receipt_number,
                date: new Date(previewBill.created_at).toLocaleString([], {
                  year: 'numeric',
                  month: '2-digit',
                  day: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                }),
                paymentMethod: previewBill.payment_method,
                currency,
                subtotal: previewBill.subtotal,
                discountAmount: previewBill.discount_amount,
                loyaltyPointsRedeemed: previewBill.loyalty_points_redeemed || 0,
                storeCreditUsed: previewBill.store_credit_used || 0,
                total: previewBill.total,
                cashTendered: previewBill.cash_tendered,
                changeDue: previewBill.change_due,
                tenders:
                  previewBill.tenders && previewBill.tenders.length > 0
                    ? previewBill.tenders.map((t) => ({ method: t.payment_method, amount: Number(t.amount || 0) }))
                    : [{ method: previewBill.payment_method, amount: previewBill.total }],
                items: previewBill.items.map((it) => ({
                  name: it.product_name,
                  quantity: it.quantity,
                  unitPrice: Number(it.unit_price || 0),
                  lineTotal: Number(it.line_total || 0),
                })),
              }
            : null
        }
        onClose={() => setPreviewBill(null)}
        actionSlot={
          previewBill ? (
            <button
              type="button"
              onClick={() => {
                void printThermalReceiptIframe(
                  buildSaleReceiptPayload({
                    organizationId,
                    storeName: organizationName,
                    branchName,
                    currency,
                    receiptNumber: previewBill.receipt_number,
                    createdAt: previewBill.created_at,
                    lines: previewBill.items.map((it) => ({
                      name: it.product_name,
                      quantity: it.quantity,
                      unitPrice: Number(it.unit_price || 0),
                      lineTotal: Number(it.line_total || 0),
                    })),
                    subtotal: previewBill.subtotal,
                    discountAmount: previewBill.discount_amount,
                    loyaltyPointsRedeemed: previewBill.loyalty_points_redeemed || 0,
                    storeCreditUsed: previewBill.store_credit_used || 0,
                    total: previewBill.total,
                    customerName: previewBill.customer_name,
                    customerPhone: previewBill.customer_phone || null,
                    paymentMethod: previewBill.payment_method,
                    tenders:
                      previewBill.tenders && previewBill.tenders.length > 0
                        ? previewBill.tenders.map((t) => ({ method: t.payment_method, amount: Number(t.amount || 0) }))
                        : [{ method: previewBill.payment_method, amount: previewBill.total }],
                    cashTendered: previewBill.cash_tendered,
                    changeDue: previewBill.change_due,
                    providerInvoiceNumber: previewBill.provider_invoice_number || null,
                    chequeNumber: previewBill.cheque_number || null,
                    chequeBank: previewBill.cheque_bank || null,
                    chequeDate: previewBill.cheque_date || null,
                    paperWidth: 80,
                  })
                );
              }}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 py-2.5 text-xs font-semibold text-white hover:bg-sky-700 transition cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Reprint Bill
            </button>
          ) : null
        }
      />

      {showPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Select Payment Method</h3>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {tenderMethods.map(({ id, label }) => {
                const active = paymentModalMethod === id;
                const Icon =
                  id === 'cash'
                    ? Banknote
                    : id === 'card'
                    ? CreditCard
                    : id === 'credit'
                    ? UserCheck
                    : id === 'bank_transfer'
                    ? Landmark
                    : id === 'pickme'
                    ? Bike
                    : id === 'uber'
                    ? Car
                    : FileText;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setPaymentModalMethod(id);
                      setPaymentModalError(null);
                      setNewCustomerError(null);
                      if (id === 'credit') {
                        setCreditAddCustomerOpen(!hasValidCustomer);
                      } else {
                        setCreditAddCustomerOpen(false);
                      }
                      if (id !== 'uber' && id !== 'pickme' && id !== 'cheque' && id !== 'credit') {
                        setTenders([{ method: id, amount: discount.total.toFixed(2) }]);
                        setProviderInvoiceNumber('');
                        setChequeNumber('');
                        setChequeBank('');
                        setChequeDate('');
                        setShowPaymentModal(false);
                      }
                    }}
                    className={`flex min-h-[64px] items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-bold transition cursor-pointer shadow-sm ${
                      active
                        ? 'border-sky-500 bg-sky-50 text-sky-950'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {id === 'pickme' ? (
                      <img src="/logos/pickme.png" alt="PickMe" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
                    ) : id === 'uber' ? (
                      <img src="/logos/uber.png" alt="Uber" className="h-8 w-8 shrink-0 rounded-lg object-cover bg-black" />
                    ) : (
                      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${active ? 'bg-sky-100 text-sky-700' : 'bg-slate-100 text-slate-600'}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                    )}
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setShowPaymentModal(false);
                  const half = (discount.total / 2).toFixed(2);
                  const rest = (discount.total - Number(half)).toFixed(2);
                  setSplitRows([
                    { method: 'cash', amount: half },
                    { method: 'card', amount: rest },
                  ]);
                  setSplitError(null);
                  setShowSplitModal(true);
                }}
                className="flex min-h-[64px] items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer shadow-sm"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200/70 text-slate-600">
                  <Layers className="h-4 w-4" />
                </div>
                <span className="truncate">Split Payment</span>
              </button>
            </div>

            {(paymentModalMethod === 'uber' || paymentModalMethod === 'pickme') && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-2">
                <label className="block text-xs font-semibold text-slate-800">
                  {paymentModalMethod === 'uber' ? 'Uber' : 'PickMe'} Invoice Number *
                </label>
                <input
                  type="text"
                  autoFocus
                  value={providerInvoiceDraft}
                  onChange={(e) => {
                    setProviderInvoiceDraft(e.target.value);
                    setPaymentModalError(null);
                  }}
                  placeholder={paymentModalMethod === 'uber' ? 'e.g. #8F3A2' : 'e.g. PM-123456'}
                  className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono outline-none focus:border-brand-blue"
                />
              </div>
            )}

            {paymentModalMethod === 'cheque' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-slate-800">Cheque Details</p>
                <input
                  type="text"
                  autoFocus
                  value={chequeNumberDraft}
                  onChange={(e) => {
                    setChequeNumberDraft(e.target.value);
                    setPaymentModalError(null);
                  }}
                  placeholder="Cheque Number *"
                  className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono outline-none focus:border-brand-blue"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={chequeBankDraft}
                    onChange={(e) => {
                      setChequeBankDraft(e.target.value);
                      setPaymentModalError(null);
                    }}
                    placeholder="Bank Name *"
                    className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-blue"
                  />
                  <input
                    type="date"
                    value={chequeDateDraft}
                    onChange={(e) => {
                      setChequeDateDraft(e.target.value);
                      setPaymentModalError(null);
                    }}
                    className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-blue"
                  />
                </div>
              </div>
            )}

            {(paymentModalMethod === 'credit' || paymentModalMethod === 'cheque') && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-800">
                    Registered Customer (Required for {paymentModalMethod === 'cheque' ? 'Cheque' : 'Credit'}) *
                  </p>
                </div>

                {hasValidCustomer ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{customerName}</p>
                      <p className="text-[11px] text-slate-600 truncate">{customerPhone}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIncludeCustomer(false);
                        setCustomerName('');
                        setCustomerPhone('');
                        setCustomerSearchQuery('');
                        setCreditAddCustomerOpen(false);
                      }}
                      className="shrink-0 text-[11px] font-semibold text-brand-blue hover:underline cursor-pointer"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="tel"
                        autoFocus
                        placeholder="Type phone number..."
                        value={customerSearchQuery}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomerSearchQuery(val);
                          setCustomerPhone(val);
                          setPaymentModalError(null);
                          setNewCustomerError(null);
                        }}
                        className="min-h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-xs outline-none focus:border-brand-blue"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            let next = customerSearchQuery;
                            if (key === 'C') next = '';
                            else if (key === '⌫') next = next.slice(0, -1);
                            else next = next + key;
                            setCustomerSearchQuery(next);
                            setCustomerPhone(next);
                          }}
                          className="h-8 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800 hover:bg-sky-50 hover:border-sky-200 active:scale-95 transition cursor-pointer"
                        >
                          {key}
                        </button>
                      ))}
                    </div>

                    {customerSearchQuery.trim().length > 0 && (
                      customerSearchBusy ? (
                        <p className="text-xs text-slate-500">Searching...</p>
                      ) : customerSearchResults.length > 0 ? (
                        <div className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                          {customerSearchResults.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                setCustomerName(c.name);
                                setCustomerPhone(c.phone || '');
                                setIncludeCustomer(true);
                                setCreditAddCustomerOpen(false);
                                setPaymentModalError(null);
                              }}
                              className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-50 cursor-pointer"
                            >
                              <span className="font-semibold text-slate-900">
                                {c.name} {c.phone ? `(${c.phone})` : ''}
                              </span>
                              <span className="text-[11px] text-emerald-700 font-medium">Select ✓</span>
                            </button>
                          ))}
                        </div>
                      ) : customerSearchQuery.trim().replace(/[\s().-]/g, '').length >= 7 ? (
                        <div className="space-y-1.5">
                          {newCustomerError && (
                            <p className="text-xs text-rose-600">{newCustomerError}</p>
                          )}
                          <input
                            type="text"
                            placeholder="New customer — enter name *"
                            value={customerName}
                            onChange={(e) => {
                              setCustomerName(e.target.value);
                              setNewCustomerError(null);
                              setPaymentModalError(null);
                            }}
                            className="min-h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs outline-none focus:border-brand-blue"
                          />
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">Enter full phone number to search or add.</p>
                      )
                    )}
                  </div>
                )}
              </div>
            )}

            {paymentModalError && (
              <p className="text-xs font-medium text-rose-600">{paymentModalError}</p>
            )}

            {(paymentModalMethod === 'uber' || paymentModalMethod === 'pickme' || paymentModalMethod === 'cheque' || paymentModalMethod === 'credit') && (
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="min-h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <Button
                  type="button"
                  size="sm"
                  className="min-h-9 px-4"
                  onClick={async () => {
                    if (paymentModalMethod === 'uber' || paymentModalMethod === 'pickme') {
                      if (!providerInvoiceDraft.trim()) {
                        setPaymentModalError(`Enter the ${paymentModalMethod === 'uber' ? 'Uber' : 'PickMe'} invoice number.`);
                        return;
                      }
                      setProviderInvoiceNumber(providerInvoiceDraft.trim());
                      setChequeNumber('');
                      setChequeBank('');
                      setChequeDate('');
                    } else if (paymentModalMethod === 'cheque') {
                      if (!chequeNumberDraft.trim() || !chequeBankDraft.trim() || !chequeDateDraft.trim()) {
                        setPaymentModalError('Enter cheque number, bank name, and cheque date.');
                        return;
                      }
                      setChequeNumber(chequeNumberDraft.trim());
                      setChequeBank(chequeBankDraft.trim());
                      setChequeDate(chequeDateDraft.trim());
                      setProviderInvoiceNumber('');
                    } else if (paymentModalMethod === 'credit' || paymentModalMethod === 'cheque') {
                      if (!includeCustomer || !customerName.trim() || !customerPhone.trim()) {
                        if (creditAddCustomerOpen && customerName.trim() && customerPhone.trim()) {
                          const saved = await handleSaveNewCustomer();
                          if (!saved) {
                            setPaymentModalError('Register or select a valid customer before confirming Credit payment.');
                            return;
                          }
                        } else {
                          setPaymentModalError('Select or register a customer for Credit orders.');
                          return;
                        }
                      }
                      setProviderInvoiceNumber('');
                      setChequeNumber('');
                      setChequeBank('');
                      setChequeDate('');
                    }
                    setTenders([{ method: paymentModalMethod, amount: discount.total.toFixed(2) }]);
                    setShowPaymentModal(false);
                  }}
                >
                  Confirm Payment Method
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
      {providerInvoiceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {providerInvoiceModal.provider === 'uber' ? 'Uber' : 'PickMe'} Invoice Number
              </h3>
              <button
                type="button"
                onClick={() => {
                  if (!providerInvoiceNumber) {
                    updateTender(providerInvoiceModal.tenderIndex, { method: providerInvoiceModal.prevMethod });
                  }
                  setProviderInvoiceModal(null);
                }}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">
                Enter {providerInvoiceModal.provider === 'uber' ? 'Uber' : 'PickMe'} Order / Invoice #
              </label>
              <input
                type="text"
                autoFocus
                value={providerInvoiceDraft}
                onChange={(e) => setProviderInvoiceDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (providerInvoiceDraft.trim()) {
                      setProviderInvoiceNumber(providerInvoiceDraft.trim());
                      setProviderInvoiceModal(null);
                    }
                  }
                }}
                placeholder={providerInvoiceModal.provider === 'uber' ? 'e.g. #8F3A2' : 'e.g. PM-123456'}
                className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono outline-none focus:border-brand-blue"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (!providerInvoiceNumber) {
                    updateTender(providerInvoiceModal.tenderIndex, { method: providerInvoiceModal.prevMethod });
                  }
                  setProviderInvoiceModal(null);
                }}
                className="min-h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <Button
                type="button"
                size="sm"
                className="min-h-9 px-4"
                disabled={!providerInvoiceDraft.trim()}
                onClick={() => {
                  setProviderInvoiceNumber(providerInvoiceDraft.trim());
                  setProviderInvoiceModal(null);
                }}
              >
                Save Invoice #
              </Button>
            </div>
          </div>
        </div>
      )}
      {staffExpenseOpen && branchId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-lg rounded-3xl border border-sky-100 bg-white shadow-2xl shadow-sky-900/10 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-sky-50/70 to-white px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-100/80 text-sky-600">
                  <Coffee className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold tracking-tight text-slate-900">Staff Expense</h3>
                  <p className="text-xs text-slate-500">Deducts stock at cost price</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStaffExpenseOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {staffExpenseMsg && (
                <div
                  className={`rounded-2xl px-4 py-2.5 text-xs font-medium ${
                    staffExpenseMsg.kind === 'success'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {staffExpenseMsg.text}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Staff Name <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={staffExpenseStaffName}
                  onChange={(e) => setStaffExpenseStaffName(e.target.value)}
                  placeholder="e.g. Kasun"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/40 px-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-100 transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Products <span className="text-sky-600">*</span>
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={staffExpenseQuery}
                    onChange={(e) => setStaffExpenseQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && staffExpenseQuery.trim()) {
                        e.preventDefault();
                        const q = staffExpenseQuery.trim().toLowerCase();
                        const match = products.find(
                          (p) =>
                            (p.barcode && p.barcode.toLowerCase() === q) ||
                            p.sku.toLowerCase() === q ||
                            p.name.toLowerCase().includes(q)
                        );
                        if (match) {
                          setStaffExpenseItems((prev) => {
                            const existing = prev.find((i) => i.product.id === match.id);
                            if (existing) {
                              return prev.map((i) =>
                                i.product.id === match.id ? { ...i, quantity: i.quantity + 1 } : i
                              );
                            }
                            return [...prev, { product: match, quantity: 1 }];
                          });
                          setStaffExpenseQuery('');
                        }
                      }
                    }}
                    placeholder="Scan barcode or search product..."
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/40 pl-10 pr-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-100 transition"
                  />
                  {staffExpenseQuery.trim().length > 0 && (
                    <div className="absolute left-0 right-0 top-12 z-20 max-h-48 overflow-y-auto rounded-2xl border border-sky-100 bg-white shadow-xl shadow-sky-900/10 divide-y divide-slate-100">
                      {products
                        .filter((p) => {
                          const q = staffExpenseQuery.trim().toLowerCase();
                          return (
                            p.name.toLowerCase().includes(q) ||
                            p.sku.toLowerCase().includes(q) ||
                            (p.barcode && p.barcode.toLowerCase().includes(q))
                          );
                        })
                        .slice(0, 8)
                        .map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setStaffExpenseItems((prev) => {
                                const existing = prev.find((i) => i.product.id === p.id);
                                if (existing) {
                                  return prev.map((i) =>
                                    i.product.id === p.id ? { ...i, quantity: i.quantity + 1 } : i
                                  );
                                }
                                return [...prev, { product: p, quantity: 1 }];
                              });
                              setStaffExpenseQuery('');
                            }}
                            className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs hover:bg-sky-50/70 transition cursor-pointer"
                          >
                            <span className="font-semibold text-slate-800 truncate">{p.name}</span>
                            <span className="text-sky-600 font-medium shrink-0 ml-3 tabular-nums">
                              {currency} {Number(p.cost_price ?? 0).toFixed(2)}
                            </span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="max-h-48 overflow-y-auto rounded-2xl border border-slate-100 bg-slate-50/60 divide-y divide-slate-100">
                {staffExpenseItems.length === 0 ? (
                  <p className="py-7 text-center text-xs text-slate-400">
                    Scan or search products above to add them
                  </p>
                ) : (
                  staffExpenseItems.map((item) => {
                    const unitCost = Number(item.product.cost_price ?? 0);
                    return (
                      <div key={item.product.id} className="flex items-center justify-between gap-2 bg-white px-4 py-2.5 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 truncate">{item.product.name}</p>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {currency} {unitCost.toFixed(2)} each
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setStaffExpenseItems((prev) =>
                                prev
                                  .map((i) =>
                                    i.product.id === item.product.id
                                      ? { ...i, quantity: i.quantity - 1 }
                                      : i
                                  )
                                  .filter((i) => i.quantity > 0)
                              )
                            }
                            className="h-7 w-7 rounded-xl border border-slate-200 bg-white inline-flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:border-sky-300 transition cursor-pointer"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-6 text-center font-bold text-slate-800 tabular-nums">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setStaffExpenseItems((prev) =>
                                prev.map((i) =>
                                  i.product.id === item.product.id
                                    ? { ...i, quantity: i.quantity + 1 }
                                    : i
                                )
                              )
                            }
                            className="h-7 w-7 rounded-xl border border-slate-200 bg-white inline-flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:border-sky-300 transition cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <span className="w-20 text-right font-bold text-slate-900 tabular-nums">
                            {currency} {(unitCost * item.quantity).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Note <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={staffExpenseNote}
                  onChange={(e) => setStaffExpenseNote(e.target.value)}
                  placeholder="e.g. Evening tea break"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/40 px-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-100 transition"
                />
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-6 py-4">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Total Cost</p>
                <p className="text-lg font-bold text-slate-900 tabular-nums">
                  {currency}{' '}
                  {staffExpenseItems
                    .reduce((s, i) => s + Number(i.product.cost_price ?? 0) * i.quantity, 0)
                    .toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setStaffExpenseOpen(false)}
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={staffExpenseBusy || staffExpenseItems.length === 0}
                  onClick={async () => {
                    setStaffExpenseBusy(true);
                    setStaffExpenseMsg(null);
                    try {
                      const res = await recordInternalExpenseAction({
                        organizationId,
                        branchId,
                        category: 'staff_expense',
                        staffName: staffExpenseStaffName,
                        note: staffExpenseNote,
                        items: staffExpenseItems.map((i) => ({
                          product_id: i.product.id,
                          quantity: i.quantity,
                        })),
                      });
                      if (!res.success) {
                        setStaffExpenseMsg({ kind: 'error', text: res.error || 'Could not record expense.' });
                        return;
                      }
                      if (staffExpenseFromCart) {
                        setBasket({});
                      }
                      setStaffExpenseItems([]);
                      setStaffExpenseOpen(false);
                    } finally {
                      setStaffExpenseBusy(false);
                    }
                  }}
                  className="rounded-2xl bg-sky-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm shadow-sky-200 hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  {staffExpenseBusy ? 'Saving...' : 'Record Expense'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {cashDropOpen && branchId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-md rounded-3xl border border-sky-100 bg-white shadow-2xl shadow-sky-900/10 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-sky-50/70 to-white px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-100/80 text-sky-600">
                  <ArrowUpFromLine className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold tracking-tight text-slate-900">Cash Drop / Paid Out</h3>
                  <p className="text-xs text-slate-500">Record cash removed from the drawer</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCashDropOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {cashDropError && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
                  {cashDropError}
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Reason
                </label>
                <select
                  value={cashDropReason}
                  onChange={(e) => setCashDropReason(e.target.value as any)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/40 px-4 py-2.5 text-sm text-slate-800 focus:border-sky-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-100 transition"
                >
                  <option value="safe_drop">Safe Drop</option>
                  <option value="supplier_cod">Supplier COD</option>
                  <option value="petty_cash">Petty Cash</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Amount ({currency}) <span className="text-sky-600">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={cashDropAmount}
                  onChange={(e) => setCashDropAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/40 px-4 py-2.5 text-sm text-slate-800 focus:border-sky-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-100 transition"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Note <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={cashDropNote}
                  onChange={(e) => setCashDropNote(e.target.value)}
                  placeholder="e.g. Paid milk supplier"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/40 px-4 py-2.5 text-sm text-slate-800 focus:border-sky-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-100 transition"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
              <button
                type="button"
                onClick={() => setCashDropOpen(false)}
                className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={cashDropBusy || !(Number(cashDropAmount) > 0)}
                onClick={async () => {
                  setCashDropBusy(true);
                  setCashDropError(null);
                  try {
                    const res = await recordCashDropAction({
                      organizationId,
                      branchId,
                      reason: cashDropReason,
                      amount: Number(cashDropAmount),
                      note: cashDropNote,
                    });
                    if (!res.success) {
                      setCashDropError(res.error || 'Could not record cash drop.');
                      return;
                    }
                    setCashDropOpen(false);
                  } finally {
                    setCashDropBusy(false);
                  }
                }}
                className="rounded-2xl bg-sky-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm shadow-sky-200 hover:bg-sky-700 disabled:opacity-50 transition cursor-pointer"
              >
                {cashDropBusy ? 'Saving...' : 'Save Cash Drop'}
              </button>
            </div>
          </div>
        </div>
      )}

      {priceCheckOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-md rounded-3xl border border-sky-100 bg-white shadow-2xl shadow-sky-900/10 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-sky-50/70 to-white px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-100/80 text-sky-600">
                  <Tag className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold tracking-tight text-slate-900">Price Check</h3>
                  <p className="text-xs text-slate-500">Check price &amp; stock without billing</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPriceCheckOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={priceCheckQuery}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPriceCheckQuery(val);
                    const q = val.trim().toLowerCase();
                    if (!q) {
                      setPriceCheckResult(null);
                      return;
                    }
                    const exact = products.find(
                      (p) => (p.barcode && p.barcode.toLowerCase() === q) || p.sku.toLowerCase() === q
                    );
                    if (exact) setPriceCheckResult(exact);
                  }}
                  placeholder="Scan barcode or search product..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/40 pl-10 pr-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-100 transition"
                />
                {priceCheckQuery.trim().length > 0 && !priceCheckResult && (
                  <div className="mt-2 max-h-48 overflow-y-auto rounded-2xl border border-sky-100 bg-white divide-y divide-slate-100">
                    {products
                      .filter((p) => {
                        const q = priceCheckQuery.trim().toLowerCase();
                        return (
                          p.name.toLowerCase().includes(q) ||
                          p.sku.toLowerCase().includes(q) ||
                          (p.barcode && p.barcode.toLowerCase().includes(q))
                        );
                      })
                      .slice(0, 8)
                      .map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setPriceCheckResult(p)}
                          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs hover:bg-sky-50/70 transition cursor-pointer"
                        >
                          <span className="font-semibold text-slate-800 truncate">{p.name}</span>
                          <span className="text-sky-600 font-bold shrink-0 ml-3 tabular-nums">
                            {currency} {Number(p.selling_price).toFixed(2)}
                          </span>
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {priceCheckResult && (
                <div className="rounded-2xl border border-sky-100 bg-sky-50/50 p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{priceCheckResult.name}</p>
                      <p className="text-[11px] text-slate-500">
                        SKU: {priceCheckResult.sku}
                        {priceCheckResult.barcode ? ` · ${priceCheckResult.barcode}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPriceCheckResult(null);
                        setPriceCheckQuery('');
                      }}
                      className="text-xs font-semibold text-sky-600 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-sky-100">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Selling Price</p>
                      <p className="text-xl font-bold text-sky-700 tabular-nums">
                        {currency} {Number(priceCheckResult.selling_price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Stock On Hand</p>
                      <p className={`text-xl font-bold tabular-nums ${(priceCheckResult.quantity ?? 0) <= 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                        {priceCheckResult.quantity ?? 0}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="flex items-center justify-end border-t border-slate-100 bg-slate-50/70 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setPriceCheckOpen(false)}
                className="rounded-2xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {shiftModalOpen && branchId && (
        <PosShiftDrawer
          organizationId={organizationId}
          organizationName={organizationName}
          branchId={branchId}
          currency={currency}
          initialShiftId={activeShift?.shiftId || null}
          initialOpeningFloat={activeShift?.openingFloat}
          onShiftOpened={(shiftId, openingFloat) => {
            const payload = { shiftId, startedAt: new Date().toISOString(), openingFloat };
            setActiveShift(payload);
            try {
              window.localStorage.setItem(
                `stackies_active_shift_${organizationId}_${branchId}`,
                JSON.stringify(payload)
              );
            } catch {}
          }}
          onShiftClosed={() => {
            setActiveShift(null);
            try {
              window.localStorage.removeItem(`stackies_active_shift_${organizationId}_${branchId}`);
            } catch {}
          }}
          onClose={() => setShiftModalOpen(false)}
        />
      )}
    </>
  );
}
