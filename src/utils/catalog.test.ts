import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCatalogSections,
  buildRealCategoryOptions,
  compareCatalogServices,
  detectPlatformGroup,
  getPrimaryCatalogGroup,
  getServiceTypeSortRank,
  getServicesForExactCategory,
  serviceMatchesFilter,
  shortenServiceName,
} from './catalog.ts';
import type { SmmService } from '../types/smm.ts';

function makeService(overrides: Partial<SmmService> & { id: number; name: string; category: string }): SmmService {
  return {
    serviceType: 'Default',
    description: 'Test',
    ratePer1000: 1.5,
    providerRatePer1000: 1,
    marginPercent: 50,
    min: 100,
    max: 10000,
    avgTime: '10 mins',
    refill: true,
    dripFeed: false,
    cancel: false,
    enabled: true,
    providerName: 'Test',
    ...overrides,
  };
}

test('buildCatalogSections orders groups exactly as required and auto-places future services', () => {
  const list: SmmService[] = [
    makeService({ id: 10, category: 'X', name: 'Twitter/X Followers' }),
    makeService({ id: 20, category: 'WhatsApp Channels', name: 'WhatsApp Channel Members' }),
    makeService({ id: 30, category: 'Telegram', name: 'Telegram Group Members' }),
    makeService({ id: 40, category: 'YouTube', name: 'YouTube Views' }),
    makeService({ id: 50, category: 'TikTok', name: 'TikTok Views' }),
    makeService({ id: 60, category: 'Instagram', name: 'Instagram Followers' }),
    makeService({ id: 70, category: 'Facebook', name: 'Facebook Page Likes' }),
    makeService({ id: 80, category: 'Instagram', name: 'Instagram Likes [Updated]', priceChanged: true }),
    makeService({ id: 90, category: 'Instagram', name: 'Premium Instagram Followers VIP', isManual: true }),
  ];

  const sections = buildCatalogSections(list, 'all');
  assert.deepEqual(
    sections.map((s) => s.key),
    ['premium', 'new_updated', 'facebook', 'instagram', 'tiktok', 'youtube', 'telegram', 'whatsapp', 'other']
  );
  assert.equal(getPrimaryCatalogGroup(list[8]), 'premium');
  assert.equal(getPrimaryCatalogGroup(list[7]), 'new_updated');
  assert.equal(detectPlatformGroup(list[1]), 'whatsapp');
});

test('serviceMatchesFilter keeps only manual services in premium and routes API services to their platform', () => {
  const manualPremiumIg = makeService({ id: 90, category: 'Instagram', name: 'Premium Instagram Followers', isManual: true });
  const apiPremiumIg = makeService({ id: 91, category: 'Instagram', name: 'Premium Instagram Followers', isManual: false, providerId: 'api_1' });
  const apiPremiumYt = makeService({ id: 92, category: 'YouTube VIP Views', name: 'YouTube VIP Views', isManual: false, providerId: 'api_1' });
  const apiPremiumTt = makeService({ id: 93, category: 'TikTok Premium Followers', name: 'TikTok Followers', isManual: false, providerId: 'api_1' });
  const updatedFb = makeService({ id: 81, category: 'Facebook', name: 'Facebook Likes', priceChanged: true });

  assert.equal(serviceMatchesFilter(manualPremiumIg, 'premium'), true);
  assert.equal(serviceMatchesFilter(manualPremiumIg, 'instagram'), true);
  assert.equal(serviceMatchesFilter(apiPremiumIg, 'premium'), false);
  assert.equal(serviceMatchesFilter(apiPremiumIg, 'instagram'), true);
  assert.equal(serviceMatchesFilter(apiPremiumYt, 'premium'), false);
  assert.equal(serviceMatchesFilter(apiPremiumYt, 'youtube'), true);
  assert.equal(serviceMatchesFilter(apiPremiumTt, 'premium'), false);
  assert.equal(serviceMatchesFilter(apiPremiumTt, 'tiktok'), true);
  assert.equal(serviceMatchesFilter(updatedFb, 'new_updated'), true);
  assert.equal(serviceMatchesFilter(updatedFb, 'facebook'), true);
});

