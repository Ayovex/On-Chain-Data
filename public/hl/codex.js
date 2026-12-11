const dayMs = 86_400_000;
const green = '#66dfbf';
const blue = '#639cff';
const gold = '#f5b568';
const purple = '#b497f6';
const red = '#f98caa';
const keyhole = 'https://cryptokeyhole.com/';
const revenueSources = [
  ['perps', 'Perps incl. priority fees and reserve yield', green],
  ['spot', 'Spot incl. auctions', blue],
  ['outcomes', 'Outcomes', gold],
  ['gas', 'HyperEVM gas', purple],
];
const unlockSources = [
  ['held', 'Still held', green],
  ['sent', 'Sent out', gold],
  ['sold', 'Sold · inferred', red],
];

function rowSeries(fields, rows) {
  return fields.map(([key, label, color]) => ({ label, color, values: rows.map(row => row[key] ?? null) }));
}

function denseDays(rows, utc) {
  if (!rows.length) return [];
  const byDay = new Map(rows.map(row => [row.day, row]));
  const end = utc(rows.at(-1).day);
  const days = [];
  for (let time = utc(rows[0].day); time <= end; time += dayMs) {
    const day = new Date(time).toISOString().slice(0, 10);
    days.push(byDay.get(day) ?? { day });
  }
  return days;
}

function withRange(kit, group, days, overview, charts, redraw, { preset = 'all', weekly = false, monthlyOnly = false } = {}) {
  const controls = kit.rangeControls(days, overview, redraw, preset);
  group.body.append(controls.host, ...charts.map(item => item.card));
  group.disposers.push(() => {
    controls.dispose();
    for (const item of charts) item.dispose?.();
  });
  if (monthlyOnly) controls.host.querySelector('[aria-label="Chart time frame"]').hidden = true;
  if (weekly) controls.host.querySelector('[data-value="weekly"]').click();
  else controls.update();
}

function sourceNote(kit, group, description, sources = []) {
  const note = kit.element('p', 'card-note', description);
  for (const [url, label] of sources) note.append(' · ', kit.sourceLink(url, label));
  group.body.append(note);
}

function message(kit, group, body) {
  group.body.append(kit.element('p', 'card message', body));
}

