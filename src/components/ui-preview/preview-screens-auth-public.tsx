"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Lock,
  MailCheck,
  Search,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import { PreviewStateMode } from "./preview-theme";

const num = "tabular-nums";

const ALL_16_INDUSTRY_SAMPLES = [
  { cat: "01. Retail", name: "Supermarkets & Grocery Stores", meta: "Engine 1 · Live Scale · FEFO · Negative Recon" },
  { cat: "02. Electronics", name: "Mobile Phone & Computer Shops", meta: "Engine 1+5 · IMEI/Serial · Repair Job Cards" },
  { cat: "03. Hardware", name: "Hardware, Paint & Building Materials", meta: "Engine 2 · Continuous m/kg · Custom Paint Tint" },
  { cat: "04. Auto", name: "Auto Spare Parts & Workshops", meta: "Engine 2+5 · 5-Attr Make/Model/Year · Job Cards" },
  { cat: "05. Apparel", name: "Clothing, Footwear & Tailoring", meta: "Engine 1+2 · Size × Color Matrix · Barcode Tags" },
  { cat: "06. Pharmacy", name: "Pharmacies & Medical Supplies", meta: "Engine 1 · Hard MRP Block · FEFO Expiry" },
  { cat: "07. Jewelry", name: "Jewelry & Watch Stores", meta: "Engine 2 · Karat/Weight · Old Gold Buyback" },
  { cat: "08. F&B", name: "Restaurants, Cafes & Bakeries", meta: "Engine 3 · Floor Map · Multi-KOT · Batch Run" },
  { cat: "09. Hospitality", name: "Hotels, Villas & Guest Houses", meta: "Engine 4 · Calendar · Room Folio · Deposits" },
  { cat: "10. Rentals", name: "Vehicle, Camera & Tool Rentals", meta: "Engine 4 · 15m Hold · <=6h Late Return Waiver" },
  { cat: "11. Gaming", name: "Gaming Cafes, Turf & Snooker", meta: "Engine 4 · Live Station Timer · Snack Add-Ons" },
  { cat: "12. Salon/Spa", name: "Salons, Barbershops & Spas", meta: "Engine 4+1 · Stylist Commission · Chair Booking" },
  { cat: "13. Healthcare", name: "Medical, Dental & Vet Clinics", meta: "Engine 6 · Token Queue · Doctor Rx · Lab PIN" },
  { cat: "14. Wholesale", name: "FMCG & Industrial Distributors", meta: "Engine 2 · Quote->SO->DN->Inv · 3-Order Credit" },
  { cat: "15. Education", name: "Tuition Academies, Gyms & Clubs", meta: "Engine 7 · RFID/QR Card Scan · Monthly Dues" },
  { cat: "16. Agencies", name: "Law, Accounting & Property Leases", meta: "Engine 7+2 · Trust Retainers · Recurring Billing" },
];

