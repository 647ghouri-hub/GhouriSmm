import type { OrderStatus, ServiceType } from '../types/smm.ts';
import { mapUpstreamOrderStatus } from './autoPurchase.ts';
import { safeSliceText } from './smm.ts';

export interface NormalizedProviderUrlResult {
  ok: boolean;
  url?: string;
  error?: string;
}

export interface ParsedBalanceResult {
  balance: number;
  currency: string;
  latencyMs: number;
}

export interface ParsedProviderService {
  providerServiceId: string;
  name: string;
  category: string;
  serviceType: ServiceType;
  description: string;
  providerRatePer1000: number;
  min: number;
  max: number;
  refill: boolean;
  dripFeed: boolean;
  cancel: boolean;
  avgTime?: string;
}

export interface ParsedOrderStatus {
  status: OrderStatus;
  startCount: number;
  remains: number;
  charge?: number;
  currency?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'ip6-localhost',
  'ip6-loopback',
]);

export function isPrivateOrBlockedIp(ipRaw: string): boolean {
  const ip = ipRaw.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;

  // Strip IPv6 zone index if present
  const zoneClean = ip.split('%')[0];

  // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1
  if (zoneClean.startsWith('::ffff:')) {
    const tail = zoneClean.slice(7);
    if (tail.includes('.')) {
      return isPrivateOrBlockedIp(tail);
    }
    const hexParts = tail.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateOrBlockedIp(ipv4);
      }
    }
  }

  // IPv4 dotted quad
  const v4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(zoneClean);
  if (v4Match) {
    const octets = v4Match.slice(1).map((n) => Number(n));
    if (octets.some((o) => o < 0 || o > 255)) return true;
    const [a, b] = octets;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 192 && b === 0 && octets[2] === 0) return true; // 192.0.0.0/24
    if (a >= 224) return true; // multicast/reserved
    return false;
  }

  // IPv6 checks
  if (zoneClean.includes(':')) {
    if (zoneClean === '::' || zoneClean === '::1') return true;
    // Link-local fe80::/10 (fe80..febf)
    if (/^fe[89ab][0-9a-f]:/i.test(zoneClean)) return true;
    // Unique local fc00::/7 (fc.. or fd..)
    if (/^f[cd][0-9a-f]{2}:/i.test(zoneClean)) return true;
    return false;
  }

  return false;
}

export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) {
    return true;
  }
  if (isPrivateOrBlockedIp(host)) return true;
  return false;
}

export function normalizeProviderUrl(
  rawUrl: string,
  options?: { allowLocalhostForTests?: boolean; preserveQuery?: boolean }
): NormalizedProviderUrlResult {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Provider API URL is required.' };
  }

  const hasExplicitScheme =
    /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//i.test(trimmed) ||
    /^(javascript|data|vbscript|file):/i.test(trimmed);
  const withScheme = hasExplicitScheme ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { ok: false, error: 'Invalid API endpoint URL. Example: https://provider.com/api/v2' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Provider URL must use https:// or http://.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Provider URL must not include embedded username/password credentials.' };
  }

  if (!options?.allowLocalhostForTests && isBlockedHostname(parsed.hostname)) {
    return { ok: false, error: 'Private, loopback, and internal network URLs are not permitted.' };
  }

  // Strip accidental trailing ?key=... if user pasted a full browser test URL
  if (!options?.preserveQuery && (parsed.searchParams.has('key') || parsed.searchParams.has('action'))) {
    parsed.search = '';
  }

  return { ok: true, url: parsed.toString() };
}

export function parseNumericField(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw !== 'string') return NaN;
  const noCommas = raw.trim().replace(/,/g, '');
  if (!noCommas) return NaN;
  const direct = Number(noCommas);
  if (Number.isFinite(direct)) return direct;
  const match =
    /^(?:(?:[$€£₹₨₺₽₩¥]|[A-Za-z]{2,6}\.?)\s*){0,2}([-+]?\d+(?:\.\d+)?)(?:\s*(?:[$€£₹₨₺₽₩¥]|[A-Za-z]{2,6})){0,2}$/.exec(
      noCommas
    );
  if (!match) return NaN;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : NaN;
}

