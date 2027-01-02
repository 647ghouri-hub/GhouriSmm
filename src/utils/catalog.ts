import type { SmmService } from '../types/smm.ts';

export type CatalogGroupKey =
  | 'premium'
  | 'new_updated'
  | 'facebook'
  | 'instagram'
  | 'tiktok'
  | 'youtube'
  | 'telegram'
  | 'whatsapp'
  | 'other';

export type CatalogFilterKey = 'all' | 'free' | 'premium_vpn' | 'subscriptions' | CatalogGroupKey;

export interface CatalogGroupMeta {
  key: CatalogGroupKey;
  label: string;
  shortLabel: string;
}

export const CATALOG_GROUPS: CatalogGroupMeta[] = [
  { key: 'tiktok', label: 'TikTok', shortLabel: 'TikTok' },
  { key: 'instagram', label: 'Instagram', shortLabel: 'Instagram' },
  { key: 'facebook', label: 'Facebook', shortLabel: 'Facebook' },
  { key: 'youtube', label: 'YouTube', shortLabel: 'YouTube' },
  { key: 'telegram', label: 'Telegram', shortLabel: 'Telegram' },
  { key: 'whatsapp', label: 'WhatsApp', shortLabel: 'WhatsApp' },
  { key: 'premium', label: 'Premium Services', shortLabel: 'Premium' },
  { key: 'new_updated', label: 'New/Updated Services', shortLabel: 'New/Updated' },
  { key: 'other', label: 'Other Services', shortLabel: 'Other' },
];

export const MAIN_ICON_FILTERS: Array<{ key: CatalogFilterKey; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'free', label: 'Free' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'telegram', label: 'Telegram' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'premium', label: 'Premium' },
];

const CHEAPEST_REGEX = /^[\s\p{Extended_Pictographic}\p{Symbol}\p{Punctuation}]*(cheapest|cheap)\s*(services?|smm|panel)?[\s\p{Extended_Pictographic}\p{Symbol}\p{Punctuation}]*$/iu;
const BEST_REGEX = /^[\s\p{Extended_Pictographic}\p{Symbol}\p{Punctuation}]*(best|top\s*rated|most\s*popular|recommended)\s*(services?|sellers?)?[\s\p{Extended_Pictographic}\p{Symbol}\p{Punctuation}]*$/iu;
const PREMIUM_VPN_REGEX = /\b(premium\s*vpn|vpn|nord\s*vpn|express\s*vpn|surfshark|proton\s*vpn|cyberghost)\b/i;
const PREMIUM_REGEX = /\b(premium|vip|exclusive|elite|featured|signature)\b/i;
const SUBSCRIPTIONS_REGEX = /\b(subscriptions?|subscription\s*plans?|netflix|disney\+?|prime\s*video|hbo\s*max|chatgpt\s*plus|canva\s*pro|capcut\s*pro|adobe\s*creative|streaming\s*accounts?)\b/i;
const NEW_UPDATED_REGEX = /\b(new|updated|update|latest|fresh|recently\s*added|just\s*added)\b/i;
const FREE_SERVICE_CAT_REGEX = /\b(100\s*free\s*views|free\s*(services?|views?|likes?|followers?|subscribers?|members?|plays?|shares?|comments?|reactions?|trial))\b/i;
const SPOTIFY_REGEX = /\bspotify\b/i;
const EXACT_TOP_PREMIUM_CAT_REGEX =
  /^[\s\p{Extended_Pictographic}\p{Symbol}\p{Punctuation}]*(premium|vip)\s*(services?|packages?|accounts?|bundle)?[\s\p{Extended_Pictographic}\p{Symbol}\p{Punctuation}]*$/iu;

export const PINNED_TOP_SERVICE_IDS = new Set<number>([8198, 8199]);
export const REMOVED_FREE_SERVICE_IDS = new Set<number>([7710, 8197]);

export function isRemovedFreeService(
  service: Pick<SmmService, 'category' | 'name'> & { id?: number }
): boolean {
  if (service.id !== undefined && REMOVED_FREE_SERVICE_IDS.has(Number(service.id))) {
    return true;
  }
  return isFreeService(service) && detectPlatformGroup(service) === 'tiktok';
}

export function isManualCatalogService(
  service: Pick<SmmService, 'isManual' | 'providerId'>
): boolean {
  return Boolean(service.isManual) || String(service.providerId || '').trim().toLowerCase() === 'manual';
}

