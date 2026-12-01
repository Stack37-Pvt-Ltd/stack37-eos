"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  HardDriveDownload,
  Loader2,
  Lock,
  Plus,
  Printer,
  ShieldAlert,
  Trash2,
  Upload,
  WifiOff,
  X,
  XCircle,
} from "lucide-react";
import {
  ACCENT_PRESETS,
  AccentKey,
  PreviewStateMode,
  WorkspaceTogglesState,
} from "./preview-theme";
import { ToggleSwitch } from "./preview-controls";

interface ErpProps {
  screenId: string;
  accent: AccentKey;
  onChangeAccent: (a: AccentKey) => void;
  rtl: boolean;
  onToggleRtl: () => void;
  stateMode: PreviewStateMode;
  toggles: WorkspaceTogglesState;
  onUpdateToggles: React.Dispatch<React.SetStateAction<WorkspaceTogglesState>>;
  onOpenDrawer: (title: string, badge: string, rows: Array<{ label: string; value: string }>) => void;
}

const num = "tabular-nums";

export function PreviewScreensErp({
  screenId,
  accent,
  onChangeAccent,
  rtl,
  onToggleRtl,
  toggles,
  onUpdateToggles,
  onOpenDrawer,
}: ErpProps) {
  // Dashboard states
  const [checklistVisible, setChecklistVisible] = useState(true);
  const [roleView, setRoleView] = useState<"OWNER" | "MANAGER">("OWNER");

  // Inventory & Negative Stock Recon states
  const [breadStock, setBreadStock] = useState(-3);
  const [negReconToast, setNegReconToast] = useState(false);

  // Procurement & Supplier Deletion Gate states
  const [supplierDeleteState, setSupplierDeleteState] = useState<"ACTIVE" | "PENDING_DELETE" | "DELETED">("PENDING_DELETE");
  const [blindCountSubmitted, setBlindCountSubmitted] = useState(false);

  // Dual Accounting states
  const [coaMode, setCoaMode] = useState<"OWNER_FRIENDLY" | "ACCOUNTANT_NUMBERED">("OWNER_FRIENDLY");
  const [acctTab, setAcctTab] = useState<"coa" | "journals" | "pnl" | "bs">("coa");
  const [journalApproved, setJournalApproved] = useState(false);

  // Finance Ops states
  const [finTab, setFinTab] = useState<"channel" | "aging" | "bank" | "pdc" | "tax">("channel");

  // Settings Switchboard states
  const [settingsTab, setSettingsTab] = useState<"branch" | "credit_tax" | "channels" | "user" | "about">("branch");
  const [newChannelName, setNewChannelName] = useState("");
  const [newChannelRate, setNewChannelRate] = useState("");

  // Hardware & Custody states
  const [remoteWiped, setRemoteWiped] = useState(false);

  // Super-Admin states
  const [saTab, setSaTab] = useState<"fleet" | "slips" | "bi" | "remote" | "engines">("fleet");
  const [supportSessionActive, setSupportSessionActive] = useState(true);
  const [graceExtendedToast, setGraceExtendedToast] = useState("");
  const [fakePurged, setFakePurged] = useState(false);
  const [slipApproved, setSlipApproved] = useState(false);
  const [slugInput, setSlugInput] = useState("uk-super");
  const [slugSaved, setSlugSaved] = useState(false);

  // ============================================================================
  // SCREEN 21: OWNER DASHBOARD, DAY-1 5-STEP CHECKLIST & ROLE PROFIT GUARD
  // ============================================================================
  if (screenId === "erp-dashboard") {
    return (
      <div className="space-y-4">
        {/* Celebratory Pro Strip + Role Visibility Preview Toggle */}
        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-3.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-[6px] font-medium text-[12px]" style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-text)" }}>
              7-Day Full Pro Active (Auto-Fades After 24h)
            </span>
            <span className="text-slate-600">Default HQ, CoA, Roles & INV-01/12/2026-001 Provisioned Automatically.</span>
          </div>
          <div className="flex items-center gap-1 bg-[#F9FAFB] border border-[#E5E7EB] p-0.5 rounded-[8px] text-[12px]">
            <button
              onClick={() => setRoleView("OWNER")}
              className={`px-2.5 py-1 rounded-[6px] font-medium ${roleView === "OWNER" ? "bg-white border border-[#E5E7EB] text-slate-900" : "text-slate-600"}`}
            >
              Owner View
            </button>
            <button
              onClick={() => setRoleView("MANAGER")}
              className={`px-2.5 py-1 rounded-[6px] font-medium ${roleView === "MANAGER" ? "bg-white border border-[#E5E7EB] text-slate-900" : "text-slate-600"}`}
            >
              Branch Manager View (Profit Hidden)
            </button>
          </div>
        </div>

        {/* Day-1 5-Step Dismissible Setup Checklist */}
        {checklistVisible && (
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-[14px] font-semibold text-slate-900">
                Getting Started Checklist (Optional · Never Blocks Counter Sales · Interactive Demo Mode Ready)
              </div>
              <button onClick={() => setChecklistVisible(false)} className="text-[12px] text-slate-500 hover:text-slate-800 inline-flex items-center gap-1">
                <span>Dismiss</span>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-[12px]">
              {[
                { step: "1. Add / Import Items", done: true },
                { step: "2. Upload Dual Logo", done: true },
                { step: "3. Configure VAT / SSCL", done: true },
                { step: "4. Pair Thermal Printer", done: false },
                { step: "5. Invite Team & PINs", done: false },
              ].map((s) => (
                <div key={s.step} className={`p-2.5 rounded-[8px] border flex items-center gap-2 ${s.done ? "bg-emerald-50/50 border-emerald-200 text-emerald-900" : "bg-[#F9FAFB] border-[#E5E7EB] text-slate-700"}`}>
                  <CheckCircle2 className={`w-4 h-4 shrink-0 ${s.done ? "text-emerald-600" : "text-slate-300"}`} strokeWidth={1.5} />
                  <span className="font-medium">{s.step}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Today's Net Sales (HQ)", val: "LKR 248,500", delta: "+12.4%", restricted: false },
            { label: "Company Net Profit", val: "LKR 64,200", delta: "25.8%", restricted: true },
            { label: "Owner Bank Balances", val: "LKR 1,840,000", delta: "2 Banks", restricted: true },
            { label: "Customer Credit Due", val: "LKR 48,000", delta: "1 Overdue", restricted: false },
          ].map((k) => (
            <div key={k.label} className="bg-white border border-[#E5E7EB] rounded-[12px] p-4">
              <div className="text-[13px] text-slate-500">{k.label}</div>
              {roleView === "MANAGER" && k.restricted ? (
                <div className="mt-2 flex items-center gap-1.5 text-[13px] text-slate-400 font-medium">
                  <Lock className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Owner / Accountant Only</span>
                </div>
              ) : (
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className={`text-[19px] font-semibold text-slate-900 ${num}`}>{k.val}</span>
                  <span className="text-[12px] px-2 py-0.5 rounded-[6px] font-medium bg-emerald-50 text-emerald-700">{k.delta}</span>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-2.5">
            <div className="text-[14px] font-semibold text-slate-900">6 Core Threshold Alerts & Daily Fraud Rollup</div>
            <div className="flex items-start gap-2 rounded-[8px] border border-amber-200 bg-amber-50/70 p-3 text-[13px] text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" strokeWidth={1.5} />
              <span><strong>Low & Negative Stock:</strong> Anchor Butter (3 PCS) · Roast Bread (-3 PCS awaiting shelf count).</span>
            </div>
            <div className="flex items-start gap-2 rounded-[8px] border border-amber-200 bg-amber-50/70 p-3 text-[13px] text-amber-900">
              <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" strokeWidth={1.5} />
              <span><strong>Early Expiry & Overstock Push:</strong> Batch B241 expires in 6 days · Olive Oil 1L slow-moving overstock.</span>
            </div>
            <div className="flex items-start gap-2 rounded-[8px] border border-emerald-200 bg-emerald-50/70 p-3 text-[13px] text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" strokeWidth={1.5} />
              <span><strong>Daily Owner Summary:</strong> Shift #104 balanced (0.00 variance) · 1 Remote Line-Delete Override logged.</span>
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-2.5">
            <div className="text-[14px] font-semibold text-slate-900">Third-Party Channel Net Payouts (Live Rates from Settings)</div>
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-slate-500 border-b border-[#E5E7EB]">
                  <th className="pb-2 font-medium">Channel</th>
                  <th className="pb-2 text-right font-medium">Gross</th>
                  <th className="pb-2 text-right font-medium">Fee</th>
                  <th className="pb-2 text-right font-medium">Net Payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                <tr><td className="py-2.5 font-medium">Direct Counter</td><td className={`py-2.5 text-right ${num}`}>184,500</td><td className={`py-2.5 text-right ${num}`}>0</td><td className={`py-2.5 text-right font-semibold ${num}`}>184,500</td></tr>
                {toggles.channels.filter((c) => c.enabled).map((ch, idx) => {
                  const gross = idx === 0 ? 42000 : 22000;
                  const pct = Number(ch.rate || 0);
                  const fee = Math.round((gross * pct) / 100);
                  return (
                    <tr key={ch.id}>
                      <td className="py-2.5 font-medium">{ch.name} ({ch.rate || "0"}%)</td>
                      <td className={`py-2.5 text-right ${num}`}>{gross.toLocaleString()}</td>
                      <td className={`py-2.5 text-right text-amber-700 ${num}`}>-{fee.toLocaleString()}</td>
                      <td className={`py-2.5 text-right font-semibold ${num}`}>{(gross - fee).toLocaleString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 23: CATALOG, 5+ VARIANTS, BOM & FLEXIBLE NEGATIVE STOCK RECONCILIATION
  // ============================================================================
  if (screenId === "erp-inventory") {
    return (
      <div className="space-y-3">
        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[15px] font-semibold text-slate-900">
                Master Catalog, Continuous UOM (0.001), Recipe BOM & Negative Stock Reconciliation
              </div>
              <div className="text-[13px] text-slate-500">
                Valuation: <strong>{toggles.costValuation === "WEIGHTED_AVERAGE" ? "Average Cost (Default)" : "Oldest Stock First (FIFO)"}</strong> · Lowest Eligible Price Wins
              </div>
            </div>
            <div className="flex gap-2">
              <button className="h-9 px-3.5 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium text-slate-700">Repackage Bulk (50kg &rarr; 50×1kg)</button>
              <button className="h-9 px-3.5 rounded-[8px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
                + Create Item / 5-Attr Variant
              </button>
            </div>
          </div>

          {negReconToast && (
            <div className="p-3 rounded-[8px] bg-emerald-50 border border-emerald-200 text-[13px] text-emerald-900">
              <strong>Stock Balance Fixed:</strong> Unentered delivery absorbed cleanly (-3 &rarr; 10 PCS = +13 adjustment logged).
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-[14px]">
              <thead>
                <tr className="text-left text-[12px] text-slate-500 border-b border-[#E5E7EB]">
                  <th className="py-2 font-medium">SKU</th>
                  <th className="py-2 font-medium">Name & Tracking Switches</th>
                  <th className="py-2 text-right font-medium">HQ Stock</th>
                  <th className="py-2 text-right font-medium">Cost</th>
                  <th className="py-2 text-right font-medium">Retail / MRP</th>
                  <th className="py-2 text-right font-medium">Action / Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                <tr>
                  <td className={`py-3 text-[13px] text-slate-500 ${num}`}>SKU-1001</td>
                  <td className="py-3 font-medium text-slate-900">Anchor Butter 200g (FEFO: ON · MRP: 880.00)</td>
                  <td className={`py-3 text-right ${num}`}>3 PCS</td>
                  <td className={`py-3 text-right ${num}`}>690.00</td>
                  <td className={`py-3 text-right font-semibold ${num}`}>850.00</td>
                  <td className="py-3 text-right"><span className="px-2.5 py-0.5 rounded-[6px] bg-amber-50 text-amber-800 text-[12px] font-medium">Low + Exp 6d</span></td>
                </tr>
                <tr>
                  <td className={`py-3 text-[13px] text-slate-500 ${num}`}>SKU-1088</td>
                  <td className="py-3 font-medium text-slate-900">Roast Bread Loaf (Sold Before GRN Entered)</td>
                  <td className={`py-3 text-right font-semibold ${breadStock < 0 ? "text-red-600" : "text-emerald-700"} ${num}`}>{breadStock} PCS</td>
                  <td className={`py-3 text-right ${num}`}>120.00</td>
                  <td className={`py-3 text-right font-semibold ${num}`}>170.00</td>
                  <td className="py-3 text-right">
                    {breadStock < 0 ? (
                      <button
                        onClick={() => {
                          setBreadStock(10);
                          setNegReconToast(true);
                        }}
                        className="h-8 px-3 rounded-[6px] border border-amber-300 bg-amber-50 text-amber-900 text-[12px] font-medium"
                      >
                        Shelf Count = 10 (Clear Negative)
                      </button>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-[6px] bg-emerald-50 text-emerald-700 text-[12px] font-medium">Reconciled</span>
                    )}
                  </td>
                </tr>
                <tr
                  className="cursor-pointer hover:bg-[#F9FAFB]"
                  onClick={() =>
                    onOpenDrawer("2.5mm Copper Cable", "Continuous 3-Decimal UOM", [
                      { label: "Base UOM", value: "Meter (0.001 precision)" },
                      { label: "Reel Barcode", value: "100m Reel = 479202499100" },
                      { label: "Overstock Push Alert", value: "Healthy Velocity" },
                    ])
                  }
                >
                  <td className={`py-3 text-[13px] text-slate-500 ${num}`}>SKU-3012</td>
                  <td className="py-3 font-medium text-slate-900">2.5mm Copper Cable (Per-UOM Reel Barcode)</td>
                  <td className={`py-3 text-right ${num}`}>420.000 m</td>
                  <td className={`py-3 text-right ${num}`}>280.00</td>
                  <td className={`py-3 text-right font-semibold ${num}`}>350.00</td>
                  <td className="py-3 text-right"><span className="px-2.5 py-0.5 rounded-[6px] bg-emerald-50 text-emerald-700 text-[12px] font-medium">Healthy</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 24: SUPPLIERS (OWNER DELETION GATE), PO->GRN->BILL & BLIND STOCK COUNT
  // ============================================================================
  if (screenId === "erp-procurement") {
    return (
      <div className="space-y-3">
        {/* Owner-Approved Supplier Deletion Gate */}
        {supplierDeleteState !== "DELETED" && (
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 flex flex-wrap items-center justify-between gap-3 text-[13px]">
            <div>
              <div className="font-semibold text-slate-900">Supplier Master & Owner-Approved Deletion Gate</div>
              <div className="text-slate-600">
                Vendor <strong>Lanka Packaging Traders</strong> (0.00 Payable Balance) marked <code>PENDING_DELETE</code> by Branch Manager. Requires Owner sign-off.
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setSupplierDeleteState("ACTIVE")}
                className="h-8 px-3 rounded-[6px] border border-[#E5E7EB] font-medium"
              >
                {supplierDeleteState === "ACTIVE" ? "Restored Active" : "Reject & Keep Supplier"}
              </button>
              <button
                onClick={() => setSupplierDeleteState("DELETED")}
                className="h-8 px-3 rounded-[6px] bg-red-600 text-white font-medium"
              >
                Owner Confirm Archive
              </button>
            </div>
          </div>
        )}

        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
            <div>
              <div className="text-[15px] font-semibold text-slate-900">Procurement · PO-0042 &rarr; GRN-0084 (3-Way Match & Multi-Supplier MOQ)</div>
              <div className="text-[13px] text-slate-500">Vendor: Ceylon Dairy Distributors · MOQ: 50 PCS · Landed Freight: LKR 4,500.00</div>
            </div>
            <button className="h-9 px-3.5 rounded-[8px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
              Post GRN & Vendor Bill
            </button>
          </div>
          <table className="w-full text-[14px]">
            <thead>
              <tr className="text-left text-[12px] text-slate-500 border-b border-[#E5E7EB]">
                <th className="pb-2">Item & Batch/Serial</th><th className="pb-2 text-right">PO Qty</th><th className="pb-2 text-right">GRN Received</th><th className="pb-2 text-right">Last Unit Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              <tr>
                <td className="py-3 font-medium">Anchor Butter 200g (Batch B249 · Exp 01/06/2027)</td>
                <td className={`py-3 text-right ${num}`}>100</td>
                <td className={`py-3 text-right ${num}`}>98</td>
                <td className={`py-3 text-right ${num}`}>685.00</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Blind Stock-Taking & Inter-Branch Transfer */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[13px]">
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-slate-900">Blind Physical Stock-Taking</div>
              <div className="text-slate-500">System expected qty hidden from floor counters until submitted.</div>
            </div>
            <button
              onClick={() => setBlindCountSubmitted(true)}
              className="h-9 px-3.5 rounded-[8px] border border-[#E5E7EB] font-medium"
            >
              {blindCountSubmitted ? "Variance Submitted for PIN" : "Start Blind Count"}
            </button>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.5} />
              <span><strong>Transfer TRF-019:</strong> Warehouse &rarr; Store 02 (In Transit · 40 Cartons)</span>
            </div>
            <button className="h-9 px-3.5 rounded-[8px] border border-[#E5E7EB] font-medium">Receive & Verify</button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 25: BULK CSV MIGRATION WIZARD
  // ============================================================================
  if (screenId === "erp-import") {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 max-w-[760px] mx-auto space-y-4">
        <div className="flex justify-between items-center border-b border-[#E5E7EB] pb-3">
          <div>
            <div className="text-[16px] font-semibold text-slate-900">Bulk CSV / Excel Migration Wizard</div>
            <div className="text-[13px] text-slate-500">Import Products, Barcodes, Opening Stock, Customers, or Vendors with Dry-Run Validation</div>
          </div>
          <FileSpreadsheet className="w-5 h-5 text-slate-400" strokeWidth={1.5} />
        </div>
        <div className="border-2 border-dashed border-[#E5E7EB] rounded-[10px] p-6 text-center space-y-2 bg-[#F9FAFB]">
          <Upload className="w-6 h-6 text-slate-400 mx-auto" strokeWidth={1.5} />
          <div className="text-[14px] font-medium text-slate-800">products_opening_stock.csv (1,420 rows)</div>
          <div className="text-[13px] text-slate-500">Dry-run complete: 1,418 valid · 2 duplicate barcodes flagged</div>
        </div>
        <div className="rounded-[8px] border border-red-200 bg-red-50/70 p-3 text-[13px] text-red-800">
          Row 412 & Row 889: Duplicate barcode <span className={num}>4792024001122</span>. Fix or skip before importing.
        </div>
        <div className="flex justify-end gap-2">
          <button className="h-9 px-3.5 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium">Download Error Rows</button>
          <button className="h-9 px-4 rounded-[8px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
            Import 1,418 Valid Rows
          </button>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 26: DUAL-MODE ACCOUNTING (OWNER PLAIN-ENGLISH VS 1000-6000 ACCOUNTANT)
  // ============================================================================
  if (screenId === "erp-accounting") {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {[
              { id: "coa", label: "Money Buckets / Chart of Accounts" },
              { id: "journals", label: "Owner-Approved Adjusting Journals" },
              { id: "pnl", label: "Profit & Loss (Exact Unrounded)" },
              { id: "bs", label: "Balance Sheet" },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setAcctTab(t.id as typeof acctTab)}
                className="px-3.5 h-9 rounded-[6px] text-[13px] font-medium border"
                style={acctTab === t.id ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" } : { backgroundColor: "#fff", borderColor: "#E5E7EB", color: "#475569" }}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Dual Presentation Toggle */}
          <div className="flex items-center gap-1 bg-white border border-[#E5E7EB] p-1 rounded-[8px] text-[12px]">
            <button
              onClick={() => setCoaMode("OWNER_FRIENDLY")}
              className={`px-3 py-1 rounded-[6px] font-medium ${coaMode === "OWNER_FRIENDLY" ? "bg-slate-900 text-white" : "text-slate-600"}`}
            >
              Owner Friendly Money View
            </button>
            <button
              onClick={() => setCoaMode("ACCOUNTANT_NUMBERED")}
              className={`px-3 py-1 rounded-[6px] font-medium ${coaMode === "ACCOUNTANT_NUMBERED" ? "bg-slate-900 text-white" : "text-slate-600"}`}
            >
              Accountant 1000–6000 CoA
            </button>
          </div>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
          {acctTab === "coa" && coaMode === "OWNER_FRIENDLY" && (
            <div className="space-y-3">
              <div className="text-[15px] font-semibold text-slate-900">Plain-English Money Buckets</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[13px]">
                {[
                  { title: "Cash in Till & Safe", val: "LKR 82,400.00", sub: "HQ Register 01 + Petty Cash" },
                  { title: "Main Bank Accounts (2)", val: "LKR 1,840,000.00", sub: "Commercial Bank + Sampath EDC" },
                  { title: "Card & Channel Pending", val: "LKR 145,200.00", sub: `MDR ${toggles.cardMdrPercent}% + Uber/PickMe` },
                  { title: "Money Customers Owe Us", val: "LKR 48,000.00", sub: "Accounts Receivable" },
                  { title: "Customer Deposits Held", val: "LKR 30,000.00", sub: "Refundable Liability (Not Income)" },
                  { title: "Bills We Owe Suppliers", val: "LKR 215,400.00", sub: "Accounts Payable" },
                  { title: "Sales Income (This Month)", val: "LKR 1,482,000.00", sub: "Net of Returns" },
                  { title: "Shop Expenses & Rent", val: "LKR 188,200.00", sub: "Includes FX Rounding 0.00" },
                ].map((b) => (
                  <div key={b.title} className="p-3.5 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB]">
                    <div className="text-slate-600 font-medium">{b.title}</div>
                    <div className={`text-[17px] font-semibold text-slate-900 mt-1 ${num}`}>{b.val}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{b.sub}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {acctTab === "coa" && coaMode === "ACCOUNTANT_NUMBERED" && (
            <>
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div className="text-[15px] font-semibold text-slate-900">Formal Numbered Chart of Accounts (1000–6000 · Debits - Credits = 0.00)</div>
                <button className="h-9 px-3 rounded-[6px] border border-[#E5E7EB] text-[13px] font-medium inline-flex items-center gap-1.5">
                  <Download className="w-4 h-4" strokeWidth={1.5} />
                  <span>Export CSV / Xero / QuickBooks</span>
                </button>
              </div>
              <table className="w-full text-[14px]">
                <thead>
                  <tr className="text-left text-[12px] text-slate-500 border-b border-[#E5E7EB]">
                    <th className="py-2">Code</th><th className="py-2">Account</th><th className="py-2">Class</th><th className="py-2 text-right">Exact Balance (LKR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {[
                    { code: "1010", name: "Cash Drawer — HQ Register 01", type: "1000 Asset", bal: "82,400.00" },
                    { code: "1021", name: "Commercial Bank Operating A/C", type: "1000 Asset", bal: "1,240,000.00" },
                    { code: "1022", name: "Sampath Bank Card Terminal A/C", type: "1000 Asset", bal: "600,000.00" },
                    { code: "2040", name: "Customer Security Deposits & Retainers Held", type: "2000 Liability", bal: "30,000.00" },
                    { code: "2060", name: "Output VAT (18%) & SSCL (2.5%) Payable", type: "2000 Liability", bal: "70,920.00" },
                    { code: "4010", name: "Gross Merchandise & Service Revenue", type: "4000 Revenue", bal: "1,482,000.00" },
                    { code: "5010", name: `Cost of Goods Sold (${toggles.costValuation})`, type: "5000 COGS", bal: "1,037,400.00" },
                    { code: "6090", name: "Currency & Rounding Difference", type: "6000 Expense", bal: "0.04" },
                  ].map((a) => (
                    <tr key={a.code} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => onOpenDrawer(`${a.code} · ${a.name}`, a.type, [{ label: "Exact Balance", value: `LKR ${a.bal}` }, { label: "Fiscal Period Lock", value: toggles.periodLockDate }])}>
                      <td className={`py-2.5 text-[13px] text-slate-500 ${num}`}>{a.code}</td>
                      <td className="py-2.5 font-medium text-slate-900">{a.name}</td>
                      <td className="py-2.5 text-slate-600">{a.type}</td>
                      <td className={`py-2.5 text-right font-semibold ${num}`}>{a.bal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {acctTab === "journals" && (
            <div className="space-y-3 text-[14px]">
              <div className="text-[15px] font-semibold text-slate-900">
                Owner-Approved Manual Adjusting Journals (TASK-2.4.1 · Locked Through {toggles.periodLockDate})
              </div>
              <div className="p-4 rounded-[10px] border border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-slate-900">JRN-2026-044 · Monthly Equipment Depreciation Entry</div>
                  <div className="text-[12px] text-slate-500">
                    Drafted by Oshadhi Perera (Accountant) · Dr 6080 Depreciation 18,500.00 / Cr 1590 Accum Depr 18,500.00
                  </div>
                </div>
                {journalApproved ? (
                  <span className="px-3 py-1 rounded-[6px] bg-emerald-50 text-emerald-700 text-[12px] font-medium">Posted by Owner</span>
                ) : (
                  <button
                    onClick={() => setJournalApproved(true)}
                    className="h-9 px-4 rounded-[8px] text-[13px] font-medium text-white"
                    style={{ backgroundColor: "var(--accent-primary)" }}
                  >
                    Owner Approve & Post to GL
                  </button>
                )}
              </div>
            </div>
          )}

          {acctTab === "pnl" && (
            <div className="space-y-2 text-[14px]">
              <div className="text-[15px] font-semibold text-slate-900 pb-2 border-b border-[#E5E7EB]">
                Profit & Loss Statement (Exact to the Cent)
              </div>
              <div className="flex justify-between py-1.5"><span>Gross Sales Revenue</span><span className={num}>1,482,000.00</span></div>
              <div className="flex justify-between py-1.5 text-slate-600"><span>Cost of Goods Sold ({toggles.costValuation})</span><span className={num}>(1,037,400.00)</span></div>
              <div className="flex justify-between py-1.5 font-semibold border-t border-[#E5E7EB]"><span>Gross Profit (30.00%)</span><span className={num}>444,600.00</span></div>
              <div className="flex justify-between py-1.5 text-slate-600"><span>Operating Expenses (Rent, MDR, Channel Fees, FX Gain/Loss)</span><span className={num}>(188,200.04)</span></div>
              <div className="flex justify-between py-2 font-semibold text-[16px] border-t border-[#E5E7EB]"><span>Exact Net Profit</span><span className={`text-emerald-700 ${num}`}>256,399.96</span></div>
            </div>
          )}

          {acctTab === "bs" && (
            <div className="space-y-2 text-[14px]">
              <div className="text-[15px] font-semibold text-slate-900 pb-2 border-b border-[#E5E7EB]">Balance Sheet (As of 01/12/2026)</div>
              <div className="flex justify-between py-1.5"><span>Total Assets (Cash, 2 Banks, Inventory, Receivables)</span><span className={`font-semibold ${num}`}>2,410,500.00</span></div>
              <div className="flex justify-between py-1.5"><span>Total Liabilities (Payables, Deposits Held, VAT/SSCL)</span><span className={`font-semibold ${num}`}>680,100.00</span></div>
              <div className="flex justify-between py-1.5 border-t border-[#E5E7EB]"><span>Owner Equity & Retained Earnings</span><span className={`font-semibold ${num}`}>1,730,400.00</span></div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 27: CREDIT AGING, UBER/PICKME RECON, MULTI-BANK CSV, PDC & TAX
  // ============================================================================
  if (screenId === "erp-finance-ops") {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "channel", label: "Channel Payout Recon (Uber/PickMe)" },
            { id: "aging", label: "30/60/90d Credit Aging" },
            { id: "bank", label: "Multi-Bank CSV Reconciliation" },
            { id: "pdc", label: "Post-Dated Cheques (PDC)" },
            { id: "tax", label: "Independent VAT & SSCL Return" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setFinTab(t.id as typeof finTab)}
              className="px-3.5 h-9 rounded-[6px] text-[13px] font-medium border"
              style={finTab === t.id ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" } : { backgroundColor: "#fff", borderColor: "#E5E7EB", color: "#475569" }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3 text-[14px]">
          {finTab === "channel" && (
            <div className="space-y-3">
              <div className="text-[15px] font-semibold text-slate-900">Weekly Third-Party Channel Payout Reconciliation</div>
              <div className="p-3.5 rounded-[8px] border border-[#E5E7EB] flex flex-wrap justify-between items-center gap-2">
                <span><strong>Uber</strong> · Expected Net: LKR 37,800.00 · Bank Deposit Matched: LKR 37,800.00</span>
                <span className="px-2.5 py-0.5 rounded-[6px] bg-emerald-50 text-emerald-700 text-[12px] font-medium">Reconciled</span>
              </div>
              <div className="p-3.5 rounded-[8px] border border-amber-200 bg-amber-50/50 flex flex-wrap justify-between items-center gap-2">
                <span><strong>PickMe</strong> · Expected Net: LKR 19,360.00 · Payout Pending Settlement</span>
                <button className="h-8 px-3 rounded-[6px] text-[12px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>Match Deposit</button>
              </div>
            </div>
          )}
          {finTab === "aging" && (
            <div className="flex justify-between items-center">
              <span><strong>Silva Contractors Ltd</strong> · 0-30d: 32,000.00 · 31-60d: <span className="text-amber-700 font-medium">16,000.00</span></span>
              <button className="h-9 px-3.5 rounded-[6px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>Record Debt Settlement</button>
            </div>
          )}
          {finTab === "bank" && (
            <div className="flex justify-between items-center">
              <span><strong>Commercial Bank + Sampath EDC CSVs</strong> · 42/44 lines auto-matched</span>
              <button className="h-9 px-3.5 rounded-[6px] border border-[#E5E7EB] text-[13px] font-medium">Review 2 Unmatched</button>
            </div>
          )}
          {finTab === "pdc" && (
            <div className="flex justify-between items-center">
              <span><strong className={num}>CHQ #448912</strong> · HNB Colombo · Maturity: 10/12/2026 · LKR 65,000.00</span>
              <span className="px-2.5 py-0.5 rounded-[6px] bg-amber-50 text-amber-800 text-[12px] font-medium">Pending Clearing</span>
            </div>
          )}
          {finTab === "tax" && (
            <div className="space-y-2">
              <div className="flex justify-between"><span>Output VAT (18%): {toggles.vatRegistered ? "ACTIVE" : "OFF"}</span><span className={`font-semibold ${num}`}>{toggles.vatRegistered ? "LKR 61,800.00" : "LKR 0.00"}</span></div>
              <div className="flex justify-between"><span>Independent SSCL (2.5%): {toggles.ssclRegistered ? "ACTIVE" : "OFF"}</span><span className={`font-semibold ${num}`}>{toggles.ssclRegistered ? "LKR 9,120.00" : "LKR 0.00"}</span></div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 30: LIVE INTERACTIVE TICK-ON / TICK-OFF SETTINGS SWITCHBOARD
  // ============================================================================
  if (screenId === "erp-settings") {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 space-y-5">
        <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-3">
          {[
            { id: "branch", label: "1. Branch, Privacy & Counter Switches" },
            { id: "credit_tax", label: "2. Credit, VAT/SSCL, FX & Store Toggles" },
            { id: "channels", label: "3. Uber / PickMe Commission Channels" },
            { id: "user", label: "4. Personal Theme & Security" },
            { id: "about", label: "5. About Stackies" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSettingsTab(t.id as typeof settingsTab)}
              className="px-3.5 h-9 rounded-[6px] text-[13px] font-medium border"
              style={settingsTab === t.id ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" } : { backgroundColor: "#fff", borderColor: "#E5E7EB", color: "#475569" }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {settingsTab === "branch" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-4 rounded-[10px] border border-[#E5E7EB] divide-y divide-[#E5E7EB]">
              <div className="pb-2 font-semibold text-[14px] text-slate-900">Branch & Staff Privacy Switches</div>
              <ToggleSwitch
                checked={toggles.allowCrossBranchLookup}
                onChange={(v) => onUpdateToggles((p) => ({ ...p, allowCrossBranchLookup: v }))}
                label="Allow Cashier Cross-Branch Stock Lookup"
                description="Shows [Check Other Branches] button on Engine 1 POS"
              />
              <ToggleSwitch
                checked={toggles.allowPriceOverrides}
                onChange={(v) => onUpdateToggles((p) => ({ ...p, allowPriceOverrides: v }))}
                label="Allow Counter Price Overrides"
                description="Still strictly capped by Government MRP & Below-Cost PIN gate"
              />
              <ToggleSwitch
                checked={toggles.showStaffPhonesToTeam}
                onChange={(v) => onUpdateToggles((p) => ({ ...p, showStaffPhonesToTeam: v }))}
                label="Show Employee Phone Numbers to Coworkers"
                description="OFF by default — staff phone numbers visible only to Owner & Manager"
              />
              <ToggleSwitch
                checked={toggles.allowCrossBranchNotes}
                onChange={(v) => onUpdateToggles((p) => ({ ...p, allowCrossBranchNotes: v }))}
                label="Allow Cross-Branch Direct Staff Notes"
                description="OFF by default — restricts cross-branch notes to Branch Managers"
              />
            </div>

            <div className="p-4 rounded-[10px] border border-[#E5E7EB] space-y-3 text-[13px]">
              <div className="font-semibold text-[14px] text-slate-900">Drawer Safe-Drop, Auto-Lock & Facility Profile</div>
              <ToggleSwitch
                checked={toggles.safeDropHardBlock}
                onChange={(v) => onUpdateToggles((p) => ({ ...p, safeDropHardBlock: v }))}
                label="Hard-Block Cash Register When Drawer Exceeds Limit"
                description="OFF = Soft non-blocking reminder during rush · ON = Pause until Cash Drop"
              />
              <div className="flex items-center justify-between pt-2 border-t border-[#E5E7EB]">
                <span className="font-medium text-slate-800">Terminal Idle Auto-Lock Timeout ([F7])</span>
                <select
                  value={toggles.idleLockMinutes}
                  onChange={(e) => onUpdateToggles((p) => ({ ...p, idleLockMinutes: e.target.value }))}
                  className="h-9 px-3 rounded-[6px] border border-[#E5E7EB] bg-white font-medium"
                >
                  <option value="1">1 Minute</option>
                  <option value="3">3 Minutes</option>
                  <option value="5">5 Minutes (Default)</option>
                  <option value="15">15 Minutes</option>
                  <option value="30">30 Minutes</option>
                </select>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#E5E7EB]">
                <span className="font-medium text-slate-800">Facility Classification (5 Types)</span>
                <select className="h-9 px-3 rounded-[6px] border border-[#E5E7EB] bg-white">
                  <option>HEADQUARTERS (HQ)</option>
                  <option>RETAIL_STORE</option>
                  <option>STORAGE_OR_WAREHOUSE</option>
                  <option>PRODUCTION_OR_PREP</option>
                  <option>SERVICE_OR_MAINTENANCE</option>
                </select>
              </div>
              <div className="pt-2 border-t border-[#E5E7EB] text-[12px] text-slate-500">
                Operating Hours: 08:00–22:00 · Public Holiday Calendar Active · Consumer Receipts print Main Helpline Only (TIN/BRN/Manager Phone hidden).
              </div>
            </div>
          </div>
        )}

        {settingsTab === "credit_tax" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-4 rounded-[10px] border border-[#E5E7EB] divide-y divide-[#E5E7EB]">
              <div className="pb-2 font-semibold text-[14px] text-slate-900">Owner Credit, Statutory Tax & Valuation Controls</div>
              <ToggleSwitch
                checked={toggles.creditSalesEnabled}
                onChange={(v) => onUpdateToggles((p) => ({ ...p, creditSalesEnabled: v }))}
                label="Enable Customer Credit Accounts (On-Account Sales)"
                description="OFF by default; enforces 3-Completed-Orders gate when ON"
              />
              <div className="py-2.5 flex items-center justify-between text-[13px]">
                <span>Minimum Completed Orders Before Credit</span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={toggles.creditMinCompletedOrders}
                  onChange={(e) => onUpdateToggles((p) => ({ ...p, creditMinCompletedOrders: Number(e.target.value) }))}
                  className={`w-20 h-8 px-2 text-right border border-[#E5E7EB] rounded-[6px] ${num}`}
                />
              </div>
              <ToggleSwitch
                checked={toggles.vatRegistered}
                onChange={(v) => onUpdateToggles((p) => ({ ...p, vatRegistered: v }))}
                label="Independent VAT Registered (18%)"
                description="Owner-only control · Switches formal invoices to 'TAX INVOICE'"
              />
              <ToggleSwitch
                checked={toggles.ssclRegistered}
                onChange={(v) => onUpdateToggles((p) => ({ ...p, ssclRegistered: v }))}
                label="Independent SSCL Registered (2.5%)"
                description="Operates independently of VAT per Sri Lanka Sri Lanka Tax Rule"
              />
              <ToggleSwitch
                checked={toggles.taxInclusivePricing}
                onChange={(v) => onUpdateToggles((p) => ({ ...p, taxInclusivePricing: v }))}
                label="Tax-Inclusive Retail Shelf Pricing"
                description="Toggle OFF for B2B Tax-Exclusive Trade quoting"
              />
            </div>

            <div className="p-4 rounded-[10px] border border-[#E5E7EB] divide-y divide-[#E5E7EB]">
              <div className="pb-2 font-semibold text-[14px] text-slate-900">Counter Workflow Toggles, MDR %, FX & Period Lock</div>
              <ToggleSwitch
                checked={toggles.liveScaleEnabled}
                onChange={(v) => onUpdateToggles((p) => ({ ...p, liveScaleEnabled: v }))}
                label="Live RS232 Weighing Scale Stream on POS"
              />
              <ToggleSwitch
                checked={toggles.bottleReturnEnabled}
                onChange={(v) => onUpdateToggles((p) => ({ ...p, bottleReturnEnabled: v }))}
                label="Empty Glass Bottle Deposit Return Lines [F10]"
              />
              <ToggleSwitch
                checked={toggles.serialWarrantyPrompt}
                onChange={(v) => onUpdateToggles((p) => ({ ...p, serialWarrantyPrompt: v }))}
                label="Serial / IMEI Capture & Warranty Prompt"
              />
              <ToggleSwitch
                checked={toggles.mrpCeilingEnforced}
                onChange={(v) => onUpdateToggles((p) => ({ ...p, mrpCeilingEnforced: v }))}
                label="Statutory MRP Ceiling Hard Block"
              />
              <ToggleSwitch
                checked={toggles.thermalLogoDithering}
                onChange={(v) => onUpdateToggles((p) => ({ ...p, thermalLogoDithering: v }))}
                label="Dual Logo 1-Bit Thermal Receipt Dithering"
              />
              <div className="py-2.5 grid grid-cols-3 gap-2 text-[12px]">
                <div>
                  <span className="block text-slate-500 mb-1">Card MDR %</span>
                  <input
                    value={toggles.cardMdrPercent}
                    onChange={(e) => onUpdateToggles((p) => ({ ...p, cardMdrPercent: e.target.value }))}
                    className={`w-full h-8 px-2 border border-[#E5E7EB] rounded-[6px] ${num}`}
                  />
                </div>
                <div>
                  <span className="block text-slate-500 mb-1">1 USD FX Rate</span>
                  <input
                    value={toggles.usdFxRate}
                    onChange={(e) => onUpdateToggles((p) => ({ ...p, usdFxRate: e.target.value }))}
                    className={`w-full h-8 px-2 border border-[#E5E7EB] rounded-[6px] ${num}`}
                  />
                </div>
                <div>
                  <span className="block text-slate-500 mb-1">Period Lock Date</span>
                  <input
                    type="date"
                    value={toggles.periodLockDate}
                    onChange={(e) => onUpdateToggles((p) => ({ ...p, periodLockDate: e.target.value }))}
                    className={`w-full h-8 px-2 border border-[#E5E7EB] rounded-[6px] ${num}`}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {settingsTab === "channels" && (
          <div className="space-y-4 max-w-[720px]">
            <div>
              <div className="text-[15px] font-semibold text-slate-900">
                Owner-Configurable Third-Party Commission Channels
              </div>
              <div className="text-[13px] text-slate-500">
                Tick channels ON/OFF or change commission % — Dashboard & Checkout update live immediately.
              </div>
            </div>

            <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-[10px] px-4 text-[14px]">
              {toggles.channels.map((ch) => (
                <div key={ch.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <ToggleSwitch
                      checked={ch.enabled}
                      onChange={(v) =>
                        onUpdateToggles((p) => ({
                          ...p,
                          channels: p.channels.map((x) => (x.id === ch.id ? { ...x, enabled: v } : x)),
                        }))
                      }
                    />
                    <span className="font-medium text-slate-900">{ch.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] text-slate-500">Commission %</span>
                    <input
                      value={ch.rate}
                      placeholder="Unset"
                      onChange={(e) =>
                        onUpdateToggles((p) => ({
                          ...p,
                          channels: p.channels.map((x) => (x.id === ch.id ? { ...x, rate: e.target.value } : x)),
                        }))
                      }
                      className={`w-24 h-9 px-2.5 text-right border border-[#E5E7EB] rounded-[6px] ${num}`}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <input
                value={newChannelName}
                onChange={(e) => setNewChannelName(e.target.value)}
                placeholder="New channel name (e.g., Deliveroo, Daraz)..."
                className="flex-1 min-w-[200px] h-9 px-3 text-[13px] border border-[#E5E7EB] rounded-[8px]"
              />
              <input
                value={newChannelRate}
                onChange={(e) => setNewChannelRate(e.target.value)}
                placeholder="Rate % (e.g., 14.0)"
                className={`w-36 h-9 px-3 text-[13px] border border-[#E5E7EB] rounded-[8px] ${num}`}
              />
              <button
                onClick={() => {
                  if (!newChannelName.trim()) return;
                  onUpdateToggles((p) => ({
                    ...p,
                    channels: [
                      ...p.channels,
                      { id: `ch-${Date.now()}`, name: newChannelName.trim(), rate: newChannelRate.trim(), enabled: true },
                    ],
                  }));
                  setNewChannelName("");
                  setNewChannelRate("");
                }}
                className="h-9 px-4 rounded-[8px] text-[13px] font-medium text-white inline-flex items-center gap-1"
                style={{ backgroundColor: "var(--accent-primary)" }}
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span>Add Channel</span>
              </button>
            </div>
          </div>
        )}

        {settingsTab === "user" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-[14px]">
            <div className="space-y-4">
              <div>
                <div className="font-semibold text-slate-900">Your Personal Accent Color (Per-User Saved Preference)</div>
                <div className="grid grid-cols-2 gap-2.5 mt-2.5">
                  {(Object.keys(ACCENT_PRESETS) as AccentKey[]).map((key) => {
                    const p = ACCENT_PRESETS[key];
                    return (
                      <button
                        key={key}
                        onClick={() => onChangeAccent(key)}
                        className="p-2.5 rounded-[8px] border text-left text-[13px] font-medium flex items-center gap-2"
                        style={accent === key ? { borderColor: p.primary, backgroundColor: p.soft, color: p.text } : { borderColor: "#E5E7EB", backgroundColor: "#fff" }}
                      >
                        <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: p.primary }} />
                        <span>{p.label} {key === "blue" ? "(Default)" : ""}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-between">
                <div>
                  <div className="font-medium text-slate-900">Language & RTL Mirroring</div>
                  <div className="text-[12px] text-slate-500">Default English (LTR) · Switchable to Arabic (RTL)</div>
                </div>
                <button onClick={onToggleRtl} className="h-9 px-3.5 rounded-[6px] border border-[#E5E7EB] text-[13px] font-medium">
                  {rtl ? "RTL Active" : "LTR (Switch to RTL)"}
                </button>
              </div>
            </div>

            <div className="space-y-3 p-4 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB]">
              <div className="font-semibold text-slate-900">Personal Security, Audio & Active Devices</div>
              <div className="flex justify-between items-center">
                <span>6-Digit Personal Quick PIN (Top-100 weak blocked)</span>
                <button className="h-8 px-3 rounded-[6px] bg-white border border-[#E5E7EB] text-[12px] font-medium">Change PIN</button>
              </div>
              <div className="flex justify-between items-center">
                <span>Scanner Beep Audio</span>
                <select className="h-8 px-2.5 rounded-[6px] bg-white border border-[#E5E7EB] text-[12px]"><option>Normal Volume</option><option>Muted</option></select>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-[#E5E7EB]">
                <span className="text-[13px] text-slate-600">2 Active Devices (HQ POS-01 + Chrome)</span>
                <button className="h-8 px-3 rounded-[6px] bg-white border border-red-200 text-red-700 text-[12px] font-medium">Sign Out Others</button>
              </div>
            </div>
          </div>
        )}

        {settingsTab === "about" && (
          <div className="p-5 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB] space-y-2 max-w-[480px]">
            <img src="/stackies-logo.png" alt="Stackies" className="h-8 object-contain" />
            <div className="text-[15px] font-semibold text-slate-900 pt-1">Stackies — A product by STACK37</div>
            <div className="text-[13px] text-slate-600">
              STACK37 (Pvt) Ltd · Displayed strictly inside Settings &rarr; About (never on main pages or customer receipts).
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // SCREEN 32: HARDWARE HUB, TERMINAL CUSTODY, REMOTE WIPE & OFFLINE SYNC
  // ============================================================================
  if (screenId === "hardware-offline") {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[14px]">
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-2.5">
            <div className="font-semibold text-slate-900 flex items-center gap-2">
              <Printer className="w-4 h-4 text-slate-500" strokeWidth={1.5} />
              <span>Print Bridge, Scale & RJ11 Cash Drawer</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#E5E7EB]"><span>Stackies Print Bridge (LAN)</span><span className="text-emerald-700 font-medium">Connected (14ms)</span></div>
            <div className="flex justify-between py-1 border-b border-[#E5E7EB]"><span>Counter Thermal (80mm + 1-Bit Logo)</span><span className="text-emerald-700 font-medium">Paper OK</span></div>
            <div className="flex justify-between py-1"><span>RS232 Scale + 24V RJ11 Drawer</span><span className="text-emerald-700 font-medium">Armed</span></div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-2.5">
            <div className="font-semibold text-slate-900">Workstation Custody & Remote Anti-Theft Wipe</div>
            <div className="text-[13px] text-slate-600">
              <strong>HND-04 (Zebra Handheld · Asset #AST-009)</strong> · Battery: 84% · Signed out to Kamal (Screen intact, Strap OK).
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                onClick={() => setRemoteWiped(true)}
                className="h-9 px-3 rounded-[6px] border border-red-200 text-red-700 text-[12px] font-medium"
              >
                {remoteWiped ? "Token Revoked & IndexedDB Wiped" : "Remote Revoke & Wipe Lost Device"}
              </button>
              <button className="h-9 px-3 rounded-[6px] border border-[#E5E7EB] text-[12px] font-medium inline-flex items-center gap-1.5">
                <HardDriveDownload className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Export .stackies-backup</span>
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-2.5 text-[13px]">
          <div className="text-[14px] font-semibold text-slate-900">Offline Sync Queue (OFFLINE-TERM01-0001 Reconciliation)</div>
          <div className="p-3 rounded-[8px] border border-amber-200 bg-amber-50/70 flex flex-wrap justify-between items-center gap-2 text-amber-900">
            <span><strong>OFFLINE-POS02-0003:</strong> Concurrent offline sale reconciled cleanly upon cloud reconnect (-1 stock variance flagged).</span>
            <button className="h-8 px-3 rounded-[6px] bg-white border border-amber-300 text-[12px] font-medium">Acknowledge Variance (PIN)</button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 33: ISOLATED SUPER-ADMIN CONTROL TOWER (admin.stack37.com)
  // ============================================================================
  if (screenId === "super-admin") {
    return (
      <div className="space-y-4">
        {/* 4-Tier Fortress Security Strip */}
        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-3.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-[6px] bg-emerald-50 text-emerald-800 font-medium">1. Hardware Passkey Verified</span>
            <span className="px-2.5 py-1 rounded-[6px] bg-emerald-50 text-emerald-800 font-medium">2. TOTP 2FA Active</span>
            <span className="px-2.5 py-1 rounded-[6px] bg-emerald-50 text-emerald-800 font-medium">3. Static IP Whitelisted</span>
            <span className="px-2.5 py-1 rounded-[6px] bg-emerald-50 text-emerald-800 font-medium">4. Signed Chrome Profile Locked</span>
          </div>
          <span className="text-slate-500">New Admin Login Broadcast Alert: Armed</span>
        </div>

        {/* Ticket-Gated 20-Minute Developer Support Session Bar */}
        {supportSessionActive && (
          <div className="rounded-[8px] border border-blue-200 bg-blue-50/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px] text-blue-900">
            <span className="inline-flex items-center gap-2">
              <Eye className="w-4 h-4" strokeWidth={1.5} />
              <span>
                <strong>TICKET #TKT-409 DIAGNOSTIC SESSION (READ-ONLY)</strong> · Developer Timer: <strong className={num}>17:42 Remaining</strong> (Hard-stops at 20:00)
              </span>
            </span>
            <button
              onClick={() => setSupportSessionActive(false)}
              className="px-3 py-1 rounded-[6px] bg-white border border-blue-200 font-medium"
            >
              End & Send 48h Bell Summary
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {[
            { id: "fleet", label: "1. Fleet & 5-Stage Lifecycle" },
            { id: "slips", label: "2. Support Chat Bank Slips (2)" },
            { id: "bi", label: "3. Executive Industry BI Table" },
            { id: "remote", label: "4. Master Remote Control" },
            { id: "engines", label: "5. Live <200ms Engine Switchboard" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSaTab(t.id as typeof saTab)}
              className="px-3.5 h-9 rounded-[6px] text-[13px] font-medium border"
              style={saTab === t.id ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" } : { backgroundColor: "#fff", borderColor: "#E5E7EB", color: "#475569" }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {saTab === "fleet" && (
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2 border-b border-[#E5E7EB] pb-3">
              <div>
                <div className="text-[15px] font-semibold text-slate-900">Global Tenant Fleet & 5-Stage Retention Safeguards</div>
                <div className="text-[12px] text-slate-500">
                  Hard Law: Any organization with &ge; 1 real invoice is NEVER deleted (moves to Deep Archive Vault at Day 91+).
                </div>
              </div>
              <button
                onClick={() => setFakePurged(true)}
                className="h-9 px-3.5 rounded-[8px] border border-red-200 text-red-700 text-[12px] font-medium inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>{fakePurged ? "Purged 14 Fake Zero-Invoice Logins" : "Purge 90d Zero-Invoice Fake Logins"}</span>
              </button>
            </div>

            {graceExtendedToast && (
              <div className="p-2.5 rounded-[8px] bg-emerald-50 border border-emerald-200 text-[13px] text-emerald-800">
                {graceExtendedToast}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="text-left text-slate-500 border-b border-[#E5E7EB]">
                    <th className="py-2">Organization</th>
                    <th className="py-2">Plan & Invoices</th>
                    <th className="py-2">Lifecycle Stage</th>
                    <th className="py-2 text-right">Retention & Support Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  <tr>
                    <td className="py-3 font-medium text-slate-900">UK Super (/tenant/uk-super)</td>
                    <td className={`py-3 text-slate-600 ${num}`}>Pro Trial Day 9/14 · 142 Invoices</td>
                    <td className="py-3"><span className="px-2 py-0.5 rounded-[6px] bg-emerald-50 text-emerald-700 font-medium">Stage 1: Active</span></td>
                    <td className="py-3 text-right space-x-1.5">
                      <button onClick={() => setSupportSessionActive(true)} className="px-2.5 h-8 rounded-[6px] border border-[#E5E7EB]">20m Support</button>
                      <button onClick={() => setSaTab("engines")} className="px-2.5 h-8 rounded-[6px] border border-[#E5E7EB]">Switchboard</button>
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 font-medium text-slate-900">Ceylon Auto Clinic</td>
                    <td className={`py-3 text-slate-600 ${num}`}>Growth · 890 Invoices</td>
                    <td className="py-3"><span className="px-2 py-0.5 rounded-[6px] bg-amber-50 text-amber-800 font-medium">Stage 2: Past-Due Grace (Wk 3)</span></td>
                    <td className="py-3 text-right space-x-1.5">
                      {["+7d", "+14d", "+30d"].map((ext) => (
                        <button
                          key={ext}
                          onClick={() => setGraceExtendedToast(`Granted ${ext} Active Grace Extension to Ceylon Auto Clinic.`)}
                          className="px-2.5 h-8 rounded-[6px] border border-[#E5E7EB]"
                        >
                          Grace {ext}
                        </button>
                      ))}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 font-medium text-slate-900">Palm Beach Villa</td>
                    <td className={`py-3 text-slate-600 ${num}`}>Pro · 310 Invoices</td>
                    <td className="py-3"><span className="px-2 py-0.5 rounded-[6px] bg-slate-100 text-slate-700 font-medium">Stage 4: Deep Vault (Day 112)</span></td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => setGraceExtendedToast("Palm Beach Villa restored from Deep Archive Vault with 100% of 310 invoices intact!")}
                        className="px-3 h-8 rounded-[6px] text-white font-medium"
                        style={{ backgroundColor: "var(--accent-primary)" }}
                      >
                        Unarchive Dashboard
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {saTab === "slips" && (
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3 text-[14px]">
            <div className="text-[15px] font-semibold text-slate-900">Support Chat Bank Transfer Slip Verification Queue (&le; 15MB)</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center p-4 rounded-[10px] border border-[#E5E7EB]">
              <div className="space-y-1.5 text-[13px]">
                <div className="font-semibold text-slate-900">Slip #SLIP-8841 · UK Super (Nimal Kasun)</div>
                <div>File: <code>combank_renewal_slip.pdf</code> (412 KB · Sent via Embedded Support Chat)</div>
                <div>Requested Plan: <strong>Growth Monthly (LKR 7,500.00)</strong></div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                {slipApproved ? (
                  <span className="px-3 py-1.5 rounded-[6px] bg-emerald-50 text-emerald-700 text-[13px] font-medium">
                    Approved — Plan Activated & Celebratory Welcome Banner Triggered!
                  </span>
                ) : (
                  <>
                    <button className="h-9 px-3.5 rounded-[8px] border border-red-200 text-red-700 text-[13px] font-medium">Reject with Note</button>
                    <button
                      onClick={() => setSlipApproved(true)}
                      className="h-9 px-4 rounded-[8px] text-[13px] font-medium text-white"
                      style={{ backgroundColor: "var(--accent-primary)" }}
                    >
                      Approve Slip & Activate Plan
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {saTab === "bi" && (
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
            <div className="text-[15px] font-semibold text-slate-900">Executive Industry BI Benchmarking Table</div>
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-slate-500 border-b border-[#E5E7EB]">
                  <th className="py-2">Industry Category</th>
                  <th className="py-2 text-right">Active Orgs</th>
                  <th className="py-2 text-right">Retention %</th>
                  <th className="py-2 text-right">Monthly GMV</th>
                  <th className="py-2 text-right">SaaS MRR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                <tr><td className="py-2.5 font-medium">Supermarkets & Grocery</td><td className={`py-2.5 text-right ${num}`}>148</td><td className={`py-2.5 text-right text-emerald-700 font-medium ${num}`}>96.4%</td><td className={`py-2.5 text-right ${num}`}>LKR 412M</td><td className={`py-2.5 text-right font-semibold ${num}`}>LKR 1.42M</td></tr>
                <tr><td className="py-2.5 font-medium">Hardware, Paint & Trade</td><td className={`py-2.5 text-right ${num}`}>92</td><td className={`py-2.5 text-right text-emerald-700 font-medium ${num}`}>94.1%</td><td className={`py-2.5 text-right ${num}`}>LKR 285M</td><td className={`py-2.5 text-right font-semibold ${num}`}>LKR 890K</td></tr>
                <tr><td className="py-2.5 font-medium">Restaurants & Bakeries</td><td className={`py-2.5 text-right ${num}`}>116</td><td className={`py-2.5 text-right text-emerald-700 font-medium ${num}`}>91.8%</td><td className={`py-2.5 text-right ${num}`}>LKR 198M</td><td className={`py-2.5 text-right font-semibold ${num}`}>LKR 960K</td></tr>
                <tr><td className="py-2.5 font-medium">Auto Parts & Workshops</td><td className={`py-2.5 text-right ${num}`}>74</td><td className={`py-2.5 text-right text-emerald-700 font-medium ${num}`}>93.2%</td><td className={`py-2.5 text-right ${num}`}>LKR 164M</td><td className={`py-2.5 text-right font-semibold ${num}`}>LKR 610K</td></tr>
              </tbody>
            </table>
          </div>
        )}

        {saTab === "remote" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13px]">
            <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
              <div className="font-semibold text-[14px] text-slate-900">1. Restricted URL Slug Rename & Custom Fee Override</div>
              <div>
                <label className="block text-slate-500 mb-1">Workspace Slug (Creates 301 Redirect from old slug)</label>
                <div className="flex gap-2">
                  <input value={slugInput} onChange={(e) => setSlugInput(e.target.value)} className="flex-1 h-9 px-3 border border-[#E5E7EB] rounded-[6px]" />
                  <button onClick={() => setSlugSaved(true)} className="h-9 px-3.5 rounded-[6px] text-white font-medium" style={{ backgroundColor: "var(--accent-primary)" }}>
                    {slugSaved ? "Renamed" : "Rename"}
                  </button>
                </div>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-[#E5E7EB]">
                <span>Custom Negotiated Monthly Fee Override</span>
                <input defaultValue="6500.00" className={`w-28 h-8 px-2 text-right border border-[#E5E7EB] rounded-[6px] ${num}`} />
              </div>
            </div>

            <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
              <div className="font-semibold text-[14px] text-slate-900">2. Primary Ownership Transfer & Dual-Dashboard Log</div>
              <p className="text-slate-600">
                Requires verified legal board resolution / ID check. Demotes outgoing Primary Owner to Co-Owner or Revoked and records Dual-Dashboard Forensic Audit entry.
              </p>
              <button className="h-9 px-4 rounded-[8px] border border-[#E5E7EB] font-medium">Initiate Legal Ownership Transfer</button>
            </div>
          </div>
        )}

        {saTab === "engines" && (
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
            <div className="text-[15px] font-semibold text-slate-900">
              Live &lt;200ms WebSocket Feature & Engine Switchboard — UK Super
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 divide-y divide-[#E5E7EB]">
              {[
                { key: "engine1_pos", label: "Engine 1: Fast Counter POS & Scale" },
                { key: "engine2_showroom", label: "Engine 2: Showroom, Matrix & B2B Trade" },
                { key: "engine3_fnb", label: "Engine 3: Hospitality Floor Map & KOT" },
                { key: "engine4_booking", label: "Engine 4: Calendar, Rental & Gaming Timer" },
                { key: "engine5_jobcards", label: "Engine 5: Workshop Job Cards Kanban" },
                { key: "engine6_clinical", label: "Engine 6: Clinical Queue, Rx & Lab" },
                { key: "engine7_members", label: "Engine 7: Memberships & Retainers" },
                { key: "crm_loyalty", label: "CRM, Loyalty, 3-Order Credit & Vouchers" },
              ].map((eng) => (
                <ToggleSwitch
                  key={eng.key}
                  checked={Boolean(toggles.enabledEngines[eng.key])}
                  onChange={(v) =>
                    onUpdateToggles((p) => ({
                      ...p,
                      enabledEngines: { ...p.enabledEngines, [eng.key]: v },
                    }))
                  }
                  label={eng.label}
                  description="Updates connected counters immediately"
                />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // SCREEN 34: COMPLETE 4-TIER WARNINGS & ANTI-SCRAPING THREAT ALERTS
  // ============================================================================
  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
        <div className="text-[15px] font-semibold text-slate-900">Tier 1 — Simple Inline Warnings (Non-Blocking)</div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[13px]">
          {[
            "Low stock: Only 3 units remaining in HQ branch.",
            "Batch B241 expires in 6 days (07/12/2026).",
            "Customer has 2/3 Completed Orders — 1 more order unlocks credit.",
            "Offline — Credit limit unverified against other branches.",
          ].map((msg) => (
            <div key={msg} className="flex items-start gap-2 rounded-[8px] border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" strokeWidth={1.5} />
              <span>{msg}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-2.5 text-[13px]">
        <div className="text-[15px] font-semibold text-slate-900">Tier 2 — Persistent Top Status Strips & Anti-Scraping Threat Alert</div>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-red-200 bg-red-50/80 px-3.5 py-2.5 text-red-900">
          <span className="inline-flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 text-red-600" strokeWidth={1.5} />
            <span><strong>Anti-Scraping Threat:</strong> 5 abandoned customer lookups on POS-02. Search auto-locked.</span>
          </span>
          <div className="flex gap-1.5">
            <button className="px-2.5 py-1 rounded bg-white border border-red-200 text-[12px] font-medium">Investigate</button>
            <button className="px-2.5 py-1 rounded bg-white border border-red-200 text-[12px] font-medium">Unlock</button>
            <button className="px-2.5 py-1 rounded bg-red-600 text-white text-[12px] font-medium">Freeze Terminal</button>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-[8px] border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-amber-900">
          <Banknote className="w-4 h-4 shrink-0 text-amber-600" strokeWidth={1.5} />
          <span>Cash drawer exceeds LKR 50,000 threshold — perform Safe Cash Drop ({toggles.safeDropHardBlock ? "Hard Block Active" : "Soft Reminder"}).</span>
        </div>
        <div className="flex items-center gap-2 rounded-[8px] border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-amber-900">
          <WifiOff className="w-4 h-4 shrink-0 text-amber-600" strokeWidth={1.5} />
          <span>Offline Mode — 4 bills queued locally (OFFLINE-POS01-0001..0004).</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-2.5">
          <div className="text-[15px] font-semibold text-slate-900">Tier 3 — Toasts & Double-Tap Lock</div>
          <div className="flex items-center gap-2 rounded-[8px] border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-[13px] text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span>Cart #01 auto-held on staff switch (F9 to recall)</span>
          </div>
          <button disabled className="h-10 px-4 rounded-[8px] text-[13px] font-medium text-white opacity-75 inline-flex items-center gap-1.5" style={{ backgroundColor: "var(--accent-primary)" }}>
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
            <span>Processing Settlement...</span>
          </button>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-2.5">
          <div className="text-[15px] font-semibold text-slate-900">Tier 4 — Statutory Hard Block (No PIN Override)</div>
          <div className="flex items-start gap-2 rounded-[8px] border border-red-200 bg-red-50/70 p-3 text-[13px] text-red-800">
            <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" strokeWidth={1.5} />
            <span><strong>Government MRP Ceiling Blocked:</strong> Entered price LKR 920.00 exceeds statutory MRP LKR 880.00 (Cannot be overridden by Manager PIN).</span>
          </div>
        </div>
      </div>
    </div>
  );
}
