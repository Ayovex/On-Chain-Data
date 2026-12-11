// Tracks every active HYPE TWAP on Hyperliquid, however long ago it started, with its exact filled amount.
//
// Hyperliquid has no public "all active TWAPs" list, so wallets are discovered two ways:
//   1. Hypurrscan's TWAP feed: every TWAP placed from now on (polled every 10 seconds).
//   2. Live HYPE trades: TWAP slices trade with an all-zero hash, so the taker of such a trade is a
//      wallet with a running TWAP. This finds TWAPs that started before tracking began, the first time
//      they fill a slice (every 30 seconds for most; very small TWAPs fill less often).
// Each wallet is then checked with Hyperliquid's own twapStates feed, the same data its trading screen
// uses: every TWAP the wallet has running, with its exact filled size. Wallets with active TWAPs are
// re-checked every minute. State is saved to disk so a restart keeps what was found.
import { readFile, writeFile } from 'node:fs/promises';

const WS = 'wss://api.hyperliquid.xyz/ws';
const PARALLEL = 4;              // Hyperliquid allows 10 wallets in user feeds at once; each check uses up to 2
const REFRESH_MS = 60_000;       // re-check wallets with active TWAPs
const RECHECK_MS = 3_600_000;    // a wallet seen on a TWAP trade without an active HYPE TWAP is re-checked after this
const ZERO_HASH = /^0x0+$/;

