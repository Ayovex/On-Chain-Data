export const origin = 'https://tehcscreener.com';
export const windows = { '1d': '1D', '7d': '7D', '30d': '30D', all: 'All' };

const dayMs = 86_400_000;
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const precise = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const colors = ['#66dfbf', '#639cff', '#f5b568', '#b497f6', '#f98caa', '#59c7e9', '#cfdf76', '#de8d72', '#8eafe0', '#ee86d8', '#b5a98e', '#bbc6e6', '#42a995', '#9dcb9d', '#e988aa', '#7ba6fd', '#c88de2', '#9bb06d', '#ef887b'];

export const utc = day => Date.parse(`${day}T00:00:00Z`);
export const dateLabel = (day, long = false) => day ? (long ? fullDate : shortDate).format(utc(day)) : '—';
export const usd = value => Number.isFinite(value) ? `${value < 0 ? '−' : ''}$${compact.format(Math.abs(value))}` : '—';
export const usdFull = value => Number.isFinite(value) ? precise.format(value) : '—';
export const count = value => Number.isFinite(value) ? integer.format(value) : '—';
export const compactCount = value => Number.isFinite(value) ? compact.format(value) : '—';
export const percent = value => Number.isFinite(value) ? `${value.toFixed(1)}%` : '—';
export const nameOf = row => row.display_name || row.name || row.pad || row.app || row.chain;

export async function feed(name, params = {}, refresh = false) {
  const query = new URLSearchParams(params);
  if (refresh) query.set('refresh', '1');
  const response = await fetch(`/api/${name}?${query}`);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
  return result;
}

export function sum(values) {
  let result = null;
  for (const value of values) if (Number.isFinite(value)) result = (result ?? 0) + value;
  return result;
}

export function sumRows(rows, days) {
  return days.map((_, index) => sum(rows.map(row => row.values[index])));
}

export function series(rows, key, days) {
  return rows.map((row, index) => ({
    label: nameOf(row),
    color: colors[index % colors.length],
    values: days.map((_, i) => row[key]?.[i - (row.start ?? 0)] ?? null),
  }));
}

export function align(values, sourceDays, targetDays) {
  const byDay = new Map(sourceDays.map((day, i) => [day, values[i]]));
  return targetDays.map(day => byDay.get(day) ?? null);
}

export function cutoff(days, through) {
  return through ? days.filter(day => day <= through) : days;
}

export function windowIndexes(days, window) {
  const end = days.length - 1;
  if (window === 'all' || end < 0) return [0, end];
  const startTime = utc(days[end]) - (parseInt(window, 10) - 1) * dayMs;
  return [days.findIndex(day => utc(day) >= startTime), end];
}

export function buckets(days, start, end, granularity) {
  const result = [];
  for (let i = start; i <= end; i++) {
    const day = days[i];
    let key = day;
    if (granularity === 'monthly') key = day.slice(0, 7);
    if (granularity === 'weekly') {
      const time = utc(day);
      const weekday = new Date(time).getUTCDay();
      key = time - ((weekday + 6) % 7) * dayMs;
    }
    const last = result.at(-1);
    if (last?.key === key) {
      last.end = i;
      last.lastDay = day;
    } else {
      result.push({ key, start: i, end: i, firstDay: day, lastDay: day });
    }
  }
  return result;
}

export function aggregate(values, start, end, average = false) {
  let total = 0;
  let samples = 0;
  for (let i = start; i <= end; i++) {
    if (!Number.isFinite(values[i])) continue;
    total += values[i];
    samples++;
  }
  if (!samples) return null;
  return average ? total / samples : total;
}

export function tokenLabel(token) {
  if (token === 'unknown') return 'Unpriced / unknown';
  if (token === 'quote-pair') return 'Quote-to-quote';
  if (token?.length > 17) return `${token.slice(0, 8)}…${token.slice(-6)}`;
  return token || '—';
}

const metadata = new Map();
const lookups = new Map();
const tokenKey = ({ chain, token }) => `${chain}:${token?.startsWith('0x') ? token.toLowerCase() : token}`;

export function tokenInfo(row) {
  return metadata.get(tokenKey(row));
}

export async function enrichTokens(rows) {
  const groups = new Map();
  const waiting = new Set();
  for (const row of rows) {
    if (!/^[a-z][a-z0-9-]*$/i.test(row.chain) || !/^[a-z0-9]{20,90}$/i.test(row.token)) continue;
    const key = tokenKey(row);
    if (metadata.has(key)) continue;
    if (lookups.has(key)) {
      waiting.add(lookups.get(key));
      continue;
    }
    if (!groups.has(row.chain)) groups.set(row.chain, new Map());
    groups.get(row.chain).set(key, row);
  }
  for (const [chain, byKey] of groups) {
    const tokens = [...byKey.values()];
    for (let i = 0; i < tokens.length; i += 30) {
      const batch = tokens.slice(i, i + 30);
      const request = (async () => {
        const addresses = batch.map(row => row.token).join(',');
        const chainId = chain === 'bnb' ? 'bsc' : chain;
        const endpoint = `https://api.dexscreener.com/tokens/v1/${chainId}/${addresses}`;
        try {
          const response = await fetch(endpoint, { signal: AbortSignal.timeout(7000) });
          if (!response.ok) return;
          const result = await response.json();
          const pairs = Array.isArray(result) ? result : result.pairs || [];
          for (const row of batch) {
            const key = tokenKey(row);
            const matches = pairs.filter(pair => pair.baseToken && tokenKey({ chain, token: pair.baseToken.address }) === key);
            matches.sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0));
            metadata.set(key, matches[0] ?? null);
          }
        } catch {
          // Addresses remain usable if the optional token metadata is unavailable.
        }
      })().finally(() => batch.forEach(row => lookups.delete(tokenKey(row))));
      batch.forEach(row => lookups.set(tokenKey(row), request));
      waiting.add(request);
    }
  }
  await Promise.all(waiting);
}
