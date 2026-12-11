import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createTwapTracker } from './twap-tracker.mjs';
import registerClaudeFeeds from './feeds/claude.mjs';
import registerCodexFeeds from './feeds/codex.mjs';

// Private settings such as COINALYZE_API_KEY live in .env next to this file (never sent to the browser).
try {
  process.loadEnvFile(new URL('./.env', import.meta.url));
} catch {
  // No .env file yet: features that need a key stay off.
}

const upstream = 'https://tehcscreener.com';
const cache = new Map();
const pending = new Map();
const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/styles.css', ['styles.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/charts.js', ['charts.js', 'text/javascript']],
  ['/data.js', ['data.js', 'text/javascript']],
]);

function sourceFor(name, params) {
  const window = params.get('window') ?? '1d';
  if (!['1d', '7d', '30d', 'all'].includes(window)) return null;
  const mode = params.get('mode') === 'market' ? 'market' : 'asset';
  const grain = params.get('grain');
  const period = ['week', 'month'].includes(grain) ? `?grain=${grain}` : '';
  const sources = {
    'terminal-bots': '/api/v1/bots?window=all&group=bot',
    'terminal-chains': '/api/v1/bots?window=all&group=chain',
    'terminal-winners': `/api/bots/top-daily${period}`,
    'launchpad-charts': '/api/v1/launchpads/series?window=all',
    'launchpad-ranks': `/api/v1/launchpads?window=${window}`,
    'perp-charts': '/api/v1/perps?window=all&trim=1',
    'builder-charts': '/api/perps?window=all&trim=1&dex=hyperliquid',
    'market-oi-history': 'https://perpys.com/data/stats-daily.csv',
    'market-spot-history': 'https://api.llama.fi/summary/dexs/hyperliquid-spot-orderbook?excludeTotalDataChartBreakdown=true',
    'earn-history': 'https://api.llama.fi/protocol/hyperliquid-earn',
    'unit-tvl': 'https://api.llama.fi/protocol/unit',
    'market-spot-fees': 'https://api.llama.fi/summary/fees/hyperliquid-spot-orderbook?excludeTotalDataChartBreakdown=true',
    'perp-markets': `/api/perps/markets?window=${window}&top=100&by=${mode}`,
    'fomo-spot': `/api/bot/fomo?window=${window}`,
    'fomo-perps': '/api/v1/bots/fomo/perps',
    'fomo-positions': '/api/bot/fomo/perps/positions',
    'fomo-perp-day': '/api/bot/fomo/perps/markets?window=1d',
    'fomo-winners': `/api/bot/fomo/top-daily${period}`,
  };
  return Object.hasOwn(sources, name) ? sources[name] : null;
}

