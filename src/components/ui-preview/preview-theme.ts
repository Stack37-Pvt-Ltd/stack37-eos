export type AccentKey = "blue" | "green" | "orange" | "purple";
export type PreviewStateMode = "normal" | "warning" | "offline" | "modal";
export type ViewportMode = "desktop" | "tablet" | "mobile";

export interface AccentPreset {
  key: AccentKey;
  label: string;
  primary: string;
  hover: string;
  soft: string;
  border: string;
  text: string;
}

export const ACCENT_PRESETS: Record<AccentKey, AccentPreset> = {
  blue: {
    key: "blue",
    label: "Blue",
    primary: "#2563EB",
    hover: "#1D4ED8",
    soft: "#EFF6FF",
    border: "#BFDBFE",
    text: "#1D4ED8",
  },
  green: {
    key: "green",
    label: "Green",
    primary: "#16A34A",
    hover: "#15803D",
    soft: "#F0FDF4",
    border: "#BBF7D0",
    text: "#15803D",
  },
  orange: {
    key: "orange",
    label: "Orange",
    primary: "#EA580C",
    hover: "#C2410C",
    soft: "#FFF7ED",
    border: "#FED7AA",
    text: "#C2410C",
  },
  purple: {
    key: "purple",
    label: "Purple",
    primary: "#7C3AED",
    hover: "#6D28D9",
    soft: "#F5F3FF",
    border: "#DDD6FE",
    text: "#6D28D9",
  },
};

export interface CommissionChannelConfig {
  id: string;
  name: string;
  rate: string;
  enabled: boolean;
}

export interface WorkspaceTogglesState {
  allowCrossBranchLookup: boolean;
  allowPriceOverrides: boolean;
  showStaffPhonesToTeam: boolean;
  allowCrossBranchNotes: boolean;
  safeDropHardBlock: boolean;
  idleLockMinutes: string;
  creditSalesEnabled: boolean;
  creditMinCompletedOrders: number;
  vatRegistered: boolean;
  ssclRegistered: boolean;
  taxInclusivePricing: boolean;
  costValuation: "WEIGHTED_AVERAGE" | "Oldest Stock First (FIFO)";
  cardMdrPercent: string;
  periodLockDate: string;
  usdFxRate: string;
  liveScaleEnabled: boolean;
  bottleReturnEnabled: boolean;
  serialWarrantyPrompt: boolean;
  fefoBatchTracking: boolean;
  mrpCeilingEnforced: boolean;
  thermalLogoDithering: boolean;
  channels: CommissionChannelConfig[];
  clientSupportBannerActive: boolean;
  enabledEngines: Record<string, boolean>;
}

export const INITIAL_WORKSPACE_TOGGLES: WorkspaceTogglesState = {
  allowCrossBranchLookup: true,
  allowPriceOverrides: false,
  showStaffPhonesToTeam: false,
  allowCrossBranchNotes: false,
  safeDropHardBlock: false,
  idleLockMinutes: "5",
  creditSalesEnabled: true,
  creditMinCompletedOrders: 3,
  vatRegistered: true,
  ssclRegistered: true,
  taxInclusivePricing: true,
  costValuation: "WEIGHTED_AVERAGE",
  cardMdrPercent: "2.20",
  periodLockDate: "2026-11-30",
  usdFxRate: "300.00",
  liveScaleEnabled: true,
  bottleReturnEnabled: true,
  serialWarrantyPrompt: true,
  fefoBatchTracking: true,
  mrpCeilingEnforced: true,
  thermalLogoDithering: true,
  channels: [
    { id: "uber", name: "Uber Eats / Uber", rate: "10.0", enabled: true },
    { id: "pickme", name: "PickMe Food / Market", rate: "12.0", enabled: true },
    { id: "booking", name: "Booking.com", rate: "", enabled: false },
  ],
  clientSupportBannerActive: false,
  enabledEngines: {
    engine1_pos: true,
    engine2_showroom: true,
    engine3_fnb: false,
    engine4_booking: false,
    engine5_jobcards: true,
    engine6_clinical: false,
    engine7_members: false,
    crm_loyalty: true,
    multi_branch: true,
  },
};

export interface PreviewScreenOption {
  id: string;
  group:
    | "A. Auth & Onboarding"
    | "B. Public Customer Portals"
    | "C. 7 FOH Counter Engines"
    | "D. Universal Modals & Terminals"
    | "E. CRM, Supply Chain & Accounting"
    | "F. Team, Chat, Settings, Hardware & Admin";
  label: string;
  autoCollapseSidebar?: boolean;
  hideSidebar?: boolean;
}

