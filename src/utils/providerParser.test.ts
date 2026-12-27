import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildServiceDetailsDescription,
  extractProviderError,
  formatAvgTimeWithUnit,
  isPrivateOrBlockedIp,
  normalizeProviderUrl,
  parseBooleanFlag,
  parseNumericField,
  parseProviderBalanceResponse,
  parseProviderBatchStatusResponse,
  parseProviderJson,
  parseProviderOrderCreateResponse,
  parseProviderOrderStatusRow,
  parseProviderServicesResponse,
} from './providerParser.ts';

test('normalizeProviderUrl adds https, strips query key/action, and blocks SSRF targets', () => {
  const clean = normalizeProviderUrl('  panel.example.com/api/v2  ');
  assert.equal(clean.ok, true);
  assert.equal(clean.url, 'https://panel.example.com/api/v2');

  const stripped = normalizeProviderUrl('https://panel.example.com/api/v2?key=secret&action=services');
  assert.equal(stripped.ok, true);
  assert.equal(stripped.url, 'https://panel.example.com/api/v2');

  assert.equal(normalizeProviderUrl('http://127.0.0.1:3000/api').ok, false);
  assert.equal(normalizeProviderUrl('http://localhost/api/v2').ok, false);
  assert.equal(normalizeProviderUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(normalizeProviderUrl('http://192.168.1.50/api/v2').ok, false);
  assert.equal(normalizeProviderUrl('http://10.0.0.1/api/v2').ok, false);
  assert.equal(normalizeProviderUrl('https://user:pass@panel.example.com/api/v2').ok, false);
  assert.equal(normalizeProviderUrl('ftp://panel.example.com/api/v2').ok, false);
});

test('isPrivateOrBlockedIp detects IPv4 private ranges and IPv6/mapped loopback', () => {
  assert.equal(isPrivateOrBlockedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrBlockedIp('172.16.0.1'), true);
  assert.equal(isPrivateOrBlockedIp('172.32.0.1'), false);
  assert.equal(isPrivateOrBlockedIp('::1'), true);
  assert.equal(isPrivateOrBlockedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrBlockedIp('8.8.8.8'), false);
});

test('parseProviderJson handles UTF-8 BOM, HTML landing pages, and Cloudflare challenges', () => {
  const bomOk = parseProviderJson('\uFEFF {"balance":"45.20","currency":"USD"}', 200, 'application/json');
  assert.equal(bomOk.ok, true);

  const htmlFail = parseProviderJson('<!DOCTYPE html><html><body>Login</body></html>', 200, 'text/html');
  assert.equal(htmlFail.ok, false);
  if (!htmlFail.ok) {
    assert.equal(htmlFail.isHtml, true);
    assert.match(htmlFail.error, /\/api\/v2/);
  }

  const cfFail = parseProviderJson('<html><title>Just a moment...</title>Cloudflare</html>', 403, 'text/html');
  assert.equal(cfFail.ok, false);
  if (!cfFail.ok) {
    assert.equal(cfFail.isCloudflare, true);
  }
});

test('parseNumericField and parseBooleanFlag handle currency formatting and varied panel flags', () => {
  assert.equal(parseNumericField('$1,234.56'), 1234.56);
  assert.equal(parseNumericField('PKR 1,250.50'), 1250.5);
  assert.equal(parseNumericField('Rs. 500'), 500);
  assert.equal(parseNumericField('12.50 USD'), 12.5);
  assert.equal(parseNumericField('$12.50 USD'), 12.5);
  assert.equal(parseNumericField(' 0.45 '), 0.45);
  assert.equal(Number.isNaN(parseNumericField('not-a-number')), true);
  assert.equal(parseBooleanFlag('1'), true);
  assert.equal(parseBooleanFlag('yes'), true);
  assert.equal(parseBooleanFlag('false'), false);
  assert.equal(parseBooleanFlag(0), false);
});

test('extractProviderError ignores zero/none markers and unwraps nested error objects', () => {
  assert.equal(extractProviderError({ error: 0, balance: '10.00' }), null);
  assert.equal(extractProviderError({ error: '0', balance: '10.00' }), null);
  assert.equal(extractProviderError({ error: 'false', balance: '10.00' }), null);
  assert.equal(extractProviderError({ error: 'none', balance: '10.00' }), null);
  assert.equal(extractProviderError({ error: 'Invalid API key' }), 'Invalid API key');
  assert.equal(extractProviderError({ error: { message: 'Missing action parameter' } }), 'Missing action parameter');
  assert.equal(extractProviderError({ status: 'fail', msg: 'Action is required' }), 'Action is required');
});

test('parseProviderBalanceResponse supports standard, currency-tagged, and wrapped payloads', () => {
  const std = parseProviderBalanceResponse({ balance: '$18.50', currency: 'usd' }, 140);
  assert.deepEqual(std, { balance: 18.5, currency: 'USD', latencyMs: 140 });

  const pkrTagged = parseProviderBalanceResponse({ balance: 'PKR 1,250.50' }, 110);
  assert.deepEqual(pkrTagged, { balance: 1250.5, currency: 'PKR', latencyMs: 110 });

  const zero = parseProviderBalanceResponse({ balance: '0', currency: 'PKR' }, 95);
  assert.deepEqual(zero, { balance: 0, currency: 'PKR', latencyMs: 95 });

  const nested = parseProviderBalanceResponse({ data: { funds: '1,000.25', currency: 'INR' } }, 210);
  assert.deepEqual(nested, { balance: 1000.25, currency: 'INR', latencyMs: 210 });

  const resultWrapped = parseProviderBalanceResponse({ result: { wallet: '77.5', currency: 'EUR' } }, 180);
  assert.deepEqual(resultWrapped, { balance: 77.5, currency: 'EUR', latencyMs: 180 });
});

test('parseProviderServicesResponse unwraps arrays, objects, and normalizes broken min/max/rates', () => {
  const wrapped = parseProviderServicesResponse({
    services: [
      {
        service: 101,
        name: 'Instagram Followers',
        category: 'Instagram',
        type: 'Default',
        rate: '$1.25',
        min: '100',
        max: '50', // broken upstream max < min -> clamped to min
        refill: '1',
        dripfeed: '0',
        cancel: 'true',
      },
      {
        id: 'pkg-2',
        name: 'VIP Package',
        type: 'Package',
        price: '12.00',
        min: 0,
        max: 1,
      },
    ],
  });

  assert.equal(wrapped.length, 2);
  assert.equal(wrapped[0].providerServiceId, '101');
  assert.equal(wrapped[0].providerRatePer1000, 1.25);
  assert.equal(wrapped[0].min, 100);
  assert.equal(wrapped[0].max, 100);
  assert.equal(wrapped[0].refill, true);
  assert.equal(wrapped[0].cancel, true);

  assert.equal(wrapped[1].providerServiceId, 'pkg-2');
  assert.equal(wrapped[1].serviceType, 'Package');
  assert.equal(wrapped[1].min, 1);
  assert.equal(wrapped[1].category, 'General');
});

test('parseProviderOrderCreateResponse and status parsers handle panel variations', () => {
  assert.equal(parseProviderOrderCreateResponse({ order: 994821 }), '994821');
  assert.equal(parseProviderOrderCreateResponse({ data: { order_id: 'ORD-77' } }), 'ORD-77');

  const statusRow = parseProviderOrderStatusRow({
    status: 'In progress',
    start_count: '1,200',
    remains: '300',
    charge: '$0.85',
    currency: 'usd',
  });
  assert.deepEqual(statusRow, {
    status: 'In Progress',
    startCount: 1200,
    remains: 300,
    charge: 0.85,
    currency: 'USD',
  });

  const batch = parseProviderBatchStatusResponse(
    {
      '10': { status: 'Completed', start_count: '100', remains: '0' },
      '11': { error: 'Incorrect order ID' },
    },
    ['10', '11']
  );
  assert.equal(batch['10']?.status, 'Completed');
  assert.equal(batch['11'], undefined);
});

test('parseProviderServicesResponse supports object-map catalogs and object categories', () => {
  const mapped = parseProviderServicesResponse({
    '101': {
      name: 'YouTube Views',
      category: { name: 'YouTube' },
      rate_per_1k: '1.40',
      minimum: 50,
      maximum: 10000,
      drip_feed_active: 'yes',
    },
    '202': {
      name: 'Custom Comments IG',
      category: { title: 'Instagram' },
      price_per_1k: '$3.50',
      type: 'Custom Comments',
      min_quantity: 10,
      max_quantity: 500,
    },
  });

  assert.equal(mapped.length, 2);
  assert.equal(mapped[0].providerServiceId, '101');
  assert.equal(mapped[0].category, 'YouTube');
  assert.equal(mapped[0].providerRatePer1000, 1.4);
  assert.equal(mapped[0].min, 50);
  assert.equal(mapped[0].max, 10000);
  assert.equal(mapped[0].dripFeed, true);

  assert.equal(mapped[1].providerServiceId, '202');
  assert.equal(mapped[1].category, 'Instagram');
  assert.equal(mapped[1].serviceType, 'Custom Comments');
  assert.equal(mapped[1].providerRatePer1000, 3.5);
});

test('parseProviderOrderCreateResponse and batch status handle scalar and array shapes', () => {
  assert.equal(parseProviderOrderCreateResponse(88312), '88312');
  assert.equal(parseProviderOrderCreateResponse([{ orderId: 'ORD-551' }]), 'ORD-551');

  const arrayBatch = parseProviderBatchStatusResponse(
    [
      { order: '10', status: 'Completed', initial_count: '50', left: '0' },
      { order_id: '11', status: 'Partial', remains: '20', cost: '$0.40' },
    ],
    ['10', '11']
  );
  assert.equal(arrayBatch['10']?.status, 'Completed');
  assert.equal(arrayBatch['10']?.startCount, 50);
  assert.equal(arrayBatch['11']?.status, 'Partial');
  assert.equal(arrayBatch['11']?.charge, 0.4);
});

test('formatAvgTimeWithUnit always outputs explicit hour(s)/minute(s) units', () => {
  assert.equal(formatAvgTimeWithUnit('15'), '15 minutes');
  assert.equal(formatAvgTimeWithUnit('1'), '1 minute');
  assert.equal(formatAvgTimeWithUnit('60'), '1 hour');
  assert.equal(formatAvgTimeWithUnit('90'), '1 hour 30 minutes');
  assert.equal(formatAvgTimeWithUnit('120'), '2 hours');
  assert.equal(formatAvgTimeWithUnit('01:25'), '1 hour 25 minutes');
  assert.equal(formatAvgTimeWithUnit('00:15'), '15 minutes');
  assert.equal(formatAvgTimeWithUnit('02:00:00'), '2 hours');
  assert.equal(formatAvgTimeWithUnit('1h 30m'), '1 hour 30 minutes');
  assert.equal(formatAvgTimeWithUnit('30-60 mins'), '30–60 minutes');
  assert.equal(formatAvgTimeWithUnit('1-2 hrs'), '1–2 hours');
  assert.equal(formatAvgTimeWithUnit('10-20'), '10–20 minutes');
  assert.equal(formatAvgTimeWithUnit({ hours: 2, minutes: 5 }), '2 hours 5 minutes');
  assert.equal(formatAvgTimeWithUnit('N/A'), '');
  assert.equal(formatAvgTimeWithUnit('00:00'), '');
});

test('buildServiceDetailsDescription and parseProviderServicesResponse preserve refill policies and avgTime', () => {
  const desc = buildServiceDetailsDescription({
    description: 'High quality real followers.\nDo not change username.',
    refill_days: 30,
    start_time: '0-1 hour',
    speed: '5K/day',
  });
  assert.match(desc, /High quality real followers/);
  assert.match(desc, /Refill Policy: 30 days/);
  assert.match(desc, /Start Time: 0-1 hour/);
  assert.match(desc, /Speed: 5K\/day/);

  const parsed = parseProviderServicesResponse([
    {
      service: 501,
      name: 'Spotify Plays',
      category: 'Spotify',
      rate: '0.50',
      min: 100,
      max: 50000,
      average_time: '01:15',
      description: 'Organic plays.\nRefill: Lifetime refill guarantee.',
    },
    {
      service: 502,
      name: 'IG Likes',
      category: 'Instagram',
      rate: '0.20',
      min: 10,
      max: 10000,
      description: '<p><b>Avg. Time:</b> 2 Hours 10 Minutes</p><br>Refill: 30 days',
    },
    {
      service: 503,
      name: 'YT Views',
      category: 'YouTube',
      rate: '1.00',
      min: 100,
      max: 50000,
      average_time_seconds: 5400,
    },
  ]);
  assert.equal(parsed[0].avgTime, '1 hour 15 minutes');
  assert.match(parsed[0].description, /Lifetime refill guarantee/);
  assert.equal(parsed[1].avgTime, '2 hours 10 minutes');
  assert.doesNotMatch(parsed[1].description, /<b>|<p>|<br>/i);
  assert.equal(parsed[2].avgTime, '1 hour 30 minutes');
});
