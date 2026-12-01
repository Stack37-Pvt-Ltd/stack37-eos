# STACK37 Consumer Ecosystem & Consumer Network Roadmap
### Document Reference: `ROADMAP-CONSUMER-NETWORK-001`
**Product:** STACK37 Consumer Network / "My Business by STACK37" Consumer App  
**Governance:** Chief Executive Officer, STACK37 (Pvt) Ltd  
**Document Status:** Parked Future Strategic Initiative  
**Established Date:** 2026-12-01  

---

## 1. Vision & Commercial Purpose

The **STACK37 Consumer Ecosystem** is an independent consumer-facing layer built on top of the merchant ERP fleet. It empowers STACK37 to legally, transparently, and compliantly build an active network of retail consumers across all participating merchants.

Through this network, consumers can store digital receipts, track loyalty rewards across stores, access exclusive merchant deals, and utilize 1-click checkout options.

---

## 2. Phased Implementation Task Queue

### Phase A: Legal Infrastructure & Consumer Consent
* **`TASK-CN-101`: Multi-Jurisdiction Consumer Terms & Privacy Policy**
  * Drafting compliant consumer terms of service compliant with Sri Lanka PDPA (Act No. 9 of 2022), GDPR, and regional privacy mandates.
* **`TASK-CN-102`: Receipt Portal Opt-In Engine**
  * Incorporating an explicit, timestamped digital opt-in checkbox on the mobile web digital receipt page (`rcpt.stack37.com`):
    `[✓] Save my details across the STACK37 Network for 1-click receipts, shared rewards, and exclusive merchant offers.`

### Phase B: Consumer Identity & Data Vault
* **`TASK-CN-201`: Global Consumer Master Directory**
  * Establishing a consumer entity partitioned from merchant tenancy:
    `consumers (id, phone, email, verified_at, consent_timestamp, privacy_version)`.
* **`TASK-CN-202`: Merchant-Consumer Data Firewall**
  * Ensuring that while STACK37 has legal consent to communicate with the consumer, individual merchants cannot view or scrape customer transactions from competing shops.

### Phase C: Consumer Product & Engagement Rails
* **`TASK-CN-301`: STACK37 Consumer Web & Mobile App ("My Wallet / My Deals")**
  * Self-service portal where consumers view all historical receipts, aggregated loyalty points, and merchant promotions.
* **`TASK-CN-302`: Cross-Merchant Targeted Promotions & Payouts**
  * Platform for merchants to sponsor targeted deals to consumers within their geographic radius.
* **`TASK-CN-303`: Consumer 1-Click QR Payment Pass**
  * Enabling consumers to present a personal membership QR code for instantaneous checkout and receipt delivery.

---

## 3. Maintenance & Activation Gate
* This roadmap is parked for future execution. Activation requires explicit CEO authorization after the core ERP platform achieves commercial merchant stability.
