# Stackies (`stackies.stack37.com`) — Approved Production Push List & Record

**Governance:** Chief Executive Officer, STACK37 (Pvt) Ltd  
**Source:** Approved specifications in `Software requirments/` (`1.1.1` – `6.4.4`)  
**Excluded (Unapproved / Parked):** `FUTURE-ROADMAP-PARKING-LOT.md` & `ROADMAP-CONSUMER-NETWORK-001.md`  
**Last Updated:** 2026-12-02 (Commit `f6f0601` live on `https://stackies.stack37.com`)

---

## 1. Already Live in Production (`https://stackies.stack37.com`)

| Feature | Spec Ref | Live Status |
| :--- | :--- | :--- |
| Canonical `stackies.stack37.com` Routing + `stackie.` / `mybusiness.` Redirects | `4.1.1` | **LIVE** (`244c4af`) |
| Transparent `Stackies` Logo (`stackies-logo.png`) & S-Emblem Favicon | `4.1.1` | **LIVE** (`917ce40`, `f6f0601`) |
| Centered Crisp Minimal Auth, Email Verify & 15m Password Reset (`EOS_RECOVERY_SECRET`) | `4.1.5` | **LIVE** (`46c81e2`) |
| Collapsible Left Sidebar Shell & Per-User 4-Color Accent Engine | `4.1.1` | **LIVE** (`baeab48`) |
| 60-Second Business Registration & 7-Day Trial | `1.1.1`, `1.4.1`, `1.4.2` | **LIVE** |
| Barcode POS (`Cash`, `Card`, `Uber`, `PickMe`, Split Tenders, 20% Cap) | `4.3.1`, `3.4.3` | **LIVE** |
| Custom Product CRUD, Drafts Review & Bulk Opening Stocktake | `2.2.1` | **LIVE** |
| Basic Customer Directory (Title-Case Hygiene) & Team Invites | `2.1.1`, `1.3.1` | **LIVE** |
| Stackies v1.0 Core DB Schema & RPCs (`20261201000001_stackies_v1_core.sql`) | `1.1.2`, `2.1.2`, `3.2.2`, `3.3.1`, `4.2.2` | **LIVE IN SUPABASE** |

---

## 2. Recommended Next Push — Batch 1 (Store Safety, Cash & Credit Control)
*Database tables and RPCs are already live in Supabase (`20261201000001_stackies_v1_core.sql`); only UI + Server Action wiring is needed.*

| Order | Feature | Approved Spec Ref | Status |
| :--- | :--- | :--- | :--- |
| **1.1** | **Owner Universal Tax, Credit & Store Toggles UI** (Country-aware Tax Pack: `LK` VAT/SSCL, `SG`/`AU` GST, `GB` VAT, `IN` CGST+SGST/IGST, `US` State+County Sales Tax; Tax-Inclusive/Exclusive, Card MDR %, Main Helpline, Scale/Bottle Return/MRP switches) | `1.1.1`, `1.2.5`, `3.3.1`, `3.3.2` | **PUSHED (Batch 1)** |
| **1.2** | **Blind Shift Cash Count & Z-Report** (`open_pos_shift` / `close_pos_shift_blind`) | `4.2.2` | **PUSHED (Batch 1)** |
| **1.3** | **POS Anti-Scraping & Privacy-Safe Receipts** (`Customer Walking` default, cart-empty search lock, `077••••890` phone mask, hide TIN/BRN/Manager phone on consumer bills) | `1.1.2`, `1.1.4`, `2.1.1`, `4.2.1` | **IN_PROGRESS (Helpers + Shift Wired)** |
| **1.4** | **3-Order Credit Gate & Gift Vouchers** (3 completed orders before credit, never print Credit Limit, partial balance voucher carryover) | `2.1.2`, `3.2.2` | **IN_PROGRESS (DB + Actions Live)** |
| **1.5** | **Live Resend Staff Invite Emails** (Add `RESEND_API_KEY` to Vercel Production) | `6.1.1` | **WAITING VERCEL KEY** |

---

## 3. Queued Production Batches (After Batch 1)

### Batch 2 — Team Security, Operational Notes & Support
| Feature | Approved Spec Ref | Status |
| :--- | :--- | :--- |
| Role-Stacking, Time-Expiring Quick Exceptions, 6-Digit Quick PIN, `[F7]` Lock & `[Terminate All Sessions]` | `1.3.1` – `1.3.4`, `4.1.4` | **QUEUED** |
| Lightweight Operational Notes & 1-Click Manager Leave Approval | `1.1.2` | **QUEUED** |
| Embedded Support Chat, `<= 15MB` Bank Slip Upload & 20m Read-Only Diagnostic Session | `1.2.1`, `1.2.4` | **QUEUED** |

### Batch 3 — Back-Office ERP, Accounting & Billing
| Feature | Approved Spec Ref | Status |
| :--- | :--- | :--- |
| Suppliers (Owner-Approved Deletion), `PO -> GRN -> Vendor Bill` 3-Way Match & Blind Stock-Taking | `2.1.3`, `2.4.3`, `4.4.1` | **QUEUED** |
| Dual-Mode Accounting (Owner Money Cards + `1000–6000` CoA, Adjusting Journals, P&L, Balance Sheet) | `2.4.1`, `2.4.2`, `4.4.2` | **QUEUED** |
| 3-Plan Billing (`Starter / Growth / Pro`) & `7+7` Trial Paywall | `1.4.3`, `4.1.5`, `6.2.1` | **QUEUED** |
| Anti-Fraud Sales Returns, Credit Notes & Hard MRP / Below-Cost Guardrails | `3.1.3`, `3.2.3`, `4.2.3` | **QUEUED** |

### Batch 4 — Multi-Industry Engines & Isolated Super-Admin
| Feature | Approved Spec Ref | Status |
| :--- | :--- | :--- |
| Engines 2–7 (Showroom/Matrix/Gold/EMI, F&B Floor/KOT, Booking/Rental, Job Cards, Clinical, Memberships) | `4.3.2` – `4.3.7` | **QUEUED** |
| Isolated `admin.stack37.com` Super-Admin Control Tower | `1.2.1` – `1.2.5`, `4.4.3` | **QUEUED** |
| Hardware Print Bridge, Live Scale Driver & IndexedDB Offline Continuity | `5.1.1` – `5.3.4` | **QUEUED** |