export function isFreeService(
  service: Pick<SmmService, 'category' | 'name'> & { id?: number }
): boolean {
  if (service.id !== undefined && PINNED_TOP_SERVICE_IDS.has(Number(service.id))) {
    return true;
  }
  const category = String(service.category || '').trim();
  const name = String(service.name || '').trim();
  if (SPOTIFY_REGEX.test(category) || SPOTIFY_REGEX.test(name)) {
    return false;
  }
  return FREE_SERVICE_CAT_REGEX.test(category) || /\b100\s*free\s*views\b/i.test(name);
}

export function getTopPriorityRank(
  service: Pick<SmmService, 'category' | 'name' | 'isManual' | 'providerId'> & { id?: number }
): number {
  if (isFreeService(service)) {
    return -1;
  }
  const category = String(service.category || '').trim();
  const name = String(service.name || '').trim();
  const isManual = isManualCatalogService(service);
  const isSpotifyPremium =
    /\bspotify\s+premium\b/i.test(category) || /\bspotify\s+premium\b/i.test(name);
  const isExactTopPremiumCat = EXACT_TOP_PREMIUM_CAT_REGEX.test(category);
  if (isExactTopPremiumCat && isManual) return 0;
  if (PREMIUM_VPN_REGEX.test(category)) return 1;
  if (PREMIUM_REGEX.test(category) && !isSpotifyPremium && isManual) return 0;
  if (PREMIUM_VPN_REGEX.test(name)) return 1;
  if (PREMIUM_REGEX.test(name) && !isSpotifyPremium && isManual) return 0;
  if (CHEAPEST_REGEX.test(category)) return 100;
  if (BEST_REGEX.test(category)) return 101;
  if (SUBSCRIPTIONS_REGEX.test(category)) return 104;
  if (SUBSCRIPTIONS_REGEX.test(name)) return 104;
  return 2;
}

export function isPremiumVpnService(service: Pick<SmmService, 'category' | 'name'>): boolean {
  const haystack = `${service.category || ''} ${service.name || ''}`;
  return PREMIUM_VPN_REGEX.test(haystack);
}

export function isSubscriptionService(service: Pick<SmmService, 'category' | 'name'>): boolean {
  const haystack = `${service.category || ''} ${service.name || ''}`;
  return SUBSCRIPTIONS_REGEX.test(haystack);
}

export function isPremiumService(
  service: Pick<SmmService, 'category' | 'name' | 'isManual' | 'providerId'> & { id?: number }
): boolean {
  if (!isManualCatalogService(service)) return false;
  if (isFreeService(service) || isPremiumVpnService(service) || isSubscriptionService(service)) {
    return false;
  }
  const category = String(service.category || '').trim();
  const name = String(service.name || '').trim();
  const isSpotifyPremium =
    /\bspotify\s+premium\b/i.test(category) || /\bspotify\s+premium\b/i.test(name);
  return (
    EXACT_TOP_PREMIUM_CAT_REGEX.test(category) ||
    (!isSpotifyPremium && (PREMIUM_REGEX.test(category) || PREMIUM_REGEX.test(name)))
  );
}

export function isNewOrUpdatedService(
  service: Pick<SmmService, 'category' | 'name' | 'priceChanged'>
): boolean {
  if (service.priceChanged) return true;
  const haystack = `${service.category || ''} ${service.name || ''}`;
  return NEW_UPDATED_REGEX.test(haystack);
}

export function detectPlatformGroup(
  service: Pick<SmmService, 'category' | 'name'>
): 'facebook' | 'instagram' | 'tiktok' | 'youtube' | 'telegram' | 'whatsapp' | 'other' {
  const matchText = (text: string) => {
    const t = text.toLowerCase();
    if (/\b(facebook|fb)\b/.test(t) || t.includes('facebook')) return 'facebook' as const;
    if (/\b(instagram|insta|ig)\b/.test(t) || t.includes('instagram')) return 'instagram' as const;
    if (/\b(tiktok|tik\s*tok)\b/.test(t) || t.includes('tiktok')) return 'tiktok' as const;
    if (/\b(youtube|yt)\b/.test(t) || t.includes('youtube')) return 'youtube' as const;
    if (/\b(telegram|tg)\b/.test(t) || t.includes('telegram')) return 'telegram' as const;
    if (/\b(whatsapp|whats\s*app)\b/.test(t) || t.includes('whatsapp')) return 'whatsapp' as const;
    return null;
  };

  // Prioritize explicit category name first, then fall back to service title
  return matchText(service.category || '') ?? matchText(service.name || '') ?? 'other';
}

