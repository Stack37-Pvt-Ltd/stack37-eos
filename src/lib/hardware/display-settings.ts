export type CustomerDisplaySettings = {
  pin: string;
  logoDataUrl: string;
  welcomeText: string;
};

const DEFAULT_PIN = '1234';

function storageKey(slug: string): string {
  return `stack37:display_settings:${slug}`;
}

export function getCustomerDisplaySettings(slug: string): CustomerDisplaySettings {
  const isUkSuper = slug.toLowerCase().includes('uk');
  const defaultLogo = isUkSuper ? '/logos/uk-super-display.png' : '';
  if (typeof window === 'undefined' || !slug) {
    return { pin: DEFAULT_PIN, logoDataUrl: defaultLogo, welcomeText: 'Welcome!' };
  }
  try {
    const raw = window.localStorage.getItem(storageKey(slug));
    if (!raw) {
      return { pin: DEFAULT_PIN, logoDataUrl: defaultLogo, welcomeText: 'Welcome!' };
    }
    const parsed = JSON.parse(raw) as Partial<CustomerDisplaySettings>;
    const pin = typeof parsed.pin === 'string' && /^\d{4}$/.test(parsed.pin) ? parsed.pin : DEFAULT_PIN;
    return {
      pin,
      logoDataUrl: typeof parsed.logoDataUrl === 'string' && parsed.logoDataUrl ? parsed.logoDataUrl : defaultLogo,
      welcomeText: typeof parsed.welcomeText === 'string' && parsed.welcomeText.trim() ? parsed.welcomeText : 'Welcome!',
    };
  } catch {
    return { pin: DEFAULT_PIN, logoDataUrl: defaultLogo, welcomeText: 'Welcome!' };
  }
}

export function saveCustomerDisplaySettings(slug: string, settings: CustomerDisplaySettings): void {
  if (typeof window === 'undefined' || !slug) return;
  const pin = /^\d{4}$/.test(settings.pin) ? settings.pin : DEFAULT_PIN;
  window.localStorage.setItem(
    storageKey(slug),
    JSON.stringify({
      pin,
      logoDataUrl: settings.logoDataUrl || '',
      welcomeText: (settings.welcomeText || 'Welcome!').trim(),
    })
  );
}