export function createTwapTracker({ file, getMarkets }) {
  let markets = { byCoin: new Map(), byId: new Map() };
  let active = new Map();        // user -> [twap records]
  let checked = new Map();       // user -> last check time
  let since = Date.now();
  const queue = new Map();       // user -> priority (lower runs first)
  const feedSeen = new Set();
  let socket = null;
  let socketOpen = false;
  let lastTradeAt = null;
  let errors = 0;

  // A separate socket answers "which TWAPs does this wallet have running": subscribe, take the snapshot, unsubscribe.
  let stateSocket = null;
  let stateReady = null;
  const waiting = new Map();
  function stateConnect() {
    stateReady = new Promise((resolve, reject) => {
      stateSocket = new WebSocket(WS);
      stateSocket.onopen = resolve;
      stateSocket.onerror = () => stateSocket.close();
      stateSocket.onclose = () => {
        reject(new Error('closed'));
        for (const [, pending] of waiting) pending.reject(new Error('closed'));
        waiting.clear();
        setTimeout(stateConnect, 3_000);
      };
      stateSocket.onmessage = event => {
        const message = JSON.parse(event.data);
        if (message.channel !== 'twapStates') return;
        const key = `${message.data.user.toLowerCase()}|${message.data.dex ?? ''}`;
        waiting.get(key)?.resolve(message.data.states ?? []);
        waiting.delete(key);
      };
    });
    stateReady.catch(() => {});
  }
  async function twapStates(user, dex) {
    await stateReady;
    const subscription = { type: 'twapStates', user, dex };
    const key = `${user}|${dex}`;
    try {
      return await new Promise((resolve, reject) => {
        waiting.set(key, { resolve, reject });
        stateSocket.send(JSON.stringify({ method: 'subscribe', subscription }));
        setTimeout(() => { if (waiting.delete(key)) reject(new Error('timeout')); }, 15_000);
      });
    } finally {
      if (stateSocket.readyState === 1) stateSocket.send(JSON.stringify({ method: 'unsubscribe', subscription }));
    }
  }

  function enqueue(user, priority) {
    const current = queue.get(user);
    if (current == null || priority < current) queue.set(user, priority);
  }

  // One wallet: its running HYPE TWAPs with their exact filled size. Main dex covers the perp and spot;
  // HIP-3 dexes with a HYPE market are asked separately.
  async function checkUser(user) {
    const dexes = ['', ...new Set([...markets.byCoin.keys()].filter(coin => coin.includes(':')).map(coin => coin.split(':')[0]))];
    const states = (await Promise.all(dexes.map(dex => twapStates(user, dex)))).flat();
    const now = Date.now();
    const records = [];
    for (const [twapId, state] of states) {
      const { coin, side, sz, executedSz, minutes, timestamp, reduceOnly, randomize, trigger } = state;
      if (!markets.byCoin.has(coin) || timestamp + minutes * 60_000 <= now) continue;
      const size = Number(sz);
      const executed = Math.min(size, Number(executedSz) || 0);
      // A TWAP still waiting for its trigger price is not trading yet.
      if (trigger != null && executed === 0) continue;
      records.push({ twapId, user, coin, ...markets.byCoin.get(coin), buy: side === 'B', size, executed,
        start: timestamp, end: timestamp + minutes * 60_000, minutes, reduceOnly, randomize, checkedAt: now, exact: true });
    }
    if (records.length) active.set(user, records);
    else active.delete(user);
    checked.set(user, now);
  }

  async function work() {
    for (;;) {
      try {
        // Due refreshes of wallets with active TWAPs.
        const now = Date.now();
        for (const [user, records] of active) {
          if (records.every(record => record.end <= now)) { active.delete(user); continue; }
          if (now - (checked.get(user) ?? 0) >= REFRESH_MS) enqueue(user, 1);
        }
        if (!queue.size) { await new Promise(resolve => setTimeout(resolve, 1_000)); continue; }
        const batch = [...queue.entries()].sort((a, b) => a[1] - b[1]).slice(0, PARALLEL).map(([user]) => user);
        for (const user of batch) queue.delete(user);
        const results = await Promise.allSettled(batch.map(checkUser));
        results.forEach((result, i) => { if (result.status === 'rejected') enqueue(batch[i], 1); });
        if (results.some(result => result.status === 'rejected')) throw new Error('check failed');
        errors = 0;
      } catch {
        errors++;
        await new Promise(resolve => setTimeout(resolve, Math.min(30_000, 2_000 * errors)));
      }
    }
  }

  async function pollFeed() {
    try {
      const response = await fetch('https://api.hypurrscan.io/twap/*', { signal: AbortSignal.timeout(15_000) });
      if (response.ok) {
        for (const row of await response.json()) {
          if (feedSeen.has(row.hash) || !markets.byId.has(row.action?.twap?.a)) continue;
          feedSeen.add(row.hash);
          // Hypurrscan marks some running TWAPs as ended (error), so every wallet is checked with Hyperliquid itself.
          if (row.time + row.action.twap.m * 60_000 > Date.now()) enqueue(row.user.toLowerCase(), 0);
        }
      }
    } catch { /* next poll retries */ }
    setTimeout(pollFeed, 10_000);
  }

  function connect() {
    socket = new WebSocket(WS);
    let ping;
    socket.onopen = () => {
      socketOpen = true;
      for (const coin of markets.byCoin.keys()) socket.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'trades', coin } }));
      ping = setInterval(() => socket.readyState === 1 && socket.send(JSON.stringify({ method: 'ping' })), 50_000);
    };
    socket.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.channel !== 'trades') return;
      for (const trade of message.data) {
        lastTradeAt = trade.time;
        if (!ZERO_HASH.test(trade.hash)) continue;
        const taker = (trade.side === 'B' ? trade.users[0] : trade.users[1])?.toLowerCase();
        if (!taker || active.has(taker) || Date.now() - (checked.get(taker) ?? 0) < RECHECK_MS) continue;
        enqueue(taker, 2);
      }
    };
    socket.onclose = () => {
      socketOpen = false;
      clearInterval(ping);
      setTimeout(connect, 5_000);
    };
    socket.onerror = () => socket.close();
  }

  async function save() {
    const cutoff = Date.now() - RECHECK_MS;
    const body = { since, active: [...active.values()].flat(), checked: [...checked].filter(([, time]) => time > cutoff) };
    await writeFile(file, JSON.stringify(body)).catch(() => {});
  }

  async function refreshMarkets() {
    try {
      const next = await getMarkets();
      const added = [...next.byCoin.keys()].filter(coin => !markets.byCoin.has(coin));
      markets = next;
      if (added.length && socketOpen) for (const coin of added) socket.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'trades', coin } }));
    } catch { /* keep the previous list */ }
  }

  return {
    async start() {
      try {
        const saved = JSON.parse(await readFile(file, 'utf8'));
        since = saved.since ?? since;
        for (const record of saved.active ?? []) {
          if (!active.has(record.user)) active.set(record.user, []);
          active.get(record.user).push(record);
          enqueue(record.user, 0);
        }
        checked = new Map(saved.checked ?? []);
      } catch { /* first run */ }
      while (!markets.byCoin.size) {
        await refreshMarkets();
        if (!markets.byCoin.size) await new Promise(resolve => setTimeout(resolve, 10_000));
      }
      setInterval(refreshMarkets, 600_000);
      setInterval(save, 30_000);
      stateConnect();
      connect();
      pollFeed();
      work();
    },
    snapshot() {
      const now = Date.now();
      return {
        rows: [...active.values()].flat().filter(record => record.end > now),
        since, socketOpen, lastTradeAt, queued: queue.size, wallets: checked.size,
      };
    },
  };
}
