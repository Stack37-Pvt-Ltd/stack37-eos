"use client";

import React, { useState } from "react";
import {
  Gift,
  MessageSquare,
  QrCode,
  Send,
  ShieldAlert,
  Unlock,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { PreviewStateMode, WorkspaceTogglesState } from "./preview-theme";
import { TickCheckbox, ToggleSwitch } from "./preview-controls";

interface CrmTeamNotesProps {
  screenId: string;
  stateMode: PreviewStateMode;
  toggles: WorkspaceTogglesState;
  onUpdateToggles: React.Dispatch<React.SetStateAction<WorkspaceTogglesState>>;
  onOpenDrawer: (title: string, badge: string, rows: Array<{ label: string; value: string }>) => void;
}

const num = "tabular-nums";

function toTitleCase(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function isInvalidNamePart(part: string): string | null {
  const clean = part.trim();
  if (!clean) return "Required";
  if (clean.replace(/[^A-Za-z]/g, "").length < 2) {
    return "Initials like 'W.' are blocked (min 2 letters required)";
  }
  const lower = clean.toLowerCase();
  if (["www", "test", "abc", "xxx", "customer", "unknown"].includes(lower) || /^(.)\1{2,}$/.test(lower)) {
    return "Placeholder strings like 'www' or 'test' are rejected";
  }
  return null;
}

export function PreviewScreensCrmTeamNotes({
  screenId,
  toggles,
  onUpdateToggles,
  onOpenDrawer,
}: CrmTeamNotesProps) {
  // --- CRM State (Screen 22) ---
  const [crmTab, setCrmTab] = useState<"directory" | "register" | "merge" | "vouchers">("directory");
  const [firstName, setFirstName] = useState("kAsUn");
  const [lastName, setLastName] = useState("pErErA");
  const [phoneInput, setPhoneInput] = useState("0774821890");
  const [customers, setCustomers] = useState([
    {
      id: "CUS-001",
      name: "Kasun Perera",
      maskedPhone: "077••••890",
      tier: "VIP Retail",
      completedOrders: 6,
      points: 840,
      creditBalance: 14500,
      creditLimit: 50000,
    },
    {
      id: "CUS-002",
      name: "Silva Contractors Ltd",
      maskedPhone: "011••••420",
      tier: "Trade Wholesale (Tax-Exempt: OFF)",
      completedOrders: 14,
      points: 3200,
      creditBalance: 48000,
      creditLimit: 500000,
    },
    {
      id: "CUS-003",
      name: "Dilani Fernando",
      maskedPhone: "071••••312",
      tier: "Standard Retail",
      completedOrders: 2,
      points: 190,
      creditBalance: 0,
      creditLimit: 25000,
    },
  ]);
  const [mergedDone, setMergedDone] = useState(false);

  // --- Notes & Leave State (Screen 28) ---
  const [noteCategory, setNoteCategory] = useState("LEAVE_REQUEST");
  const [crossBranchModal, setCrossBranchModal] = useState(false);
  const [notesList, setNotesList] = useState([
    {
      id: "NOTE-109",
      category: "LEAVE_REQUEST",
      author: "Kamal Jayasuriya (Cashier · HQ)",
      title: "Medical Leave Request — 04/12/2026 to 05/12/2026 (2 Days)",
      body: "Scheduled dental surgery; shift swap arranged with Ruwan.",
      status: "PENDING",
    },
    {
      id: "NOTE-108",
      category: "SHIFT_HANDOVER",
      author: "Nimal Kasun (Manager · HQ)",
      title: "Evening Handover — Dairy Chiller #2 Restocked",
      body: "98 units of Anchor Butter B249 placed behind B241 (FEFO verified).",
      status: "LOGGED",
    },
    {
      id: "NOTE-107",
      category: "CASH_VARIANCE",
      author: "Sahan Bandara (Cashier · HQ)",
      title: "Shift #102 Coin Rounding Note (-LKR 20.00)",
      body: "Customer short 20 LKR on loose produce; acknowledged by Branch Manager.",
      status: "REVIEWED",
    },
  ]);

  // --- Team & Invite Employees State (Screen 29) ---
  const [teamTab, setTeamTab] = useState<"directory" | "invite" | "locked" | "audit">("invite");
  const [inviteName, setInviteName] = useState("Ruwan Dissanayake");
  const [inviteEmail, setInviteEmail] = useState("ruwan@uksuper.lk");
  const [inviteBranch, setInviteBranch] = useState("Headquarters (HQ)");
  const [ownershipTier, setOwnershipTier] = useState<"STAFF" | "CO_OWNER" | "TRANSFER_PRIMARY">("STAFF");
  const [stackedRoles, setStackedRoles] = useState({
    manager: false,
    cashier: true,
    operator: true,
    accountant: false,
  });
  const [quickExceptions, setQuickExceptions] = useState({
    stockCount: true,
    priceOverride: false,
    discounts: true,
    approveReturns: false,
  });
  const [exceptionExpiry, setExceptionExpiry] = useState("24h");
  const [inviteSentToast, setInviteSentToast] = useState(false);
  const [allSessionsKilled, setAllSessionsKilled] = useState(false);
  const [qrRevokedCount, setQrRevokedCount] = useState(1);
  const [lockedUsers, setLockedUsers] = useState([
    { id: "USR-09", name: "Tharindu Perera", role: "Cashier · HQ", reason: "5 Failed 6-Digit Quick PIN Attempts (PIN Locked)", time: "14 mins ago" },
    { id: "USR-12", name: "Malsha Silva", role: "Operator · Store 02", reason: "5 Failed Password Logins", time: "42 mins ago" },
  ]);

  // --- Support Chat & Bank Slip State (Screen 31) ---
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState([
    { sender: "client", name: "Nimal Kasun (Owner)", text: "Hi STACK37 team, we uploaded our Commercial Bank transfer slip for the Growth Plan renewal.", time: "10:14 AM" },
    { sender: "support", name: "STACK37 Billing & Support", text: "Received! Slip #SLIP-8841 (LKR 7,500.00) is verified in our queue. Need help checking thermal printer margins too?", time: "10:16 AM" },
  ]);
  const [grant20mDiag, setGrant20mDiag] = useState(true);
  const [problemReported, setProblemReported] = useState(false);
  const [bankSlipAttached, setBankSlipAttached] = useState(false);

  // ============================================================================
  // SCREEN 22: CRM & CUSTOMER MASTER
  // ============================================================================
  if (screenId === "crm-customers") {
    const firstErr = isInvalidNamePart(firstName);
    const lastErr = isInvalidNamePart(lastName);
    const normalizedPreview = `${toTitleCase(firstName)} ${toTitleCase(lastName)}`.trim();

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {[
              { id: "directory", label: "Customer Directory & Credit Gate" },
              { id: "register", label: "+ Register Customer (Title-Case Hygiene)" },
              { id: "merge", label: "Merge Duplicates" },
              { id: "vouchers", label: "Gift Vouchers & Loyalty Rules" },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setCrmTab(t.id as typeof crmTab)}
                className="px-3.5 h-9 rounded-[6px] text-[13px] font-medium border"
                style={
                  crmTab === t.id
                    ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" }
                    : { backgroundColor: "#fff", borderColor: "#E5E7EB", color: "#475569" }
                }
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 bg-white border border-[#E5E7EB] rounded-[8px] px-3 py-1.5">
            <span className="text-[12px] text-slate-600">Owner Credit Sales:</span>
            <ToggleSwitch
              checked={toggles.creditSalesEnabled}
              onChange={(v) => onUpdateToggles((prev) => ({ ...prev, creditSalesEnabled: v }))}
            />
          </div>
        </div>

        {crmTab === "directory" && (
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
              <div>
                <div className="text-[15px] font-semibold text-slate-900">
                  Organization Customer Master (Owner / Manager View · Customer Phone Protected)
                </div>
                <div className="text-[13px] text-slate-500">
                  Walk-in default: <strong>Customer Walking</strong> · Credit requires Registered Customer + <strong>&ge; {toggles.creditMinCompletedOrders} Completed Orders</strong> (eligible from Order #{toggles.creditMinCompletedOrders + 1})
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-[6px] bg-[#F9FAFB] border border-[#E5E7EB] text-[12px] text-slate-600">
                Cashier CSV Export: Strictly Blocked
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[14px]">
                <thead>
                  <tr className="text-left text-[12px] text-slate-500 border-b border-[#E5E7EB]">
                    <th className="py-2 font-medium">Customer</th>
                    <th className="py-2 font-medium">Tier</th>
                    <th className="py-2 text-right font-medium">Completed Orders</th>
                    <th className="py-2 text-right font-medium">Loyalty Points</th>
                    <th className="py-2 text-right font-medium">Credit Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {customers.map((c) => {
                    const eligible = toggles.creditSalesEnabled && c.completedOrders >= toggles.creditMinCompletedOrders;
                    return (
                      <tr
                        key={c.id}
                        className="cursor-pointer hover:bg-[#F9FAFB]"
                        onClick={() =>
                          onOpenDrawer(`${c.name} (${c.id})`, c.tier, [
                            { label: "Masked Phone (POS Safe)", value: c.maskedPhone },
                            { label: "Organization Past Orders", value: `${c.completedOrders} Completed Invoices` },
                            { label: "Loyalty Balance", value: `${c.points} pts (= LKR ${c.points}.00)` },
                            {
                              label: "3-Order Credit Gate",
                              value: !toggles.creditSalesEnabled
                                ? "Store Credit Switched OFF"
                                : eligible
                                  ? `ELIGIBLE (Order #${c.completedOrders + 1})`
                                  : `LOCKED (${c.completedOrders}/${toggles.creditMinCompletedOrders} Orders — Manager PIN Needed)`,
                            },
                            { label: "Current Credit Balance", value: `LKR ${c.creditBalance.toLocaleString()}.00` },
                            { label: "Internal Credit Limit (Hidden on Receipt)", value: `LKR ${c.creditLimit.toLocaleString()}.00` },
                          ])
                        }
                      >
                        <td className="py-3">
                          <div className="font-medium text-slate-900">{c.name}</div>
                          <div className={`text-[12px] text-slate-500 ${num}`}>{c.maskedPhone} · Click for Ledger & Orders</div>
                        </td>
                        <td className="py-3 text-[13px] text-slate-600">{c.tier}</td>
                        <td className={`py-3 text-right font-medium ${num}`}>{c.completedOrders}</td>
                        <td className="py-3 text-right">
                          <div className={`font-semibold text-slate-900 ${num}`}>{c.points} pts</div>
                          <div className="w-24 ml-auto h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                            <div className="h-full rounded-full" style={{ width: `${Math.min(100, (c.points / 1000) * 100)}%`, backgroundColor: "var(--accent-primary)" }} />
                          </div>
                        </td>
                        <td className="py-3 text-right">
                          {!toggles.creditSalesEnabled ? (
                            <span className="px-2.5 py-0.5 rounded-[6px] bg-slate-100 text-slate-600 text-[12px] font-medium">Credit OFF</span>
                          ) : eligible ? (
                            <span className="px-2.5 py-0.5 rounded-[6px] bg-emerald-50 text-emerald-700 text-[12px] font-medium">
                              Eligible · Bal {c.creditBalance.toLocaleString()}
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-[6px] bg-amber-50 text-amber-800 text-[12px] font-medium">
                              Gate: {c.completedOrders}/{toggles.creditMinCompletedOrders} Orders
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {crmTab === "register" && (
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 max-w-[680px] space-y-4">
            <div className="border-b border-[#E5E7EB] pb-3">
              <div className="text-[16px] font-semibold text-slate-900">Register Customer — Strict Name Hygiene & Title-Case</div>
              <div className="text-[13px] text-slate-500">
                Try typing <code>W.</code> or <code>www</code> below to verify real-time placeholder/initial rejection.
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">First Name (Min 2 Letters)</label>
                <input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full h-10 px-3 text-[14px] border border-[#E5E7EB] rounded-[8px]"
                />
                {firstErr && <p className="text-[12px] text-red-600 mt-1">{firstErr}</p>}
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Last Name (Min 2 Letters)</label>
                <input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full h-10 px-3 text-[14px] border border-[#E5E7EB] rounded-[8px]"
                />
                {lastErr && <p className="text-[12px] text-red-600 mt-1">{lastErr}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Mobile Phone Number (Unique per Org)</label>
                <input
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  className={`w-full h-10 px-3 text-[14px] border border-[#E5E7EB] rounded-[8px] ${num}`}
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Price Tier & Tax Profile</label>
                <select className="w-full h-10 px-3 text-[14px] border border-[#E5E7EB] rounded-[8px] bg-white">
                  <option>Standard Retail</option>
                  <option>VIP Loyalty</option>
                  <option>Trade Wholesale (B2B)</option>
                  <option>Diplomatic / Corporate Tax-Exempt</option>
                </select>
              </div>
            </div>

            <div className="p-3.5 rounded-[8px] bg-[#F9FAFB] border border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span>
                Normalized Saved Identity: <strong className="text-slate-900">{normalizedPreview || "—"}</strong>
              </span>
              <span className="text-slate-500">
                POS Masked View: <strong className={num}>{phoneInput.slice(0, 3)}••••{phoneInput.slice(-3)}</strong>
              </span>
            </div>

            <div className="flex justify-end">
              <button
                disabled={Boolean(firstErr || lastErr)}
                onClick={() => {
                  setCustomers((prev) => [
                    ...prev,
                    {
                      id: `CUS-00${prev.length + 1}`,
                      name: normalizedPreview,
                      maskedPhone: `${phoneInput.slice(0, 3)}••••${phoneInput.slice(-3)}`,
                      tier: "Standard Retail",
                      completedOrders: 0,
                      points: 0,
                      creditBalance: 0,
                      creditLimit: 25000,
                    },
                  ]);
                  setCrmTab("directory");
                }}
                className="h-10 px-5 rounded-[8px] text-[13px] font-medium text-white disabled:opacity-40 inline-flex items-center gap-1.5"
                style={{ backgroundColor: "var(--accent-primary)" }}
              >
                <UserPlus className="w-4 h-4" strokeWidth={1.5} />
                <span>Save Registered Customer</span>
              </button>
            </div>
          </div>
        )}

        {crmTab === "merge" && (
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 max-w-[680px] space-y-4">
            <div className="text-[15px] font-semibold text-slate-900">Safe Duplicate Customer Merge</div>
            <p className="text-[13px] text-slate-600">
              Combines duplicate customer records while preserving 100% of historical invoices, loyalty points, held deposits, and credit balances.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
              <div className="p-3.5 rounded-[8px] border border-[#E5E7EB]">
                <div className="text-slate-500">Primary Survivor Profile</div>
                <div className="font-semibold text-slate-900 mt-0.5">Kasun Perera (CUS-001)</div>
                <div className="text-slate-600 mt-1">6 Orders · 840 pts · Bal LKR 14,500</div>
              </div>
              <div className="p-3.5 rounded-[8px] border border-amber-200 bg-amber-50/50">
                <div className="text-amber-800">Duplicate Record to Fold In</div>
                <div className="font-semibold text-slate-900 mt-0.5">Kasun Perera Old # (CUS-019)</div>
                <div className="text-slate-600 mt-1">2 Orders · 160 pts · Deposit Held LKR 5,000</div>
              </div>
            </div>
            {mergedDone ? (
              <div className="p-3 rounded-[8px] bg-emerald-50 border border-emerald-200 text-[13px] text-emerald-800 font-medium">
                Merged cleanly: CUS-001 now holds 8 Completed Orders, 1,000 Loyalty Points, and LKR 5,000 Held Deposit.
              </div>
            ) : (
              <button
                onClick={() => setMergedDone(true)}
                className="h-10 px-4 rounded-[8px] text-[13px] font-medium text-white"
                style={{ backgroundColor: "var(--accent-primary)" }}
              >
                Merge into CUS-001 & Preserve History
              </button>
            )}
          </div>
        )}

        {crmTab === "vouchers" && (
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
              <div>
                <div className="text-[15px] font-semibold text-slate-900">Gift Vouchers (Partial Balance Carryover) & Non-Stacking Promos</div>
                <div className="text-[13px] text-slate-500">Unused voucher value carries forward automatically until customizable expiry date.</div>
              </div>
              <button className="h-9 px-3.5 rounded-[8px] text-[13px] font-medium text-white inline-flex items-center gap-1.5" style={{ backgroundColor: "var(--accent-primary)" }}>
                <Gift className="w-4 h-4" strokeWidth={1.5} />
                <span>+ Issue Gift Voucher</span>
              </button>
            </div>
            <div className="divide-y divide-[#E5E7EB] text-[14px]">
              <div className="py-3 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <span className={`font-semibold text-slate-900 ${num}`}>GV-2026-8841</span> · Issued LKR 5,000.00
                  <div className="text-[12px] text-slate-500">Used LKR 3,200.00 on INV-139 · Partial Carryover Active</div>
                </div>
                <div className="text-right">
                  <div className={`font-semibold text-emerald-700 ${num}`}>Remaining: LKR 1,800.00</div>
                  <div className="text-[12px] text-amber-700">Expires 19/12/2026 (18 days left)</div>
                </div>
              </div>
              <div className="py-3 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <span className={`font-semibold text-slate-900 ${num}`}>GV-2026-4102</span> · Issued LKR 2,500.00
                  <div className="text-[12px] text-slate-500">Expired automatically · Blocked at checkout</div>
                </div>
                <span className="px-2.5 py-0.5 rounded-[6px] bg-red-50 text-red-700 text-[12px] font-medium">Expired (0 days left)</span>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // SCREEN 28: OPERATIONAL NOTES & LEAVE APPROVALS (ANTI-POLITICS)
  // ============================================================================
  if (screenId === "notes-leave") {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[15px] font-semibold text-slate-900">
              Lightweight Operational Notes & Leave Requests
            </div>
            <div className="text-[13px] text-slate-500">
              Strictly structured official memos, shift handovers, cash variance notes, and 1-click Manager Leave approvals.
            </div>
          </div>
          <button
            onClick={() => {
              if (!toggles.allowCrossBranchNotes) setCrossBranchModal(true);
            }}
            className="h-9 px-3.5 rounded-[8px] border border-[#E5E7EB] text-[13px] font-medium text-slate-700"
          >
            {toggles.allowCrossBranchNotes ? "Send Cross-Branch Note (Enabled)" : "Try Messaging Another Branch (Restricted)"}
          </button>
        </div>

        {crossBranchModal && (
          <div className="rounded-[10px] border border-amber-200 bg-amber-50/80 p-4 flex flex-wrap items-center justify-between gap-3 text-[13px] text-amber-900">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" strokeWidth={1.5} />
              <div>
                <strong>Cross-Branch Direct Staff Messaging Disabled:</strong> Direct staff-to-staff notes across branches are turned OFF in Branch Settings to prevent workplace politics. Forward this official memo to your <strong>Branch Manager</strong> for inter-branch coordination.
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setCrossBranchModal(false)} className="h-8 px-3 rounded-[6px] bg-white border border-amber-300 font-medium">
                Forward to Branch Manager
              </button>
              <button onClick={() => setCrossBranchModal(false)} className="h-8 px-2.5 rounded-[6px] text-amber-800">
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3 h-fit">
            <div className="text-[14px] font-semibold text-slate-900">Submit Official Operational Entry</div>
            <div>
              <label className="block text-[12px] font-medium text-slate-600 mb-1">Official Category</label>
              <select
                value={noteCategory}
                onChange={(e) => setNoteCategory(e.target.value)}
                className="w-full h-10 px-3 text-[13px] border border-[#E5E7EB] rounded-[8px] bg-white"
              >
                <option value="LEAVE_REQUEST">Leave & Absence Request (Manager Approval)</option>
                <option value="SHIFT_HANDOVER">Shift Handover Note</option>
                <option value="CASH_VARIANCE">Cash Variance Explanation</option>
                <option value="STOCK_ISSUE">Damaged / Missing Stock Memo</option>
                <option value="GENERAL_MEMO">General Official Store Announcement</option>
              </select>
            </div>
            <input
              defaultValue={noteCategory === "LEAVE_REQUEST" ? "Half-Day Personal Leave — 10/12/2026" : "Chiller Temperature Check Logged"}
              className="w-full h-10 px-3 text-[13px] border border-[#E5E7EB] rounded-[8px]"
            />
            <textarea
              rows={3}
              defaultValue="Official operational details logged permanently to branch audit history."
              className="w-full p-3 text-[13px] border border-[#E5E7EB] rounded-[8px]"
            />
            <button
              onClick={() =>
                setNotesList((prev) => [
                  {
                    id: `NOTE-${110 + prev.length}`,
                    category: noteCategory,
                    author: "Logged Staff · HQ",
                    title: noteCategory === "LEAVE_REQUEST" ? "Half-Day Personal Leave — 10/12/2026" : "Official Operational Memo",
                    body: "Submitted via structured Operational Notes register.",
                    status: noteCategory === "LEAVE_REQUEST" ? "PENDING" : "LOGGED",
                  },
                  ...prev,
                ])
              }
              className="w-full h-10 rounded-[8px] text-[13px] font-medium text-white"
              style={{ backgroundColor: "var(--accent-primary)" }}
            >
              Log Official Entry
            </button>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
            <div className="text-[14px] font-semibold text-slate-900">Branch Notes & Leave Queue (HQ)</div>
            <div className="divide-y divide-[#E5E7EB]">
              {notesList.map((n) => (
                <div key={n.id} className="py-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-slate-500">
                      {n.id} · {n.category.replace("_", " ")} · {n.author}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-[6px] text-[11px] font-medium ${
                        n.status === "APPROVED"
                          ? "bg-emerald-50 text-emerald-700"
                          : n.status === "REJECTED"
                            ? "bg-red-50 text-red-700"
                            : n.status === "PENDING"
                              ? "bg-amber-50 text-amber-800"
                              : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {n.status}
                    </span>
                  </div>
                  <div className="text-[14px] font-medium text-slate-900">{n.title}</div>
                  <div className="text-[13px] text-slate-600">{n.body}</div>
                  {n.category === "LEAVE_REQUEST" && n.status === "PENDING" && (
                    <div className="flex gap-2 pt-1.5">
                      <button
                        onClick={() =>
                          setNotesList((prev) => prev.map((x) => (x.id === n.id ? { ...x, status: "APPROVED" } : x)))
                        }
                        className="h-8 px-3 rounded-[6px] text-[12px] font-medium text-white"
                        style={{ backgroundColor: "var(--accent-primary)" }}
                      >
                        Approve Leave (Manager)
                      </button>
                      <button
                        onClick={() =>
                          setNotesList((prev) => prev.map((x) => (x.id === n.id ? { ...x, status: "REJECTED" } : x)))
                        }
                        className="h-8 px-3 rounded-[6px] border border-red-200 text-red-700 text-[12px] font-medium"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 29: TEAM, INVITE EMPLOYEES, ROLE-STACKING & EMERGENCY SECURITY
  // ============================================================================
  if (screenId === "team-staff") {
    return (
      <div className="space-y-4">
        {/* Owner Emergency Security Bar */}
        <div className="bg-white border border-red-200 rounded-[12px] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-[14px] font-semibold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-600" strokeWidth={1.5} />
              <span>Owner Emergency Session Kill-Switch</span>
            </div>
            <div className="text-[13px] text-slate-600">
              Instantly revokes all active JWTs, paired POS register sessions, and staff PIN tokens across every branch.
            </div>
          </div>
          <button
            onClick={() => setAllSessionsKilled(true)}
            className="h-10 px-4 rounded-[8px] bg-red-600 hover:bg-red-700 text-white text-[13px] font-semibold"
          >
            TERMINATE ALL ACTIVE SESSIONS
          </button>
        </div>

        {allSessionsKilled && (
          <div className="rounded-[8px] border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[13px] text-emerald-900 flex justify-between items-center">
            <span>All 6 active staff & terminal sessions revoked across HQ and Store 02. Logged to Dual-Dashboard Security Audit.</span>
            <button onClick={() => setAllSessionsKilled(false)} className="text-[12px] font-medium underline">Dismiss</button>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {[
            { id: "invite", label: "+ Invite Employee & Role-Stacking" },
            { id: "directory", label: "Active Staff, QR Badges & Attendance" },
            { id: "locked", label: `Locked Staff (${lockedUsers.length})` },
            { id: "audit", label: "Filtered Dual-Dashboard Log Tracker" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTeamTab(t.id as typeof teamTab)}
              className="px-3.5 h-9 rounded-[6px] text-[13px] font-medium border"
              style={
                teamTab === t.id
                  ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)", color: "var(--accent-text)" }
                  : { backgroundColor: "#fff", borderColor: "#E5E7EB", color: "#475569" }
              }
            >
              {t.label}
            </button>
          ))}
        </div>

        {teamTab === "invite" && (
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
              <div>
                <div className="text-[16px] font-semibold text-slate-900">Invite Employee, Co-Owner & Stackable Roles</div>
                <div className="text-[13px] text-slate-500">
                  Tick multiple roles onto one person and grant time-expiring operational exceptions.
                </div>
              </div>
              {inviteSentToast && (
                <span className="px-3 py-1 rounded-[6px] bg-emerald-50 border border-emerald-200 text-emerald-800 text-[12px] font-medium">
                  Invitation email + 6-Digit Quick PIN setup link sent to {inviteEmail}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Full Name</label>
                <input value={inviteName} onChange={(e) => setInviteName(e.target.value)} className="w-full h-10 px-3 text-[14px] border border-[#E5E7EB] rounded-[8px]" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Work / Personal Email</label>
                <input value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} className="w-full h-10 px-3 text-[14px] border border-[#E5E7EB] rounded-[8px]" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Assigned Home Facility</label>
                <select value={inviteBranch} onChange={(e) => setInviteBranch(e.target.value)} className="w-full h-10 px-3 text-[14px] border border-[#E5E7EB] rounded-[8px] bg-white">
                  <option>Headquarters (HQ — Colombo 03)</option>
                  <option>Retail Store 02 (Kandy)</option>
                  <option>Central Warehouse (Kelaniya)</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[13px] font-semibold text-slate-900">1. Ownership Tier (Sole Primary Owner + Optional Co-Owners)</div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {[
                  { id: "STAFF", title: "Standard Staff Member", sub: "Governed by ticked roles & branch scope below" },
                  { id: "CO_OWNER", title: "Promote to Co-Owner", sub: "Full multi-branch & profit access; cannot delete Primary Owner" },
                  { id: "TRANSFER_PRIMARY", title: "Transfer Primary Ownership", sub: "Requires Password + 2FA + Email OTP confirmation" },
                ].map((tier) => (
                  <button
                    type="button"
                    key={tier.id}
                    onClick={() => setOwnershipTier(tier.id as typeof ownershipTier)}
                    className="p-3 rounded-[8px] border text-left"
                    style={
                      ownershipTier === tier.id
                        ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-primary)" }
                        : { backgroundColor: "#FFFFFF", borderColor: "#E5E7EB" }
                    }
                  >
                    <div className="text-[13px] font-semibold text-slate-900">{tier.title}</div>
                    <div className="text-[12px] text-slate-500 mt-0.5">{tier.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[13px] font-semibold text-slate-900">2. Stackable Operational Roles (Tick One or Combine Multiple)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <TickCheckbox
                  checked={stackedRoles.manager}
                  onChange={(v) => setStackedRoles((p) => ({ ...p, manager: v }))}
                  label="Branch Manager"
                  sublabel="PIN overrides, GRN, leave approval (Company Net Profit hidden)"
                />
                <TickCheckbox
                  checked={stackedRoles.cashier}
                  onChange={(v) => setStackedRoles((p) => ({ ...p, cashier: v }))}
                  label="Cashier"
                  sublabel="Counter POS, shifts, anti-scraping customer lookup (Cost hidden)"
                />
                <TickCheckbox
                  checked={stackedRoles.operator}
                  onChange={(v) => setStackedRoles((p) => ({ ...p, operator: v }))}
                  label="Operator / Floor"
                  sublabel="KOT, job cards, stock counts, pick/pack (No drawer cash)"
                />
                <TickCheckbox
                  checked={stackedRoles.accountant}
                  onChange={(v) => setStackedRoles((p) => ({ ...p, accountant: v }))}
                  label="Accountant"
                  sublabel="1000-6000 CoA, tax returns, draft journals (Owner approves)"
                />
              </div>
            </div>

            <div className="p-4 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[13px] font-semibold text-slate-900">3. Time-Expiring Quick Exceptions (Updates staff screens immediately)</div>
                  <div className="text-[12px] text-slate-500">Grant temporary elevated rights without promoting the user&apos;s permanent role.</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-medium text-slate-600">Auto-Expire After:</span>
                  <select
                    value={exceptionExpiry}
                    onChange={(e) => setExceptionExpiry(e.target.value)}
                    className="h-9 px-3 rounded-[6px] border border-[#E5E7EB] bg-white text-[13px] font-medium"
                  >
                    <option value="24h">24 Hours</option>
                    <option value="7d">7 Days</option>
                    <option value="custom">Custom Date (15/12/2026)</option>
                    <option value="permanent">Permanent</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <TickCheckbox
                  checked={quickExceptions.stockCount}
                  onChange={(v) => setQuickExceptions((p) => ({ ...p, stockCount: v }))}
                  label="Allow Stock Count Updates"
                  sublabel={`Expires: ${exceptionExpiry}`}
                />
                <TickCheckbox
                  checked={quickExceptions.priceOverride}
                  onChange={(v) => setQuickExceptions((p) => ({ ...p, priceOverride: v }))}
                  label="Allow Counter Price Override"
                  sublabel="Still capped by Govt MRP"
                />
                <TickCheckbox
                  checked={quickExceptions.discounts}
                  onChange={(v) => setQuickExceptions((p) => ({ ...p, discounts: v }))}
                  label="Allow Manual Discounts"
                  sublabel="Up to 15% line cap"
                />
                <TickCheckbox
                  checked={quickExceptions.approveReturns}
                  onChange={(v) => setQuickExceptions((p) => ({ ...p, approveReturns: v }))}
                  label="Approve Resellable Returns"
                  sublabel="Receipt-backed items"
                />
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                onClick={() => setInviteSentToast(true)}
                className="h-10 px-5 rounded-[8px] text-[14px] font-medium text-white inline-flex items-center gap-1.5"
                style={{ backgroundColor: "var(--accent-primary)" }}
              >
                <UserPlus className="w-4 h-4" strokeWidth={1.5} />
                <span>Send Employee Invite & Provision Roles</span>
              </button>
            </div>
          </div>
        )}

        {teamTab === "directory" && (
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
              <div className="text-[15px] font-semibold text-slate-900">
                Active Team Roster, Staff QR Badges & Dual Credential Resets
              </div>
              <span className="text-[12px] text-slate-500">
                Coworker Phone Visibility:{" "}
                <strong>{toggles.showStaffPhonesToTeam ? "Visible to Team" : "Hidden from Coworkers (Owner/Manager Only)"}</strong>
              </span>
            </div>

            <div className="divide-y divide-[#E5E7EB] text-[14px]">
              {[
                { name: "Nimal Kasun", role: "PRIMARY OWNER", branch: "All Facilities", phone: "077-112-4490", shift: "Clocked In · 08:02 AM" },
                { name: "Oshadhi Perera", role: "CO-OWNER + Accountant", branch: "All Facilities", phone: "077-889-1200", shift: "Remote Session" },
                { name: "Kamal Jayasuriya", role: "Cashier + Operator (Stacked)", branch: "Headquarters (HQ)", phone: "071-443-9921", shift: "Clocked In · POS-01" },
              ].map((st) => (
                <div key={st.name} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-900">
                      {toTitleCase(st.name)} <span className="text-[12px] px-2 py-0.5 rounded-[6px] bg-slate-100 text-slate-700 ml-1">{st.role}</span>
                    </div>
                    <div className="text-[12px] text-slate-500 mt-0.5">
                      {st.branch} · {st.shift} · Phone:{" "}
                      {toggles.showStaffPhonesToTeam ? st.phone : "Hidden from Coworkers"}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={() => {
                        setQrRevokedCount((c) => c + 1);
                        onOpenDrawer(`${toTitleCase(st.name)} — Staff QR / RFID Badge`, `Token v${qrRevokedCount}`, [
                          { label: "Fast-Switch Mode", value: "1-Scan POS Unlock & Supervisor Sign-Off" },
                          { label: "Paired Branch Scope", value: st.branch },
                          { label: "Lost Badge Protection", value: "Previous QR tokens invalidated immediately" },
                        ]);
                      }}
                      className="h-8 px-3 rounded-[6px] border border-[#E5E7EB] text-[12px] font-medium inline-flex items-center gap-1"
                    >
                      <QrCode className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>QR Badge / Regenerate</span>
                    </button>
                    <button className="h-8 px-3 rounded-[6px] border border-[#E5E7EB] text-[12px] font-medium">Reset 6-Digit PIN</button>
                    <button className="h-8 px-3 rounded-[6px] border border-[#E5E7EB] text-[12px] font-medium">Send Password Reset</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {teamTab === "locked" && (
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
            <div className="text-[15px] font-semibold text-slate-900">Locked Staff Accounts (`PIN Locked` / Brute-Force Gate)</div>
            {lockedUsers.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-slate-500 border border-dashed border-[#E5E7EB] rounded-[8px]">
                Zero locked staff accounts. All team members are clear.
              </div>
            ) : (
              <div className="divide-y divide-[#E5E7EB] text-[14px]">
                {lockedUsers.map((u) => (
                  <div key={u.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-900">{u.name} ({u.role})</div>
                      <div className="text-[12px] text-red-700">{u.reason} · {u.time}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setLockedUsers((prev) => prev.filter((x) => x.id !== u.id))}
                        className="h-8 px-3 rounded-[6px] text-[12px] font-medium text-white inline-flex items-center gap-1"
                        style={{ backgroundColor: "var(--accent-primary)" }}
                      >
                        <Unlock className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Unlock User</span>
                      </button>
                      <button
                        onClick={() => setLockedUsers((prev) => prev.filter((x) => x.id !== u.id))}
                        className="h-8 px-3 rounded-[6px] border border-red-200 text-red-700 text-[12px] font-medium"
                      >
                        Permanently Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {teamTab === "audit" && (
          <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
              <div className="text-[15px] font-semibold text-slate-900">
                Filtered Dual-Dashboard Security & Override Log (Mirrored to Owner & Super-Admin)
              </div>
              <div className="flex gap-2">
                <select className="h-8 px-2.5 rounded-[6px] border border-[#E5E7EB] text-[12px] bg-white"><option>All Branches</option><option>HQ</option></select>
                <select className="h-8 px-2.5 rounded-[6px] border border-[#E5E7EB] text-[12px] bg-white"><option>All Event Types</option><option>PIN Overrides</option><option>Role Edits</option></select>
              </div>
            </div>
            <div className="divide-y divide-[#E5E7EB] text-[13px]">
              <div className="py-2.5 flex justify-between"><span><strong>REMOTE_APPROVAL_GRANTED:</strong> Line delete on POS-01 requested by Kamal · Approved remotely by Nimal</span><span className={`text-slate-500 ${num}`}>11:42:09</span></div>
              <div className="py-2.5 flex justify-between"><span><strong>QUICK_EXCEPTION_PUSHED:</strong> Stock Count Updates granted to Kamal (Expires in 24h)</span><span className={`text-slate-500 ${num}`}>10:15:22</span></div>
              <div className="py-2.5 flex justify-between"><span><strong>PIN Locked:</strong> Tharindu Perera locked after 5 invalid 6-digit PIN attempts on POS-02</span><span className={`text-slate-500 ${num}`}>09:51:04</span></div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // SCREEN 31: EMBEDDED SUPPORT CHAT, BANK SLIP UPLOAD & 20M DIAGNOSTIC SESSION
  // ============================================================================
  return (
    <div className="space-y-4">
      {/* Client Live Support Session Kill-Switch Preview Toggle */}
      <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[15px] font-semibold text-slate-900">
            Embedded STACK37 Support Chat, Bank Slips & Ticket-Gated 20m Access
          </div>
          <div className="text-[13px] text-slate-500">
            Toggle the active support session banner to test the client&apos;s 1-click <strong>[Disconnect Access Now]</strong> kill switch (no countdown clock shown to client).
          </div>
        </div>
        <ToggleSwitch
          checked={toggles.clientSupportBannerActive}
          onChange={(v) => onUpdateToggles((p) => ({ ...p, clientSupportBannerActive: v }))}
          label="Simulate Active Support Session"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Live Support Chat & Bank Slip Thread */}
        <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-[12px] p-4 flex flex-col justify-between min-h-[430px]">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-slate-600" strokeWidth={1.5} />
                <span className="text-[14px] font-semibold text-slate-900">STACK37 Official Support & Billing Desk</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-[6px] bg-emerald-50 text-emerald-700 text-[12px] font-medium">Online · Ticket #TKT-409</span>
            </div>

            <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
              {chatMessages.map((m, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-[10px] text-[13px] max-w-[88%] ${
                    m.sender === "client"
                      ? "ml-auto border border-[#E5E7EB] bg-[#F9FAFB] text-slate-900"
                      : "mr-auto border text-slate-900"
                  }`}
                  style={m.sender === "support" ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-border)" } : undefined}
                >
                  <div className="text-[11px] font-medium text-slate-500 mb-0.5">
                    {m.name} · {m.time}
                  </div>
                  <div>{m.text}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[#E5E7EB] space-y-2.5">
            {bankSlipAttached && (
              <div className="px-3 py-1.5 rounded-[6px] bg-emerald-50 border border-emerald-200 text-emerald-800 text-[12px] flex justify-between items-center">
                <span>Attached: combank_renewal_slip.pdf (412 KB &le; 15MB limit)</span>
                <button onClick={() => setBankSlipAttached(false)}><X className="w-3.5 h-3.5" /></button>
              </div>
            )}
            <div className="flex gap-2">
              <button
                onClick={() => setBankSlipAttached(true)}
                className="h-10 px-3 rounded-[8px] border border-[#E5E7EB] text-[12px] font-medium text-slate-700 inline-flex items-center gap-1.5 shrink-0"
              >
                <Upload className="w-4 h-4" strokeWidth={1.5} />
                <span>Upload Bank Slip (&le;15MB)</span>
              </button>
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Message STACK37 Support or send payment ref..."
                className="flex-1 h-10 px-3 text-[13px] border border-[#E5E7EB] rounded-[8px]"
              />
              <button
                onClick={() => {
                  if (!chatInput.trim() && !bankSlipAttached) return;
                  setChatMessages((prev) => [
                    ...prev,
                    {
                      sender: "client",
                      name: "Nimal Kasun (Owner)",
                      text: bankSlipAttached
                        ? `[Bank Slip Uploaded: combank_renewal_slip.pdf] ${chatInput}`
                        : chatInput,
                      time: "Just now",
                    },
                  ]);
                  setChatInput("");
                  setBankSlipAttached(false);
                }}
                className="h-10 px-4 rounded-[8px] text-[13px] font-medium text-white inline-flex items-center gap-1.5"
                style={{ backgroundColor: "var(--accent-primary)" }}
              >
                <Send className="w-4 h-4" strokeWidth={1.5} />
                <span>Send</span>
              </button>
            </div>
          </div>
        </div>

        {/* [Report a Problem] + Silent Diagnostic Health Snapshot */}
        <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3.5 h-fit">
          <div className="text-[14px] font-semibold text-slate-900">[Report a Problem] + Silent Diagnostic Snapshot</div>
          <p className="text-[13px] text-slate-600">
            Automatically bundles hardware, latency, and error telemetry so cashiers never have to explain technical details.
          </p>

          <div className="p-3 rounded-[8px] bg-[#F9FAFB] border border-[#E5E7EB] space-y-1.5 text-[12px]">
            <div className="font-semibold text-slate-700">Auto-Attached Health Snapshot:</div>
            <div className="flex justify-between"><span>Terminal / Branch:</span><span className={`font-medium ${num}`}>POS-01 · HQ</span></div>
            <div className="flex justify-between"><span>Print Bridge & Scale:</span><span className="text-emerald-700 font-medium">80mm Ready · RS232 9600bd</span></div>
            <div className="flex justify-between"><span>Cloud Ping & Offline Queue:</span><span className={num}>18 ms · 0 Pending</span></div>
            <div className="flex justify-between"><span>Recent Console / RPC Errors:</span><span className={num}>0 Errors</span></div>
          </div>

          <TickCheckbox
            checked={grant20mDiag}
            onChange={setGrant20mDiag}
            label="Grant 20-Minute Read-Only Diagnostic Access"
            sublabel="Allows STACK37 engineer to inspect Ticket #TKT-409 (Financial writes blocked; killable anytime)"
          />

          {problemReported ? (
            <div className="p-3 rounded-[8px] bg-emerald-50 border border-emerald-200 text-[13px] text-emerald-800">
              Diagnostic Ticket <strong>#TKT-410</strong> dispatched with health snapshot. Resolution summary will appear in your Notification Bell (auto-dismisses after 48 hours).
            </div>
          ) : (
            <button
              onClick={() => {
                setProblemReported(true);
                if (grant20mDiag) onUpdateToggles((p) => ({ ...p, clientSupportBannerActive: true }));
              }}
              className="w-full h-10 rounded-[8px] text-[13px] font-medium text-white"
              style={{ backgroundColor: "var(--accent-primary)" }}
            >
              Report a Problem & Attach Diagnostics
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
