# STACK37 EOS — Front-of-House (FOH) Screens & Interaction Blueprints
### Document Reference: `ARCH-003`
**Product:** STACK37 EOS / My Business by STACK37  
**System Classification:** Front-of-House UI/UX & Interaction Engineering  
**Parent Document:** [`ARCH-001`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/ARCH-001-universal-system-architecture.md)  
**Document Status:** Working Child Specification (Queued for Future CEO Review)  
**Established Date:** 2026-11-30  

---

## 1. Scope & Purpose

This specification details **Plane 4 (Interaction & Projection Plane)** from `ARCH-001`. It establishes the exact UI screen wireframes, touch target dimensions, keyboard shortcut protocols, and cashier interactions across all **7 Front-of-House (FOH) Engines**.

---

## 2. Universal Ergonomic & Visual Standards

* **Design System Identity:** Official STACK37 Navy (`#0A192F`), Slate surfaces (`#F8FAFC`), crisp white cards (`#FFFFFF`), subtle Violet active accents (`#6366F1`), and high-contrast alert states.
* **Touch Target Invariant:** Minimum touch button size is **48×48px** with 8px margins to support rapid tapping by busy staff with wet or gloved hands.
* **Zero-Mouse Standard:** Every single counter action can be triggered entirely via standard 104-key USB keyboards without touching a mouse or screen.
* **Global Hotkey Map:**
  * `[F1]` - New Ticket / Open Cart
  * `[F2]` - Customer Search / Loyalty Modal
  * `[F3]` - Price & Stock Query Mode (does not affect active cart)
  * `[F4]` - Line Item Void (prompts reason code / supervisor PIN)
  * `[F8]` - Suspend / Hold Active Cart
  * `[F9]` - Recall Suspended Cart
  * `[F10]` - Bottle Deposit / Container Return Negative Line
  * `[SPACE]` - Instant Cash Settlement Modal
  * `[F11]` - Card EDC Trigger
  * `[F12]` - Dynamic LankaQR / UPI Trigger
  * `[ESC]` - Close Modal / Clear Field

---

## 3. The 7 Front-of-House Screen Blueprints

### 3.1 Engine 1: Fast Counter POS
* **Target Industries:** Supermarkets, Grocery Stores, Wine & Liquor, Pharmacies, Meat & Seafood.
* **Screen Wireframe:**
```
┌──────────────────────────────────────────────────────────┬──────────────────────────────┐
│ ZONE A: ACTIVE CART TABLE (Left 60% Width)               │ ZONE B: FAST-PICK & NUMPAD   │
│ Customer: Walk-in [F2] | Cart #01 | Cashier: Kasun       │ Scale Live:  1.250 kg [Zero] │
│ ├── Code ──┼── Description ────┼── Qty ─┼── Price ─┤ │ ┌────────────┬─────────────┐ │
│ │ 001      │ Anchor Butter 200g│ 2      │   850.00 │ │ │ [Carrot]   │ [Bread]     │ │
│ │ 002      │ Red Onions (Loose)│ 1.25 kg│   525.00 │ │ │ [Banana]   │ [Eggs]      │ │
│ │ 003      │ Return 2x Bottles │ -2     │  -100.00 │ │ ├────────────┴─────────────┤ │
│ └── Del: Void Line | F8: Hold | F9: Recall ────────────┘ │ [ 7 ] [ 8 ] [ 9 ] [ QTY ]  │ │
├──────────────────────────────────────────────────────────┤ [ 4 ] [ 5 ] [ 6 ] [ DISC]  │ │
│ ZONE C: SUMMARY & TOTALS BAR                             │ [ 1 ] [ 2 ] [ 3 ] [ PLU ]  │ │
│ Subtotal: Rs. 1,275.00 | VAT (18%): Rs. 153.00           │ [ 0 ] [ . ] [ C ] [ENTER]  │ │
│ NET PAYABLE: Rs. 1,428.00 | Units: 3.25                  ├────────────────────────────┤ │
│ [SPACE: CASH EXACT] [F11: CARD] [F12: LANKAQR]           │ [F10: BOTTLE RETURN]       │ │
└──────────────────────────────────────────────────────────┴────────────────────────────┘
```
* **Specific Mechanics:** Continuous RS232 scale reading, aisle barcode scale parsing (`20xxxxx`), shopping bag prompt, bottle refund negative lines.