test('buildRealCategoryOptions keeps manual Premium first with crown icon and assigns platform app icons to API categories', () => {
  const list: SmmService[] = [
    makeService({ id: 1, category: 'Facebook Video Views', name: 'FB Views Fast', sortOrder: 20 }),
    makeService({ id: 2, category: 'Facebook Monetization Followers', name: 'FB Monetization 1K', sortOrder: 10 }),
    makeService({ id: 3, category: 'Facebook Monetization Followers', name: 'FB Monetization 5K', sortOrder: 11 }),
    makeService({ id: 4, category: 'Facebook Comments', name: 'FB Custom Comments', sortOrder: 30 }),
    makeService({ id: 5, category: 'Premium Facebook Services', name: 'VIP FB Page Followers', sortOrder: 40, isManual: false, providerId: 'api_1' }),
    makeService({ id: 6, category: 'Instagram Reels Views', name: 'IG Reels Instant', sortOrder: 1 }),
    makeService({ id: 7, category: 'Premium Services', name: 'VIP Bundle', sortOrder: 50, isManual: true }),
    makeService({ id: 8, category: 'Premium Services', name: 'YouTube VIP Subs', sortOrder: 51, isManual: false, providerId: 'api_1' }),
  ];

  const allCats = buildRealCategoryOptions(list, 'all');
  assert.equal(allCats[0].name, 'Premium Services');
  assert.equal(allCats[0].iconKey, 'premium');
  const premFb = allCats.find((c) => c.name === 'Premium Facebook Services');
  assert.ok(premFb);
  assert.equal(premFb.iconKey, 'facebook');

  const premiumOnlyCats = buildRealCategoryOptions(list, 'premium');
  assert.deepEqual(premiumOnlyCats.map((c) => c.name), ['Premium Services']);
  const premiumSvcs = getServicesForExactCategory(list, 'premium', 'Premium Services');
  assert.deepEqual(premiumSvcs.map((s) => s.id), [7]);

  const fbCats = buildRealCategoryOptions(list, 'facebook');
  assert.ok(fbCats.every((c) => c.iconKey === 'facebook'));

  const exactMonetization = getServicesForExactCategory(list, 'facebook', 'Facebook Monetization Followers');
  assert.deepEqual(
    exactMonetization.map((s) => s.id),
    [2, 3]
  );
});

test('shortenServiceName trims long names cleanly without overflowing', () => {
  assert.equal(shortenServiceName('Instagram Likes', 46), 'Instagram Likes');
  const long = shortenServiceName('Instagram Real High Quality Non-Drop Followers [30 Days Refill Guarantee]', 32);
  assert.ok(long.length <= 32);
  assert.ok(long.endsWith('…'));
});

test('buildRealCategoryOptions pins Cheapest, Best, Premium VPN, Premium Services, and Subscriptions at the very top', () => {
  const list: SmmService[] = [
    makeService({ id: 1, category: 'Instagram Followers', name: 'IG Followers', sortOrder: 1 }),
    makeService({ id: 2, category: 'Premium Services', name: 'VIP Package', sortOrder: 50, isManual: true }),
    makeService({ id: 3, category: 'Premium VPN', name: 'Nord VPN 1 Year', sortOrder: 40 }),
    makeService({ id: 4, category: 'Best Services', name: 'Top TikTok Views', sortOrder: 30 }),
    makeService({ id: 5, category: 'Cheapest Services', name: 'Economy Likes', sortOrder: 20 }),
    makeService({ id: 6, category: 'Facebook Likes', name: 'FB Likes', sortOrder: 2 }),
    makeService({ id: 7, category: 'Subscriptions', name: 'Netflix 1 Month', sortOrder: 60 }),
    makeService({ id: 8, category: 'Spotify Premium Plays', name: 'Spotify Plays', sortOrder: 70 }),
  ];

  const options = buildRealCategoryOptions(list, 'all');
  const ordered = options.map((c) => c.name);
  assert.deepEqual(ordered.slice(0, 5), [
    'Cheapest Services',
    'Best Services',
    'Premium VPN',
    'Premium Services',
    'Subscriptions',
  ]);
  assert.equal(options[2].iconKey, 'premium_vpn');
  assert.equal(options[4].iconKey, 'subscriptions');
  assert.equal(serviceMatchesFilter(list[2], 'premium_vpn'), true);
  assert.equal(serviceMatchesFilter(list[6], 'subscriptions'), true);
  assert.equal(serviceMatchesFilter(list[7], 'subscriptions'), false);
});

test('service ID 7710 (Free TikTok Views) is pinned at the very top', () => {
  const list: SmmService[] = [
    makeService({ id: 100, category: '⭐Cheapest Service⭐', name: 'Cheap Likes', sortOrder: 1 }),
    makeService({ id: 200, category: 'Premium Services', name: 'VIP Pack', sortOrder: 2 }),
    makeService({ id: 300, category: 'TikTok Views', name: 'TikTok Fast Views', sortOrder: 3 }),
    makeService({
      id: 7710,
      category: '100 FREE Views [ Limited Time ]',
      name: 'TikTok Views',
      sortOrder: 1705,
    }),
  ];

  const allCats = buildRealCategoryOptions(list, 'all');
  assert.equal(allCats[0].name, '100 FREE Views [ Limited Time ]');
  assert.equal(allCats[0].iconKey, 'tiktok');
  assert.equal(allCats[1].name, '⭐Cheapest Service⭐');

  const tiktokCats = buildRealCategoryOptions(list, 'tiktok');
  assert.equal(tiktokCats[0].name, '100 FREE Views [ Limited Time ]');
  const sections = buildCatalogSections(list, 'tiktok');
  assert.equal(sections[0].services[0].id, 7710);
});