export function PreviewScreensAuthPublic({
  screenId,
  stateMode,
}: {
  screenId: string;
  stateMode: PreviewStateMode;
}) {
  const [showPw, setShowPw] = useState(false);
  const [trialTab, setTrialTab] = useState<"plans" | "day8" | "frozen" | "slip">("plans");
  const [annualBilling, setAnnualBilling] = useState(true);
  const [regYes, setRegYes] = useState(true);
  const [bizSearch, setBizSearch] = useState("");
  const [selectedBiz, setSelectedBiz] = useState(0);
  const [slipUploaded, setSlipUploaded] = useState(false);

  const filteredIndustries = ALL_16_INDUSTRY_SAMPLES.filter(
    (x) =>
      x.name.toLowerCase().includes(bizSearch.toLowerCase()) ||
      x.cat.toLowerCase().includes(bizSearch.toLowerCase()) ||
      x.meta.toLowerCase().includes(bizSearch.toLowerCase()),
  );

  if (screenId === "auth-login") {
    return (
      <div className="min-h-[660px] bg-[#F9FAFB] flex items-center justify-center p-4">
        <div className="w-full max-w-[420px] bg-white border border-[#E5E7EB] rounded-[12px] p-7 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex justify-center mb-6">
            <img src="/stackies-logo.jpg" alt="Stackies" className="h-14 w-auto object-contain" />
          </div>
          <h1 className="text-[20px] font-semibold tracking-tight text-slate-900 text-center">
            Sign in to Stackies
          </h1>
          <p className="text-[14px] text-slate-500 text-center mt-1 mb-6">
            Enter your email and password to open your workspace
          </p>

          {stateMode === "warning" && (
            <div className="mb-4 flex items-start gap-2 rounded-[8px] border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-[13px] text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" strokeWidth={1.5} />
              <span>Caps Lock is active. Verify your password before submitting.</span>
            </div>
          )}
          {stateMode === "modal" && (
            <div className="mb-4 flex items-start gap-2 rounded-[8px] border border-red-200 bg-red-50/80 px-3.5 py-2.5 text-[13px] text-red-800">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" strokeWidth={1.5} />
              <span>Invalid email or password. 4 attempts remaining before temporary lock.</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Email</label>
              <input
                type="email"
                defaultValue="owner@uksuper.lk"
                className="w-full h-11 px-3.5 text-[14px] bg-white border border-[#E5E7EB] rounded-[8px] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[13px] font-medium text-slate-700">Password</label>
                <span className="text-[13px] font-medium cursor-pointer" style={{ color: "var(--accent-text)" }}>
                  Forgot password?
                </span>
              </div>
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"}
                  defaultValue="••••••••••••"
                  className="w-full h-11 pl-3.5 pr-10 text-[14px] bg-white border border-[#E5E7EB] rounded-[8px] focus:outline-none focus:border-[var(--accent-primary)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                >
                  {showPw ? <EyeOff className="w-4 h-4" strokeWidth={1.5} /> : <Eye className="w-4 h-4" strokeWidth={1.5} />}
                </button>
              </div>
            </div>
            <button
              className="w-full h-11 rounded-[8px] text-[14px] font-medium text-white transition-colors"
              style={{ backgroundColor: "var(--accent-primary)" }}
            >
              Sign in
            </button>
          </div>

          <div className="mt-5 pt-4 border-t border-[#E5E7EB] text-center text-[13px] text-slate-500">
            New to Stackies?{" "}
            <span className="font-medium cursor-pointer" style={{ color: "var(--accent-text)" }}>
              Create an account
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (screenId === "auth-signup") {
    return (
      <div className="min-h-[660px] bg-[#F9FAFB] flex items-center justify-center p-4">
        <div className="w-full max-w-[420px] bg-white border border-[#E5E7EB] rounded-[12px] p-7">
          <div className="flex justify-center mb-5">
            <img src="/stackies-logo.jpg" alt="Stackies" className="h-14 w-auto object-contain" />
          </div>
          <h1 className="text-[20px] font-semibold tracking-tight text-slate-900 text-center">Create your account</h1>
          <p className="text-[14px] text-slate-500 text-center mt-1 mb-5">
            Full Pro features unlocked immediately. Zero credit card required.
          </p>
          <div className="space-y-4">
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Full Name</label>
              <input defaultValue="Nimal Kasun" className="w-full h-11 px-3.5 text-[14px] border border-[#E5E7EB] rounded-[8px]" />
            </div>
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Work Email</label>
              <input defaultValue="owner@uksuper.lk" className="w-full h-11 px-3.5 text-[14px] border border-[#E5E7EB] rounded-[8px]" />
            </div>
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Password (Min 10 characters)</label>
              <input type="password" defaultValue="••••••••••••" className="w-full h-11 px-3.5 text-[14px] border border-[#E5E7EB] rounded-[8px]" />
            </div>
            <button
              className="w-full h-11 rounded-[8px] text-[14px] font-medium text-white"
              style={{ backgroundColor: "var(--accent-primary)" }}
            >
              Create Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (screenId === "auth-verify") {
    return (
      <div className="min-h-[660px] bg-[#F9FAFB] flex items-center justify-center p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-[820px] w-full">
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-6 space-y-4">
            <div className="w-10 h-10 rounded-[8px] flex items-center justify-center" style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-text)" }}>
              <MailCheck className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <h2 className="text-[18px] font-semibold text-slate-900">Check your inbox</h2>
            <p className="text-[14px] text-slate-600">
              We sent a verification link via Resend to <span className="font-medium text-slate-900">owner@uksuper.lk</span>.
            </p>
            <button className="h-10 px-4 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium text-slate-700">
              Resend verification email
            </button>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-6 space-y-4">
            <div className="w-10 h-10 rounded-[8px] flex items-center justify-center bg-emerald-50 text-emerald-700">
              <ShieldCheck className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <h2 className="text-[18px] font-semibold text-slate-900">Confirm verification</h2>
            <p className="text-[14px] text-slate-600">
              Scanner-proof two-step confirmation protects single-use tokens from corporate mail bots.
            </p>
            <button className="w-full h-10 rounded-[8px] text-[14px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
              Confirm & Continue
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (screenId === "auth-reset") {
    return (
      <div className="min-h-[660px] bg-[#F9FAFB] flex items-center justify-center p-4">
        <div className="w-full max-w-[420px] bg-white border border-[#E5E7EB] rounded-[12px] p-7 space-y-4">
          <div className="flex justify-center mb-2">
            <img src="/stackies-logo.jpg" alt="Stackies" className="h-12 w-auto object-contain" />
          </div>
          <h1 className="text-[19px] font-semibold text-slate-900 text-center">Set a new password</h1>
          <p className="text-[13px] text-slate-500 text-center">
            Confirmed recovery session active for 15 minutes. Invalidates other stolen sessions on save.
          </p>
          <div>
            <label className="block text-[13px] font-medium text-slate-700 mb-1.5">New Password</label>
            <input type="password" defaultValue="••••••••••••" className="w-full h-11 px-3.5 text-[14px] border border-[#E5E7EB] rounded-[8px]" />
          </div>
          <div>
            <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Confirm Password</label>
            <input type="password" defaultValue="••••••••••••" className="w-full h-11 px-3.5 text-[14px] border border-[#E5E7EB] rounded-[8px]" />
          </div>
          <button className="w-full h-11 rounded-[8px] text-[14px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
            Update Password
          </button>
        </div>
      </div>
    );
  }

  if (screenId === "onboarding-60s") {
    return (
      <div className="min-h-[660px] bg-[#F9FAFB] flex items-center justify-center p-4">
        <div className="w-full max-w-[880px] bg-white border border-[#E5E7EB] rounded-[12px] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-4">
            <div className="flex items-center gap-3">
              <img src="/stackies-logo.jpg" alt="Stackies" className="h-11 w-auto object-contain" />
              <span className="text-[13px] text-slate-500">Quick 60-Second Store Setup</span>
            </div>
            <span className="text-[12px] px-3 py-1 rounded-[6px] font-medium" style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-text)" }}>
              7-Day Full Pro Trial · No Card Needed
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Business Trading Name</label>
              <input defaultValue="UK Super" className="w-full h-11 px-3.5 text-[14px] border border-[#E5E7EB] rounded-[8px]" />
              <p className="text-[12px] text-emerald-700 mt-1">
                Workspace URL: <strong>stackies.stack37.com/tenant/uk-super</strong> (Available · Reserved words blocked)
              </p>
            </div>
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Country Pack & Immutable Base Currency (6 Launch Regions)</label>
              <select className="w-full h-11 px-3.5 text-[14px] border border-[#E5E7EB] rounded-[8px] bg-white">
                <option>Sri Lanka — LKR (Rs.) · Asia/Colombo · DD/MM/YYYY · VAT + SSCL</option>
                <option>Singapore — SGD (S$) · Asia/Singapore · DD/MM/YYYY · GST 9%</option>
                <option>United Kingdom — GBP (£) · Europe/London · DD/MM/YYYY · VAT 20%</option>
                <option>United States — USD ($) · America/New_York · MM/DD/YYYY · State+County</option>
                <option>Australia — AUD (A$) · Australia/Sydney · DD/MM/YYYY · GST 10%</option>
                <option>India — INR (₹) · Asia/Kolkata · DD/MM/YYYY · CGST+SGST / IGST</option>
              </select>
            </div>
          </div>

          <div className="p-4 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[14px] font-medium text-slate-900">Is this business legally registered?</div>
              <div className="text-[13px] text-slate-500">
                TIN & BRN are optional on Day 1 (progressive Day-2 dashboard reminder if left blank).
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setRegYes(false)}
                className="px-3.5 h-9 rounded-[6px] border text-[13px] font-medium"
                style={!regYes ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" } : { backgroundColor: "#fff", borderColor: "#E5E7EB" }}
              >
                Unregistered / Sole Trader
              </button>
              <button
                onClick={() => setRegYes(true)}
                className="px-3.5 h-9 rounded-[6px] border text-[13px] font-medium"
                style={regYes ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" } : { backgroundColor: "#fff", borderColor: "#E5E7EB" }}
              >
                Registered · (Pvt) Ltd / Partnership
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[13px] font-medium text-slate-700">
                Select Business Profile (16 Categories · 67 Sub-Businesses · Auto-Seeds HQ, CoA, Roles & INV-01/12/2026-001)
              </div>
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" strokeWidth={1.5} />
                <input
                  value={bizSearch}
                  onChange={(e) => setBizSearch(e.target.value)}
                  placeholder="Filter all 16 industry groups..."
                  className="w-full h-9 pl-8 pr-3 text-[13px] border border-[#E5E7EB] rounded-[8px]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-[250px] overflow-y-auto pr-1">
              {filteredIndustries.map((t, idx) => (
                <button
                  type="button"
                  key={t.name}
                  onClick={() => setSelectedBiz(idx)}
                  className="p-2.5 rounded-[8px] border text-[13px] text-left transition-colors"
                  style={
                    selectedBiz === idx
                      ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)" }
                      : { backgroundColor: "#fff", borderColor: "#E5E7EB" }
                  }
                >
                  <div className="text-[11px] font-medium text-slate-500">{t.cat}</div>
                  <div className="font-medium text-slate-900 mt-0.5 leading-snug">{t.name}</div>
                  <div className="text-[11px] text-slate-500 mt-1 leading-snug">{t.meta}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5E7EB]">
            <span className="text-[12px] text-slate-500">
              Uploads guard: Logo/Images &le; 10MB (PNG/JPG/WebP) · Docs &le; 15MB PDF (.ai/.psd/.eps/.cdr blocked)
            </span>
            <button className="px-5 h-11 rounded-[8px] text-[14px] font-medium text-white inline-flex items-center gap-1.5" style={{ backgroundColor: "var(--accent-primary)" }}>
              <span>Provision Workspace & Open POS</span>
              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (screenId === "trial-7plus7") {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "plans", label: "3-Plan Comparison (Starter / Growth / Pro)" },
            { id: "day8", label: "Day 8 · Claim Extra +7 Free Days" },
            { id: "frozen", label: "Days 31-90 · Frozen Read-Only & CSV Export" },
            { id: "slip", label: "Card & Bank Slip Upload (<=15MB)" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTrialTab(t.id as typeof trialTab)}
              className="px-3.5 h-9 rounded-[6px] text-[13px] font-medium border"
              style={trialTab === t.id ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" } : { backgroundColor: "#fff", borderColor: "#E5E7EB", color: "#475569" }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-6">
          {trialTab === "plans" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[17px] font-semibold text-slate-900">Owner Billing & Plan Selection</div>
                  <div className="text-[13px] text-slate-500">0% counter transaction fee across all tiers · Flat predictable SaaS pricing</div>
                </div>
                <div className="flex items-center gap-1 bg-[#F9FAFB] border border-[#E5E7EB] p-1 rounded-[8px] text-[13px]">
                  <button
                    onClick={() => setAnnualBilling(false)}
                    className={`px-3 py-1 rounded-[6px] font-medium ${!annualBilling ? "bg-white border border-[#E5E7EB] text-slate-900" : "text-slate-600"}`}
                  >
                    Monthly
                  </button>
                  <button
                    onClick={() => setAnnualBilling(true)}
                    className={`px-3 py-1 rounded-[6px] font-medium ${annualBilling ? "bg-white border border-[#E5E7EB] text-slate-900" : "text-slate-600"}`}
                  >
                    Annual (Save 20%)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    tier: "Starter",
                    price: annualBilling ? "LKR 3,900" : "LKR 4,900",
                    sub: "Single counter & essential stock",
                    features: ["1 HQ Branch · 2 Registers", "Fast Counter POS & Thermal Print", "Basic Inventory & Daily Z-Report", "Standard Support Chat"],
                    popular: false,
                  },
                  {
                    tier: "Growth",
                    price: annualBilling ? "LKR 6,000" : "LKR 7,500",
                    sub: "Full store, CRM, loyalty & accounting",
                    features: ["Up to 3 Branches · 6 Terminals", "CRM, Loyalty, 3-Order Credit & Vouchers", "PO -> GRN -> Vendor Bills & CoA", "Uber / PickMe Channel Reconciliation"],
                    popular: true,
                  },
                  {
                    tier: "Pro Multi-Branch",
                    price: annualBilling ? "LKR 11,900" : "LKR 14,900",
                    sub: "Multi-facility, BOM, serials & API",
                    features: ["Unlimited Branches & Warehouses", "All 7 FOH Engines + Recipe BOM", "Role-Stacking, Remote Approval & Audit", "Priority 20m Diagnostic Support"],
                    popular: false,
                  },
                ].map((p) => (
                  <div
                    key={p.tier}
                    className="rounded-[12px] border p-5 flex flex-col justify-between space-y-4"
                    style={p.popular ? { borderColor: "var(--accent-primary)", backgroundColor: "var(--accent-soft)" } : { borderColor: "#E5E7EB", backgroundColor: "#FFFFFF" }}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[16px] font-semibold text-slate-900">{p.tier}</span>
                        {p.popular && (
                          <span className="px-2.5 py-0.5 rounded-[6px] text-[11px] font-semibold text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
                            Recommended
                          </span>
                        )}
                      </div>
                      <div>
                        <span className={`text-[24px] font-semibold text-slate-900 ${num}`}>{p.price}</span>
                        <span className="text-[13px] text-slate-500"> / mo</span>
                      </div>
                      <p className="text-[13px] text-slate-600">{p.sub}</p>
                      <ul className="space-y-2 pt-2 border-t border-[#E5E7EB] text-[13px] text-slate-700">
                        {p.features.map((f) => (
                          <li key={f} className="flex items-start gap-2">
                            <Check className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--accent-primary)" }} strokeWidth={2} />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <button
                      onClick={() => setTrialTab("slip")}
                      className="w-full h-10 rounded-[8px] text-[13px] font-medium"
                      style={
                        p.popular
                          ? { backgroundColor: "var(--accent-primary)", color: "#FFFFFF" }
                          : { backgroundColor: "#FFFFFF", border: "1px solid #E5E7EB", color: "#0F172A" }
                      }
                    >
                      Select {p.tier}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {trialTab === "day8" && (
            <div className="max-w-[460px] mx-auto border rounded-[12px] p-6 text-center space-y-3" style={{ borderColor: "var(--accent-border)" }}>
              <span className="inline-block px-3 py-1 rounded-[6px] text-[12px] font-medium" style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-text)" }}>
                Day 8 Rescue Offer · Zero Card Required
              </span>
              <div className="text-[18px] font-semibold text-slate-900">Need a little more time setting up?</div>
              <p className="text-[14px] text-slate-600">
                Your initial 7-day trial ended yesterday. Claim <strong>7 extra full Pro days completely free</strong> with 1 click—no payment details needed.
              </p>
              <button className="w-full h-10 rounded-[8px] text-[14px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
                Claim Extra 7 Free Days (Days 8–14)
              </button>
            </div>
          )}

          {trialTab === "frozen" && (
            <div className="max-w-[520px] mx-auto border border-red-200 bg-red-50/40 rounded-[12px] p-6 text-center space-y-3">
              <Lock className="w-6 h-6 text-red-600 mx-auto" strokeWidth={1.5} />
              <div className="text-[17px] font-semibold text-red-900">Stage 3: Workspace Frozen Read-Only (Days 31–90)</div>
              <p className="text-[14px] text-slate-600">
                New POS sales and edits are paused after your 30-day active grace period. All historical invoices, ledgers, and tax records remain 100% safe and never deleted.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-2 justify-center">
                <button className="h-10 px-4 rounded-[8px] border border-[#E5E7EB] bg-white text-[13px] font-medium text-slate-700 inline-flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4" strokeWidth={1.5} />
                  <span>Export Watermarked CSV / Tax Archive</span>
                </button>
                <button onClick={() => setTrialTab("slip")} className="h-10 px-5 rounded-[8px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
                  Pay & Instant Restore (Welcome Back)
                </button>
              </div>
            </div>
          )}

          {trialTab === "slip" && (
            <div className="max-w-[500px] mx-auto border border-[#E5E7EB] rounded-[12px] p-6 space-y-4">
              <div className="text-[16px] font-semibold text-slate-900">Activate Subscription — Card or Bank Transfer Slip</div>
              <div className="p-3.5 rounded-[8px] border border-[#E5E7EB] bg-[#F9FAFB] text-[13px] flex justify-between">
                <span>Growth Plan · Up to 3 Branches (0% counter fee)</span>
                <span className={`font-semibold ${num}`}>LKR 7,500.00 / mo</span>
              </div>
              <div
                onClick={() => setSlipUploaded(true)}
                className="border-2 border-dashed border-[#E5E7EB] hover:border-slate-400 cursor-pointer rounded-[10px] p-5 text-center space-y-1.5"
              >
                <Upload className="w-5 h-5 text-slate-400 mx-auto" strokeWidth={1.5} />
                <div className="text-[13px] font-medium text-slate-800">
                  {slipUploaded ? "combank_transfer_7500.pdf (412 KB · Verified <= 15MB)" : "Click to Upload Bank Transfer Slip (PDF / JPG / PNG <= 15MB)"}
                </div>
                <div className="text-[12px] text-slate-500">Routes directly to STACK37 Support Chat & Super-Admin Slip Queue</div>
              </div>
              <div className="flex gap-2">
                <button className="flex-1 h-10 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium">Pay via Stripe / PayHere</button>
                <button className="flex-1 h-10 rounded-[8px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
                  {slipUploaded ? "Slip Submitted to Support" : "Submit Bank Slip"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (screenId === "public-invoice") {
    return (
      <div className="min-h-[660px] bg-[#F9FAFB] p-4 sm:p-8 flex justify-center">
        <div className="w-full max-w-[600px] bg-white border border-[#E5E7EB] rounded-[12px] p-6 space-y-5 h-fit">
          <div className="flex items-start justify-between gap-4 border-b border-[#E5E7EB] pb-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Formal B2B Tax Invoice</div>
              <div className="text-[17px] font-semibold text-slate-900 mt-0.5">UK Supermarket (Pvt) Ltd</div>
              <div className="text-[13px] text-slate-500">128 Galle Road, Colombo 03 · BRN PV0024189 · TIN 104829102-7000</div>
            </div>
            <div className="text-right">
              <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] bg-amber-50 border border-amber-200 text-amber-800 text-[12px] font-medium">
                Balance Due
              </span>
              <div className={`text-[13px] text-slate-600 mt-1 font-medium ${num}`}>INV-01/12/2026-142</div>
            </div>
          </div>

          <div className="text-[13px] text-slate-600 flex flex-wrap justify-between gap-2">
            <span>Billed to: <strong>Silva Contractors Ltd</strong> (TIN 109921044)</span>
            <span className="text-slate-500">stackies.app/inv-261201-142-k7m</span>
          </div>

          <table className="w-full text-[14px]">
            <thead>
              <tr className="text-left text-[12px] text-slate-500 border-b border-[#E5E7EB]">
                <th className="pb-2">Description</th>
                <th className="pb-2 text-right">Qty</th>
                <th className="pb-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              <tr><td className="py-2.5">Inverter A/C 12,000 BTU (SN-9948210 · 24m Warranty)</td><td className={`py-2.5 text-right ${num}`}>1</td><td className={`py-2.5 text-right ${num}`}>185,000.00</td></tr>
              <tr><td className="py-2.5">Copper Cable 2.5mm (Continuous Meter)</td><td className={`py-2.5 text-right ${num}`}>60.000 m</td><td className={`py-2.5 text-right ${num}`}>21,000.00</td></tr>
              <tr><td className="py-2.5 text-slate-500">SSCL (2.5%) + VAT (18%) Breakdown</td><td className="py-2.5 text-right">—</td><td className={`py-2.5 text-right ${num}`}>42,230.00</td></tr>
            </tbody>
          </table>

          <div className="border-t border-[#E5E7EB] pt-3 flex items-center justify-between">
            <span className="text-[14px] font-medium text-slate-700">Exact Unrounded Total Payable</span>
            <span className={`text-[21px] font-semibold text-slate-900 ${num}`}>LKR 248,230.00</span>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <button className="h-10 px-4 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium text-slate-700 inline-flex items-center gap-1.5">
              <Download className="w-4 h-4" strokeWidth={1.5} />
              <span>Download A4 PDF</span>
            </button>
            <button className="flex-1 h-10 rounded-[8px] text-[13px] font-medium text-white inline-flex items-center justify-center gap-1.5" style={{ backgroundColor: "var(--accent-primary)" }}>
              <CreditCard className="w-4 h-4" strokeWidth={1.5} />
              <span>Pay Now Online (Card / LankaQR)</span>
            </button>
          </div>
          <div className="text-center text-[12px] text-slate-400 pt-1">Powered by Stackies</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[660px] bg-[#F9FAFB] p-4 sm:p-8 flex justify-center">
      <div className="w-full max-w-[760px] bg-white border border-[#E5E7EB] rounded-[12px] p-6 space-y-5 h-fit">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
          <div>
            <div className="text-[17px] font-semibold text-slate-900">Customer Statement Portal · Silva Contractors Ltd</div>
            <div className="text-[13px] text-slate-500">OTP Verified Session · Completed Orders: <span className={num}>14</span> (Credit Eligible)</div>
          </div>
          <button className="h-10 px-4 rounded-[8px] text-[13px] font-medium text-white" style={{ backgroundColor: "var(--accent-primary)" }}>
            Pay Total Balance (LKR 48,000.00)
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-[8px] border border-[#E5E7EB]"><div className="text-[12px] text-slate-500">Total Outstanding</div><div className={`text-[18px] font-semibold mt-0.5 ${num}`}>48,000.00</div></div>
          <div className="p-3.5 rounded-[8px] border border-[#E5E7EB]"><div className="text-[12px] text-slate-500">0–30 Days Current</div><div className={`text-[18px] font-semibold mt-0.5 ${num}`}>32,000.00</div></div>
          <div className="p-3.5 rounded-[8px] border border-amber-200 bg-amber-50/50"><div className="text-[12px] text-amber-800">31–60 Days Overdue</div><div className={`text-[18px] font-semibold text-amber-900 mt-0.5 ${num}`}>16,000.00</div></div>
        </div>

        <table className="w-full text-[14px]">
          <thead>
            <tr className="text-left text-[12px] text-slate-500 border-b border-[#E5E7EB]">
              <th className="pb-2">Invoice #</th>
              <th className="pb-2">Date</th>
              <th className="pb-2">Status</th>
              <th className="pb-2 text-right">Due Amount</th>
              <th className="pb-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            <tr>
              <td className={`py-3 ${num}`}>INV-10/11/2026-088</td>
              <td className="py-3 text-slate-500">10/11/2026</td>
              <td className="py-3"><span className="px-2.5 py-0.5 rounded-[6px] bg-amber-50 text-amber-800 text-[12px] font-medium">Overdue</span></td>
              <td className={`py-3 text-right font-medium ${num}`}>16,000.00</td>
              <td className="py-3 text-right"><span className="text-[13px] font-medium cursor-pointer" style={{ color: "var(--accent-text)" }}>Pay Now</span></td>
            </tr>
            <tr>
              <td className={`py-3 ${num}`}>INV-28/11/2026-139</td>
              <td className="py-3 text-slate-500">28/11/2026</td>
              <td className="py-3"><span className="px-2.5 py-0.5 rounded-[6px] bg-slate-100 text-slate-700 text-[12px] font-medium">Due 28/12/2026</span></td>
              <td className={`py-3 text-right font-medium ${num}`}>32,000.00</td>
              <td className="py-3 text-right"><span className="text-[13px] font-medium cursor-pointer" style={{ color: "var(--accent-text)" }}>View PDF</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
