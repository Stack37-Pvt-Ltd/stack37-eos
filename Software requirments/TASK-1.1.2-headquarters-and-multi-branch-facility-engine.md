# STACK37 EOS — Technical Specification: TASK-1.1.2
### Headquarters (HQ) & Multi-Branch Spatial Facility Engine
**Document Reference:** `TASK-1.1.2-SPEC`  
**Parent Document:** [`ARCH-001`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/ARCH-001-universal-system-architecture.md) (Plane 1: Fleet & Tenancy Governance)  
**Governance:** Chief Executive Officer, STACK37 (Pvt) Ltd  
**Status:** CEO-Approved Final Specification  
**Established Date:** 2026-11-30  

---

## 1. Architectural Purpose & Real-World Reality

A commercial business is rarely a single flat space. A single legal corporate entity (e.g., *“City Retailers (Pvt) Ltd”*, TIN: `104829102`) operates across diverse physical facilities: central administration offices, customer-facing storefronts, bulk warehouses, production kitchens, and maintenance depots.

`TASK-1.1.2` defines how STACK37 EOS organizes, isolates, and coordinates these physical locations. It guarantees that inventory, cash registers, staff assignments, and operational notes remain strictly partitioned per location while rolling up seamlessly into the master company tax and financial ledgers.

---

## 2. Facility Classifications (The 5 Universal Types)

Every physical branch provisioned under an organization is classified into one of **5 Universal Facility Types** (covering all 67 cataloged business models):

```
┌────────────────────────────────────────────────────────────────────────┐
│                   ORGANIZATION: "City Retailers Ltd"                   │
│                                                                        │
│   [HEADQUARTERS (HQ)] ──► Master Legal Accounts, Company Configuration │
│          │                                                             │
│          ├───────────────────────┬────────────────────────┐            │
│          ▼                       ▼                        ▼            │
│   [RETAIL STORE]          [RETAIL STORE]          [WAREHOUSE]          │
│   Storefront Counters     Storefront Counters     Bulk Storage & PO/GRN│
│   Store Stock: 150 units  Store Stock: 200 units  Hub Stock: 5,000 u   │
└────────────────────────────────────────────────────────────────────────┘
```

1. **`HEADQUARTERS` (`HQ`):**
   * The administrative hub. Hosts central accounting, organizational profile, global billing, and executive reporting.
   * Auto-created on signup; unexposed to single-branch users to keep single-store operations simple.
2. **`RETAIL_STORE_OR_OUTLET` (`STORE`):**
   * Customer-facing sales floors (Supermarkets, Fashion stores, Hardware shops, Dining rooms, Salons, Clinics).
   * Hosts checkout registers, fast-scanning counters, and walk-in sales.
3. **`STORAGE_OR_WAREHOUSE` (`WAREHOUSE`):**
   * Inventory storage hubs with no retail counters. Specializes in vendor Goods Received Notes (GRN), bulk pallet holding, and dispatch transfers.
4. **`PRODUCTION_OR_PREP_FACILITY` (`PRODUCTION`):**
   * Where raw goods are converted into finished products (Restaurant central prep kitchens, Bakeries, Food packaging, Tailoring cutting rooms, Compounding labs).
5. **`SERVICE_OR_MAINTENANCE_BAY` (`SERVICE`):**
   * Dedicated workshop facilities (Auto repair bays, vehicle detailing centers, electronics hardware repair labs).

---

## 3. Immutable Architectural Invariants

1. **The Permanent Headquarters Invariant:**
   * Every organization must have **exactly one** active branch with `is_headquarters = true`.
   * The system automatically provisions this branch on Day 1 (`code: 'HQ', name: 'Headquarters'`).
   * **Rule:** A user can reassign HQ status to another branch, but they can **never delete or deactivate** the active HQ branch. An organization with zero HQ branches is mathematically impossible in the database.
2. **The Zero-Delete Invariant on Invoiced Branches:**
   * If a branch has even **one single invoice, customer receipt, shift record, or inventory movement**, the database physically rejects `DELETE`.
   * **Rule:** The branch can only be set to `is_active = false`. It is hidden from POS registers, cashier logins, and active drop-downs, but all historical tax and financial records remain permanently preserved for statutory audits.
