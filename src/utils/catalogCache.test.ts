import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CATALOG_CACHE_TTL_MS,
  clearCatalogCache,
  isCacheFresh,
  isQuotaExceededError,
  readCatalogCache,
  writeCatalogCache,
} from './catalogCache.ts';

test('catalogCache stores and clears in-memory entries safely', () => {
  const key = 'test_catalog_cache_key';
  clearCatalogCache(key);
  assert.equal(readCatalogCache(key), null);

  const now = 1_700_000_000_000;
  writeCatalogCache(key, [{ id: 1, name: 'Demo' }], now);
  const loaded = readCatalogCache<{ id: number; name: string }>(key);
  assert.ok(loaded);
  assert.equal(loaded.items.length, 1);
  assert.equal(loaded.items[0].name, 'Demo');
  assert.equal(loaded.updatedAt, now);

  assert.equal(isCacheFresh(loaded, CATALOG_CACHE_TTL_MS, now + 30 * 60 * 1000), true);
  assert.equal(isCacheFresh(loaded, CATALOG_CACHE_TTL_MS, now + 61 * 60 * 1000), false);

  clearCatalogCache(key);
  assert.equal(readCatalogCache(key), null);
});

test('isQuotaExceededError detects Firestore resource-exhausted and HTTP 429 errors', () => {
  assert.equal(isQuotaExceededError({ code: 'resource-exhausted', message: 'Quota exceeded.' }), true);
  assert.equal(isQuotaExceededError({ status: 429, message: 'Too many requests' }), true);
  assert.equal(isQuotaExceededError(new Error('RESOURCE_EXHAUSTED: Free daily read units')), true);
  assert.equal(isQuotaExceededError(new Error('Network offline')), false);
  assert.equal(isQuotaExceededError(null), false);
});