const YOUTUBE_SUBS_REGEX = /\b(subscribers?|subs?)\b/i;
const YOUTUBE_WATCH_TIME_REGEX = /\b(watch\s*time|watch\s*hours?|4000\s*hours?|monetiz\w*\s*hours?|hours?\s*watch)\b/i;
const FOLLOWERS_REGEX = /\b(followers?|members?|subscribers?|page\s*follow\w*|channel\s*members?|group\s*members?)\b/i;
const LIKES_REGEX = /\b(likes?|hearts?|thumbs?\s*up|page\s*likes?|post\s*likes?)\b/i;
const VIEWS_REGEX = /\b(views?|impressions?|reach|plays?|video\s*views?|reel\s*views?|story\s*views?)\b/i;
const COMMENTS_REGEX = /\b(comments?|repl(?:y|ies))\b/i;
const SHARES_REPOSTS_REGEX = /\b(shares?|reposts?|retweets?|forwards?)\b/i;
const SAVES_REACTIONS_REGEX = /\b(saves?|saved|bookmarks?|reactions?|emoji\s*reactions?|favorites?|favourites?)\b/i;

function normalizeCatalogText(value: string | undefined): string {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const INSTAGRAM_LIKES_CATEGORY = 'Instagram Likes';
export const INSTAGRAM_TARGETED_CATEGORY = 'Instagram Targeted Country Followers';
export const INSTAGRAM_TARGETED_LIKES_CATEGORY = 'Instagram Targeted Country Likes';
export const TIKTOK_PAK_SPONSOR_FOLLOWERS_CATEGORY = 'PAK REAL SPONSOR 🇵🇰 TikTok Followers';
export const TIKTOK_PAK_SPONSOR_LIKES_CATEGORY = 'PAK REAL SPONSOR 🇵🇰 TikTok Likes';
export const TIKTOK_PAK_SPONSOR_VIEWS_CATEGORY = 'PAK REAL SPONSOR 🇵🇰 TikTok Views';

const TIKTOK_REAL_SPONSOR_REGEX =
  /\b(real\s*spons[eo]r(?:ed)?|spons[eo]r(?:ed)?\s*ads?|spons[eo]r(?:ed)?)\b/i;

const TARGETED_COUNTRY_REGEX =
  /\b(targeted|country\s*target\w*|pakistan|pakistani|pak\b|bangladesh|bengali|arab|arabic|arabia|saudi|uae|dubai|usa|u\.s\.a\.?|united\s*states|american|uk|united\s*kingdom|british|india|indian|brazil|brazilian|turkey|turkish|russia|russian|europe|european|germany|german|france|french|italy|italian|spain|spanish|canada|canadian|nigeria|nigerian|indonesia|indonesian|philippines|egypt|egyptian|iran|iranian|iraq|morocco|korea|korean|japan|japanese|australia|mexic\w*|vietnam|thailand|malaysia|africa|african|asia|asian|latin)\b/i;

const MERGED_COMMENTS_LABEL: Record<
  'facebook' | 'instagram' | 'tiktok' | 'youtube' | 'telegram' | 'whatsapp' | 'other',
  string
> = {
  tiktok: 'TikTok Comments',
  instagram: 'Instagram Comments',
  facebook: 'Facebook Comments',
  youtube: 'YouTube Comments',
  telegram: 'Telegram Comments',
  whatsapp: 'WhatsApp Comments',
  other: 'Comments',
};

export function isInstagramTargetedService(
  service: Pick<SmmService, 'category' | 'name' | 'isManual' | 'providerId'> & { id?: number }
): boolean {
  if (
    isFreeService(service) ||
    isPremiumService(service) ||
    isPremiumVpnService(service) ||
    isSubscriptionService(service)
  ) {
    return false;
  }
  if (detectPlatformGroup(service) !== 'instagram') return false;
  const cat = normalizeCatalogText(service.category);
  const name = normalizeCatalogText(service.name);
  if (COMMENTS_REGEX.test(cat)) return false;
  return TARGETED_COUNTRY_REGEX.test(cat) || /\btargeted\b/i.test(name);
}

function isInstagramTargetedFollowerService(
  service: Pick<SmmService, 'category' | 'name'>
): boolean {
  const cat = normalizeCatalogText(service.category);
  const name = normalizeCatalogText(service.name);
  if (LIKES_REGEX.test(cat) || VIEWS_REGEX.test(cat) || SHARES_REPOSTS_REGEX.test(cat) || SAVES_REACTIONS_REGEX.test(cat)) {
    return false;
  }
  if (FOLLOWERS_REGEX.test(cat)) return true;
  if (LIKES_REGEX.test(name) || VIEWS_REGEX.test(name) || SHARES_REPOSTS_REGEX.test(name) || SAVES_REACTIONS_REGEX.test(name)) {
    return false;
  }
  return FOLLOWERS_REGEX.test(name);
}

function getTikTokPakSponsorCategory(
  service: Pick<SmmService, 'category' | 'name'>
): string | null {
  if (detectPlatformGroup(service) !== 'tiktok') return null;
  const cat = normalizeCatalogText(service.category);
  const name = normalizeCatalogText(service.name);
  if (COMMENTS_REGEX.test(cat)) return null;
  if (!TIKTOK_REAL_SPONSOR_REGEX.test(cat) && !TIKTOK_REAL_SPONSOR_REGEX.test(name)) {
    return null;
  }
  if (FOLLOWERS_REGEX.test(cat)) return TIKTOK_PAK_SPONSOR_FOLLOWERS_CATEGORY;
  if (LIKES_REGEX.test(cat)) return TIKTOK_PAK_SPONSOR_LIKES_CATEGORY;
  if (VIEWS_REGEX.test(cat)) return TIKTOK_PAK_SPONSOR_VIEWS_CATEGORY;
  if (FOLLOWERS_REGEX.test(name)) return TIKTOK_PAK_SPONSOR_FOLLOWERS_CATEGORY;
  if (LIKES_REGEX.test(name)) return TIKTOK_PAK_SPONSOR_LIKES_CATEGORY;
  if (VIEWS_REGEX.test(name)) return TIKTOK_PAK_SPONSOR_VIEWS_CATEGORY;
  return null;
}

export function getDisplayCategoryName(
  service: Pick<SmmService, 'category' | 'name' | 'isManual' | 'providerId'> & { id?: number }
): string {
  const rawCat = String(service.category || '').trim();
  if (!rawCat) return '';
  if (
    isFreeService(service) ||
    isPremiumService(service) ||
    isPremiumVpnService(service) ||
    isSubscriptionService(service)
  ) {
    return rawCat;
  }
  const normCat = normalizeCatalogText(rawCat);
  const normName = normalizeCatalogText(service.name);
  const platform = detectPlatformGroup(service);

  if (COMMENTS_REGEX.test(normCat)) {
    return MERGED_COMMENTS_LABEL[platform];
  }

  if (platform === 'tiktok') {
    const sponsorCat = getTikTokPakSponsorCategory(service);
    if (sponsorCat) return sponsorCat;
  }

  if (isInstagramTargetedService(service)) {
    return isInstagramTargetedFollowerService(service)
      ? INSTAGRAM_TARGETED_CATEGORY
      : INSTAGRAM_TARGETED_LIKES_CATEGORY;
  }

  if (
    platform === 'instagram' &&
    (LIKES_REGEX.test(normCat) ||
      (!FOLLOWERS_REGEX.test(normCat) &&
        !VIEWS_REGEX.test(normCat) &&
        !SHARES_REPOSTS_REGEX.test(normCat) &&
        !SAVES_REACTIONS_REGEX.test(normCat) &&
        LIKES_REGEX.test(normName)))
  ) {
    return INSTAGRAM_LIKES_CATEGORY;
  }

  return rawCat;
}

export function getServiceTypeSortRank(
  service: Pick<SmmService, 'category' | 'name'>
): number {
  const platform = detectPlatformGroup(service);
  const rawCat = String(service.category || '').trim();
  const category = normalizeCatalogText(rawCat);
  const name = normalizeCatalogText(service.name);

  if (platform === 'instagram') {
    if (rawCat === INSTAGRAM_TARGETED_CATEGORY) return 6;
    if (rawCat === INSTAGRAM_TARGETED_LIKES_CATEGORY) return 7;
    if (
      !COMMENTS_REGEX.test(category) &&
      (TARGETED_COUNTRY_REGEX.test(category) || /\btargeted\b/i.test(name))
    ) {
      return isInstagramTargetedFollowerService(service) ? 6 : 7;
    }
  }

  const matchYoutube = (text: string): number | null => {
    if (!text) return null;
    if (YOUTUBE_SUBS_REGEX.test(text)) return 0;
    if (YOUTUBE_WATCH_TIME_REGEX.test(text)) return 1;
    if (LIKES_REGEX.test(text)) return 2;
    if (VIEWS_REGEX.test(text)) return 3;
    if (COMMENTS_REGEX.test(text)) return 4;
    if (SHARES_REPOSTS_REGEX.test(text)) return 5;
    if (SAVES_REACTIONS_REGEX.test(text)) return 6;
    return null;
  };

  const matchStandard = (text: string): number | null => {
    if (!text) return null;
    if (FOLLOWERS_REGEX.test(text)) return 0;
    if (LIKES_REGEX.test(text)) return 1;
    if (VIEWS_REGEX.test(text)) return 2;
    if (COMMENTS_REGEX.test(text)) return 3;
    if (SHARES_REPOSTS_REGEX.test(text)) return 4;
    if (SAVES_REACTIONS_REGEX.test(text)) return 5;
    return null;
  };

  if (platform === 'youtube') {
    return matchYoutube(category) ?? matchYoutube(name) ?? 7;
  }
  return matchStandard(category) ?? matchStandard(name) ?? 7;
}

export function getPrimaryCatalogGroup(
  service: Pick<SmmService, 'category' | 'name' | 'priceChanged' | 'isManual' | 'providerId'> & { id?: number }
): CatalogGroupKey {
  if (isPremiumService(service)) return 'premium';
  if (isNewOrUpdatedService(service)) return 'new_updated';
  return detectPlatformGroup(service);
}

export function serviceMatchesFilter(
  service: Pick<SmmService, 'category' | 'name' | 'priceChanged' | 'isManual' | 'providerId'> & { id?: number },
  filter: CatalogFilterKey
): boolean {
  if (filter === 'all') return true;
  if (filter === 'free') return isFreeService(service);
  if (filter === 'premium_vpn') return isPremiumVpnService(service);
  if (filter === 'subscriptions') return isSubscriptionService(service);
  if (filter === 'premium') return isPremiumService(service);
  if (filter === 'new_updated') return isNewOrUpdatedService(service);
  if (filter === 'other') return getPrimaryCatalogGroup(service) === 'other';
  return detectPlatformGroup(service) === filter;
}

export interface GroupedCatalogSection {
  key: CatalogGroupKey;
  label: string;
  services: SmmService[];
}

export function compareCatalogServices(a: SmmService, b: SmmService): number {
  const ra = getTopPriorityRank(a);
  const rb = getTopPriorityRank(b);
  if (ra !== rb) return ra - rb;

  if (ra === 2) {
    const ga = GROUP_RANK.get(detectPlatformGroup(a)) ?? CATALOG_GROUPS.length;
    const gb = GROUP_RANK.get(detectPlatformGroup(b)) ?? CATALOG_GROUPS.length;
    if (ga !== gb) return ga - gb;

    const ta = getServiceTypeSortRank(a);
    const tb = getServiceTypeSortRank(b);
    if (ta !== tb) return ta - tb;

    if ((ta === 6 || ta === 7) && detectPlatformGroup(a) === 'instagram') {
      const aUsa = /\b(usa|u\.s\.a\.?|united\s*states|american)\b/i.test(
        normalizeCatalogText(`${a.category} ${a.name}`)
      )
        ? 0
        : 1;
      const bUsa = /\b(usa|u\.s\.a\.?|united\s*states|american)\b/i.test(
        normalizeCatalogText(`${b.category} ${b.name}`)
      )
        ? 0
        : 1;
      if (aUsa !== bUsa) return aUsa - bUsa;
    }
  }

  const sa = a.sortOrder ?? 0;
  const sb = b.sortOrder ?? 0;
  if (sa !== sb && (sa !== 0 || sb !== 0)) return sa - sb;
  return a.id - b.id;
}

export function buildCatalogSections(
  services: SmmService[],
  filter: CatalogFilterKey = 'all'
): GroupedCatalogSection[] {
  const sortItems = (list: SmmService[]) => [...list].sort(compareCatalogServices);

  if (filter !== 'all') {
    const matched = sortItems(services.filter((s) => serviceMatchesFilter(s, filter)));
    if (matched.length === 0) return [];
    if (filter === 'free') {
      return [{ key: 'premium', label: 'Free Services', services: matched }];
    }
    if (filter === 'premium_vpn') {
      return [{ key: 'premium', label: 'Premium VPNs', services: matched }];
    }
    if (filter === 'subscriptions') {
      return [{ key: 'premium', label: 'Subscriptions', services: matched }];
    }
    const meta = CATALOG_GROUPS.find((g) => g.key === filter);
    if (!meta) return [];
    return [{ key: meta.key, label: meta.label, services: matched }];
  }

  const buckets = new Map<CatalogGroupKey, SmmService[]>();
  for (const g of CATALOG_GROUPS) {
    buckets.set(g.key, []);
  }
  for (const svc of services) {
    const key = getPrimaryCatalogGroup(svc);
    buckets.get(key)?.push(svc);
  }

  const sections: GroupedCatalogSection[] = [];
  for (const g of CATALOG_GROUPS) {
    const items = buckets.get(g.key) ?? [];
    if (items.length > 0) {
      sections.push({
        key: g.key,
        label: g.label,
        services: sortItems(items),
      });
    }
  }
  return sections;
}

export interface RealCategoryOption {
  name: string;
  iconKey: CatalogFilterKey;
  isPremium: boolean;
  topRank: number;
  count: number;
  firstSortOrder: number;
}

const GROUP_RANK = new Map<CatalogGroupKey, number>(
  CATALOG_GROUPS.map((g, idx) => [g.key, idx])
);

const SOCIAL_PLATFORM_FILTERS = new Set<CatalogFilterKey>([
  'facebook',
  'instagram',
  'tiktok',
  'youtube',
  'telegram',
  'whatsapp',
]);

function sortServicesByOrder(list: SmmService[]): SmmService[] {
  return [...list].sort(compareCatalogServices);
}

export function buildRealCategoryOptions(
  services: SmmService[],
  platformFilter: CatalogFilterKey = 'all'
): RealCategoryOption[] {
  const matched = services.filter((s) => serviceMatchesFilter(s, platformFilter));
  const buckets = new Map<string, SmmService[]>();

  for (const svc of matched) {
    const rawCat = getDisplayCategoryName(svc);
    if (!rawCat) continue;
    const list = buckets.get(rawCat);
    if (list) {
      list.push(svc);
    } else {
      buckets.set(rawCat, [svc]);
    }
  }

  const options: RealCategoryOption[] = [];
  const serviceTypeRankByCat = new Map<string, number>();

  for (const [name, list] of buckets.entries()) {
    const sorted = sortServicesByOrder(list);
    const firstSvc = sorted[0];
    const firstSortOrder = firstSvc?.sortOrder && firstSvc.sortOrder > 0 ? firstSvc.sortOrder : Number.MAX_SAFE_INTEGER;
    const hasPinnedTop = sorted.some((s) => PINNED_TOP_SERVICE_IDS.has(Number(s.id)));
    const hasManual = sorted.some((s) => isManualCatalogService(s));
    const catIsFree = isFreeService({ category: name, name: '' });
    const catIsVpn = PREMIUM_VPN_REGEX.test(name);
    const catIsSub = SUBSCRIPTIONS_REGEX.test(name);
    const catIsCheapest = CHEAPEST_REGEX.test(name);
    const catIsBest = BEST_REGEX.test(name);
    const catIsExactTopPremium = EXACT_TOP_PREMIUM_CAT_REGEX.test(name);
    const catRank = getTopPriorityRank({
      category: name,
      name: '',
      isManual: hasManual,
    });
    const allEndPinned = sorted.length > 0 && sorted.every((s) => getTopPriorityRank(s) >= 100);
    const categoryIsPremium =
      hasManual &&
      !catIsFree &&
      !catIsVpn &&
      !catIsSub &&
      sorted.some((s) => isPremiumService(s));
    const topRank =
      hasPinnedTop || catIsFree
        ? -1
        : catIsExactTopPremium && hasManual
          ? 0
          : catIsVpn
            ? 1
            : categoryIsPremium
              ? 0
              : catIsCheapest
                ? 100
                : catIsBest
                  ? 101
                  : catIsSub
                    ? 104
                    : catRank >= 100
                      ? catRank
                      : allEndPinned
                        ? Math.min(...sorted.map((s) => getTopPriorityRank(s)))
                        : 2;

    let iconKey: CatalogFilterKey;
    if (SOCIAL_PLATFORM_FILTERS.has(platformFilter)) {
      iconKey = platformFilter;
    } else if (platformFilter === 'free') {
      iconKey = 'free';
    } else if (platformFilter === 'premium_vpn' || catIsVpn) {
      iconKey = 'premium_vpn';
    } else if (platformFilter === 'subscriptions' || catIsSub) {
      iconKey = 'subscriptions';
    } else if (platformFilter === 'premium') {
      iconKey = 'premium';
    } else if (topRank === -1) {
      const detectedFromPinned = firstSvc ? detectPlatformGroup(firstSvc) : 'other';
      iconKey = detectedFromPinned !== 'other' ? detectedFromPinned : 'free';
    } else if (categoryIsPremium) {
      iconKey = 'premium';
    } else {
      const detectedFromCat = detectPlatformGroup({ category: name, name: '' });
      if (detectedFromCat !== 'other') {
        iconKey = detectedFromCat;
      } else if (platformFilter === 'new_updated') {
        iconKey = 'new_updated';
      } else {
        const detectedFromFirst = firstSvc ? detectPlatformGroup(firstSvc) : 'other';
        iconKey =
          detectedFromFirst !== 'other'
            ? detectedFromFirst
            : isNewOrUpdatedService({ category: name, name: '' })
              ? 'new_updated'
              : 'other';
      }
    }

    const serviceTypeRank = getServiceTypeSortRank({
      category: name,
      name: firstSvc?.name || '',
    });

    options.push({
      name,
      iconKey,
      isPremium: categoryIsPremium,
      topRank,
      count: sorted.length,
      firstSortOrder,
    });
    serviceTypeRankByCat.set(name, serviceTypeRank);
  }

  options.sort((a, b) => {
    // 1. Free Services (-1) -> Manual Premium (0) -> Premium VPN (1) -> Core platforms (2) -> Extra/End (100+)
    if (a.topRank !== b.topRank) return a.topRank - b.topRank;

    // 2. When viewing "all", keep platform order:
    //    TikTok -> Instagram -> Facebook -> YouTube -> Telegram -> WhatsApp -> Premium (manual) -> New/Updated -> Other
    if (platformFilter === 'all') {
      const ga = GROUP_RANK.get(a.iconKey as CatalogGroupKey) ?? CATALOG_GROUPS.length;
      const gb = GROUP_RANK.get(b.iconKey as CatalogGroupKey) ?? CATALOG_GROUPS.length;
      if (ga !== gb) return ga - gb;
    }

    // 3. Within each normal platform group, order service types as requested:
    //    Followers -> Likes -> Views -> Comments -> Shares/Reposts -> Saves/Reactions -> Targeted Country -> Other
    //    (YouTube: Subscribers -> Watch Time -> Likes -> Views -> Comments -> Shares/Reposts -> Saves/Reactions -> Other)
    if (a.topRank === 2) {
      const ta = serviceTypeRankByCat.get(a.name) ?? 99;
      const tb = serviceTypeRankByCat.get(b.name) ?? 99;
      if (ta !== tb) return ta - tb;
    }

    // 4. Respect DB ordering, then alphabetical
    if (a.firstSortOrder !== b.firstSortOrder) return a.firstSortOrder - b.firstSortOrder;
    return a.name.localeCompare(b.name);
  });

  return options;
}

export function getServicesForExactCategory(
  services: SmmService[],
  platformFilter: CatalogFilterKey,
  categoryName: string
): SmmService[] {
  const target = String(categoryName || '').trim();
  if (!target) return [];
  const matched = services.filter(
    (s) => serviceMatchesFilter(s, platformFilter) && getDisplayCategoryName(s) === target
  );
  return sortServicesByOrder(matched);
}

export function shortenServiceName(name: string, maxLen = 46): string {
  const cleaned = String(name || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(12, maxLen - 1)).trimEnd()}…`;
}