export function parseBooleanFlag(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw === 1;
  if (typeof raw === 'string') {
    const s = raw.trim().toLowerCase();
    return s === '1' || s === 'true' || s === 'yes' || s === 'on';
  }
  return false;
}

export function mapProviderServiceType(rawType: unknown, dripFeedFlag: unknown): ServiceType {
  const s = String(rawType ?? '').toLowerCase();
  if (s.includes('package')) return 'Package';
  if (s.includes('comment')) return 'Custom Comments';
  if (s.includes('drip') || parseBooleanFlag(dripFeedFlag)) {
    return 'Drip-feed';
  }
  return 'Default';
}

export function stripBomAndTrim(text: string): string {
  return String(text || '').replace(/^\uFEFF/, '').trim();
}

export function parseProviderJson(
  rawText: string,
  httpStatus: number,
  contentType = ''
): { ok: true; data: unknown } | { ok: false; error: string; isHtml: boolean; isCloudflare: boolean } {
  const cleaned = stripBomAndTrim(rawText);
  if (!cleaned) {
    return {
      ok: false,
      error: `Provider returned an empty response (HTTP ${httpStatus}).`,
      isHtml: false,
      isCloudflare: false,
    };
  }

  try {
    return { ok: true, data: JSON.parse(cleaned) };
  } catch {
    const lower = cleaned.toLowerCase();
    const isHtml =
      contentType.toLowerCase().includes('text/html') ||
      lower.startsWith('<!doctype') ||
      lower.startsWith('<html') ||
      lower.includes('<head>') ||
      lower.includes('<body');
    const isCloudflare =
      lower.includes('cloudflare') ||
      lower.includes('just a moment') ||
      lower.includes('cf-browser-verification') ||
      lower.includes('attention required') ||
      lower.includes('enable javascript and cookies');

    if (isCloudflare) {
      return {
        ok: false,
        error: `Upstream provider blocked the request with Cloudflare/WAF protection (HTTP ${httpStatus}).`,
        isHtml: true,
        isCloudflare: true,
      };
    }

    if (isHtml) {
      return {
        ok: false,
        error: `Endpoint returned an HTML webpage instead of JSON (HTTP ${httpStatus}). Verify the API URL ends with the panel API path (usually /api/v2).`,
        isHtml: true,
        isCloudflare: false,
      };
    }

    const snippet = cleaned.replace(/\s+/g, ' ').slice(0, 140);
    return {
      ok: false,
      error: `Provider returned non-JSON response (HTTP ${httpStatus}): ${snippet}`,
      isHtml: false,
      isCloudflare: false,
    };
  }
}

const IGNORED_ERROR_VALUES = new Set(['', '0', 'false', 'none', 'null', 'ok', 'no error']);

export function extractProviderError(parsed: unknown): string | null {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;

  if (obj.error !== undefined && obj.error !== null && obj.error !== false && obj.error !== 0) {
    if (typeof obj.error === 'object' && !Array.isArray(obj.error)) {
      const errObj = obj.error as Record<string, unknown>;
      const nestedMsg = errObj.message ?? errObj.msg ?? errObj.error ?? errObj.detail;
      if (nestedMsg !== undefined && nestedMsg !== null && String(nestedMsg).trim() !== '') {
        return String(nestedMsg).trim();
      }
      const serialized = JSON.stringify(errObj);
      if (serialized && serialized !== '{}') return serialized;
    } else {
      const text = String(obj.error).trim();
      if (!IGNORED_ERROR_VALUES.has(text.toLowerCase())) {
        return text;
      }
    }
  }

  if (
    obj.status === 'error' ||
    obj.status === 'fail' ||
    obj.status === 'failed' ||
    obj.status === false ||
    obj.success === false
  ) {
    const msg = obj.message ?? obj.msg ?? obj.error_message ?? obj.reason ?? obj.detail;
    if (msg !== undefined && msg !== null && String(msg).trim() !== '') {
      return String(msg).trim();
    }
    return 'Upstream provider returned a failure response.';
  }
  return null;
}

