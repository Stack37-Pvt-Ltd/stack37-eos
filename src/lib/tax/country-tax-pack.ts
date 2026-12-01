export interface CountryTaxPack {
  countryCode: string;
  countryName: string;
  primaryTaxLabel: string;
  primaryTaxRatePercent: number;
  secondaryTaxLabel?: string;
  secondaryTaxRatePercent?: number;
  invoiceTitleWhenRegistered: string;
  invoiceTitleWhenUnregistered: string;
}

const TAX_PACKS: Record<string, CountryTaxPack> = {
  LK: {
    countryCode: 'LK',
    countryName: 'Sri Lanka',
    primaryTaxLabel: 'VAT (Value Added Tax)',
    primaryTaxRatePercent: 18,
    secondaryTaxLabel: 'SSCL (Social Security Contribution Levy)',
    secondaryTaxRatePercent: 2.5,
    invoiceTitleWhenRegistered: 'TAX INVOICE',
    invoiceTitleWhenUnregistered: 'INVOICE / RECEIPT',
  },
  SG: {
    countryCode: 'SG',
    countryName: 'Singapore',
    primaryTaxLabel: 'GST (Goods & Services Tax)',
    primaryTaxRatePercent: 9,
    invoiceTitleWhenRegistered: 'TAX INVOICE',
    invoiceTitleWhenUnregistered: 'INVOICE / RECEIPT',
  },
  GB: {
    countryCode: 'GB',
    countryName: 'United Kingdom',
    primaryTaxLabel: 'VAT (Standard Rate)',
    primaryTaxRatePercent: 20,
    invoiceTitleWhenRegistered: 'VAT INVOICE',
    invoiceTitleWhenUnregistered: 'INVOICE / RECEIPT',
  },
  AU: {
    countryCode: 'AU',
    countryName: 'Australia',
    primaryTaxLabel: 'GST (Goods & Services Tax)',
    primaryTaxRatePercent: 10,
    invoiceTitleWhenRegistered: 'TAX INVOICE',
    invoiceTitleWhenUnregistered: 'INVOICE / RECEIPT',
  },
  IN: {
    countryCode: 'IN',
    countryName: 'India',
    primaryTaxLabel: 'GST (CGST + SGST / IGST)',
    primaryTaxRatePercent: 18,
    invoiceTitleWhenRegistered: 'TAX INVOICE',
    invoiceTitleWhenUnregistered: 'BILL OF SUPPLY',
  },
  US: {
    countryCode: 'US',
    countryName: 'United States',
    primaryTaxLabel: 'State + County Sales Tax',
    primaryTaxRatePercent: 8.25,
    invoiceTitleWhenRegistered: 'SALES INVOICE',
    invoiceTitleWhenUnregistered: 'SALES RECEIPT',
  },
};

export function getCountryTaxPack(countryCode?: string | null): CountryTaxPack {
  const code = (countryCode || 'LK').toUpperCase();
  return TAX_PACKS[code] || TAX_PACKS.LK;
}

export function maskCustomerPhone(phone?: string | null): string {
  const clean = (phone || '').trim();
  if (!clean) return '';
  if (clean.length <= 6) return '••••••';
  return `${clean.slice(0, 3)}••••${clean.slice(-3)}`;
}