3. **Spatial Inventory Isolation:**
   * Each facility maintains its own independent stock-on-hand ledger.
   * Selling an item at Branch 1 depletes only Branch 1's inventory. Cross-branch inventory movements must flow through a formal Inter-Branch Transfer.

---

## 4. Facility Spatial & Operational Profiles

Every branch profile maintains the following data fields:

* **Identity & Code:**
  * Branch Legal Display Name (e.g., *"City Supermarket — Colombo 03"*).
  * Unique Branch Code (e.g., `HQ`, `B01`, `B02`, `WH1`) used as the prefix for all receipts and documents generated at that location (`INV-B01-000142`).
* **Physical & Spatial Data:**
  * Street Address, City, Postal Code, Country.
  * GPS Latitude & Longitude (used for delivery routing and mobile staff geofencing).
* **Branch Leadership & Privacy:**
  * Assigned Branch Manager user ID.
  * **Strict Receipt Privacy Rule:** Branch Manager's personal/direct phone number is **STRICTLY EXCLUDED** from customer bills and receipts under all circumstances. Customer receipts display only the store's general landline / public helpline.
  * `show_employee_phones_to_team` (Toggle): Controls whether staff can see colleagues' direct mobile numbers in the internal employee directory (default: `false`).
* **Operating Schedule & Holiday Calendars:**
  * Operating Hours: Configurable open/close times per day of the week (e.g., Mon–Sat `08:00 – 21:00`, Sun `09:00 – 14:00`).
  * Statutory & Mercantile Holiday Calendar: Toggle open/closed status for public holidays to suppress false low-stock and attendance alarms.

---

## 5. Clean Customer Receipt Layout & Privacy Standards

Customer receipts are clean, concise, and protect corporate/executive privacy:
* **Excluded from Standard Consumer Bills:** Tax Identification Number (TIN), Company Business Registration Number (BRN), and Branch Manager Name/Phone are **strictly hidden** on regular customer receipts. (TIN/BRN are printed exclusively on formal B2B Tax Invoices when explicitly requested by a corporate client).
* **Contact Phone:** All receipts print the single **Company Main Helpline / Customer Care Phone**, ensuring centralized support.

```
┌──────────────────────────────────────────────────────────┐
│              CITY RETAILERS (PVT) LTD                    │ ◄ Company Name
│                                                          │
│              Colombo 03 Outlet (Store 01)                │ ◄ Branch Name & Code
│         45 Galle Road, Kollupitiya, Colombo 03           │ ◄ Store Physical Address
│             Customer Care: +94 11 777 8888               │ ◄ Company Main Phone
├──────────────────────────────────────────────────────────┤
│ Receipt: #INV-B01-004928          Date: 2026-11-30 20:45 │
│ Cashier: Kasun                    Terminal: POS-01       │
└──────────────────────────────────────────────────────────┘
```

---

## 6. Emergency POS Cross-Stock Lookup & Transfers

### 6.1 Emergency Counter Stock Lookup
* At the checkout counter, when an item is out of stock or low, the cashier presses `[Check Other Branches]`.
* Screen displays live stock: *"Store 01 (Here): 0 units | Store 02 (Downtown): 14 units | Warehouse: 150 units"*.
* **Manager Permission Setting:** In `Branch Settings`, the owner/manager controls:
  `allow_cashier_cross_stock_lookup = true/false` (Toggle ON or OFF).

### 6.2 Inter-Branch Requisitions & In-Transit Tracking
1. **Request:** Branch 1 triggers an electronic requisition: *"Request 10 units of Anchor Butter 200g from Warehouse"*.
2. **Approval & Dispatch:** The dispatching branch approves and creates a Transfer Note. 
3. **In-Transit State:** The 10 units immediately leave Branch 2's available stock and enter `IN_TRANSIT` status.
4. **Receipt & Reconciliation:** Branch 1 receives the goods, inspects them, and clicks "Confirm Received" (Goods Received Note). Stock is officially added to Branch 1's selling inventory.

### 6.3 Location-Specific Price Overrides
* Controlled by an owner setting: `allow_branch_price_overrides = true/false`.
* When enabled, a branch manager can adjust selling prices for their specific location (e.g., Airport outlet charging 15% higher) while master products remain unified.

---