function getCandidateContainers(obj: Record<string, unknown>): Record<string, unknown>[] {
  const list: Record<string, unknown>[] = [obj];
  for (const key of ['data', 'result', 'response', 'user', 'account']) {
    const candidate = obj[key];
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      list.push(candidate as Record<string, unknown>);
    }
  }
  return list;
}

export function parseProviderBalanceResponse(data: unknown, latencyMs: number): ParsedBalanceResult {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Provider balance response must be a JSON object.');
  }
  const obj = data as Record<string, unknown>;
  const containers = getCandidateContainers(obj);

  let rawBal: unknown = undefined;
  let balance = NaN;
  const balanceKeys = ['balance', 'funds', 'credit', 'credits', 'wallet', 'amount', 'money', 'user_balance'];
  for (const container of containers) {
    for (const k of balanceKeys) {
      if (container[k] !== undefined && container[k] !== null && container[k] !== '') {
        const parsedNum = parseNumericField(container[k]);
        if (Number.isFinite(parsedNum)) {
          rawBal = container[k];
          balance = parsedNum;
          break;
        }
      }
    }
    if (Number.isFinite(balance)) break;
  }

  if (!Number.isFinite(balance)) {
    throw new Error('Provider balance response is missing a numeric balance field.');
  }

  let rawCurrency: unknown = undefined;
  for (const container of containers) {
    if (container.currency !== undefined && container.currency !== null && String(container.currency).trim() !== '') {
      rawCurrency = container.currency;
      break;
    }
  }
  if (!rawCurrency && typeof rawBal === 'string') {
    const codeMatch = /\b(USD|PKR|INR|EUR|GBP|AED|SAR|USDT|TRY|RUB|CAD|AUD|BDT)\b/i.exec(rawBal);
    if (codeMatch) {
      rawCurrency = codeMatch[1];
    }
  }

  const currency = String(rawCurrency || 'USD').trim().toUpperCase().slice(0, 12) || 'USD';

  return {
    balance: Math.round(balance * 10000) / 10000,
    currency,
    latencyMs,
  };
}

function extractServicesRows(obj: Record<string, unknown>): unknown[] | null {
  for (const key of ['services', 'data', 'result', 'response', 'list']) {
    const val = obj[key];
    if (Array.isArray(val)) return val;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const nested = val as Record<string, unknown>;
      if (Array.isArray(nested.services)) return nested.services;
      if (Array.isArray(nested.list)) return nested.list;
      const entries = Object.entries(nested).filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v));
      if (entries.length > 0 && entries.length === Object.keys(nested).length) {
        return entries.map(([k, v]) => ({ ...(v as Record<string, unknown>), __mapKey: k }));
      }
    }
  }
  const entries = Object.entries(obj).filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v));
  if (entries.length > 0 && entries.length === Object.keys(obj).length) {
    return entries.map(([k, v]) => ({ ...(v as Record<string, unknown>), __mapKey: k }));
  }
  return null;
}

function pluralizeUnit(count: number, unit: 'hour' | 'minute' | 'second' | 'day'): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