export const PREVIEW_SCREENS: PreviewScreenOption[] = [
  { id: "auth-login", group: "A. Auth & Onboarding", label: "01. Sign In (Centered Card)", hideSidebar: true },
  { id: "auth-signup", group: "A. Auth & Onboarding", label: "02. Create Account", hideSidebar: true },
  { id: "auth-verify", group: "A. Auth & Onboarding", label: "03. Verify Email & Confirm Link", hideSidebar: true },
  { id: "auth-reset", group: "A. Auth & Onboarding", label: "04. Forgot & Reset Password", hideSidebar: true },
  { id: "onboarding-60s", group: "A. Auth & Onboarding", label: "05. 60s Setup + 6 Countries + 67 Businesses", hideSidebar: true },
  { id: "trial-7plus7", group: "A. Auth & Onboarding", label: "06. 7+7 Trial, 3-Plan Billing & Bank Slips" },

  { id: "public-invoice", group: "B. Public Customer Portals", label: "07. Public Digital Invoice + Pay Now", hideSidebar: true },
  { id: "customer-portal", group: "B. Public Customer Portals", label: "08. Customer Self-Service Statement Portal", hideSidebar: true },

  { id: "engine-1-pos", group: "C. 7 FOH Counter Engines", label: "09. Engine 1: Fast POS (Anti-Scraping & Scale)", autoCollapseSidebar: true },
  { id: "engine-2-showroom", group: "C. 7 FOH Counter Engines", label: "10. Engine 2: Showroom, 5-Attr Matrix, Paint & Gold", autoCollapseSidebar: true },
  { id: "engine-3-fnb", group: "C. 7 FOH Counter Engines", label: "11. Engine 3: Hospitality Floor Map & Multi-KOT", autoCollapseSidebar: true },
  { id: "engine-4-booking", group: "C. 7 FOH Counter Engines", label: "12. Engine 4: Calendar, 15m Hold & Late Waiver", autoCollapseSidebar: true },
  { id: "engine-5-jobcards", group: "C. 7 FOH Counter Engines", label: "13. Engine 5: Job Cards Kanban & Approvals", autoCollapseSidebar: true },
  { id: "engine-6-clinical", group: "C. 7 FOH Counter Engines", label: "14. Engine 6: Clinical Queue, Doctor Rx & Lab", autoCollapseSidebar: true },
  { id: "engine-7-members", group: "C. 7 FOH Counter Engines", label: "15. Engine 7: Memberships Scan & Retainers", autoCollapseSidebar: true },

  { id: "modal-checkout", group: "D. Universal Modals & Terminals", label: "16. Multi-Tender, 3-Order Credit & Safe Receipt", autoCollapseSidebar: true },
  { id: "modal-shift", group: "D. Universal Modals & Terminals", label: "17. Blind Shift Cash Count & Z-Report", autoCollapseSidebar: true },
  { id: "modal-returns", group: "D. Universal Modals & Terminals", label: "18. Anti-Fraud Return & Credit Note", autoCollapseSidebar: true },
  { id: "modal-pin", group: "D. Universal Modals & Terminals", label: "19. Saved Profiles, Staff QR, Lock & Remote Approval", autoCollapseSidebar: true },
  { id: "terminal-modes", group: "D. Universal Modals & Terminals", label: "20. Customer Display, KDS, Kiosk & Mobile Rush", hideSidebar: true },

  { id: "erp-dashboard", group: "E. CRM, Supply Chain & Accounting", label: "21. Owner Dashboard, Day-1 Strip & Net Payouts" },
  { id: "crm-customers", group: "E. CRM, Supply Chain & Accounting", label: "22. CRM, Customer Master, Loyalty, Merge & Vouchers" },
  { id: "erp-inventory", group: "E. CRM, Supply Chain & Accounting", label: "23. Catalog, 5+ Variants, BOM & Neg-Stock Recon" },
  { id: "erp-procurement", group: "E. CRM, Supply Chain & Accounting", label: "24. Suppliers, PO->GRN->Bill & Blind Stock Count" },
  { id: "erp-import", group: "E. CRM, Supply Chain & Accounting", label: "25. Bulk CSV/Excel Migration Wizard" },
  { id: "erp-accounting", group: "E. CRM, Supply Chain & Accounting", label: "26. Dual Accounting (Owner Money vs 1000-6000 CoA)" },
  { id: "erp-finance-ops", group: "E. CRM, Supply Chain & Accounting", label: "27. Credit Aging, Uber/PickMe Recon, PDC & Tax" },
  { id: "notes-leave", group: "E. CRM, Supply Chain & Accounting", label: "28. Operational Notes & Staff Leave Approvals" },

  { id: "team-staff", group: "F. Team, Chat, Settings, Hardware & Admin", label: "29. Team, Invite Staff, Role-Stacking & Kill Sessions" },
  { id: "erp-settings", group: "F. Team, Chat, Settings, Hardware & Admin", label: "30. Live Tick-On/Off Settings Switchboard & About" },
  { id: "support-chat", group: "F. Team, Chat, Settings, Hardware & Admin", label: "31. Support Chat, Bank Slips & 20m Session Control" },
  { id: "hardware-offline", group: "F. Team, Chat, Settings, Hardware & Admin", label: "32. Hardware Hub, Terminal Custody, Remote Wipe & Sync" },
  { id: "super-admin", group: "F. Team, Chat, Settings, Hardware & Admin", label: "33. Isolated Super-Admin (admin.stack37.com)" },
  { id: "warnings-gallery", group: "F. Team, Chat, Settings, Hardware & Admin", label: "34. Complete 4-Tier Warnings & Anti-Scraping Alerts" },
];
