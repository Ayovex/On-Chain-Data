// Claude's server-side data feeds for the hl.eco section. Only Claude edits this file.
//
// Return { sources, special }. Every name must start with "claude-".
//   sources: { 'claude-name': 'https://upstream/url' }  (or a function (params) => url). Fetched and cached for 3 minutes.
//   special: { 'claude-name': async (refresh, params) => ({ timestamp, data }) } for anything that needs combining.
// kit: getFeed(url, refresh, headers, body, ttlMs), hlInfo(type, refresh, extraBody, ttlMs), labelIndex(), hypeMarkets().
//
// Sources used here (all public):
//   Qwantify team-wallet API        team unlocks, month by month (the source hl.eco credits)
//   Hyperliquid info API            tokenDetails (supply), AF balances + fills, validatorSummaries, aqav2InterestHistory, candles
//   DefiLlama label breakdown       daily protocol revenue by source
//   ASXN data API                   AF daily buybacks (from fills), validator stake history (what hyperscreener charts)
//   Hypurrscan holdersAtTime        exact staked / AF balances at past moments
//   hypeburn.fun                    HyperEVM gas burnt (what hl.eco uses)
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const DAY = 86_400_000;
const HYPE_TOKEN = '0x0d01dc56dcaaca66ad901c959b4011ec';
const AF = '0xfefefefefefefefefefefefefefefefefefefefe';
const HYPER_LABS = '0x43e9abea1910387c4292bca4b94de81462f8a251';
const GENESIS = Date.UTC(2024, 10, 29, 6, 45);
const CACHE_DIR = new URL('../tools/.cache/', import.meta.url);
const SNAPSHOT_FILE = new URL('claude-hype-snapshots.json', CACHE_DIR);

const dayOf = time => new Date(time).toISOString().slice(0, 10);
const dayStart = day => Date.parse(`${day}T00:00:00Z`);
const num = value => Number(value) || 0;

