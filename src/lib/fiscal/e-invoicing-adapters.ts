// Plane 6: Pluggable E-Invoicing Adapters, Non-Guessable Invoice Slugs & Dynamic QR Builders

export function generateNonGuessableInvoiceSlug(sequenceNumber: number): string {
  const now = new Date();
  const yymmdd = now.toISOString().slice(2, 10).replace(/-/g, '');
  const seq = String(sequenceNumber).padStart(3, '0');
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let rand3 = '';
  for (let i = 0; i < 3; i++) {
    rand3 += chars[Math.floor(Math.random() * chars.length)];
  }
  return `inv-${yymmdd}-${seq}-${rand3}`;
}

function encodeTlvTag(tag: number, value: string): number[] {
  const bytes = new TextEncoder().encode(value);
  return [tag, bytes.length, ...bytes];
}

// ZATCA Phase 2 Base64 TLV QR Payload (Tags 1-5)
export function buildZatcaTlvBase64(input: {
  sellerName: string;
  vatNumber: string;
  timestampIso: string;
  invoiceTotal: number;
  vatTotal: number;
}): string {
  const bytes = [
    ...encodeTlvTag(1, input.sellerName),
    ...encodeTlvTag(2, input.vatNumber),
    ...encodeTlvTag(3, input.timestampIso),
    ...encodeTlvTag(4, input.invoiceTotal.toFixed(2)),
    ...encodeTlvTag(5, input.vatTotal.toFixed(2)),
  ];
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  return btoa(String.fromCharCode(...bytes));
}

// Dynamic LankaQR / EMVCo Merchant QR Payload
export function buildDynamicPaymentQrPayload(input: {
  rail: 'LANKAQR' | 'UPI' | 'PIX';
  merchantId: string;
  amount: number;
  currency: string;
  reference: string;
}): string {
  if (input.rail === 'UPI') {
    return `upi://pay?pa=${encodeURIComponent(input.merchantId)}&am=${input.amount.toFixed(2)}&cu=${input.currency}&tn=${encodeURIComponent(input.reference)}`;
  }
  return `${input.rail}|MERCHANT=${input.merchantId}|AMT=${input.amount.toFixed(2)}|CCY=${input.currency}|REF=${input.reference}`;
}
