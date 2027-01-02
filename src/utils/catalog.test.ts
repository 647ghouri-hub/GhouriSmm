import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCatalogSections,
  buildRealCategoryOptions,
  compareCatalogServices,
  detectPlatformGroup,
  getDisplayCategoryName,
  getPrimaryCatalogGroup,
  getServiceTypeSortRank,
  getServicesForExactCategory,
  INSTAGRAM_LIKES_CATEGORY,
  INSTAGRAM_TARGETED_CATEGORY,
  INSTAGRAM_TARGETED_LIKES_CATEGORY,
  isRemovedFreeService,
  serviceMatchesFilter,
  shortenServiceName,
  TIKTOK_PAK_SPONSOR_FOLLOWERS_CATEGORY,
  TIKTOK_PAK_SPONSOR_LIKES_CATEGORY,
  TIKTOK_PAK_SPONSOR_VIEWS_CATEGORY,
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
    ['tiktok', 'instagram', 'facebook', 'youtube', 'telegram', 'whatsapp', 'premium', 'new_updated', 'other']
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
  const igReels = allCats.find((c) => c.name === 'Instagram Reels Views');
  assert.ok(igReels);
  assert.equal(igReels.iconKey, 'instagram');
  const premFb = allCats.find((c) => c.name === 'Premium Facebook Services');
  assert.ok(premFb);
  assert.equal(premFb.iconKey, 'facebook');
  const manualPrem = allCats.find((c) => c.name === 'Premium Services');
  assert.ok(manualPrem);
  assert.equal(manualPrem.iconKey, 'premium');
  assert.equal(allCats[0].name, 'Premium Services');
  assert.ok(allCats.indexOf(manualPrem) < allCats.indexOf(premFb));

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

test('buildRealCategoryOptions pins Manual Premium and Premium VPN before core platforms and keeps Cheapest, Best, and Subscriptions at the end', () => {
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
  assert.deepEqual(ordered, [
    'Premium Services',
    'Premium VPN',
    'Instagram Followers',
    'Facebook Likes',
    'Spotify Premium Plays',
    'Cheapest Services',
    'Best Services',
    'Subscriptions',
  ]);
  assert.equal(options[ordered.indexOf('Premium Services')].iconKey, 'premium');
  assert.equal(options[ordered.indexOf('Premium VPN')].iconKey, 'premium_vpn');
  assert.equal(options[ordered.indexOf('Subscriptions')].iconKey, 'subscriptions');
  assert.equal(serviceMatchesFilter(list[2], 'premium_vpn'), true);
  assert.equal(serviceMatchesFilter(list[6], 'subscriptions'), true);
  assert.equal(serviceMatchesFilter(list[7], 'subscriptions'), false);
});

test('keeps Instagram (8198) and Telegram (8199) free services pinned while marking TikTok free services removed', () => {
  const list: SmmService[] = [
    makeService({ id: 100, category: '⭐Cheapest Service⭐', name: 'Cheap Likes', sortOrder: 1 }),
    makeService({ id: 200, category: 'Premium Services', name: 'VIP Pack', sortOrder: 2 }),
    makeService({ id: 300, category: 'TikTok Views', name: 'TikTok Fast Views', sortOrder: 3 }),
    makeService({ id: 7710, category: '100 FREE Views [ Limited Time ]', name: 'TikTok Views', sortOrder: 1705 }),
    makeService({ id: 8197, category: '100 FREE Views [ Limited Time ]', name: 'TikTok Views', sortOrder: 2100 }),
    makeService({ id: 8198, category: '100 FREE Views [ Limited Time ]', name: 'Instagram Views', sortOrder: 2101 }),
    makeService({ id: 8199, category: '100 FREE Views [ Limited Time ]', name: 'Telegram Views', sortOrder: 2102 }),
    makeService({ id: 9002, category: 'Free Services', name: 'TikTok Free Trial', sortOrder: 2150 }),
  ];

  assert.equal(isRemovedFreeService(list[2]), false); // paid TikTok views
  assert.equal(isRemovedFreeService(list[3]), true); // 7710 TikTok free
  assert.equal(isRemovedFreeService(list[4]), true); // 8197 TikTok free
  assert.equal(isRemovedFreeService(list[5]), false); // 8198 Instagram free
  assert.equal(isRemovedFreeService(list[6]), false); // 8199 Telegram free
  assert.equal(isRemovedFreeService(list[7]), true); // generic TikTok free

  const visible = list.filter((s) => !isRemovedFreeService(s));
  const allCats = buildRealCategoryOptions(visible, 'all');
  assert.equal(allCats[0].name, '100 FREE Views [ Limited Time ]');
  assert.equal(allCats[0].iconKey, 'instagram');
  assert.equal(allCats[1].name, 'TikTok Views');

  const igCats = buildRealCategoryOptions(visible, 'instagram');
  assert.equal(igCats[0].name, '100 FREE Views [ Limited Time ]');
  const igSections = buildCatalogSections(visible, 'instagram');
  assert.equal(igSections[0].services[0].id, 8198);

  const tgCats = buildRealCategoryOptions(visible, 'telegram');
  assert.equal(tgCats[0].name, '100 FREE Views [ Limited Time ]');
});

