"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  BookOpen,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  Cpu,
  HelpCircle,
  LayoutDashboard,
  MessageSquare,
  Package,
  PhoneOff,
  Receipt,
  Search,
  Settings,
  Shield,
  ShoppingCart,
  Truck,
  UserCog,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import {
  ACCENT_PRESETS,
  AccentKey,
  INITIAL_WORKSPACE_TOGGLES,
  PREVIEW_SCREENS,
  PreviewStateMode,
  ViewportMode,
  WorkspaceTogglesState,
} from "./preview-theme";
import { PreviewScreensAuthPublic } from "./preview-screens-auth-public";
import { PreviewScreensFoh } from "./preview-screens-foh";
import { PreviewScreensErp } from "./preview-screens-erp";
import { PreviewScreensCrmTeamNotes } from "./preview-screens-crm-team-notes";

interface DrawerData {
  title: string;
  badge: string;
  rows: Array<{ label: string; value: string }>;
}

export function PreviewWorkbench() {
  const [screenId, setScreenId] = useState<string>("erp-dashboard");
  const [accent, setAccent] = useState<AccentKey>("blue");
  const [stateMode, setStateMode] = useState<PreviewStateMode>("normal");
  const [viewport, setViewport] = useState<ViewportMode>("desktop");
  const [rtl, setRtl] = useState(false);
  const [sidebarManualCollapse, setSidebarManualCollapse] = useState(false);
  const [drawer, setDrawer] = useState<DrawerData | null>(null);
  const [bellOpen, setBellOpen] = useState(false);
  const [toggles, setToggles] = useState<WorkspaceTogglesState>(INITIAL_WORKSPACE_TOGGLES);

  const activeScreen = useMemo(
    () => PREVIEW_SCREENS.find((s) => s.id === screenId) ?? PREVIEW_SCREENS[0],
    [screenId],
  );
  const activePreset = ACCENT_PRESETS[accent];
  const isCollapsed = Boolean(activeScreen.autoCollapseSidebar || sidebarManualCollapse);

  const groups = useMemo(() => {
    const map = new Map<string, typeof PREVIEW_SCREENS>();
    for (const s of PREVIEW_SCREENS) {
      const list = map.get(s.group) ?? [];
      list.push(s);
      map.set(s.group, list);
    }
    return Array.from(map.entries());
  }, []);

  const viewportWidthClass =
    viewport === "mobile"
      ? "max-w-[375px] mx-auto border-x border-[#E5E7EB] shadow-sm"
      : viewport === "tablet"
        ? "max-w-[840px] mx-auto border-x border-[#E5E7EB] shadow-sm"
        : "w-full";

  const cssVars = {
    "--accent-primary": activePreset.primary,
    "--accent-hover": activePreset.hover,
    "--accent-soft": activePreset.soft,
    "--accent-border": activePreset.border,
    "--accent-text": activePreset.text,
  } as React.CSSProperties;

  const isAuthOrPublic =
    (activeScreen.group === "A. Auth & Onboarding" && screenId !== "trial-7plus7") ||
    activeScreen.group === "B. Public Customer Portals";

  const isCrmTeamNotes = ["crm-customers", "notes-leave", "team-staff", "support-chat"].includes(screenId);

  const isErp =
    !isCrmTeamNotes &&
    (activeScreen.group === "E. CRM, Supply Chain & Accounting" ||
      activeScreen.group === "F. Team, Chat, Settings, Hardware & Admin");

  return (
    <div style={cssVars} className="min-h-screen bg-[#F9FAFB] text-slate-900">
      {/* Clean White Minimal Top Preview Control Bar */}
      <div className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#E5E7EB] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Explicit Platform Shell Switcher: Client Store vs Isolated Super-Admin */}
          <div className="flex items-center gap-0.5 bg-[#F9FAFB] border border-[#E5E7EB] p-0.5 rounded-[8px] text-[12px]">
            <button
              onClick={() => setScreenId(screenId === "super-admin" ? "erp-dashboard" : screenId)}
              className={`px-2.5 py-1 rounded-[6px] font-medium ${
                screenId !== "super-admin" ? "bg-white border border-[#E5E7EB] text-slate-900" : "text-slate-600"
              }`}
            >
              Client: UK Super
            </button>
            <button
              onClick={() => setScreenId("super-admin")}
              className={`px-2.5 py-1 rounded-[6px] font-medium ${
                screenId === "super-admin" ? "bg-white border border-[#E5E7EB] text-slate-900" : "text-slate-600"
              }`}
            >
              Platform: Super-Admin
            </button>
          </div>

          <select
            aria-label="Preview Screen Switcher"
            value={screenId}
            onChange={(e) => {
              setScreenId(e.target.value);
              setDrawer(null);
            }}
            className="h-9 px-3 rounded-[6px] bg-white border border-[#E5E7EB] text-[13px] font-medium text-slate-800 max-w-[360px]"
          >
            {groups.map(([groupName, items]) => (
              <optgroup key={groupName} label={groupName}>
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 4-Color Single-Accent Dots */}
          <div className="flex items-center gap-1 bg-[#F9FAFB] border border-[#E5E7EB] p-0.5 rounded-[8px]">
            {(Object.keys(ACCENT_PRESETS) as AccentKey[]).map((key) => {
              const p = ACCENT_PRESETS[key];
              return (
                <button
                  key={key}
                  onClick={() => setAccent(key)}
                  title={p.label}
                  className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium flex items-center gap-1.5 ${
                    accent === key ? "bg-white border border-[#E5E7EB] text-slate-900 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.primary }} />
                  <span className="hidden sm:inline">{p.label}</span>
                </button>
              );
            })}
          </div>

          <select
            aria-label="Preview State Mode"
            value={stateMode}
            onChange={(e) => setStateMode(e.target.value as PreviewStateMode)}
            className="h-9 px-2.5 rounded-[6px] bg-white border border-[#E5E7EB] text-[13px] text-slate-700"
          >
            <option value="normal">Normal</option>
            <option value="warning">Warning</option>
            <option value="offline">Offline</option>
            <option value="modal">Error</option>
          </select>

          <button
            onClick={() => setRtl((r) => !r)}
            className="h-9 px-3 rounded-[6px] border border-[#E5E7EB] bg-white text-[12px] font-medium text-slate-700"
          >
            {rtl ? "RTL" : "LTR"}
          </button>

          <div className="flex items-center gap-0.5 bg-[#F9FAFB] border border-[#E5E7EB] p-0.5 rounded-[8px]">
            {(["desktop", "tablet", "mobile"] as ViewportMode[]).map((v) => (
              <button
                key={v}
                onClick={() => setViewport(v)}
                className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium ${
                  viewport === v ? "bg-white border border-[#E5E7EB] text-slate-900" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {v === "mobile" ? "375px" : v[0].toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Viewport Frame */}
      <div dir={rtl ? "rtl" : "ltr"} className={`${viewportWidthClass} bg-[#F9FAFB] min-h-[calc(100vh-53px)] transition-all`}>
        {screenId === "super-admin" ? (
          /* =====================================================================
             STRICTLY ISOLATED SUPER-ADMIN SHELL (admin.stack37.com)
             ===================================================================== */
          <div className="flex min-h-[calc(100vh-53px)]">
            {viewport !== "mobile" && (
              <aside className="w-[240px] p-3 bg-white border-e border-[#E5E7EB] flex flex-col justify-between shrink-0">
                <div className="space-y-3">
                  <div className="px-1.5 py-1 flex items-center justify-between border-b border-[#E5E7EB] pb-2.5">
                    <div>
                      <div className="text-[14px] font-semibold text-slate-900">STACK37 Admin</div>
                      <div className="text-[12px] text-slate-500">Isolated Control Tower</div>
                    </div>
                    <Shield className="w-4 h-4 text-slate-500" strokeWidth={1.5} />
                  </div>
                  <div className="p-2.5 rounded-[8px] bg-[#F9FAFB] border border-[#E5E7EB] text-[12px] text-slate-600">
                    Completely separated from client workspaces. Never visible to store staff or owners.
                  </div>
                </div>
                <div className="pt-3 border-t border-[#E5E7EB] px-2 flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center text-[12px] font-semibold shrink-0">
                    SA
                  </span>
                  <div className="truncate">
                    <div className="font-medium text-slate-900 text-[13px] leading-tight">STACK37 CEO</div>
                    <div className="text-[12px] text-slate-500 leading-tight">4-Tier Verified</div>
                  </div>
                </div>
              </aside>
            )}
            <main className="flex-1 min-w-0 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E5E7EB]">
                <div className="text-[13px] text-slate-500">
                  STACK37 Platform <span className="mx-1">/</span>{" "}
                  <strong className="text-slate-900 font-medium">Global Fleet, Bank Slips, Industry BI & Switchboard</strong>
                </div>
                <span className="px-2.5 py-1 rounded-[6px] border border-[#E5E7EB] bg-white text-[12px] font-medium text-slate-700">
                  admin.stack37.com
                </span>
              </div>
              <PreviewScreensErp
                screenId={screenId}
                accent={accent}
                onChangeAccent={setAccent}
                rtl={rtl}
                onToggleRtl={() => setRtl((r) => !r)}
                stateMode={stateMode}
                toggles={toggles}
                onUpdateToggles={setToggles}
                onOpenDrawer={(title, badge, rows) => setDrawer({ title, badge, rows })}
              />
            </main>
          </div>
        ) : activeScreen.hideSidebar ? (
          isAuthOrPublic ? (
            <PreviewScreensAuthPublic screenId={screenId} stateMode={stateMode} />
          ) : (
            <PreviewScreensFoh
              screenId={screenId}
              stateMode={stateMode}
              toggles={toggles}
              onOpenDrawer={(title, badge, rows) => setDrawer({ title, badge, rows })}
            />
          )
        ) : (
          /* =====================================================================
             CLIENT WORKSPACE SHELL (stackies.stack37.com/tenant/uk-super)
             ===================================================================== */
          <div className="flex min-h-[calc(100vh-53px)]">
            {viewport !== "mobile" && (
              <aside
                className={`bg-white border-e border-[#E5E7EB] flex flex-col justify-between shrink-0 transition-all ${
                  isCollapsed ? "w-[60px] p-2" : "w-[244px] p-3"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    {!isCollapsed ? (
                      <img src="/stackies-logo.png" alt="Stackies" className="h-10 w-auto object-contain" />
                    ) : (
                      <span
                        className="w-7 h-7 rounded-[6px] flex items-center justify-center text-white font-semibold text-[13px]"
                        style={{ backgroundColor: "var(--accent-primary)" }}
                      >
                        S
                      </span>
                    )}
                    <button
                      onClick={() => setSidebarManualCollapse((c) => !c)}
                      title="Toggle Sidebar"
                      className="w-7 h-7 rounded-[6px] border border-[#E5E7EB] text-slate-500 hover:bg-[#F9FAFB] inline-flex items-center justify-center"
                    >
                      {isCollapsed ? <ChevronsRight className="w-4 h-4" strokeWidth={1.5} /> : <ChevronsLeft className="w-4 h-4" strokeWidth={1.5} />}
                    </button>
                  </div>

                  {!isCollapsed && (
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" strokeWidth={1.5} />
                      <input
                        placeholder="Quick search..."
                        className="w-full h-9 pl-8 pr-2.5 text-[13px] bg-[#F9FAFB] border border-[#E5E7EB] rounded-[8px] focus:outline-none"
                      />
                    </div>
                  )}

                  <nav className="space-y-0.5 text-[13px]">
                    {[
                      { id: "erp-dashboard", icon: LayoutDashboard, label: "Dashboard" },
                      { id: "engine-1-pos", icon: ShoppingCart, label: "POS / Counter" },
                      { id: "crm-customers", icon: Users, label: "CRM & Customers" },
                      { id: "erp-inventory", icon: Package, label: "Catalog & BOM" },
                      { id: "erp-procurement", icon: Truck, label: "Suppliers & GRN" },
                      { id: "erp-accounting", icon: BookOpen, label: "Accounting" },
                      { id: "erp-finance-ops", icon: Receipt, label: "Aging & Channels" },
                      { id: "team-staff", icon: UserCog, label: "Team & Invite Staff" },
                      { id: "notes-leave", icon: ClipboardList, label: "Notes & Leave" },
                      { id: "hardware-offline", icon: Cpu, label: "Hardware & Custody" },
                      { id: "warnings-gallery", icon: AlertTriangle, label: "Warnings" },
                    ].map((nav) => {
                      const Icon = nav.icon;
                      const active = screenId === nav.id;
                      return (
                        <button
                          key={nav.id}
                          onClick={() => setScreenId(nav.id)}
                          className="w-full flex items-center gap-2.5 px-2.5 h-8.5 py-1.5 rounded-[6px] font-medium text-start transition-colors"
                          style={
                            active
                              ? { backgroundColor: "var(--accent-soft)", color: "var(--accent-text)" }
                              : { color: "#475569" }
                          }
                        >
                          <Icon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                          {!isCollapsed && <span className="truncate">{nav.label}</span>}
                        </button>
                      );
                    })}
                  </nav>
                </div>

                <div className="pt-3 border-t border-[#E5E7EB] space-y-0.5 text-[13px]">
                  <button
                    onClick={() => setScreenId("support-chat")}
                    className="w-full flex items-center gap-2.5 px-2.5 h-9 rounded-[6px] text-start transition-colors"
                    style={
                      screenId === "support-chat"
                        ? { backgroundColor: "var(--accent-soft)", color: "var(--accent-text)", fontWeight: 500 }
                        : { color: "#475569" }
                    }
                  >
                    <MessageSquare className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    {!isCollapsed && <span>Support Chat & Slips</span>}
                  </button>
                  <button
                    onClick={() => setScreenId("erp-settings")}
                    className="w-full flex items-center gap-2.5 px-2.5 h-9 rounded-[6px] text-start transition-colors"
                    style={
                      screenId === "erp-settings"
                        ? { backgroundColor: "var(--accent-soft)", color: "var(--accent-text)", fontWeight: 500 }
                        : { color: "#475569" }
                    }
                  >
                    <Settings className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    {!isCollapsed && <span>Settings & Toggles</span>}
                  </button>
                  <div
                    onClick={() => setScreenId("modal-pin")}
                    className="flex items-center gap-2.5 px-2 pt-2 cursor-pointer"
                    title="Click to Fast-Switch Staff Profile or Lock [F7]"
                  >
                    <span className="w-8 h-8 rounded-full bg-slate-100 border border-[#E5E7EB] flex items-center justify-center text-[12px] font-semibold text-slate-700 shrink-0">
                      NK
                    </span>
                    {!isCollapsed && (
                      <div className="truncate">
                        <div className="font-medium text-slate-900 leading-tight text-[13px]">Nimal Kasun</div>
                        <div className="text-[12px] text-slate-500 leading-tight">Primary Owner · Switch</div>
                      </div>
                    )}
                  </div>
                </div>
              </aside>
            )}

            <main className="flex-1 min-w-0 p-4 space-y-3">
              {/* Client Active Support Session Banner + 1-Click Kill Switch */}
              {toggles.clientSupportBannerActive && (
                <div className="rounded-[8px] border border-blue-300 bg-blue-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px] text-blue-950">
                  <span className="font-medium">
                    STACK37 Technical Support Connected — Resolving Ticket #TKT-409 (Read-Only Diagnostic Mode)
                  </span>
                  <button
                    onClick={() => setToggles((p) => ({ ...p, clientSupportBannerActive: false }))}
                    className="h-8 px-3 rounded-[6px] bg-red-600 hover:bg-red-700 text-white text-[12px] font-semibold inline-flex items-center gap-1.5"
                  >
                    <PhoneOff className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Disconnect Access Now</span>
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E5E7EB] relative">
                <div className="text-[13px] text-slate-500">
                  UK Super <span className="mx-1">/</span>{" "}
                  <strong className="text-slate-900 font-medium">{activeScreen.label}</strong>
                </div>
                <div className="flex items-center gap-2">
                  {/* 48-Hour Auto-Dismiss Notification Bell */}
                  <button
                    onClick={() => setBellOpen((b) => !b)}
                    title="Notifications & 48h Support Resolution Summary"
                    className="h-8 px-2.5 rounded-[6px] border border-[#E5E7EB] bg-white text-[12px] text-slate-700 inline-flex items-center gap-1.5"
                  >
                    <Bell className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>1</span>
                  </button>
                  <button
                    onClick={() => setScreenId("support-chat")}
                    className="h-8 px-2.5 rounded-[6px] border border-[#E5E7EB] bg-white text-[12px] text-slate-700 inline-flex items-center gap-1.5"
                  >
                    <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span className="hidden sm:inline">Support Chat</span>
                  </button>
                  <span className="px-2.5 py-1 rounded-[6px] border border-[#E5E7EB] bg-white text-[12px] text-slate-600">
                    stackies.stack37.com/tenant/uk-super
                  </span>
                </div>

                {bellOpen && (
                  <div className="absolute right-0 top-10 z-30 w-full max-w-[380px] bg-white border border-[#E5E7EB] rounded-[10px] p-3.5 shadow-md space-y-2 text-[12px]">
                    <div className="flex justify-between items-center font-semibold text-slate-900">
                      <span>Notification Center (48h Auto-Dismiss)</span>
                      <button onClick={() => setBellOpen(false)}><X className="w-3.5 h-3.5" /></button>
                    </div>
                    <div className="p-2.5 rounded-[8px] bg-[#F9FAFB] border border-[#E5E7EB] space-y-1">
                      <div className="font-medium text-slate-900">Ticket #TKT-402 Resolved by STACK37 Support</div>
                      <div className="text-slate-600">Verified 80mm Print Bridge margin calibration on POS-01. Auto-clears from bell in 36h (permanently stored in Audit Log).</div>
                    </div>
                  </div>
                )}
              </div>

              {stateMode === "offline" && (
                <div className="flex items-center gap-2 rounded-[8px] border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-[13px] text-amber-900">
                  <WifiOff className="w-4 h-4 shrink-0 text-amber-600" strokeWidth={1.5} />
                  <span><strong>Offline Mode:</strong> 4 bills queued locally (OFFLINE-POS01-0001..0004).</span>
                </div>
              )}

              {screenId === "trial-7plus7" ? (
                <PreviewScreensAuthPublic screenId={screenId} stateMode={stateMode} />
              ) : isCrmTeamNotes ? (
                <PreviewScreensCrmTeamNotes
                  screenId={screenId}
                  stateMode={stateMode}
                  toggles={toggles}
                  onUpdateToggles={setToggles}
                  onOpenDrawer={(title, badge, rows) => setDrawer({ title, badge, rows })}
                />
              ) : isErp ? (
                <PreviewScreensErp
                  screenId={screenId}
                  accent={accent}
                  onChangeAccent={setAccent}
                  rtl={rtl}
                  onToggleRtl={() => setRtl((r) => !r)}
                  stateMode={stateMode}
                  toggles={toggles}
                  onUpdateToggles={setToggles}
                  onOpenDrawer={(title, badge, rows) => setDrawer({ title, badge, rows })}
                />
              ) : (
                <PreviewScreensFoh
                  screenId={screenId}
                  stateMode={stateMode}
                  toggles={toggles}
                  onOpenDrawer={(title, badge, rows) => setDrawer({ title, badge, rows })}
                />
              )}
            </main>
          </div>
        )}
      </div>

      {/* Right Slide-Over Detail Drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 bg-slate-900/15 flex justify-end" onClick={() => setDrawer(null)}>
          <div
            className="w-full max-w-[440px] bg-white h-full border-l border-[#E5E7EB] p-5 shadow-lg flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-[#E5E7EB] pb-3">
                <div>
                  <span
                    className="inline-block px-2.5 py-0.5 rounded-[6px] text-[12px] font-medium mb-1"
                    style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-text)" }}
                  >
                    {drawer.badge}
                  </span>
                  <h2 className="text-[17px] font-semibold text-slate-900">{drawer.title}</h2>
                </div>
                <button onClick={() => setDrawer(null)} className="w-8 h-8 rounded-[6px] border border-[#E5E7EB] text-slate-500 inline-flex items-center justify-center">
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
              <div className="divide-y divide-[#E5E7EB] text-[14px]">
                {drawer.rows.map((r) => (
                  <div key={r.label} className="py-3 flex justify-between gap-4">
                    <span className="text-slate-500">{r.label}</span>
                    <span className="font-medium text-slate-900 text-right tabular-nums">{r.value}</span>
                  </div>
                ))}
              </div>
            </div>
            <button
              onClick={() => setDrawer(null)}
              className="w-full h-10 rounded-[8px] text-[14px] font-medium text-white"
              style={{ backgroundColor: "var(--accent-primary)" }}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
