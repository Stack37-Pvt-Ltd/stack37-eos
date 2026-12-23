export type BillSettings = {
  logoDataUrl: string;
  storeAddress: string;
  storePhone: string;
  bottomMarginMm: number;
  showStoreNameWithLogo?: boolean;
};

const DEFAULT_BOTTOM_MARGIN_MM = 24;

function storageKey(organizationId: string): string {
  return `stack37:bill_settings:${organizationId}`;
}

export function getBillSettings(organizationId: string): BillSettings {
  if (typeof window === 'undefined' || !organizationId) {
    return {
      logoDataUrl: '',
      storeAddress: '',
      storePhone: '',
      bottomMarginMm: DEFAULT_BOTTOM_MARGIN_MM,
    };
  }
  try {
    const raw = window.localStorage.getItem(storageKey(organizationId));
    if (!raw) {
      return {
        logoDataUrl: '',
        storeAddress: '',
        storePhone: '',
        bottomMarginMm: DEFAULT_BOTTOM_MARGIN_MM,
      };
    }
    const parsed = JSON.parse(raw) as Partial<BillSettings>;
    const margin = Number(parsed.bottomMarginMm);
    return {
      logoDataUrl: typeof parsed.logoDataUrl === 'string' ? parsed.logoDataUrl : '',
      storeAddress: typeof parsed.storeAddress === 'string' ? parsed.storeAddress : '',
      storePhone: typeof parsed.storePhone === 'string' ? parsed.storePhone : '',
      bottomMarginMm: Number.isFinite(margin) && margin >= -60 && margin <= 100 ? margin : DEFAULT_BOTTOM_MARGIN_MM,
      showStoreNameWithLogo: typeof parsed.showStoreNameWithLogo === 'boolean' ? parsed.showStoreNameWithLogo : undefined,
    };
  } catch {
    return {
      logoDataUrl: '',
      storeAddress: '',
      storePhone: '',
      bottomMarginMm: DEFAULT_BOTTOM_MARGIN_MM,
    };
  }
}

export function saveBillSettings(organizationId: string, settings: BillSettings): void {
  if (typeof window === 'undefined' || !organizationId) return;
  const margin = Number(settings.bottomMarginMm);
  const normalized: BillSettings = {
    logoDataUrl: settings.logoDataUrl || '',
    storeAddress: (settings.storeAddress || '').trim(),
    storePhone: (settings.storePhone || '').trim(),
    bottomMarginMm: Number.isFinite(margin) && margin >= -60 && margin <= 100 ? margin : DEFAULT_BOTTOM_MARGIN_MM,
    showStoreNameWithLogo: typeof settings.showStoreNameWithLogo === 'boolean' ? settings.showStoreNameWithLogo : undefined,
  };
  window.localStorage.setItem(storageKey(organizationId), JSON.stringify(normalized));
}
