# STACK37 EOS — External Rails, Communications & Fiscalization
### Document Reference: `ARCH-006`
**Product:** STACK37 EOS / My Business by STACK37  
**System Classification:** External Integration, Payment Rails & Statutory Compliance  
**Parent Document:** [`ARCH-001`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/ARCH-001-universal-system-architecture.md)  
**Document Status:** Working Child Specification (Queued for Future CEO Review)  
**Established Date:** 2026-11-30  

---

## 1. Scope & Purpose

This specification details **Plane 6 (Rails, Communications & Integration Plane)** from `ARCH-001`. It governs how STACK37 EOS interfaces with the external world: sending digital receipts via WhatsApp/SMS, capturing payments through global and local banking rails, and maintaining statutory compliance with government fiscalization authorities.

---

## 2. Omni-Channel Communications Engine

```
┌────────────────────────────────────────────────────────────────────────┐
│                   STACK37 OMNI-CHANNEL DISPATCHER                      │
│                                                                        │
│   WhatsApp Business API           SMS Telco Gateways      SMTP / Email │
│   ┌────────────────────┐         ┌───────────────────┐    ┌──────────┐ │
│   │ Interactive Recpts │         │ OTP Verification  │    │ PDF Tax  │ │
│   │ Order Ready Alerts │         │ Short URL Receipts│    │ Invoices │ │
│   └────────────────────┘         └───────────────────┘    └──────────┘ │
└────────────────────────────────────────────────────────────────────────┘
```

### 2.1 Customer Digital Receipts
* **Paperless Mode:** When a customer chooses an e-receipt, the system generates a secure, signed short link (e.g., `https://rcpt.stack37.com/x/8f92a1`).
* **Delivery Rails:**
  * **WhatsApp:** Dispatches an interactive WhatsApp template containing company logo, total amount, item breakdown, and PDF download button.
  * **SMS:** Sends short URL link via local telco SMS aggregators.
* **Customer Privacy:** Phone numbers collected strictly for receipt dispatch are protected under anti-spam data privacy rules.

### 2.2 Operational Alerts & Executive Digests
* **Job Ready Alerts:** Dispatches automatic alerts when a repair, laundry order, or prescription is ready for pickup.
* **Daily Owner Digest:** Automated 11:00 PM summary sent to the business owner via Email and WhatsApp:
  * Total Net Revenue, Cash in Drawer, Card Payouts, Top 5 Selling Products, Low-Stock Alerts.

---

## 3. Global & Local Payment Rails

### 3.1 Global Payment Processors
* **Stripe / Adyen:** Card tokenization, automatic recurring SaaS subscriptions, and integrated EDC payment terminals for international markets (UAE, UK, US).

### 3.2 National Fast-Payment Standards
* **LankaQR (Sri Lanka):**
  * Dynamic LankaQR generation on customer-facing screens embedding merchant ID, exact bill amount, and invoice reference.
  * Static LankaQR support with cashier reference code validation.
* **UPI (India) & Pix (Brazil):**
  * Localized instant bank payment QR standards for regional market expansion.

### 3.3 Closed-Loop Customer Khata (Credit Accounts)
* **Khata Debt Management:**
  * Allows approved regular customers to charge purchases directly to their account ledger.
  * Enforces customer credit limit (e.g., maximum Rs. 50,000 credit).
  * Aging Analysis: Automatic warning when debt exceeds 30, 60, or 90 days.
  * Repayment: Counter cashier can accept debt settlement payments and print a payment receipt.

---

## 4. Government Fiscalization & E-Invoicing Compliance

### 4.1 Plug-In Fiscalization Architecture
STACK37 EOS uses a plug-in architecture to meet government statutory e-invoicing mandates without core code changes:
* **Sri Lanka IRD Standards:** Independent VAT & SSCL calculation, business BRN and TIN printing, and sequential non-resettable invoice numbering.
* **ZATCA Phase 2 (UAE / Saudi Arabia):** Generation of cryptographically signed XML invoices and dynamic Base64-encoded TLV QR codes.
* **HMRC Making Tax Digital (UK):** Digital tax audit log export.

### 4.2 Third-Party E-Commerce & Delivery Webhooks
* **Two-Way E-Commerce Sync:** Inbound orders from WooCommerce / Shopify automatically decrement store inventory and print pick slips.
* **Food Delivery Aggregators:** Inbound orders from UberEats and PickMe flow directly into Engine 3 (F&B) and print Kitchen Order Tickets (KOT) with automated aggregator commission tracking.

---

## 5. Status & Review Tracking
* **Status:** Drafted. Queued for detailed CEO review after `ARCH-001` completion.
