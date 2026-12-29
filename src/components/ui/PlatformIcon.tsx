import React from 'react';
import { CreditCard, Crown, Gift, Globe, Layers, ShieldCheck, Sparkles } from 'lucide-react';
import type { PlatformId } from '../../types/smm';
import type { CatalogFilterKey } from '../../utils/catalog';

function normalizeKey(value: string): string {
  const lower = String(value || '').trim().toLowerCase();
  if (lower === 'all') return 'all';
  if (lower === 'free' || (/\bfree\b/.test(lower) && !lower.includes('spotify'))) return 'free';
  if (lower === 'premium_vpn' || lower.includes('vpn')) return 'premium_vpn';
  if (lower === 'subscriptions' || lower.includes('subscrip')) return 'subscriptions';
  if (lower.includes('premium') || lower.includes('vip')) return 'premium';
  if (lower.includes('new') || lower.includes('update')) return 'new_updated';
  if (lower.includes('facebook') || lower === 'fb') return 'facebook';
  if (lower.includes('instagram') || lower.includes('insta') || lower === 'ig') return 'instagram';
  if (lower.includes('tiktok') || lower.includes('tik tok')) return 'tiktok';
  if (lower.includes('youtube') || lower === 'yt') return 'youtube';
  if (lower.includes('telegram') || lower === 'tg') return 'telegram';
  if (lower.includes('whatsapp') || lower.includes('whats app')) return 'whatsapp';
  if (lower === 'x' || lower.includes('twitter')) return 'x';
  return 'other';
}