async function getFeed(path, refresh, headers = {}, body = null, ttl = 180_000) {
  const url = new URL(path, upstream);
  const key = body ? `${url.href} ${body}` : url.href;
  const saved = cache.get(key);
  if (!refresh && saved && Date.now() - saved.timestamp < ttl) return saved;
  if (pending.has(key)) return pending.get(key);

  const request = (async () => {
    let response;
    for (let attempt = 1; ; attempt++) {
      try {
        response = await fetch(url, body ? { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(20_000) }
          : { headers, signal: AbortSignal.timeout(20_000) });
        break;
      } catch (error) {
        // The first connection after startup sometimes fails; one retry covers it.
        if (attempt >= 2) throw error;
      }
    }
    if (!response.ok) throw new Error(`${url.hostname} returned HTTP ${response.status}`);
    const data = url.pathname.endsWith('.csv') ? await response.text() : await response.json();
    const fresh = { data, timestamp: Date.now() };
    cache.set(key, fresh);
    return fresh;
  })().finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

// HYPE spot volume on every exchange Coinalyze tracks: its market list plus one daily OHLCV request.
// The API key is sent as a header from here only; the browser never sees it.
const coinalyzeFrom = Date.parse('2024-11-01T00:00:00Z') / 1000;
async function hypeSpot(refresh) {
  const key = process.env.COINALYZE_API_KEY?.trim();
  if (!key) throw new Error('Add your Coinalyze API key to the .env file, then restart the server.');
  const api = path => getFeed(`https://api.coinalyze.net/v1${path}`, refresh, { api_key: key });
  const [{ data: markets }, { data: exchanges }] = await Promise.all([api('/spot-markets'), api('/exchanges')]);
  const names = new Map(exchanges.map(row => [row.code, row.name]));
  const hype = markets.filter(row => row.base_asset === 'HYPE');
  if (!hype.length) throw new Error('Coinalyze lists no HYPE spot markets.');
  const to = Math.floor(Date.now() / 86_400_000) * 86_400;
  const symbols = hype.map(row => row.symbol).join(',');
  const result = await api(`/ohlcv-history?symbols=${encodeURIComponent(symbols)}&interval=daily&from=${coinalyzeFrom}&to=${to}`);
  return { timestamp: result.timestamp, data: {
    markets: hype.map(row => ({ symbol: row.symbol, exchange: names.get(row.exchange) ?? row.exchange, quote: row.quote_asset })),
    history: result.data,
  } };
}

// Hyperliquid Earn (app.hyperliquid.xyz/earn): pool-wide supplied and borrowed per asset, from the
// public info API. Token names come from spotMeta. It is a live snapshot; the API keeps no history.
async function hyperliquidLending(refresh) {
  const info = type => getFeed('https://api.hyperliquid.xyz/info', refresh, {}, JSON.stringify({ type }));
  const [reserves, meta] = await Promise.all([info('allBorrowLendReserveStates'), info('spotMeta')]);
  const names = new Map(meta.data.tokens.map(token => [token.index, token.name]));
  return { timestamp: reserves.timestamp, data: reserves.data.map(([token, state]) => ({
    token, name: names.get(token) ?? `Token ${token}`, price: Number(state.oraclePx),
    supplied: Number(state.totalSupplied), borrowed: Number(state.totalBorrowed),
  })) };
}

const hypurrscan = 'https://api.hypurrscan.io';
const hlInfo = (type, refresh, extra = {}, ttl) => getFeed('https://api.hyperliquid.xyz/info', refresh, {}, JSON.stringify({ type, ...extra }), ttl);

async function hypePriceHistory(refresh) {
  const dayMs = 86_400_000;
  const endTime = (Math.floor(Date.now() / dayMs) + 1) * dayMs;
  // @107 is the HYPE/USDC spot order book on mainnet.
  const req = { coin: '@107', interval: '1d', startTime: Date.UTC(2024, 10, 29), endTime };
  const { data, timestamp } = await hlInfo('candleSnapshot', refresh, { req });
  return { timestamp, data: data.map(candle => ({
    day: new Date(candle.t).toISOString().slice(0, 10),
    open: Number(candle.o), high: Number(candle.h), low: Number(candle.l), close: Number(candle.c),
  })).filter(candle => candle.low > 0 && candle.low <= Math.min(candle.open, candle.close)
    && candle.high >= Math.max(candle.open, candle.close) && Number.isFinite(candle.high)) };
}

// The user's wallet labels (labels.json, an "ender-traders" export, kept private and out of git).
// Re-read whenever the file changes, so a new export is picked up without a restart.
let labelCache = { mtime: -1, map: new Map() };
const unmangle = text => typeof text === 'string'
  ? text.replaceAll('â€¦', '…').replaceAll('â€™', '’').replaceAll('â€“', '–') : text;
async function labelIndex() {
  const file = new URL('./labels.json', import.meta.url);
  let info;
  try { info = await stat(file); } catch { return new Map(); }
  if (info.mtimeMs !== labelCache.mtime) {
    const map = new Map();
    for (const trader of JSON.parse(await readFile(file, 'utf8')).traders ?? []) {
      for (const wallet of trader.wallets ?? []) {
        if (!wallet.address) continue;
        map.set(wallet.address.toLowerCase(), {
          name: unmangle(trader.name), label: unmangle(wallet.label) || null,
          confidence: wallet.tags?.find(tag => tag.startsWith('conf:'))?.slice(5) ?? null,
        });
      }
    }
    labelCache = { mtime: info.mtimeMs, map };
  }
  return labelCache.map;
}

// HYPE unstaking queue, as on hypurrscan.io/staking#unstaking: each entry's time is when it unlocks
// (7 days after the unstake). Entries already unlocked are dropped, like Hypurrscan does.
async function hypeUnstaking(refresh) {
  const [queue, mids, labels] = await Promise.all([getFeed(`${hypurrscan}/unstakingQueue`, refresh), hlInfo('allMids', refresh), labelIndex()]);
  const now = Date.now();
  const entries = queue.data.filter(row => row.time > now).map(row => ({ time: row.time, user: row.user.toLowerCase(), hype: row.wei / 1e8 }));
  const matched = {};
  for (const { user } of entries) if (labels.has(user)) matched[user] = labels.get(user);
  return { timestamp: queue.timestamp, data: { price: Number(mids.data.HYPE), entries, labels: matched, labelCount: labels.size } };
}

// Every HYPE market: the main perp, each HYPE spot pair and HIP-3 HYPE perps (asset id 100000 + dex × 10000 + index).
async function hypeMarkets() {
  const [perpMetas, spot] = await Promise.all([hlInfo('allPerpMetas', false, {}, 600_000), hlInfo('spotMeta', false, {}, 600_000)]);
  const byCoin = new Map();
  const byId = new Map();
  perpMetas.data.forEach((meta, dex) => meta.universe.forEach((asset, index) => {
    if (asset.name.split(':').pop() !== 'HYPE') return;
    byCoin.set(asset.name, { market: dex ? 'HIP-3' : 'Perp', pair: dex ? asset.name : 'HYPE-USD' });
    byId.set(dex ? 100000 + dex * 10000 + index : index, asset.name);
  }));
  const tokens = new Map(spot.data.tokens.map(token => [token.index, token.name]));
  for (const pair of spot.data.universe) {
    if (tokens.get(pair.tokens[0]) !== 'HYPE') continue;
    byCoin.set(pair.name, { market: 'Spot', pair: `HYPE/${tokens.get(pair.tokens[1])}` });
    byId.set(10000 + pair.index, pair.name);
  }
  return { byCoin, byId };
}

const twapTracker = createTwapTracker({ file: new URL('./twap-state.json', import.meta.url), getMarkets: hypeMarkets });
twapTracker.start();

// All active HYPE TWAPs from the tracker (twap-tracker.mjs), valued at each market's live price.
async function hypeTwaps(refresh) {
  const [mids, labels] = await Promise.all([hlInfo('allMids', refresh, {}, 5_000), labelIndex()]);
  const snapshot = twapTracker.snapshot();
  const hype = Number(mids.data.HYPE);
  const dexes = [...new Set(snapshot.rows.filter(row => row.coin.includes(':')).map(row => row.coin.split(':')[0]))];
  const dexMids = Object.fromEntries(await Promise.all(dexes.map(async dex => [dex, (await hlInfo('allMids', refresh, { dex }, 5_000).catch(() => ({ data: {} }))).data])));
  const priceOf = coin => {
    const price = Number(coin.includes(':') ? dexMids[coin.split(':')[0]]?.[coin] : mids.data[coin]);
    return Number.isFinite(price) && price > 0 ? price : hype;
  };
  const rows = snapshot.rows.map(row => ({ ...row, price: priceOf(row.coin), label: labels.get(row.user) ?? null }));
  return { timestamp: Date.now(), data: { price: hype, rows, tracker: { since: snapshot.since, socketOpen: snapshot.socketOpen,
    lastTradeAt: snapshot.lastTradeAt, queued: snapshot.queued, wallets: snapshot.wallets } } };
}

// hl.eco charts: Claude and Codex each keep their own data feeds in feeds/<name>.mjs.
// Feed names there must start with "claude-" or "codex-" so they never clash with each other or the base feeds.
const feedKit = { getFeed, hlInfo, labelIndex, hypeMarkets };
const authorFeeds = { sources: {}, special: {} };
for (const [prefix, register] of [['claude-', registerClaudeFeeds], ['codex-', registerCodexFeeds]]) {
  const { sources = {}, special = {} } = register(feedKit) ?? {};
  for (const [name, value] of Object.entries(sources)) if (name.startsWith(prefix)) authorFeeds.sources[name] = value;
  for (const [name, value] of Object.entries(special)) if (name.startsWith(prefix)) authorFeeds.special[name] = value;
}

function json(reply, status, body) {
  reply.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  reply.end(JSON.stringify(body));
}

const server = createServer(async (request, reply) => {
  if (request.method !== 'GET') return json(reply, 405, { error: 'Method not allowed' });
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    const name = url.pathname.slice(5);
    const refresh = url.searchParams.get('refresh') === '1';
    const authorSource = authorFeeds.sources[name];
    const path = sourceFor(name, url.searchParams) ?? (typeof authorSource === 'function' ? authorSource(url.searchParams) : authorSource ?? null);
    const special = { 'hype-spot': hypeSpot, 'hype-price': hypePriceHistory, 'hl-lending': hyperliquidLending,
      'hype-unstaking': hypeUnstaking, 'hype-twaps': hypeTwaps, ...authorFeeds.special };
    const own = Object.hasOwn(special, name);
    if (!path && !own) return json(reply, 404, { error: 'Unknown data feed' });
    try {
      return json(reply, 200, own ? await special[name](refresh, url.searchParams) : await getFeed(path, refresh));
    } catch (error) {
      return json(reply, 502, { error: error.message });
    }
  }

  const author = url.pathname.match(/^\/hl\/(claude|codex)\.js$/);
  const file = author ? [`hl/${author[1]}.js`, 'text/javascript'] : files.get(url.pathname);
  if (!file) return json(reply, 404, { error: 'Not found' });
  try {
    const bytes = await readFile(new URL(`./public/${file[0]}`, import.meta.url));
    reply.writeHead(200, { 'Content-Type': `${file[1]}; charset=utf-8`, 'Cache-Control': 'no-cache' });
    reply.end(bytes);
  } catch (error) {
    console.error(error.message);
    json(reply, 500, { error: 'Dashboard file unavailable' });
  }
});

const port = Number(process.env.PORT || 4173);
server.listen(port, '127.0.0.1', () => {
  console.log(`Daily Desk is running at http://127.0.0.1:${server.address().port}`);
});
