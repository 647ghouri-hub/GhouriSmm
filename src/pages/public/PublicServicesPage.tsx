import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Info, RefreshCw, Search } from 'lucide-react';
import { DataTable, DataTableColumn } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { PlatformIcon } from '../../components/ui/PlatformIcon';
import { useAppState } from '../../context/AppStateContext';
import { SmmService } from '../../types/smm';
import {
  type CatalogFilterKey,
  compareCatalogServices,
  isRemovedFreeService,
  serviceMatchesFilter,
} from '../../utils/catalog';
import { paginateItems } from '../../utils/smm';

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

const PLATFORM_KEY_BY_LOWER = new Map<string, CatalogFilterKey>(
  PLATFORM_TABS.flatMap((t) => [
    [t.key.toLowerCase(), t.key],
    [t.label.toLowerCase(), t.key],
  ])
);

export function PublicServicesPage() {
  const { services, categories, formatPrice } = useAppState();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlCategoryParam = (searchParams.get('category') || '').trim();

  const [selectedTab, setSelectedTab] = useState<CatalogFilterKey | null>(() => {
    if (!urlCategoryParam) return null;
    return PLATFORM_KEY_BY_LOWER.get(urlCategoryParam.toLowerCase()) ?? null;
  });
  const [rawCategoryFilter, setRawCategoryFilter] = useState<string>(() => {
    if (!urlCategoryParam) return '';
    return PLATFORM_KEY_BY_LOWER.has(urlCategoryParam.toLowerCase()) ? '' : urlCategoryParam;
  });
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selectedService, setSelectedService] = useState<SmmService | null>(null);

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
    if (rawCategoryFilter) return 'all';
    if (selectedTab && availableTabs.some((t) => t.key === selectedTab)) {
      return selectedTab;
    }
    const preferredOrder: CatalogFilterKey[] = ['free', 'tiktok', 'instagram', 'facebook', 'youtube', 'all'];
    for (const key of preferredOrder) {
      if (availableTabs.some((t) => t.key === key)) return key;
    }
    return availableTabs[0]?.key ?? 'all';
  }, [availableTabs, rawCategoryFilter, selectedTab]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rawTarget = rawCategoryFilter.toLowerCase();
    const list = visibleServices.filter((s) => {
      if (rawTarget) {
        if (s.category.toLowerCase() !== rawTarget) return false;
      } else if (!q && !serviceMatchesFilter(s, activeTab)) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        String(s.id).includes(q) ||
        s.description.toLowerCase().includes(q)
      );
    });
    return [...list].sort(compareCatalogServices);
  }, [visibleServices, query, activeTab, rawCategoryFilter]);

  const paged = useMemo(() => paginateItems(filtered, page, 20), [filtered, page]);

  const handleTabChange = (next: CatalogFilterKey) => {
    setRawCategoryFilter('');
    setSelectedTab(next);
    setPage(1);
    const nextParams = new URLSearchParams(searchParams);
    if (next === 'all') {
      nextParams.delete('category');
    } else {
      nextParams.set('category', next);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const columns: DataTableColumn<SmmService>[] = [
    {
      key: 'id',
      header: 'ID',
      render: (s) => <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">{s.id}</span>,
    },
    {
      key: 'service',
      header: 'Service',
      render: (s) => (
        <div className="min-w-[260px]">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] mb-0.5">
            <PlatformIcon platform={s.category} className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>{s.category}</span>
            {s.refill && <span>· 30–60D Refill</span>}
          </div>
          <div className="font-medium text-[var(--text)]">{s.name}</div>
        </div>
      ),
    },
    {
      key: 'rate',
      header: 'Rate / 1,000',
      align: 'right',
      render: (s) => (
        <span className="font-mono font-semibold text-[var(--primary)] tabular-nums whitespace-nowrap">
          {formatPrice(s.ratePer1000, s.ratePer1000 > 0 && s.ratePer1000 < 0.05 ? 4 : 2)}
        </span>
      ),
    },
    {
      key: 'min',
      header: 'Min',
      align: 'right',
      render: (s) => <span className="font-mono text-xs tabular-nums">{s.min.toLocaleString()}</span>,
    },
    {
      key: 'max',
      header: 'Max',
      align: 'right',
      render: (s) => <span className="font-mono text-xs tabular-nums">{s.max.toLocaleString()}</span>,
    },
    {
      key: 'avgTime',
      header: 'Avg Time',
      align: 'right',
      render: (s) => <span className="text-xs text-[var(--text-muted)] whitespace-nowrap">{s.avgTime}</span>,
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (s) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedService(s)}
            aria-label={`View details for ${s.name}`}
            className="p-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--card-hover)] cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
          <Link
            to={`/dashboard/new-order?serviceId=${s.id}`}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
          >
            <span>Order</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      ),
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
            Public Service Directory
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-[var(--text-muted)]">
            Live rates per 1,000 units, order limits, and average fulfillment durations across all networks.
          </p>
        </div>
        <Link
          to="/dashboard/new-order"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-[var(--radius)] whitespace-nowrap shrink-0"
          style={{ background: 'var(--gradient)', color: 'var(--gradient-fg)' }}
        >
          <span>Launch Order Console</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div className="flex flex-wrap items-center gap-1.5">
          {availableTabs.map((tab) => {
            const active = !rawCategoryFilter && activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleTabChange(tab.key)}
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

        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by service name or ID..."
            aria-label="Search services"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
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
        emptyTitle="No services match your filters"
        emptyDescription="Clear the search query or switch back to All platforms."
        emptyAction={
          <button
            type="button"
            onClick={() => {
              setQuery('');
              handleTabChange('all');
            }}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--card-hover)] cursor-pointer"
          >
            Reset Filters
          </button>
        }
      />

      <Modal
        open={Boolean(selectedService)}
        onClose={() => setSelectedService(null)}
        title={selectedService?.name ?? 'Service Specifications'}
        subtitle={selectedService ? `Service ID #${selectedService.id} · ${selectedService.category}` : undefined}
      >
        {selectedService && (
          <div className="space-y-4">
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              {selectedService.description}
            </p>
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] text-sm">
              <div>
                <span className="text-xs text-[var(--text-muted)] block">Rate per 1,000</span>
                <span className="font-mono font-bold text-[var(--primary)] tabular-nums">
                  {formatPrice(selectedService.ratePer1000, selectedService.ratePer1000 > 0 && selectedService.ratePer1000 < 0.05 ? 4 : 2)}
                </span>
              </div>
              <div>
                <span className="text-xs text-[var(--text-muted)] block">Average Time</span>
                <span className="font-medium text-[var(--text)]">{selectedService.avgTime}</span>
              </div>
              <div>
                <span className="text-xs text-[var(--text-muted)] block">Minimum Order</span>
                <span className="font-mono tabular-nums">{selectedService.min.toLocaleString()}</span>
              </div>
              <div>
                <span className="text-xs text-[var(--text-muted)] block">Maximum Order</span>
                <span className="font-mono tabular-nums">{selectedService.max.toLocaleString()}</span>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 text-[var(--primary)]" />
                {selectedService.refill ? 'Refill guarantee included' : 'No refill coverage'}
              </span>
              <span>·</span>
              <span>{selectedService.dripFeed ? 'Drip-feed supported' : 'Single batch delivery'}</span>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedService(null)}
                className="px-4 py-2 text-sm font-medium rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] cursor-pointer"
              >
                Close
              </button>
              <Link
                to={`/dashboard/new-order?serviceId=${selectedService.id}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-[var(--radius)]"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
              >
                <span>Order This Service</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