export function formatAvgTimeWithUnit(raw: unknown): string {
  if (raw === undefined || raw === null) return '';

  if (typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    const days = Number(obj.days ?? obj.day ?? obj.d ?? 0);
    const hours = Number(obj.hours ?? obj.hour ?? obj.h ?? 0);
    const minutes = Number(obj.minutes ?? obj.minute ?? obj.mins ?? obj.min ?? obj.m ?? 0);
    const parts: string[] = [];
    if (Number.isFinite(days) && days > 0) parts.push(pluralizeUnit(Math.floor(days), 'day'));
    if (Number.isFinite(hours) && hours > 0) parts.push(pluralizeUnit(Math.floor(hours), 'hour'));
    if (Number.isFinite(minutes) && minutes > 0) parts.push(pluralizeUnit(Math.floor(minutes), 'minute'));
    return parts.join(' ').slice(0, 64);
  }

  let cleaned = String(raw)
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || /^(null|undefined|n\/a|na|none|-+|not\s*specified|unknown|tbd|\?)$/i.test(cleaned)) {
    return '';
  }

  // Handle HH:MM or HH:MM:SS formats (common in SMM panels like "01:25", "00:15", "02:30:00")
  const clockMatch = /^(\d{1,3}):(\d{1,2})(?::(\d{1,2}))?$/.exec(cleaned);
  if (clockMatch) {
    const hours = Number(clockMatch[1]);
    const mins = Number(clockMatch[2]);
    const secs = clockMatch[3] ? Number(clockMatch[3]) : 0;
    const parts: string[] = [];
    if (hours > 0) parts.push(pluralizeUnit(hours, 'hour'));
    if (mins > 0) parts.push(pluralizeUnit(mins, 'minute'));
    if (parts.length === 0) {
      if (secs > 0) return 'Less than 1 minute';
      return '';
    }
    return parts.join(' ').slice(0, 64);
  }

  // Handle bare integer like "15", "90", "120" -> always attach hours/minutes
  const bareNumMatch = /^(\d+(?:\.\d+)?)$/.exec(cleaned);
  if (bareNumMatch) {
    const totalMins = Math.round(Number(bareNumMatch[1]));
    if (!Number.isFinite(totalMins) || totalMins <= 0) return '';
    if (totalMins >= 60) {
      const h = Math.floor(totalMins / 60);
      const m = totalMins % 60;
      const parts = [pluralizeUnit(h, 'hour')];
      if (m > 0) parts.push(pluralizeUnit(m, 'minute'));
      return parts.join(' ').slice(0, 64);
    }
    return pluralizeUnit(totalMins, 'minute').slice(0, 64);
  }

  // Handle bare numeric range like "10-20" or "1 - 3" without unit
  const bareRangeMatch = /^(\d+)\s*[-–—to]+\s*(\d+)$/i.exec(cleaned);
  if (bareRangeMatch) {
    const a = Number(bareRangeMatch[1]);
    const b = Number(bareRangeMatch[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && b > 0) {
      if (a >= 60 && b >= 60 && a % 60 === 0 && b % 60 === 0) {
        return `${a / 60}–${b / 60} hours`.slice(0, 64);
      }
      return `${a}–${b} minutes`.slice(0, 64);
    }
  }

  // Normalize abbreviated time units into explicit hour(s) / minute(s)
  cleaned = cleaned
    .replace(/\b(\d+)\s*h(?:rs?|ours?)?\s*(\d+)\s*m(?:ins?|inutes?)?\b/gi, (_, h, m) => {
      const hn = Number(h);
      const mn = Number(m);
      const parts: string[] = [];
      if (hn > 0) parts.push(pluralizeUnit(hn, 'hour'));
      if (mn > 0) parts.push(pluralizeUnit(mn, 'minute'));
      return parts.join(' ');
    })
    .replace(/(\d+)\s*[-–—]\s*(\d+)\s*(?:hrs?|hr|hours?|h)\b/gi, '$1–$2 hours')
    .replace(/(\d+)\s*[-–—]\s*(\d+)\s*(?:mins?|min|minutes?|m)\b/gi, '$1–$2 minutes')
    .replace(/(\d+)\s*[-–—]\s*(\d+)\s*(?:days?|d)\b/gi, '$1–$2 days')
    .replace(/\b(\d+)\s*(?:hours?|hrs?|hr|h)\b/gi, (_, n) => pluralizeUnit(Number(n), 'hour'))
    .replace(/\b(\d+)\s*(?:minutes?|mins?|min|m)\b/gi, (_, n) => pluralizeUnit(Number(n), 'minute'))
    .replace(/\b(\d+)\s*(?:seconds?|secs?|sec|s)\b/gi, (_, n) => pluralizeUnit(Number(n), 'second'))
    .replace(/\b(\d+)\s*(?:days?|d)\b/gi, (_, n) => pluralizeUnit(Number(n), 'day'))
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned.slice(0, 64);
}

