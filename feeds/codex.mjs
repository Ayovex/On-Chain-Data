const dayMs = 86_400_000;
const isoDay = time => new Date(time).toISOString().slice(0, 10);
const hype = '0x0d01dc56dcaaca66ad901c959b4011ec';
const team = '0x43e9abea1910387c4292bca4b94de81462f8a251';
const assistance = '0xfefefefefefefefefefefefefefefefefefefefe';
const zero = '0x0000000000000000000000000000000000000000';
const dead = '0x000000000000000000000000000000000000dead';
const qwantify = 'https://api.qwantify.io/api/team-wallets/overview?tokenSymbol=HYPE';
const protocolRevenue = 'https://api.llama.fi/summary/fees/hyperliquid?dataType=dailyRevenue';
const evmRevenue = 'https://api.llama.fi/summary/fees/hyperliquid-l1?dataType=dailyRevenue&excludeTotalDataChartBreakdown=true';
const burnTracker = 'https://cryptoburntracker.com/api/v1/assets/hype/summary';
const asxnBuybacks = 'https://api-data.asxn.xyz/api/data/hl-buybacks';
const value = raw => raw == null || raw === '' || !Number.isFinite(Number(raw)) ? null : Number(raw);
const sum = items => items.reduce((total, item) => total + item, 0);
const data = async request => (await request).data;
const optional = request => data(request).catch(() => null);
const result = payload => ({ timestamp: Date.now(), data: payload });
const keyhole = metric => `https://cryptokeyhole.com/api/v1/series?metric=hype.${metric}&interval=24h&start=1793318400&limit=20000`;
const archivedStake = new Map();

function buybackDays(asxn, tokens, dollars) {
  const rows = new Map();
  for (const row of asxn ?? []) {
    const day = row.date.slice(0, 10);
    rows.set(day, { day, hype: value(row.sz), usd: value(row.ntl), source: 'ASXN' });
  }
  const spend = new Map((dollars?.points ?? []).map(point => [point.t, point]));
  for (const point of tokens?.points ?? []) {
    const usd = spend.get(point.t);
    if (!usd) continue;
    const day = isoDay(point.t * 1000);
    rows.set(day, { day, hype: value(point.v), usd: value(usd.v), partial: point.finality === 'partial' || usd.finality === 'partial', source: 'CryptoKeyhole' });
  }
  return [...rows.values()].sort((a, b) => a.day.localeCompare(b.day));
}

function pointsByDay(series) {
  return new Map((series?.points ?? []).map(point => [isoDay(point.t * 1000), point]));
}

function issuanceDays(emissions, candles) {
  const reserve = pointsByDay(emissions);
  const closes = new Map((candles ?? []).map(candle => [isoDay(candle.t), value(candle.c)]));
  return [...reserve.entries()].flatMap(([day, point]) => {
    const previous = reserve.get(isoDay(point.t * 1000 - dayMs));
    if (!previous || !Number.isFinite(value(previous.v)) || !Number.isFinite(value(point.v))) return [];
    const change = value(previous.v) - value(point.v);
    const close = closes.get(day);
    if (change < 0) return [];
    return [{ day, hype: change, usd: close > 0 ? change * close : null, partial: point.finality === 'partial' }];
  }).sort((a, b) => a.day.localeCompare(b.day));
}

function stakeSnapshot(validators, exclusions) {
  if (!validators?.length) return {};
  const wholeHype = row => value(row.stake) / 1e8;
  const staked = sum(validators.map(wholeHype));
  const foundation = sum(validators.filter(row => row.name?.startsWith('Hyper Foundation')).map(wholeHype));
  const estimatedRates = validators.map(row => {
    const apr = value(row.stats?.find(([period]) => period === 'day')?.[1]?.predictedApr);
    const commission = value(row.commission);
    return apr > 0 && commission >= 0 && commission < 1 ? apr / (1 - commission) : null;
  }).filter(Number.isFinite).sort((a, b) => a - b);
  const middle = Math.floor(estimatedRates.length / 2);
  const rate = estimatedRates.length ? (estimatedRates[middle] + estimatedRates[Math.floor((estimatedRates.length - 1) / 2)]) / 2 : null;
  return {
    staked, foundation, otherValidators: staked - foundation,
    circulatingStaked: exclusions.some(amount => amount == null) ? null : staked - sum(exclusions),
    estimatedIssuance: rate == null ? null : staked * rate / 365,
  };
}

