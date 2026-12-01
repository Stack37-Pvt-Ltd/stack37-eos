# Stackies (STACK37 EOS) — Universal System Architecture Specification
### Document Reference: `ARCH-001`
**Product Brand:** **Stackies** (`stackies.stack37.com` ➔ future `stackies.app`) — *A product by STACK37* (shown in Settings ➔ About only)  
**System Classification:** Multi-Tenant Cloud Enterprise Operating System  
**Document Status:** All 6 Planes Specified & Synchronized (UI Preview Active at `/ui-preview`)  
**Established Date:** 2026-11-30  
**Last Updated:** 2026-12-01  

---

## 1. Executive Architectural Blueprint

STACK37 EOS is governed by **6 Unified System Planes**. These planes decouple high-level commercial governance, database state, mathematical invariants, screen interactions, and edge hardware into a zero-leakage, modular topology.

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ PLANE 1: THE FLEET & TENANCY GOVERNANCE PLANE                                          │
│ Multi-Tenant Isolation | Organization Fleet | Facility Hierarchy | Licensing Lifecycle │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ PLANE 2: THE UNIVERSAL COMMERCE ONTOLOGY & INVARIANTS PLANE                            │
│ The 4 Primitives (Actors, Resources, Contracts, Ledgers) | Mathematical Conservation  │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ PLANE 3: THE STATE MACHINE & RULES ENGINE PLANE                                        │
│ Document Lifecycles | Fiscal/Tax Engine | Multi-Currency Engine | Event Automation Bus  │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ PLANE 4: THE INTERACTION & PROJECTION PLANE                                            │
│ Universal UI Shell | 7 FOH Engines | Touch Ergonomics | Zero-Mouse Hotkey Protocols   │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ PLANE 5: THE EDGE, HARDWARE & OFFLINE RESILIENCE PLANE                                 │
│ Hardware Abstraction (ESC/POS, Scales, Scanners) | Local-First Edge Sync Engine        │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ PLANE 6: THE RAILS, COMMUNICATIONS & INTEGRATION PLANE                                 │
│ Omni-Channel Messaging (SMS/WhatsApp) | Global Payment Rails | Government Fiscal APIs │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Specification Architecture (The Child Specifications)

This root document establishes the constitutional laws of STACK37 EOS. It delegates technical implementation across 5 specialized child blueprints:

* **`ARCH-002` (Data & Schema Specification):** PostgreSQL multi-tenant schema, RLS policies, tables, and foreign keys.
* **`ARCH-003` (FOH Screens & Interaction Blueprints):** Wireframes, keybindings, and workflows for all 7 Counter Engines.
* **`ARCH-004` (BOH Supply Chain & Finance):** Inventory valuation, recipe BOM depletion, procurement, and automated double-entry accounting.
* **`ARCH-005` (Hardware Abstraction & Offline Sync):** Thermal printer bytecode, scale RS232 protocols, and browser edge sync.
* **`ARCH-006` (External Rails, Communications & Fiscalization):** SMS/WhatsApp receipts, Stripe/LankaQR payment rails, and government fiscal APIs.

---

## 3. Deep Specification of the 6 Planes

### PLANE 1: The Fleet & Tenancy Governance Plane (The Platform Meta-Layer)