function normalizeTextValue(raw: unknown): string {
  if (raw === undefined || raw === null) return '';
  if (typeof raw === 'boolean' || typeof raw === 'number') return String(raw).trim();
  const s = String(raw).trim();
  if (!s || /^(null|undefined|n\/a|na|-+)$/i.test(s)) return '';
  return s;
}

function stripHtmlToText(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildServiceDetailsDescription(row: Record<string, unknown>): string {
  const rawDescSource = String(
    row.desc ??
      row.description ??
      row.details ??
      row.service_description ??
      row.service_desc ??
      row.note ??
      row.notes ??
      row.info ??
      ''
  );
  const rawDesc = stripHtmlToText(rawDescSource);

  const lower = rawDesc.toLowerCase();
  const extraLines: string[] = [];

  const maybeAppend = (label: string, valueRaw: unknown, dedupeKeyword: string) => {
    const val = normalizeTextValue(valueRaw);
    if (!val) return;
    if (lower.includes(dedupeKeyword)) return;
    extraLines.push(`${label}: ${stripHtmlToText(val)}`);
  };

  maybeAppend(
    'Refill Policy',
    row.refill_policy ?? row.refillPolicy ?? row.refill_period ?? row.refillPeriod ?? row.refill_time ?? row.refillTime,
    'refill'
  );
  const refillDaysVal = normalizeTextValue(row.refill_days ?? row.refillDays);
  if (refillDaysVal && !lower.includes('refill') && !extraLines.some((l) => l.startsWith('Refill'))) {
    extraLines.push(`Refill Policy: ${/^\d+$/.test(refillDaysVal) ? `${refillDaysVal} days` : refillDaysVal}`);
  }
  maybeAppend('Guarantee', row.guarantee ?? row.warranty, 'guarantee');
  maybeAppend('Start Time', row.start_time ?? row.startTime, 'start time');
  maybeAppend('Speed', row.speed ?? row.delivery_speed, 'speed');
  maybeAppend('Drop Rate', row.drop_rate ?? row.dropRate ?? row.drop, 'drop');
  maybeAppend('Quality', row.quality, 'quality');
  maybeAppend('Link Example', row.link_example ?? row.example_link ?? row.sample_link, 'example');

  const combined = [rawDesc, ...extraLines].filter(Boolean).join('\n').trim();
  return safeSliceText(combined, 1000);
}

function extractAvgTimeFromRow(row: Record<string, unknown>, description: string, name: string): string {
  const candidates: unknown[] = [
    row.average_time,
    row.avg_time,
    row.avgTime,
    row.averageTime,
    row.avgtime,
    row.avg_time_text,
    row.average_time_text,
    row.avg_delivery_time,
    row.average_delivery_time,
    row.avg_completion_time,
    row.average_completion_time,
    row.delivery_time,
    row.estimated_time,
    row.completion_time,
    row.processing_time,
    row.execution_time,
    row.duration,
    row.time,
    row.eta,
    row.avg,
    row.average,
  ];
  for (const cand of candidates) {
    const formatted = formatAvgTimeWithUnit(cand);
    if (formatted) return formatted;
  }

  // Handle explicit seconds/minutes numeric fields if provided
  const rawSeconds = parseNumericField(row.average_time_seconds ?? row.avg_time_seconds);
  if (Number.isFinite(rawSeconds) && rawSeconds > 0) {
    const totalMinutes = Math.max(1, Math.round(rawSeconds / 60));
    const formatted = formatAvgTimeWithUnit(totalMinutes);
    if (formatted) return formatted;
  }
  const rawMinutes = parseNumericField(row.average_time_minutes ?? row.avg_time_minutes ?? row.avg_mins);
  if (Number.isFinite(rawMinutes) && rawMinutes > 0) {
    const formatted = formatAvgTimeWithUnit(Math.round(rawMinutes));
    if (formatted) return formatted;
  }

  const timeInTextRegex =
    /(?:average|avg\.?)\s*(?:delivery\s*|completion\s*)?time\s*[:\-–—]\s*([^\n\r|•\]]{1,48})/i;
  if (description) {
    const descMatch = timeInTextRegex.exec(description);
    if (descMatch && descMatch[1]) {
      const formatted = formatAvgTimeWithUnit(descMatch[1]);
      if (formatted) return formatted;
    }
  }
  if (name) {
    const nameMatch = timeInTextRegex.exec(name);
    if (nameMatch && nameMatch[1]) {
      const formatted = formatAvgTimeWithUnit(nameMatch[1]);
      if (formatted) return formatted;
    }
  }

  return '';
}