function renderUnlocks(kit, group, data) {
  const { months, price, priceDate } = data;
  if (!months.length) {
    message(kit, group, 'Qwantify has no monthly team unlocks.');
    return;
  }

  const card = kit.element('figure', 'card');
  const title = kit.element('h3', '', 'Monthly team unlocks');
  const note = kit.element('p', 'card-note',
    `USD values use ${priceDate ? `Qwantify’s quoted price from ${kit.dateLabel(priceDate.slice(0, 10), true)}` : 'the live Hyperliquid spot price'} (${kit.usdFull(price)} per HYPE). Qwantify tracks gross transfers, which can include movements between team wallets.`);
  const heading = kit.element('div');
  heading.append(title, note);
  const header = kit.element('figcaption', 'card-head');
  header.append(heading);
  const legend = kit.element('div', 'legend');
  legend.setAttribute('aria-label', 'Unlock series');
  legend.setAttribute('role', 'group');
  const tableArea = kit.element('div', 'table-area');
  const table = kit.element('table');
  table.setAttribute('aria-label', 'Monthly HYPE distributions and dollar values');
  const thead = kit.element('thead');
  const headerRow = kit.element('tr');
  for (const name of ['Month', 'Distribution breakdown', 'Distributed HYPE', 'USD value']) {
    const cell = kit.element('th', '', name);
    cell.scope = 'col';
    headerRow.append(cell);
  }
  thead.append(headerRow);
  const tbody = kit.element('tbody');
  table.append(thead, tbody);
  tableArea.append(table);
  card.append(header, legend, tableArea);

  let start = 0;
  let end = months.length - 1;
  let selected = null;
  const all = kit.element('button', 'legend-item legend-all', 'All');
  all.type = 'button';
  all.addEventListener('click', () => { selected = null; draw(); });
  legend.append(all);
  const toggles = unlockSources.map(([key, label, color]) => {
    const button = kit.element('button', 'legend-item');
    const swatch = kit.element('i');
    swatch.style.background = color;
    button.type = 'button';
    button.append(swatch, label);
    button.addEventListener('click', () => {
      selected ??= new Set();
      if (selected.has(key)) selected.delete(key);
      else selected.add(key);
      draw();
    });
    legend.append(button);
    return button;
  });

  function draw() {
    const fields = unlockSources.filter(([key]) => !selected || selected.has(key));
    all.setAttribute('aria-pressed', String(fields.length === unlockSources.length));
    toggles.forEach((button, i) => button.setAttribute('aria-pressed', String(!selected || selected.has(unlockSources[i][0]))));
    const visible = months.slice(start, end + 1).reverse();
    const max = Math.max(1, ...visible.map(row => fields.reduce((total, [key]) => total + (row[key] ?? 0), 0)));
    tbody.replaceChildren(...visible.map(row => {
      const tr = kit.element('tr');
      const label = kit.element('th', '', row.month);
      label.scope = 'row';
      const plotCell = kit.element('td');
      const plot = kit.element('div');
      plot.style.cssText = 'display:flex;min-width:10rem;height:14px;border-radius:3px;background:var(--inset);overflow:hidden';
      plot.setAttribute('role', 'img');
      const breakdown = fields.map(([key, title]) => `${title} ${kit.count(row[key])} HYPE`);
      plot.setAttribute('aria-label', breakdown.join(', ') || 'No series selected');
      plot.title = plot.getAttribute('aria-label');
      for (const [key, , color] of fields) {
        const bar = kit.element('span');
        bar.style.cssText = `width:${100 * (row[key] ?? 0) / max}%;background:${color}`;
        plot.append(bar);
      }
      plotCell.append(plot);
      const amount = kit.element('td', 'numeric', kit.count(row.distributed));
      const dollars = kit.element('td', 'numeric', kit.usdFull(Number.isFinite(price) && Number.isFinite(row.distributed) ? price * row.distributed : null));
      tr.append(label, plotCell, amount, dollars);
      return tr;
    }));
  }

  withRange(kit, group, months.map(row => row.day), months.map(row => row.distributed), [{ card }], (from, to) => {
    start = from;
    end = to;
    draw();
  }, { monthlyOnly: true });
  sourceNote(kit, group, 'Team distributions, transfers, and inferred sales', [['https://www.qwantify.io/team-wallets', 'Qwantify']]);
}

function allocationCard(kit, data) {
  const card = kit.element('figure', 'card');
  const header = kit.element('figcaption', 'card-head');
  const heading = kit.element('div');
  const titled = kit.element('h3', '', 'HYPE supply allocation');
  heading.append(titled, kit.element('p', 'card-note', 'Current HyperCore supply, including unissued HYPE and excluded balances.'));
  header.append(heading);
  const block = kit.element('div');
  block.style.cssText = 'padding:8px 17px 17px';
  const bar = kit.element('div');
  bar.setAttribute('aria-hidden', 'true');
  bar.style.cssText = 'display:flex;height:16px;border-radius:4px;overflow:hidden;background:var(--inset);margin-bottom:12px';
  const list = kit.element('dl');
  list.style.cssText = 'display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 12px;margin:0';
  const colors = [green, purple, blue, gold, red, '#98a6b3'];
  data.allocation.forEach(([label, amount], i) => {
    const share = data.total > 0 && Number.isFinite(amount) ? amount / data.total * 100 : null;
    const segment = kit.element('span');
    segment.style.cssText = `width:${share ?? 0}%;background:${colors[i]}`;
    bar.append(segment);
    const key = kit.element('dt', '', label);
    const dot = kit.element('span');
    dot.style.cssText = `display:inline-block;width:8px;height:8px;margin-right:7px;border-radius:2px;background:${colors[i]}`;
    key.prepend(dot);
    const detail = kit.element('dd', 'numeric', `${kit.count(amount)} HYPE · ${kit.percent(share)}`);
    detail.style.margin = '0';
    list.append(key, detail);
  });
  block.append(bar, list);
  card.append(header, block);
  return card;
}

