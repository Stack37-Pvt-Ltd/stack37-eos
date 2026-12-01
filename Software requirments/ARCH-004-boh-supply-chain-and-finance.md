# STACK37 EOS — Back-of-House (BOH) Supply Chain & Finance
### Document Reference: `ARCH-004`
**Product:** STACK37 EOS / My Business by STACK37  
**System Classification:** Back-of-House Supply Chain, Manufacturing BOM & Double-Entry Ledger  
**Parent Document:** [`ARCH-001`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/ARCH-001-universal-system-architecture.md)  
**Document Status:** Working Child Specification (Queued for Future CEO Review)  
**Established Date:** 2026-11-30  

---

## 1. Scope & Purpose

This specification details **Plane 2 (Conservation Laws)** and **Plane 3 (Rules Engine)** from `ARCH-001`. It governs how physical goods move through the supply chain, how raw materials deplete via recipe Bill-of-Materials (BOM), and how every operational transaction translates automatically into a balanced double-entry accounting ledger.

---

## 2. Supply Chain & Inventory Mechanics

### 2.1 Inventory Valuation Models
* **FIFO (First-In, First-Out):** Oldest batches consumed first for perishable retail, food ingredients, and pharmaceuticals.
* **Moving Weighted Average:** Recomputed automatically upon every Goods Received Note (GRN) posting:
  $$\text{New Cost} = \frac{(\text{Current Qty} \times \text{Current Cost}) + (\text{Received Qty} \times \text{Received Cost})}{\text{Current Qty} + \text{Received Qty}}$$

### 2.2 The Procurement Lifecycle
Every vendor purchase strictly follows a 4-stage supply chain pipeline:

$$\text{Purchase Order (PO)} \xrightarrow{\text{Vendor Delivery}} \text{Goods Received Note (GRN)} \xrightarrow{\text{Invoice Matching}} \text{Vendor Bill} \xrightarrow{\text{Disbursement}} \text{Payment Out}$$

* **Landed Cost Allocation:** Ability to allocate freight, customs duty, and transport costs across received items to calculate the true cost of goods sold.
* **Three-Way Matching:** Compares PO Quantity vs. GRN Quantity Received vs. Vendor Invoice Price. Rejects discrepancies exceeding threshold without manager authorization.

### 2.3 Recipe Bill of Materials (BOM) & Production Depletion
For restaurants, cafes, cloud kitchens, and food processing businesses:
* **The Recipe BOM Definition:**
  * Selling **1x Signature Chicken Burger** automatically posts raw inventory consumption:
    * `1x Burger Bun` (Discrete SKU)
    * `150g Chicken Breast Patty` (Continuous kg SKU)
    * `20g Garlic Mayonnaise` (Continuous kg SKU)
    * `1x Takeaway Packaging Box` (Discrete SKU)
* **Wastage & Scrap Accounting:** Ability to log kitchen spoilage, batch spillage, or expired raw materials directly to a Spoilage Expense account.

---

## 3. The Double-Entry General Ledger Engine

### 3.1 The Absolute Conservation Invariant
Every transaction posted anywhere in the platform triggers an automated, mathematically balanced journal entry:

$$\sum \text{Debits} - \sum \text{Credits} = 0$$

### 3.2 Automated Journal Mapping Matrix

| Operational Event | Debit Account | Credit Account |
| :--- | :--- | :--- |
| **Retail Cash Sale** | Cash Drawer (Asset) | Sales Revenue (Revenue) + Tax Payable (Liability) |
| **Retail Card Sale** | Bank Clearing Account (Asset) | Sales Revenue (Revenue) + Tax Payable (Liability) |
| **Credit Sale (Khata)** | Accounts Receivable (Asset) | Sales Revenue (Revenue) + Tax Payable (Liability) |
| **Cost of Goods Sold (COGS)** | COGS Expense (Expense) | Inventory Asset (Asset) |
| **Goods Received (GRN)** | Inventory Asset (Asset) | Accounts Payable Clearing (Liability) |
| **Cash Drop to Safe** | Main Vault Safe (Asset) | Cash Drawer Register 01 (Asset) |
| **Customer Credit Repayment** | Cash / Bank (Asset) | Accounts Receivable (Asset) |

---

## 4. Financial Statements & Executive Reporting

* **Real-Time Profit & Loss (P&L):** Displays Gross Revenue, COGS, Gross Margin, Operating Expenses, and Net Profit.
* **Balance Sheet:** Real-time snapshot of Assets, Liabilities, and Equity.
* **Tax Liability Reports:** Comprehensive summary of VAT collected vs. VAT input tax paid, and SSCL liability ready for statutory filing.
* **Shift Reconciliation & Cash Variance Report:** Cashier overage / shortage tracking linked to payroll deductions.

---

## 5. Status & Review Tracking
* **Status:** Drafted. Queued for detailed CEO review after `ARCH-001` completion.