export function parseProviderServicesResponse(data: unknown): ParsedProviderService[] {
  let rows: unknown[] | null = null;
  if (Array.isArray(data)) {
    rows = data;
  } else if (data && typeof data === 'object') {
    rows = extractServicesRows(data as Record<string, unknown>);
  }

  if (!rows) {
    throw new Error('Provider services response must be a JSON array or services list.');
  }

  const out: ParsedProviderService[] = [];
  for (const entry of rows) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const rawSvcId = row.service ?? row.id ?? row.service_id ?? row.serviceId ?? row.sid ?? row.__mapKey;
    const rawName = row.name ?? row.service_name ?? row.title;
    if (rawSvcId === undefined || rawSvcId === null || String(rawSvcId).trim() === '' || !rawName) {
      continue;
    }

    const minRaw = parseNumericField(row.min ?? row.min_order ?? row.min_quantity ?? row.minimum ?? row.min_qty);
    const maxRaw = parseNumericField(row.max ?? row.max_order ?? row.max_quantity ?? row.maximum ?? row.max_qty);
    const min = Number.isFinite(minRaw) ? Math.max(1, Math.floor(minRaw)) : 1;
    const max = Number.isFinite(maxRaw) ? Math.max(min, Math.floor(maxRaw)) : Math.max(min, 10000);

    const rateRaw = parseNumericField(
      row.rate ??
        row.price ??
        row.cost ??
        row.rate_per_1000 ??
        row.rate_per_1k ??
        row.price_per_1000 ??
        row.price_per_1k ??
        row.amount
    );
    const providerRatePer1000 = Number.isFinite(rateRaw) && rateRaw >= 0 ? Math.round(rateRaw * 10000) / 10000 : 0;

    let rawCategory: unknown = row.category ?? row.category_name ?? row.group;
    if (rawCategory && typeof rawCategory === 'object' && !Array.isArray(rawCategory)) {
      const catObj = rawCategory as Record<string, unknown>;
      rawCategory = catObj.name ?? catObj.title ?? catObj.category ?? 'General';
    }
    const category = safeSliceText(String(rawCategory || 'General').trim(), 80) || 'General';
    const name = safeSliceText(String(rawName).trim(), 240);
    if (!name) continue;

    const dripFeed = parseBooleanFlag(row.dripfeed ?? row.drip_feed ?? row.dripFeed ?? row.drip_feed_active);
    const description = buildServiceDetailsDescription(row);
    const avgTime = extractAvgTimeFromRow(row, description, name);

    out.push({
      providerServiceId: String(rawSvcId).trim().slice(0, 64),
      name,
      category,
      serviceType: mapProviderServiceType(row.type ?? row.service_type, dripFeed),
      description,
      providerRatePer1000,
      min,
      max,
      refill: parseBooleanFlag(row.refill),
      dripFeed,
      cancel: parseBooleanFlag(row.cancel),
      ...(avgTime ? { avgTime } : {}),
    });
  }

  return out;
}

