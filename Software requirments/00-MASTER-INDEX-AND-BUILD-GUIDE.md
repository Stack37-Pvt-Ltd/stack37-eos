# Stackies (STACK37 EOS) — Master Specification Index & Build Guide
**Product Brand:** **Stackies** (`stackies.stack37.com` ➔ future `stackies.app`)  
**Parent Attribution:** *"Stackies — A product by STACK37"* (displayed strictly in Settings ➔ About only; never on main pages or customer bills)  
**Official Brand Asset:** [`assets/stackies-logo.jpg`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/assets/stackies-logo.jpg)  
**Status:** All 6 Planes Specified & Audited · 34-Screen Full-Fidelity Interactive UI Preview Active at `/ui-preview` (`stackies.localhost:3000/ui-preview`)  
**Last Updated:** 2026-12-01  

---

## 1. Root & Summary Architecture Documents

* [`ARCH-001-universal-system-architecture.md`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/ARCH-001-universal-system-architecture.md) — Root 6-Plane System Architecture
* [`ARCH-002-data-and-schema-specification.md`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/ARCH-002-data-and-schema-specification.md) — Relational Data Schema & RLS Policies
* [`ARCH-003-foh-screens-and-interaction-blueprints.md`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/ARCH-003-foh-screens-and-interaction-blueprints.md) — FOH Screen Interaction Summary
* [`ARCH-004-boh-supply-chain-and-finance.md`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/ARCH-004-boh-supply-chain-and-finance.md) — BOH Supply Chain, BOM & Double-Entry Ledger
* [`ARCH-005-hardware-abstraction-and-offline-sync.md`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/ARCH-005-hardware-abstraction-and-offline-sync.md) — Hardware Abstraction & Edge Sync Summary
* [`ARCH-006-external-rails-communications-and-fiscalization.md`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/ARCH-006-external-rails-communications-and-fiscalization.md) — External Rails & Fiscalization Summary
* [`business-16-modules.md`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/business-16-modules.md) & [`sub-business-catalog.md`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/sub-business-catalog.md) — 16 Main Categories & 67 Sub-Businesses
* [`FUTURE-ROADMAP-PARKING-LOT.md`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/FUTURE-ROADMAP-PARKING-LOT.md) — Active Deferred Items & Resolved Registry
* [`ROADMAP-CONSUMER-NETWORK-001.md`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/ROADMAP-CONSUMER-NETWORK-001.md) — Future Consumer Network Roadmap

---

## 2. Locked Design & UI Standard (Live at `/ui-preview`)

* **Visual Benchmark:** Linear / Stripe Crisp Minimal (`#FFFFFF` cards, `#F9FAFB` canvas, `1px solid #E5E7EB` hairlines, `6–8px` buttons/inputs, `10–12px` cards/drawers).
* **Typography & Icons:** Readable `Geist` (`font-sans`, `13px–15px` body) with `tabular-nums` on numbers; crisp monochrome `1.5px` stroke `lucide-react` icons everywhere (**zero emojis**).
* **Single-Accent Theme Engine (Per-User):** **Blue (`#2563EB`) Default** + user-selectable **Green**, **Orange**, and **Purple** in Personal User Settings.
* **Layout:** Collapsible Left Sidebar (`auto-collapsed` in FOH counter modes) + Right Slide-Over Detail Drawers + `375px` mobile responsiveness + `LTR/RTL` support.

---

## 3. Complete 6-Plane Task Index (93 Specifications)