---

### 3.2 Engine 2: Showroom & Trade Counter
* **Target Industries:** Home Electricals, Hardware, Paint Stores, Electrical/Lighting, Jewelry, Auto Spare Parts.
* **Specific Mechanics:**
  * Multi-attribute selector (e.g., Paint: Base + Color Code; Apparel: Size + Color).
  * Serial number / IMEI capture modal prompting on item add.
  * Warranty registration card printing.
  * Dimension cutting calculators (e.g., input 25 meters of 2.5mm cable, auto-computes price).
  * A4 / A5 Quotation ➔ Sales Order ➔ Invoice conversion.

---

### 3.3 Engine 3: Hospitality & Dining (F&B)
* **Target Industries:** Restaurants, Cafes, Bakeries, Fast Food, Cloud Kitchens.
* **Specific Mechanics:**
  * 2D Visual Floor Map (Zones: Indoor, Outdoor Terrace, Bar).
  * Table status color codes: Green (Vacant), Yellow (Seated/Ordering), Blue (KOT Sent), Red (Bill Printed).
  * Course timing: Starters, Mains, Desserts.
  * Modifiers modal ("No spicy", "Extra cheese", "Gluten-free").
  * Multi-station Kitchen Order Ticket (KOT) split printing (Bar vs Kitchen).
  * Bill Splitting: Split equally by number of guests, or split by individual seats/items.

---

### 3.4 Engine 4: Calendar, Asset & Booking
* **Target Industries:** Holiday Rental Villas, Boutique Resorts, Car/Van Rental Fleets, Sports Centers, Equipment Hire.
* **Specific Mechanics:**
  * Interactive Calendar Grid (Horizontal time/dates vs Vertical room/vehicle resources).
  * Color-coded booking blocks: Provisional, Confirmed, Checked-In, Cleaning/Maintenance.
  * Security Deposit Holding: Authorize and hold deposit (cash or card pre-auth).
  * Check-In / Check-Out Inspection: Digital checklist capturing existing vehicle scratches, fuel gauge level, or room minibar consumption.

---

### 3.5 Engine 5: Job Cards & Work Orders
* **Target Industries:** Auto Repair Workshops, Service Centers, Car Wash, Tailoring, Laundry, Tech/Electronics Repair.
* **Specific Mechanics:**
  * Asset Intake Wizard: License Plate / IMEI / Garment Tag, reported defect, fuel level, customer intake photos.
  * Kanban Pipeline Workflow: `Received ➔ Inspected ➔ Awaiting Approval ➔ In Progress ➔ Quality Check ➔ Ready`.
  * Dual-Item Billing: Separate sections on invoice for **Labor Hours** (technician rate) and **Spare Parts** (depleted from stock).

---

### 3.6 Engine 6: Clinical & Consultations
* **Target Industries:** Medical Clinics, Dental Practices, Diagnostic Laboratories.
* **Specific Mechanics:**
  * Token Queue Display: Real-time patient call screen (Calling Token #04 to Room 2).
  * Doctor Consultation Workspace: Patient history file, clinical notes, diagnosis coding, and electronic prescription builder.
  * Diagnostic Lab Intake: Specimen tube barcode label printing, test profile selection, pathology result entry, and report PDF signing.

---

### 3.7 Engine 7: Memberships, Classes & Retainers
* **Target Industries:** Gyms, Tuition Academies, Daycare Centers, Law/Accounting Retainers, B2B Wholesalers.
* **Specific Mechanics:**
  * Rapid Barcode / RFID Attendance Gate: Cashier scans student/member card; screen beeps Green ("Active - Paid for Month") or Red ("Payment Due").
  * Monthly Class Card Stamp / Digital Pass generation.
  * B2B Recurring Milestone & Retainer Invoicing with automated overdue aging notices.

---

## 4. Status & Review Tracking
* **Status:** Drafted. Queued for detailed CEO review after `ARCH-001` completion.
