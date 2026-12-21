import { getBillSettings } from './bill-settings';
import { type EscPosReceiptPayload, formatInvoiceNumber } from './escpos-bridge';

export type ReceiptBranding = {
  storeAddress?: string;
  storePhone?: string;
  logoUrl?: string;
  bottomMarginMm: number;
};

export function resolveReceiptBranding(params: {
  organizationId?: string;
  storeName: string;
  fallbackAddress?: string | null;
  fallbackPhone?: string | null;
  fallbackLogoUrl?: string | null;
}): ReceiptBranding {
  const custom = getBillSettings(params.organizationId || '');

  const lower = (params.storeName || '').toLowerCase();
  const isBellaItalia = lower.includes('bella');
  const isUkSuper = lower.includes('uk');

  const storeAddress =
    custom.storeAddress ||
    params.fallbackAddress ||
    (isBellaItalia
      ? 'No 47 Pagoda Road, Nugegoda'
      : isUkSuper
      ? '272 Kotte Rd, Nugegoda'
      : undefined);

  const storePhone =
    custom.storePhone ||
    params.fallbackPhone ||
    (isBellaItalia
      ? '074 255 1725'
      : isUkSuper
      ? '078 381 7872 / 077 166 6661'
      : undefined);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const logoUrl =
    custom.logoDataUrl ||
    params.fallbackLogoUrl ||
    (origin
      ? isBellaItalia
        ? `${origin}/bella-italia-bw.png`
        : isUkSuper
        ? `${origin}/logos/uk-super-receipt.png`
        : undefined
      : undefined);

  return {
    storeAddress,
    storePhone,
    logoUrl,
    bottomMarginMm: custom.bottomMarginMm,
  };
}

export type CanonicalSaleInput = {
  organizationId?: string;
  storeName: string;
  branchName: string;
  currency: string;
  receiptNumber: string;
  createdAt: string;
  lines: Array<{ name: string; quantity: number; unitPrice: number; lineTotal: number }>;
  subtotal: number;
  discountAmount: number;
  loyaltyPointsRedeemed?: number;
  storeCreditUsed?: number;
  total: number;
  customerName?: string | null;
  customerPhone?: string | null;
  paymentMethod?: string | null;
  tenders?: Array<{ method: string; amount: number }>;
  cashTendered?: number | null;
  changeDue?: number | null;
  providerInvoiceNumber?: string | null;
  chequeNumber?: string | null;
  chequeBank?: string | null;
  chequeDate?: string | null;
  fallbackAddress?: string | null;
  fallbackPhone?: string | null;
  fallbackLogoUrl?: string | null;
  paperWidth?: 80 | 58;
  openDrawer?: boolean;
};

/**
 * Single source of truth for building an EscPosReceiptPayload across
 * POS Checkout, POS Recent Bills Reprint, and Sales Log Reprint.
 */
export function buildSaleReceiptPayload(input: CanonicalSaleInput): EscPosReceiptPayload {
  const branding = resolveReceiptBranding({
    organizationId: input.organizationId,
    storeName: input.storeName,
    fallbackAddress: input.fallbackAddress,
    fallbackPhone: input.fallbackPhone,
    fallbackLogoUrl: input.fallbackLogoUrl,
  });

  const normalizedTenders =
    input.tenders && input.tenders.length > 0
      ? input.tenders.map((t) => ({ method: t.method, amount: Number(t.amount || 0) }))
      : input.paymentMethod
      ? [{ method: input.paymentMethod, amount: Number(input.total || 0) }]
      : undefined;

  const fallbackWalkinSuffix = formatInvoiceNumber(input.receiptNumber).split('-').pop() || '001';
  const resolvedCustomerName = input.customerName?.trim() || `Walk-in-${fallbackWalkinSuffix}`;

  return {
    storeName: input.storeName,
    branchName: input.branchName || input.storeName,
    storeAddress: branding.storeAddress,
    storePhone: branding.storePhone,
    logoUrl: branding.logoUrl,
    bottomMarginMm: branding.bottomMarginMm,
    receiptNumber: input.receiptNumber,
    createdAt: input.createdAt,
    currency: input.currency,
    lines: input.lines,
    subtotal: Number(input.subtotal || 0),
    discountAmount: Number(input.discountAmount || 0),
    loyaltyPointsRedeemed: Number(input.loyaltyPointsRedeemed || 0),
    storeCreditUsed: Number(input.storeCreditUsed || 0),
    total: Number(input.total || 0),
    customerName: resolvedCustomerName,
    customerPhone: input.customerPhone || undefined,
    tenders: normalizedTenders,
    cashTendered: input.cashTendered ?? undefined,
    changeDue: input.changeDue ?? undefined,
    providerInvoiceNumber: input.providerInvoiceNumber || undefined,
    chequeNumber: input.chequeNumber || undefined,
    chequeBank: input.chequeBank || undefined,
    chequeDate: input.chequeDate || undefined,
    paperWidth: input.paperWidth,
    openDrawer: input.openDrawer,
  };
}