#### 1.0 Plane 1 Task Breakdown & Implementation Matrix
Plane 1 is engineered across 4 functional modules comprising 15 specific implementation tasks:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                        PLANE 1 TASK DECOMPOSITION HIERARCHY                            │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ 1.1 HIERARCHY & BOUNDARIES    │ 1.1.1 Tenant Entity, Unique Handle & Regional Defaults │
│                               │ 1.1.2 Headquarters (HQ) & Multi-Branch Spatial Matrix   │
│                               │ 1.1.3 Terminal Device Registry & Hardware Profiles     │
│                               │ 1.1.4 PostgreSQL Row-Level Security (RLS) Isolation     │
├───────────────────────────────┼────────────────────────────────────────────────────────┤
│ 1.2 SUPER-ADMIN FLEET TOWER   │ 1.2.1 Master Tenant Fleet Directory & Search Console   │
│                               │ 1.2.2 Tenant Lifecycle Engine (Active, Suspend, Purge) │
│                               │ 1.2.3 Tenant Profile & Plan Override Controls          │
│                               │ 1.2.4 Impersonation ("Login-as-Client") Support Audit   │
│                               │ 1.2.5 Dynamic Modular Feature Flags (Engine Toggles)   │
├───────────────────────────────┼────────────────────────────────────────────────────────┤
│ 1.3 USER IDENTITY & RBAC      │ 1.3.1 Granular Role Permission Matrix (5 Roles)        │
│                               │ 1.3.2 Fast-Switch Cashier Identity (4-Digit PIN & RFID)│
│                               │ 1.3.3 Terminal Session Lock & Inactivity Timeout       │
│                               │ 1.3.4 Anti-Fraud Supervisor PIN Override Gate          │
├───────────────────────────────┼────────────────────────────────────────────────────────┤
│ 1.4 ONBOARDING & DAY-ONE      │ 1.4.1 60-Second Self-Service Tenant Registration       │
│                               │ 1.4.2 Automatic Zero-Config Bootstrapper (Instant Sell)│
│                               │ 1.4.3 7-Day Free Trial Timer & Automated Paywall Gate  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

#### 1.1 Task 1.1.1: Tenant Organization Entity, Unique Handle & Regional Provisioning

##### A. Architectural Scope & Purpose
Defines the root tenant legal organization, its global identifier, vanity URL handle, referral engine identity, and region-driven defaults for the 6 initial launch countries.

##### B. Authentication & Workspace Creation Flow
The flow connects directly with the existing email verification architecture:
1. **User Account Creation (Auth Layer):**
   * User registers with Email & Password.
   * System dispatches verification email (Supabase Auth).
   * User verifies and gains authenticated session.
2. **Workspace Creation Form (Zero-Friction Engine):**
   * **Field 1: Business Name** (e.g., *"UK Super"*).
   * **Field 2: Country Selection** (e.g., *"Sri Lanka"*).
     * Automatically locks the Base Currency (e.g., `LKR`) and regional timezone.
   * **Field 3: Live Auto-Slug / Handle:**
     * Auto-suggests clean URL slug as user types: `app.stack37.com/uk-super`.
     * Live database uniqueness check validates availability; collision falls back to numbered options (e.g., `uk-super-1`).
     * Locks permanently upon creation (routes to customer support if legal rebrand required later).
   * **Field 4: Legal Registration Gate:**
     * Prompts: **"Is this business legally registered?"** `[No]` / `[Yes]`.
     * **If NO:** One click to continue. Unregistered and sole trader businesses proceed immediately with zero friction.
     * **If YES:** Instantly displays the country's most famous legal suffix chips:
       * Sri Lanka (`LK`): `(Pvt) Ltd`, `PLC`, `Ltd` (Suggests *"UK Super (Pvt) Ltd"*).
       * Singapore (`SG`): `Pte Ltd`, `Ltd`.
       * United Kingdom (`GB`): `Ltd`, `Limited`, `LLP`.
       * United States (`US`): `LLC`, `Inc`, `Corp`.
       * Australia (`AU`): `Pty Ltd`, `Ltd`.
       * India (`IN`): `Pvt Ltd`, `LLP`, `Limited`.
   * **Field 5: Owner Mobile Number is NOT Required:**
     * The business owner's mobile number is completely omitted from the registration form to eliminate signup drop-off.
     * End-customer mobile numbers are captured strictly on-the-fly at checkout only if the customer requests an e-receipt or SMS invoice.
3. **Workspace Ready State:**
   * User clicks **"Create Workspace"** ➔ Workspace is initialized and immediately open for business.

