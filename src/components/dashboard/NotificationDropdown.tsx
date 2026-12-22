import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Clock, PackageCheck, Wallet } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAppState } from '../../context/AppStateContext';
import { StatusBadge } from '../ui/StatusBadge';

type NotificationKind = 'order' | 'deposit';

interface NotificationItem {
  id: string;
  kind: NotificationKind;
  title: string;
  detail: string;
  timestamp: string;
  timestampMs: number;
  status: string;
  route: string;
}

export function NotificationDropdown() {
  const { orders, paymentProofs, transactions, userId, userEmail, formatPrice } = useAppState();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'all' | 'order' | 'deposit'>('all');
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const storageKey = `smm_notif_read_${(userEmail || userId || 'guest').toLowerCase()}`;
  const [readIds, setReadIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(-100) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setReadIds(Array.isArray(parsed) ? parsed.slice(-100) : []);
    } catch {
      setReadIds([]);
    }
  }, [storageKey]);

  const persistReadIds = (ids: string[]) => {
    const trimmed = Array.from(new Set(ids)).slice(-120);
    setReadIds(trimmed);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(trimmed));
    } catch {
      // Ignore storage quota errors
    }
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const notifications = useMemo<NotificationItem[]>(() => {
    const items: NotificationItem[] = [];

    const ownOrders = orders.filter((o) => !userId || o.userId === userId);
    for (const o of ownOrders.slice(0, 20)) {
      items.push({
        id: `order_${o.id}_${o.status}`,
        kind: 'order',
        title: `Order #${o.id} · ${o.status}`,
        detail: `${o.serviceName} (${o.quantity.toLocaleString()})`,
        timestamp: o.createdAt || 'Recent',
        timestampMs: o.createdAtMs || 0,
        status: o.status,
        route: '/dashboard/orders',
      });
    }

    const proofRefsSeen = new Set<string>();
    const ownProofs = paymentProofs.filter(
      (p) => (!userId || p.userId === userId) || (!p.userEmail && !p.userId)
    );
    for (const p of ownProofs.slice(0, 15)) {
      if (p.referenceId) {
        proofRefsSeen.add(`${p.referenceId.trim().toLowerCase()}_${p.status}`);
      }
      items.push({
        id: `proof_${p.id}_${p.status}`,
        kind: 'deposit',
        title: `Deposit ${p.status} · ${formatPrice(p.amount, 2)}`,
        detail: `${p.method}${p.referenceId ? ` · Ref ${p.referenceId}` : ''}`,
        timestamp: p.submittedAt || 'Recent',
        timestampMs: p.createdAtMs || 0,
        status: p.status,
        route: p.status === 'Approved' ? '/dashboard/transactions' : '/dashboard/add-funds',
      });
    }

    for (const t of transactions.slice(0, 20)) {
      if (t.type !== 'Deposit' && t.type !== 'Refund') continue;
      if (
        t.type === 'Deposit' &&
        t.referenceId &&
        proofRefsSeen.has(`${t.referenceId.trim().toLowerCase()}_Approved`)
      ) {
        continue;
      }
      items.push({
        id: `txn_${t.id}`,
        kind: 'deposit',
        title:
          t.type === 'Refund'
            ? `Order Refund · +${formatPrice(Math.abs(t.amount), 2)}`
            : `Deposit Credited · +${formatPrice(Math.abs(t.amount), 2)}`,
        detail: `${t.method}${t.referenceId ? ` · Ref ${t.referenceId}` : ''}`,
        timestamp: t.date || 'Recent',
        timestampMs: t.createdAtMs || 0,
        status: 'Approved',
        route: '/dashboard/transactions',
      });
    }

    return items.sort((a, b) => b.timestampMs - a.timestampMs).slice(0, 25);
  }, [orders, paymentProofs, transactions, userId, formatPrice]);

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const unreadCount = useMemo(
    () => notifications.filter((n) => !readSet.has(n.id)).length,
    [notifications, readSet]
  );

  const visible = useMemo(
    () => (tab === 'all' ? notifications : notifications.filter((n) => n.kind === tab)),
    [notifications, tab]
  );

  const markAllRead = () => {
    persistReadIds([...readIds, ...notifications.map((n) => n.id)]);
  };

  const handleItemClick = (item: NotificationItem) => {
    if (!readSet.has(item.id)) {
      persistReadIds([...readIds, item.id]);
    }
    setOpen(false);
    navigate(item.route);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--card-hover)] text-[var(--text)] cursor-pointer transition-colors"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span
            className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-mono font-bold tabular-nums flex items-center justify-center border border-[var(--surface)]"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            role="menu"
            aria-label="Live activity notifications"
            className="fixed sm:absolute right-3 sm:right-0 top-[56px] sm:top-auto sm:mt-2 w-[350px] max-w-[calc(100vw-1.5rem)] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] z-50 overflow-hidden"
            style={{ boxShadow: 'var(--shadow-lg)' }}
          >
            <div className="px-3.5 py-2.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-[var(--text)]">Activity Feed</div>
                <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {unreadCount > 0 ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'}` : 'All caught up'}
                </div>
              </div>
              {notifications.length > 0 && unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded text-[var(--primary)] hover:bg-[var(--accent-soft)] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
            </div>

            <div className="px-3 py-2 border-b border-[var(--border)] bg-[var(--surface)] flex items-center gap-1.5">
              {(
                [
                  ['all', 'All'],
                  ['order', 'Orders'],
                  ['deposit', 'Deposits'],
                ] as const
              ).map(([key, label]) => {
                const active = tab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[var(--primary)] bg-[var(--accent-soft)] text-[var(--primary)] font-semibold'
                        : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="max-h-[340px] overflow-y-auto divide-y divide-[var(--border)]">
              {visible.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                  No order or deposit updates yet.
                </div>
              ) : (
                visible.map((item) => {
                  const isUnread = !readSet.has(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={() => handleItemClick(item)}
                      className={`w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer hover:bg-[var(--card-hover)] ${
                        isUnread ? 'bg-[var(--accent-soft)]/35' : ''
                      }`}
                    >
                      <span
                        className="mt-0.5 w-7 h-7 rounded-md flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor:
                            item.kind === 'deposit' ? 'var(--success-soft)' : 'var(--accent-soft)',
                          color: item.kind === 'deposit' ? 'var(--success-text)' : 'var(--primary)',
                        }}
                      >
                        {item.kind === 'deposit' ? (
                          <Wallet className="w-3.5 h-3.5" />
                        ) : (
                          <PackageCheck className="w-3.5 h-3.5" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text)] truncate">
                            {item.title}
                          </span>
                          <StatusBadge status={item.status} />
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">{item.detail}</div>
                        <div className="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                          <Clock className="w-3 h-3" />
                          <span>{item.timestamp}</span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
