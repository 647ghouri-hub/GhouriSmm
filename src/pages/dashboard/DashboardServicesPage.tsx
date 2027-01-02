import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { DataTable, DataTableColumn } from '../../components/ui/DataTable';
import { PlatformIcon } from '../../components/ui/PlatformIcon';
import { useAppState } from '../../context/AppStateContext';
import { SmmService } from '../../types/smm';
import {
  type CatalogFilterKey,
  compareCatalogServices,
  isRemovedFreeService,
  serviceMatchesFilter,
} from '../../utils/catalog';
import { paginateItems, resolveEffectiveRate } from '../../utils/smm';

const PLATFORM_TABS: Array<{ key: CatalogFilterKey; label: string }> = [
  { key: 'free', label: 'Free Services' },
  { key: 'premium', label: 'Premium' },
  { key: 'premium_vpn', label: 'Premium VPNs' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'telegram', label: 'Telegram' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'subscriptions', label: 'Subscriptions' },
  { key: 'other', label: 'Other' },
  { key: 'all', label: 'All' },
];

export function DashboardServicesPage() {
  const { services, categories, customRates, userDiscountPercent, formatPrice } = useAppState();
  const [selectedTab, setSelectedTab] = useState<CatalogFilterKey | null>(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const visibleServices = useMemo(() => {
    const enabledCatNames = new Map(categories.map((c) => [c.name, c.enabled]));
    return services.filter((s) => {
      if (!s.enabled || s.providerUnavailable || isRemovedFreeService(s)) return false;
      const catEnabled = enabledCatNames.get(s.category);
      return catEnabled !== undefined ? catEnabled : true;
    });
  }, [services, categories]);

  const availableTabs = useMemo(() => {
    return PLATFORM_TABS.filter((tab) => {
      if (tab.key === 'all') return true;
      return visibleServices.some((s) => serviceMatchesFilter(s, tab.key));
    });
  }, [visibleServices]);

  const activeTab: CatalogFilterKey = useMemo(() => {
    if (selectedTab && availableTabs.some((t) => t.key === selectedTab)) {
      return selectedTab;
    }
    const preferredOrder: CatalogFilterKey[] = ['free', 'tiktok', 'instagram', 'facebook', 'youtube', 'all'];
    for (const key of preferredOrder) {
      if (availableTabs.some((t) => t.key === key)) return key;
    }
    return availableTabs[0]?.key ?? 'all';
  }, [availableTabs, selectedTab]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = visibleServices.filter((s) => {
      if (!q && !serviceMatchesFilter(s, activeTab)) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        String(s.id).includes(q) ||
        s.description.toLowerCase().includes(q)
      );
    });
    return [...list].sort(compareCatalogServices);
  }, [visibleServices, query, activeTab]);

  const paged = useMemo(() => paginateItems(filtered, page, 20), [filtered, page]);

  const columns: DataTableColumn<SmmService>[] = [
    {
      key: 'id',
      header: 'ID',
      render: (s) => <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">{s.id}</span>,
    },
    {
      key: 'name',
      header: 'Service',
      render: (s) => (
        <div className="min-w-[240px]">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <PlatformIcon platform={s.category} className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>{s.category}</span>
            {s.refill && <span>· Refill</span>}
          </div>
          <div className="font-medium text-[var(--text)]">{s.name}</div>
        </div>
      ),
    },
    {
      key: 'rate',
      header: 'Rate / 1K',
      align: 'right',
      render: (s) => {
        const effRate = resolveEffectiveRate(s.ratePer1000, s.id, customRates, userDiscountPercent);
        const isDiscounted = effRate < s.ratePer1000 - 0.00001;
        const decimals = (v: number) => (v > 0 && v < 0.05 ? 4 : 2);
        return (
          <div className="inline-flex flex-col items-end">
            <span className="font-mono font-semibold text-[var(--primary)] tabular-nums">
              {formatPrice(effRate, decimals(effRate))}
            </span>
            {isDiscounted && (
              <span className="font-mono text-[10px] text-[var(--text-muted)] line-through tabular-nums">
                {formatPrice(s.ratePer1000, decimals(s.ratePer1000))}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'bounds',
      header: 'Min / Max',
      align: 'right',
      render: (s) => (
        <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
          {s.min.toLocaleString()} / {s.max.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'avgTime',
      header: 'Avg Time',
      align: 'right',
      render: (s) => <span className="text-xs text-[var(--text-muted)] whitespace-nowrap">{s.avgTime}</span>,
    },
    {
      key: 'order',
      header: 'Order',
      align: 'right',
      render: (s) => (
        <Link
          to={`/dashboard/new-order?serviceId=${s.id}`}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap"
          style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
        >
          <span>Select</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {availableTabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setSelectedTab(tab.key);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius)] border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-[var(--primary)] bg-[var(--accent-soft)] text-[var(--primary)]'
                    : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <PlatformIcon platform={tab.key} className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search services..."
            aria-label="Search dashboard services"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
          />
        </div>
      </div>

      <DataTable
        columns={columns}
        data={paged.items}
        rowKey={(s) => s.docId || s.id}
        page={paged.currentPage}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        onPageChange={setPage}
      />
    </div>
  );
}