function renderBurns(kit, group, data) {
  const tokens = amount => Number.isFinite(amount) ? `${kit.count(amount)} HYPE` : '—';
  kit.statTiles(group, [
    { label: 'Assistance Fund removed from circulation', value: tokens(data.holding),
      detail: `Equivalent to ${kit.percent(data.percentOfCirculating)} of reported circulating HYPE` },
    { label: 'Assistance Fund value', value: kit.usd(Number.isFinite(data.holding) && Number.isFinite(data.price) ? data.holding * data.price : null),
      detail: `At ${kit.usdFull(data.price)} per HYPE` },
    { label: 'Assistance Fund average entry', value: kit.usdFull(data.averageEntry), detail: 'Spot entry notional ÷ HYPE held' },
    { label: 'HyperCore supply burned', value: tokens(data.coreBurn), detail: 'Maximum minus current HyperCore supply' },
    { label: 'HyperEVM gas burned', value: tokens(data.evmBurn), detail: 'Base and priority gas fees', path: 'https://cryptoburntracker.com/burns/hyperliquid/' },
  ]);
  group.body.append(allocationCard(kit, data));
  if (!data.purchases.length) {
    message(kit, group, 'Historical Assistance Fund buybacks are unavailable.');
    return;
  }

  const purchases = new Map(data.purchases.map(row => [row.day, row]));
  const issuance = new Map(data.issuance.map(row => [row.day, row]));
  const allDays = [...new Set([...purchases.keys(), ...issuance.keys()])].sort();
  const rows = denseDays(allDays.map(day => {
    const buys = purchases.get(day);
    const minted = issuance.get(day);
    const matched = Number.isFinite(minted?.hype) && Number.isFinite(buys?.hype);
    const matchedUsd = Number.isFinite(minted?.usd) && Number.isFinite(buys?.usd);
    return { day, hype: buys?.hype, usd: buys?.usd,
      issuance: matched ? minted.hype : null, issuanceUsd: matchedUsd ? minted.usd : null,
      removed: matched ? -buys.hype : null,
      removedUsd: matchedUsd ? -buys.usd : null,
    };
  }), kit.utc);
  const days = rows.map(row => row.day);
  const coverage = data.issuance[0]?.day;
  const comparison = coverage ? `Matched dates from ${kit.dateLabel(coverage, true)}. Issuance is estimated from changes in the unissued reserve. Buybacks are shown as negatives.` : '';
  const since = kit.dateLabel(data.purchases[0].day, true);
  const live = data.purchases.at(-1).partial || data.issuance.at(-1)?.partial ? ' The latest UTC day is partial.' : '';
  const buybackNote = `Actual Assistance Fund spot fills since ${since}.${live}`;
  const chart = kit.chart({ title: 'Assistance Fund buybacks', views: [
    { label: 'HYPE bought', title: 'Assistance Fund buybacks', note: buybackNote, unit: 'count', series: rowSeries([['hype', 'HYPE bought', green]], rows) },
    { label: 'USD spent', title: 'Assistance Fund buybacks', note: buybackNote, unit: 'usd', series: rowSeries([['usd', 'USD spent', green]], rows) },
    ...(coverage ? [
      { label: 'Issuance · HYPE', title: 'Staking issuance and buybacks', note: comparison + live, unit: 'count',
        series: rowSeries([['issuance', 'Estimated staking issuance', purple], ['removed', 'HYPE bought by Assistance Fund', green]], rows) },
      { label: 'Issuance · USD', title: 'Staking issuance and buybacks', note: `${comparison} Issuance is valued at the daily HYPE spot close.${live}`, unit: 'usd',
        series: rowSeries([['issuanceUsd', 'Estimated staking issuance value', purple], ['removedUsd', 'USD spent by Assistance Fund', green]], rows) },
    ] : []),
  ] });
  withRange(kit, group, days, rows.map(row => row.hype), [chart], (start, end, grain) => chart.draw(days, start, end, grain), { preset: '90d', weekly: true });
  if (!coverage) message(kit, group, 'The public emissions history is unavailable. Buybacks are shown for dates with published fills.');
  sourceNote(kit, group, 'Historical buyback fills and emissions reserve', [
    ['https://hyperscreener.asxn.xyz/', 'ASXN'], [keyhole, 'CryptoKeyhole (CC BY 4.0)'],
    ['https://hl.eco/real-inflation', 'hl.eco real inflation'],
  ]);
}