### Plane 1: Fleet & Tenancy Governance (`1.1.1` – `1.4.3`, 16 Files)
* `1.1.1` Tenant Organization & Currency Provisioning (`1.1.1-tenant-organization-and-currency-provisioning.md`)
* `1.1.2` Headquarters & Multi-Branch Facility Engine (`1.1.2-headquarters-and-multi-branch-facility-engine.md`)
* `1.1.3` Workstation Terminal Registry (`1.1.3-workstation-terminal-registry.md`)
* `1.1.4` Data Vault & Anti-Theft RLS (`1.1.4-data-vault-and-anti-theft.md`)
* `1.2.1` Fleet Directory & Search Console (`1.2.1-fleet-directory-and-search-console.md`)
* `1.2.2` Tenant Lifecycle State Machine (`1.2.2-tenant-lifecycle-state-machine.md`)
* `1.2.3` Tenant Editing & Overrides (`1.2.3-tenant-editing-and-overrides.md`)
* `1.2.4` Support Impersonation & Audit (`1.2.4-support-impersonation-and-audit.md`)
* `1.2.5` Dynamic Feature Flags (`1.2.5-dynamic-feature-flags.md`)
* `1.3.1` Granular RBAC Matrix, Role-Stacking & 6-Digit Quick PIN (`1.3.1-granular-rbac-matrix.md`)
* `1.3.2` Fast-Switch Staff Identity (`1.3.2-fast-switch-staff-identity.md`)
* `1.3.3` Terminal Session Locking (`1.3.3-terminal-session-locking.md`)
* `1.3.4` Supervisor PIN Escalation Gate (`1.3.4-supervisor-pin-escalation-gate.md`)
* `1.4.1` Self-Service Registration (`1.4.1-self-service-registration.md`)
* `1.4.2` Zero-Config Bootstrapper (`1.4.2-zero-config-bootstrapper.md`)
* `1.4.3` Commercial Trial & Paywall Gatekeeper (`1.4.3-commercial-trial-and-paywall-gatekeeper.md`)

### Plane 2: Universal Commerce Ontology & Invariants (`2.1.1` – `2.4.4`, 17 Files)
* `2.1.1` Universal Customer Master & Loyalty (`2.1.1-universal-customer-master-and-loyalty-profile.md`)
* `2.1.2` Customer Credit Accounts & Guardrails (`2.1.2-customer-credit-accounts-and-limit-guardrails.md`)
* `2.1.3` Supplier / Vendor Master (`2.1.3-supplier-vendor-master-and-payables-profile.md`)
* `2.2.1` Stocked Goods & Continuous Matter (`2.2.1-stocked-goods-and-continuous-matter.md`)
* `2.2.2` Multi-Attribute Variants & Formulations (`2.2.2-multi-attribute-variants-and-custom-formulations.md`)
* `2.2.3` Serialized Assets, IMEI, Batch & Expiry (`2.2.3-serialized-assets-imei-batch-and-expiry-tracking.md`)
* `2.2.4` Time, Space & Rental Resource Registry (`2.2.4-time-space-and-rental-resource-registry.md`)
* `2.2.5` Labor Services & Recipe BOM (`2.2.5-labor-services-and-recipe-bom.md`)
* `2.2.6` Multi-Tier Price Lists & Cost Valuation (`2.2.6-multi-tier-price-lists-and-cost-valuation.md`)
* `2.3.1` Universal Commercial Documents (`2.3.1-universal-commercial-documents.md`)
* `2.3.2` Operational Execution Instruments (`2.3.2-operational-execution-instruments.md`)
* `2.3.3` Security Deposits, Advances & Retainers (`2.3.3-security-deposits-advances-and-retainer-holdings.md`)
* `2.3.4` Immutable History & Contra-Entry Reversal (`2.3.4-immutable-history-and-contra-entry-reversal-rule.md`)
* `2.4.1` Chart of Accounts & Money Buckets (`2.4.1-chart-of-accounts-and-money-buckets.md`)
* `2.4.2` Double-Entry Financial Conservation Law (`2.4.2-double-entry-financial-conservation-law.md`)
* `2.4.3` Physical Stock Conservation & Movement (`2.4.3-physical-stock-conservation-and-movement-ledger.md`)
* `2.4.4` Temporal Non-Collision Lock (`2.4.4-temporal-non-collision-lock.md`)

### Plane 3: State Machine & Rules Engine (`3.1.1` – `3.4.3`, 12 Files)
* `3.1.1` Universal Document Lifecycle (`3.1.1-universal-document-lifecycle.md`)
* `3.1.2` Industry Operational Pipelines (`3.1.2-industry-operational-pipelines.md`)
* `3.1.3` Controlled Exceptions, Voids & Approvals (`3.1.3-controlled-exceptions-voids-and-manager-approvals.md`)
* `3.2.1` Tiered & Time-Based Pricing (`3.2.1-tiered-and-time-based-pricing-resolution.md`)
* `3.2.2` Promotions, Bundles, Coupons & Loyalty (`3.2.2-promotions-bundles-coupons-vouchers-and-loyalty.md`)
* `3.2.3` Statutory MRP Ceiling & Margin Guardrails (`3.2.3-statutory-mrp-ceiling-and-margin-guardrails.md`)
* `3.3.1` Multi-Jurisdiction Tax Engine (`3.3.1-multi-jurisdiction-tax-engine.md`)
* `3.3.2` Multi-Currency FX & Rounding Ledger (`3.3.2-multi-currency-fx-and-rounding-ledger.md`)
* `3.3.3` Tamper-Proof Numbering & Period Locks (`3.3.3-tamper-proof-numbering-and-period-locks.md`)
* `3.4.1` Real-Time Event Bus (`3.4.1-real-time-event-bus.md`)
* `3.4.2` Threshold Alerts & Escalation Rules (`3.4.2-threshold-alerts-and-escalation-rules.md`)
* `3.4.3` Recurring Billing, Staff & Third-Party Commissions (`3.4.3-recurring-billing-staff-and-third-party-commissions.md`)

