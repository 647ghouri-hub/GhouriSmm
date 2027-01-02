import { roundCurrency } from './smm.ts';

export const REFERRAL_BONUS_PERCENT = 5;
export const REFERRAL_STORAGE_KEY = 'ghourismm_ref_code';

/**
 * Generates a deterministic, clean uppercase referral code from a Firebase UID.
 */
export function buildReferralCode(uid: string): string {
  const cleaned = String(uid || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const suffix = cleaned.slice(0, 8) || 'USER0001';
  return `GH${suffix}`;
}

export function sanitizeReferralCode(raw: string | null | undefined): string {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 24);
  return cleaned.length >= 4 ? cleaned : '';
}

export function computeReferralBonus(depositAmount: number, percent = REFERRAL_BONUS_PERCENT): number {
  if (!Number.isFinite(depositAmount) || depositAmount <= 0) return 0;
  if (!Number.isFinite(percent) || percent <= 0) return 0;
  return roundCurrency((depositAmount * percent) / 100, 4);
}

export function savePendingReferralCode(rawCode: string | null | undefined): void {
  const clean = sanitizeReferralCode(rawCode);
  if (!clean || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REFERRAL_STORAGE_KEY, clean);
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

export function readPendingReferralCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    return sanitizeReferralCode(window.localStorage.getItem(REFERRAL_STORAGE_KEY));
  } catch {
    return '';
  }
}

export function clearPendingReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(REFERRAL_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function buildReferralShareUrl(code: string, origin?: string): string {
  const clean = sanitizeReferralCode(code);
  if (!clean) return '';
  const base =
    origin ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://ghourismm.com');
  return `${base.replace(/\/+$/, '')}/signup?ref=${encodeURIComponent(clean)}`;
}