function snapshotHistory(snapshot) {
  const key = 'daily-desk.codex.supply-snapshots.v1';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(key) || '{}') ?? {}; } catch { /* Storage can be unavailable. */ }
  const { day, staked, foundation, otherValidators, circulatingStaked, unstaked } = snapshot;
  const observed = Object.fromEntries(Object.entries({ staked, foundation, otherValidators, circulatingStaked, unstaked })
    .filter(([, amount]) => Number.isFinite(amount)));
  saved[day] = { ...saved[day], ...observed, day, circulating: snapshot.circulating };
  try { localStorage.setItem(key, JSON.stringify(saved)); } catch { /* Live values remain usable. */ }
  return new Map(Object.entries(saved));
}

function atPeriodClose(series, days, start, end, grain, utc) {
  if (grain === 'daily') return series;
  return series.map(row => {
    let last = null;
    const values = row.values.map((value, i) => {
      if (i < start || i > end) return null;
      if (Number.isFinite(value)) last = value;
      const close = i === end || (grain === 'monthly' ? days[i].slice(0, 7) !== days[i + 1].slice(0, 7)
        : new Date(utc(days[i + 1])).getUTCDay() === 1);
      if (!close) return null;
      const carry = last;
      last = null;
      return carry;
    });
    return { ...row, values };
  });
}