async function fetchJson(url, timeout = 90_000) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
      if (!response.ok) throw new Error(`${new URL(url).hostname} returned HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      if (attempt >= 3) throw error;
      await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
    }
  }
}

export default function register(kit) {
  const { getFeed, hlInfo, hypeMarkets } = kit;

  // ---------- Past balances from Hypurrscan, saved to disk because past snapshots never change ----------
  let snapshots = { staked: {}, spot: {}, afFillDays: {} };
  let snapshotJob = null;
  let snapshotStatus = { done: 0, total: 0, running: false, error: null };
  const ready = (async () => {
    try { snapshots = { ...snapshots, ...JSON.parse(await readFile(SNAPSHOT_FILE, 'utf8')) }; } catch { /* first run */ }
  })();
  let saveTimer = null;
  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      await mkdir(CACHE_DIR, { recursive: true });
      await writeFile(SNAPSHOT_FILE, JSON.stringify(snapshots));
    }, 1500);
  };

  // Staked snapshots: every day since staking began (newest first, so recent history is ready soonest).
  // Spot snapshots (for the Assistance Fund before ASXN's buyback history starts): Mondays and month starts.
  function schedule() {
    const today = dayStart(dayOf(Date.now()));
    const staked = [];
    for (let t = Date.UTC(2024, 11, 30); t <= today; t += DAY) {
      staked.push(dayOf(t));
    }
    const spot = new Set([dayOf(GENESIS)]);
    // Every day from launch to the start of ASXN's daily buyback history, so the Daily view covers it too.
    for (let t = Date.UTC(2024, 10, 30); t <= Date.UTC(2025, 2, 20); t += DAY) spot.add(dayOf(t));
    spot.add('2025-03-20');
    return { staked, spot: [...spot] };
  }

  async function takeSnapshot(kind, day) {
    // Genesis is read just after the 06:45 UTC launch; every other point is 00:00 UTC of that day.
    const time = day === dayOf(GENESIS) ? GENESIS + 30 * 60_000 : dayStart(day);
    const token = kind === 'staked' ? 'stakedHYPE' : 'HYPE';
    const result = await fetchJson(`https://api.hypurrscan.io/holdersAtTime/${token}/${Math.floor(time / 1000)}`, 120_000);
    const holders = result.holders || {};
    if (kind === 'staked') {
      let total = 0;
      for (const value of Object.values(holders)) total += num(value);
      snapshots.staked[day] = { at: result.lastUpdate * 1000, total, hyperLabs: num(holders[HYPER_LABS]), holders: Object.keys(holders).length };
    } else {
      snapshots.spot[day] = { at: result.lastUpdate * 1000, af: num(holders[AF]), hyperLabs: num(holders[HYPER_LABS]) };
    }
  }

  function startSnapshots() {
    if (snapshotJob) return snapshotJob;
    snapshotJob = (async () => {
      await ready;
      const plan = schedule();
      const todo = [
        ...plan.spot.filter(day => !snapshots.spot[day]).map(day => ['spot', day]),
        // Newest first, so the recent daily history fills in before the old weekly points.
        ...plan.staked.filter(day => !snapshots.staked[day]).reverse().map(day => ['staked', day]),
      ];
      snapshotStatus = { done: 0, total: todo.length, running: true, error: null };
      for (const [kind, day] of todo) {
        try {
          await takeSnapshot(kind, day);
          snapshotStatus.done++;
          save();
        } catch (error) {
          snapshotStatus.error = error.message;
        }
        await new Promise(resolve => setTimeout(resolve, 400));
      }
      snapshotStatus.running = false;
    })().finally(() => { snapshotJob = null; });
    return snapshotJob;
  }
  setTimeout(startSnapshots, 8000);
  // Pick up each new day's snapshot.
  setInterval(startSnapshots, 3 * 3600_000).unref?.();

  // ---------- Shared pieces ----------
  const tokenDetails = refresh => hlInfo('tokenDetails', refresh, { tokenId: HYPE_TOKEN }, 60_000).then(r => r.data);

  async function priceHistory(refresh) {
    const req = { coin: '@107', interval: '1d', startTime: Date.UTC(2024, 10, 29), endTime: (Math.floor(Date.now() / DAY) + 1) * DAY };
    const { data } = await hlInfo('candleSnapshot', refresh, { req }, 600_000);
    const prices = {};
    for (const candle of data) prices[dayOf(candle.t)] = { close: num(candle.c), typical: (num(candle.h) + num(candle.l) + num(candle.c)) / 3 };
    return prices;
  }

  // Every fill the Assistance Fund made buying HYPE on a HYPE spot book since `from` (the API keeps the latest 10,000).
  async function afFills(from, refresh) {
    const { byCoin } = await hypeMarkets();
    const books = new Set([...byCoin].filter(([, market]) => market.market === 'Spot').map(([coin]) => coin));
    const fills = [];
    let start = from;
    for (let page = 0; page < 8; page++) {
      const { data } = await hlInfo('userFillsByTime', refresh, { user: AF, startTime: start, aggregateByTime: true }, 60_000);
      if (!data.length) break;
      fills.push(...data);
      start = Math.max(...data.map(fill => fill.time)) + 1;
      if (data.length < 2000) break;
    }
    const buys = fills.filter(fill => fill.side === 'B' && books.has(fill.coin));
    return { buys, earliest: fills.length ? Math.min(...fills.map(fill => fill.time)) : null };
  }

  // ---------- Team unlocks (Qwantify) ----------
  async function teamUnlocks(refresh) {
    const base = 'https://api.qwantify.io/api/team-wallets';
    const [{ data: list }, token] = await Promise.all([getFeed(`${base}/months`, refresh, {}, null, 600_000), tokenDetails(refresh)]);
    const price = num(token.midPx);
    const details = await Promise.all(list.months.map(month => getFeed(`${base}/months/${month.id}`, refresh, {}, null, 600_000)));
    const months = details.map(({ data }) => {
      const wallets = data.wallets || [];
      const total = key => wallets.reduce((sum, row) => sum + num(row[key]), 0);
      const heldTotal = total('currentTotalBalance');
      return {
        id: data.month.id, label: data.month.label, startAt: data.month.startAt, endAt: data.month.endAt,
        walletCount: data.month.walletCount, lastCheckedAt: data.month.lastCheckedAt,
        distributed: num(data.totals.distributedFromHyperLabs),
        sentOut: num(data.totals.sentOutTotal), sentOutUsd: num(data.totals.sentOutUsd),
        sold: num(data.totals.soldToken), soldUsd: num(data.totals.soldUsd),
        heldSpot: total('currentBalance'), heldStaked: total('currentStakedBalance'), heldTotal,
        emptyWallets: wallets.filter(row => num(row.currentTotalBalance) <= 0).length,
      };
    }).sort((a, b) => a.startAt.localeCompare(b.startAt));
    return { timestamp: Date.now(), data: { months, price, source: 'https://www.qwantify.io/app/team-wallets' } };
  }

  // ---------- Revenue (DefiLlama label breakdown + Hyperliquid's own AQAv2 reserve-yield record) ----------
  const revenueLabels = {
    'Perp Fees': 'perp', 'Spot Fees': 'spot', 'Outcome Fees': 'outcome', 'Order Priority Fees': 'priority',
    'Gossip Priority Fees': 'gossip', 'Spot Deployment Auction Burns': 'spotAuction',
  };
  async function revenue(refresh) {
    const [{ data: labels, timestamp }, { data: aqa }, gas] = await Promise.all([
      getFeed('https://api.llama.fi/v2/chart/fees/protocol/hyperliquid/label-breakdown?dataType=dailyRevenue', refresh, {}, null, 900_000),
      hlInfo('aqav2InterestHistory', refresh, { token: 0 }, 600_000),
      // HyperEVM gas burnt (base + priority fees), in USD per day. Converted at each day's HYPE price it totals within
      // 0.3% of hypeburn.fun's on-chain HYPE count, so it is used as is.
      getFeed('https://api.llama.fi/summary/fees/hyperliquid-l1?dataType=dailyRevenue', refresh, {}, null, 900_000).then(r => r.data).catch(() => null),
    ]);
    const byDay = new Map();
    const unknown = new Set();
    for (const [time, parts] of labels) {
      const row = { date: dayOf(time * 1000) };
      for (const [label, value] of Object.entries(parts)) {
        if (label === 'AQAv2 - USDC Yields') continue; // replaced by Hyperliquid's own daily record below
        const key = revenueLabels[label];
        if (!key) { unknown.add(label); continue; }
        row[key] = (row[key] || 0) + num(value);
      }
      byDay.set(row.date, row);
    }
    const lastLlama = [...byDay.keys()].sort().at(-1);
    for (const [time, value] of gas?.totalDataChart ?? []) {
      const date = dayOf(time * 1000);
      if (date > lastLlama) continue;
      const row = byDay.get(date) ?? { date };
      row.hyperevmGas = num(value);
      byDay.set(date, row);
    }
    const yieldDays = aqa.filter(([, row]) => row.active === true).map(([date, row]) => ({ date, interest: num(row.interest), rate: num(row.effectiveRate), supply: num(row.usdcSupply) }));
    for (const day of yieldDays) {
      if (day.date > lastLlama) continue; // keep every series on complete days only
      const row = byDay.get(day.date) ?? { date: day.date };
      row.reserveYield = day.interest;
      byDay.set(day.date, row);
    }
    const days = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
    const latest = yieldDays.at(-1);
    return { timestamp, data: {
      days, through: lastLlama, unknownLabels: [...unknown], gasAvailable: !!gas,
      reserveYield: {
        accrued: yieldDays.reduce((sum, day) => sum + day.interest, 0),
        annualized: latest ? 365.25 * latest.interest : null,
        latest, since: yieldDays[0]?.date, days: yieldDays.length,
      },
    } };
  }

  // ---------- Assistance Fund buybacks, one row per UTC day ----------
  async function buybacks(refresh) {
    await ready;
    const [{ data: asxn }, prices] = await Promise.all([
      getFeed('https://api-data.asxn.xyz/api/data/hl-buybacks', refresh, {}, null, 900_000),
      priceHistory(refresh),
    ]);
    const days = new Map();
    // Before ASXN's history (20 Mar 2025): change in the AF's HYPE balance between Hypurrscan snapshots.
    const spot = Object.entries(snapshots.spot).sort(([a], [b]) => a.localeCompare(b));
    for (let i = 1; i < spot.length; i++) {
      const [startDay, from] = spot[i - 1];
      const [endDay, to] = spot[i];
      let typical = 0;
      let count = 0;
      for (let t = dayStart(startDay); t < dayStart(endDay); t += DAY) {
        const price = prices[dayOf(t)];
        if (price) { typical += price.typical; count++; }
      }
      const hype = to.af - from.af;
      days.set(startDay, { date: startDay, hype, usd: count ? hype * typical / count : null, approx: true, until: endDay });
    }
    const asxnRows = Array.isArray(asxn) ? asxn : [];
    for (const row of asxnRows) {
      const date = row.date.slice(0, 10);
      days.set(date, { date, hype: num(row.sz), usd: num(row.ntl), source: 'asxn' });
    }
    // After ASXN's last day: the AF's own fills from Hyperliquid, kept on disk once a day is complete.
    const lastAsxn = asxnRows.length ? asxnRows.at(-1).date.slice(0, 10) : '2025-03-19';
    const from = dayStart(lastAsxn) + DAY;
    const { buys, earliest } = await afFills(from, refresh);
    const fresh = new Map();
    for (const fill of buys) {
      const date = dayOf(fill.time);
      const row = fresh.get(date) ?? { date, hype: 0, usd: 0, fills: 0, source: 'fills' };
      row.hype += num(fill.sz);
      row.usd += num(fill.sz) * num(fill.px);
      row.fills++;
      fresh.set(date, row);
    }
    const today = dayOf(Date.now());
    const firstComplete = earliest ? dayOf(earliest + DAY - 1) : null; // the first day the fill window fully covers
    for (const [date, row] of fresh) {
      if (date < today && firstComplete && date >= firstComplete) snapshots.afFillDays[date] = row;
    }
    save();
    for (const [date, row] of Object.entries(snapshots.afFillDays)) if (date > lastAsxn) days.set(date, row);
    for (const [date, row] of fresh) {
      if (date <= lastAsxn || (firstComplete && date < firstComplete)) continue;
      if (date === today || !days.has(date)) days.set(date, { ...row, partial: date === today });
    }
    // Days between ASXN's last day and the oldest fill Hyperliquid still serves: the AF's exact HYPE balance change
    // between two Hypurrscan snapshots (00:00 UTC). USD there is the known fills plus the rest at the day's typical price.
    let gapFrom = dayOf(from);
    while (days.has(gapFrom) && gapFrom < today) gapFrom = dayOf(dayStart(gapFrom) + DAY);
    let gapTo = gapFrom;
    while (!days.has(gapTo) && gapTo < today) gapTo = dayOf(dayStart(gapTo) + DAY);
    const gap = gapFrom < gapTo ? { from: gapFrom, to: gapTo } : null;
    if (gap) {
      snapshots.gapSpot ??= {};
      try {
        for (const day of [gap.from, gap.to]) {
          if (snapshots.gapSpot[day]) continue;
          const result = await fetchJson(`https://api.hypurrscan.io/holdersAtTime/HYPE/${Math.floor(dayStart(day) / 1000)}`, 120_000);
          snapshots.gapSpot[day] = { at: result.lastUpdate * 1000, af: num(result.holders?.[AF]) };
        }
        save();
        const hype = snapshots.gapSpot[gap.to].af - snapshots.gapSpot[gap.from].af;
        let knownHype = 0;
        let knownUsd = 0;
        let typical = 0;
        let count = 0;
        for (let t = dayStart(gap.from); t < dayStart(gap.to); t += DAY) {
          const row = fresh.get(dayOf(t));
          if (row) { knownHype += row.hype; knownUsd += row.usd; }
          if (prices[dayOf(t)]) { typical += prices[dayOf(t)].typical; count++; }
        }
        const usd = knownUsd + (count ? Math.max(0, hype - knownHype) * typical / count : 0);
        days.set(gap.from, { date: gap.from, hype, usd, approx: true, until: gap.to });
        gap.filled = true;
      } catch (error) {
        gap.error = error.message;
      }
    }

    const { data: afState } = await hlInfo('spotClearinghouseState', refresh, { user: AF }, 30_000);
    const hypeBalance = afState.balances.find(balance => balance.coin === 'HYPE');
    const sorted = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
    // The Daily view starts where every row covers exactly one day (snapshot intervals can span several while history loads).
    let dailyFrom = sorted.at(-1)?.date ?? null;
    for (let i = sorted.length - 1; i >= 0; i--) {
      const row = sorted[i];
      const span = row.until ? (dayStart(row.until) - dayStart(row.date)) / DAY : 1;
      const next = sorted[i + 1];
      if (span !== 1 || (next && dayStart(next.date) - dayStart(row.date) !== DAY)) break;
      dailyFrom = row.date;
    }
    return { timestamp: Date.now(), data: {
      days: sorted, dailyFrom, asxnFrom: asxnRows[0]?.date.slice(0, 10) ?? null, asxnThrough: lastAsxn, gap,
      fund: { hype: num(hypeBalance?.total), entryNtl: num(hypeBalance?.entryNtl) },
    } };
  }

  // ---------- HYPE supply, staking, burns and issuance ----------
  async function supply(refresh) {
    await ready;
    if (!snapshotJob && schedule().staked.some(day => !snapshots.staked[day])) startSnapshots();
    const [token, { data: validators }, { data: afState }, { data: labs }, evm, { data: staking }, { data: burnMetrics }, prices] = await Promise.all([
      tokenDetails(refresh),
      hlInfo('validatorSummaries', refresh, {}, 120_000),
      hlInfo('spotClearinghouseState', refresh, { user: AF }, 30_000),
      hlInfo('delegatorSummary', refresh, { user: HYPER_LABS }, 120_000),
      getFeed('https://yprjg.hatchboxapp.com/api/v1/network_metrics', refresh, {}, null, 900_000).then(r => r.data).catch(() => null),
      getFeed('https://api-data.asxn.xyz/api/hype-staking/metrics', refresh, {}, null, 900_000),
      getFeed('https://api-data.asxn.xyz/api/hype-burn/metrics', refresh, {}, null, 900_000),
      priceHistory(refresh),
    ]);
    const price = num(token.midPx);
    const nonCirc = Object.fromEntries((token.nonCirculatingUserBalances || []).map(([address, amount]) => [address.toLowerCase(), num(amount)]));
    const totalSupply = num(token.totalSupply);
    const maxSupply = num(token.maxSupply);
    const circulating = num(token.circulatingSupply);
    const futureEmissions = num(token.futureEmissions);
    const afHype = num(afState.balances.find(balance => balance.coin === 'HYPE')?.total);
    const afEntry = num(afState.balances.find(balance => balance.coin === 'HYPE')?.entryNtl);

    // Stake by validator. hyperscreener counts validators named "Hyper Foundation…" as foundation stake.
    let staked = 0;
    let foundation = 0;
    const gross = [];
    for (const validator of validators) {
      const stake = num(validator.stake) / 1e8;
      staked += stake;
      if (validator.name.startsWith('Hyper Foundation')) foundation += stake;
      const apr = num(validator.stats?.find(([window]) => window === 'day')?.[1]?.predictedApr);
      if (validator.isActive && !validator.isJailed && apr > 0) gross.push(apr / (1 - num(validator.commission)));
    }
    gross.sort((a, b) => a - b);
    // hl.eco's method: back out each validator's gross reward rate from its predicted APR net of commission, take the median.
    const rewardRate = gross.length ? (gross.length % 2 ? gross[(gross.length - 1) / 2] : (gross[gross.length / 2 - 1] + gross[gross.length / 2]) / 2) : null;
    const labsStaked = num(labs.delegated);
    const labsPending = num(labs.totalPendingWithdrawal);
    const circulatingStaked = staked - labsStaked;

    const hypercoreBurnt = maxSupply - totalSupply;
    const nullDead = (nonCirc['0x0000000000000000000000000000000000000000'] || 0) + (nonCirc['0x000000000000000000000000000000000000dead'] || 0);
    const evmBurnt = num(evm?.total_fees_hype);

    // Staked history: Hypurrscan snapshots (exact sums of every staker at that moment).
    const stakedHistory = Object.entries(snapshots.staked).sort(([a], [b]) => a.localeCompare(b))
      .map(([date, row]) => ({ date, at: row.at, total: row.total, hyperLabs: row.hyperLabs }));

    // Foundation vs non-foundation stake, exactly as hyperscreener builds it from ASXN's per-validator history.
    const byDay = new Map();
    for (const validator of staking.validatorTimeseries || []) {
      const isFoundation = validator.name.startsWith('Hyper Foundation');
      for (const point of validator.dailyStakes || []) {
        const row = byDay.get(point.date) ?? { date: point.date, foundation: 0, other: 0 };
        row[isFoundation ? 'foundation' : 'other'] += num(point.stake);
        byDay.set(point.date, row);
      }
    }
    const foundationHistory = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));

    // HyperCore burns per day (ASXN = maxSupply − totalSupply, day over day).
    const burnDaily = burnMetrics.daily_burned || {};

    // Modeled staking issuance per day: reward rate falls with the square root of total staked (Hyperliquid staking docs),
    // anchored to today's rate from validatorSummaries. Staked between snapshots is interpolated.
    const issuance = [];
    if (rewardRate && stakedHistory.length) {
      const points = stakedHistory.map(row => [dayStart(row.date), row.total]);
      points.push([dayStart(dayOf(Date.now())), staked]);
      const stakedOn = time => {
        if (time <= points[0][0]) return points[0][1];
        for (let i = 1; i < points.length; i++) {
          const [t1, v1] = points[i];
          const [t0, v0] = points[i - 1];
          if (time <= t1) return t1 === t0 ? v1 : v0 + (v1 - v0) * (time - t0) / (t1 - t0);
        }
        return points.at(-1)[1];
      };
      for (let t = points[0][0]; t <= points.at(-1)[0]; t += DAY) {
        const s = stakedOn(t);
        const hype = rewardRate * Math.sqrt(staked * s) / 365;
        const date = dayOf(t);
        issuance.push({ date, staked: s, hype, usd: prices[date] ? hype * prices[date].close : null });
      }
    }

    // Circulating supply history, rebuilt backwards from today's exact tokenDetails figures at each staked snapshot:
    //   circulating unstaked = totalSupply − totalStaked − futureEmissions − AF − null/dead (HyperLabs keeps its HYPE staked)
    //   circulating staked   = totalStaked − HyperLabs staked
    // totalSupply comes from ASXN's daily HyperCore burns (interpolated across its Jan–Dec 2026 gap),
    // the AF balance from the buyback days, future emissions by adding back modeled issuance.
    const supplyHistory = [];
    const back = await buybacks(refresh).then(r => r.data).catch(() => null);
    if (back && issuance.length) {
      const burnDays = Object.entries(burnMetrics.cumulative_daily_burned || {}).map(([date, value]) => [dayStart(date), num(value)]).sort((a, b) => a[0] - b[0]);
      const burntBy = time => {
        // ASXN's cumulative is through the end of each listed day; the value at 00:00 of a day is the previous day's.
        const t = time - DAY;
        if (!burnDays.length || t < burnDays[0][0]) return { value: 0, approx: false };
        for (let i = 1; i < burnDays.length; i++) {
          const [t1, v1] = burnDays[i];
          const [t0, v0] = burnDays[i - 1];
          if (t <= t1) return { value: v0 + (v1 - v0) * (t - t0) / (t1 - t0), approx: t < t1 && t1 - t0 > DAY };
        }
        return { value: burnDays.at(-1)[1], approx: t > burnDays.at(-1)[0] };
      };
      const now = Date.now();
      const todayStart = dayStart(dayOf(now));
      const buyAfter = new Map();
      let running = 0;
      for (const row of [...back.days].reverse()) { running += row.hype; buyAfter.set(row.date, running); }
      const buySince = day => {
        let best = 0;
        for (const row of back.days) if (row.date >= day) { best = buyAfter.get(row.date); break; }
        return best;
      };
      const issuedAfter = new Map();
      running = issuance.length ? issuance.at(-1).hype * (now - todayStart) / DAY : 0;
      if (issuance.length) issuedAfter.set(issuance.at(-1).date, running);
      for (let i = issuance.length - 2; i >= 0; i--) { running += issuance[i].hype; issuedAfter.set(issuance[i].date, running); }
      for (const row of stakedHistory) {
        const time = dayStart(row.date);
        const burnt = burntBy(time);
        const supplyThen = maxSupply - burnt.value;
        const afThen = afHype - buySince(row.date);
        const emissionsThen = futureEmissions + (issuedAfter.get(row.date) ?? 0);
        const unstaked = supplyThen - row.total - emissionsThen - afThen - nullDead;
        const circStaked = row.total - row.hyperLabs;
        supplyHistory.push({ date: row.date, at: row.at, circulating: unstaked + circStaked, circulatingStaked: circStaked,
          circulatingUnstaked: unstaked, staked: row.total, hyperLabsStaked: row.hyperLabs, af: afThen, approxBurns: burnt.approx,
          totalSupply: supplyThen, futureEmissions: emissionsThen });
      }
    }

    return { timestamp: Date.now(), data: {
      supplyHistory,
      price, maxSupply, totalSupply, circulating, futureEmissions,
      nonCirculating: nonCirc, hyperLabs: nonCirc[HYPER_LABS] ?? labsStaked, labsStaked, labsPending,
      staked, foundation, nonFoundation: staked - foundation, circulatingStaked,
      circulatingUnstaked: circulating - circulatingStaked,
      rewardRate, issuancePerDay: rewardRate ? rewardRate * staked / 365 : null,
      af: { hype: afHype, entryNtl: afEntry, avgEntry: afHype ? afEntry / afHype : null },
      burns: { af: afHype, hypercore: hypercoreBurnt, evm: evm ? evmBurnt : null, nullDead },
      stakedHistory, foundationHistory, burnDaily, issuance, prices,
      snapshots: { ...snapshotStatus, staked: stakedHistory.length },
    } };
  }

  // HyperEVM gas burns by type: DefiLlama's Hyperliquid L1 revenue labels, USD per UTC day. It splits base and priority
  // fees only from 2026-08-26; earlier days are one combined "Transaction Gas Fees" figure.
  async function evmBurns(refresh) {
    const { data, timestamp } = await getFeed('https://api.llama.fi/v2/chart/fees/protocol/hyperliquid-l1/label-breakdown?dataType=dailyRevenue', refresh, {}, null, 900_000);
    const names = { 'Transaction Gas Fees': 'unsplit', 'Transaction Base Fees': 'base', 'Transaction Priority Fees': 'priority' };
    const days = (Array.isArray(data) ? data : []).map(([time, labels]) => {
      const row = { date: new Date(Number(time) * 1000).toISOString().slice(0, 10) };
      for (const [label, value] of Object.entries(labels || {})) if (names[label]) row[names[label]] = Number(value) || 0;
      return row;
    });
    return { timestamp, data: { days } };
  }

  // ---------- Hyperliquid vs other venues (hl.eco/vs-cex, data from hypeflows.com) ----------
  // CEX volume + open interest: hypeflows /api/perp-data (what hl.eco uses). Hyperliquid's numbers there are
  // one-sided (OI halved to match CEX convention) and include HIP-3.
  // DEX open interest: DefiLlama's open-interest overview, per protocol per day, grouped by parent protocol.
  // DEX volume: CoinGecko exchange volume charts (BTC, rolling 24h at 00:00 UTC) × Hyperliquid's BTC daily close.
  const CEXS = ['binance', 'bybit', 'okx', 'huobi', 'coinbase', 'kraken', 'bitfinex', 'bitget'];
  const DEX_GECKO = {
    aster: 'Aster', lighter: 'Lighter', 'robinhood-chain-lighter-futures': 'Lighter', edgex: 'edgeX', grvt_futures: 'GRVT',
    'variational-omni': 'Variational', paradex: 'Paradex', dydx_chain: 'dYdX', 'apex-omni': 'ApeX', pacifica: 'Pacifica',
    extended: 'Extended', antarctic: 'Antarctic', drift_protocol: 'Drift',
  };
  const GECKO_FILE = new URL('claude-dex-volume.json', CACHE_DIR);
  let gecko = null;
  let geckoJob = null;
  async function geckoVolumes() {
    if (!gecko) { try { gecko = JSON.parse(await readFile(GECKO_FILE, 'utf8')); } catch { gecko = { series: {}, fetchedAt: {} }; } }
    const stale = Object.keys(DEX_GECKO).filter(id => !(Date.now() - (gecko.fetchedAt[id] ?? 0) < 6 * 3_600_000));
    if (stale.length && !geckoJob) {
      // CoinGecko's free API allows only a few calls a minute: fetch one at a time in the background, keep old data on errors.
      geckoJob = (async () => {
        for (const id of stale) {
          for (let attempt = 1; attempt <= 3; attempt++) {
            const response = await fetch(`https://api.coingecko.com/api/v3/exchanges/${id}/volume_chart?days=365`, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
            if (response?.ok) {
              const rows = await response.json();
              if (Array.isArray(rows)) { gecko.series[id] = rows.map(([t, v]) => [Number(t), Number(v)]); gecko.fetchedAt[id] = Date.now(); }
              break;
            }
            await new Promise(resolve => setTimeout(resolve, 30_000 * attempt));
          }
          await new Promise(resolve => setTimeout(resolve, 4_000));
        }
        await mkdir(CACHE_DIR, { recursive: true }).catch(() => {});
        await writeFile(GECKO_FILE, JSON.stringify(gecko)).catch(() => {});
      })().finally(() => { geckoJob = null; });
    }
    return { gecko, pending: stale.length, loading: Boolean(geckoJob) };
  }

  async function venues(refresh) {
    const start = '2024-01-01T00:00:00.000Z';
    const markets = ['hyperliquid', ...CEXS].join(',');
    const hf = metric => getFeed(`https://hypeflows.com/api/perp-data?markets=${markets}&metric=${metric}&startDate=${start}`, refresh, {}, null, 1_800_000);
    const [vol, oi, llama, btc, gv] = await Promise.all([
      hf('volume'), hf('open_interest'),
      getFeed('https://api.llama.fi/overview/open-interest?excludeTotalDataChart=true', refresh, {}, null, 1_800_000).catch(() => null),
      hlInfo('candleSnapshot', refresh, { req: { coin: 'BTC', interval: '1d', startTime: Date.UTC(2024, 0, 1), endTime: (Math.floor(Date.now() / DAY) + 1) * DAY } }, 1_800_000).catch(() => null),
      geckoVolumes(),
    ]);
    const today = dayOf(Date.now());
    // Today's partial row is kept, as hl.eco does (OI is a level; volume so far today).
    const clean = table => Object.fromEntries(Object.entries(table.data || {}).sort(([a], [b]) => a.localeCompare(b)));

    // DEX OI: perp DEXs only (DefiLlama category "Derivatives"), Hyperliquid itself excluded, grouped by parent protocol.
    const dexOi = {};
    const dexOiNames = new Set();
    if (llama?.data?.protocols) {
      const pretty = { astherus: 'Aster', dydx: 'dYdX', edgex: 'edgeX', gmx: 'GMX', grvt: 'GRVT', apex: 'ApeX', 'jupiter': 'Jupiter' };
      const group = new Map();
      for (const p of llama.data.protocols) {
        if (p.category !== 'Derivatives') continue;
        if (/hyperliquid/i.test(`${p.parentProtocol || ''} ${p.name}`)) continue;
        const parent = p.parentProtocol?.replace('parent#', '');
        const venue = parent ? (pretty[parent] ?? parent.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ')) : p.name.replace(/ Perps$/i, '');
        group.set(p.name, venue);
      }
      const chooseName = name => group.get(name);
      for (const [time, row] of llama.data.totalDataChartBreakdown || []) {
        const date = dayOf(Number(time) * 1000);
        if (date < '2024-01-01' || date >= today) continue;
        const out = {};
        for (const [name, value] of Object.entries(row)) {
          const venue = group.has(name) ? chooseName(name) : null;
          if (!venue || !(Number(value) > 0)) continue;
          out[venue] = (out[venue] ?? 0) + Number(value);
          dexOiNames.add(venue);
        }
        dexOi[date] = out;
      }
    }

    // DEX volume: point at 00:00 UTC on day D = the 24h before it = day D-1. BTC → USD at that day's BTC close.
    const btcClose = {};
    for (const candle of btc?.data || []) btcClose[dayOf(candle.t)] = num(candle.c);
    const dexVolume = {};
    for (const [id, rows] of Object.entries(gv.gecko.series)) {
      const venue = DEX_GECKO[id];
      if (!venue) continue;
      for (const [time, value] of rows) {
        if (time % DAY !== 0) continue;
        const date = dayOf(time - DAY);
        if (date >= today || !btcClose[date]) continue;
        (dexVolume[date] ??= {})[venue] = (dexVolume[date][venue] ?? 0) + value * btcClose[date];
      }
    }

    return {
      timestamp: Math.min(vol.timestamp, oi.timestamp),
      data: {
        cex: CEXS.map(id => id.toUpperCase()), today,
        volume: clean(vol), openInterest: clean(oi),
        dexOi, dexVolume,
        dexVolumeStatus: { pending: gv.pending, loading: gv.loading, venues: [...new Set(Object.values(DEX_GECKO))] },
        dexOiVenues: [...dexOiNames],
      },
    };
  }

  // ---------- HL vs DeFi: fee / revenue rank and TVL vs chains (hl.eco/vs-chains, hl.eco/tvl-vs-chains) ----------
  // DefiLlama's fees overview (the list hl.eco ranks). hl.eco shows Hyperliquid as one row: every protocol whose parent
  // is Hyperliquid (Perps, Spot, HLP, Outcomes) summed — checked: $4.46M, +56.28% vs hl.eco's $4.5M, +56.3%.
  async function defiRank(refresh) {
    const base = 'https://api.llama.fi/overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true';
    const [fees, revenue, chains] = await Promise.all([
      getFeed(base, refresh, {}, null, 900_000),
      getFeed(`${base}&dataType=dailyRevenue`, refresh, {}, null, 900_000),
      getFeed('https://api.llama.fi/v2/chains', refresh, {}, null, 900_000),
    ]);
    const pick = list => {
      const rows = new Map();
      for (const p of list?.data?.protocols ?? []) {
        if (!(p.total24h > 0) && !(p.total30d > 0)) continue;
        const isHl = p.parentProtocol === 'parent#hyperliquid';
        const key = isHl ? 'hyperliquid' : p.defillamaId ?? p.name;
        const row = rows.get(key) ?? { name: isHl ? 'Hyperliquid' : (p.displayName || p.name), category: isHl ? 'Derivatives' : p.category,
          type: p.protocolType === 'chain' ? 'chain' : 'protocol', hl: isHl, d24: 0, prev24: 0, d7: 0, prev7: 0, d30: 0, prev30: 0 };
        row.d24 += p.total24h || 0; row.prev24 += p.total48hto24h || 0;
        row.d7 += p.total7d || 0; row.prev7 += p.total14dto7d || 0;
        row.d30 += p.total30d || 0; row.prev30 += p.total60dto30d || 0;
        rows.set(key, row);
      }
      return [...rows.values()];
    };
    // TVL: current per chain, plus daily history for Hyperliquid L1 and the 8 largest chains.
    const chainList = (chains.data ?? []).filter(c => c.tvl > 0).map(c => ({ name: c.name, tvl: c.tvl, symbol: c.tokenSymbol })).sort((a, b) => b.tvl - a.tvl);
    const historyFor = [...new Set(['Hyperliquid L1', ...chainList.slice(0, 8).map(c => c.name)])];
    const history = {};
    await Promise.all(historyFor.map(async name => {
      const res = await getFeed(`https://api.llama.fi/v2/historicalChainTvl/${encodeURIComponent(name)}`, refresh, {}, null, 3_600_000).catch(() => null);
      history[name] = (res?.data ?? []).map(({ date, tvl }) => [dayOf(date * 1000), tvl]);
    }));
    return { timestamp: Math.min(fees.timestamp, revenue.timestamp, chains.timestamp), data: { fees: pick(fees), revenue: pick(revenue), chains: chainList, history } };
  }

  // ---------- Wall Street: HYPE held by listed treasury companies (DATs) and ETFs ----------
  // Hyperliquid Strategies (PURR): its own dashboard API, hypestrat.xyz (weekly, one-week lag; HYPE and cash in millions).
  //   Weekly snapshots are also saved to disk so the history keeps growing past what the API returns.
  // BHYP (Bitwise): bhypetf.com fund data (assetInTrust, the issuer's HYPE in trust).
  // Other DATs (Hyperion DeFi, Galaxy, Lion Group): CoinGecko public-treasury list (can lag filings).
  const PURR_FILE = new URL('claude-purr-weekly.json', CACHE_DIR);
  let purrSaved = null;
  async function wallStreet(refresh) {
    const ua = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' };
    const json = async url => { const r = await fetch(url, { headers: ua, signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(`${new URL(url).hostname} HTTP ${r.status}`); return r.json(); };
    const text = async url => { const r = await fetch(url, { headers: ua, signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(`${new URL(url).hostname} HTTP ${r.status}`); return r.text(); };
    const errors = {};
    const [live, hist, bhypHtml, gecko] = await Promise.all([
      json('https://www.hypestrat.xyz/api/dashboard-inputs').catch(e => { errors.purr = e.message; return null; }),
      json('https://www.hypestrat.xyz/api/dashboard-history').catch(() => null),
      text('https://www.bhypetf.com/').catch(e => { errors.bhyp = e.message; return null; }),
      getFeed('https://api.coingecko.com/api/v3/companies/public_treasury/hyperliquid', refresh, {}, null, 6 * 3_600_000).catch(e => { errors.gecko = e.message; return null; }),
    ]);
    // ETFs: DefiLlama's public ETF data (what defillama.com/etfs shows): per-fund AUM + latest day's flow, and daily
    // total net flows per asset.
    const [etfSnap, etfFlows] = await Promise.all([
      getFeed('https://etfs.llama.fi/snapshot', refresh, {}, null, 900_000).catch(e => { errors.etf = e.message; return null; }),
      getFeed('https://etfs.llama.fi/flows', refresh, {}, null, 900_000).catch(() => null),
    ]);
    const etfs = (etfSnap?.data ?? []).filter(x => x.asset === 'hyperliquid').map(x => ({ ticker: x.ticker, issuer: x.issuer, name: x.etf_name, aum: x.aum, aumAsOf: x.aum_as_of, aumSource: x.aum_source, flow: x.flows, volume: x.volume, fee: x.pct_fee, custodian: x.custodian }));
    const flows = (etfFlows?.data ?? []).filter(x => x.gecko_id === 'hyperliquid').map(x => ({ date: x.day.slice(0, 10), flow: x.total_flow_usd }));
    // PURR weekly history: API weekly + snapshots + live, merged with what was saved before, keyed by effective date.
    if (!purrSaved) { try { purrSaved = JSON.parse(await readFile(PURR_FILE, 'utf8')); } catch { purrSaved = {}; } }
    const toIso = mdy => { const [m, d, y] = String(mdy).split('/'); return `${y}-${m}-${d}`; };
    for (const s of [...(hist?.weekly ?? []), ...(hist?.snapshots ?? []), ...(live ? [live] : [])]) {
      const i = s.inputs;
      if (!i?.effectiveDate || !(i.hypeHeld > 0)) continue;
      purrSaved[toIso(i.effectiveDate)] = { hypeM: i.hypeHeld, cashM: i.cash ?? null, sharesM: i.basicShares ?? null };
    }
    await mkdir(CACHE_DIR, { recursive: true }).catch(() => {});
    await writeFile(PURR_FILE, JSON.stringify(purrSaved)).catch(() => {});
    const purrWeeks = Object.entries(purrSaved).sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, ...v }));

    let bhyp = null;
    if (bhypHtml) {
      const clean = bhypHtml.replace(/\\"/g, '"');
      const m = /"holdings":\{"asOfDate":"([\d-]+)","basket":\[\{[^\]]*?"marketValue":([\d.]+)[^\]]*?"assetInTrust":([\d.]+)/.exec(clean);
      const shares = /"sharesOutstanding":([\d.]+)/.exec(clean);
      if (m) bhyp = { asOf: m[1], hype: Number(m[2 + 1]), marketValue: Number(m[2]), shares: shares ? Number(shares[1]) : null };
      else errors.bhyp = 'holdings not found on bhypetf.com';
    }
    const companies = (gecko?.data?.companies ?? []).map(c => ({ name: c.name, symbol: c.symbol, hype: c.total_holdings, entryUsd: c.total_entry_value_usd }));
    return {
      timestamp: Date.now(),
      data: {
        purr: live?.inputs ? { hypeM: live.inputs.hypeHeld, cashM: live.inputs.cash, sharesM: live.inputs.basicShares, effective: toIso(live.inputs.effectiveDate), next: toIso(live.inputs.nextUpdate) } : null,
        purrWeeks, bhyp, companies, etfs, flows, errors,
      },
    };
  }

  // ======================= trade[XYZ] (the HIP-3 perp dex "xyz") =======================
  const XYZ_FILE = new URL('claude-xyz-candles.json', CACHE_DIR);
  const XYZ_TRADERS_FILE = new URL('claude-xyz-traders.json', CACHE_DIR);
  const HOUR = 3_600_000;
  const SESSION_DAYS = 90;
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const typical = k => (num(k.o) + num(k.h) + num(k.l) + num(k.c)) / 4;
  async function infoPost(body) {
    for (let attempt = 1; attempt <= 4; attempt++) {
      const response = await fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(25_000) }).catch(() => null);
      if (response?.ok) return response.json();
      await sleep(5_000 * attempt);
    }
    throw new Error('Hyperliquid info request failed');
  }
  async function xyzUniverse() {
    const [meta, ctxs] = await infoPost({ type: 'metaAndAssetCtxs', dex: 'xyz' });
    return meta.universe.map((u, i) => ({ ...u, ctx: ctxs[i] }));
  }

  // Per-asset candles: daily since listing (all assets) and hourly for the last 90 days (listed assets).
  // Fetched slowly in the background to stay inside Hyperliquid's rate limit, then topped up each hour.
  let xyzCandles = null;
  let xyzJob = null;
  const xyzStatus = { done: 0, total: 0, error: null };
  async function xyzCandleData() {
    if (!xyzCandles) { try { xyzCandles = JSON.parse(await readFile(XYZ_FILE, 'utf8')); } catch { xyzCandles = { daily: {}, hourly: {}, at: 0 }; } }
    if (Date.now() - xyzCandles.at > HOUR && !xyzJob) {
      xyzJob = (async () => {
        const universe = await xyzUniverse();
        const jobs = [];
        for (const u of universe) {
          jobs.push(['1d', u.name]);
          if (!u.isDelisted) jobs.push(['1h', u.name]);
        }
        xyzStatus.total = jobs.length;
        xyzStatus.done = 0;
        const now = Date.now();
        for (const [interval, coin] of jobs) {
          try {
            if (interval === '1d') {
              const have = xyzCandles.daily[coin] ?? {};
              const last = Object.keys(have).sort().at(-1);
              const startTime = last ? dayStart(last) - 2 * DAY : 0;
              const rows = await infoPost({ type: 'candleSnapshot', req: { coin, interval: '1d', startTime, endTime: now } });
              for (const k of rows) have[dayOf(k.t)] = [Math.round(num(k.v) * typical(k)), k.n];
              xyzCandles.daily[coin] = have;
              await sleep(1_500 + rows.length * 2);
            } else {
              const have = new Map((xyzCandles.hourly[coin] ?? []).map(row => [row[0], row]));
              const last = Math.max(0, ...have.keys());
              const from = now - SESSION_DAYS * DAY;
              const startTime = Math.max(from, last ? last - 2 * HOUR : 0);
              const rows = await infoPost({ type: 'candleSnapshot', req: { coin, interval: '1h', startTime, endTime: now } });
              for (const k of rows) have.set(k.t, [k.t, Math.round(num(k.v) * typical(k)), k.n]);
              xyzCandles.hourly[coin] = [...have.values()].filter(row => row[0] >= from).sort((a, b) => a[0] - b[0]);
              await sleep(1_500 + rows.length * 2);
            }
          } catch (error) { xyzStatus.error = error.message; }
          xyzStatus.done++;
        }
        xyzCandles.at = Date.now();
        await mkdir(CACHE_DIR, { recursive: true }).catch(() => {});
        await writeFile(XYZ_FILE, JSON.stringify(xyzCandles)).catch(() => {});
      })().catch(error => { xyzStatus.error = error.message; }).finally(() => { xyzJob = null; });
    }
    return xyzCandles;
  }

  // Active traders: Hyperliquid's public trade stream names both wallets of every fill. Unique wallets are
  // counted per UTC day and per hour from when a tracker first ran; nothing before that exists for free.
  // One tracker per venue (trade[XYZ] perps, HIP-4 outcome markets), each on its own socket.
  function makeTracker({ file, coins, maxCoins = 600 }) {
    const tracker = { since: null, list: [], index: new Map(), days: new Map(), hours: new Map(), hourCounts: {}, uptime: {}, dayCounts: {}, coins: 0, wanted: 0, connected: false, lastTrade: 0 };
    let loaded = false;
    const idOf = address => {
      let id = tracker.index.get(address);
      if (id === undefined) { id = tracker.list.length; tracker.list.push(address); tracker.index.set(address, id); }
      return id;
    };
    async function load() {
      try {
        const saved = JSON.parse(await readFile(file, 'utf8'));
        tracker.since = saved.since;
        tracker.list = saved.list ?? [];
        tracker.list.forEach((address, i) => tracker.index.set(address, i));
        tracker.days = new Map(Object.entries(saved.days ?? {}).map(([d, ids]) => [d, new Set(ids)]));
        tracker.hours = new Map(Object.entries(saved.hours ?? {}).map(([h, ids]) => [Number(h), new Set(ids)]));
        tracker.hourCounts = saved.hourCounts ?? {};
        tracker.uptime = saved.uptime ?? {};
        tracker.dayCounts = saved.dayCounts ?? {};
      } catch { /* first run */ }
      tracker.since ??= Date.now();
      loaded = true;
    }
    async function save() {
      if (!loaded) return;
      const now = Date.now();
      // Hours older than 26 hours keep only their count; days older than 31 keep only their count.
      for (const [hour, set] of tracker.hours) if (hour < now - 26 * HOUR) { tracker.hourCounts[hour] = set.size; tracker.hours.delete(hour); }
      for (const key of Object.keys(tracker.hourCounts)) if (Number(key) < now - 120 * DAY) delete tracker.hourCounts[key];
      const keepFrom = dayOf(now - 31 * DAY);
      for (const [day, set] of tracker.days) { tracker.dayCounts[day] = set.size; if (day < keepFrom) tracker.days.delete(day); }
      await mkdir(CACHE_DIR, { recursive: true }).catch(() => {});
      await writeFile(file, JSON.stringify({
        since: tracker.since, list: tracker.list, hourCounts: tracker.hourCounts, uptime: tracker.uptime, dayCounts: tracker.dayCounts,
        days: Object.fromEntries([...tracker.days].map(([d, set]) => [d, [...set]])),
        hours: Object.fromEntries([...tracker.hours].map(([h, set]) => [h, [...set]])),
      })).catch(() => {});
    }
    function start() {
      if (typeof WebSocket !== 'function') return;
      let socket = null;
      let subscribed = new Set();
      let pingTimer = null;
      const subscribe = async () => {
        if (socket?.readyState !== 1) return;
        const list = await coins().catch(() => null);
        if (!list) return;
        tracker.wanted = list.length;
        for (const coin of list) {
          if (subscribed.has(coin) || subscribed.size >= maxCoins) continue;
          socket.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'trades', coin } }));
          subscribed.add(coin);
        }
        tracker.coins = subscribed.size;
      };
      const connect = () => {
        subscribed = new Set();
        socket = new WebSocket('wss://api.hyperliquid.xyz/ws');
        socket.onopen = () => {
          tracker.connected = true;
          subscribe();
          clearInterval(pingTimer);
          pingTimer = setInterval(() => { if (socket?.readyState === 1) socket.send('{"method":"ping"}'); }, 50_000);
        };
        socket.onmessage = event => {
          let message;
          try { message = JSON.parse(event.data); } catch { return; }
          if (message.channel !== 'trades' || !Array.isArray(message.data)) return;
          for (const trade of message.data) {
            if (!subscribed.has(trade.coin) || !Array.isArray(trade.users)) continue;
            if (trade.time < tracker.since - HOUR) continue;
            const day = dayOf(trade.time);
            const hour = Math.floor(trade.time / HOUR) * HOUR;
            if (!tracker.days.has(day)) tracker.days.set(day, new Set());
            if (!tracker.hours.has(hour) && !(hour in tracker.hourCounts)) tracker.hours.set(hour, new Set());
            for (const user of trade.users) {
              const id = idOf(String(user).toLowerCase());
              tracker.days.get(day).add(id);
              tracker.hours.get(hour)?.add(id);
            }
            tracker.lastTrade = Math.max(tracker.lastTrade, trade.time);
          }
        };
        socket.onclose = () => {
          tracker.connected = false;
          clearInterval(pingTimer);
          setTimeout(connect, 10_000);
        };
        socket.onerror = () => socket.close();
      };
      load().then(() => {
        connect();
        // Coverage: seconds per UTC day the stream was connected, so partial days can be flagged.
        setInterval(() => { if (tracker.connected) { const day = dayOf(Date.now()); tracker.uptime[day] = (tracker.uptime[day] ?? 0) + 60; } }, 60_000).unref?.();
        setInterval(save, 5 * 60_000).unref?.();
        setInterval(subscribe, HOUR).unref?.();
      });
    }
    // Daily uniques (with stream coverage), rolling 7d / 30d uniques where every day exists, hourly counts, last 24h.
    function summary() {
      const today = dayOf(Date.now());
      const days = [];
      const dayKeys = [...new Set([...Object.keys(tracker.dayCounts), ...tracker.days.keys()])].sort();
      const union = (from, to) => {
        const set = new Set();
        for (let t = dayStart(from); t <= dayStart(to); t += DAY) for (const id of tracker.days.get(dayOf(t)) ?? []) set.add(id);
        return set.size;
      };
      for (const day of dayKeys) {
        const set = tracker.days.get(day);
        const has = n => { for (let t = dayStart(day) - (n - 1) * DAY; t <= dayStart(day); t += DAY) if (!tracker.days.has(dayOf(t))) return false; return true; };
        days.push({
          date: day, traders: set ? set.size : tracker.dayCounts[day],
          wau: has(7) ? union(dayOf(dayStart(day) - 6 * DAY), day) : null,
          mau: has(30) ? union(dayOf(dayStart(day) - 29 * DAY), day) : null,
          coverage: Math.min(1, (tracker.uptime[day] ?? 0) / (day === today ? Math.max(60, (Date.now() - dayStart(day)) / 1000) : 86_400)),
        });
      }
      const hours = [
        ...Object.entries(tracker.hourCounts).map(([h, n]) => [Number(h), n]),
        ...[...tracker.hours].map(([h, set]) => [h, set.size]),
      ].sort((a, b) => a[0] - b[0]);
      const rolling = new Set();
      for (const [hour, set] of tracker.hours) if (hour >= Date.now() - 24 * HOUR) for (const id of set) rolling.add(id);
      return { since: tracker.since, days, hours, lifetime: tracker.list.length, last24h: rolling.size, connected: tracker.connected, coins: tracker.coins, wanted: tracker.wanted, lastTrade: tracker.lastTrade };
    }
    start();
    return { summary };
  }
  const xyzTracker = makeTracker({ file: XYZ_TRADERS_FILE, coins: async () => (await xyzUniverse()).filter(u => !u.isDelisted).map(u => u.name), maxCoins: 300 });

  async function tradeXyz(refresh) {
    const llama = (path, ttl = 1_800_000) => getFeed(`https://api.llama.fi/${path}`, refresh, {}, null, ttl).then(result => result.data).catch(() => null);
    const [universe, volume, fees, revenue, supply, oi, candles] = await Promise.all([
      xyzUniverse(),
      llama('v2/chart/derivatives/protocol/trade%5Bxyz%5D'),
      llama('summary/fees/trade%5Bxyz%5D?dataType=dailyFees'),
      llama('summary/fees/trade%5Bxyz%5D?dataType=dailyRevenue'),
      llama('v2/chart/fees/protocol/trade%5Bxyz%5D/label-breakdown?dataType=dailySupplySideRevenue'),
      llama('summary/open-interest/trade%5Bxyz%5D'),
      xyzCandleData(),
    ]);
    const categories = await getFeed('https://api.hyperliquid.xyz/info', refresh, {}, JSON.stringify({ type: 'perpCategories' }), 6 * HOUR).catch(() => null);
    const classOf = new Map((categories?.data ?? []).filter(([coin]) => coin.startsWith('xyz:')).map(([coin, cls]) => [coin, cls]));
    const pairs = rows => (Array.isArray(rows) ? rows : []).map(([t, v]) => [dayOf(Number(t) * 1000), Number(v) || 0]);
    const today = dayOf(Date.now());
    const assets = universe.map(u => {
      const c = u.ctx ?? {};
      const mark = num(c.markPx);
      return {
        coin: u.name, name: u.name.replace(/^xyz:/, ''), cls: classOf.get(u.name) ?? 'other', delisted: Boolean(u.isDelisted),
        vol24: num(c.dayNtlVlm), oi: num(c.openInterest) * mark, mark, prev: num(c.prevDayPx), funding: num(c.funding), maxLeverage: u.maxLeverage,
      };
    });

    // Per-asset daily volume (≈, candle volume × typical price), sent as one start date + values per asset.
    const daily = {};
    for (const [coin, rows] of Object.entries(candles.daily ?? {})) {
      const dates = Object.keys(rows).sort();
      if (!dates.length) continue;
      const values = [];
      const trades = [];
      for (let t = dayStart(dates[0]); t <= dayStart(dates.at(-1)); t += DAY) {
        const row = rows[dayOf(t)];
        values.push(row ? row[0] : 0);
        trades.push(row ? row[1] : 0);
      }
      daily[coin] = { start: dates[0], values, trades };
    }
    // Whole-venue daily volume = sum of every market's candles (matches hl.eco's totals within ~0.2%; DefiLlama runs ~3% low).
    const candleDay = {};
    for (const rows of Object.values(candles.daily ?? {})) for (const [date, row] of Object.entries(rows)) if (date < today) candleDay[date] = (candleDay[date] ?? 0) + row[0];
    const volumeCandles = xyzJob && !candles.at ? [] : Object.entries(candleDay).sort(([a], [b]) => a.localeCompare(b));
    // Hourly activity for the session view: per hour, volume and trade count per asset class, plus the top assets.
    const top = assets.filter(a => !a.delisted).map(a => {
      const rows = candles.hourly?.[a.coin] ?? [];
      return [a.coin, rows.filter(r => r[0] >= Date.now() - 30 * DAY).reduce((s, r) => s + r[1], 0)];
    }).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([coin]) => coin);
    const hourSet = new Set();
    for (const rows of Object.values(candles.hourly ?? {})) for (const r of rows) hourSet.add(r[0]);
    const hours = [...hourSet].sort((a, b) => a - b);
    const at = new Map(hours.map((h, i) => [h, i]));
    const blank = () => ({ volume: new Array(hours.length).fill(0), trades: new Array(hours.length).fill(0) });
    const byClass = {};
    const byAsset = {};
    for (const [coin, rows] of Object.entries(candles.hourly ?? {})) {
      const cls = classOf.get(coin) ?? 'other';
      byClass[cls] ??= blank();
      if (top.includes(coin)) byAsset[coin] = blank();
      for (const [t, usdValue, n] of rows) {
        const i = at.get(t);
        byClass[cls].volume[i] += usdValue;
        byClass[cls].trades[i] += n;
        if (byAsset[coin]) { byAsset[coin].volume[i] += usdValue; byAsset[coin].trades[i] += n; }
      }
    }

    return {
      timestamp: Date.now(),
      data: {
        assets,
        volume: pairs(volume).filter(([d]) => d < today),
        fees: pairs(fees?.totalDataChart).filter(([d]) => d < today),
        revenue: pairs(revenue?.totalDataChart).filter(([d]) => d < today),
        toHyperliquid: (Array.isArray(supply) ? supply : []).map(([t, row]) => [dayOf(Number(t) * 1000), num(row?.['Perps Fees To Hyperliquid']), num(row?.['Referral & Trading Discounts'])]),
        oi: pairs(oi?.totalDataChart),
        feesAllTime: fees?.totalAllTime ?? null, revenueAllTime: revenue?.totalAllTime ?? null,
        daily, hours, byClass, byAsset, top, volumeCandles,
        traders: xyzTracker.summary(),
        candleStatus: { loading: Boolean(xyzJob), done: xyzStatus.done, total: xyzStatus.total, updated: candles.at || null, error: xyzStatus.error },
      },
    };
  }

  // ======================= HIP-4 outcome markets =======================
  // Outcome side coins are "#<outcome × 10 + side>". Hyperliquid drops settled outcomes from outcomeMeta, so each
  // outcome's metadata and daily candles are saved as soon as they are seen and kept after settlement.
  const HIP4_FILE = new URL('claude-hip4-candles.json', CACHE_DIR);
  let hip4Saved = null;
  let hip4Job = null;
  const hip4Status = { done: 0, total: 0, error: null };
  const fieldsOf = description => Object.fromEntries(String(description || '').split('|').map(part => {
    const i = part.indexOf(':');
    return i < 0 ? [part, ''] : [part.slice(0, i), part.slice(i + 1)];
  }));
  const CRYPTO = /^(BTC|ETH|SOL|HYPE|XRP|DOGE|BNB|SUI|AVAX|LINK|ADA|LTC|TRX|TON|PUMP|ENA|ZEC|XMR|AAVE|UNI|PURR|kPEPE|PEPE|FARTCOIN|WLD)$/i;
  function hip4Category(o, questionOf) {
    const f = fieldsOf(o.description);
    const name = String(o.name);
    const q = questionOf.get(o.outcome);
    if (/sport/i.test(name) || f.sport || f.competition || f.participant || /sport/i.test(q?.name ?? '')) return 'Sports';
    if (/policyRate|election|politic/i.test(name) || /policy|rate/i.test(q?.name ?? '')) return 'Macro & politics';
    const underlying = (f.perp || f.underlying || '').replace(/^perp:/, '');
    if (underlying) return underlying.includes(':') || !CRYPTO.test(underlying) ? 'Stocks & commodities' : 'Crypto prices';
    if (/price|recurring/i.test(name)) return 'Crypto prices';
    if (q) return hip4Category({ ...q, outcome: -1 }, new Map());
    return 'Other';
  }
  function hip4Label(o) {
    const f = fieldsOf(o.description);
    if (f.participant) return f.participant;
    if (f.participantA) return `${f.participantA} vs ${f.participantB}`;
    const u = (f.perp || f.underlying || '').replace(/^perp:/, '');
    const level = f.threshold || f.targetPrice || f.target;
    const when = (f.time || f.expiry || '').replace(/^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})$/, '$1-$2-$3 $4:$5');
    if (u) return `${u}${level ? ` ${String(o.name).includes('Touch') ? 'touches' : '≥'} ${level}` : ''}${when ? ` · ${when} UTC` : ''}`;
    return String(o.name).replace(/^template:/, '');
  }
  async function hip4Data() {
    if (!hip4Saved) { try { hip4Saved = JSON.parse(await readFile(HIP4_FILE, 'utf8')); } catch { hip4Saved = { outcomes: {}, daily: {}, at: 0 }; } }
    if (Date.now() - hip4Saved.at > 3 * HOUR && !hip4Job) {
      hip4Job = (async () => {
        const meta = await infoPost({ type: 'outcomeMeta' });
        const questionOf = new Map();
        for (const q of meta.questions ?? []) for (const id of [...(q.namedOutcomes ?? []), q.fallbackOutcome].filter(x => x != null)) questionOf.set(id, q);
        for (const o of meta.outcomes ?? []) {
          hip4Saved.outcomes[o.outcome] = { label: hip4Label(o), cat: hip4Category(o, questionOf), name: o.name, sides: (o.sideSpecs ?? []).map(s => String(s.name).replace(/^template:/, '')), live: true };
        }
        const liveIds = new Set((meta.outcomes ?? []).map(o => String(o.outcome)));
        for (const [id, o] of Object.entries(hip4Saved.outcomes)) if (!liveIds.has(id)) o.live = false;
        const coins = [...liveIds].flatMap(id => [0, 1].map(side => `#${Number(id) * 10 + side}`));
        hip4Status.total = coins.length;
        hip4Status.done = 0;
        for (const coin of coins) {
          try {
            const have = hip4Saved.daily[coin] ?? {};
            const last = Object.keys(have).sort().at(-1);
            const rows = await infoPost({ type: 'candleSnapshot', req: { coin, interval: '1d', startTime: last ? dayStart(last) - 2 * DAY : 0, endTime: Date.now() } });
            for (const k of rows ?? []) have[dayOf(k.t)] = [Math.round(num(k.v) * typical(k) * 100) / 100, k.n, Math.round(num(k.v))];
            if (Object.keys(have).length) hip4Saved.daily[coin] = have;
          } catch (error) { hip4Status.error = error.message; }
          hip4Status.done++;
          await sleep(1_100);
        }
        hip4Saved.at = Date.now();
        await mkdir(CACHE_DIR, { recursive: true }).catch(() => {});
        await writeFile(HIP4_FILE, JSON.stringify(hip4Saved)).catch(() => {});
      })().catch(error => { hip4Status.error = error.message; }).finally(() => { hip4Job = null; });
    }
    return hip4Saved;
  }

  // ---- Live HIP-4 face value per market, from Hyperliquid's trade stream ----
  // Every HIP-4 trade appears on both sides of its outcome (buy Yes at p = sell No at 1 − p, same size and wallets), so the
  // Yes side (coin "#" + outcome × 10) alone gives each trade once: face value = contracts traded, hl.eco's volume. Settled
  // markets vanish from Hyperliquid (candles included), so recurring markets are only countable live, as they trade.
  const HIP4_LIVE_FILE = new URL('claude-hip4-live.json', CACHE_DIR);
  const hip4Live = { since: null, days: {}, uptime: {}, meta: {}, cut: {}, connected: false, coins: 0, lastTrade: 0 };
  (function startHip4Live() {
    if (typeof WebSocket !== 'function') return;
    let socket = null, ping = null, subscribed = new Set(), loaded = false;
    const recent = new Map();
    const save = async () => {
      if (!loaded) return;
      await mkdir(CACHE_DIR, { recursive: true }).catch(() => {});
      await writeFile(HIP4_LIVE_FILE, JSON.stringify({ since: hip4Live.since, days: hip4Live.days, uptime: hip4Live.uptime, meta: hip4Live.meta, cut: hip4Live.cut, recent: [...recent] })).catch(() => {});
    };
    const refreshMarkets = async () => {
      const meta = await infoPost({ type: 'outcomeMeta' }).catch(() => null);
      if (!meta?.outcomes) return;
      const questionOf = new Map();
      for (const q of meta.questions ?? []) for (const id of [...(q.namedOutcomes ?? []), q.fallbackOutcome].filter(x => x != null)) questionOf.set(id, q);
      const want = new Set();
      for (const o of meta.outcomes) {
        hip4Live.meta[o.outcome] ??= { label: hip4Label(o), cat: hip4Category(o, questionOf), name: o.name };
        want.add(`#${o.outcome * 10}`);
      }
      if (socket?.readyState !== 1) return;
      for (const coin of subscribed) if (!want.has(coin)) { socket.send(JSON.stringify({ method: 'unsubscribe', subscription: { type: 'trades', coin } })); subscribed.delete(coin); }
      for (const coin of want) if (!subscribed.has(coin) && subscribed.size < 700) { socket.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'trades', coin } })); subscribed.add(coin); }
      hip4Live.coins = subscribed.size;
    };
    const connect = () => {
      subscribed = new Set();
      socket = new WebSocket('wss://api.hyperliquid.xyz/ws');
      socket.onopen = () => {
        hip4Live.connected = true;
        refreshMarkets();
        clearInterval(ping);
        ping = setInterval(() => { if (socket?.readyState === 1) socket.send('{"method":"ping"}'); }, 50_000);
      };
      socket.onmessage = event => {
        let message;
        try { message = JSON.parse(event.data); } catch { return; }
        if (message.channel !== 'trades' || !Array.isArray(message.data)) return;
        for (const t of message.data) {
          if (!subscribed.has(t.coin) || t.time < hip4Live.since) continue;
          // Subscribing replays recent trades: skip what was already counted (before the last restart too).
          const cut = hip4Live.cut[t.coin] ?? 0;
          if (t.time < cut || recent.has(t.tid)) continue;
          recent.set(t.tid, t.time);
          hip4Live.cut[t.coin] = Math.max(cut, t.time);
          const id = Math.floor(Number(t.coin.slice(1)) / 10);
          const day = (hip4Live.days[dayOf(t.time)] ??= {});
          const row = (day[id] ??= [0, 0]);
          row[0] += num(t.sz);
          row[1] += 1;
          hip4Live.lastTrade = Math.max(hip4Live.lastTrade, t.time);
        }
      };
      socket.onclose = () => { hip4Live.connected = false; clearInterval(ping); setTimeout(connect, 10_000); };
      socket.onerror = () => socket.close();
    };
    readFile(HIP4_LIVE_FILE, 'utf8').then(text => {
      const saved = JSON.parse(text);
      Object.assign(hip4Live, { since: saved.since, days: saved.days ?? {}, uptime: saved.uptime ?? {}, meta: saved.meta ?? {}, cut: saved.cut ?? {} });
      for (const [tid, time] of saved.recent ?? []) recent.set(tid, time);
    }).catch(() => {}).finally(() => {
      hip4Live.since ??= Date.now();
      loaded = true;
      connect();
      setInterval(() => { if (hip4Live.connected) { const day = dayOf(Date.now()); hip4Live.uptime[day] = (hip4Live.uptime[day] ?? 0) + 60; } }, 60_000).unref?.();
      setInterval(refreshMarkets, 2 * 60_000).unref?.();
      setInterval(() => { for (const [tid, time] of recent) if (time < Date.now() - HOUR) recent.delete(tid); save(); }, 5 * 60_000).unref?.();
    });
  })();

  async function hip4(refresh) {
    const llama = (path, ttl = 1_800_000) => getFeed(`https://api.llama.fi/${path}`, refresh, {}, null, ttl).then(result => result.data).catch(() => null);
    const [hdAll, hdRecent] = await Promise.all([
      hdCached('/hip4/analytics?interval=1d&limit=400', 30 * DAY).catch(() => null),
      hdCached('/hip4/analytics?interval=1d&limit=5', 3 * HOUR).catch(() => null),
    ]);
    const hdDays = new Map();
    for (const r of [...(hdAll?.data ?? []), ...(hdRecent?.data ?? [])]) hdDays.set(r.bucket.slice(0, 10), { date: r.bucket.slice(0, 10), fills: r.fills, volume: r.volume, buy: r.buy_volume, sell: r.sell_volume, fees: r.fees_usdc, traders: r.unique_users });
    const [volume, face, notional, feeLabels, saved] = await Promise.all([
      llama('summary/dexs/hyperliquid-outcomes?dataType=dailyVolume'),
      // DefiLlama's notional volume for HIP-4: shares traded × $1, once per trade, mints/burns/settlements excluded = hl.eco's face value.
      llama('summary/dexs/hyperliquid-outcomes?dataType=dailyNotionalVolume'),
      llama('overview/dexs?excludeTotalDataChart=true&dataType=dailyNotionalVolume', 3 * HOUR),
      llama('v2/chart/fees/protocol/hyperliquid-outcomes/label-breakdown?dataType=dailyFees'),
      hip4Data(),
    ]);
    const today = dayOf(Date.now());
    const pairs = rows => (Array.isArray(rows) ? rows : []).map(([t, v]) => [dayOf(Number(t) * 1000), Number(v) || 0]).filter(([d]) => d < today);
    // Competitors: DefiLlama's Prediction Market category (notional volume), Polymarket's products grouped.
    const groupName = name => /^Polymarket/i.test(name) ? 'Polymarket' : name;
    const prediction = new Map((notional?.protocols ?? []).filter(p => p.category === 'Prediction Market').map(p => [p.name, groupName(p.name)]));
    const competition = [];
    for (const [t, row] of notional?.totalDataChartBreakdown ?? []) {
      const date = dayOf(Number(t) * 1000);
      if (date >= today) continue;
      const out = { date };
      for (const [name, value] of Object.entries(row)) { const venue = prediction.get(name); if (venue && Number(value) > 0) out[venue] = (out[venue] ?? 0) + Number(value); }
      competition.push(out);
    }
    const fees = (Array.isArray(feeLabels) ? feeLabels : []).map(([t, row]) => ({ date: dayOf(Number(t) * 1000), outcome: num(row?.['Outcome Fees']), builder: num(row?.['Builder Code Fees']) })).filter(r => r.date < today);
    // Per outcome per day: [face value, trades, cash value of the Yes side].
    const metaOf = { ...hip4Live.meta, ...saved.outcomes };
    const ids = new Set([...Object.keys(saved.outcomes), ...Object.values(hip4Live.days).flatMap(d => Object.keys(d))]);
    const outcomes = [...ids].filter(id => metaOf[id]).map(id => {
      const o = { live: false, ...metaOf[id] };
      const days = {};
      // Both sides of an outcome carry the same trades (Yes at p = No at 1 − p), so side 0 alone gives each trade once:
      // face value = contracts traded ( each, hl.eco's and Polymarket's convention), trades = candle count.
      for (const [date, [usdValue, n, contracts]] of Object.entries(saved.daily[`#${Number(id) * 10}`] ?? {})) days[date] = [contracts ?? 0, n, usdValue];
      // The live stream catches markets that settle between candle reads; the larger count of the two is the complete one.
      for (const [date, day] of Object.entries(hip4Live.days)) { const v = day[id]; if (v && (!days[date] || v[0] > days[date][0])) days[date] = [Math.round(v[0]), v[1], days[date]?.[2] ?? null]; }
      return { id: Number(id), ...o, days };
    }).filter(o => Object.keys(o.days).length);
    return {
      timestamp: Date.now(),
      data: {
        volume: pairs(volume?.totalDataChart), volumeAllTime: volume?.totalAllTime ?? null, face: pairs(face?.totalDataChart), fees, competition, outcomes,
        live: { since: hip4Live.since, connected: hip4Live.connected, coins: hip4Live.coins, lastTrade: hip4Live.lastTrade, coverage: Object.fromEntries(Object.keys(hip4Live.days).map(d => [d, Math.min(1, (hip4Live.uptime[d] ?? 0) / (d === today ? Math.max(60, (Date.now() - dayStart(d)) / 1000) : 86_400))])) },
        hd: [...hdDays.values()].sort((a, b) => a.date.localeCompare(b.date)),
        candleStatus: { loading: Boolean(hip4Job), done: hip4Status.done, total: hip4Status.total, updated: saved.at || null, error: hip4Status.error },
      },
    };
  }

  // ======================= Builder fills: every builder's every fill, from Hyperliquid =======================
  // Hyperliquid publishes one LZ4 CSV per builder per UTC day (stats-data.hyperliquid.xyz/Mainnet/builder_fills).
  // Read day by day, oldest first, they give exact per-builder volume, builder fees, fills and traders, the exact
  // number of wallets that traded through any builder code that day, and the first day each wallet ever did.
  const BUILDER_DAYS_FILE = new URL('claude-builder-days-v2.json', CACHE_DIR);
  const BUILDER_USERS_FILE = new URL('claude-builder-users-v2.json', CACHE_DIR);
  const BUILDERS_FROM = '2025-07-01';
  let bState = null;
  let bUsers = null;
  let bJob = null;
  const bStatus = { day: null, daysDone: 0, daysTotal: 0, mb: 0, error: null, builders: 0 };
  const hypedexer = async path => {
    const key = process.env.HYPERDEXER_API_KEY?.trim();
    if (!key) throw new Error('no Hypedexer key');
    const response = await fetch(`https://api.hypedexer.com${path}`, { headers: { 'X-API-Key': key }, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`Hypedexer HTTP ${response.status}`);
    return response.json();
  };
  // Yields the decoded blocks of an LZ4 frame one at a time (each at most 4 MB), so big files never sit whole in memory.
  function* lz4Blocks(buf) {
    let p = 0;
    while (p < buf.length) {
      const magic = buf.readUInt32LE(p); p += 4;
      if ((magic & 0xfffffff0) === 0x184d2a50) { p += 4 + buf.readUInt32LE(p); continue; }
      if (magic !== 0x184d2204) throw new Error('not an LZ4 frame');
      const flg = buf[p]; p += 3;
      if (flg & 0x08) p += 8;
      if (flg & 0x01) p += 4;
      // One work buffer per file: [64 KB history][up to 4 MB block]. Each block is consumed before the next is decoded.
      const work = Buffer.allocUnsafe(65536 + (4 << 20) + 64);
      let histLen = 0;
      for (;;) {
        const size = buf.readUInt32LE(p); p += 4;
        if (size === 0) break;
        const n = size & 0x7fffffff;
        const block = buf.subarray(p, p + n); p += n;
        if (flg & 0x10) p += 4;
        const start = 65536;
        let end;
        if (size & 0x80000000) { block.copy(work, start); end = start + n; } else end = lz4Block(block, work, start);
        yield work.subarray(start, end);
        // Keep the last 64 KB (history + this block) just before the next block's start.
        const keep = Math.min(65536, histLen + end - start);
        work.copy(work, start - keep, end - keep, end);
        histLen = keep;
      }
      if (flg & 0x04) p += 4;
    }
  }
  // Decodes one LZ4 block into out[o...], reading matches back into the history kept before o. Returns the end offset.
  function lz4Block(src, out, o) {
    let i = 0;
    while (i < src.length) {
      const token = src[i++];
      let lit = token >> 4;
      if (lit === 15) { let b; do { b = src[i++]; lit += b; } while (b === 255); }
      src.copy(out, o, i, i + lit); o += lit; i += lit;
      if (i >= src.length) break;
      const off = src[i] | (src[i + 1] << 8); i += 2;
      let len = token & 15;
      if (len === 15) { let b; do { b = src[i++]; len += b; } while (b === 255); }
      len += 4;
      if (off >= len) { out.copy(out, o, o - off, o - off + len); o += len; }
      else for (let k = 0; k < len; k++) { out[o] = out[o - off]; o++; }
    }
    return o;
  }
  // Builder addresses: DefiLlama's builder list (names and start dates) plus every builder Hypedexer knows (/builders/list, about
  // 2,100). All of them are needed for traders: on 2026-12-09 the 248 largest gave 44,156 wallets, all 2,137 gave 46,718 (hl.eco ~46.8K).
  async function builderDirectory() {
    const prettify = key => key.replace(/-(perps|app)$/i, '').split(/[-_]/).map(w => w ? w[0].toUpperCase() + w.slice(1) : w).join(' ');
    const dir = { ...(bState.builders ?? {}) };
    try {
      const text = await (await fetch('https://raw.githubusercontent.com/DefiLlama/dimension-adapters/master/factory/hyperliquid.ts', { signal: AbortSignal.timeout(30_000) })).text();
      const re = /"?([A-Za-z0-9._-]+)"?\s*:\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g;
      let m;
      while ((m = re.exec(text))) {
        const body = m[2];
        if (/market:\s*["'](outcome|hip3|spot)/.test(body) && !/addresses/.test(body)) continue;
        const start = /start:\s*["']([\d-]+)/.exec(body)?.[1];
        for (const [address] of body.matchAll(/0x[0-9a-fA-F]{40}/g)) {
          const a = address.toLowerCase();
          dir[a] = { name: dir[a]?.name && !dir[a].fromHd ? dir[a].name : prettify(m[1]), start: start && (!dir[a]?.start || start < dir[a].start) ? start : dir[a]?.start ?? start };
        }
      }
    } catch { /* keep the saved list */ }
    try {
      const r = await hypedexer('/builders/list');
      const list = Array.isArray(r.data) ? r.data : r.data?.builders ?? [];
      for (const b of list) {
        const a = String(b.address ?? b.builder ?? '').toLowerCase();
        if (/^0x[0-9a-f]{40}$/.test(a) && !dir[a]) dir[a] = { name: b.name || b.builderName || `${a.slice(0, 6)}…${a.slice(-4)}`, fromHd: true };
      }
      await sleep(1_200);
      for (const sort of ['builder_fees', 'unique_users', 'volume']) {
        const r = await hypedexer(`/builders/top?timeframe=30d&sort=${sort}&limit=80`);
        for (const b of r.data?.builders ?? []) {
          const a = b.builder.toLowerCase();
          if (!dir[a]) dir[a] = { name: b.builderName || `${a.slice(0, 6)}…${a.slice(-4)}`, fromHd: true };
        }
        await sleep(1_200);
      }
    } catch { /* no key or offline: DefiLlama's list alone */ }
    return dir;
  }
  async function loadBuilderState() {
    if (bState) return;
    try { bState = JSON.parse(await readFile(BUILDER_DAYS_FILE, 'utf8')); } catch { bState = { days: {}, builders: {}, listAt: 0 }; }
    try { bUsers = new Set(JSON.parse(await readFile(BUILDER_USERS_FILE, 'utf8'))); } catch { bUsers = new Set(); }
    // Days are only trusted in order: drop any day after a gap so first-seen stays exact.
  }
  async function saveBuilderState() {
    await mkdir(CACHE_DIR, { recursive: true }).catch(() => {});
    await writeFile(BUILDER_DAYS_FILE, JSON.stringify(bState)).catch(() => {});
    await writeFile(BUILDER_USERS_FILE, JSON.stringify([...bUsers])).catch(() => {});
  }
  async function builderDay(address, day) {
    const url = `https://stats-data.hyperliquid.xyz/Mainnet/builder_fills/${address}/${day.replace(/-/g, '')}.csv.lz4`;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const response = await fetch(url, { signal: AbortSignal.timeout(120_000) }).catch(() => null);
      if (response?.status === 403 || response?.status === 404) return null;
      if (response?.ok) {
        const buf = Buffer.from(await response.arrayBuffer());
        bStatus.mb += buf.length / 1e6;
        const users = new Set();
        let volume = 0, fees = 0, fills = 0, hip3 = 0;
        let iu = -1, ip = -1, is = -1, ib = -1, ic = -1;
        let carry = '';
        const line = row => {
          const c = row.split(',');
          if (iu < 0) { iu = c.indexOf('user'); ip = c.indexOf('px'); is = c.indexOf('sz'); ib = c.indexOf('builder_fee'); ic = c.indexOf('coin'); return; }
          const v = Number(c[ip]) * Number(c[is]);
          volume += v; fees += Number(c[ib]) || 0; fills++;
          // Copy the address out: a substring would keep the whole multi-MB block text alive inside the Set.
          if (!users.has(c[iu])) users.add((' ' + c[iu]).slice(1));
          if (c[ic]?.includes(':')) hip3 += v;
        };
        for (const block of lz4Blocks(buf)) {
          const text = carry + block.toString('latin1');
          let pos = 0, nl;
          while ((nl = text.indexOf('\n', pos)) >= 0) { if (nl > pos) line(text.slice(pos, nl)); pos = nl + 1; }
          carry = text.slice(pos);
        }
        if (carry) line(carry);
        return { volume, fees, fills, users, hip3 };
      }
      await sleep(4_000 * attempt);
    }
    throw new Error(`builder file ${day} failed`);
  }
  async function builderFills() {
    await loadBuilderState();
    if (bJob) return;
    bJob = (async () => {
      if (Date.now() - (bState.listAt ?? 0) > 14 * DAY || !Object.keys(bState.builders ?? {}).length) {
        bState.builders = await builderDirectory();
        bState.listAt = Date.now();
      }
      const addresses = Object.keys(bState.builders);
      bStatus.builders = addresses.length;
      const done = Object.keys(bState.days).sort();
      let day = done.length ? dayOf(dayStart(done.at(-1)) + DAY) : BUILDERS_FROM;
      const last = dayOf(Date.now() - DAY);
      bStatus.daysTotal = Math.max(0, Math.round((dayStart(last) - dayStart(BUILDERS_FROM)) / DAY) + 1);
      bStatus.daysDone = done.length;
      while (day <= last) {
        bStatus.day = day;
        const results = {};
        const queue = addresses.filter(a => !bState.builders[a].start || bState.builders[a].start <= day);
        const workers = Array.from({ length: 16 }, async () => {
          while (queue.length) {
            const a = queue.shift();
            const r = await builderDay(a, day).catch(() => builderDay(a, day));
            if (r && r.fills) results[a] = r;
          }
        });
        await Promise.all(workers);
        // Hyperliquid publishes a day's files a day or two later: stop at a recent day that is missing most builders.
        const prev = bState.days[dayOf(dayStart(day) - DAY)];
        const expected = prev ? Object.keys(prev.b).length : 0;
        if (day >= dayOf(Date.now() - 4 * DAY) && Object.keys(results).length < Math.max(1, 0.6 * expected)) break;
        const union = new Set();
        let fresh = 0;
        for (const r of Object.values(results)) for (const u of r.users) union.add(u);
        for (const u of union) if (!bUsers.has(u)) { bUsers.add(u); fresh++; }
        bState.days[day] = {
          b: Object.fromEntries(Object.entries(results).map(([a, r]) => [a, [Math.round(r.volume), Math.round(r.fees * 100) / 100, r.fills, r.users.size, Math.round(r.hip3)]])),
          traders: union.size, fresh,
        };
        bStatus.daysDone++;
        if (bStatus.daysDone % 10 === 0) await saveBuilderState();
        day = dayOf(dayStart(day) + DAY);
      }
      await saveBuilderState();
    })().catch(async error => { bStatus.error = error.message; await saveBuilderState(); setTimeout(builderFills, 10 * 60_000).unref?.(); }).finally(() => { bJob = null; });
  }
  // Start on server start, then check every 6 hours for newly published days.
  builderFills();
  setInterval(builderFills, 6 * HOUR).unref?.();

  // ======================= Builder codes =======================
  // Tehcscreener's Hyperliquid builder table (per builder per day: volume, builder fees, traders, fills), which matches
  // Hyperliquid's own builder_fills files exactly (checked Phantom, Dec 8: volume, fees, traders and fills).
  // Hypedexer calls cost credits (free plan ~5,000 a month): cached on disk, never refetched by the Refresh button.
  const HD_FILE = new URL('claude-hypedexer.json', CACHE_DIR);
  let hdCache = null;
  const hdPending = new Map();
  async function hdCached(path, ttl) {
    if (!hdCache) { try { hdCache = JSON.parse(await readFile(HD_FILE, 'utf8')); } catch { hdCache = {}; } }
    const hit = hdCache[path];
    if (hit && Date.now() - hit.at < ttl) return hit.data;
    if (hdPending.has(path)) return hdPending.get(path);
    const job = (async () => {
      try {
        const data = await hypedexer(path);
        hdCache[path] = { at: Date.now(), data };
        await mkdir(CACHE_DIR, { recursive: true }).catch(() => {});
        await writeFile(HD_FILE, JSON.stringify(hdCache)).catch(() => {});
        return data;
      } catch (error) { if (hit) return hit.data; throw error; }
    })().finally(() => hdPending.delete(path));
    hdPending.set(path, job);
    return job;
  }

  // Hyperliquid's builder_fills file for a day is sometimes published cut short (e.g. 2026-12-02 stops at 12:00 UTC, for every
  // builder). Tehcscreener counts the full day for its largest builders and matches the files exactly on complete days, so:
  // a day where those builders' files hold < 97% of Tehcscreener's fees is marked truncated; on it, Tehcscreener's builders take
  // Tehcscreener's numbers (exact) and every other builder's volume, fees and fills are scaled up by the share missing (an estimate,
  // flagged with est). Traders do not scale with hours, so the day's trader count only adds the wallets Tehcscreener shows missing.
  function patchTruncated(days, apps) {
    const rows = Object.entries(bState.days).sort(([a], [b]) => a.localeCompare(b)).map(([date, d]) => ({ date, ...d }));
    const at = Object.fromEntries(days.map((d, i) => [d, i]));
    const addresses = new Set(rows.flatMap(r => Object.keys(r.b)));
    // Which builder address each Tehcscreener app is: the one whose daily fees match it (within 0.5%) on most days.
    const mapped = [];
    for (const app of apps) {
      if (app.kind === 'direct') continue;
      let best = null, bestHits = 0, tested = 0;
      for (const r of rows) { const t = app.fees[at[r.date]]; if (t > 500) tested++; }
      for (const a of addresses) {
        let hits = 0;
        for (const r of rows) { const t = app.fees[at[r.date]], v = r.b[a]; if (t > 500 && v && Math.abs(v[1] / t - 1) < 0.005) hits++; }
        if (hits > bestHits) { bestHits = hits; best = a; }
      }
      if (best && bestHits >= 0.5 * tested) mapped.push({ app, address: best });
    }
    // A day with no files at all (2026-07-08: every builder 403): Tehcscreener's builders, plus the rest estimated from their
    // ratio to Tehcscreener's builders on the nearest complete days before and after.
    const mappedSet = new Set(mapped.map(m => m.address));
    const split = r => { let m = [0, 0, 0], o = [0, 0, 0]; for (const [a, v] of Object.entries(r.b)) { const t = mappedSet.has(a) ? m : o; t[0] += v[0]; t[1] += v[1]; t[2] += v[3]; } return { m, o, traders: r.traders }; };
    rows.forEach((r, k) => {
      if (Object.keys(r.b).length || !mapped.some(({ app }) => app.fees[at[r.date]] > 0)) return;
      const near = [rows[k - 1], rows[k + 1]].filter(x => x && Object.keys(x.b).length).map(split);
      if (!near.length) return;
      const i = at[r.date];
      const b = {};
      let mf = 0, mv = 0, mt = 0;
      for (const { app, address } of mapped) {
        if (!(app.fees[i] > 0)) continue;
        b[address] = [Math.round(app.volume[i] ?? 0), Math.round(app.fees[i] * 100) / 100, app.trades[i] ?? 0, app.traders[i] ?? 0, 0];
        mv += app.volume[i] ?? 0; mf += app.fees[i]; mt += app.traders[i] ?? 0;
      }
      const avg = f => near.reduce((s, x) => s + f(x), 0) / near.length;
      b.other = [Math.round(mv * avg(x => x.o[0] / x.m[0])), Math.round(mf * avg(x => x.o[1] / x.m[1]) * 100) / 100, 0, 0, 0];
      Object.assign(r, { b, traders: Math.round(mt * avg(x => x.traders / (x.m[2] || 1))), fresh: r.fresh, est: true, cover: 0 });
    });
    for (const r of rows) {
      const i = at[r.date];
      if (r.cover === 0) continue;
      const ratios =mapped.map(({ app, address }) => [app.fees[i], r.b[address]?.[1]]).filter(([t, v]) => t > 500 && v != null).map(([t, v]) => v / t).sort((a, b) => a - b);
      if (ratios.length < 3) continue;
      const cover = ratios[ratios.length >> 1];
      if (cover >= 0.97) continue;
      const scale = 1 / Math.max(cover, 0.05);
      const b = {};
      for (const [a, v] of Object.entries(r.b)) b[a] = [Math.round(v[0] * scale), Math.round(v[1] * scale * 100) / 100, Math.round(v[2] * scale), v[3], Math.round(v[4] * scale)];
      let addTraders = 0;
      for (const { app, address } of mapped) {
        if (!(app.fees[i] > 0)) continue;
        const v = r.b[address];
        const hip3Share = v && v[0] ? v[4] / v[0] : 0;
        addTraders += Math.max(0, (app.traders[i] ?? 0) - (v?.[3] ?? 0));
        b[address] = [Math.round(app.volume[i] ?? 0), Math.round(app.fees[i] * 100) / 100, app.trades[i] ?? 0, app.traders[i] ?? 0, Math.round((app.volume[i] ?? 0) * hip3Share)];
      }
      Object.assign(r, { b, traders: r.traders + addTraders, est: true, cover: Math.round(cover * 1000) / 1000 });
    }
    return rows;
  }
  async function builders(refresh) {
    builderFills();
    await loadBuilderState();
    const [live24, active24] = await Promise.all([
      hdCached('/builders/stats?timeframe=24h', 3 * HOUR).catch(() => null),
      hdCached('/overview/active-traders-24h', 3 * HOUR).catch(() => null),
    ]);
    const { data } = await getFeed('https://tehcscreener.com/api/perps?window=all&trim=1&dex=hyperliquid', refresh, {}, null, 1_800_000);
    const n = data.days.length;
    const full = (arr, start = 0) => { const out = new Array(n).fill(null); (arr ?? []).forEach((v, i) => { out[start + i] = v; }); return out; };
    const chain = data.chains?.find(c => c.chain === 'hyperliquid') ?? data.chains?.[0];
    const apps = data.apps.map(a => ({
      app: a.app, kind: a.kind, name: a.display_name, color: a.color, firstDay: a.first_day,
      volume: full(a.volume_usd, a.start), fees: full(a.fees_usd, a.start), traders: full(a.traders, a.start), trades: full(a.trades, a.start),
    }));
    return {
      timestamp: Date.now(),
      data: {
        days: data.days, through: data.complete_through,
        chain: { volume: full(chain?.volume_usd, chain?.start), fees: full(chain?.fees_usd, chain?.start), traders: full(chain?.traders, chain?.start) },
        apps,
        fills: patchTruncated(data.days, apps),
        names: { ...Object.fromEntries(Object.entries(bState.builders ?? {}).map(([a, b]) => [a, b.name])), other: 'Smaller builders (estimated, no file)' },
        fillStatus: { running: Boolean(bJob), ...bStatus, lifetime: bUsers?.size ?? 0 },
        live24: live24?.data ?? null, activeTraders24h: active24?.data?.value ?? null,
        xyzTraders: xyzTracker.summary().days,
      },
    };
  }

  // ======================= HyperEVM =======================
  async function hyperevm(refresh) {
    const llama = (path, ttl = 1_800_000) => getFeed(`https://api.llama.fi/${path}`, refresh, {}, null, ttl).then(result => result.data).catch(() => null);
    const [users, txs, fresh, fees, revenue, overview] = await Promise.all([
      llama('summary/active-users/hyperliquid-l1'),
      llama('summary/active-users/hyperliquid-l1?dataType=dailyTransactionsCount'),
      llama('summary/new-users/hyperliquid-l1'),
      llama('summary/fees/hyperliquid-l1?dataType=dailyFees'),
      llama('summary/fees/hyperliquid-l1?dataType=dailyRevenue'),
      llama('overview/active-users', 6 * HOUR),
    ]);
    const today = dayOf(Date.now());
    const pairs = rows => (Array.isArray(rows) ? rows : []).map(([t, v]) => [dayOf(Number(t) * 1000), Number(v) || 0]).filter(([d]) => d < today);
    // Apps on HyperEVM by daily active addresses (DefiLlama's latest day).
    const apps = (overview?.protocols ?? []).map(p => ({ name: p.displayName || p.name, users: num(p.breakdown24h?.hyperliquid ? Object.values(p.breakdown24h.hyperliquid).reduce((s, v) => s + num(v), 0) : 0), category: p.category }))
      .filter(p => p.users > 0 && p.category !== 'Chain').sort((a, b) => b.users - a.users).slice(0, 15);
    return {
      timestamp: Date.now(),
      data: { users: pairs(users?.totalDataChart), txs: pairs(txs?.totalDataChart), newUsers: pairs(fresh?.totalDataChart), fees: pairs(fees?.totalDataChart), revenue: pairs(revenue?.totalDataChart), feesAllTime: fees?.totalAllTime ?? null, apps },
    };
  }

  return {
    sources: {},
    special: {
      'claude-hip4': hip4,
      'claude-builders': builders,
      'claude-hyperevm': hyperevm,
      'claude-trade-xyz': tradeXyz,
      'claude-defi-rank': defiRank,
      'claude-wall-street': wallStreet,
      'claude-venues': venues,
      'claude-evm-burns': evmBurns,
      'claude-team-unlocks': teamUnlocks,
      'claude-revenue': revenue,
      'claude-buybacks': buybacks,
      'claude-supply': supply,
    },
  };
}
