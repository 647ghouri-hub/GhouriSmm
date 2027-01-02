import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Info,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BrandIcon, PlatformIcon } from '../../components/ui/PlatformIcon';
import { WhatsAppIcon } from '../../components/ui/WhatsAppButton';
import { useAppState } from '../../context/AppStateContext';
import {
  buildCatalogSections,
  buildRealCategoryOptions,
  CATALOG_GROUPS,
  detectPlatformGroup,
  getDisplayCategoryName,
  getServicesForExactCategory,
  isPremiumService,
  isRemovedFreeService,
  serviceMatchesFilter,
  type CatalogFilterKey,
} from '../../utils/catalog';
import { buildWhatsAppHref } from '../../utils/currency';
import { formatAvgTimeWithUnit } from '../../utils/providerParser';
import {
  calculateOrderCharge,
  parseCustomComments,
  resolveEffectiveRate,
  validateOrderInput,
} from '../../utils/smm';

interface PlatformIconOption {
  key: CatalogFilterKey;
  label: string;
}

function isManualFulfillmentService(service?: { isManual?: boolean; providerId?: string }): boolean {
  if (!service) return false;
  if (service.providerId === 'manual') return true;
  return Boolean(service.isManual === true && service.providerId !== 'seed_local');
}

function getLinkPlaceholderForService(service?: {
  category: string;
  name: string;
  isManual?: boolean;
  providerId?: string;
}): string {
  if (!service) return 'https://yourlink.com';

  // ONLY manual fulfillment services use WhatsApp number instead of a link
  if (isManualFulfillmentService(service)) {
    return 'Your WhatsApp Number';
  }

  const combined = `${service.category || ''} ${service.name || ''}`.toLowerCase();

  // Specific API platform sample links
  if (/\bspotify\b/.test(combined)) {
    if (/\b(playlist)\b/.test(combined)) return 'https://open.spotify.com/playlist/yourplaylist';
    if (/\b(album)\b/.test(combined)) return 'https://open.spotify.com/album/youralbum';
    if (/\b(artist|monthly\s*listeners?|followers?)\b/.test(combined)) return 'https://open.spotify.com/artist/yourartist';
    return 'https://open.spotify.com/track/yourtrack';
  }
  if (/\b(twitter|x\.com)\b/.test(combined) || /\bx\s+(followers|likes|views|retweets|comments|reposts)\b/.test(combined)) {
    return 'https://x.com/yourusername';
  }
  if (/\bsoundcloud\b/.test(combined)) return 'https://soundcloud.com/yourusername';
  if (/\bdiscord\b/.test(combined)) return 'https://discord.gg/yourinvite';
  if (/\blinkedin\b/.test(combined)) return 'https://linkedin.com/in/yourprofile';
  if (/\btwitch\b/.test(combined)) return 'https://twitch.tv/yourchannel';
  if (/\bsnapchat\b/.test(combined)) return 'https://snapchat.com/add/yourusername';
  if (/\bthreads\b/.test(combined)) return 'https://threads.net/@yourusername';
  if (/\bpinterest\b/.test(combined)) return 'https://pinterest.com/yourusername';
  if (/\bkick\b/.test(combined)) return 'https://kick.com/yourchannel';
  if (/\breddit\b/.test(combined)) return 'https://reddit.com/r/yourcommunity';

  const platform = detectPlatformGroup(service);
  switch (platform) {
    case 'facebook':
      return 'https://facebook.com/yourpage';
    case 'instagram':
      return 'https://instagram.com/yourusername';
    case 'tiktok':
      return 'https://tiktok.com/@yourusername';
    case 'youtube':
      return 'https://youtube.com/@yourchannel';
    case 'telegram':
      return 'https://t.me/yourchannel';
    case 'whatsapp':
      return 'https://whatsapp.com/channel/yourchannel';
    default:
      return 'https://yourlink.com';
  }
}