test('free services filter pins 100 FREE Views (8198-8199) and FREE categories at top while excluding Spotify Free Plays', () => {
  const list: SmmService[] = [
    makeService({ id: 100, category: '⭐Cheapest Service⭐', name: 'Cheap Likes', sortOrder: 1 }),
    makeService({ id: 7048, category: 'Spotify Free Plays', name: 'Spotify Free Plays', sortOrder: 2 }),
    makeService({ id: 8198, category: '100 FREE Views [ Limited Time ]', name: 'Instagram Views', sortOrder: 2101 }),
    makeService({ id: 8199, category: '100 FREE Views [ Limited Time ]', name: 'Telegram Views', sortOrder: 2102 }),
    makeService({ id: 9001, category: 'Free Services', name: 'Free Trial Likes', sortOrder: 2150 }),
  ];

  const allCats = buildRealCategoryOptions(list, 'all');
  assert.equal(allCats[0].name, '100 FREE Views [ Limited Time ]');
  assert.equal(allCats[1].name, 'Free Services');
  assert.equal(allCats[2].name, 'Spotify Free Plays');
  assert.equal(allCats[3].name, '⭐Cheapest Service⭐');

  assert.equal(serviceMatchesFilter(list[1], 'free'), false);
  assert.equal(serviceMatchesFilter(list[2], 'free'), true);
  assert.equal(serviceMatchesFilter(list[3], 'free'), true);
  assert.equal(serviceMatchesFilter(list[4], 'free'), true);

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

test('merges platform Comments categories and splits Instagram Targeted Country Followers vs Likes with USA first', () => {
  const list: SmmService[] = [
    makeService({ id: 8198, category: '100 FREE Views [ Limited Time ]', name: 'Instagram Views', sortOrder: 1 }),
    makeService({ id: 2, category: 'Premium Services', name: 'Manual VIP', sortOrder: 2, isManual: true }),
    makeService({ id: 3, category: 'Premium VPN', name: 'NordVPN 12M', sortOrder: 3 }),
    makeService({ id: 10, category: 'TikTok Custom Comments', name: 'TT Custom Comments', sortOrder: 10 }),
    makeService({ id: 11, category: 'TikTok Random Comments', name: 'TT Random Comments', sortOrder: 11 }),
    makeService({ id: 12, category: 'TikTok Emoji Comments', name: 'TT Emoji Comments', sortOrder: 12 }),
    makeService({ id: 13, category: 'TikTok Views', name: 'TT Views', sortOrder: 13 }),
    makeService({ id: 14, category: 'TikTok Shares', name: 'TT Shares', sortOrder: 14 }),
    makeService({ id: 20, category: 'Instagram Followers Pakistan', name: 'IG PK Followers', sortOrder: 1 }),
    makeService({ id: 21, category: 'Instagram Bangladesh Likes', name: 'IG BD Likes', sortOrder: 2 }),
    makeService({ id: 22, category: 'Instagram Arab Followers', name: 'IG Arab Followers', sortOrder: 3 }),
    makeService({ id: 23, category: 'Instagram USA Followers', name: 'IG USA Followers', sortOrder: 99 }),
    makeService({ id: 24, category: 'Instagram Custom Comments', name: 'IG Custom Comments', sortOrder: 20 }),
    makeService({ id: 25, category: 'Instagram Random Comments', name: 'IG Random Comments', sortOrder: 21 }),
    makeService({ id: 26, category: 'Instagram Followers', name: 'IG Normal Followers', sortOrder: 30 }),
    makeService({ id: 27, category: 'Instagram Likes', name: 'IG Normal Likes', sortOrder: 31 }),
    makeService({ id: 28, category: 'Instagram Views', name: 'IG Normal Views', sortOrder: 32 }),
    makeService({ id: 29, category: 'Instagram Saves', name: 'IG Saves', sortOrder: 33 }),
    makeService({ id: 30, category: 'Instagram Followers', name: 'IG Targeted Brazil Followers', sortOrder: 4 }),
    makeService({ id: 31, category: 'Instagram Reels Likes', name: 'IG Reels Fast Likes', sortOrder: 34 }),
    makeService({ id: 32, category: 'Instagram USA Likes', name: 'IG USA Real Likes', sortOrder: 50 }),
    makeService({ id: 33, category: 'Instagram Arab Views', name: 'IG Arab Reel Views', sortOrder: 12 }),
    makeService({ id: 40, category: 'Facebook Likes', name: 'FB Likes', sortOrder: 40 }),
    makeService({ id: 50, category: 'YouTube Views', name: 'YT Views', sortOrder: 50 }),
    makeService({ id: 60, category: 'Subscriptions', name: 'Netflix 1 Month', sortOrder: 60 }),
  ];

  const allCats = buildRealCategoryOptions(list, 'all');
  const names = allCats.map((c) => c.name);
  assert.deepEqual(names, [
    '100 FREE Views [ Limited Time ]',
    'Premium Services',
    'Premium VPN',
    'TikTok Views',
    'TikTok Comments',
    'TikTok Shares',
    'Instagram Followers',
    INSTAGRAM_LIKES_CATEGORY,
    'Instagram Views',
    'Instagram Comments',
    'Instagram Saves',
    INSTAGRAM_TARGETED_CATEGORY,
    INSTAGRAM_TARGETED_LIKES_CATEGORY,
    'Facebook Likes',
    'YouTube Views',
    'Subscriptions',
  ]);

  assert.equal(getDisplayCategoryName(list[3]), 'TikTok Comments');
  assert.equal(getDisplayCategoryName(list[8]), INSTAGRAM_TARGETED_CATEGORY);
  assert.equal(getDisplayCategoryName(list[9]), INSTAGRAM_TARGETED_LIKES_CATEGORY);
  assert.equal(getDisplayCategoryName(list[18]), INSTAGRAM_TARGETED_CATEGORY);
  assert.equal(getDisplayCategoryName(list[19]), INSTAGRAM_LIKES_CATEGORY);
  assert.equal(getDisplayCategoryName(list[20]), INSTAGRAM_TARGETED_LIKES_CATEGORY);
  assert.equal(getDisplayCategoryName(list[21]), INSTAGRAM_TARGETED_LIKES_CATEGORY);

  const ttComments = getServicesForExactCategory(list, 'tiktok', 'TikTok Comments');
  assert.deepEqual(ttComments.map((s) => s.id), [10, 11, 12]);

  const igComments = getServicesForExactCategory(list, 'instagram', 'Instagram Comments');
  assert.deepEqual(igComments.map((s) => s.id), [24, 25]);

  const igLikes = getServicesForExactCategory(list, 'instagram', INSTAGRAM_LIKES_CATEGORY);
  assert.deepEqual(igLikes.map((s) => s.id), [27, 31]);

  const igTargetedFollowers = getServicesForExactCategory(list, 'instagram', INSTAGRAM_TARGETED_CATEGORY);
  assert.deepEqual(igTargetedFollowers.map((s) => s.id), [23, 20, 22, 30]);

  const igTargetedLikes = getServicesForExactCategory(list, 'instagram', INSTAGRAM_TARGETED_LIKES_CATEGORY);
  assert.deepEqual(igTargetedLikes.map((s) => s.id), [32, 21, 33]);
});

test('groups TikTok real sponsor services into PAK REAL SPONSOR Followers, Likes, and Views (including bold Unicode)', () => {
  const list: SmmService[] = [
    makeService({ id: 1, category: 'TikTok Real Sponsor Followers', name: 'TT Sponsor Followers', sortOrder: 10 }),
    makeService({ id: 2, category: 'TikTok Followers [Ads]', name: 'TikTok 𝐅𝐨𝐥𝐥𝐨𝐰𝐞𝐫𝐬 [ 𝐒𝐩𝐨𝐧𝐬𝐨𝐫 𝐀𝐝𝐬 ]', sortOrder: 11 }),
    makeService({ id: 3, category: 'TikTok Real Sponser Likes', name: 'TT Real Likes', sortOrder: 20 }),
    makeService({ id: 4, category: 'TikTok Likes', name: 'TikTok 𝐋𝐢𝐤𝐞𝐬 [ 𝐒𝐩𝐨𝐧𝐬𝐨𝐫 ]', sortOrder: 21 }),
    makeService({ id: 5, category: 'TikTok Views', name: 'TikTok » 𝐕𝐢𝐞𝐰𝐬 – 𝐑𝐞𝐚𝐥 𝐅𝐨𝐫 𝐘𝐨𝐮 [ 𝐒𝐩𝐨𝐧𝐬𝐨𝐫 𝐀𝐝𝐬 ]', sortOrder: 30 }),
    makeService({ id: 6, category: 'TikTok Real Views', name: 'TT Normal Views', sortOrder: 31 }),
  ];

  assert.equal(getDisplayCategoryName(list[0]), TIKTOK_PAK_SPONSOR_FOLLOWERS_CATEGORY);
  assert.equal(getDisplayCategoryName(list[1]), TIKTOK_PAK_SPONSOR_FOLLOWERS_CATEGORY);
  assert.equal(getDisplayCategoryName(list[2]), TIKTOK_PAK_SPONSOR_LIKES_CATEGORY);
  assert.equal(getDisplayCategoryName(list[3]), TIKTOK_PAK_SPONSOR_LIKES_CATEGORY);
  assert.equal(getDisplayCategoryName(list[4]), TIKTOK_PAK_SPONSOR_VIEWS_CATEGORY);
  assert.equal(getDisplayCategoryName(list[5]), 'TikTok Real Views');

  const ttCats = buildRealCategoryOptions(list, 'tiktok').map((c) => c.name);
  assert.deepEqual(ttCats, [
    TIKTOK_PAK_SPONSOR_FOLLOWERS_CATEGORY,
    TIKTOK_PAK_SPONSOR_LIKES_CATEGORY,
    TIKTOK_PAK_SPONSOR_VIEWS_CATEGORY,
    'TikTok Real Views',
  ]);

  assert.deepEqual(
    getServicesForExactCategory(list, 'tiktok', TIKTOK_PAK_SPONSOR_FOLLOWERS_CATEGORY).map((s) => s.id),
    [1, 2]
  );
  assert.deepEqual(
    getServicesForExactCategory(list, 'tiktok', TIKTOK_PAK_SPONSOR_LIKES_CATEGORY).map((s) => s.id),
    [3, 4]
  );
  assert.deepEqual(
    getServicesForExactCategory(list, 'tiktok', TIKTOK_PAK_SPONSOR_VIEWS_CATEGORY).map((s) => s.id),
    [5]
  );
});


