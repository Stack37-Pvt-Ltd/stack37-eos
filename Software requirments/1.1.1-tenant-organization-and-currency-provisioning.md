# STACK37 EOS — Technical Specification: TASK-1.1.1
### Tenant Organization Entity, Multi-Jurisdiction Legal Profile & Base Currency Engine
**Document Reference:** `TASK-1.1.1-SPEC`  
**Parent Document:** [`ARCH-001`](file:///c:/Users/nimth/Desktop/Developments/stack37-eos/Software%20requirments/ARCH-001-universal-system-architecture.md) (Plane 1: Fleet & Tenancy Governance Plane)  
**Governance:** Chief Executive Officer, STACK37 (Pvt) Ltd  
**Status:** CEO-Approved Final Specification  
**Established Date:** 2026-11-30  

---

## 1. Architectural Purpose & Real-World Reality

At the apex of every client business in STACK37 EOS sits the **Tenant Organization**. 

A Tenant Organization represents a single legal commercial entity (e.g., *“City Supermarkets (Pvt) Ltd”* or *“Palm Hospitality LLC”*). It owns the corporate legal identity, statutory tax profile, base accounting currency, operational timezones, and subscription tier. 

`TASK-1.1.1` establishes how STACK37 EOS provisions, configures, and isolates this primary legal entity. It guarantees that multi-currency financial records, legal tax obligations (VAT/SSCL/GST), and company-wide rules roll up into an immutable, audit-proof root profile.

---

## 2. Core Legal Profile & Jurisdictional Settings

Every Tenant Organization provisioned in STACK37 EOS holds the following statutory attributes:

```
┌────────────────────────────────────────────────────────────────────────┐
│                   TENANT ORGANIZATION ROOT PROFILE                     │
├────────────────────────────┬───────────────────────────────────────────┤
│ Field                      │ Description & Real-World Usage            │
├────────────────────────────┼───────────────────────────────────────────┤
│ 1. Legal Commercial Name   │ Official registered business name.        │
│ 2. Trade Name / Brand      │ Customer-facing trading name (on receipts)│
│ 3. Country of Jurisdiction │ ISO 3166-1 alpha-2 code (LK, AE, GB, US). │
│ 4. Business Reg. No (BRN)  │ Official legal registration number.       │
│ 5. Taxpayer ID No (TIN)    │ National tax identification number.       │
│ 6. Independent VAT Regime  │ Registered / Unregistered / Exempt.       │
│ 7. Independent SSCL Regime │ Registered / Unregistered (Sri Lanka).    │
│ 8. Base Reporting Currency │ ISO 4217 currency code (LKR, USD, AED).   │
│ 9. Primary Timezone        │ IANA timezone (e.g., Asia/Colombo, UTC).  │
│ 10. Subdomain / Domain     │ Tenant slug (e.g., citysuper.stack37.com).│
└────────────────────────────┴───────────────────────────────────────────┘
```

---

## 3. Statutory Tax Engine: Independent VAT & SSCL Configuration

In accordance with CEO Decision **DEC-008**, the statutory tax engine strictly separates **VAT** and **SSCL** into independent business controls. A business is never forced into a speculative dropdown.

### 3.1 The 4 Tax Registration States
1. **Non-VAT & Non-SSCL:** Small retail shops below statutory revenue thresholds. Receipts print with zero tax breakdown and no tax invoices.
2. **VAT Registered Only:** Standard VAT rate (e.g., 18%) applied to taxable goods; tax invoices display the merchant's VAT registration number.
3. **SSCL Registered Only:** Social Security Contribution Levy (2.5%) applied to turnover.
4. **Dual Registered (VAT + SSCL):** Both statutory taxes calculated independently per line item according to legal compounding formulas.

---

## 4. Multi-Currency & Base Currency Engine

### 4.1 Base Currency vs. Transaction Currency
* **Base Currency (`base_currency`):**
  * The single permanent currency of the company's General Ledger (e.g., `LKR` for a Sri Lankan supermarket, `AED` for a Dubai villa).
  * All financial statements (P&L, Balance Sheet, Tax Returns) are consolidated in the Base Currency.
* **Transaction Currency (`transaction_currency`):**
  * Foreign currencies accepted at the counter (e.g., a tourist pays in `USD` or `EUR`).
  * The POS captures the live or pegged exchange rate, prints dual amounts on the receipt, and records the foreign amount alongside the base currency equivalent.

### 4.2 Exchange Rate Invariant
$$\text{Amount}_{\text{Base}} = \text{Amount}_{\text{Foreign}} \times \text{ExchangeRate}_{\text{LockedAtTimestamp}}$$
* Exchange rates are permanently locked to the transaction record at the exact second of payment. Subsequent currency fluctuations never alter historical invoices.

---

## 5. Timezone, Fiscal Year & Locale Standards

### 5.1 Operating Timezones
* The primary timezone defaults to `Asia/Colombo` (`UTC+05:30`) for Sri Lanka, but adapts to any IANA timezone globally.
* All database timestamps are stored in UTC (`TIMESTAMPTZ`) and rendered in the organization's configured local timezone for receipts, reports, and shifts.

### 5.2 Fiscal Periods & Period Lock Date
* Organizations define their statutory fiscal year (e.g., January 1 to December 31, or April 1 to March 31).
* **Period Lock Date:** Business owners can set an immutable lock date (e.g., `2026-03-31`). Once locked, staff cannot edit, backdate, or delete historical transactions before that date.

---

## 6. Database Schema & Data Contracts

```sql
-- Module: Tenant Organization Master Table
CREATE TABLE public.organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legal_name TEXT NOT NULL,
    trade_name TEXT NOT NULL,
    country_code VARCHAR(2) NOT NULL DEFAULT 'LK',
    business_registration_number TEXT,
    tax_identification_number TEXT,
    
    -- Independent Statutory Tax Settings (DEC-008)
    vat_registered BOOLEAN NOT NULL DEFAULT false,
    vat_registration_number TEXT,
    sscl_registered BOOLEAN NOT NULL DEFAULT false,
    
    -- Monetary & Regional Configuration
    base_currency VARCHAR(3) NOT NULL DEFAULT 'LKR',
    primary_timezone TEXT NOT NULL DEFAULT 'Asia/Colombo',
    date_format TEXT NOT NULL DEFAULT 'YYYY-MM-DD',
    number_format TEXT NOT NULL DEFAULT 'en-US',
    
    -- Tenant Subdomain & Routing
    subdomain_slug TEXT UNIQUE NOT NULL,
    custom_domain TEXT UNIQUE,
    
    -- Subscription & Operational Lifecycle
    subscription_tier VARCHAR(20) NOT NULL DEFAULT 'TRIAL',
    lifecycle_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, SUSPENDED, TERMINATED
    trial_expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '7 days'),
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Multi-Currency Exchange Rate Configuration
CREATE TABLE public.organization_currencies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    currency_code VARCHAR(3) NOT NULL,
    exchange_rate_to_base NUMERIC(14, 6) NOT NULL DEFAULT 1.000000,
    is_active BOOLEAN NOT NULL DEFAULT true,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(organization_id, currency_code)
);
```

---

## 7. Row-Level Security (RLS) Isolation Rule

Direct cross-tenant access is physically prohibited at the PostgreSQL database level:

```sql
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

CREATE POLICY organization_tenant_isolation_policy ON public.organizations
    FOR ALL
    USING (id = (SELECT auth.jwt() ->> 'org_id')::uuid)
    WITH CHECK (id = (SELECT auth.jwt() ->> 'org_id')::uuid);
```

---

## 8. Verification & Acceptance Criteria

1. **Provisioning Test:** Successfully creates an organization with `LKR`, `Asia/Colombo`, and independent VAT/SSCL flags.
2. **Tax Isolation Test:** Enables VAT while keeping SSCL disabled; verifies receipt engine includes VAT but omits SSCL.
3. **Multi-Currency Test:** Records a USD counter sale against an LKR base organization; verifies General Ledger converts to LKR using the locked timestamp rate.
4. **Tenancy Boundary Test:** Verified that User A cannot read or mutate Organization B under any condition.