test('free services filter pins 100 FREE Views (8197-8199) and FREE categories at top while excluding Spotify Free Plays', () => {
  const list: SmmService[] = [
    makeService({ id: 100, category: '⭐Cheapest Service⭐', name: 'Cheap Likes', sortOrder: 1 }),
    makeService({ id: 7048, category: 'Spotify Free Plays', name: 'Spotify Free Plays', sortOrder: 2 }),
    makeService({ id: 8197, category: '100 FREE Views [ Limited Time ]', name: 'TikTok Views', sortOrder: 2100 }),
    makeService({ id: 8198, category: '100 FREE Views [ Limited Time ]', name: 'Instagram Views', sortOrder: 2101 }),
    makeService({ id: 8199, category: '100 FREE Views [ Limited Time ]', name: 'Telegram Views', sortOrder: 2102 }),
    makeService({ id: 9001, category: 'Free Services', name: 'Free Trial Likes', sortOrder: 2150 }),
  ];

  const allCats = buildRealCategoryOptions(list, 'all');
  assert.equal(allCats[0].name, '100 FREE Views [ Limited Time ]');
  assert.equal(allCats[1].name, 'Free Services');
  assert.equal(allCats[2].name, '⭐Cheapest Service⭐');

  assert.equal(serviceMatchesFilter(list[1], 'free'), false);
  assert.equal(serviceMatchesFilter(list[2], 'free'), true);
  assert.equal(serviceMatchesFilter(list[3], 'free'), true);
  assert.equal(serviceMatchesFilter(list[4], 'free'), true);
  assert.equal(serviceMatchesFilter(list[5], 'free'), true);

  const freeCats = buildRealCategoryOptions(list, 'free');
  assert.deepEqual(
    freeCats.map((c) => c.name),
    ['100 FREE Views [ Limited Time ]', 'Free Services']
  );
  assert.equal(freeCats[0].iconKey, 'free');
});

test('services within each platform sort by Followers/Subscribers -> Watch Time -> Likes -> Views -> Comments -> Shares -> Saves', () => {
  const tiktokList: SmmService[] = [
    makeService({ id: 1, category: 'TikTok Saves', name: 'TikTok Video Saves', sortOrder: 1 }),
    makeService({ id: 2, category: 'TikTok Shares', name: 'TikTok Shares', sortOrder: 2 }),
    makeService({ id: 3, category: 'TikTok Comments', name: 'TikTok Comments', sortOrder: 3 }),
    makeService({ id: 4, category: 'TikTok Views', name: 'TikTok Views', sortOrder: 4 }),
    makeService({ id: 5, category: 'TikTok Likes', name: 'TikTok Likes', sortOrder: 5 }),
    makeService({ id: 6, category: 'TikTok Followers Non-Drop', name: 'TikTok Followers [Guaranteed 30D]', sortOrder: 10 }),
    makeService({ id: 7, category: 'TikTok Followers No Refill', name: 'TikTok Followers [Non Guaranteed]', sortOrder: 11 }),
  ];

  const sortedTt = [...tiktokList].sort(compareCatalogServices);
  assert.deepEqual(
    sortedTt.map((s) => s.id),
    [6, 7, 5, 4, 3, 2, 1]
  );

  const ytList: SmmService[] = [
    makeService({ id: 21, category: 'YouTube Comments', name: 'YT Comments', sortOrder: 1 }),
    makeService({ id: 22, category: 'YouTube Views', name: 'YT High Retention Views', sortOrder: 2 }),
    makeService({ id: 23, category: 'YouTube Likes', name: 'YT Likes', sortOrder: 3 }),
    makeService({ id: 24, category: 'YouTube Watch Time', name: 'YT 4000 Watch Hours', sortOrder: 4 }),
    makeService({ id: 25, category: 'YouTube Subscribers', name: 'YT Non-Drop Subscribers', sortOrder: 5 }),
  ];

  const sortedYt = [...ytList].sort(compareCatalogServices);
  assert.deepEqual(
    sortedYt.map((s) => s.id),
    [25, 24, 23, 22, 21]
  );

  assert.equal(getServiceTypeSortRank(tiktokList[5]), 0);
  assert.equal(getServiceTypeSortRank(tiktokList[6]), 0);
  assert.equal(getServiceTypeSortRank(ytList[4]), 0);
  assert.equal(getServiceTypeSortRank(ytList[3]), 1);
  assert.equal(getServiceTypeSortRank(ytList[2]), 2);
  assert.equal(getServiceTypeSortRank(ytList[1]), 3);
  assert.equal(getServiceTypeSortRank(ytList[0]), 4);
});
