import React, { useMemo, useState } from 'react';
import { Crown, DollarSign, Percent, Plus, Search, Shield, Trash2 } from 'lucide-react';
import { DataTable, DataTableColumn } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAppState } from '../../context/AppStateContext';
import { AdminUser } from '../../types/smm';
import { DEFAULT_OWNER_EMAIL, isOwnerEmail } from '../../utils/rbac';
import { formatCurrency } from '../../utils/smm';

export function AdminUsersPage() {
  const {
    users,
    services,
    siteSettings,
    adjustUserBalance,
    toggleUserStatus,
    saveUserCustomRates,
    saveUserDiscountPercent,
  } = useAppState();
  const [query, setQuery] = useState('');
  const [adjustTarget, setAdjustTarget] = useState<AdminUser | null>(null);
  const [balanceMode, setBalanceMode] = useState<'add' | 'deduct' | 'set'>('add');
  const [amountStr, setAmountStr] = useState('25');
  const [reason, setReason] = useState('Promotional reseller credit');

  const [rateTarget, setRateTarget] = useState<AdminUser | null>(null);
  const [draftDiscountStr, setDraftDiscountStr] = useState('0');
  const [savingDiscount, setSavingDiscount] = useState(false);
  const [draftRates, setDraftRates] = useState<Record<string, number>>({});
  const [pickServiceId, setPickServiceId] = useState<string>('');
  const [pickRateStr, setPickRateStr] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? users.filter(
          (u) =>
            u.name.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q) ||
            u.tier.toLowerCase().includes(q)
        )
      : users;
    return [...list].sort(
      (a, b) => (b.joinedAtMs || 0) - (a.joinedAtMs || 0) || b.joinedAt.localeCompare(a.joinedAt)
    );
  }, [users, query]);

  const openAdjustModal = (u: AdminUser) => {
    setAdjustTarget(u);
    setBalanceMode('add');
    setAmountStr('25');
    setReason('Promotional reseller credit');
  };

  const openRatesModal = (u: AdminUser) => {
    setRateTarget(u);
    setDraftDiscountStr(String(u.discountPercent ?? 0));
    setDraftRates({ ...(u.customRates || {}) });
    const firstSvc = services[0];
    setPickServiceId(firstSvc ? String(firstSvc.id) : '');
    setPickRateStr(firstSvc ? String(firstSvc.ratePer1000) : '');
  };

  const handleSaveDiscount = async () => {
    if (!rateTarget) return;
    const raw = Number(draftDiscountStr);
    if (!Number.isFinite(raw) || raw < 0 || raw > 90) return;
    setSavingDiscount(true);
    await saveUserDiscountPercent(rateTarget.id, raw);
    setSavingDiscount(false);
  };

  const handleAddCustomRate = () => {
    const val = Number(pickRateStr);
    if (!pickServiceId || !Number.isFinite(val) || val < 0) return;
    setDraftRates((prev) => ({ ...prev, [pickServiceId]: val }));
  };

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rateTarget) return;
    setSaving(true);
    await saveUserCustomRates(rateTarget.id, draftRates);
    setSaving(false);
    setRateTarget(null);
  };

  const currentBal = adjustTarget ? Number(adjustTarget.balance || 0) : 0;
  const parsedAmount = Number(amountStr);
  const computedDelta = (() => {
    if (!adjustTarget || !Number.isFinite(parsedAmount) || parsedAmount < 0) return 0;
    if (balanceMode === 'add') return parsedAmount;
    if (balanceMode === 'deduct') return -parsedAmount;
    return Number((parsedAmount - currentBal).toFixed(4));
  })();
  const previewNewBalance = Number((currentBal + computedDelta).toFixed(4));

  const draftDiscountNum = Number(draftDiscountStr);
  const validDraftDiscount =
    Number.isFinite(draftDiscountNum) && draftDiscountNum >= 0 && draftDiscountNum <= 90
      ? draftDiscountNum
      : 0;

  const columns: DataTableColumn<AdminUser>[] = [
    {
      key: 'user',
      header: 'Customer',
      render: (u) => {
        const isOwner = u.role === 'owner' || isOwnerEmail(u.email, DEFAULT_OWNER_EMAIL);
        const discountPct = Number(u.discountPercent || 0);
        const refCount = Number(u.referralsCount || 0);
        return (
          <div className="min-w-[200px]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-semibold text-[var(--text)]">{u.name || 'Unnamed'}</span>
              {isOwner && (
                <span
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold rounded"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--primary)' }}
                >
                  <Crown className="w-2.5 h-2.5" />
                  Owner
                </span>
              )}
              {!isOwner && u.role === 'admin' && (
                <span
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold rounded"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--primary)' }}
                >
                  <Shield className="w-2.5 h-2.5" />
                  Admin
                </span>
              )}
              {discountPct > 0 && (
                <span
                  className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold rounded"
                  style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success-text)' }}
                >
                  {discountPct}% OFF
                </span>
              )}
            </div>
            <div className="text-xs text-[var(--text-muted)]">{u.email}</div>
            {(u.customRates && Object.keys(u.customRates).length > 0) || refCount > 0 ? (
              <div className="flex items-center gap-2 flex-wrap mt-0.5">
                {u.customRates && Object.keys(u.customRates).length > 0 && (
                  <span className="text-[11px] font-medium text-[var(--primary)]">
                    {Object.keys(u.customRates).length} custom rate override(s)
                  </span>
                )}
                {refCount > 0 && (
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    · {refCount} referral{refCount === 1 ? '' : 's'}
                  </span>
                )}
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'tier',
      header: 'Tier',
      render: (u) => <span className="text-xs font-semibold text-[var(--primary)]">{u.tier}</span>,
    },
    {
      key: 'orders',
      header: 'Orders',
      align: 'right',
      render: (u) => <span className="font-mono text-xs tabular-nums">{u.ordersCount}</span>,
    },
    {
      key: 'spent',
      header: 'Total Spent',
      align: 'right',
      render: (u) => (
        <span className="font-mono text-xs tabular-nums">
          {formatCurrency(u.totalSpent, 2, siteSettings.currency, siteSettings.currencySymbol)}
        </span>
      ),
    },
    {
      key: 'balance',
      header: 'Balance',
      align: 'right',
      render: (u) => (
        <span className="font-mono text-xs font-bold tabular-nums">
          {formatCurrency(u.balance, 2, siteSettings.currency, siteSettings.currencySymbol)}
        </span>
      ),
    },
    {
      key: 'joined',
      header: 'Joined',
      render: (u) => (
        <span className="text-xs text-[var(--text-muted)] whitespace-nowrap">{u.joinedAt || '—'}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (u) => <StatusBadge status={u.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (u) => {
        const isOwner = u.role === 'owner' || isOwnerEmail(u.email, DEFAULT_OWNER_EMAIL);
        return (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openAdjustModal(u)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--card-hover)] text-[var(--text)] cursor-pointer whitespace-nowrap"
            >
              <DollarSign className="w-3 h-3 text-[var(--primary)]" />
              <span>Balance</span>
            </button>
            <button
              type="button"
              onClick={() => openRatesModal(u)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--card-hover)] text-[var(--text)] cursor-pointer whitespace-nowrap"
            >
              <Percent className="w-3 h-3 text-[var(--primary)]" />
              <span>Rates</span>
            </button>
            {isOwner ? (
              <span className="px-2.5 py-1 text-[11px] font-semibold rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] whitespace-nowrap">
                Immutable
              </span>
            ) : (
              <button
                type="button"
                onClick={() => toggleUserStatus(u.id, u.status === 'Active' ? 'Suspended' : 'Active')}
                className="px-2.5 py-1 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--card-hover)] text-[var(--text)] cursor-pointer whitespace-nowrap"
              >
                {u.status === 'Active' ? 'Ban' : 'Unban'}
              </button>
            )}
          </div>
        );
      },
    },
  ];

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) return;
    if (previewNewBalance < 0) return;
    if (computedDelta === 0) return;
    setSaving(true);
    await adjustUserBalance(adjustTarget.id, computedDelta, reason);
    setSaving(false);
    setAdjustTarget(null);
  };

  const handleQuickZero = async () => {
    if (!adjustTarget || currentBal === 0) return;
    setSaving(true);
    await adjustUserBalance(adjustTarget.id, -currentBal, 'Balance reset to zero by admin');
    setSaving(false);
    setAdjustTarget(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--text)]">User Accounts</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Manage reseller balances (add, deduct, or reset), percentage discount bonuses, custom service rates, and account standing.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email, or tier..."
            aria-label="Search users"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] text-[var(--text)]"
          />
        </div>
      </div>

      <DataTable columns={columns} data={filtered} rowKey={(u) => u.id} />

      {/* Adjust Balance Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Manage Balance · ${adjustTarget?.name ?? ''}`}
        subtitle={adjustTarget?.email}
      >
        <form onSubmit={handleAdjust} className="space-y-4">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-[var(--radius)] bg-[var(--surface)] border border-[var(--border)]">
            {([
              { id: 'add', label: 'Add (+)', defaultReason: 'Promotional reseller credit' },
              { id: 'deduct', label: 'Deduct (-)', defaultReason: 'Manual balance deduction' },
              { id: 'set', label: 'Set Balance', defaultReason: 'Manual balance reset' },
            ] as const).map((tab) => {
              const active = balanceMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setBalanceMode(tab.id);
                    if (tab.id === 'set') setAmountStr('0');
                    setReason(tab.defaultReason);
                  }}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="p-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-2 text-xs">
            <div>
              <span className="text-[var(--text-muted)]">Current → New: </span>
              <span className="font-mono font-semibold tabular-nums text-[var(--text)]">
                {formatCurrency(currentBal, 2, siteSettings.currency, siteSettings.currencySymbol)}
              </span>
              <span className="mx-1.5 text-[var(--text-muted)]">→</span>
              <span
                className="font-mono font-bold tabular-nums"
                style={{ color: previewNewBalance < 0 ? 'var(--danger-text)' : 'var(--primary)' }}
              >
                {formatCurrency(previewNewBalance, 2, siteSettings.currency, siteSettings.currencySymbol)}
              </span>
            </div>
            {currentBal > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={handleQuickZero}
                className="px-2.5 py-1 text-[11px] font-semibold rounded-md border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--card-hover)] cursor-pointer disabled:opacity-50"
                style={{ color: 'var(--danger-text)' }}
              >
                Set to {siteSettings.currencySymbol}0.00
              </button>
            )}
          </div>

          <div>
            <label htmlFor="adj-amount" className="block text-xs font-semibold text-[var(--text)] mb-1.5">
              {balanceMode === 'add'
                ? `Amount to Add (${siteSettings.currency})`
                : balanceMode === 'deduct'
                  ? `Amount to Deduct (${siteSettings.currency})`
                  : `New Exact Balance (${siteSettings.currency})`}
            </label>
            <input
              id="adj-amount"
              type="number"
              step="any"
              min="0"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
            />
            {previewNewBalance < 0 && (
              <p className="mt-1 text-[11px] font-medium" style={{ color: 'var(--danger-text)' }}>
                Resulting balance cannot be below zero.
              </p>
            )}
          </div>
          <div>
            <label htmlFor="adj-reason" className="block text-xs font-semibold text-[var(--text)] mb-1.5">
              Audit Reason (recorded in ledger)
            </label>
            <input
              id="adj-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAdjustTarget(null)}
              className="px-4 py-2 text-sm font-medium rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || previewNewBalance < 0 || computedDelta === 0}
              className="px-4 py-2 text-sm font-semibold rounded-[var(--radius)] cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
            >
              {saving ? 'Applying...' : 'Apply Adjustment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Discount Bonus & Custom Rates Modal */}
      <Modal
        open={Boolean(rateTarget)}
        onClose={() => setRateTarget(null)}
        title={`Discount & Custom Rates · ${rateTarget?.name ?? ''}`}
        subtitle="Lower all service rates by a percentage bonus or override individual services."
      >
        <div className="space-y-5">
          {/* Percentage Discount Bonus */}
          <div className="p-3.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="user-discount-pct" className="text-xs font-semibold text-[var(--text)]">
                Global Discount Bonus (%)
              </label>
              <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                {formatCurrency(1, 2, siteSettings.currency, siteSettings.currencySymbol)} →{' '}
                <strong className="text-[var(--primary)]">
                  {formatCurrency(
                    Number((1 * (1 - validDraftDiscount / 100)).toFixed(4)),
                    validDraftDiscount > 0 ? 4 : 2,
                    siteSettings.currency,
                    siteSettings.currencySymbol
                  )}
                </strong>{' '}
                / 1K
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="user-discount-pct"
                type="number"
                step="any"
                min="0"
                max="90"
                value={draftDiscountStr}
                onChange={(e) => setDraftDiscountStr(e.target.value)}
                className="flex-1 px-3 py-2 text-sm font-mono tabular-nums rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] text-[var(--text)]"
              />
              <button
                type="button"
                disabled={
                  savingDiscount ||
                  !Number.isFinite(draftDiscountNum) ||
                  draftDiscountNum < 0 ||
                  draftDiscountNum > 90
                }
                onClick={handleSaveDiscount}
                className="px-4 py-2 text-xs font-semibold rounded-[var(--radius)] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
              >
                {savingDiscount ? 'Saving...' : 'Save Bonus %'}
              </button>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Automatically lowers every service rate by this percentage (0%–90%) across catalog, checkout, and API v2. Per-service overrides below take precedence when set.
            </p>
          </div>

          <form onSubmit={handleSaveRates} className="space-y-4">
            <div className="text-xs font-semibold text-[var(--text)]">Per-Service Custom Overrides</div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-7">
                <label htmlFor="cr-service" className="block text-xs font-semibold text-[var(--text)] mb-1">
                  Service
                </label>
                <select
                  id="cr-service"
                  value={pickServiceId}
                  onChange={(e) => {
                    const sid = e.target.value;
                    setPickServiceId(sid);
                    const found = services.find((s) => String(s.id) === sid);
                    if (found) setPickRateStr(String(found.ratePer1000));
                  }}
                  className="w-full px-2.5 py-2 text-xs rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                >
                  {services.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      #{s.id} · {s.name.slice(0, 42)} ({formatCurrency(s.ratePer1000, 2, siteSettings.currency, siteSettings.currencySymbol)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label htmlFor="cr-val" className="block text-xs font-semibold text-[var(--text)] mb-1">
                  Custom / 1K
                </label>
                <input
                  id="cr-val"
                  type="number"
                  step="any"
                  min="0"
                  value={pickRateStr}
                  onChange={(e) => setPickRateStr(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={handleAddCustomRate}
                  className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-semibold rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--card-hover)] text-[var(--text)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto divide-y divide-[var(--border)] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
              {Object.entries(draftRates).length === 0 ? (
                <div className="p-4 text-center text-xs text-[var(--text-muted)]">
                  No custom rate overrides configured for this user.
                </div>
              ) : (
                Object.entries(draftRates).map(([svcId, rate]) => {
                  const svc = services.find((s) => String(s.id) === svcId);
                  return (
                    <div key={svcId} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-[var(--primary)]">#{svcId}</span>{' '}
                        <span className="text-[var(--text)] truncate">{svc?.name || 'Service'}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold text-[var(--text)]">
                          {formatCurrency(rate, 2, siteSettings.currency, siteSettings.currencySymbol)} / 1K
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftRates((prev) => {
                              const next = { ...prev };
                              delete next[svcId];
                              return next;
                            })
                          }
                          aria-label={`Remove custom rate for ${svcId}`}
                          className="p-1 text-[var(--danger-text)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRateTarget(null)}
                className="px-4 py-2 text-sm font-medium rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-semibold rounded-[var(--radius)] cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
              >
                {saving ? 'Saving...' : 'Save Custom Rates'}
              </button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