## 7. Lightweight Operational Notes (Anti-Politics Architecture)

To prevent internal workplace gossip and employee politics, STACK37 EOS completely replaces open conversational chat rooms with **structured, task-driven operational notes**:

```
┌────────────────────────────────────────────────────────────────────────┐
│                   LIGHTWEIGHT OPERATIONAL NOTES                        │
├────────────────────────────────┬───────────────────────────────────────┤
│ ALLOWED (Official & Logged)    │ DISALLOWED (Zero Gossip Chat)         │
├────────────────────────────────┼───────────────────────────────────────┤
│ • Shift Handover Notes         │ • Open conversational messaging       │
│ • Cash Variance Explanations   │ • Social chatter & group threads      │
│ • Leave & Absence Requests     │ • Direct cross-branch staff texting   │
│ • Stock Issue Memos            │ • Unmonitored private direct chats    │
└────────────────────────────────┴───────────────────────────────────────┘
```

* **Leave Request Workflow:** Staff submit date, duration, reason, and covering colleague. The Branch Manager approves or rejects with a single click.
* **Cross-Branch Contact Restriction & Modal:**
  * Cashiers and staff in Branch 1 cannot directly message staff in Branch 2.
  * If attempted, the system displays a clear modal:
    ```
    ┌────────────────────────────────────────────────────────────┐
    │ 🔒 Cross-Branch Communication Restricted                  │
    ├────────────────────────────────────────────────────────────┤
    │ Direct communication with other branches is restricted     │
    │ by company policy.                                         │
    │                                                            │
    │ Would you like to forward this note to your Branch Manager │
    │ (Mr. Perera) to coordinate with Branch 2?                  │
    │                                                            │
    │ [Cancel]                         [Forward to Manager]      │
    └────────────────────────────────────────────────────────────┘
    ```

---

## 8. Database Schema Blueprint

```sql
-- Branch Facility Table
CREATE TABLE branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  name VARCHAR(150) NOT NULL,
  code VARCHAR(20) NOT NULL,
  facility_type VARCHAR(30) NOT NULL CHECK (facility_type IN (
    'HEADQUARTERS', 'RETAIL_STORE', 'STORAGE_OR_WAREHOUSE', 
    'PRODUCTION_OR_PREP', 'SERVICE_OR_MAINTENANCE'
  )),
  is_headquarters BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  address_line1 VARCHAR(255),
  address_line2 VARCHAR(255),
  city VARCHAR(100),
  postal_code VARCHAR(20),
  country_code VARCHAR(2) NOT NULL,
  latitude NUMERIC(10, 7),
  longitude NUMERIC(10, 7),
  phone VARCHAR(50),
  email VARCHAR(100),
  manager_user_id UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_branch_code_per_org UNIQUE (organization_id, code)
);

-- Branch Operational Settings
CREATE TABLE branch_settings (
  branch_id UUID PRIMARY KEY REFERENCES branches(id) ON DELETE RESTRICT,
  allow_price_overrides BOOLEAN NOT NULL DEFAULT false,
  allow_cashier_cross_stock_lookup BOOLEAN NOT NULL DEFAULT true,
  show_employee_phones_to_team BOOLEAN NOT NULL DEFAULT false,
  allow_cross_branch_staff_notes BOOLEAN NOT NULL DEFAULT false,
  operating_hours JSONB NOT NULL DEFAULT '{}'::jsonb,
  holiday_calendar JSONB NOT NULL DEFAULT '[]'::jsonb
);

-- Lightweight Operational Notes
CREATE TABLE operational_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  author_user_id UUID NOT NULL REFERENCES users(id),
  note_type VARCHAR(30) NOT NULL CHECK (note_type IN (
    'SHIFT_HANDOVER', 'CASH_VARIANCE', 'LEAVE_REQUEST', 'STOCK_ISSUE', 'GENERAL_MEMO'
  )),
  subject VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'ACKNOWLEDGED')),
  reviewed_by_user_id UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 9. Validation Sign-Off

* **Task ID:** `TASK-1.1.2`
* **Coverage:** 100% of spatial facilities, invariants, receipt disclosures, cross-stock lookups, operating calendars, and operational note controls.
* **CEO Approval Status:** **APPROVED & LOCKED**.
