export const COUNTRY_TIMEZONE_OPTIONS = [
  { code: 'LK', label: 'Sri Lanka', timezone: 'Asia/Colombo', currency: 'LKR' },
  { code: 'IN', label: 'India', timezone: 'Asia/Kolkata', currency: 'INR' },
  { code: 'AE', label: 'United Arab Emirates', timezone: 'Asia/Dubai', currency: 'AED' },
  { code: 'SG', label: 'Singapore', timezone: 'Asia/Singapore', currency: 'SGD' },
  { code: 'GB', label: 'United Kingdom', timezone: 'Europe/London', currency: 'GBP' },
  { code: 'US', label: 'United States (Eastern)', timezone: 'America/New_York', currency: 'USD' },
  { code: 'AU', label: 'Australia (Sydney)', timezone: 'Australia/Sydney', currency: 'AUD' },
] as const;

const TIMEZONE_BY_COUNTRY: Record<string, string> = Object.fromEntries(
  COUNTRY_TIMEZONE_OPTIONS.map((item) => [item.code, item.timezone])
);

export function resolveBusinessTimezone(countryCode?: string | null, explicitTimezone?: string | null): string {
  const cleanCountry = (countryCode || '').trim().toUpperCase();
  if (cleanCountry && TIMEZONE_BY_COUNTRY[cleanCountry]) {
    return TIMEZONE_BY_COUNTRY[cleanCountry];
  }
  const cleanTz = (explicitTimezone || '').trim();
  if (cleanTz && cleanTz.toUpperCase() !== 'UTC') {
    return cleanTz;
  }
  return 'Asia/Colombo';
}

export function getLocalTodayDateString(timeZone = 'Asia/Colombo'): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Returns UTC ISO bounds [startIso, endIso] for a YYYY-MM-DD local calendar day in `timeZone`.
 */
export function getLocalDayBounds(dateStr: string, timeZone = 'Asia/Colombo'): { startIso: string; endIso: string } {
  const [y, m, d] = dateStr.split('-').map(Number);
  // Probe midday UTC of that calendar date to obtain the exact offset for that timezone/date
  const probeUtc = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
  const tzParts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(probeUtc);

  const getPart = (type: string) => Number(tzParts.find((p) => p.type === type)?.value || '0');
  const tzAsUtcMs = Date.UTC(
    getPart('year'),
    getPart('month') - 1,
    getPart('day'),
    getPart('hour') === 24 ? 0 : getPart('hour'),
    getPart('minute'),
    getPart('second')
  );
  const offsetMs = tzAsUtcMs - probeUtc.getTime();
  const startUtcMs = Date.UTC(y, (m || 1) - 1, d || 1, 0, 0, 0, 0) - offsetMs;
  const endUtcMs = Date.UTC(y, (m || 1) - 1, d || 1, 23, 59, 59, 999) - offsetMs;

  return {
    startIso: new Date(startUtcMs).toISOString(),
    endIso: new Date(endUtcMs).toISOString(),
  };
}