### Plane 4: Interaction & Projection Plane (`4.1.1` – `4.4.4`, 20 Files)
* `4.1.1` Brand Identity, Theme Engine & Viewport Shell (`4.1.1-brand-identity-theme-engine-and-viewport-shell.md`)
* `4.1.2` Universal Warnings, Alerts & Feedback (`4.1.2-universal-warnings-alerts-and-feedback-states.md`)
* `4.1.3` Zero-Mouse Hotkeys, Scanner & Ergonomics (`4.1.3-zero-mouse-hotkeys-scanner-and-touch-ergonomics.md`)
* `4.1.4` 6-Digit PIN Pad, Lock & Override Modals (`4.1.4-six-digit-pin-pad-lock-screen-and-override-modals.md`)
* `4.1.5` Centered Auth, Onboarding & Trial UI (`4.1.5-centered-auth-onboarding-and-trial-conversion-ui.md`)
* `4.2.1` Customer Bar & Multi-Tender Checkout (`4.2.1-customer-bar-and-multi-tender-checkout-modal.md`)
* `4.2.2` Shift Lifecycle & Blind Cash Reconciliation (`4.2.2-shift-lifecycle-and-blind-cash-reconciliation-drawer.md`)
* `4.2.3` Anti-Fraud Returns & Credit Note UI (`4.2.3-anti-fraud-returns-bill-recall-and-credit-note-ui.md`)
* `4.2.4` Specialized Terminal Views (`4.2.4-specialized-terminal-views-display-kds-kiosk-mobile.md`)
* `4.3.1`–`4.3.7` The 7 FOH Engine UIs (`4.3.1`–`4.3.7`)
* `4.4.1`–`4.4.4` Back-Office Portals, Settings, Super-Admin & `/ui-preview` Sandbox (`4.4.1`–`4.4.4`)

### Plane 5: Edge, Hardware & Offline Resilience (`5.1.1` – `5.3.4`, 12 Files)
* `5.1.1`–`5.1.4` Print Bridge, KOT Failover, Thermal Labels, PDF Engine & Customer Display (`5.1.1`–`5.1.4`)
* `5.2.1`–`5.2.4` Live Scale Driver, Scanner/Camera/RFID Bus, RJ11 Drawer & EDC Hooks (`5.2.1`–`5.2.4`)
* `5.3.1`–`5.3.4` Local-First Edge DB, Offline Numbering/Stock/Credit, Offline PIN/Sync & Crash Recovery (`5.3.1`–`5.3.4`)

### Plane 6: Rails, Communications, Fiscalization & 67-Business Matrix (`6.1.1` – `6.4.4`, 16 Files)
* `6.1.1`–`6.1.4` Non-Guessable Invoices (`stackies.app/inv-yymmdd-001-[rand3]`), Alerts, Retry Queue & Client Portal (`6.1.1`–`6.1.4`)
* `6.2.1`–`6.2.4` SaaS Billing/Bank Slips, Dynamic QR/`Pay Now`, Pre-Auth/Wallets/EMI, Bank Recon & Editable MDR % (`6.2.1`–`6.2.4`)
* `6.3.1`–`6.3.4` Tax IDs/FTZ, E-Invoicing (`ZATCA`/`GST`/`MTD`/`IRD`), WHT/Excise/Clinical/Depreciation & GDPR/RTL (`6.3.1`–`6.3.4`)
* `6.4.1`–`6.4.4` E-Commerce/Delivery/iCal/Xero, Open API/CSV/Backups, Cross-Plane Workflows & **67-Business Matrix** (`6.4.1`–`6.4.4`)
