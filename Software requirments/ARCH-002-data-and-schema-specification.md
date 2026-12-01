# STACK37 EOS — Data & Schema Specification
### Document Reference: `ARCH-002`
**Product:** STACK37 EOS / My Business by STACK37  
**System Classification:** Multi-Tenant Relational Data Architecture  
**Parent Document:** [`ARCH-001`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/ARCH-001-universal-system-architecture.md)  
**Document Status:** Working Child Specification (Queued for Future CEO Review)  
**Established Date:** 2026-11-30  

---

## 1. Scope & Purpose

This specification details **Plane 1 (Tenancy)** and **Plane 2 (Ontology & Invariants)** from `ARCH-001`. It provides the complete PostgreSQL database schema, table structures, relational integrity constraints, and Row-Level Security (RLS) policies.

---

## 2. Core Relational Schema Modules

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ MODULE 1: TENANCY & ACCESS CONTROL (Plane 1)                                           │
│ organizations | branches | terminals | users | user_roles | permissions                │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ MODULE 2: MASTER COMMERCE CATALOG (Plane 2 - Resources)                                │
│ products | product_variants | units_of_measure | serial_numbers | rental_assets        │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ MODULE 3: ACTORS & KHATA LEDGER (Plane 2 - Actors)                                     │
│ customers | customer_credit_ledgers | customer_loyalty | vendors                       │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ MODULE 4: TRANSACTIONS & DOCUMENTS (Plane 2 - Contracts & Plane 3 - State Machine)     │
│ documents | document_lines | payments | payment_allocations | shifts | cash_drops      │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ MODULE 5: INVENTORY & SUPPLY CHAIN (Plane 2 - Conservation of Matter)                  │
│ stock_levels | stock_movements | purchase_orders | goods_received_notes | recipe_boms  │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ MODULE 6: FINANCIAL DOUBLE-ENTRY GENERAL LEDGER (Plane 2 - Conservation of Value)     │
│ chart_of_accounts | journal_entries | journal_lines | fiscal_periods                   │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Module Details & Table Definitions

### 3.1 Tenancy & Access Control
* **`organizations`:** Primary tenant entity (`id`, `legal_name`, `country_code`, `base_currency`, `tax_regime`, `subscription_tier`, `status: pending | active | suspended | terminated`).
* **`branches`:** Physical facilities (`id`, `organization_id`, `name`, `code`, `is_headquarters`, `address`, `phone`).
* **`terminals`:** Hardware workstations (`id`, `branch_id`, `terminal_code`, `device_mode: REGISTER | KDS | KIOSK | MOBILE`, `paired_printer_ip`).
* **`users`:** Staff identity (`id`, `organization_id`, `email`, `full_name`, `fast_pin_hash`, `rfid_card_id`, `status`).
* **`user_branches`:** Many-to-many branch assignments.

### 3.2 Master Commerce Catalog
* **`products`:** Root catalog item (`id`, `organization_id`, `sku`, `barcode`, `name`, `type: STOCKED_GOOD | CONTINUOUS_MATTER | SERIAL_ASSET | TIME_SPACE | LABOR_SERVICE`).
* **`units_of_measure`:** Discrete vs continuous units (`id`, `code: PCS | KG | G | METERS | HOURS | NIGHTS`, `is_continuous`).
* **`product_variants`:** Multi-attribute variants (`id`, `product_id`, `attributes: JSONB {size: 'XL', color: 'Navy'}`, `cost_price`, `selling_price`).
* **`serial_numbers`:** Fixed asset & serialized goods tracking (`id`, `product_id`, `serial_or_imei`, `status: IN_STOCK | ALLOCATED | SOLD | REPAIR`).
* **`recipe_boms`:** Bill of materials / manufacturing recipe (`id`, `finished_product_id`, `raw_material_id`, `quantity_consumed`, `waste_percentage`).

### 3.3 Actors & Khata Ledger
* **`customers`:** Master client directory (`id`, `organization_id`, `name`, `phone`, `nic_or_passport`, `tax_number`, `loyalty_points_balance`).
* **`customer_credit_ledgers`:** Customer Khata debt tracking (`id`, `customer_id`, `credit_limit`, `current_debt_balance`, `payment_terms_days`).
* **`vendors`:** Master supplier directory (`id`, `organization_id`, `name`, `phone`, `bank_details`, `payment_terms`).

### 3.4 Transactions & Document State Machine
* **`documents`:** Universal document header (`id`, `organization_id`, `branch_id`, `terminal_id`, `customer_id`, `document_type: QUOTE | ORDER | INVOICE | JOB_CARD | BOOKING`, `document_number`, `status: DRAFT | COMMITTED | FULFILLED | CLOSED | VOIDED`, `subtotal`, `tax_amount`, `discount_amount`, `net_payable`).
* **`document_lines`:** Universal line item (`id`, `document_id`, `product_id`, `quantity`, `uom_code`, `unit_price`, `tax_rate`, `tax_code`, `line_total`).
* **`payments`:** Financial settlement entries (`id`, `document_id`, `payment_method: CASH | CARD | QR | KHATA | VOUCHER`, `amount`, `currency_code`, `exchange_rate`, `external_reference`).
* **`shifts`:** Cashier register shifts (`id`, `terminal_id`, `user_id`, `opened_at`, `closed_at`, `opening_float`, `counted_cash`, `system_expected_cash`, `variance`).

### 3.5 Inventory & Double-Entry General Ledger
* **`stock_levels`:** Real-time quantity on hand per branch (`id`, `branch_id`, `product_id`, `quantity_on_hand`, `reorder_threshold`).
* **`stock_movements`:** Immutable stock movements (`id`, `branch_id`, `product_id`, `movement_type: SALE | PURCHASE | TRANSFER | ADJUSTMENT | SCRAP`, `quantity_delta`, `source_document_id`).
* **`journal_entries`:** General ledger header (`id`, `organization_id`, `entry_date`, `reference_type`, `reference_id`, `is_posted`).
* **`journal_lines`:** Immutable debit/credit lines (`id`, `journal_entry_id`, `account_id`, `debit_amount`, `credit_amount`, `description`).

---

## 4. Multi-Tenant Row Level Security (RLS) Architecture

Every table carries an `organization_id` foreign key. Direct access is mediated via Supabase/PostgreSQL RLS:

```sql
-- Standard Tenancy Guard Policy
ALTER TABLE products ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_policy ON products
  FOR ALL
  USING (organization_id = (SELECT auth.jwt() ->> 'org_id')::uuid)
  WITH CHECK (organization_id = (SELECT auth.jwt() ->> 'org_id')::uuid);
```

---

## 5. Status & Review Tracking
* **Status:** Drafted. Queued for detailed CEO review after `ARCH-001` completion.