##### C. The 6 Initial Launch Regions & Automatic Configuration Cascades
Selecting a country upon registration or in tenant settings automatically cascades regional defaults into the workspace:

| Country Code & Name | Base Currency | Default Timezone | Primary Entity Statutory IDs | Default Regional Tax Regime | Country-Specific Legal Suffixes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`LK` — Sri Lanka** | `LKR` (Rs.) | `Asia/Colombo` (`UTC+05:30`) | `BRN` (Business Reg) & `TIN` (Tax ID) | Independent `VAT` & `SSCL` configuration | `(Pvt) Ltd`, `PLC`, `Ltd` |
| **`SG` — Singapore** | `SGD` (S$) | `Asia/Singapore` (`UTC+08:00`) | `UEN` (Unique Entity Number) | `GST` (Goods and Services Tax - 9%) | `Pte Ltd`, `Ltd` |
| **`GB` — United Kingdom** | `GBP` (£) | `Europe/London` (`UTC+00:00` / `BST`) | `CRN` (Company Reg) & `VAT Reg No` | `HMRC VAT` (Standard 20%, Reduced 5%, Zero) | `Ltd`, `Limited`, `LLP` |
| **`US` — United States** | `USD` ($) | Selectable US Zones (e.g. `America/New_York`) | `EIN` (Employer Identification Number) | State + County Compounding Sales Tax | `LLC`, `Inc`, `Corp` |
| **`AU` — Australia** | `AUD` (A$) | `Australia/Sydney` / `Melbourne` (`UTC+10:00`) | `ABN` (Australian Business No) / `ACN` | `ATO GST` (Goods and Services Tax - 10%) | `Pty Ltd`, `Ltd` |
| **`IN` — India** | `INR` (₹) | `Asia/Kolkata` (`UTC+05:30`) | `GSTIN` (GST Identification) & `PAN` | Dual `GST` (`CGST` + `SGST` / `IGST`) | `Pvt Ltd`, `LLP`, `Limited` |

##### D. Regional Policy Stacking & Progressive Statutory Profiling
* **Regional Stack Encapsulation:** Statutory rules, fiscal schemas, and tax calculators are encapsulated in country configuration packs. Platform-level updates to a country pack apply automatically to all businesses in that country without cross-border leakage.
* **Progressive Day-2 Statutory Nudge:** Tax numbers (`TIN`, `UEN`, `EIN`, `GSTIN`) are never asked on Day 1. On Day 2 or the next session, a non-blocking banner prompts: *"Complete your statutory profile: Add your Taxpayer Identification Number to enable official tax invoice printing."*
* **Logo & Document Asset Management:**
  * **Accepted Image Formats:** `PNG`, `JPG`/`JPEG`, `WebP`, `SVG` (Crisp vector), `GIF`, and `HEIC`/`HEIF` (Direct upload from iPhone/mobile cameras).
  * **Accepted Document Formats:** `PDF` (for business registration certificates, tax clearance letters, and bill attachments).
  * **Strict File Size Guardrails:** Hard limit of **10 MB** for images and **15 MB** for multi-page PDF documents. Uploads exceeding 15 MB are automatically rejected at the client and server edge to protect database and object storage performance.
  * **Blocked Formats:** Raw heavy graphic design binaries (`.ai`, `.eps`, `.psd`, `.cdr`) are explicitly rejected with friendly guidance to export as PNG/SVG.
  * **Dual Rendering Engine:** Web & A4 PDF invoices display the high-res colored logo; thermal receipt printers automatically process the logo through a 1-bit Floyd-Steinberg dithering algorithm, converting it into a crisp, non-smudging monochrome graphic.

---

#### 1.2 Structural Boundary Hierarchy (Tasks 1.1.2 - 1.1.4)
All state, computation, and transactions exist strictly within a 5-tier boundary hierarchy:

$$\text{Platform Fleet (STACK37)} \longrightarrow \text{Tenant Organization} \longrightarrow \text{Operating Facility / Branch} \longrightarrow \text{Workstation Terminal} \longrightarrow \text{Authenticated Session}$$

