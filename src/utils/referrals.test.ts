import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReferralCode,
  buildReferralShareUrl,
  computeReferralBonus,
  REFERRAL_BONUS_PERCENT,
  sanitizeReferralCode,
} from './referrals';

test('buildReferralCode returns deterministic uppercase alphanumeric code', () => {
  const c1 = buildReferralCode('abc123XYZ-789_000');
  const c2 = buildReferralCode('abc123XYZ-789_000');
  assert.equal(c1, c2);
  assert.match(c1, /^[A-Z0-9]{6,12}$/);
  assert.equal(buildReferralCode('u1'), buildReferralCode('u1'));
});

test('sanitizeReferralCode strips invalid characters and rejects short values', () => {
  assert.equal(sanitizeReferralCode('  ab-12_cd  '), 'AB12CD');
  assert.equal(sanitizeReferralCode('123'), '');
  assert.equal(sanitizeReferralCode(null), '');
  assert.equal(sanitizeReferralCode(undefined), '');
});

test('computeReferralBonus calculates 5% deposit bonus cleanly', () => {
  assert.equal(REFERRAL_BONUS_PERCENT, 5);
  assert.equal(computeReferralBonus(100), 5);
  assert.equal(computeReferralBonus(25), 1.25);
  assert.equal(computeReferralBonus(10.5), 0.525);
  assert.equal(computeReferralBonus(0), 0);
  assert.equal(computeReferralBonus(-50), 0);
  assert.equal(computeReferralBonus(100, 10), 10);
});

test('buildReferralShareUrl constructs /signup?ref=CODE link', () => {
  assert.equal(
    buildReferralShareUrl('GH1234AB', 'https://ghourismm.com/'),
    'https://ghourismm.com/signup?ref=GH1234AB'
  );
  assert.equal(
    buildReferralShareUrl('  gh1234ab ', 'https://ghourismm.com'),
    'https://ghourismm.com/signup?ref=GH1234AB'
  );
  assert.equal(buildReferralShareUrl('', 'https://ghourismm.com'), '');
});
