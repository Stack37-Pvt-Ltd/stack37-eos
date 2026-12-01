"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Barcode,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  CreditCard,
  Delete,
  Flame,
  Lock,
  Monitor,
  Plus,
  Printer,
  QrCode,
  Scale,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  Timer,
  Trash2,
  UserCheck,
  Utensils,
  Wrench,
  XCircle,
} from "lucide-react";
import { PreviewStateMode, WorkspaceTogglesState } from "./preview-theme";

interface ScreenProps {
  screenId: string;
  stateMode: PreviewStateMode;
  toggles: WorkspaceTogglesState;
  onOpenDrawer: (title: string, badge: string, rows: Array<{ label: string; value: string }>) => void;
}

const num = "tabular-nums";

export function PreviewScreensFoh({ screenId, stateMode, toggles, onOpenDrawer }: ScreenProps) {
  // Engine 1 POS interactive state
  const [cartItems, setCartItems] = useState([
    { id: "L1", name: "Anchor Butter 200g", meta: "Batch B241 · Exp 07/12/2026 · MRP 880", qty: 2, unit: "PCS", price: 850 },
    { id: "L2", name: "Red Onions (Loose Scale)", meta: "PLU 042 · VAT Exempt · 3-Decimal kg", qty: 1.425, unit: "kg", price: 420 },
  ]);
  const [customerSearchQuery, setCustomerSearchQuery] = useState("");
  const [attachedCustomer, setAttachedCustomer] = useState<{
    name: string;
    maskedPhone: string;
    orders: number;
    points: number;
  } | null>(null);
  const [abandonedLookups, setAbandonedLookups] = useState(0);
  const [pinDeletePromptLine, setPinDeletePromptLine] = useState<string | null>(null);
  const [batchProdDone, setBatchProdDone] = useState(false);

  // Other FOH states
  const [pinDigits, setPinDigits] = useState("2580");
  const [pinSubTab, setPinSubTab] = useState<"profiles" | "lock" | "supervisor">("supervisor");
  const [remoteApprovalSent, setRemoteApprovalSent] = useState(false);
  const [showroomTab, setShowroomTab] = useState<"trade" | "matrix5" | "paint" | "jewelry" | "emi">("trade");
  const [fnbChannel, setFnbChannel] = useState<"dine" | "takeaway" | "delivery" | "catering">("dine");
  const [terminalMode, setTerminalMode] = useState<"display" | "kds" | "kiosk" | "mobile">("display");
  const [peakRushActive, setPeakRushActive] = useState(false);
  const [clinicView, setClinicView] = useState<"reception" | "doctor" | "lab">("reception");
  const [tenderMode, setTenderMode] = useState<"split" | "uber" | "pickme" | "credit" | "voucher">("uber");
  const [lateHours, setLateHours] = useState(4);
  const [lateWaived, setLateWaived] = useState(false);

  // ============================================================================
  // SCREEN 09: ENGINE 1 — FAST COUNTER POS (ANTI-SCRAPING, VANISH MASKING, SCALE)
  // ============================================================================
  if (screenId === "engine-1-pos") {
    const cartEmpty = cartItems.length === 0;
    const searchThreatLocked = abandonedLookups >= 5;
    const bottleRefund = toggles.bottleReturnEnabled && !cartEmpty ? -100 : 0;
    const subtotal =
      cartItems.reduce((acc, item) => acc + item.qty * item.price, 0) + bottleRefund;

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-[12px] flex flex-col justify-between min-h-[560px]">
          <div>
            {/* Top Scan & Anti-Scraping Customer Bar */}
            <div className="p-3 border-b border-[#E5E7EB] space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[190px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" strokeWidth={1.5} />
                  <input
                    placeholder="[F1] Scan barcode, weight-embedded 20/28, or SKU..."
                    className="w-full h-10 pl-9 pr-3 text-[14px] border border-[#E5E7EB] rounded-[8px] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
                {toggles.allowCrossBranchLookup && (
                  <button
                    onClick={() =>
                      onOpenDrawer("Cross-Branch Stock Lookup", "Read-Only Stock", [
                        { label: "Headquarters (HQ)", value: "3 PCS On Hand" },
                        { label: "Retail Store 02 (Kandy)", value: "48 PCS On Hand" },
                        { label: "Central Warehouse", value: "120 PCS On Hand" },
                      ])
                    }
                    className="h-10 px-3 rounded-[8px] border border-[#E5E7EB] text-[12px] font-medium text-slate-700 inline-flex items-center gap-1.5"
                  >
                    <Building2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Check Other Branches</span>
                  </button>
                )}
                <button
                  onClick={() =>
                    setCartItems((prev) => [
                      ...prev,
                      { id: `OPEN-${prev.length + 1}`, name: "Custom Ad-Hoc Item (Open Line)", meta: "Manual counter item", qty: 1, unit: "PCS", price: 350 },
                    ])
                  }
                  className="h-10 px-3 rounded-[8px] border border-[#E5E7EB] text-[12px] font-medium text-slate-700"
                >
                  + Open Item
                </button>
              </div>

              {/* Anti-Scraping Customer Identity Bar */}
              <div className="p-2.5 rounded-[8px] bg-[#F9FAFB] border border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2">
                {searchThreatLocked ? (
                  <div className="text-[12px] text-red-700 font-medium flex items-center gap-1.5">
                    <Lock className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    <span>Customer Search Locked (5 Abandoned Lookups — Branch Manager Alert Sent)</span>
                  </div>
                ) : attachedCustomer ? (
                  <div className="flex flex-wrap items-center gap-2 text-[13px]">
                    <UserCheck className="w-4 h-4 text-emerald-700" strokeWidth={1.5} />
                    <span className="font-semibold text-slate-900">{attachedCustomer.name}</span>
                    <span className={`px-2 py-0.5 rounded-[6px] bg-white border border-[#E5E7EB] text-[12px] ${num}`}>
                      {attachedCustomer.maskedPhone} (Phone Hidden)
                    </span>
                    <span className="text-[12px] text-emerald-700 font-medium">
                      {attachedCustomer.points} pts · {attachedCustomer.orders} Orders
                    </span>
                    <button
                      onClick={() => setAttachedCustomer(null)}
                      className="text-[12px] text-slate-500 underline ml-1"
                    >
                      Reset to Customer Walking
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 flex-1">
                    <span className="px-2.5 py-1 rounded-[6px] bg-white border border-[#E5E7EB] text-[12px] font-medium text-slate-800">
                      Default: Customer Walking
                    </span>
                    <input
                      disabled={cartEmpty}
                      value={customerSearchQuery}
                      onChange={(e) => setCustomerSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && customerSearchQuery.trim().length >= 3) {
                          setAttachedCustomer({
                            name: "Kasun Perera",
                            maskedPhone: "077••••890",
                            orders: 6,
                            points: 840,
                          });
                          setCustomerSearchQuery("");
                        }
                      }}
                      placeholder={
                        cartEmpty
                          ? "LOCKED: Scan >= 1 item to unlock customer search (Scan 1 item first)"
                          : "[F2] Type 4+ digits & press Enter (Vanish Masking)..."
                      }
                      className="flex-1 min-w-[220px] h-8 px-2.5 text-[12px] bg-white border border-[#E5E7EB] rounded-[6px] disabled:bg-slate-100 disabled:text-slate-400"
                    />
                    {!cartEmpty && (
                      <button
                        onClick={() => {
                          setAttachedCustomer({
                            name: "Kasun Perera",
                            maskedPhone: "077••••890",
                            orders: 6,
                            points: 840,
                          });
                          setCustomerSearchQuery("");
                        }}
                        className="h-8 px-2.5 rounded-[6px] border border-[#E5E7EB] bg-white text-[12px] font-medium"
                      >
                        Attach Kasun
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      setCartItems([]);
                      if (attachedCustomer) {
                        setAbandonedLookups((n) => n + 1);
                        setAttachedCustomer(null);
                      }
                    }}
                    title="Test Cart-Empty Customer Search Lock"
                    className="h-8 px-2.5 rounded-[6px] border border-[#E5E7EB] bg-white text-[11px] text-slate-600"
                  >
                    {cartEmpty ? "Empty Cart (Locked)" : "Clear Cart (Test Lock)"}
                  </button>
                  {cartEmpty && (
                    <button
                      onClick={() =>
                        setCartItems([
                          { id: "L1", name: "Anchor Butter 200g", meta: "Batch B241 · Exp 07/12/2026", qty: 2, unit: "PCS", price: 850 },
                        ])
                      }
                      className="h-8 px-2.5 rounded-[6px] text-[11px] font-medium text-white"
                      style={{ backgroundColor: "var(--accent-primary)" }}
                    >
                      + Scan Sample Item
                    </button>
                  )}
                </div>
              </div>
            </div>

            {pinDeletePromptLine && (
              <div className="mx-3 mt-3 rounded-[8px] border border-red-200 bg-red-50/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px] text-red-900">
                <span>
                  <strong>Manager PIN Required:</strong> Cashiers can reduce qty to 1 freely, but deleting a scanned line completely requires Supervisor PIN or Remote Approval.
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setCartItems((prev) => prev.filter((x) => x.id !== pinDeletePromptLine));
                      setPinDeletePromptLine(null);
                    }}
                    className="h-8 px-3 rounded-[6px] bg-red-600 text-white text-[12px] font-medium"
                  >
                    Verify Manager PIN & Remove
                  </button>
                  <button onClick={() => setPinDeletePromptLine(null)} className="h-8 px-2.5 rounded-[6px] bg-white border border-red-200 text-[12px]">
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {stateMode === "warning" && (
              <div className="mx-3 mt-3 flex items-center gap-2 rounded-[8px] border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-[13px] text-amber-900">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" strokeWidth={1.5} />
                <span>Anchor Butter 200g: Low stock (3 left in HQ) · Batch B241 expires in 6 days (FEFO).</span>
              </div>
            )}

            <div className="p-3 overflow-x-auto">
              <table className="w-full text-[14px]">
                <thead>
                  <tr className="text-left text-[12px] text-slate-500 border-b border-[#E5E7EB]">
                    <th className="pb-2 font-medium">Item</th>
                    <th className="pb-2 text-right font-medium">Qty / Wt</th>
                    <th className="pb-2 text-right font-medium">Price</th>
                    <th className="pb-2 text-right font-medium">Total</th>
                    <th className="pb-2 text-right font-medium">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {cartItems.map((line) => (
                    <tr key={line.id}>
                      <td className="py-3">
                        <div className="font-medium text-slate-900">{line.name}</div>
                        <div className="text-[12px] text-slate-500">{line.meta}</div>
                      </td>
                      <td className="py-3 text-right">
                        {line.unit === "PCS" ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() =>
                                setCartItems((prev) =>
                                  prev.map((x) => (x.id === line.id ? { ...x, qty: Math.max(1, x.qty - 1) } : x)),
                                )
                              }
                              className="w-7 h-7 rounded-[6px] border border-[#E5E7EB] text-slate-700"
                            >
                              -
                            </button>
                            <span className={`w-6 text-center ${num}`}>{line.qty}</span>
                            <button
                              onClick={() =>
                                setCartItems((prev) =>
                                  prev.map((x) => (x.id === line.id ? { ...x, qty: x.qty + 1 } : x)),
                                )
                              }
                              className="w-7 h-7 rounded-[6px] border border-[#E5E7EB] text-slate-700"
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <span className={num}>{line.qty.toFixed(3)} {line.unit}</span>
                        )}
                      </td>
                      <td className={`py-3 text-right text-slate-600 ${num}`}>{line.price.toFixed(2)}</td>
                      <td className={`py-3 text-right font-semibold text-slate-900 ${num}`}>{(line.qty * line.price).toFixed(2)}</td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => setPinDeletePromptLine(line.id)}
                          title="Requires Manager PIN"
                          className="w-7 h-7 rounded-[6px] border border-[#E5E7EB] text-slate-400 hover:text-red-600 inline-flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {toggles.bottleReturnEnabled && !cartEmpty && (
                    <tr>
                      <td className="py-3">
                        <div className="font-medium text-amber-800">Empty Glass Bottle Return</div>
                        <div className="text-[12px] text-slate-500">Deposit Refund [F10] (Enabled in Settings)</div>
                      </td>
                      <td className={`py-3 text-right ${num}`}>-2</td>
                      <td className={`py-3 text-right ${num}`}>50.00</td>
                      <td className={`py-3 text-right font-semibold text-amber-800 ${num}`}>-100.00</td>
                      <td />
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-4 border-t border-[#E5E7EB] bg-[#F9FAFB] rounded-b-[12px] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[12px] text-slate-500">
                {toggles.vatRegistered ? "VAT ON" : "VAT OFF"} · {toggles.ssclRegistered ? "SSCL ON" : "SSCL OFF"} · Draft Cart (0 Invoice #s wasted until paid)
              </div>
              <div className={`text-[22px] font-semibold tracking-tight text-slate-900 ${num}`}>LKR {Math.max(0, subtotal).toFixed(2)}</div>
            </div>
            <div className="flex gap-2">
              <button className="h-11 px-3.5 rounded-[8px] border border-[#E5E7EB] bg-white text-[13px] font-medium text-slate-800 inline-flex items-center gap-1.5">
                <CreditCard className="w-4 h-4" strokeWidth={1.5} />
                <span>[F11] Card</span>
              </button>
              <button className="h-11 px-3.5 rounded-[8px] border border-[#E5E7EB] bg-white text-[13px] font-medium text-slate-800 inline-flex items-center gap-1.5">
                <QrCode className="w-4 h-4" strokeWidth={1.5} />
                <span>[F12] QR</span>
              </button>
              <button className="h-11 px-5 rounded-[8px] text-[14px] font-semibold text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
                [SPACE] Pay
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-3">
          {toggles.liveScaleEnabled && (
            <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-3.5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[8px] bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-center text-slate-600">
                  <Scale className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <div>
                  <div className="text-[12px] text-slate-500 flex items-center gap-1.5">
                    <span>RS232 Live Scale</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                    <span className="text-emerald-700 font-medium">Stable (0.001kg)</span>
                  </div>
                  <div className={`text-[20px] font-semibold text-slate-900 ${num}`}>1.425 kg</div>
                </div>
              </div>
              <div className="flex gap-1.5">
                <button className="h-9 px-3 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium text-slate-700">Zero</button>
                <button className="h-9 px-3 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium text-slate-700">Tare</button>
              </div>
            </div>
          )}

          {/* Bakery / Prep Batch Production Run */}
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-slate-700 inline-flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-slate-500" strokeWidth={1.5} />
                <span>Batch Production Run</span>
              </span>
              <span className="text-[11px] text-slate-500">Bakery / Prep Kitchen</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <span>20kg Flour + Yeast (2% Waste) &rarr; <strong>50 Roast Loaves</strong></span>
              <button
                onClick={() => setBatchProdDone(true)}
                className="h-8 px-3 rounded-[6px] border border-[#E5E7EB] text-[12px] font-medium"
              >
                {batchProdDone ? "50 Loaves Added" : "Record Batch"}
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-3.5">
            <div className="text-[12px] font-medium text-slate-500 mb-2">Fast-Pick Produce & Counter Items</div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { name: "Carrots 500g", price: 240 },
                { name: "Roast Bread", price: 170 },
                { name: "Eggs (10pk)", price: 520 },
                { name: "King Coconut", price: 150 },
                { name: "Milk 1L", price: 490 },
                { name: "Cloth Bag", price: 60 },
              ].map((g) => (
                <button
                  key={g.name}
                  onClick={() =>
                    setCartItems((prev) => [
                      ...prev,
                      { id: `FP-${Date.now()}`, name: g.name, meta: "Lowest Eligible Price Wins", qty: 1, unit: "PCS", price: g.price },
                    ])
                  }
                  className="h-11 rounded-[8px] border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-slate-100 text-[12px] font-medium text-slate-800 px-2"
                >
                  {g.name}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-3.5">
            <div className="grid grid-cols-4 gap-2">
              {["7", "8", "9", "QTY", "4", "5", "6", "DISC", "1", "2", "3", "PLU", "0", ".", "C", "ENTER"].map((k) => (
                <button
                  key={k}
                  className={`h-11 rounded-[8px] border text-[14px] font-semibold ${num}`}
                  style={
                    k === "ENTER"
                      ? { backgroundColor: "var(--accent-primary)", borderColor: "var(--accent-primary)", color: "#fff" }
                      : { backgroundColor: "#fff", borderColor: "#E5E7EB", color: "#0F172A" }
                  }
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 10: ENGINE 2 — SHOWROOM, 5-ATTRIBUTE MATRIX, PAINT TINT, GOLD & EMI
  // ============================================================================
  if (screenId === "engine-2-showroom") {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "trade", label: "Quote -> SO -> DN -> Invoice & Serials" },
            { id: "matrix5", label: "5-Attribute Dynamic Matrix (Auto/Apparel)" },
            { id: "paint", label: "Custom Paint / Counter Formulation" },
            { id: "jewelry", label: "Jewelry & Old Gold Buyback" },
            { id: "emi", label: "EMI / Hire-Purchase" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setShowroomTab(t.id as typeof showroomTab)}
              className="px-3.5 h-9 rounded-[6px] text-[13px] font-medium border"
              style={
                showroomTab === t.id
                  ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" }
                  : { backgroundColor: "#fff", borderColor: "#E5E7EB", color: "#475569" }
              }
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-4">
          {showroomTab === "trade" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {["1. Quote", "2. Sales Order", "3. Delivery Note", "4. Tax Invoice"].map((s, i) => (
                    <span
                      key={s}
                      className="px-3 py-1 rounded-[6px] text-[12px] font-medium border"
                      style={
                        i === 1
                          ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" }
                          : { backgroundColor: "#F9FAFB", borderColor: "#E5E7EB", color: "#64748B" }
                      }
                    >
                      {s}
                    </span>
                  ))}
                </div>
                <div className="text-[13px] text-slate-600">
                  Buyer: <strong className="text-slate-900">Silva Contractors Ltd</strong> · Tier: <span className="font-medium" style={{ color: "var(--accent-text)" }}>Trade Wholesale</span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-[14px]">
                  <thead>
                    <tr className="text-left text-[12px] text-slate-500 border-b border-[#E5E7EB]">
                      <th className="pb-2 font-medium">Product / Spec</th>
                      <th className="pb-2 font-medium">Serial / Formula / UOM</th>
                      <th className="pb-2 text-right font-medium">Ordered</th>
                      <th className="pb-2 text-right font-medium">Deliver Now</th>
                      <th className="pb-2 text-right font-medium">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    <tr
                      className="cursor-pointer hover:bg-[#F9FAFB]"
                      onClick={() =>
                        onOpenDrawer("Inverter A/C 12,000 BTU", "Serial Selected", [
                          { label: "Serial / IMEI", value: "SN-INV-9948210 (Captured at Sale)" },
                          { label: "Warranty", value: "24 Months (Until 01/12/2028)" },
                          { label: "Installation Handoff", value: "Engine 5 Job Card Ready" },
                        ])
                      }
                    >
                      <td className="py-3 font-medium text-slate-900">Inverter A/C 12,000 BTU</td>
                      <td className={`py-3 text-[13px] text-slate-600 ${num}`}>SN-INV-9948210 · 24m Warranty</td>
                      <td className={`py-3 text-right ${num}`}>1 PCS</td>
                      <td className={`py-3 text-right ${num}`}>1 PCS</td>
                      <td className={`py-3 text-right font-semibold ${num}`}>185,000.00</td>
                    </tr>
                    <tr>
                      <td className="py-3 font-medium text-slate-900">2.5mm Copper Cable (Cut)</td>
                      <td className={`py-3 text-[13px] text-slate-600 ${num}`}>Continuous 0.001m · Reel Stock: 420.000m</td>
                      <td className={`py-3 text-right ${num}`}>100.000 m</td>
                      <td className={`py-3 text-right ${num}`}>60.000 m (40m Backorder)</td>
                      <td className={`py-3 text-right font-semibold ${num}`}>21,000.00</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E5E7EB]">
                <button className="h-10 px-3.5 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium text-slate-700 inline-flex items-center gap-1.5">
                  <Wrench className="w-4 h-4" strokeWidth={1.5} />
                  <span>Schedule Install Job Card</span>
                </button>
                <div className="flex gap-2">
                  <button className="h-10 px-4 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium text-slate-700">
                    Driver Delivery Slip (Hide Prices)
                  </button>
                  <button className="h-10 px-4 rounded-[8px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
                    Invoice Delivered & Collect
                  </button>
                </div>
              </div>
            </>
          )}

          {showroomTab === "matrix5" && (
            <div className="space-y-3">
              <div className="text-[15px] font-semibold text-slate-900">
                1 to 5+ Dynamic Variant Attribute Matrix
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[13px]">
                {[
                  { k: "1. Make", v: "Toyota" },
                  { k: "2. Model", v: "Axio NKE165" },
                  { k: "3. Year", v: "2015–2019" },
                  { k: "4. Side", v: "Front Left (LH)" },
                  { k: "5. Grade", v: "Genuine OEM" },
                ].map((attr) => (
                  <div key={attr.k} className="p-2.5 rounded-[8px] border border-[#E5E7EB] bg-[#F9FAFB]">
                    <div className="text-[11px] text-slate-500">{attr.k}</div>
                    <div className="font-semibold text-slate-900 mt-0.5">{attr.v}</div>
                  </div>
                ))}
              </div>
              <div className="p-3.5 rounded-[8px] border border-[#E5E7EB] flex flex-wrap justify-between items-center gap-2 text-[14px]">
                <span><strong>Resolved Child SKU:</strong> <code>BRK-TY-NKE165-FL-OEM</code> · Front Brake Pad Set · HQ Stock: 6 Sets</span>
                <span className={`font-semibold ${num}`}>LKR 18,500.00</span>
              </div>
            </div>
          )}

          {showroomTab === "paint" && (
            <div className="space-y-3 text-[14px]">
              <div className="text-[15px] font-semibold text-slate-900">Custom Paint / Perfume / Feed Counter Formulation</div>
              <div className="p-3.5 rounded-[8px] border border-[#E5E7EB] bg-[#F9FAFB] space-y-1.5 text-[13px]">
                <div className="font-medium text-slate-900">Shade #2419 — Ivory Mist WeatherShield 4L</div>
                <div>Auto-Deducts: <strong>1× Base White W1 Can (4L)</strong> + <strong>18.5 ml Ochre Y04</strong> + <strong>6.0 ml Umber B12</strong></div>
                <div className="text-slate-500">Formula saved to Customer Order History for 1-click future remixing.</div>
              </div>
              <button className="h-9 px-4 rounded-[8px] text-[13px] font-medium text-white inline-flex items-center gap-1.5" style={{ backgroundColor: "var(--accent-primary)" }}>
                <Printer className="w-4 h-4" strokeWidth={1.5} />
                <span>Deduct Base + Tints & Print Can Lid Formula Sticker</span>
              </button>
            </div>
          )}

          {showroomTab === "jewelry" && (
            <div className="space-y-3 text-[14px]">
              <div className="text-[15px] font-semibold text-slate-900">Jewelry Purity, Weight & Old Gold Buyback</div>
              <div className="p-3.5 rounded-[8px] border border-[#E5E7EB] flex justify-between">
                <span>22K Gold Necklace · Gross 16.400g · Net 15.800g · Making Charge 18,000</span>
                <span className={`font-semibold ${num}`}>412,000.00</span>
              </div>
              <div className="p-3.5 rounded-[8px] border border-amber-200 bg-amber-50/70 flex justify-between text-amber-900">
                <span>Old Gold Exchange / Buyback (22K · 6.200g Trade-In Credit)</span>
                <span className={`font-semibold ${num}`}>-142,600.00</span>
              </div>
            </div>
          )}

          {showroomTab === "emi" && (
            <div className="space-y-3 text-[14px]">
              <div className="text-[15px] font-semibold text-slate-900">EMI / Hire-Purchase Schedule · Inverter A/C (185,000.00)</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-[8px] border border-[#E5E7EB]"><div className="text-[12px] text-slate-500">Down Payment</div><div className={`font-semibold mt-0.5 ${num}`}>45,000.00</div></div>
                <div className="p-3.5 rounded-[8px] border border-[#E5E7EB]"><div className="text-[12px] text-slate-500">Financed Balance</div><div className={`font-semibold mt-0.5 ${num}`}>140,000.00</div></div>
                <div className="p-3.5 rounded-[8px] border border-[#E5E7EB]"><div className="text-[12px] text-slate-500">12 Monthly Installments</div><div className={`font-semibold mt-0.5 ${num}`}>12,833.33 / mo</div></div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 11: ENGINE 3 — HOSPITALITY FLOOR MAP & KOT
  // ============================================================================
  if (screenId === "engine-3-fnb") {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "dine", label: "Dine-In Floor Map" },
            { id: "takeaway", label: "Counter / Takeaway" },
            { id: "delivery", label: "Delivery Channels (Uber / PickMe)" },
            { id: "catering", label: "Banquet Catering" },
          ].map((c) => (
            <button
              key={c.id}
              onClick={() => setFnbChannel(c.id as typeof fnbChannel)}
              className="px-3.5 h-9 rounded-[6px] text-[13px] font-medium border"
              style={
                fnbChannel === c.id
                  ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" }
                  : { backgroundColor: "#fff", borderColor: "#E5E7EB", color: "#475569" }
              }
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-[12px] p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="text-[14px] font-semibold text-slate-900">
                {fnbChannel === "dine" ? "Main Dining Hall · 8 Tables" : fnbChannel === "takeaway" ? "Express Token Queue" : fnbChannel === "delivery" ? "Inbound Delivery Channels" : "Banquet & Event Menu Builder"}
              </div>
              <Utensils className="w-4 h-4 text-slate-400" strokeWidth={1.5} />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { name: "T-01", state: "Vacant", bill: "—", style: "border-[#E5E7EB] bg-white" },
                { name: "T-02", state: "KOT Sent (18m)", bill: "4,850", style: "border-emerald-300 bg-emerald-50/40" },
                { name: "T-03", state: "Ordering", bill: "1,200", style: "border-blue-300 bg-blue-50/40" },
                { name: "T-04", state: "Bill Printed", bill: "9,400", style: "border-amber-300 bg-amber-50/40" },
                { name: "T-05", state: "Vacant", bill: "—", style: "border-[#E5E7EB] bg-white" },
                { name: "T-06", state: "KOT Sent (6m)", bill: "3,100", style: "border-emerald-300 bg-emerald-50/40" },
                { name: "Bar-1", state: "Ordering", bill: "2,400", style: "border-blue-300 bg-blue-50/40" },
                { name: "Villa-02", state: "Room Folio", bill: "6,200", style: "border-[#E5E7EB] bg-[#F9FAFB]" },
              ].map((t) => (
                <div key={t.name} className={`p-3 rounded-[10px] border ${t.style} cursor-pointer`}>
                  <div className="font-semibold text-slate-900 text-[14px]">{t.name}</div>
                  <div className="text-[12px] text-slate-600 mt-0.5">{t.state}</div>
                  <div className={`text-[13px] font-semibold text-slate-900 mt-1.5 ${num}`}>{t.bill}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-[12px] p-4 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2 mb-2.5">
                <span className="text-[14px] font-semibold text-slate-900">Table T-02 · 3 Guests</span>
                <span className="text-[12px] text-slate-500">Post-KOT Void = Manager PIN</span>
              </div>
              <div className="space-y-2.5 text-[14px]">
                <div className="flex justify-between">
                  <div>
                    <div className="font-medium">2× Chicken Burger <span className="text-[12px] text-emerald-700">[Kitchen KOT]</span></div>
                    <div className="text-[12px] text-slate-500">Extra cheese, no chili (Recipe BOM Deducted)</div>
                  </div>
                  <span className={num}>3,200.00</span>
                </div>
                <div className="flex justify-between">
                  <div>
                    <div className="font-medium">2× Iced Latte <span className="text-[12px] text-slate-500">[Bar Pending]</span></div>
                    <div className="text-[12px] text-slate-500">Less sugar</div>
                  </div>
                  <span className={num}>1,650.00</span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[#E5E7EB]">
              <button className="h-10 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium text-slate-700">Split Bill</button>
              <button className="h-10 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium text-slate-700">Charge Room Folio</button>
              <button className="h-10 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium text-slate-800">Send Bar KOT</button>
              <button className="h-10 rounded-[8px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
                Settle 4,850.00
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 12: ENGINE 4 — BOOKING CALENDAR, 15M HOLD & LATE-RETURN WAIVER
  // ============================================================================
  if (screenId === "engine-4-booking") {
    return (
      <div className="space-y-3">
        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
            <div className="flex items-center gap-2 text-[15px] font-semibold text-slate-900">
              <Calendar className="w-4 h-4 text-slate-500" strokeWidth={1.5} />
              <span>Resource Calendar, 15m Provisional Hold & Held Deposits</span>
            </div>
            <div className="flex gap-2">
              <span className="h-9 px-3 rounded-[6px] border border-amber-200 bg-amber-50 text-[12px] inline-flex items-center text-amber-800 font-medium">
                Booking Hold: 14m 12s left
              </span>
              <button className="h-9 px-3.5 rounded-[6px] text-[13px] font-medium text-white inline-flex items-center gap-1" style={{ backgroundColor: "var(--accent-primary)" }}>
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span>New Booking (Force-Overbook = PIN)</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-slate-500 border-b border-[#E5E7EB]">
                  <th className="py-2 pr-3 font-medium">Resource</th>
                  <th className="py-2 px-2 font-medium">01 Dec</th>
                  <th className="py-2 px-2 font-medium">02 Dec</th>
                  <th className="py-2 px-2 font-medium">03 Dec</th>
                  <th className="py-2 px-2 font-medium">04 Dec</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                <tr>
                  <td className="py-3 pr-3 font-medium text-slate-900">Villa 01 — Ocean Suite</td>
                  <td colSpan={3} className="py-2 px-2">
                    <div
                      onClick={() =>
                        onOpenDrawer("Guest Folio — Villa 01", "Registered Customer Mandatory", [
                          { label: "Guest", value: "Kasun Perera (NIC Verified)" },
                          { label: "Room (3 Nights)", value: "LKR 90,000.00" },
                          { label: "Held Security Deposit (Liability)", value: "- LKR 25,000.00" },
                          { label: "Damage Deduction Rule", value: "Requires Manager PIN + Photo Evidence" },
                          { label: "Balance Due", value: "LKR 65,000.00" },
                        ])
                      }
                      className="p-2.5 rounded-[6px] cursor-pointer font-medium"
                      style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-text)" }}
                    >
                      Checked-In: Kasun Perera (Deposit Held: 25,000 · Click for Folio)
                    </div>
                  </td>
                  <td className="py-2 px-2 text-slate-400">Available (+30m Housekeeping Buffer)</td>
                </tr>
                <tr>
                  <td className="py-3 pr-3 font-medium text-slate-900">Gaming PC-04</td>
                  <td colSpan={4} className="py-2 px-2">
                    <div className="flex items-center justify-between p-2.5 rounded-[6px] bg-emerald-50 border border-emerald-200 text-emerald-800">
                      <span className={`inline-flex items-center gap-1.5 ${num}`}>
                        <Timer className="w-4 h-4" strokeWidth={1.5} />
                        Live Timer: 01h 18m · +2× Drinks
                      </span>
                      <button className="px-3 py-1 rounded-[6px] bg-white border border-emerald-300 text-[12px] font-medium">Stop & Settle</button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Rental Late-Return Waiver Window */}
        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 flex flex-wrap items-center justify-between gap-3 text-[13px]">
          <div className="space-y-1">
            <div className="font-semibold text-slate-900">Rental Check-In & Late Return Waiver Window (TASK-2.2.4 · Van WP-CAA-1234)</div>
            <div className="text-slate-600">
              Within <strong>&le; 6 Hours</strong>: Cashier can Waive or Charge · Beyond <strong>&gt; 6 Hours</strong>: System auto-charges mandatory extra day/tier.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={lateHours}
              onChange={(e) => {
                setLateHours(Number(e.target.value));
                setLateWaived(false);
              }}
              className="h-9 px-3 rounded-[6px] border border-[#E5E7EB] bg-white font-medium"
            >
              <option value={4}>4 Hours Late (&le; 6h Waiver Window)</option>
              <option value={8}>8 Hours Late (&gt; 6h Mandatory Charge)</option>
            </select>
            {lateHours <= 6 ? (
              <button
                onClick={() => setLateWaived(true)}
                className="h-9 px-3.5 rounded-[6px] border border-[#E5E7EB] font-medium"
              >
                {lateWaived ? "Late Fee Waived (Logged)" : "Waive Late Fee (Cashier Allowed)"}
              </button>
            ) : (
              <span className="px-3 py-1.5 rounded-[6px] bg-red-50 border border-red-200 text-red-700 font-medium">
                Auto-Charged +1 Extra Day (Waiver Locked &gt; 6h)
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 13: ENGINE 5 — JOB CARDS
  // ============================================================================
  if (screenId === "engine-5-jobcards") {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[15px] font-semibold text-slate-900">Job Cards Pipeline · Express Stage Skip Enabled</div>
          <button className="h-9 px-4 rounded-[8px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
            + New Job Intake
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { col: "Intake (2)", cards: [{ id: "JC-401", title: "WP-CAB-8821 · Brake Noise", sub: "Skip to Ready enabled", tag: "Auto Repair" }] },
            { col: "Awaiting Approval (1)", cards: [{ id: "JC-398", title: "iPhone 15 Pro · Screen", sub: "Scope +18,000 approval pending", tag: "Tech Lab" }] },
            { col: "In Progress (2)", cards: [{ id: "JC-395", title: "Wedding Suit · Alteration", sub: "Tag #2 of 2 · Tailor: Ravi", tag: "Tailoring" }] },
            { col: "Ready for Pickup (2)", cards: [{ id: "JC-390", title: "SUV Full Wash & Wax", sub: "Express Skip · Ready alert sent", tag: "Car Wash" }] },
          ].map((col) => (
            <div key={col.col} className="bg-[#F9FAFB] border border-[#E5E7EB] rounded-[12px] p-3 space-y-2.5">
              <div className="text-[13px] font-semibold text-slate-700">{col.col}</div>
              {col.cards.map((c) => (
                <div
                  key={c.id}
                  onClick={() =>
                    onOpenDrawer(`${c.id} · ${c.title}`, c.tag, [
                      { label: "Customer", value: "Kasun Perera · 077••••890" },
                      { label: "Labor (2.0 hrs)", value: "LKR 6,000.00" },
                      { label: "Parts Consumed", value: "LKR 14,500.00" },
                      { label: "Customer Scope Approval", value: "Non-Guessable Link Sent" },
                    ])
                  }
                  className="bg-white border border-[#E5E7EB] rounded-[10px] p-3.5 cursor-pointer hover:border-slate-300 space-y-1.5"
                >
                  <div className="flex justify-between text-[12px]">
                    <span className={`font-semibold ${num}`} style={{ color: "var(--accent-text)" }}>{c.id}</span>
                    <span className="text-slate-500">{c.tag}</span>
                  </div>
                  <div className="text-[14px] font-medium text-slate-900">{c.title}</div>
                  <div className="text-[12px] text-slate-500">{c.sub}</div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 14: ENGINE 6 — CLINICAL
  // ============================================================================
  if (screenId === "engine-6-clinical") {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "reception", label: "Reception & Billing (Privacy Filtered)" },
            { id: "doctor", label: "Doctor / Dental Desk (Clinical Role)" },
            { id: "lab", label: "Diagnostic Lab & Specimen Desk" },
          ].map((v) => (
            <button
              key={v.id}
              onClick={() => setClinicView(v.id as typeof clinicView)}
              className="px-3.5 h-9 rounded-[6px] text-[13px] font-medium border"
              style={
                clinicView === v.id
                  ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" }
                  : { backgroundColor: "#fff", borderColor: "#E5E7EB", color: "#475569" }
              }
            >
              {v.label}
            </button>
          ))}
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
          {clinicView === "reception" && (
            <>
              <div className="flex justify-between items-center">
                <div className="text-[15px] font-semibold text-slate-900">Active Token Queue · Dr. Silva</div>
                <button className="h-9 px-3.5 rounded-[8px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
                  + Issue Token #15
                </button>
              </div>
              <div className="flex items-center gap-2 rounded-[8px] border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-[13px] text-slate-600">
                <Lock className="w-4 h-4 text-slate-500" strokeWidth={1.5} />
                <span>Clinical Privacy Active: Doctor notes and lab results are hidden from Reception/Cashier roles.</span>
              </div>
              <div className="divide-y divide-[#E5E7EB] text-[14px]">
                <div className="py-3 flex justify-between items-center">
                  <span><strong className={num}>#12</strong> Dilani Fernando · Ready for Pharmacy/Fee Checkout</span>
                  <button className="h-9 px-3.5 rounded-[6px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
                    Bill 3,450.00
                  </button>
                </div>
                <div className="py-3 flex justify-between items-center">
                  <span><strong className={num}>#13</strong> Kasun Perera · In Consultation Room 1</span>
                  <span className="text-[12px] px-2.5 py-0.5 rounded-[6px] bg-emerald-50 text-emerald-700 font-medium">In Room</span>
                </div>
              </div>
            </>
          )}
          {clinicView === "doctor" && (
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <div className="text-[15px] font-semibold text-slate-900">Token #13 · Kasun Perera (34Y / M)</div>
                <span className="px-3 py-1 rounded-[6px] bg-red-50 border border-red-200 text-red-700 text-[12px] font-medium inline-flex items-center gap-1">
                  <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
                  Allergy: Penicillin
                </span>
              </div>
              <textarea rows={2} defaultValue="Private Clinical Note: Mild fever x 2 days, vitals BP 120/80." className="w-full p-3 text-[14px] border border-[#E5E7EB] rounded-[8px]" />
              <div className="p-3.5 rounded-[8px] border border-[#E5E7EB] bg-[#F9FAFB] text-[13px] flex justify-between">
                <span><strong>Rx:</strong> Paracetamol 500mg · 1-0-1 × 5 Days (10 Tabs · FEFO Batch Stock: 420)</span>
                <span className="font-medium" style={{ color: "var(--accent-text)" }}>Print A5 Rx</span>
              </div>
            </div>
          )}
          {clinicView === "lab" && (
            <div className="p-4 rounded-[10px] border border-[#E5E7EB] flex flex-wrap justify-between items-center gap-2 text-[14px]">
              <div>
                <div className="font-medium">Specimen <span className={num}>LAB-01/12/2026-08</span> · FBC + Lipid Profile</div>
                <div className="text-[12px] text-slate-500">Testing complete · Pathologist 6-Digit PIN required to release PDF</div>
              </div>
              <div className="flex gap-2">
                <button className="h-9 px-3.5 rounded-[6px] border border-[#E5E7EB] text-[13px]">Print Tube Barcode</button>
                <button className="h-9 px-3.5 rounded-[6px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
                  Verify PIN & Release
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 15: ENGINE 7 — MEMBERSHIPS & RETAINERS
  // ============================================================================
  if (screenId === "engine-7-members") {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
          <div className="text-[15px] font-semibold text-slate-900">Rapid Member / Student Card Scan</div>
          <input placeholder="Tap RFID badge or scan Member/Student Barcode..." className="w-full h-11 px-3.5 text-[14px] border border-[#E5E7EB] rounded-[8px]" />
          <div className="p-3.5 rounded-[10px] border border-emerald-200 bg-emerald-50/60 flex justify-between items-center">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5" strokeWidth={1.5} />
              <div>
                <div className="text-[14px] font-semibold text-emerald-900">ACTIVE — Kavindu Mendis (#STU-204)</div>
                <div className="text-[13px] text-emerald-800">A/L Physics Batch · Paid through 31/12/2026</div>
              </div>
            </div>
            <span className="text-[12px] font-medium text-emerald-700">Checked In</span>
          </div>
          <div className="p-3.5 rounded-[10px] border border-red-200 bg-red-50/60 flex justify-between items-center">
            <div className="flex items-start gap-2.5">
              <XCircle className="w-4 h-4 text-red-700 mt-0.5" strokeWidth={1.5} />
              <div>
                <div className="text-[14px] font-semibold text-red-900">OVERDUE — Oshan Silva (#GYM-089)</div>
                <div className="text-[13px] text-red-800">Monthly Gym Pass due: LKR 4,500.00</div>
              </div>
            </div>
            <button className="h-9 px-3.5 rounded-[6px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
              Collect Fee
            </button>
          </div>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
          <div className="text-[15px] font-semibold text-slate-900">Recurring Retainers & Property Leases</div>
          <div className="divide-y divide-[#E5E7EB] text-[14px]">
            <div className="py-3 flex justify-between">
              <span><strong>Apex Law Retainer</strong> · Trust Retainer Liability</span>
              <span className={`font-semibold ${num}`}>LKR 75,000 · Paid</span>
            </div>
            <div className="py-3 flex justify-between">
              <span><strong>Unit 4B Lease</strong> · Security Bond Held: 150,000</span>
              <span className={`font-semibold text-amber-700 ${num}`}>LKR 85,000 · Due</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 16: MULTI-TENDER CHECKOUT, 3-ORDER CREDIT GATE & PRIVACY-SAFE RECEIPT
  // ============================================================================
  if (screenId === "modal-checkout") {
    const billTotal = 4500;
    const uberRate = Number(toggles.channels.find((c) => c.id === "uber")?.rate || 10) / 100;
    const pickmeRate = Number(toggles.channels.find((c) => c.id === "pickme")?.rate || 12) / 100;
    const channelRate = tenderMode === "uber" ? uberRate : tenderMode === "pickme" ? pickmeRate : 0;
    const commission = billTotal * channelRate;
    const netPayout = billTotal - commission;

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-[12px] p-5 space-y-4">
          <div className="flex justify-between items-center border-b border-[#E5E7EB] pb-3">
            <div>
              <div className="text-[16px] font-semibold text-slate-900">Multi-Tender Split, Channels, 3-Order Credit & Vouchers</div>
              <div className="text-[13px] text-slate-500">Customer Bill Price Unchanged · Remaining Balance: <span className={`font-semibold text-emerald-700 ${num}`}>0.00</span></div>
            </div>
            <div className={`text-[22px] font-semibold text-slate-900 ${num}`}>LKR 4,500.00</div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {[
              { label: "Cash + Foreign FX", mode: "split" as const },
              { label: `Uber (${(uberRate * 100).toFixed(0)}%)`, mode: "uber" as const },
              { label: `PickMe (${(pickmeRate * 100).toFixed(0)}%)`, mode: "pickme" as const },
              { label: "Credit Account", mode: "credit" as const },
              { label: "Gift Voucher", mode: "voucher" as const },
            ].map((m) => (
              <button
                key={m.label}
                onClick={() => setTenderMode(m.mode)}
                className="h-10 rounded-[8px] border text-[12px] font-medium px-2"
                style={
                  tenderMode === m.mode
                    ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" }
                    : { backgroundColor: "#fff", borderColor: "#E5E7EB", color: "#334155" }
                }
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="p-3.5 rounded-[8px] bg-[#F9FAFB] border border-[#E5E7EB] space-y-2 text-[13px]">
            {tenderMode === "split" && (
              <>
                <div className="flex justify-between"><span>USD Foreign Cash ($10.00 @ Locked Rate {toggles.usdFxRate})</span><span className={num}>3,000.00</span></div>
                <div className="flex justify-between"><span>Card EDC (MDR {toggles.cardMdrPercent}% posted to Card Clearing)</span><span className={num}>1,500.00</span></div>
                <div className="flex justify-between text-slate-500"><span>Change Returned in Base Currency (Finance Act)</span><span className={num}>LKR 0.00</span></div>
              </>
            )}
            {(tenderMode === "uber" || tenderMode === "pickme") && (
              <>
                <div className="flex justify-between"><span>Channel Selected</span><span className="font-medium">{tenderMode === "uber" ? "Uber" : "PickMe"}</span></div>
                <div className="flex justify-between"><span>Provider-Paid Amount</span><span className={num}>LKR 4,500.00</span></div>
                <div className="flex justify-between text-amber-800"><span>Commission Expense ({(channelRate * 100).toFixed(1)}%)</span><span className={num}>- LKR {commission.toFixed(2)}</span></div>
                <div className="flex justify-between font-semibold text-slate-900 pt-1 border-t border-[#E5E7EB]"><span>Estimated Net Payout</span><span className={num}>LKR {netPayout.toFixed(2)}</span></div>
              </>
            )}
            {tenderMode === "credit" && (
              <div className="space-y-1.5">
                {!toggles.creditSalesEnabled ? (
                  <div className="text-red-700 font-medium">Credit Sales Switched OFF by Owner in Settings.</div>
                ) : (
                  <>
                    <div className="flex justify-between"><span>Customer</span><span className="font-medium">Kasun Perera (6 Completed Orders &ge; {toggles.creditMinCompletedOrders} Gate)</span></div>
                    <div className="flex justify-between"><span>New Credit Posted</span><span className={num}>LKR 4,500.00</span></div>
                    <div className="flex justify-between font-semibold"><span>Updated Total Credit Balance (Prints on Receipt)</span><span className={num}>LKR 19,000.00</span></div>
                    <div className="text-[12px] text-slate-500">Privacy Rule: Customer Credit Limit (50,000) is NEVER printed on the receipt.</div>
                  </>
                )}
              </div>
            )}
            {tenderMode === "voucher" && (
              <div className="space-y-1.5">
                <div className="flex justify-between"><span>Voucher Code <strong>GV-2026-9900</strong> (Expires in 18 days)</span><span className={num}>Available: LKR 6,000.00</span></div>
                <div className="flex justify-between"><span>Deducted Today</span><span className={num}>LKR 4,500.00</span></div>
                <div className="flex justify-between text-emerald-700 font-semibold"><span>Partial Carryover Remaining Balance</span><span className={num}>LKR 1,500.00</span></div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 justify-end">
            <button className="h-10 px-4 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium">Send Optional E-Receipt</button>
            <button className="h-10 px-5 rounded-[8px] text-[13px] font-medium text-white inline-flex items-center gap-1.5" style={{ backgroundColor: "var(--accent-primary)" }}>
              <Printer className="w-4 h-4" strokeWidth={1.5} />
              <span>Complete & Print 80mm</span>
            </button>
          </div>
        </div>

        {/* Privacy-Safe 80mm Consumer Receipt Preview (TASK-1.1.2, 2.1.1, 2.1.2, 3.3.1, 4.1.1) */}
        <div className="lg:col-span-5 bg-[#F9FAFB] border border-[#E5E7EB] rounded-[12px] p-4 flex justify-center">
          <div className={`w-[295px] bg-white border border-[#E5E7EB] p-4 text-[12px] text-slate-800 space-y-1.5 ${num}`}>
            <div className="text-center font-bold text-[14px]">UK SUPER</div>
            <div className="text-center text-[11px] text-slate-500">128 Galle Rd, Colombo 03 · Main Helpline: 011-2448800</div>
            <div className="text-center text-[10px] text-emerald-700 bg-emerald-50 rounded px-1.5 py-0.5">
              Consumer Privacy: TIN, BRN & Manager Phone Hidden
            </div>
            <div className="border-t border-dashed border-slate-300 my-2" />
            <div className="flex justify-between text-[11px]">
              <span>Inv: INV-01/12/2026-142</span>
              <span>{tenderMode === "credit" ? "Kasun Perera" : "Customer Walking"}</span>
            </div>
            <div className="border-t border-dashed border-slate-300 my-2" />
            <div className="flex justify-between"><span>2× Anchor Butter</span><span>1,700.00</span></div>
            <div className="flex justify-between"><span>1.425kg Onions</span><span>598.50</span></div>
            <div className="flex justify-between"><span>2× Coffee Pack</span><span>2,201.50</span></div>
            <div className="border-t border-dashed border-slate-300 my-2" />
            <div className="flex justify-between font-bold text-[13px]"><span>TOTAL</span><span>4,500.00</span></div>
            <div className="flex justify-between text-[11px] text-emerald-700"><span>You Saved Today</span><span>240.00</span></div>
            {tenderMode === "credit" && (
              <div className="flex justify-between text-[11px] font-medium pt-1">
                <span>Updated Credit Balance</span>
                <span>19,000.00</span>
              </div>
            )}
            <div className="border-t border-dashed border-slate-300 my-2" />
            <div className="text-center text-[11px] text-slate-500">stackies.app/inv-261201-142-k7m</div>
            <div className="text-center text-[11px] text-slate-500">Powered by Stackies</div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 17: BLIND SHIFT CASH COUNT
  // ============================================================================
  if (screenId === "modal-shift") {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 max-w-[680px] mx-auto space-y-4">
        <div className="flex justify-between items-center border-b border-[#E5E7EB] pb-3">
          <div>
            <div className="text-[16px] font-semibold text-slate-900">Shift Close — Mandatory Blind Cash Count</div>
            <div className="text-[13px] text-slate-500">Register 01 · Expected drawer cash remains hidden until submit</div>
          </div>
          <span className="px-2.5 py-1 rounded-[6px] bg-amber-50 border border-amber-200 text-amber-800 text-[12px] font-medium">Blind Count Active</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[14px]">
          {[{ note: "5,000", count: 8 }, { note: "1,000", count: 14 }, { note: "500", count: 6 }, { note: "100", count: 15 }, { note: "50", count: 4 }, { note: "Coins", count: 350 }].map((d) => (
            <div key={d.note} className="p-2.5 rounded-[8px] border border-[#E5E7EB] flex items-center justify-between">
              <span className={`font-medium ${num}`}>{d.note}</span>
              <input defaultValue={d.count} className={`w-16 h-9 px-2 text-right border border-[#E5E7EB] rounded-[6px] ${num}`} />
            </div>
          ))}
        </div>

        <div className="p-3.5 rounded-[8px] bg-[#F9FAFB] border border-[#E5E7EB] flex justify-between items-center">
          <span className="text-[14px] font-medium text-slate-700">Physical Count Total</span>
          <span className={`text-[19px] font-semibold text-slate-900 ${num}`}>LKR 59,050.00</span>
        </div>

        <div className="flex justify-end gap-2">
          <button className="h-10 px-4 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium">Safe Cash Drop</button>
          <button className="h-10 px-4 rounded-[8px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
            Submit Blind Count & Reveal Z-Report
          </button>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 18: ANTI-FRAUD RETURNS
  // ============================================================================
  if (screenId === "modal-returns") {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 max-w-[740px] mx-auto space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-2 border-b border-[#E5E7EB] pb-3">
          <div className="text-[16px] font-semibold text-slate-900">Anti-Fraud Sales Return & Contra Credit Note</div>
          <span className="px-2.5 py-1 rounded-[6px] bg-red-50 border border-red-200 text-red-700 text-[12px] font-medium inline-flex items-center gap-1">
            <ShieldAlert className="w-4 h-4" strokeWidth={1.5} />
            Manager 6-Digit PIN or Remote Approval Required
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <input defaultValue="INV-01/12/2026-142" placeholder="Scan receipt barcode or type Invoice #..." className="flex-1 h-10 px-3.5 border border-[#E5E7EB] rounded-[8px] text-[14px]" />
          <button className="h-10 px-4 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium">No Receipt (Manager + ID)</button>
        </div>
        <div className="p-3.5 rounded-[10px] border border-[#E5E7EB] flex flex-wrap justify-between items-center gap-3 text-[14px]">
          <div>
            <div className="font-medium text-slate-900">1× Anchor Butter 200g (Paid: 850.00)</div>
            <div className="text-[12px] text-slate-500">Original Qty: 2 · Remaining Returnable: 2 · Immutable Original Bill Preserved</div>
          </div>
          <select className="h-9 px-3 border border-[#E5E7EB] rounded-[6px] text-[13px] bg-white">
            <option>Condition: Good / Resellable (Shelf Stock)</option>
            <option>Condition: Damaged / Expired (Quarantine)</option>
          </select>
        </div>
        <div className="flex justify-end gap-2">
          <button className="h-10 px-4 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium">Issue Store Credit</button>
          <button className="h-10 px-4 rounded-[8px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
            Authorize Cash Refund (PIN)
          </button>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 19: SAVED PROFILES, STAFF QR, [F7] LOCK & REMOTE MOBILE APPROVAL
  // ============================================================================
  if (screenId === "modal-pin") {
    const isWeakPin = ["123456", "000000", "111111"].includes(pinDigits);

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "supervisor", label: "Supervisor PIN + Remote Mobile Approval (1.3.4)" },
            { id: "profiles", label: "Saved-Profile Tiles + Staff QR Switch (1.3.2)" },
            { id: "lock", label: "[F7] Minimalist Privacy Lock Screen (1.3.3)" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setPinSubTab(t.id as typeof pinSubTab)}
              className="px-3.5 h-9 rounded-[6px] text-[13px] font-medium border"
              style={
                pinSubTab === t.id
                  ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" }
                  : { backgroundColor: "#fff", borderColor: "#E5E7EB", color: "#475569" }
              }
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="bg-[#F9FAFB] border border-[#E5E7EB] rounded-[12px] p-6 flex items-center justify-center min-h-[450px]">
          {pinSubTab === "supervisor" && (
            <div className="w-full max-w-[440px] bg-white border border-[#E5E7EB] rounded-[12px] p-6 space-y-4">
              <div className="text-center space-y-1">
                <div className="text-[16px] font-semibold text-slate-900">Supervisor Override — Below Minimum Price</div>
                <div className="text-[12px] text-slate-500">
                  Supplier cost remains strictly hidden from cashier · Govt MRP overrides are permanently blocked.
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 justify-center">
                {["Damaged Pack", "Expiring Clearance", "Manager Promo", "Wrong Scan"].map((chip, idx) => (
                  <span
                    key={chip}
                    className={`px-2.5 py-1 rounded-[6px] border text-[12px] cursor-pointer ${
                      idx === 1 ? "border-slate-900 bg-slate-900 text-white" : "border-[#E5E7EB] text-slate-600"
                    }`}
                  >
                    {chip}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 text-[12px]">
                <div className="p-2.5 rounded-[8px] border border-slate-900 bg-[#F9FAFB]">
                  <div className="font-semibold text-slate-900">Nimal Kasun</div>
                  <div className="text-slate-500">Primary Owner · Enter PIN/QR</div>
                </div>
                <div className="p-2.5 rounded-[8px] border border-[#E5E7EB]">
                  <div className="font-semibold text-slate-900">Ruwan Perera</div>
                  <div className="text-slate-500">Branch Manager · HQ</div>
                </div>
              </div>

              <div className={`text-[22px] text-center tracking-[0.4em] font-semibold py-2 rounded-[8px] bg-[#F9FAFB] border border-[#E5E7EB] ${num}`}>
                {pinDigits.padEnd(6, "○").replace(/[0-9]/g, "●")}
              </div>
              {isWeakPin && (
                <div className="text-[12px] text-red-600 text-center">
                  Top-100 weak PIN ({pinDigits}) rejected by security policy.
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9", "Clear", "0", "Del"].map((d) => (
                  <button
                    key={d}
                    onClick={() => {
                      if (d === "Clear") setPinDigits("");
                      else if (d === "Del") setPinDigits((p) => p.slice(0, -1));
                      else if (pinDigits.length < 6) setPinDigits((p) => p + d);
                    }}
                    className={`h-10 rounded-[8px] border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[14px] font-semibold inline-flex items-center justify-center ${num}`}
                  >
                    {d === "Del" ? <Delete className="w-4 h-4" strokeWidth={1.5} /> : d}
                  </button>
                ))}
              </div>

              <div className="pt-2 border-t border-[#E5E7EB]">
                {remoteApprovalSent ? (
                  <div className="p-2.5 rounded-[8px] bg-emerald-50 border border-emerald-200 text-[12px] text-emerald-800 text-center">
                    Remote Push Sent to Owner Mobile (04:58 remaining) — Unlocks automatically via WebSocket on Approve!
                  </div>
                ) : (
                  <button
                    onClick={() => setRemoteApprovalSent(true)}
                    className="w-full h-10 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium text-slate-800 inline-flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Manager Off-Floor? Request Remote Mobile Approval (5m)</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {pinSubTab === "profiles" && (
            <div className="w-full max-w-[560px] bg-white border border-[#E5E7EB] rounded-[12px] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
                <div>
                  <div className="text-[16px] font-semibold text-slate-900">Paired Terminal POS-01 — Fast-Switch Staff Profiles</div>
                  <div className="text-[12px] text-slate-500">Unfinished cart auto-holds on switch · Unpaired personal laptops require Email + Password</div>
                </div>
                <span className="px-2.5 py-1 rounded-[6px] bg-[#F9FAFB] border border-[#E5E7EB] text-[12px] inline-flex items-center gap-1">
                  <QrCode className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Scan Staff QR / RFID</span>
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[13px]">
                {[
                  { initials: "NK", name: "Nimal Kasun", role: "Primary Owner", state: "Active" },
                  { initials: "KJ", name: "Kamal Jayasuriya", role: "Cashier + Operator", state: "1 Held Cart" },
                  { initials: "TP", name: "Tharindu Perera", role: "Cashier", state: "PIN Locked (5 Strikes)" },
                ].map((p) => (
                  <div
                    key={p.name}
                    className={`p-3.5 rounded-[10px] border text-center space-y-1.5 ${
                      p.state.includes("LOCKED") ? "border-red-200 bg-red-50/40" : "border-[#E5E7EB] cursor-pointer hover:bg-[#F9FAFB]"
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full bg-slate-100 border border-[#E5E7EB] mx-auto flex items-center justify-center font-semibold text-slate-700">
                      {p.initials}
                    </div>
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-[12px] text-slate-500">{p.role}</div>
                    <div className={`text-[11px] font-medium ${p.state.includes("LOCKED") ? "text-red-700" : "text-emerald-700"}`}>{p.state}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {pinSubTab === "lock" && (
            <div className="w-full max-w-[400px] bg-white border border-[#E5E7EB] rounded-[12px] p-6 text-center space-y-3">
              <Lock className="w-6 h-6 mx-auto text-slate-600" strokeWidth={1.5} />
              <div className="text-[17px] font-semibold text-slate-900">Terminal Locked · POS-01 (HQ)</div>
              <p className="text-[13px] text-slate-500">
                Auto-locked after {toggles.idleLockMinutes}m idle ([F7]). Active cart and customer phone numbers are completely hidden and preserved in memory.
              </p>
              <button className="w-full h-10 rounded-[8px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
                Enter 6-Digit PIN or Scan Badge to Resume
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 20: SPECIALIZED TERMINAL MODES & PEAK-RUSH MOBILE REASSIGNMENT
  // ============================================================================
  return (
    <div className="space-y-3 p-4">
      <div className="flex flex-wrap gap-2">
        {[
          { id: "display", label: "CUSTOMER_DISPLAY", icon: Monitor },
          { id: "kds", label: "KDS (Kitchen)", icon: Utensils },
          { id: "kiosk", label: "KIOSK (Price Check)", icon: Barcode },
          { id: "mobile", label: "MOBILE + Peak-Rush Reassign", icon: Smartphone },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTerminalMode(t.id as typeof terminalMode)}
              className="px-3.5 h-9 rounded-[6px] text-[13px] font-medium border inline-flex items-center gap-1.5"
              style={
                terminalMode === t.id
                  ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" }
                  : { backgroundColor: "#fff", borderColor: "#E5E7EB", color: "#475569" }
              }
            >
              <Icon className="w-4 h-4" strokeWidth={1.5} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-6 min-h-[380px]">
        {terminalMode === "display" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            <div className="space-y-2 text-[14px]">
              <div className="text-[13px] text-slate-500">Live Cart · UK Super (Idle Auto-Lock Suppressed)</div>
              <div className="flex justify-between py-2 border-b border-[#E5E7EB]"><span>2× Anchor Butter</span><span className={num}>1,700.00</span></div>
              <div className="flex justify-between py-2 border-b border-[#E5E7EB]"><span>1.425kg Onions</span><span className={num}>598.50</span></div>
              <div className={`text-[24px] font-semibold pt-2 ${num}`}>LKR 2,298.50</div>
            </div>
            <div className="border border-[#E5E7EB] rounded-[12px] p-6 text-center bg-[#F9FAFB]">
              <QrCode className="w-24 h-24 mx-auto text-slate-700" strokeWidth={1.25} />
              <div className="text-[13px] font-medium text-slate-700 mt-3">Scan LankaQR to pay LKR 2,298.50</div>
            </div>
          </div>
        )}
        {terminalMode === "kds" && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { kot: "KOT #41 · T-02", time: "04m", color: "border-emerald-300 bg-emerald-50/40", items: "2× Chicken Burger (No chili)" },
              { kot: "KOT #42 · PickMe", time: "14m", color: "border-amber-300 bg-amber-50/40", items: "1× Kottu, 2× Club Sandwich" },
              { kot: "KOT #40 · T-04", time: "VOIDED", color: "border-red-300 bg-red-50/70", items: "VOID BY MANAGER: 1× Steak" },
            ].map((k) => (
              <div key={k.kot} className={`p-3.5 rounded-[10px] border ${k.color} space-y-2`}>
                <div className="flex justify-between text-[13px] font-semibold"><span>{k.kot}</span><span className={num}>{k.time}</span></div>
                <div className="text-[14px] text-slate-800">{k.items}</div>
                <button className="w-full h-9 rounded-[8px] bg-white border border-[#E5E7EB] text-[13px] font-medium">Mark Ready</button>
              </div>
            ))}
          </div>
        )}
        {terminalMode === "kiosk" && (
          <div className="text-center max-w-[360px] mx-auto py-8 space-y-3">
            <div className="text-[16px] font-semibold text-slate-900">Price Checker Kiosk</div>
            <div className="p-4 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB]">
              <div className="text-[15px] font-semibold text-slate-900">Anchor Butter 200g</div>
              <div className={`text-[22px] font-semibold mt-1 ${num}`} style={{ color: "var(--accent-text)" }}>LKR 850.00</div>
              <div className="text-[13px] text-emerald-700 mt-1">In Stock · Aisle 4</div>
            </div>
          </div>
        )}
        {terminalMode === "mobile" && (
          <div className="max-w-[420px] mx-auto border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
            <div className="flex justify-between items-center text-[14px] font-semibold">
              <span>Handheld HND-04 (Asset #AST-009 · Kamal Custody)</span>
              <Camera className="w-4 h-4 text-slate-500" strokeWidth={1.5} />
            </div>
            <button className="w-full h-10 rounded-[8px] text-[13px] font-medium text-white inline-flex items-center justify-center gap-1.5" style={{ backgroundColor: "var(--accent-primary)" }}>
              <Camera className="w-4 h-4" strokeWidth={1.5} />
              <span>Open Barcode Camera</span>
            </button>
            <div className="p-3 rounded-[8px] bg-[#F9FAFB] border border-[#E5E7EB] space-y-2 text-[13px]">
              <div className="font-medium text-slate-900">Peak-Rush Role Reassignment</div>
              <div className="text-slate-600">
                Mode: <strong>{peakRushActive ? "REGISTER (Queue-Busting Checkout Active)" : "MOBILE (Stock & KOT Only)"}</strong>
              </div>
              <button
                onClick={() => setPeakRushActive((v) => !v)}
                className="h-8 px-3 rounded-[6px] bg-white border border-[#E5E7EB] text-[12px] font-medium"
              >
                {peakRushActive ? "End Rush Shift & Return to MOBILE" : "Promote to REGISTER (Manager PIN + Float)"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
