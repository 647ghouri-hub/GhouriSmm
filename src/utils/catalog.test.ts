import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCatalogSections,
  buildRealCategoryOptions,
  detectPlatformGroup,
  getPrimaryCatalogGroup,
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
    makeService({ id: 90, category: 'Instagram', name: 'Premium Instagram Followers VIP' }),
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

test('serviceMatchesFilter shows platform services including premium/updated items when icon clicked', () => {
  const premiumIg = makeService({ id: 90, category: 'Instagram', name: 'Premium Instagram Followers' });
  const updatedFb = makeService({ id: 81, category: 'Facebook', name: 'Facebook Likes', priceChanged: true });
  assert.equal(serviceMatchesFilter(premiumIg, 'premium'), true);
  assert.equal(serviceMatchesFilter(premiumIg, 'instagram'), true);
  assert.equal(serviceMatchesFilter(premiumIg, 'facebook'), false);
  assert.equal(serviceMatchesFilter(updatedFb, 'new_updated'), true);
  assert.equal(serviceMatchesFilter(updatedFb, 'facebook'), true);
});

test('buildRealCategoryOptions preserves exact DB category names, keeps Premium first, and assigns FB icon when FB selected', () => {
  const list: SmmService[] = [
    makeService({ id: 1, category: 'Facebook Video Views', name: 'FB Views Fast', sortOrder: 20 }),
    makeService({ id: 2, category: 'Facebook Monetization Followers', name: 'FB Monetization 1K', sortOrder: 10 }),
    makeService({ id: 3, category: 'Facebook Monetization Followers', name: 'FB Monetization 5K', sortOrder: 11 }),
    makeService({ id: 4, category: 'Facebook Comments', name: 'FB Custom Comments', sortOrder: 30 }),
    makeService({ id: 5, category: 'Premium Facebook Services', name: 'VIP FB Page Followers', sortOrder: 40 }),
    makeService({ id: 6, category: 'Instagram Reels Views', name: 'IG Reels Instant', sortOrder: 1 }),
    makeService({ id: 7, category: 'Premium Services', name: 'VIP Bundle', sortOrder: 50 }),
  ];

  const allCats = buildRealCategoryOptions(list, 'all');
  assert.equal(allCats[0].name, 'Premium Services');
  assert.equal(allCats[1].name, 'Premium Facebook Services');
  assert.ok(allCats.some((c) => c.name === 'Facebook Monetization Followers'));
  assert.ok(allCats.some((c) => c.name === 'Facebook Video Views'));
  assert.ok(allCats.some((c) => c.name === 'Facebook Comments'));
  assert.ok(allCats.some((c) => c.name === 'Instagram Reels Views'));
  assert.ok(!allCats.some((c) => c.name === 'Facebook'));

  const fbCats = buildRealCategoryOptions(list, 'facebook');
  assert.deepEqual(
    fbCats.map((c) => c.name),
    [
      'Premium Facebook Services',
      'Facebook Monetization Followers',
      'Facebook Video Views',
      'Facebook Comments',
    ]
  );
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
    makeService({ id: 2, category: 'Premium Services', name: 'VIP Package', sortOrder: 50 }),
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