* **Tenant Isolation Invariant (`TASK-1.1.4`):** Direct cross-tenant data queries are structurally blocked at the database engine level via PostgreSQL Row Level Security (RLS). A tenant can never query, observe, or mutate records outside its unique `organization_id`.
* **The Permanent Headquarters Invariant (`TASK-1.1.2`):** Every newly provisioned organization automatically generates a primary headquarters branch (`is_headquarters = true, code = 'HQ'`). Additional physical stores, fulfillment warehouses, or sales offices attach as child branches.
* **Terminal Profiles (`TASK-1.1.3`):** Every physical device on the shop floor registers a unique `terminal_id` tied to an operating mode:
  * `REGISTER`: Standard cashier POS counter with cash drawer control.
  * `KDS`: Kitchen Display System with bump-bar / touch fulfillment.
  * `KIOSK`: Locked customer self-lookup and price checker.
  * `MOBILE`: Handheld waiter tablet or mobile stocktaking terminal.

#### 1.3 Tenant Lifecycle & Super-Admin Control Tower (Tasks 1.2.1 - 1.2.5)
The Platform Operator (STACK37 Super-Admin) governs client accounts via an immutable lifecycle state machine:

$$\text{Pending Verification} \xrightarrow{\text{Verify}} \text{Active (Trial / Paid)} \underset{\text{Resume}}{\overset{\text{Grace Expiry}}{\rightleftharpoons}} \text{Suspended} \xrightarrow{\text{Purge}} \text{Terminated}$$

* **Tenant Actions:**
  * `ACTIVATE` (`TASK-1.2.2`): Issues digital credentials, unlocks feature modules, provisions default ledger charts.
  * `SUSPEND` (`TASK-1.2.2`): Enforces read-only mode or intercepts UI with a payment paywall banner when subscription fails.
  * `TERMINATE` (`TASK-1.2.2`): Soft-deletes tenant schema, revokes active API tokens, initiates 30-day archival retention.
  * `IMPERSONATE` (`TASK-1.2.4`): Authenticates a super-admin into a client workspace under an audited, read-only diagnostic session with strict audit logging.
  * `EDIT` (`TASK-1.2.3`): Administrative updates to business profile, plan tier, or owner contact.
* **Capability Toggles (`TASK-1.2.5`):** Super-admin can toggle specific engines (e.g., Hotel Booking Engine, F&B Kitchen Module) dynamically per tenant without codebase deployments.

---

### PLANE 2: The Universal Commerce Ontology & Invariants Plane

#### 2.1 The 4 Primitive Commercial Entities
Every commercial activity across all 67 businesses reduces to interactions between 4 entities:

