import React, { useMemo, useState } from 'react';
import { Check, Copy, DollarSign, Gift, Share2, Users, Wallet } from 'lucide-react';
import { DataTable, DataTableColumn } from '../../components/ui/DataTable';
import { useAppState } from '../../context/AppStateContext';
import { Transaction } from '../../types/smm';
import {
  REFERRAL_BONUS_PERCENT,
  buildReferralCode,
  buildReferralShareUrl,
} from '../../utils/referrals';

export function ReferralsPage() {
  const {
    userId,
    userReferralCode,
    userReferredByCode,
    userReferralEarnings,
    userReferralsCount,
    userReferralDepositsCount,
    transactions,
    formatPrice,
    showToast,
  } = useAppState();
  const [copied, setCopied] = useState(false);

  const referralCode = userReferralCode || buildReferralCode(userId);
  const referralLink = useMemo(() => buildReferralShareUrl(referralCode), [referralCode]);

  const bonusTransactions = useMemo(
    () => transactions.filter((t) => t.type === 'Referral Bonus'),
    [transactions]
  );

  const computedEarned = useMemo(() => {
    const ledgerSum = bonusTransactions.reduce((acc, t) => acc + (t.amount > 0 ? t.amount : 0), 0);
    return Math.max(userReferralEarnings, ledgerSum);
  }, [bonusTransactions, userReferralEarnings]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      showToast('success', 'Referral link copied', 'Share it with friends to earn 5% on their deposits.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('info', 'Copy failed', referralLink);
    }
  };

  const columns: DataTableColumn<Transaction>[] = [
    {
      key: 'date',
      header: 'Date',
      render: (t) => (
        <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
          {t.date}
        </span>
      ),
    },
    {
      key: 'description',
      header: 'Bonus Details',
      render: (t) => (
        <div className="min-w-[220px]">
          <div className="text-sm font-medium text-[var(--text)]">{t.description}</div>
          {t.reason && <div className="text-[11px] text-[var(--text-muted)]">{t.reason}</div>}
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Commission',
      align: 'right',
      render: (t) => (
        <span
          className="font-mono text-xs font-bold tabular-nums whitespace-nowrap"
          style={{ color: 'var(--success-text)' }}
        >
          +{formatPrice(t.amount, t.amount > 0 && t.amount < 0.05 ? 4 : 2)}
        </span>
      ),
    },
    {
      key: 'balanceAfter',
      header: 'Wallet After',
      align: 'right',
      render: (t) => (
        <span className="font-mono text-xs font-semibold text-[var(--text)] tabular-nums whitespace-nowrap">
          {formatPrice(t.balanceAfter, 2)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div
        className="p-5 sm:p-6 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] space-y-4"
        style={{ boxShadow: 'var(--shadow)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--primary)]">
              <Gift className="w-4 h-4" />
              <span>Refer &amp; Earn · {REFERRAL_BONUS_PERCENT}% Instant Commission</span>
            </div>
            <h2 className="text-lg font-bold text-[var(--text)]">
              Invite friends and earn {REFERRAL_BONUS_PERCENT}% on every deposit
            </h2>
            <p className="text-xs text-[var(--text-muted)] max-w-2xl">
              Share your personal referral link. Whenever someone signs up using your link and adds funds,
              <strong> {REFERRAL_BONUS_PERCENT}% of their approved deposit </strong>
              is automatically credited directly to your wallet balance.
            </p>
          </div>
          <div
            className="px-3 py-1.5 rounded-[var(--radius)] text-xs font-mono font-bold"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--primary)' }}
          >
            Code: {referralCode}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            readOnly
            value={referralLink}
            aria-label="Your referral link"
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 px-3.5 py-2.5 text-sm font-mono rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-[var(--radius)] cursor-pointer transition-opacity hover:opacity-95 shrink-0"
            style={{ background: 'var(--gradient)', color: 'var(--gradient-fg)' }}
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied!' : 'Copy Link'}</span>
          </button>
        </div>

        {userReferredByCode && (
          <p className="text-[11px] text-[var(--text-muted)]">
            You joined using invite code <strong className="font-mono text-[var(--text)]">{userReferredByCode}</strong>.
          </p>
        )}
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] flex items-center gap-3.5">
          <div
            className="w-10 h-10 rounded-[var(--radius)] flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--primary)' }}
          >
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-[var(--text-muted)]">Total Referrals</div>
            <div className="text-xl font-bold font-mono text-[var(--text)] tabular-nums">
              {userReferralsCount.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="p-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] flex items-center gap-3.5">
          <div
            className="w-10 h-10 rounded-[var(--radius)] flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--primary)' }}
          >
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-[var(--text-muted)]">Bonus Payouts</div>
            <div className="text-xl font-bold font-mono text-[var(--text)] tabular-nums">
              {Math.max(userReferralDepositsCount, bonusTransactions.length).toLocaleString()}
            </div>
          </div>
        </div>

        <div className="p-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] flex items-center gap-3.5">
          <div
            className="w-10 h-10 rounded-[var(--radius)] flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success-text)' }}
          >
            <DollarSign className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-[var(--text-muted)]">Total Earned ({REFERRAL_BONUS_PERCENT}%)</div>
            <div
              className="text-xl font-bold font-mono tabular-nums"
              style={{ color: 'var(--success-text)' }}
            >
              {formatPrice(computedEarned, computedEarned > 0 && computedEarned < 0.05 ? 4 : 2)}
            </div>
          </div>
        </div>
      </div>

      {/* How it works */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--primary)]">
            <Share2 className="w-3.5 h-3.5" />
            <span>Step 1 · Share your link</span>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Send your unique link to resellers, agencies, or friends on WhatsApp, Telegram, or social media.
          </p>
        </div>
        <div className="p-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--primary)]">
            <Users className="w-3.5 h-3.5" />
            <span>Step 2 · They sign up &amp; deposit</span>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            When they register through your link and submit a deposit that gets approved, your commission triggers.
          </p>
        </div>
        <div className="p-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--primary)]">
            <Gift className="w-3.5 h-3.5" />
            <span>Step 3 · Earn {REFERRAL_BONUS_PERCENT}% automatically</span>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            A {REFERRAL_BONUS_PERCENT}% cash bonus is credited straight to your wallet balance and logged below.
          </p>
        </div>
      </div>

      {/* Bonus history */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--text)]">Referral Bonus History</h3>
        {bonusTransactions.length === 0 ? (
          <div className="p-8 text-center rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] text-xs text-[var(--text-muted)]">
            No referral bonuses yet. Share your link above to start earning {REFERRAL_BONUS_PERCENT}% on every deposit.
          </div>
        ) : (
          <DataTable columns={columns} data={bonusTransactions} rowKey={(t) => t.id} />
        )}
      </div>
    </div>
  );
}