export function BrandIcon({
  name,
  className = 'w-5 h-5',
}: {
  name: CatalogFilterKey | PlatformId | string;
  className?: string;
}) {
  const key = normalizeKey(name);

  switch (key) {
    case 'all':
      return (
        <span className={`inline-flex items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--primary)] shrink-0 ${className}`}>
          <Globe className="w-[62%] h-[62%]" />
        </span>
      );

    case 'free':
      return (
        <span
          className={`inline-flex items-center justify-center rounded-lg shrink-0 ${className}`}
          style={{ background: 'linear-gradient(135deg, #10B981 0%, #0D9488 100%)', color: '#FFFFFF' }}
          aria-hidden="true"
        >
          <Gift className="w-[62%] h-[62%]" />
        </span>
      );

    case 'premium':
      return (
        <span
          className={`inline-flex items-center justify-center rounded-lg shrink-0 ${className}`}
          style={{ background: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)', color: '#FFFFFF' }}
          aria-hidden="true"
        >
          <Crown className="w-[62%] h-[62%]" />
        </span>
      );

    case 'premium_vpn':
      return (
        <span
          className={`inline-flex items-center justify-center rounded-lg shrink-0 ${className}`}
          style={{ background: 'linear-gradient(135deg, #2563EB 0%, #4F46E5 100%)', color: '#FFFFFF' }}
          aria-hidden="true"
        >
          <ShieldCheck className="w-[62%] h-[62%]" />
        </span>
      );

    case 'subscriptions':
      return (
        <span
          className={`inline-flex items-center justify-center rounded-lg shrink-0 ${className}`}
          style={{ background: 'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 100%)', color: '#FFFFFF' }}
          aria-hidden="true"
        >
          <CreditCard className="w-[62%] h-[62%]" />
        </span>
      );

    case 'new_updated':
      return (
        <span
          className={`inline-flex items-center justify-center rounded-lg shrink-0 ${className}`}
          style={{ background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)', color: '#FFFFFF' }}
          aria-hidden="true"
        >
          <Sparkles className="w-[62%] h-[62%]" />
        </span>
      );

    case 'facebook':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="36" height="36" rx="9" fill="#1877F2" />
          <path
            d="M23.5 18.8l.6-4.1h-3.9v-2.7c0-1.1.6-2.2 2.3-2.2h1.8V6.3s-1.6-.3-3.2-.3c-3.3 0-5.4 2-5.4 5.6v3.1h-3.6v4.1h3.6V29h4.5V18.8h3.3z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'instagram':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id="igBrandGrad" x1="4" y1="32" x2="32" y2="4" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEDA75" />
              <stop offset="28%" stopColor="#FA7E1E" />
              <stop offset="55%" stopColor="#D62976" />
              <stop offset="80%" stopColor="#962FBF" />
              <stop offset="100%" stopColor="#4F5BD5" />
            </linearGradient>
          </defs>
          <rect width="36" height="36" rx="9" fill="url(#igBrandGrad)" />
          <rect x="8.5" y="8.5" width="19" height="19" rx="5.5" stroke="#FFFFFF" strokeWidth="2.3" />
          <circle cx="18" cy="18" r="4.4" stroke="#FFFFFF" strokeWidth="2.3" />
          <circle cx="23.4" cy="12.6" r="1.4" fill="#FFFFFF" />
        </svg>
      );

    case 'tiktok':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="36" height="36" rx="9" fill="#0F0F12" />
          <path
            d="M21.8 9.2c.6 2.1 2.2 3.7 4.3 4.2v3.1c-1.5-.1-2.9-.5-4.1-1.3v6.2a6.1 6.1 0 1 1-6.1-6.1c.3 0 .7 0 1 .1v3.2a3 3 0 1 0 2 2.8V9.2h2.9z"
            fill="#25F4EE"
            transform="translate(-1.1 -0.6)"
          />
          <path
            d="M21.8 9.2c.6 2.1 2.2 3.7 4.3 4.2v3.1c-1.5-.1-2.9-.5-4.1-1.3v6.2a6.1 6.1 0 1 1-6.1-6.1c.3 0 .7 0 1 .1v3.2a3 3 0 1 0 2 2.8V9.2h2.9z"
            fill="#FE2C55"
            transform="translate(1 0.7)"
          />
          <path
            d="M21.8 9.2c.6 2.1 2.2 3.7 4.3 4.2v3.1c-1.5-.1-2.9-.5-4.1-1.3v6.2a6.1 6.1 0 1 1-6.1-6.1c.3 0 .7 0 1 .1v3.2a3 3 0 1 0 2 2.8V9.2h2.9z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'youtube':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="36" height="36" rx="9" fill="#FF0000" />
          <path d="M14.8 12.6l9.6 5.4-9.6 5.4V12.6z" fill="#FFFFFF" />
        </svg>
      );

    case 'telegram':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="36" height="36" rx="9" fill="#26A5E4" />
          <path
            d="M26.5 11.2L8.9 18c-.7.3-.7 1.2 0 1.4l4.3 1.4 1.7 5.2c.2.6.9.8 1.4.3l2.4-2.1 4.6 3.4c.6.4 1.4.1 1.6-.6l2.9-14.4c.2-.9-.6-1.7-1.3-1.4zm-3.2 4.3l-7.5 6.8-.3 3.1-1.2-3.9 9-6z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'whatsapp':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="36" height="36" rx="9" fill="#25D366" />
          <path
            d="M18.04 8.5C12.82 8.5 8.58 12.74 8.58 17.96c0 1.88.55 3.7 1.59 5.26L8.5 27.5l4.46-1.6a9.42 9.42 0 0 0 5.08 1.47h.01c5.22 0 9.46-4.24 9.46-9.46 0-5.22-4.25-9.41-9.47-9.41zm5.5 13.38c-.23.64-1.35 1.23-1.85 1.3-.47.07-1.07.1-1.73-.11-.4-.13-.91-.3-1.57-.58-2.76-1.19-4.56-3.97-4.7-4.16-.14-.19-1.12-1.49-1.12-2.84 0-1.35.71-2.02.96-2.29.25-.27.55-.34.73-.34h.53c.17 0 .4-.06.62.48.23.56.78 1.91.85 2.05.07.14.11.31.02.5-.09.19-.14.3-.28.46-.14.16-.29.36-.42.48-.14.14-.28.29-.12.57.16.28.72 1.19 1.55 1.93 1.07.95 1.96 1.25 2.24 1.39.28.14.44.11.6-.07.16-.18.68-.79.86-1.07.18-.28.37-.23.62-.14.25.09 1.6.75 1.87.89.27.14.46.21.52.32.07.12.07.67-.16 1.31z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'x':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="36" height="36" rx="9" fill="#111827" />
          <path
            d="M21.9 10.5h2.9l-6.3 7.2 7.4 9.8h-5.8l-4.5-6-5.2 6H7.5l6.7-7.7-7.1-9.3h6l4.1 5.4 4.7-5.4zm-1 15.2h1.6L12.1 12.2h-1.7l10.5 13.5z"
            fill="#FFFFFF"
          />
        </svg>
      );

    default:
      return (
        <span className={`inline-flex items-center justify-center rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] shrink-0 ${className}`}>
          <Layers className="w-[62%] h-[62%]" />
        </span>
      );
  }
}

export function PlatformIcon({
  platform,
  className = 'w-4 h-4',
}: {
  platform: PlatformId | string;
  className?: string;
}) {
  return <BrandIcon name={platform} className={className} />;
}
