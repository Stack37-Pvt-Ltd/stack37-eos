import { createClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export const STACKIES_COOKIE_NAME = 'stackies_session';

export function getStackiesAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Missing Supabase server configuration.');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('94') && digits.length === 11) {
    return `0${digits.slice(2)}`;
  }
  if (digits.length === 9 && digits.startsWith('7')) {
    return `0${digits}`;
  }
  return digits;
}

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(secret: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(secret, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function getSigningSecret(): string {
  return (
    process.env.STACKIES_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'stackies-dev-secret'
  );
}

export type StackiesSessionPayload = {
  id: string;
  phone: string;
  firstName: string;
  lastName: string;
  exp: number;
};

export function signSessionToken(payload: Omit<StackiesSessionPayload, 'exp'>): string {
  const full: StackiesSessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 180, // 6 months (180 days)
  };
  const body = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | undefined): StackiesSessionPayload | null {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as StackiesSessionPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function setStackiesSessionCookie(payload: Omit<StackiesSessionPayload, 'exp'>) {
  const token = signSessionToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(STACKIES_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 180,
  });
}

export async function clearStackiesSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(STACKIES_COOKIE_NAME);
}

export async function getStackiesSession(): Promise<StackiesSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(STACKIES_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