function renderSupply(kit, group, data) {
  const tokens = value => Number.isFinite(value) ? `${kit.compactCount(value)} HYPE` : '—';
  kit.statTiles(group, [
    { label: 'Circulating supply', value: tokens(data.circulating), detail: 'Official Hyperliquid supply' },
    { label: 'Circulating unstaked', value: tokens(data.unstaked), detail: 'Circulating supply less circulating delegated HYPE' },
    { label: 'Circulating staked', value: tokens(data.circulatingStaked), detail: 'Delegated HYPE after excluded balances' },
    { label: 'Total delegated', value: tokens(data.staked), detail: 'All validators, including excluded balances' },
    { label: 'Hyper Foundation validators', value: tokens(data.foundation), detail: 'Stake delegated to Hyper Foundation validators', path: 'https://hyperscreener.asxn.xyz/staking' },
    { label: 'Non-foundation validators', value: tokens(data.otherValidators), detail: 'Stake delegated to all other validators' },
    { label: 'Estimated staking issuance', value: tokens(data.estimatedIssuance), detail: 'HYPE per day at the latest gross validator APR' },
  ]);
  const snapshots = snapshotHistory(data);
  const baseline = new Map(data.circulatingHistory.map(row => [row.day, row]));
  const dates = [...new Set([...baseline.keys(), ...snapshots.keys()])].sort();
  const rows = denseDays(dates.map(day => {
    const official = baseline.get(day);
    const saved = snapshots.get(day);
    return day === data.day ? { ...official, ...saved, day } : { ...saved, ...official, day };
  }), kit.utc);
  const days = rows.map(row => row.day);
  const supply = rowSeries([
    ['unstaked', 'Circulating unstaked', green], ['circulatingStaked', 'Circulating staked', purple],
    ['circulating', 'Circulating total', blue],
  ], rows);
  supply[2].totalLine = true;
  const changeFields = ['staked', 'circulatingStaked', 'unstaked'];
  const previous = {};
  const changes = rows.map(row => {
    return Object.fromEntries(changeFields.map(key => {
      const value = row[key];
      if (!Number.isFinite(value)) return [key, null];
      const change = Number.isFinite(previous[key]) ? value - previous[key] : null;
      previous[key] = value;
      return [key, change];
    }));
  });
  const changesSeries = rowSeries([
    ['staked', 'Change in total delegated', gold], ['circulatingStaked', 'Change in circulating staked', purple],
    ['unstaked', 'Change in circulating unstaked', green],
  ], changes);
  const composition = rowSeries([
    ['foundation', 'Hyper Foundation validators', green], ['otherValidators', 'Other validators', blue],
  ], rows);
  const supplyChart = kit.chart({ title: 'Circulating supply', note: 'Latest reported supply in each period. Historical stake uses the nearest archived snapshot before UTC close.', unit: 'count', mode: 'line', noTotal: true });
  const changeChart = kit.chart({ title: 'Staked and circulating unstaked supply changes', note: 'Change since the previous observation. The latest week uses daily archive snapshots where available.', unit: 'count', mode: 'line', noTotal: true, series: changesSeries });
  const stakeChart = kit.chart({ title: 'Foundation and non-foundation stake', note: 'Latest snapshot per period, classified by validator name as on ASXN.', unit: 'count' });
  let lastRange;
  let levels;
  let validators;
  withRange(kit, group, days, rows.map(row => row.circulating), [supplyChart, changeChart, stakeChart], (start, end, grain) => {
    const key = `${start}/${end}/${grain}`;
    if (key !== lastRange) {
      lastRange = key;
      levels = atPeriodClose(supply, days, start, end, grain, kit.utc);
      validators = atPeriodClose(composition, days, start, end, grain, kit.utc);
    }
    supplyChart.draw(days, start, end, grain, { series: levels });
    changeChart.draw(days, start, end, grain, { message: 'Two stake observations are needed to show a change.' });
    stakeChart.draw(days, start, end, grain, { series: validators });
  }, { preset: '90d' });
  sourceNote(kit, group, 'Staking history uses daily snapshots for the most recent week and weekly snapshots before that. Foundation validator history accumulates in this browser when you open this tab. Circulating stake excludes Hyperliquid’s non-circulating wallets.', [
    [keyhole, 'CryptoKeyhole (CC BY 4.0)'], ['https://hypurrscan.io/', 'Hypurrscan staking archive'], ['https://hyperscreener.asxn.xyz/staking', 'ASXN validator classification'],
  ]);
}

function revenueCards(kit, group, rows, components, reserve) {
  const trackable = rows.filter((_, i) => components.some(row => Number.isFinite(row.values[i])));
  const total = values => kit.sum(values.flatMap(row => revenueSources.map(([key]) => row[key])));
  const all = total(trackable);
  const last = trackable.at(-1);
  const past = days => trackable.filter(row => kit.utc(row.day) >= kit.utc(last.day) - (days - 1) * dayMs);
  const thirty = last ? total(past(30)) : null;
  const seven = last ? total(past(7)) : null;
  kit.statTiles(group, [
    { label: 'All-time revenue', value: kit.usd(all), detail: trackable.length ? `Since ${kit.dateLabel(trackable[0].day, true)}` : 'No revenue history' },
    { label: 'Annualized revenue', value: kit.usd(thirty == null ? null : thirty * 365 / 30), detail: 'Trailing 30 days × 365 ÷ 30' },
    { label: 'Revenue in last 30 days', value: kit.usd(thirty), detail: `${kit.usd(seven)} in the last 7 days` },
    { label: 'Average revenue per day', value: kit.usd(trackable.length ? all / trackable.length : null), detail: `${kit.count(trackable.length)} days tracked` },
    { label: 'Annualized USDC reserve yield', value: kit.usd(reserve?.annualized), detail: reserve ? `Latest active rate, ${kit.dateLabel(reserve.day, true)}` : 'Source unavailable',
      path: 'https://hl.eco/reserve-yield-payments' },
    { label: 'USDC reserve yield accrued', value: kit.usd(reserve?.accrued), detail: 'Since activation', path: 'https://hl.eco/reserve-yield-payments' },
  ]);
}