export function NewOrderPage() {
  const {
    services,
    categories,
    userBalance,
    customRates,
    userDiscountPercent,
    siteSettings,
    displayCurrency,
    convertToDisplay,
    formatPrice,
    placeOrder,
  } = useAppState();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const formatRateBadge = (amountInBase: number, svcType: string) => {
    const converted = convertToDisplay(amountInBase);
    const digits = converted > 0 && converted < 0.05 ? 4 : 2;
    const num = converted.toLocaleString('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    const unit = svcType === 'Package' ? 'per package' : 'per 1000';
    return `${displayCurrency} ${num} ${unit}`;
  };

  const enabledServices = useMemo(() => {
    return services.filter((s) => {
      if (!s.enabled || s.providerUnavailable || isRemovedFreeService(s)) return false;
      const cat = categories.find((c) => c.name === s.category);
      return cat ? cat.enabled : true;
    });
  }, [services, categories]);

  const platformIconItems = useMemo<PlatformIconOption[]>(() => {
    const coreKeys: CatalogFilterKey[] = [
      'all',
      'free',
      'premium',
      'premium_vpn',
      'tiktok',
      'instagram',
      'facebook',
      'youtube',
      'telegram',
      'whatsapp',
      'subscriptions',
    ];
    const hasNewUpdated = enabledServices.some((s) => serviceMatchesFilter(s, 'new_updated'));
    const hasOther = enabledServices.some((s) => serviceMatchesFilter(s, 'other'));
    const keys: CatalogFilterKey[] = [...coreKeys];
    if (hasNewUpdated) keys.push('new_updated');
    if (hasOther) keys.push('other');

    return keys.map((key) => {
      if (key === 'all') return { key: 'all', label: 'All Services' };
      if (key === 'free') return { key: 'free', label: 'Free Services' };
      if (key === 'premium_vpn') return { key: 'premium_vpn', label: 'Premium VPNs' };
      if (key === 'subscriptions') return { key: 'subscriptions', label: 'Subscriptions' };
      const meta = CATALOG_GROUPS.find((g) => g.key === key);
      return { key, label: meta?.label || key };
    });
  }, [enabledServices]);

  const requestedId = Number(searchParams.get('serviceId'));
  const preselected = enabledServices.find((s) => s.id === requestedId);

  const initialPlatform: CatalogFilterKey = preselected
    ? isPremiumService(preselected)
      ? 'premium'
      : detectPlatformGroup(preselected)
    : 'all';

  const [activePlatform, setActivePlatform] = useState<CatalogFilterKey>(initialPlatform);
  const [activeCategory, setActiveCategory] = useState<string>(
    preselected?.category?.trim() ?? ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [serviceOpen, setServiceOpen] = useState(false);
  const [serviceId, setServiceId] = useState<number>(
    preselected?.id ?? enabledServices[0]?.id ?? 1001
  );
  const [link, setLink] = useState('');
  const [quantityStr, setQuantityStr] = useState('');
  const [comments, setComments] = useState('');
  const [runsStr, setRunsStr] = useState('4');
  const [intervalStr, setIntervalStr] = useState('60');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const idempotencyKeyRef = useRef<string>('');
  const categoryDropdownRef = useRef<HTMLDivElement>(null);
  const serviceDropdownRef = useRef<HTMLDivElement>(null);
  const categoryListRef = useRef<HTMLDivElement>(null);
  const serviceListRef = useRef<HTMLDivElement>(null);
  const categoryScrollByPlatformRef = useRef<Record<string, number>>({});
  const serviceScrollByCategoryRef = useRef<Record<string, number>>({});

  const genKey = () =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `ord-${crypto.randomUUID()}`
      : `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  useEffect(() => {
    idempotencyKeyRef.current = genKey();
  }, [serviceId, link, quantityStr, comments, runsStr, intervalStr]);

  useEffect(() => {
    if (preselected) {
      const targetPlatform: CatalogFilterKey = isPremiumService(preselected)
        ? 'premium'
        : detectPlatformGroup(preselected);
      setActivePlatform(targetPlatform);
      setActiveCategory(getDisplayCategoryName(preselected));
      setServiceId(preselected.id);
    }
  }, [preselected]);

  // Close custom dropdowns on outside click or Escape
  useEffect(() => {
    if (!categoryOpen && !serviceOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (categoryOpen && categoryDropdownRef.current && !categoryDropdownRef.current.contains(target)) {
        setCategoryOpen(false);
      }
      if (serviceOpen && serviceDropdownRef.current && !serviceDropdownRef.current.contains(target)) {
        setServiceOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCategoryOpen(false);
        setServiceOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [categoryOpen, serviceOpen]);

  // Exact distinct service.category options from database for the active platform (Premium first)
  const categoryOptions = useMemo(
    () => buildRealCategoryOptions(enabledServices, activePlatform),
    [enabledServices, activePlatform]
  );

  // Keep selected exact category valid if DB services or platform change
  useEffect(() => {
    if (categoryOptions.length === 0) {
      if (activeCategory !== '') setActiveCategory('');
      return;
    }
    if (!categoryOptions.some((c) => c.name === activeCategory)) {
      setActiveCategory(categoryOptions[0].name);
    }
  }, [activeCategory, categoryOptions]);

  const effectiveCategoryName = useMemo(() => {
    if (activeCategory && categoryOptions.some((c) => c.name === activeCategory)) {
      return activeCategory;
    }
    return categoryOptions[0]?.name ?? '';
  }, [activeCategory, categoryOptions]);

  const activeCategoryOption = useMemo(
    () => categoryOptions.find((c) => c.name === effectiveCategoryName) ?? categoryOptions[0],
    [categoryOptions, effectiveCategoryName]
  );

  const categoryServices = useMemo(
    () => getServicesForExactCategory(enabledServices, activePlatform, effectiveCategoryName),
    [enabledServices, activePlatform, effectiveCategoryName]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const displayedServices = useMemo(() => {
    if (!normalizedQuery) return categoryServices;
    const allOrdered = buildCatalogSections(enabledServices, 'all').flatMap((sec) => sec.services);
    return allOrdered.filter(
      (s) =>
        s.name.toLowerCase().includes(normalizedQuery) ||
        String(s.id).includes(normalizedQuery) ||
        s.category.toLowerCase().includes(normalizedQuery) ||
        getDisplayCategoryName(s).toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery, categoryServices, enabledServices]);

  const serviceScrollKey = normalizedQuery
    ? `__search__:${normalizedQuery}`
    : `${activePlatform}::${effectiveCategoryName}`;

  // Restore Category dropdown scroll position before paint so users stay at the exact section (e.g. Instagram)
  useLayoutEffect(() => {
    if (!categoryOpen) return;
    const listEl = categoryListRef.current;
    if (!listEl) return;
    const saved = categoryScrollByPlatformRef.current[activePlatform];
    if (typeof saved === 'number') {
      listEl.scrollTop = saved;
      return;
    }
    const activeEl = listEl.querySelector<HTMLElement>('[aria-selected="true"]');
    if (activeEl) {
      listEl.scrollTop = Math.max(0, activeEl.offsetTop - listEl.clientHeight / 2 + activeEl.offsetHeight / 2);
    }
  }, [categoryOpen, activePlatform]);

  // Restore Service dropdown scroll position before paint when reopening the same category list
  useLayoutEffect(() => {
    if (!serviceOpen) return;
    const listEl = serviceListRef.current;
    if (!listEl) return;
    const saved = serviceScrollByCategoryRef.current[serviceScrollKey];
    if (typeof saved === 'number') {
      listEl.scrollTop = saved;
      return;
    }
    const activeEl = listEl.querySelector<HTMLElement>('[aria-selected="true"]');
    if (activeEl) {
      listEl.scrollTop = Math.max(0, activeEl.offsetTop - listEl.clientHeight / 2 + activeEl.offsetHeight / 2);
    }
  }, [serviceOpen, serviceScrollKey]);

  const getDefaultQuantity = (svc: { serviceType?: string }) => {
    return svc.serviceType === 'Package' ? '1' : '';
  };

  // Keep selected service valid inside current exact category list (when not searching)
  useEffect(() => {
    if (normalizedQuery) return;
    if (categoryServices.length > 0 && !categoryServices.some((s) => s.id === serviceId)) {
      const first = categoryServices[0];
      setServiceId(first.id);
      setLink('');
      setQuantityStr(getDefaultQuantity(first));
    }
  }, [normalizedQuery, categoryServices, serviceId]);

  const selectPlatform = (nextPlatform: CatalogFilterKey) => {
    setActivePlatform(nextPlatform);
    setCategoryOpen(false);
    setServiceOpen(false);
    setSearchQuery('');
    const nextCategories = buildRealCategoryOptions(enabledServices, nextPlatform);
    if (nextCategories.length > 0) {
      const nextCatName = nextCategories[0].name;
      setActiveCategory(nextCatName);
      const nextList = getServicesForExactCategory(enabledServices, nextPlatform, nextCatName);
      if (nextList.length > 0) {
        const first = nextList[0];
        if (first.id !== serviceId) setLink('');
        setServiceId(first.id);
        setQuantityStr(getDefaultQuantity(first));
      }
    } else {
      setActiveCategory('');
    }
    setError('');
  };

  const selectCategory = (nextCatName: string) => {
    if (categoryListRef.current) {
      categoryScrollByPlatformRef.current[activePlatform] = categoryListRef.current.scrollTop;
    }
    setActiveCategory(nextCatName);
    setCategoryOpen(false);
    setServiceOpen(false);
    setSearchQuery('');
    const nextList = getServicesForExactCategory(enabledServices, activePlatform, nextCatName);
    if (nextList.length > 0) {
      const first = nextList[0];
      if (first.id !== serviceId) setLink('');
      setServiceId(first.id);
      setQuantityStr(getDefaultQuantity(first));
    }
    setError('');
  };

  const selectService = (id: number) => {
    if (serviceListRef.current) {
      serviceScrollByCategoryRef.current[serviceScrollKey] = serviceListRef.current.scrollTop;
    }
    const nextSvc = enabledServices.find((s) => s.id === id);
    if (id !== serviceId) {
      setLink('');
    }
    setServiceId(id);
    setServiceOpen(false);
    if (nextSvc) {
      if (normalizedQuery) {
        if (!serviceMatchesFilter(nextSvc, activePlatform)) {
          const targetPlatform: CatalogFilterKey = isPremiumService(nextSvc)
            ? 'premium'
            : detectPlatformGroup(nextSvc);
          setActivePlatform(targetPlatform);
        }
        setActiveCategory(getDisplayCategoryName(nextSvc));
        setSearchQuery('');
      }
      if (nextSvc.serviceType === 'Package') {
        setQuantityStr('1');
      } else if (id !== serviceId) {
        setQuantityStr('');
      } else {
        const currentQty = Number(quantityStr);
        if (quantityStr !== '' && (!Number.isFinite(currentQty) || currentQty < nextSvc.min)) {
          setQuantityStr(String(nextSvc.min));
        } else if (quantityStr !== '' && nextSvc.max > 0 && currentQty > nextSvc.max) {
          setQuantityStr(String(nextSvc.max));
        }
      }
    }
    setError('');
  };

  const selectedService = useMemo(
    () =>
      enabledServices.find((s) => s.id === serviceId) ??
      categoryServices[0] ??
      displayedServices[0],
    [enabledServices, serviceId, categoryServices, displayedServices]
  );

  const serviceType = selectedService?.serviceType || 'Default';
  const parsedCommentLines = useMemo(() => parseCustomComments(comments), [comments]);
  const effectiveQuantityInput =
    serviceType === 'Package'
      ? 1
      : serviceType === 'Custom Comments'
        ? parsedCommentLines.length
        : Number(quantityStr) || 0;

  const runs = serviceType === 'Drip-feed' ? Math.max(1, Number(runsStr) || 1) : 1;
  const interval = serviceType === 'Drip-feed' ? Number(intervalStr) || 0 : undefined;

  const effectiveRate = selectedService
    ? resolveEffectiveRate(selectedService.ratePer1000, selectedService.id, customRates, userDiscountPercent)
    : 0;

  const hasCustomRate = Boolean(selectedService && customRates[String(selectedService.id)] !== undefined);
  const hasDiscountBonus = Boolean(selectedService && !hasCustomRate && userDiscountPercent > 0);

  const charge = selectedService
    ? calculateOrderCharge(effectiveRate, effectiveQuantityInput, serviceType, runs)
    : 0;

  const validation = validateOrderInput(selectedService, link, effectiveQuantityInput, userBalance, {
    comments,
    runs,
    interval,
    customRates,
    discountPercent: userDiscountPercent,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService || submitting) return;
    if (siteSettings.maintenanceMode) {
      setError('New order submissions are temporarily paused during maintenance.');
      return;
    }
    if (!validation.valid) {
      setError(validation.error ?? 'Invalid order input.');
      return;
    }
    setError('');
    setSubmitting(true);
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = genKey();
    }
    const res = await placeOrder(selectedService.docId || selectedService.id, link, effectiveQuantityInput, {
      comments: serviceType === 'Custom Comments' ? comments : undefined,
      runs: serviceType === 'Drip-feed' ? runs : undefined,
      interval: serviceType === 'Drip-feed' ? interval : undefined,
      idempotencyKey: idempotencyKeyRef.current,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Unable to place order.');
      return;
    }
    idempotencyKeyRef.current = genKey();
    navigate('/dashboard/orders');
  };

  return (
    <div className="space-y-5">
      {siteSettings.maintenanceMode && (
        <div
          role="alert"
          className="p-4 rounded-[var(--radius)] border border-[var(--border)] flex items-center gap-3 text-xs font-medium"
          style={{ backgroundColor: 'var(--warning-soft)', color: 'var(--warning-text)' }}
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Maintenance mode is currently active. New order submissions are temporarily paused.</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 p-4 sm:p-6 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] space-y-4 min-w-0"
          style={{ boxShadow: 'var(--shadow)' }}
        >
          {/* 1. Compact Platform Icons Grid */}
          <div
            aria-label="Platform icons"
            data-testid="platform-icon-grid"
            className="flex flex-wrap items-center gap-2"
          >
            {platformIconItems.map((item) => {
              const active = activePlatform === item.key && !normalizedQuery;
              return (
                <button
                  key={item.key}
                  type="button"
                  title={item.label}
                  aria-label={item.label}
                  aria-pressed={active}
                  data-testid={`platform-icon-${item.key}`}
                  onClick={() => selectPlatform(item.key)}
                  className={`inline-flex items-center justify-center w-10 h-10 rounded-[calc(var(--radius)-2px)] border transition-all cursor-pointer shrink-0 ${
                    active
                      ? 'border-[var(--primary)] bg-[var(--accent-soft)] ring-2 ring-[var(--primary)]/35 scale-[1.03]'
                      : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--card-hover)]'
                  }`}
                >
                  <BrandIcon name={item.key} className="w-6 h-6" />
                </button>
              );
            })}
          </div>

          {/* 2. Search for a service */}
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                const next = e.target.value;
                setSearchQuery(next);
                setCategoryOpen(false);
                if (next.trim()) {
                  setServiceOpen(true);
                }
              }}
              placeholder="Search for a service"
              aria-label="Search for a service"
              data-testid="service-search-input"
              className="w-full pl-9 pr-9 py-2.5 text-sm rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* 3. Custom Closed Category Dropdown (exact database service.category values) */}
          <div ref={categoryDropdownRef} className="relative z-30">
            <label className="block text-xs font-semibold text-[var(--text)] mb-1.5">
              Category
            </label>
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={categoryOpen}
              data-testid="category-dropdown-trigger"
              onClick={() => {
                setCategoryOpen((o) => !o);
                setServiceOpen(false);
              }}
              className="w-full px-3 py-2.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--card-hover)] flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
            >
              {activeCategoryOption ? (
                <span className="inline-flex items-center gap-2.5 min-w-0 flex-1">
                  <BrandIcon name={activeCategoryOption.iconKey} className="w-5 h-5" />
                  <span className="text-sm font-medium text-[var(--text)] leading-snug whitespace-normal break-words">
                    {activeCategoryOption.name}
                  </span>
                </span>
              ) : (
                <span className="text-sm text-[var(--text-muted)]">No categories available</span>
              )}
              <ChevronDown
                className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
                  categoryOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {categoryOpen && (
              <div
                ref={categoryListRef}
                role="listbox"
                aria-label="Category list"
                data-testid="category-dropdown-list"
                onScroll={(e) => {
                  categoryScrollByPlatformRef.current[activePlatform] = e.currentTarget.scrollTop;
                }}
                className="absolute left-0 right-0 mt-1.5 max-h-72 overflow-y-auto overscroll-contain rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] py-1 divide-y divide-[var(--border)]/50"
                style={{ boxShadow: 'var(--shadow-lg)' }}
              >
                {categoryOptions.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[var(--text-muted)]">
                    No categories found for this platform.
                  </div>
                ) : (
                  categoryOptions.map((opt) => {
                    const active = effectiveCategoryName === opt.name;
                    return (
                      <button
                        key={opt.name}
                        type="button"
                        role="option"
                        aria-selected={active}
                        data-testid="category-dropdown-option"
                        onClick={() => selectCategory(opt.name)}
                        className={`w-full px-3 py-2.5 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--accent-soft)] text-[var(--primary)] font-semibold'
                            : 'text-[var(--text)] hover:bg-[var(--card-hover)]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5 min-w-0 flex-1">
                          <BrandIcon name={opt.iconKey} className="w-5 h-5" />
                          <span className="text-sm leading-snug whitespace-normal break-words">
                            {opt.name}
                          </span>
                        </span>
                        {active && <Check className="w-4 h-4 text-[var(--primary)] shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* 4. Custom Closed Service Dropdown */}
          <div ref={serviceDropdownRef} className="relative z-20">
            <label className="block text-xs font-semibold text-[var(--text)] mb-1.5">
              Service
            </label>
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={serviceOpen}
              data-testid="service-dropdown-trigger"
              onClick={() => {
                setServiceOpen((o) => !o);
                setCategoryOpen(false);
              }}
              className="w-full px-3 py-2.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--card-hover)] flex items-start justify-between gap-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
            >
              {selectedService ? (
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <span className="inline-flex items-center px-1.5 py-0.5 mt-0.5 rounded bg-red-600 text-white font-mono text-[11px] font-bold leading-none shrink-0 tabular-nums">
                    {selectedService.id}
                  </span>
                  <div className="min-w-0 flex-1 text-xs sm:text-sm leading-snug whitespace-normal break-words text-[var(--text)]">
                    <span className="font-medium">{selectedService.name}</span>
                    <span> — </span>
                    <span
                      data-testid="service-price-badge"
                      className="font-normal tabular-nums"
                    >
                      {formatRateBadge(effectiveRate, serviceType)}
                    </span>
                  </div>
                </div>
              ) : (
                <span className="text-sm text-[var(--text-muted)]">No services available</span>
              )}
              <ChevronDown
                className={`w-4 h-4 mt-1 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
                  serviceOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {serviceOpen && (
              <div
                ref={serviceListRef}
                role="listbox"
                aria-label="Service list"
                data-testid="service-dropdown-list"
                onScroll={(e) => {
                  serviceScrollByCategoryRef.current[serviceScrollKey] = e.currentTarget.scrollTop;
                }}
                className="absolute left-0 right-0 mt-1.5 max-h-80 overflow-y-auto overscroll-contain rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] py-1 divide-y divide-[var(--border)]"
                style={{ boxShadow: 'var(--shadow-lg)' }}
              >
                {displayedServices.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[var(--text-muted)]">
                    No matching services found.
                  </div>
                ) : (
                  displayedServices.map((s) => {
                    const active = s.id === selectedService?.id;
                    const userRate = resolveEffectiveRate(
                      s.ratePer1000,
                      s.id,
                      customRates,
                      userDiscountPercent
                    );
                    return (
                      <button
                        key={s.docId || s.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        data-testid={`service-option-${s.id}`}
                        onClick={() => selectService(s.id)}
                        className={`w-full px-3 py-2.5 flex items-start justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--accent-soft)] text-[var(--text)]'
                            : 'text-[var(--text)] hover:bg-[var(--card-hover)]'
                        }`}
                      >
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <span className="inline-flex items-center px-1.5 py-0.5 mt-0.5 rounded bg-red-600 text-white font-mono text-[11px] font-bold leading-none shrink-0 tabular-nums">
                            {s.id}
                          </span>
                          <div className="min-w-0 flex-1 text-xs sm:text-sm leading-snug whitespace-normal break-words text-[var(--text)]">
                            <span className="font-medium">{s.name}</span>
                            <span> — </span>
                            <span className="font-normal tabular-nums">
                              {formatRateBadge(userRate, s.serviceType)}
                            </span>
                          </div>
                        </div>
                        {active && <Check className="w-4 h-4 mt-1 text-[var(--primary)] shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* 5a. Link */}
          <div>
            <label htmlFor="order-link" className="block text-xs font-semibold text-[var(--text)] mb-1.5">
              Link
            </label>
            <input
              id="order-link"
              type="text"
              value={link}
              onChange={(e) => {
                setLink(e.target.value);
                setError('');
              }}
              placeholder={getLinkPlaceholderForService(selectedService)}
              required
              className="w-full px-3 py-2.5 text-sm rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            />
            {isManualFulfillmentService(selectedService) && (
              <p
                data-testid="manual-whatsapp-note"
                className="mt-1.5 text-xs text-[var(--text-muted)]"
              >
                Your order is delivered through WhatsApp.
              </p>
            )}
          </div>

          {/* 5b. Average Time */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text)] mb-1.5">
              Average Time
            </label>
            <div className="w-full px-3 py-2.5 text-sm rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--primary)] shrink-0" />
              <span className="font-medium">
                {formatAvgTimeWithUnit(selectedService?.avgTime) || 'Not specified'}
              </span>
            </div>
          </div>

          {/* 5c. Quantity (with Min / Max) */}
          {serviceType === 'Custom Comments' ? (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="order-comments" className="text-xs font-semibold text-[var(--text)]">
                  Quantity / Comments (1 per line)
                </label>
                <span className="text-xs font-mono text-[var(--primary)] tabular-nums">
                  {parsedCommentLines.length} lines
                </span>
              </div>
              <textarea
                id="order-comments"
                rows={4}
                value={comments}
                onChange={(e) => {
                  setComments(e.target.value);
                  setError('');
                }}
                placeholder={'Great post!\nLove the editing here.\nFollowing for more updates!'}
                required
                className="w-full px-3 py-2.5 text-sm rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
              />
              {selectedService && (
                <p className="mt-1 text-xs font-mono text-[var(--text-muted)] tabular-nums">
                  Min: {selectedService.min.toLocaleString()} - Max: {selectedService.max.toLocaleString()}
                </p>
              )}
            </div>
          ) : serviceType === 'Package' ? (
            <div className="p-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-muted)]">
              <strong className="text-[var(--text)]">Fixed Package Service:</strong> Quantity locked to 1 package at{' '}
              <span className="font-mono font-semibold text-[var(--primary)]">
                {formatPrice(effectiveRate, effectiveRate > 0 && effectiveRate < 0.05 ? 4 : 2)}
              </span>
              .
            </div>
          ) : (
            <div>
              <label htmlFor="order-qty" className="block text-xs font-semibold text-[var(--text)] mb-1.5">
                Quantity {serviceType === 'Drip-feed' ? '(per run)' : ''}
              </label>
              <input
                id="order-qty"
                type="number"
                min={selectedService?.min ?? 1}
                max={selectedService?.max ?? 1000000}
                value={quantityStr}
                placeholder="0"
                onChange={(e) => {
                  setQuantityStr(e.target.value);
                  setError('');
                }}
                required
                className="w-full px-3 py-2.5 text-sm font-mono tabular-nums rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
              />
              {selectedService && (
                <p className="mt-1 text-xs font-mono text-[var(--text-muted)] tabular-nums">
                  Min: {selectedService.min.toLocaleString()} - Max: {selectedService.max.toLocaleString()}
                </p>
              )}
            </div>
          )}

          {serviceType === 'Drip-feed' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
              <div>
                <label htmlFor="order-runs" className="block text-xs font-semibold text-[var(--text)] mb-1.5">
                  Drip-Feed Runs (2–200)
                </label>
                <input
                  id="order-runs"
                  type="number"
                  min={2}
                  max={200}
                  value={runsStr}
                  onChange={(e) => setRunsStr(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] text-[var(--text)]"
                />
              </div>
              <div>
                <label htmlFor="order-interval" className="block text-xs font-semibold text-[var(--text)] mb-1.5">
                  Interval (minutes, 5–10080)
                </label>
                <input
                  id="order-interval"
                  type="number"
                  min={5}
                  max={10080}
                  value={intervalStr}
                  onChange={(e) => setIntervalStr(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] text-[var(--text)]"
                />
              </div>
              <div className="sm:col-span-2 text-xs text-[var(--text-muted)]">
                Total quantity:{' '}
                <strong className="font-mono text-[var(--text)]">
                  {(effectiveQuantityInput * runs).toLocaleString()}
                </strong>{' '}
                across {runs} runs every {interval} minutes.
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-[var(--radius)] text-xs font-medium"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger-text)' }}
            >
              {error}
            </div>
          )}

          {/* 5d. Charge */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text)] mb-1.5">
              Charge
            </label>
            <div className="px-3 py-2.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-2">
              <span
                data-testid="order-charge-total"
                className="text-sm font-mono font-medium text-[var(--text)] tabular-nums break-all"
              >
                {formatPrice(charge, charge > 0 && charge < 0.05 ? 4 : 2)}
              </span>
              <span className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                Balance: <span className="text-[var(--text)]">{formatPrice(userBalance, 2)}</span>
              </span>
            </div>
          </div>

          {/* 5e. Submit */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Link
              to="/dashboard/add-funds"
              className="text-xs font-semibold text-[var(--primary)] hover:underline"
            >
              Need more balance? Add Funds →
            </Link>
            <button
              type="submit"
              disabled={submitting || siteSettings.maintenanceMode || !selectedService}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-[var(--radius)] transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-50 w-full sm:w-auto"
              style={{ background: 'var(--gradient)', color: 'var(--gradient-fg)' }}
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submitting ? 'Submitting...' : 'Submit'}</span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </form>

        {/* Full Service Details Panel */}
        <div className="lg:col-span-5 space-y-4 min-w-0">
          {selectedService && (
            <div
              data-testid="selected-service-details"
              className="p-4 sm:p-6 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] space-y-4"
              style={{ boxShadow: 'var(--shadow)' }}
            >
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary)]">
                  <PlatformIcon platform={selectedService.category} className="w-4 h-4" />
                  <span className="truncate">
                    {selectedService.category} · {serviceType}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="inline-flex items-center px-1.5 py-0.5 mt-0.5 rounded bg-red-600 text-white font-mono text-[11px] font-bold leading-none shrink-0 tabular-nums">
                    {selectedService.id}
                  </span>
                  <h3 className="text-sm sm:text-base font-semibold text-[var(--text)] leading-snug break-words">
                    {selectedService.name}
                  </h3>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed break-words whitespace-pre-line">
                {selectedService.description || 'Standard fulfillment service.'}
              </p>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="p-3 rounded-[calc(var(--radius)-2px)] border border-[var(--border)] bg-[var(--surface)] min-w-0">
                  <span className="text-xs text-[var(--text-muted)] block">
                    {hasCustomRate
                      ? 'Your Custom Rate'
                      : hasDiscountBonus
                        ? `Rate (${userDiscountPercent}% Bonus Off)`
                        : serviceType === 'Package'
                          ? 'Package Price'
                          : 'Rate per 1,000'}
                  </span>
                  <span className="text-base sm:text-lg font-mono font-bold text-[var(--primary)] tabular-nums">
                    {formatPrice(effectiveRate, effectiveRate > 0 && effectiveRate < 0.05 ? 4 : 2)}
                  </span>
                </div>
                <div className="p-3 rounded-[calc(var(--radius)-2px)] border border-[var(--border)] bg-[var(--surface)] min-w-0">
                  <span className="text-xs text-[var(--text-muted)] block">Average Time</span>
                  <span className="text-sm font-semibold text-[var(--text)] inline-flex items-center gap-1.5 mt-1">
                    <Clock className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                    <span className="truncate">
                      {formatAvgTimeWithUnit(selectedService.avgTime) || 'Not specified'}
                    </span>
                  </span>
                </div>
                <div className="p-3 rounded-[calc(var(--radius)-2px)] border border-[var(--border)] bg-[var(--surface)] min-w-0">
                  <span className="text-xs text-[var(--text-muted)] block">Min</span>
                  <span className="text-sm font-mono font-semibold text-[var(--text)] tabular-nums">
                    {selectedService.min.toLocaleString()}
                  </span>
                </div>
                <div className="p-3 rounded-[calc(var(--radius)-2px)] border border-[var(--border)] bg-[var(--surface)] min-w-0">
                  <span className="text-xs text-[var(--text-muted)] block">Max</span>
                  <span className="text-sm font-mono font-semibold text-[var(--text)] tabular-nums">
                    {selectedService.max.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--border)] space-y-2 text-xs text-[var(--text-muted)]">
                <div className="flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                  <span>
                    {selectedService.refill
                      ? 'Refill supported (see service details above)'
                      : 'No refill coverage on this package'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--success-text)' }} />
                  <span>Automatic refund if target becomes unreachable</span>
                </div>
                <div className="flex items-center gap-2">
                  {validation.valid ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--success-text)' }} />
                  ) : (
                    <Info className="w-3.5 h-3.5 shrink-0 text-[var(--primary)]" />
                  )}
                  <span className="break-words">
                    {validation.valid
                      ? `Ready to submit (${formatPrice(charge, charge > 0 && charge < 0.05 ? 4 : 2)})`
                      : validation.error || 'Enter target link and valid quantity to submit'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile-only inline WhatsApp Support button below the form so it never covers boxes, price, or Submit */}
      <div className="sm:hidden pt-1 pb-2">
        <a
          href={buildWhatsAppHref(
            siteSettings.whatsappNumber || '+92 341 7444212',
            `Hi ${siteSettings.siteName || 'GhouriSmm'} Support, I need assistance with my order.`
          )}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Chat on WhatsApp (${siteSettings.whatsappNumber || '+92 341 7444212'})`}
          className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-[var(--radius)] font-semibold text-sm text-white border border-black/10"
          style={{
            backgroundColor: '#16A34A',
            boxShadow: 'var(--shadow)',
          }}
        >
          <WhatsAppIcon className="w-4 h-4 shrink-0" />
          <span>WhatsApp Support</span>
        </a>
      </div>
    </div>
  );
}