export function parseProviderOrderCreateResponse(data: unknown): string {
  if (typeof data === 'number' && Number.isFinite(data)) {
    return String(data);
  }
  if (typeof data === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(data.trim())) {
    return data.trim();
  }
  if (Array.isArray(data) && data.length === 1) {
    return parseProviderOrderCreateResponse(data[0]);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Provider did not return a valid JSON order object.');
  }
  const obj = data as Record<string, unknown>;
  const containers = getCandidateContainers(obj);
  for (const container of containers) {
    const orderId = container.order ?? container.order_id ?? container.orderId ?? container.id;
    if (orderId !== undefined && orderId !== null && String(orderId).trim() !== '') {
      return String(orderId).trim();
    }
  }
  throw new Error('Provider did not return an order ID.');
}

export function parseProviderOrderStatusRow(data: unknown): ParsedOrderStatus {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Provider order status response was not a valid JSON object.');
  }
  const rawObj = data as Record<string, unknown>;
  const obj =
    rawObj.status === undefined && rawObj.data && typeof rawObj.data === 'object' && !Array.isArray(rawObj.data)
      ? (rawObj.data as Record<string, unknown>)
      : rawObj.status === undefined && rawObj.result && typeof rawObj.result === 'object' && !Array.isArray(rawObj.result)
        ? (rawObj.result as Record<string, unknown>)
        : rawObj;
  const startRaw = parseNumericField(obj.start_count ?? obj.startCount ?? obj.start ?? obj.initial_count);
  const remainsRaw = parseNumericField(obj.remains ?? obj.remaining ?? obj.left);
  const chargeRaw = parseNumericField(obj.charge ?? obj.cost);
  return {
    status: mapUpstreamOrderStatus(obj.status),
    startCount: Number.isFinite(startRaw) ? Math.max(0, Math.floor(startRaw)) : 0,
    remains: Number.isFinite(remainsRaw) ? Math.max(0, Math.floor(remainsRaw)) : 0,
    charge: Number.isFinite(chargeRaw) ? chargeRaw : undefined,
    currency: obj.currency ? String(obj.currency).trim().toUpperCase().slice(0, 12) : undefined,
  };
}

export function parseProviderBatchStatusResponse(
  data: unknown,
  requestedIds: string[]
): Record<string, ParsedOrderStatus> {
  if (Array.isArray(data)) {
    const out: Record<string, ParsedOrderStatus> = {};
    for (const item of data) {
      if (!item || typeof item !== 'object') continue;
      const row = item as Record<string, unknown>;
      const oid = String(row.order ?? row.order_id ?? row.id ?? '').trim();
      if (!oid || (requestedIds.length > 0 && !requestedIds.includes(oid))) continue;
      if (row.error) continue;
      out[oid] = parseProviderOrderStatusRow(row);
    }
    return out;
  }
  if (!data || typeof data !== 'object') {
    throw new Error('Provider batch status response was not an object map.');
  }
  const root = data as Record<string, unknown>;
  const map =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root.orders && typeof root.orders === 'object' && !Array.isArray(root.orders)
        ? (root.orders as Record<string, unknown>)
        : root.result && typeof root.result === 'object' && !Array.isArray(root.result)
          ? (root.result as Record<string, unknown>)
          : root;
  if (Array.isArray(root.orders)) {
    return parseProviderBatchStatusResponse(root.orders, requestedIds);
  }
  const out: Record<string, ParsedOrderStatus> = {};
  for (const id of requestedIds) {
    const row = map[id];
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    if ('error' in (row as Record<string, unknown>) && (row as Record<string, unknown>).error) continue;
    out[id] = parseProviderOrderStatusRow(row);
  }
  return out;
}