1. **Actors:** Entities possessing identity, statutory registration (TIN/BRN), contact rails, and ledger accounts.
2. **Resources (Master Catalog):**
   * *Stocked Discrete Goods:* Tracked by integer count (e.g., canned food, spark plugs).
   * *Continuous Matter:* Tracked by floating-point physical dimensions (e.g., `kg`, `g`, `meters`, `sqft`, `liters`).
   * *Serialized Fixed Assets:* Tracked by unique hardware identifiers (e.g., Vehicle VIN/Plate, Electronics IMEI, Equipment Serial).
   * *Temporal Space & Slots:* Tracked by bounded timestamps (e.g., Room #204 per night, Tennis Court per hour).
   * *Service & Human Labor:* Intangible work rates (e.g., Master Stylist Cut, Technician Diagnostic Hour).
3. **Contracts & Operational Instruments:** Dynamic commitments that orchestrate resources between actors (Orders, Rental Agreements, Job Cards, Invoices).
4. **Ledgers:** Immutable, append-only journal entries. Once written, a ledger record is mathematically impossible to update or delete; corrections require an offsetting contra-entry.

#### 2.2 Mathematical Conservation Laws (System Invariants)
The software enforces 3 absolute physical conservation laws:

1. **Conservation of Financial Value (Double-Entry Invariant):**
   $$\forall \text{ Transaction } T: \quad \sum \text{Debits} - \sum \text{Credits} = 0$$
   No financial balance changes without an equal and opposite entry across asset, liability, equity, expense, or revenue accounts.
2. **Conservation of Physical Matter (Inventory Invariant):**
   $$\text{Stock}_{\text{Current}} = \text{Stock}_{\text{Opening}} + \sum \text{Inflow} - \sum \text{Outflow} \pm \sum \text{Audited Adjustments}$$
   Stock counts can never mutate without a linked source document (Goods Received Note, Sales Receipt, Transfer Note, or Scrap Slip).
3. **Temporal Non-Collision Invariant (Asset Hire / Booking):**
   $$\forall \text{ Asset } A, \quad \left[ T_{1\text{start}}, T_{1\text{end}} \right] \cap \left[ T_{2\text{start}}, T_{2\text{end}} \right] = \emptyset$$
   A unique physical asset or space cannot be double-booked across overlapping time intervals.

---

### PLANE 3: The State Machine & Rules Engine Plane (The Brain)

#### 3.1 Universal Document Lifecycle State Machine
All commercial instruments (Quotes, Orders, Job Cards, Room Bookings) transition across a deterministic state machine:

$$\text{Draft} \xrightarrow{\text{Validate}} \text{Committed / Active} \xrightarrow{\text{Execute}} \text{Fulfilled} \xrightarrow{\text{Settle}} \text{Reconciled / Closed}$$

* Every state transition emits an immutable system event (`OrderCommitted`, `ItemFulfilled`, `PaymentCaptured`).
* Intermediate statuses handle operational realities (e.g., `Job Card: Diagnosed ➔ Awaiting Parts ➔ In-Progress ➔ Completed`).

#### 3.2 Dynamic Policy & Calculation Pipeline
Before a transaction settles, it passes through a 5-stage calculation pipeline:

```
[Raw Order Lines]
       │
       ▼
[Stage 1: Pricing & Tier Resolution] (Wholesale, Retail, Staff, Happy Hour)
       │
       ▼
[Stage 2: Promotions & Bundle Engine] (Buy X Get Y, Combo Discounts, Cart Vouchers)
       │
       ▼
[Stage 3: Fiscalization & Tax Engine] (VAT, GST, SSCL, Sales Tax, Exemptions)
       │
       ▼
[Stage 4: Currency Valuation & FX] (Base Currency Conversion, Locked FX Rate)
       │
       ▼
[Stage 5: Credit Guardrails] (Customer Credit Limit Validation, Overdue Aging Checks)
```

---

### PLANE 4: The Interaction & Projection Plane (The Human Interface)

#### 4.1 The Universal Screen Geometry (Viewport Shell)
Every screen across all devices adheres to an ergonomic 4-zone geometry:
* **Zone A (Global Context Header):** Tenant Logo, Branch Selector, Terminal ID, Staff Avatar/PIN, Sync State, Lock Screen.
* **Zone B (Customer Identity Bar):** Customer Search (Phone/NIC/Code), Credit Account Balance, Loyalty Tier, Quick-Switch to Walk-in.
* **Zone C (Dynamic Interaction Workspace):** Swaps cleanly based on the active counter engine (Cart Table, Floor Map, Calendar, Job Card Kanban).
* **Zone D (Universal Settlement Bar):** Subtotal, Tax Breakdown, Discounts, Net Payable, and Tender Keys.

#### 4.2 The 7 Front-of-House Screen Projections
1. **Engine 1 (Fast Counter POS):** Retail scanning, RS232 scale weight auto-capture, bottle refunds.
2. **Engine 2 (Showroom & Trade Sales):** Multi-attribute variants, serial/warranty tracking, dimension cutting.
3. **Engine 3 (Hospitality & Dining):** Table floor maps, KOT split printing, modifiers, bill splitting.
4. **Engine 4 (Calendar, Asset & Booking):** Resource calendar matrix, security deposits, check-in/out.
5. **Engine 5 (Job Cards & Work Orders):** Asset intake, damage photos, technician labor + parts billing.
6. **Engine 6 (Clinical & Consultations):** Patient token queue, doctor clinical notes, lab test barcoding.
7. **Engine 7 (Memberships & Retainers):** Barcode attendance scanning, monthly class fees, B2B retainer invoices.

---

### PLANE 5: The Edge, Hardware & Offline Resilience Plane

#### 5.1 Hardware Abstraction Layer (HAL)
* **Thermal Printers:** Direct ESC/POS bytecode generation over USB, Ethernet LAN, and Bluetooth (80mm/58mm).
* **Electronic Weighing Scales:** Continuous serial stream reading (WebSerial / RS232 COM port) parsing live weight.
* **Barcode Scanners:** Keyboard Wedge HID emulation and Serial COM scanning with GS1 DataBar parsing.
* **Cash Drawers:** Low-voltage pulse triggers via 24V RJ11 printer kick ports.

#### 5.2 Local-First Distributed Sync Engine
* **Local Edge Database:** Every register runs an embedded local database (IndexedDB / SQLite / PGlite).
* **Autonomous Offline Operation:** If internet drops, registers continue scanning and printing without pause.
* **Conflict-Free Cloud Sync:** Asynchronous sync worker pushes local event logs to the central Supabase PostgreSQL database when reconnected.

---

### PLANE 6: The Rails, Communications & Integration Plane

#### 6.1 Omni-Channel Communications Engine
* Automated digital receipts delivered via SMS or WhatsApp Business API links.
* Operational job status updates and daily owner executive digests.
* One-Time Passwords (OTP) for customer verification and sensitive manager overrides.

#### 6.2 Global & Local Payment Rails
* Global processors: Stripe, Adyen, Apple Pay, Google Pay.
* National dynamic QR standards: LankaQR (Sri Lanka), UPI (India), PIX (Brazil).
* Customer Credit Accounts (Closed-Loop On-Account Ledger) with credit limit validation.

#### 6.3 External Ecosystem Webhooks & Fiscal APIs
* Government compliance hooks (ZATCA Phase 2 XML, Sri Lanka IRD, UK HMRC).
* Two-way sync with Shopify, WooCommerce, UberEats, and PickMe.

---

## 4. Status & Review Tracking

* **Plane 1 (Fleet & Tenancy Governance):** **Completed** (`1.1.1`–`1.4.3`, 16 tasks).
* **Plane 2 (Universal Commerce Ontology & Invariants):** **Completed** (`2.1.1`–`2.4.4`, 17 tasks).
* **Plane 3 (State Machine & Rules Engine):** **Completed** (`3.1.1`–`3.4.3`, 12 tasks).
* **Plane 4 (Interaction & Projection Plane):** **Completed** (`4.1.1`–`4.4.4`, 20 tasks; Linear/Stripe Minimal `Stackies` UI, 4 single-accent presets with **Blue** default, `lucide-react` 1.5px icons, zero emojis, readable `font-sans tabular-nums`, and 30-screen `/ui-preview` workbench under CEO visual review).
* **Plane 5 (Edge, Hardware & Offline Resilience):** **Completed** (`5.1.1`–`5.3.4`, 12 tasks).
* **Plane 6 (Rails, Communications & Fiscalization):** **Completed** (`6.1.1`–`6.4.4`, 16 tasks; all 67 sub-businesses mapped in `6.4.4`).
* **Master Index:** See [`00-MASTER-INDEX-AND-BUILD-GUIDE.md`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/00-MASTER-INDEX-AND-BUILD-GUIDE.md) and [`FUTURE-ROADMAP-PARKING-LOT.md`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/FUTURE-ROADMAP-PARKING-LOT.md).
