'use client';

import * as React from 'react';
import { formatInvoiceNumber, renderCode128Svg } from '../../lib/hardware/escpos-bridge';

export type BillPreviewData = {
  vendorName: string;
  receiptNumber: string;
  date: string;
  paymentMethod: string;
  currency: string;
  subtotal: number;
  discountAmount: number;
  loyaltyPointsRedeemed?: number;
  storeCreditUsed?: number;
  total: number;
  cashTendered?: number | null;
  changeDue?: number | null;
  tenders?: Array<{ method: string; amount: number }>;
  items: Array<{
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
};

/**
 * Single shared Bill Preview Modal used by both Customer E-Bills (/c)
 * and POS Terminal Recent Bills.
 */
export function BillPreviewModal({
  bill,
  loading = false,
  onClose,
  actionSlot,
}: {
  bill: BillPreviewData | null;
  loading?: boolean;
  onClose: () => void;
  actionSlot?: React.ReactNode;
}) {
  if (!bill && !loading) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        {loading || !bill ? (
          <div className="py-10 text-center text-xs text-slate-500">Loading bill...</div>
        ) : (
          <>
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="text-xs font-semibold uppercase text-sky-600">{bill.vendorName}</p>
                <h3 className="text-base font-bold text-slate-900">{formatInvoiceNumber(bill.receiptNumber)}</h3>
                <p className="text-[11px] text-slate-500">
                  {bill.date} · {(bill.paymentMethod === 'external_card' ? 'card' : bill.paymentMethod).replace(/_/g, ' ').toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
              {bill.items.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-semibold text-slate-800">{item.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {item.quantity} × {item.unitPrice.toFixed(2)}
                    </p>
                  </div>
                  <p className="font-semibold text-slate-900">{item.lineTotal.toFixed(2)}</p>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200 pt-2.5 space-y-1 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>
                  {bill.currency} {bill.subtotal.toFixed(2)}
                </span>
              </div>
              {bill.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span>
                    -{bill.currency} {bill.discountAmount.toFixed(2)}
                  </span>
                </div>
              )}
              {(bill.loyaltyPointsRedeemed ?? 0) > 0 && (
                <div className="flex justify-between text-sky-700">
                  <span>Loyalty ({bill.loyaltyPointsRedeemed} pts)</span>
                  <span>
                    -{bill.currency} {Number(bill.loyaltyPointsRedeemed).toFixed(2)}
                  </span>
                </div>
              )}
              {(bill.storeCreditUsed ?? 0) > 0 && (
                <div className="flex justify-between text-sky-700">
                  <span>Store Credit</span>
                  <span>
                    -{bill.currency} {Number(bill.storeCreditUsed).toFixed(2)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-slate-900 pt-1 border-t border-slate-100">
                <span>Total</span>
                <span>
                  {bill.currency} {bill.total.toFixed(2)}
                </span>
              </div>

              {/* Split / Payment Breakdown */}
              <div className="pt-1.5 border-t border-dashed border-slate-200 space-y-1">
                {bill.tenders && bill.tenders.length > 0 ? (
                  bill.tenders.map((t, i) => (
                    <div key={i} className="flex justify-between text-slate-600">
                      <span className="capitalize">
                        Paid by {t.method === 'bank_transfer' ? 'Transfer' : t.method.replace('_', ' ')}
                      </span>
                      <span className="font-medium text-slate-800">
                        {bill.currency} {t.amount.toFixed(2)}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="flex justify-between text-slate-600">
                    <span className="capitalize">Paid by {bill.paymentMethod.replace('_', ' ')}</span>
                    <span className="font-medium text-slate-800">
                      {bill.currency} {bill.total.toFixed(2)}
                    </span>
                  </div>
                )}
                {(bill.paymentMethod === 'cash' || bill.tenders?.some((t) => t.method === 'cash')) && bill.cashTendered != null && bill.cashTendered > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Cash Given</span>
                    <span>
                      {bill.currency} {bill.cashTendered.toFixed(2)}
                    </span>
                  </div>
                )}
                {bill.changeDue != null && bill.changeDue > 0 && (
                  <div className="flex justify-between text-slate-700 font-semibold">
                    <span>Cash Balance</span>
                    <span>
                      {bill.currency} {bill.changeDue.toFixed(2)}
                    </span>
                  </div>
                )}
              </div>

              {/* Real Scannable Code128 Barcode */}
              <div className="pt-3 text-center">
                <div
                  className="mx-auto flex justify-center overflow-hidden"
                  dangerouslySetInnerHTML={{
                    __html: renderCode128Svg(formatInvoiceNumber(bill.receiptNumber)),
                  }}
                />
                <p className="mt-1 font-mono text-[10px] tracking-widest text-slate-600">
                  {formatInvoiceNumber(bill.receiptNumber)}
                </p>
              </div>

              {actionSlot}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