function archivePoint(day, addresses) {
  const key = `${day}/${addresses.join(',')}`;
  if (archivedStake.has(key)) return archivedStake.get(key);
  const request = (async () => {
    const end = Date.parse(`${day}T00:00:00Z`) / 1000 + dayMs / 1000 - 1;
    const url = `https://api.hypurrscan.io/holdersAtTime/stakedHYPE/${end}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(9_000) });
    if (!response.ok) throw new Error(`Hypurrscan HTTP ${response.status}`);
    const { lastUpdate, holders } = await response.json();
    if (!holders || lastUpdate > end || end - lastUpdate > 30 * 3600) throw new Error('No recent archived stake');
    const staked = sum(Object.values(holders).map(value));
    const excluded = sum(addresses.map(address => value(holders[address]) ?? 0));
    if (!(staked > 0) || excluded > staked) throw new Error('Invalid stake archive');
    return { staked, circulatingStaked: staked - excluded, stakedAt: lastUpdate };
  })().catch(() => {
    archivedStake.delete(key);
    return {};
  });
  archivedStake.set(key, request);
  return request;
}

async function backfillStake(history, addresses, today) {
  const closed = history.filter(row => row.day < today && Number.isFinite(row.circulating));
  const dailyFrom = closed.length - 7;
  const targets = closed.filter((row, i) => i === 0 || i >= dailyFrom || new Date(`${row.day}T00:00:00Z`).getUTCDay() === 0);
  for (let i = 0; i < targets.length; i += 3) {
    await Promise.all(targets.slice(i, i + 3).map(async row => {
      const stake = await archivePoint(row.day, addresses);
      if (stake.circulatingStaked == null || stake.circulatingStaked > row.circulating) return;
      Object.assign(row, stake, { unstaked: row.circulating - stake.circulatingStaked });
    }));
  }
}

export default function register({ getFeed, hlInfo }) {
  const supply = refresh => hlInfo('tokenDetails', refresh, { tokenId: hype });
  const buybacks = async refresh => {
    const [asxn, tokens, dollars] = await Promise.all([
      optional(getFeed(asxnBuybacks, refresh)),
      optional(getFeed(keyhole('TokensBoughtBack'), refresh)),
      optional(getFeed(keyhole('BuybackSpendUsd'), refresh)),
    ]);
    return buybackDays(asxn, tokens, dollars);
  };

  return { sources: {}, special: {
    'codex-team-unlocks': async refresh => {
      const [overview, quote] = await Promise.all([data(getFeed(qwantify, refresh)), optional(supply(refresh))]);
      const spotPrice = value(quote?.midPx ?? quote?.markPx);
      const price = spotPrice ?? value(overview.tokenMidPriceUsd);
      const months = overview.months.map(row => ({
        month: row.label,
        day: isoDay(Date.parse(`1 ${row.label} UTC`)),
        distributed: value(row.distributedFromHyperLabs),
        held: value(row.currentTotalBalance),
        sent: value(row.sentOutTotal),
        sold: value(row.soldToken),
      })).sort((a, b) => a.day.localeCompare(b.day));
      return result({ months, price, priceDate: spotPrice == null ? overview.tokenMidPriceUpdatedAt : null, synced: overview.lastSyncedAt });
    },

    'codex-burns': async refresh => {
      const endTime = (Math.floor(Date.now() / dayMs) + 1) * dayMs;
      const [token, account, report, purchases, emissions, candles] = await Promise.all([
        data(supply(refresh)),
        optional(hlInfo('spotClearinghouseState', refresh, { user: assistance })),
        optional(getFeed(burnTracker, refresh)),
        buybacks(refresh),
        optional(getFeed(keyhole('FutureEmissions'), refresh)),
        optional(hlInfo('candleSnapshot', refresh, { req: { coin: '@107', interval: '1d', startTime: Date.UTC(2024, 10, 29), endTime } })),
      ]);
      const excluded = new Map(token.nonCirculatingUserBalances);
      const holding = value(excluded.get(assistance));
      const balance = account?.balances?.find(row => row.coin === 'HYPE');
      const price = value(token.midPx ?? token.markPx);
      const total = value(token.totalSupply);
      const circulating = value(token.circulatingSupply);
      const future = value(token.futureEmissions);
      const other = sum([...excluded].filter(([address]) => ![team, assistance, zero, dead].includes(address)).map(([, raw]) => value(raw)));
      return result({
        price, total, circulating, holding,
        percentOfCirculating: circulating > 0 && holding != null ? holding / circulating * 100 : null,
        averageEntry: value(balance?.total) > 0 && value(balance?.entryNtl) > 0 ? value(balance.entryNtl) / value(balance.total) : null,
        purchases,
        issuance: issuanceDays(emissions, candles),
        allocation: [
          ['Circulating', circulating],
          ['Unissued and reserved', future],
          ['Team wallet', value(excluded.get(team))],
          ['Assistance Fund', holding],
          ['HyperCore null and dead addresses', sum([value(excluded.get(zero)), value(excluded.get(dead))])],
          ...(other ? [['Other excluded balances', other]] : []),
        ],
        coreBurn: value(token.maxSupply) != null && total != null ? value(token.maxSupply) - total : null,
        evmBurn: value(report?.data?.mechanismBreakdown?.find(row => row.mechanismId === 'hype-hyperevm-gas')?.amountDecimal),
      });
    },

    'codex-supply': async refresh => {
      const [token, validators, history] = await Promise.all([
        data(supply(refresh)),
        optional(hlInfo('validatorSummaries', refresh)),
        optional(getFeed(keyhole('CirculatingSupply'), refresh)),
      ]);
      const excluded = token.nonCirculatingUserBalances.filter(([address]) => address !== zero && address !== dead);
      const today = isoDay(Date.now());
      const circulatingHistory = [...pointsByDay(history)].map(([day, point]) => ({ day, circulating: value(point.v) }))
        .sort((a, b) => a.day.localeCompare(b.day));
      const [delegated] = await Promise.all([
        Promise.all(excluded.map(async ([address, balance]) => {
          const summary = await optional(hlInfo('delegatorSummary', refresh, { user: address }));
          const amount = value(summary?.delegated);
          return amount == null ? null : Math.min(value(balance), amount);
        })),
        backfillStake(circulatingHistory, excluded.map(([address]) => address), today),
      ]);
      const stake = stakeSnapshot(validators, delegated);
      const circulating = value(token.circulatingSupply);
      return result({
        day: today, circulating, ...stake,
        unstaked: stake.circulatingStaked != null && circulating != null ? circulating - stake.circulatingStaked : null,
        circulatingHistory,
      });
    },

    'codex-revenue': async refresh => {
      const [protocol, evm, interest] = await Promise.all([
        optional(getFeed(protocolRevenue, refresh)),
        optional(getFeed(evmRevenue, refresh)),
        optional(hlInfo('aqav2InterestHistory', refresh, { token: 0 })),
      ]);
      const rows = new Map();
      for (const [time, networks] of protocol?.totalDataChartBreakdown ?? []) {
        const day = isoDay(time * 1000);
        const components = Object.assign({}, ...Object.values(networks));
        rows.set(day, {
          day,
          perps: value(components['Hyperliquid Perps']),
          spot: value(components['Hyperliquid Spot Orderbook']),
          outcomes: value(components['Hyperliquid Outcomes']),
        });
      }
      for (const [time, raw] of evm?.totalDataChart ?? []) {
        const day = isoDay(time * 1000);
        rows.set(day, { ...rows.get(day), day, gas: value(raw) });
      }
      const active = (interest ?? []).filter(([, row]) => row.active && value(row.interest) != null).sort(([a], [b]) => a.localeCompare(b));
      const last = active.at(-1);
      return result({
        rows: [...rows.values()].sort((a, b) => a.day.localeCompare(b.day)),
        protocolAvailable: !!protocol,
        evmAvailable: !!evm,
        reserve: last ? {
          annualized: value(last[1].interest) * 365.25,
          accrued: sum(active.map(([, row]) => value(row.interest))),
          day: last[0],
        } : null,
      });
    },
  } };
}