function renderRevenue(kit, group, data) {
  const rows = denseDays(data.rows, kit.utc);
  const days = rows.map(row => row.day);
  const source = rowSeries(revenueSources, rows);
  revenueCards(kit, group, rows, source, data.reserve);
  if (!rows.length) {
    message(kit, group, 'Daily revenue history is unavailable.');
    return;
  }
  if (!data.protocolAvailable || !data.evmAvailable) message(kit, group, 'A DefiLlama source is unavailable. Revenue totals reflect the categories currently loaded.');
  const chartNote = 'Daily protocol revenue in USD. DefiLlama groups native perps, HIP-3 and some fees together.';
  const charts = {
    stack: kit.chart({ title: 'Daily revenue', note: chartNote, series: source }),
    share: kit.chart({ title: 'Daily revenue share', note: 'Each source’s share of tracked revenue for the period.', mode: 'share', series: source }),
    cumulative: kit.chart({ title: 'Cumulative revenue by source', note: 'Running totals from the start of available history.', series: source }),
  };
  const cumulative = source.map(row => {
    let running = null;
    return { ...row, values: row.values.map(value => {
      if (Number.isFinite(value)) running = (running ?? 0) + value;
      return running;
    }) };
  });
  let mode = 'stack';
  let drawCurrent;
  const switcher = kit.buttons({ stack: 'Stacked', share: 'Share %', cumulative: 'Cumulative' }, mode, 'Revenue chart view', next => {
    mode = next;
    for (const button of switcher.children) button.setAttribute('aria-pressed', String(button.dataset.value === mode));
    drawCurrent?.();
  });
  group.body.append(switcher);
  const composition = kit.element('div', 'card stat');
  const compositionTitle = kit.element('strong', 'stat-label', 'Revenue composition at the end of the selected range');
  const compositionValues = kit.element('div', 'stat-detail');
  composition.append(compositionTitle, compositionValues);
  withRange(kit, group, days, kit.sumRows(source, days), Object.values(charts), (start, end, grain) => {
    const rangeTotals = cumulative.map(row => row.values[end]);
    const closes = atPeriodClose(cumulative, days, start, end, grain, kit.utc);
    drawCurrent = () => {
      for (const [name, view] of Object.entries(charts)) view.card.hidden = mode !== name;
      composition.hidden = mode !== 'cumulative';
      if (mode === 'cumulative') {
        const total = kit.sum(rangeTotals);
        compositionValues.textContent = cumulative.map((row, i) => {
          const value = rangeTotals[i];
          const share = total > 0 && Number.isFinite(value) ? kit.percent(value / total * 100) : '—';
          return `${row.label} ${kit.usd(value)} (${share})`;
        }).join(' · ');
      }
      charts[mode].draw(days, start, end, grain, mode === 'cumulative' ? { series: closes } : undefined);
    };
    drawCurrent();
  }, { preset: '90d' });
  group.body.append(composition);
  sourceNote(kit, group, 'DefiLlama’s perps category already includes reserve yield where recorded. Reserve cards show accrual from Hyperliquid.', [
    ['https://defillama.com/protocol/hyperliquid', 'DefiLlama'], ['https://hl.eco/revenue-sources', 'hl.eco revenue sources'],
  ]);
}

export default function groups(kit) {
  const load = (name, render, rangeEnd) => async refresh => {
    const { data, timestamp } = await kit.feed(name, {}, refresh);
    return { through: rangeEnd(data), timestamp, render: group => render(kit, group, data) };
  };
  // Team unlocks, Revenue, Burns and buybacks, and Supply and staking tabs removed at the owner's request (Dec 9, 2026):
  // the Claude versions are kept instead. The render functions above are left in place.
  return [
  ];
}
