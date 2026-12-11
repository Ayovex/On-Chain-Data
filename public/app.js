import { buttons, chart, element, rangeControls, surface } from './charts.js';
import claudeCharts from './hl/claude.js';
import codexCharts from './hl/codex.js';
import * as dataKit from './data.js';
import { aggregate, align, compactCount, count, cutoff, utc, dateLabel, feed, nameOf, origin, percent, series, sum, sumRows, usd, usdFull, windowIndexes, windows } from './data.js';

const links = {
  chains: '/chains', wars: '/wars', terminals: '/terminals',
  perps: '/perps', builders: '/perps/hyperliquid', fomo: '/bot/fomo',
  'fomo-spot': '/bot/fomo',
  markets: 'https://hl.eco/volume',
  earn: 'https://app.hyperliquid.xyz/earn',
  'unit-btc': 'https://defillama.com/protocol/tvl/unit',
  'hype-spot': 'https://coinalyze.net/futures-data/global-charts/hyperliquid/?period=3m',
  unstaking: 'https://hypurrscan.io/staking#unstaking',
  twaps: 'https://hypurrscan.io/dashboard',
};
// Hyperliquid tabs are grouped into categories, like hl.eco's navigation: a category row, then that category's tabs.
// Charts mirrored from hl.eco (built by Claude or Codex in public/hl/<author>.js, labeled with their author)
// join the category their file names, or "hl.eco" when they name none.
const CATEGORIES = ['Markets', '$HYPE', 'Burns', 'Revenue', 'Ecosystem', 'hl.eco'];
const sections = {
  hyperliquid: {
    title: 'Hyperliquid', description: 'Markets, HYPE supply and staking, burns, revenue, and the apps built on Hyperliquid.',
    groups: [
      ['markets', 'Hyperliquid markets', loadMarkets, null, 'Markets'],
      ['hype-spot', 'HYPE spot volume', loadHypeSpot, null, 'Markets'],
      ['perps', 'Perp DEXs', loadPerps, null, 'Markets'],
      ['unstaking', 'HYPE unstaking queue', loadUnstaking, null, '$HYPE'],
      ['twaps', 'HYPE TWAPs', loadTwaps, null, '$HYPE'],
      ['earn', 'Earn (lending)', loadEarn, null, 'Ecosystem'],
      ['unit-btc', 'Unit BTC', loadUnitBtc, null, 'Ecosystem'],
      ['fomo', 'FOMO', loadFomoPerps, null, 'Ecosystem'],
      ...authorGroups(),
    ].sort((a, b) => CATEGORIES.indexOf(a[4]) - CATEGORIES.indexOf(b[4])),
  },
  'on-chain': {
    title: 'On-chain', description: 'Cross-chain volume, launchpads, trading terminals, and FOMO token trading.',
    groups: [
      ['chains', 'Trading terminal volume by chain', loadChains],
      ['wars', 'Launchpad war', loadWars],
      ['terminals', 'Trading terminals', loadTerminals],
      ['fomo-spot', 'FOMO', loadFomoSpot],
    ],
  },
};

const refreshButton = document.querySelector('#refresh');
const status = document.querySelector('#refresh-status');
const viewTabs = document.querySelector('#view-tabs');
let activeSection;
let activeGroup;

function sourceLink(path, label) {
  const link = element('a', '', label);
  link.href = new URL(path, origin).href;
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}

// Helpers handed to Claude's and Codex's chart files.
function chartKit() {
  return { ...dataKit, element, buttons, chart, rangeControls, surface, feed, createChartGroup, statTiles, simpleTable, makeTable,
    numberCell, venueCell, walletCell, sourceLink, sortBy, sortKey };
}

function authorGroups() {
  const groups = [];
  for (const [author, make, prefix] of [['Claude', claudeCharts, 'claude-'], ['Codex', codexCharts, 'codex-']]) {
    let list = [];
    try { list = make(chartKit()) ?? []; } catch (error) { console.error(`${author} charts failed to load`, error); }
    for (const [id, title, load, source, category] of list) {
      if (!id.startsWith(prefix)) { console.error(`${author} chart id must start with "${prefix}": ${id}`); continue; }
      if (source) links[id] = source;
      groups.push([id, title, load, author, CATEGORIES.includes(category) ? category : 'hl.eco']);
    }
  }
  return groups;
}

function makeGroup(section, [id, title, load, author, category]) {
  const host = element('section', 'group');
  host.id = id;
  host.hidden = true;
  const header = element('div', 'group-head');
  const heading = element('h2', '', title);
  if (author) heading.title = `Built by ${author}`;
  heading.id = `${id}-heading`;
  host.setAttribute('aria-labelledby', heading.id);
  const meta = element('div', 'group-meta');
  const through = element('span');
  const path = links[id];
  meta.append(through, sourceLink(path, path.startsWith('https://hl.eco/') ? 'View on hl.eco' : 'Source page'));
  header.append(heading, meta);
  const body = element('div', 'group-body');
  body.append(element('div', 'card message', 'Loading source data…'));
  host.append(header, body);
  section.append(host);
  return { id, title, author, category, load, host, body, through, disposers: [] };
}

for (const [key, section] of Object.entries(sections)) {
  section.host = document.querySelector(`#section-${key}`);
  section.groups = section.groups.map(config => makeGroup(section.host, config));
}

function updateGroup(group, refresh = false) {
  if (group.loading) return group.loading;
  if (!refresh && group.loadedAt && Date.now() - group.loadedAt < 180_000) return;
  group.loading = group.load(refresh).then(result => {
    group.disposers.forEach(dispose => dispose());
    group.disposers = [];
    group.body.replaceChildren();
    group.through.textContent = result.through ? `Through ${dateLabel(result.through, true)}` : '';
    result.render(group, refresh);
    group.loadedAt = Date.now();
    group.summary = `Fetched ${new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(result.timestamp)}`;
  }).catch(error => {
    group.summary = group.disposers.length ? 'Refresh failed · Showing previous data' : 'Source unavailable';
    if (!group.disposers.length) {
      group.body.replaceChildren(element('div', 'card message', `Source unavailable. ${error.message || 'Use Refresh to retry.'}`));
    }
  }).finally(() => {
    group.loading = null;
    if (group === activeGroup) updateStatus();
  });
  if (group === activeGroup) updateStatus();
  return group.loading;
}

function updateStatus() {
  refreshButton.disabled = Boolean(activeGroup.loading);
  status.textContent = activeGroup.loading ? 'Fetching data…' : activeGroup.summary || '';
}

function tabLink(key, group) {
  const anchor = element('a', '', group.title);
  if (group.author) anchor.title = `Built by ${group.author}`;
  anchor.href = `#${key}/${group.id}`;
  anchor.dataset.group = group.id;
  anchor.setAttribute('aria-controls', group.id);
  return anchor;
}

// Draws the tab rows: sections with categories get a category row and a row of the active category's tabs.
function drawTabs(key, section, group) {
  const categories = [...new Set(section.groups.map(candidate => candidate.category).filter(Boolean))];
  if (!categories.length) {
    viewTabs.replaceChildren(element('div', 'tab-row', ''));
    viewTabs.firstChild.append(...section.groups.map(candidate => tabLink(key, candidate)));
  } else {
    const top = element('div', 'tab-row tab-categories');
    for (const category of categories) {
      const first = section.groups.find(candidate => candidate.category === category);
      const anchor = element('a', 'tab-category', category);
      anchor.href = `#${key}/${first.id}`;
      if (category === group.category) anchor.setAttribute('aria-current', 'true');
      top.append(anchor);
    }
    const members = section.groups.filter(candidate => candidate.category === group.category);
    const sub = element('div', 'tab-row tab-sub');
    sub.append(...members.map(candidate => tabLink(key, candidate)));
    viewTabs.replaceChildren(top, sub);
  }
  for (const link of viewTabs.querySelectorAll('[data-group]')) {
    if (link.dataset.group === group.id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

function navigate() {
  let [requested, groupId] = location.hash.slice(1).split('/');
  if (requested === 'hl-eco') requested = 'hyperliquid'; // old links to the former hl.eco section
  const key = Object.hasOwn(sections, requested) ? requested : 'hyperliquid';
  const section = sections[key];
  if (section !== activeSection) {
    activeSection = section;
    document.querySelector('#heading').textContent = section.title;
    document.querySelector('#description').textContent = section.description;
    document.querySelectorAll('[data-section]').forEach(link => {
      if (link.dataset.section === key) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    for (const other of Object.values(sections)) other.host.hidden = other !== section;
  }
  const group = section.groups.find(candidate => candidate.id === groupId) ?? section.groups[0];
  if (activeGroup) activeGroup.host.hidden = true;
  activeGroup = group;
  group.host.hidden = false;
  drawTabs(key, section, group);
  window.scrollTo(0, 0);
  updateStatus();
  updateGroup(group);
}

window.addEventListener('hashchange', navigate);
refreshButton.addEventListener('click', () => updateGroup(activeGroup, true));

function createChartGroup(group, days, overview, specs, refresh, defaultRange) {
  const charts = specs.map(spec => ({ ...chart(spec), spec }));
  const view = element('div', 'chart-grid');
  const periods = new Map();
  let revision = 0;
  let disposed = false;
  const controls = rangeControls(days, overview, (start, end, grain) => {
    const version = ++revision;
    for (const item of charts) {
      if (!item.spec.winner) {
        item.draw(days, start, end, grain);
        continue;
      }
      const period = { daily: 'day', weekly: 'week', monthly: 'month' }[grain];
      const drawWinners = replacement => item.draw(days, start, end, grain, replacement);
      if (!periods.has(period)) {
        const entry = {};
        entry.job = feed(item.spec.winner, { grain: period }, refresh).then(({ data }) => {
          const winners = new Map(data.days.map(row => [row.day, row]));
          const valid = period === 'day' || data.days.every(row => period === 'month' ? row.day.endsWith('-01')
            : new Date(`${row.day}T00:00:00Z`).getUTCDay() === 1);
          if (!valid) throw new Error('Source returned a different time frame');
          return { series: [{ label: 'Winning token volume', color: '#66dfbf' }], winners };
        }).catch(() => ({ message: 'Top token data is unavailable for this time frame.' }))
          .then(result => { entry.result = result; return result; });
        periods.set(period, entry);
      }
      const entry = periods.get(period);
      if (entry.result) { drawWinners(entry.result); continue; }
      drawWinners({ message: 'Loading top traded tokens…' });
      entry.job.then(replacement => {
        if (!disposed && version === revision) drawWinners(replacement);
      });
    }
  }, defaultRange);
  for (const item of charts) {
    if (item.spec.wide) item.card.classList.add('wide');
    view.append(item.card);
  }
  group.body.append(controls.host, view);
  group.disposers.push(() => { disposed = true; controls.dispose(); charts.forEach(item => item.dispose()); });
  controls.update();
  return view;
}

function numberCell(value, format = usd, title) {
  const cell = element('span', 'numeric', format(value));
  if (Number.isFinite(value)) cell.dataset.sort = value;
  if (title || (format === usd && Number.isFinite(value))) cell.title = title || usdFull(value);
  return cell;
}

// Click a column header to sort: first click largest first (descending), next click ascending.
// Cells sort by their data-sort value when they have one (exact numbers, timestamps), else by their text.
function sortKey(value) {
  if (value instanceof Node) {
    const tagged = value.dataset?.sort ?? value.querySelector?.('[data-sort]')?.dataset.sort;
    if (tagged != null && tagged !== '') return Number(tagged);
    value = value.textContent;
  }
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const text = String(value ?? '').trim();
  const match = text.replace(/[,$+]/g, '').replace('−', '-').match(/^(-?\d+(?:\.\d+)?)([KMBT])?(?=$|[\s%·])/i);
  if (match) return Number(match[1]) * ({ K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[match[2]?.toUpperCase()] ?? 1);
  return text && text !== '—' ? text.toLowerCase() : null;
}

function sortBy(rows, cellOf, sort) {
  if (!sort) return rows;
  const sign = sort.dir === 'asc' ? 1 : -1;
  return rows.map(row => [row, sortKey(cellOf(row, sort.col))]).sort(([, a], [, b]) => {
    if (a == null || b == null) return a == null ? (b == null ? 0 : 1) : -1;
    if (typeof a === 'number' && typeof b === 'number') return (a - b) * sign;
    if (typeof a !== typeof b) return typeof a === 'number' ? -1 : 1;
    return a.localeCompare(b) * sign;
  }).map(([row]) => row);
}

function sortableHeader(row, labels, sort, onSort, skip = 0) {
  labels.forEach((label, i) => {
    const th = element('th', '', label);
    th.scope = 'col';
    if (i >= skip) {
      const col = i - skip;
      th.className = 'sortable';
      th.tabIndex = 0;
      th.title = 'Sort by this column';
      if (sort?.col === col) th.setAttribute('aria-sort', sort.dir === 'asc' ? 'ascending' : 'descending');
      const pick = () => onSort(sort?.col === col && sort.dir === 'desc' ? { col, dir: 'asc' } : { col, dir: 'desc' });
      th.addEventListener('click', pick);
      th.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(); } });
    }
    row.append(th);
  });
}

function venueCell(label, path, subtitle) {
  const cell = element('span', 'name-cell');
  cell.append(path ? sourceLink(path, label) : element('span', '', label));
  if (subtitle) cell.append(element('small', '', subtitle));
  return cell;
}

function makeTable(group, options) {
  const card = element('section', 'card table-card');
  const head = element('div', 'card-head');
  const heading = element('div');
  const note = element('p', 'card-note');
  heading.append(element('h3', '', options.title), note);
  head.append(heading);
  const actions = element('div', 'table-actions');
  head.append(actions);
  const body = element('div', 'table-area');
  const footer = element('div', 'table-footer');
  card.append(head, body, footer);
  group.body.append(card);
  let window = '1d';
  let mode = Object.keys(options.modes || {})[0];
  let expanded = false;
  let token = 0;
  let current;
  let sort = null;
  const cache = new Map();
  actions.append(buttons(windows, window, `${options.title} window`, next => {
    if (next !== window) { window = next; load(); }
  }));
  if (options.modes) actions.prepend(buttons(options.modes, mode, `${options.title} grouping`, next => {
    if (next !== mode) { mode = next; load(); }
  }));
  const more = element('button', 'more-button');
  more.type = 'button';
  more.addEventListener('click', () => { expanded = !expanded; draw(); });
  footer.append(more);
  footer.hidden = true;

  function draw() {
    const { headers, rows, through, message } = current;
    note.textContent = [through ? `Through ${dateLabel(through, true)}` : '', options.note].filter(Boolean).join(' · ');
    note.hidden = !note.textContent;
    footer.hidden = rows.length <= (options.limit ?? 10);
    more.setAttribute('aria-expanded', String(expanded));
    more.textContent = expanded ? 'Show fewer rows' : `Show all ${rows.length} rows`;
    if (!rows.length) {
      body.replaceChildren(element('p', 'message', message || 'No rows in this window.'));
      return;
    }
    const table = element('table');
    table.setAttribute('aria-label', options.title);
    sortableHeader(table.createTHead().insertRow(), ['#', ...headers], sort, next => { sort = next; draw(); }, 1);
    const tbody = table.createTBody();
    sortBy(rows, (row, col) => row[col], sort).slice(0, expanded ? rows.length : options.limit ?? 10).forEach((row, i) => {
      const tr = tbody.insertRow();
      tr.insertCell().textContent = i + 1;
      for (const value of row) {
        const cell = tr.insertCell();
        if (value instanceof Node) cell.append(value);
        else cell.textContent = value ?? '—';
      }
    });
    body.replaceChildren(table);
  }

  async function load() {
    const revision = ++token;
    for (const group of actions.children) for (const button of group.children) {
      button.setAttribute('aria-pressed', String(button.dataset.value === window || button.dataset.value === mode));
    }
    body.replaceChildren(element('p', 'message', 'Loading table…'));
    footer.hidden = true;
    note.textContent = '';
    const key = `${window}/${mode}`;
    try {
      if (!cache.has(key)) cache.set(key, await options.load(window, mode));
      if (token !== revision) return;
      current = cache.get(key);
      draw();
    } catch (error) {
      if (token === revision) body.replaceChildren(element('p', 'message', `Table unavailable. ${error.message}`));
    }
  }
  group.disposers.push(() => { token++; });
  load();
}

async function loadChains(refresh) {
  const { data, timestamp } = await feed('terminal-chains', {}, refresh);
  const volume = series(data.series, 'volume_usd', data.days);
  return { through: data.through, timestamp, render(group) {
    createChartGroup(group, data.days, sumRows(volume, data.days), [
      { wide: true, views: [
        { label: 'Volume', title: 'Trading terminal volume', note: 'By chain', series: volume },
        { label: 'Market share', title: 'Trading terminal volume market share', note: 'By chain', series: volume, mode: 'share' },
      ] },
    ], refresh);
  } };
}

async function loadWars(refresh) {
  const { data, timestamp } = await feed('launchpad-charts', {}, refresh);
  const byPad = data.series.map(pad => ({ ...pad, display_name: `${nameOf(pad)} · ${pad.chain}` }));
  const volume = series(byPad, 'volume_usd', data.days);
  return { through: data.through, timestamp, render(group) {
    createChartGroup(group, data.days, sumRows(volume, data.days), [
      { wide: true, views: [
        { label: 'Volume', title: 'Launchpad volume', series: volume },
        { label: 'Market share', title: 'Launchpad market share', series: volume, mode: 'share' },
        { label: 'Revenue', title: 'Launchpad revenue', series: series(byPad, 'revenue_usd', data.days) },
      ] },
    ], refresh);
    makeTable(group, { title: 'Launchpad stats', async load(window) {
      const { data: board } = await feed('launchpad-ranks', { window }, refresh);
      return { through: board.through, headers: ['Launchpad', 'Chain', 'Launches', 'Volume', 'Trades'], rows: board.pads.map(row => [
        venueCell(nameOf(row), `/pad/${encodeURIComponent(row.chain)}/${encodeURIComponent(row.pad)}`), row.chain,
        numberCell(row.tokens_launched, count), numberCell(row.volume_usd), numberCell(row.trade_txns, count),
      ]) };
    } });
  } };
}

async function loadTerminals(refresh) {
  const [{ data: bots, timestamp }, { data: chains }] = await Promise.all([
    feed('terminal-bots', {}, refresh), feed('terminal-chains', {}, refresh),
  ]);
  const days = [...new Set([...bots.days, ...chains.days])].sort();
  const chartSeries = (data, field) => series(data.series, field, data.days).map(row => ({ ...row, values: align(row.values, data.days, days) }));
  const botVolume = chartSeries(bots, 'volume_usd');
  const chainVolume = chartSeries(chains, 'volume_usd');
  return { through: bots.through, timestamp, render(group) {
    createChartGroup(group, days, sumRows(botVolume, days), [
      { wide: true, views: [
        { label: 'Volume', title: 'Volume by terminal', series: botVolume },
        { label: 'Market share', title: 'Market share by terminal', series: botVolume, mode: 'share' },
        { label: 'Transactions', title: 'Transactions by terminal', series: chartSeries(bots, 'txns'), mode: 'line', unit: 'count' },
      ] },
      { title: 'Top traded token by day', winner: 'terminal-winners', wide: true },
      { wide: true, views: [
        { label: 'Volume', title: 'Terminal volume by chain', series: chainVolume },
        { label: 'Market share', title: 'Terminal market share by chain', series: chainVolume, mode: 'share' },
      ] },
    ], refresh);
    makeTable(group, { title: 'Trading terminal stats', load(window) {
      const [lo, hi] = windowIndexes(bots.days, window);
      const total = values => aggregate(values, lo, hi);
      const rows = bots.series.map(row => ({ row, volume: total(row.volume_usd) })).sort((a, b) => b.volume - a.volume);
      return { through: bots.through, headers: ['Terminal', 'Volume', 'Transactions', 'Fees'], rows: rows.map(({ row, volume }) => [
        venueCell(nameOf(row), `/bot/${encodeURIComponent(row.name)}`), numberCell(volume),
        numberCell(total(row.txns), count), numberCell(total(row.fees_usd)),
      ]) };
    } });
  } };
}

function appSeries(row, field, days) {
  return days.map((_, i) => row?.[field]?.[i - (row.start ?? 0)] ?? null);
}

function perpRows(data, days) {
  const hyperliquid = data.chains.find(row => row.chain === 'hyperliquid');
  const direct = data.apps.find(row => row.chain === 'hyperliquid' && row.kind === 'direct');
  const builders = data.apps.filter(row => row.chain === 'hyperliquid' && row.kind === 'builder');
  const make = ({ display_name, rows, path, detail, kind }) => {
    const read = field => days.map((_, i) => sum(rows.map(row => row[field]?.[i - (row.start ?? 0)])));
    return { display_name, path, detail, kind, volume_usd: read('volume_usd'), fees_usd: read('fees_usd'),
      oi_usd: read('oi_usd'), traders: rows.length === 1 ? read('traders') : [] };
  };
  const rows = data.perp_dexes.filter(row => row.perp_dex !== 'hyperliquid').map(dex => make({
    display_name: nameOf(dex), rows: data.apps.filter(row => row.perp_dex === dex.perp_dex),
    path: dex.listed ? `/perps/${encodeURIComponent(dex.perp_dex)}` : null,
    detail: dex.chains.join(', '), kind: 'venue',
  }));
  const apps = builders.map(app => make({ display_name: nameOf(app), rows: [app], path: `/bot/${encodeURIComponent(app.app)}`, detail: 'Hyperliquid builder', kind: 'builder' }));
  if (hyperliquid) {
    const hl = make({ display_name: 'Hyperliquid', rows: direct ? [direct] : [hyperliquid], path: links.builders, detail: 'Venue excluding the builders listed below', kind: 'venue' });
    for (const field of ['volume_usd', 'fees_usd']) {
      hl[field] = appSeries(hyperliquid, field, days).map((value, i) => {
        if (value == null) return hl[field][i];
        const remainder = value - (sum(apps.map(app => app[field][i])) ?? 0);
        return field === 'volume_usd' ? Math.max(0, remainder) : remainder;
      });
    }
    hl.oi_usd = appSeries(hyperliquid, 'oi_usd', days);
    rows.unshift(hl);
  }
  return [...rows, ...apps];
}

function statTiles(group, items) {
  if (!items.length) return;
  const host = element('div', 'stat-tiles');
  for (const item of items) {
    const card = element('div', 'card stat');
    card.append(item.path ? sourceLink(item.path, item.label) : element('span', 'stat-label', item.label),
      element('strong', 'stat-value', item.value), element('span', 'stat-detail', item.detail));
    host.append(card);
  }
  group.body.append(host);
}

function marketCell(row, view) {
  if (view === 'market') return venueCell(row.display_name || row.perp_dex, null, row.dex && row.dex !== 'main' ? row.dex : row.chain);
  const parts = row.parts || [];
  if (!parts.length) return (row.perp_dexes || []).join(', ');
  const details = element('details', 'market-details');
  details.append(element('summary', '', `${parts.length} ${parts.length === 1 ? 'venue' : 'venues'}`));
  for (const part of parts) details.append(element('div', '', `${part.display_name || part.perp_dex || part.app} · ${usd(part.volume_usd)}`));
  return details;
}

function llamaDaily(result) {
  return new Map((result?.data.totalDataChart ?? [])
    .filter(([time, value]) => Number.isFinite(time) && Number.isFinite(value))
    .map(([time, value]) => [new Date(time * 1000).toISOString().slice(0, 10), value]));
}

function splitOpenInterest(csv) {
  if (!csv) return new Map();
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  const columns = header.split(',');
  const indexes = ['day', 'partial', 'hl_core_oi_usd', 'hl_hip3_oi_usd'].map(name => columns.indexOf(name));
  if (indexes.includes(-1)) return new Map();
  const snapshots = new Map();
  for (const line of lines) {
    const cells = line.split(',');
    const [day, partial, native, hip3] = indexes.map(index => cells[index]);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && native?.trim() && hip3?.trim()
      && [native, hip3].every(value => Number.isFinite(Number(value)) && Number(value) >= 0)) {
      snapshots.set(day, { native: Number(native), hip3: Number(hip3), partial: partial === '1' });
    }
  }
  return snapshots;
}

async function loadMarkets(refresh) {
  const [{ data, timestamp }, spotVolume, spotFees, openInterest, hypePrice] = await Promise.all([
    feed('builder-charts', {}, refresh),
    feed('market-spot-history', {}, refresh).catch(() => null),
    feed('market-spot-fees', {}, refresh).catch(() => null),
    feed('market-oi-history', {}, refresh).catch(() => null),
    feed('hype-price', {}, refresh).catch(() => null),
  ]);
  const closedDays = cutoff(data.days, data.complete_through);
  const snapshots = splitOpenInterest(openInterest?.data);
  const days = [...new Set([...closedDays, ...snapshots.keys()])].sort();
  const chain = data.chains.find(row => row.chain === 'hyperliquid');
  if (!chain) throw new Error('Hyperliquid totals are missing from the source.');
  const perps = field => align(appSeries(chain, field, closedDays), closedDays, days);
  const spot = result => {
    const byDay = llamaDaily(result);
    return days.map(day => day <= closedDays.at(-1) ? byDay.get(day) ?? null : null);
  };
  const volume = [
    { label: 'Perps', color: '#66dfbf', values: perps('volume_usd') },
    { label: 'Spot', color: '#59c7e9', values: spot(spotVolume) },
  ];
  const fees = [
    { label: 'Perps', color: '#66dfbf', values: perps('fees_usd') },
    { label: 'Spot', color: '#59c7e9', values: spot(spotFees) },
  ];
  const interest = [
    { label: 'Native perps', color: '#66dfbf', values: days.map(day => snapshots.get(day)?.native ?? null) },
    { label: 'HIP-3', color: '#f5b568', values: days.map(day => snapshots.get(day)?.hip3 ?? null) },
    { label: 'Combined perps', color: '#83a2c5', values: perps('oi_usd').map((value, index) => snapshots.has(days[index]) ? null : value) },
  ].filter(row => row.values.some(Number.isFinite));
  const partialDay = days.findLast(day => snapshots.get(day)?.partial);
  const pricesByDay = new Map((hypePrice?.data ?? []).map(candle => [candle.day, candle]));
  const priceHistory = days.map(day => pricesByDay.get(day) ?? null);
  return { through: data.complete_through, timestamp, render(group) {
    createChartGroup(group, days, sumRows(volume, days), [{
      wide: true, summary: true,
      views: [
        { label: 'Volume', title: 'Daily volume', note: 'One-sided notional per UTC day · perps (native and HIP-3) and spot', series: volume },
        { label: 'Open interest', title: 'Open interest', note: 'One-sided USD · daily UTC snapshots', series: interest,
          average: true, openInterest: true, partialDay, priceHistory },
        { label: 'Fees', title: 'Daily fees', note: 'Trading fees per UTC day · builder and deployer fees included', series: fees },
      ],
    }], refresh);
    const note = element('p', 'card-note source-note');
    note.append('Perps and combined OI: ', sourceLink('/perps/hyperliquid', 'Tehcscreener'), ' · Spot volume and fees: ',
      sourceLink('https://defillama.com/protocol/hyperliquid-spot-orderbook', 'DefiLlama'), ' · Native and HIP-3 OI: ',
      sourceLink('https://perpys.com/stats/open-interest/', 'Perpys'), ' · HYPE/USDC prices: ',
      sourceLink('https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint#candle-snapshot', 'Hyperliquid'));
    group.body.append(note);
  } };
}

// Coinalyze's "HYPE: Volume (spot)": every HYPE spot market it tracks, added up per UTC day.
// Volumes arrive in HYPE; USD uses that day's median close on the USD, USDT and USDC markets,
// so EUR, TRY and other quotes are priced the same way.
async function loadHypeSpot(refresh) {
  const { data, timestamp } = await feed('hype-spot', {}, refresh);
  const today = new Date().toISOString().slice(0, 10);
  const exchangeOf = new Map(data.markets.map(row => [row.symbol, row]));
  const rows = data.history.flatMap(({ symbol, history }) => history.map(bar => ({ ...bar, symbol, day: new Date(bar.t * 1000).toISOString().slice(0, 10) })))
    .filter(bar => bar.day < today && Number.isFinite(bar.v));
  if (!rows.length) throw new Error('Coinalyze returned no HYPE spot history.');
  const first = rows.reduce((min, bar) => bar.day < min ? bar.day : min, rows[0].day);
  const days = [];
  for (let time = utc(first); time < utc(today); time += 86_400_000) days.push(new Date(time).toISOString().slice(0, 10));
  const index = new Map(days.map((day, i) => [day, i]));
  const closes = days.map(() => []);
  for (const bar of rows) if (['USD', 'USDT', 'USDC'].includes(exchangeOf.get(bar.symbol)?.quote) && bar.c > 0) closes[index.get(bar.day)].push(bar.c);
  const price = closes.map(list => { list.sort((a, b) => a - b); return list.length ? list[Math.floor((list.length - 1) / 2)] : null; });
  const blank = () => days.map(() => null);
  const add = (list, i, value) => { if (Number.isFinite(value)) list[i] = (list[i] ?? 0) + value; };
  const buyUsd = blank(); const sellUsd = blank();
  const byExchange = new Map();
  for (const bar of rows) {
    const i = index.get(bar.day);
    const buy = Number.isFinite(bar.bv) ? bar.bv : null;
    const sell = buy == null ? null : bar.v - buy;
    if (price[i] != null) {
      add(buyUsd, i, buy * price[i]); add(sellUsd, i, sell * price[i]);
      const name = exchangeOf.get(bar.symbol)?.exchange ?? bar.symbol;
      if (!byExchange.has(name)) byExchange.set(name, blank());
      add(byExchange.get(name), i, bar.v * price[i]);
    }
  }
  const exchanges = [...byExchange].map(([name, values]) => ({ name, values, total: sum(values) ?? 0 }))
    .sort((a, b) => b.total - a.total)
    .map((row, i) => ({ label: row.name, color: ['#66dfbf', '#639cff', '#f5b568', '#b497f6', '#f98caa', '#59c7e9', '#cfdf76', '#de8d72', '#8eafe0', '#ee86d8', '#b5a98e'][i % 11], values: row.values }));
  const usdSides = [{ label: 'Buy', color: '#66dfbf', values: buyUsd }, { label: 'Sell', color: '#f98caa', values: sellUsd }];
  return { through: days.at(-1), timestamp, render(group) {
    createChartGroup(group, days, sumRows(usdSides, days), [{
      wide: true, summary: true,
      views: [
        { label: 'USD', title: 'HYPE: Volume (spot)', note: `${data.history.length} HYPE spot markets on Coinalyze · buy and sell, in USD`, series: usdSides },
        { label: 'By exchange', title: 'HYPE: Volume (spot) by exchange', note: 'In USD', series: exchanges },
      ],
    }], refresh);
    const note = element('p', 'card-note source-note');
    note.append('Data: ', sourceLink(links['hype-spot'], 'Coinalyze API'), '. Days are UTC; today is left out until it closes.');
    group.body.append(note);
  } };
}

// Hyperliquid Earn: pool-wide totals only (no personal positions). USDC value = amount × oracle price,
// the same conversion the Earn page uses.
// DefiLlama's "Hyperliquid Earn" history, one reading per day at 00:00 UTC. DefiLlama reports net
// supplied (supplied minus borrowed) as TVL and debt separately, so supplied = TVL + borrowed.
function earnHistory(protocol) {
  const net = protocol?.chainTvls?.['Hyperliquid L1'];
  const debt = protocol?.chainTvls?.['Hyperliquid L1-borrowed'];
  if (!net?.tokens?.length) return null;
  const daily = list => new Map((list ?? []).filter(point => point.date % 86_400 === 0)
    .map(point => [new Date(point.date * 1000).toISOString().slice(0, 10), point.tokens]));
  const parts = [daily(net.tokens), daily(net.tokensInUsd), daily(debt?.tokens), daily(debt?.tokensInUsd)];
  const days = [...parts[0].keys()].sort();
  const assets = [...new Set(days.flatMap(day => Object.keys(parts[0].get(day))))];
  const read = (map, day, asset) => map.get(day)?.[asset];
  const make = (asset, field) => days.map(day => {
    const [netAmount, netUsd, debtAmount, debtUsd] = parts.map(map => read(map, day, asset));
    const borrowed = field === 'usd' ? debtUsd ?? 0 : debtAmount ?? 0;
    const held = field === 'usd' ? netUsd : netAmount;
    return { supplied: Number.isFinite(held) ? held + borrowed : null, borrowed: Number.isFinite(held) ? borrowed : null };
  });
  return { days, assets: assets.map(asset => ({ asset, usd: make(asset, 'usd'), tokens: make(asset, 'tokens') })) };
}

async function loadEarn(refresh) {
  const [{ data, timestamp }, historyResult] = await Promise.all([
    feed('hl-lending', {}, refresh),
    feed('earn-history', {}, refresh).catch(() => null),
  ]);
  const history = earnHistory(historyResult?.data);
  const rows = data.map(row => ({ ...row, suppliedValue: row.supplied * row.price, borrowedValue: row.borrowed * row.price }))
    .sort((a, b) => b.suppliedValue - a.suppliedValue);
  const amount = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  const tokens = value => Number.isFinite(value) ? amount.format(value) : '—';
  return { through: null, timestamp, render(group) {
    const fetched = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp);
    statTiles(group, [
      { label: 'Total supplied', value: usd(sum(rows.map(row => row.suppliedValue))), detail: 'USDC value, all assets' },
      { label: 'Total borrowed', value: usd(sum(rows.map(row => row.borrowedValue))), detail: 'USDC value, all assets' },
    ]);
    const earnTable = simpleTable('Supplied and borrowed by asset', `Live snapshot · ${fetched} · Refresh to update`,
      ['Asset', 'Total supplied', 'Supplied value (USDC)', 'Total borrowed', 'Borrowed value (USDC)'],
      rows.map(row => ({ cells: [element('span', '', row.name), numberCell(row.supplied, value => `${tokens(value)} ${row.name}`),
        numberCell(row.suppliedValue), numberCell(row.borrowed, value => `${tokens(value)} ${row.name}`), numberCell(row.borrowedValue)] })));
    earnTable.card.classList.add('day-table');
    group.body.append(earnTable.card);
    const note = element('p', 'card-note source-note');
    note.append('Live table: Hyperliquid API, as shown on ', sourceLink(links.earn, 'app.hyperliquid.xyz/earn'), '. ');
    group.body.append(note);
    if (!history) {
      group.body.append(element('div', 'card message', 'History from DefiLlama is unavailable right now. Use Refresh to retry.'));
      return;
    }
    const { days } = history;
    const palette = ['#66dfbf', '#639cff', '#f5b568', '#b497f6', '#f98caa', '#59c7e9'];
    const byAsset = (kind, side) => history.assets.map((row, i) => ({ label: row.asset, color: palette[i % palette.length], values: row[kind].map(point => point[side]) }))
      .filter(row => row.values.some(value => value > 0));
    const supplied = byAsset('usd', 'supplied');
    const suppliedTotal = sumRows(supplied, days);
    const totalLine = { label: 'Total supplied', color: '#f1f7f5', values: suppliedTotal, totalLine: true };
    createChartGroup(group, days, suppliedTotal, [
      { wide: true, summary: true, average: true, views: [
        { label: 'Supplied', title: 'Total supplied (USDC value)', note: 'By asset · each day at 00:00 UTC', series: [...supplied, totalLine] },
        { label: 'Borrowed', title: 'Total borrowed (USDC value)', note: 'By asset · each day at 00:00 UTC', series: byAsset('usd', 'borrowed') },
      ] },
      { wide: true, average: true, unit: 'count', mode: 'line', noTotal: true, views: history.assets.map(row => ({
        label: row.asset, title: `${row.asset} supplied and borrowed`, note: `Token balance, in ${row.asset}`,
        series: [
          { label: 'Supplied', color: '#66dfbf', values: row.tokens.map(point => point.supplied) },
          { label: 'Borrowed', color: '#f98caa', values: row.tokens.map(point => point.borrowed) },
        ],
      })) },
    ], refresh);
    const historyNote = element('p', 'card-note source-note');
    historyNote.append('History: ', sourceLink('https://defillama.com/protocol/hyperliquid-earn', 'DefiLlama · Hyperliquid Earn'),
      ` (from ${dateLabel(days[0], true)}). Weekly and monthly values are the period average.`);
    group.body.append(historyNote);
  } };
}

// DefiLlama's Unit page, BTC only: "Token balances (raw quantities)" and "Inflows by token".
// Balances are DefiLlama's daily 00:00 UTC readings (its extra live reading is left out). DefiLlama has
// no inflow figures in its API, so, like its own chart, a day's inflow is the change in BTC held
// times that day's BTC price (USD value / BTC held).
async function loadUnitBtc(refresh) {
  const { data, timestamp } = await feed('unit-tvl', {}, refresh);
  const byDay = new Map();
  (data.tokens ?? []).forEach((point, i) => {
    const time = point.date * 1000;
    if (time % 86_400_000 !== 0) return;
    const btc = point.tokens?.BTC;
    const usdValue = data.tokensInUsd?.[i]?.date === point.date ? data.tokensInUsd[i].tokens?.BTC : null;
    if (Number.isFinite(btc)) byDay.set(new Date(time).toISOString().slice(0, 10), { btc, price: btc > 0 && Number.isFinite(usdValue) ? usdValue / btc : null });
  });
  const days = [...byDay.keys()].sort();
  if (!days.length) throw new Error('DefiLlama returned no BTC balances for Unit.');
  const balance = days.map(day => byDay.get(day).btc);
  const inflows = days.map((day, i) => {
    if (!i || utc(day) - utc(days[i - 1]) !== 86_400_000) return null;
    const { btc, price } = byDay.get(day);
    return price == null ? null : (btc - balance[i - 1]) * price;
  });
  return { through: days.at(-1), timestamp, render(group) {
    createChartGroup(group, days, balance, [{
      wide: true, summary: true,
      views: [
        { label: 'Balance (BTC)', title: 'Token balances (raw quantities) · BTC', note: 'BTC held by Unit, in BTC', series: [{ label: 'BTC', color: '#f5b568', values: balance }], mode: 'area', average: true, unit: 'count' },
        { label: 'Inflows (USD)', title: 'Inflows by token · BTC', note: 'Net BTC moved in (+) or out (−) per day, in USD', series: [{ label: 'BTC', color: '#f5b568', values: inflows }] },
      ],
    }], refresh);
    const note = element('p', 'card-note source-note');
    note.append('Data: ', sourceLink(links['unit-btc'], 'DefiLlama · Unit'), '. Weekly and monthly balances are the period average.');
    group.body.append(note);
  } };
}

// ---- HYPE unstaking queue (hypurrscan.io/staking#unstaking, hl.eco/unstaking-queue) ----
const hypeAmount = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const hypeText = value => Number.isFinite(value) ? `${hypeAmount.format(value)} HYPE` : '—';
const utcDay = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
const utcHour = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const utcStamp = time => `${utcHour.format(time)} UTC`;
const shortWallet = address => `${address.slice(0, 6)}…${address.slice(-4)}`;

function walletCell(address, label) {
  const cell = element('span', 'name-cell');
  const link = sourceLink(`https://hypurrscan.io/address/${address}`, label ? label.name : shortWallet(address));
  link.title = address;
  if (label) link.classList.add('my-label');
  cell.append(link);
  return cell;
}

// One bar per UTC day or hour of upcoming unlocks; the biggest bar is highlighted, hover shows HYPE, USD and top wallets.
function queueChart(group, entries, price, labels) {
  const card = element('figure', 'card chart-card wide');
  const head = element('figcaption', 'card-head');
  const text = element('div');
  const title = element('h3', '', 'Upcoming unlocks');
  const note = element('p', 'card-note');
  text.append(title, note);
  let grain = 'day';
  const picker = buttons({ day: 'Daily', hour: 'Hourly' }, grain, 'Queue time frame', next => {
    grain = next;
    for (const button of picker.children) button.setAttribute('aria-pressed', String(button.dataset.value === next));
    build();
  });
  const actions = element('div', 'chart-actions');
  actions.append(picker);
  head.append(text, actions);
  const plot = element('div', 'plot');
  const canvas = element('canvas', 'chart-canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'HYPE unlocking per period. Use left and right arrow keys to read values.');
  const tip = element('div', 'tooltip');
  tip.hidden = true;
  const readout = element('span', 'sr-only');
  readout.setAttribute('aria-live', 'polite');
  plot.append(canvas, tip, readout);
  card.append(head, plot);
  group.body.append(card);

  let bars = [];
  let peak = -1;
  let position = -1;
  let geometry;
  function build() {
    const size = grain === 'day' ? 86_400_000 : 3_600_000;
    const first = Math.floor(Date.now() / size) * size;
    const last = Math.floor(Math.max(...entries.map(entry => entry.time)) / size) * size;
    bars = [];
    for (let start = first; start <= last; start += size) bars.push({ start, end: start + size, hype: 0, items: [] });
    for (const entry of entries) {
      const bar = bars[Math.floor((entry.time - first) / size)];
      if (!bar) continue;
      bar.hype += entry.hype;
      bar.items.push(entry);
    }
    peak = bars.reduce((best, bar, i) => bar.hype > (bars[best]?.hype ?? -1) ? i : best, -1);
    note.textContent = `HYPE unlocking per ${grain} (UTC) · Biggest ${grain} highlighted`;
    position = -1;
    tip.hidden = true;
    paint();
  }
  function paint() {
    const context = surface(canvas);
    if (!context || !bars.length) return;
    const { ctx, width, height } = context;
    const left = width < 440 ? 56 : 69;
    const right = width - 10;
    const top = 26;
    const bottom = height - 30;
    const max = Math.max(1, ...bars.map(bar => bar.hype));
    const magnitude = 10 ** Math.floor(Math.log10(max / 4));
    const step = [1, 2, 2.5, 5, 10].find(value => value * magnitude >= max / 4) * magnitude;
    const ceiling = Math.ceil(max / step) * step;
    const y = value => bottom - value / ceiling * (bottom - top);
    const stride = (right - left) / bars.length;
    geometry = { left, stride };
    ctx.font = '12px system-ui';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#293a39';
    for (let value = 0; value <= ceiling + 1e-9; value += step) {
      ctx.fillStyle = '#96a8a4';
      ctx.textAlign = 'right';
      ctx.fillText(compactCount(value), left - 9, y(value));
      ctx.beginPath();
      ctx.moveTo(left, y(value));
      ctx.lineTo(right, y(value));
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    const ticks = Math.max(1, Math.min(bars.length, Math.floor((right - left) / 82)));
    const tickLabel = bar => grain === 'day' ? utcDay.format(bar.start) : `${new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(bar.start)} ${new Date(bar.start).getUTCHours()}h`;
    for (let j = 0; j < ticks; j++) {
      const i = ticks === 1 ? 0 : Math.round(j * (bars.length - 1) / (ticks - 1));
      ctx.fillStyle = '#96a8a4';
      ctx.fillText(tickLabel(bars[i]), Math.min(right - 36, Math.max(left + 36, left + (i + 0.5) * stride)), bottom + 15);
    }
    const barWidth = Math.max(1, Math.min(56, stride * 0.72));
    bars.forEach((bar, i) => {
      if (!bar.hype) return;
      ctx.fillStyle = i === peak ? '#f5b568' : i === position ? '#8af0cf' : '#66dfbf';
      ctx.fillRect(left + (i + 0.5) * stride - barWidth / 2, y(bar.hype), barWidth, bottom - y(bar.hype));
    });
    if (peak >= 0) {
      ctx.fillStyle = '#f5b568';
      ctx.font = '600 12px system-ui';
      ctx.textAlign = 'center';
      const px = Math.min(right - 60, Math.max(left + 60, left + (peak + 0.5) * stride));
      ctx.fillText(`Biggest ${grain} · ${compactCount(bars[peak].hype)} HYPE`, px, y(bars[peak].hype) - 11);
    }
    if (position >= 0) {
      ctx.strokeStyle = '#e0f4eb88';
      ctx.beginPath();
      ctx.moveTo(left + (position + 0.5) * stride, top);
      ctx.lineTo(left + (position + 0.5) * stride, bottom);
      ctx.stroke();
    }
  }
  function show(index, keyboard = false) {
    if (!geometry || !bars.length) return;
    position = Math.min(bars.length - 1, Math.max(0, index));
    const bar = bars[position];
    const label = grain === 'day' ? `${utcDay.format(bar.start)} (UTC)` : `${utcStamp(bar.start)} – ${new Date(bar.end).getUTCHours()}:00`;
    tip.replaceChildren(element('strong', 'tooltip-date', label));
    const line = (name, value, className = 'tooltip-row') => {
      const row = element('div', className);
      row.append(element('i'), element('span', '', name), element('b', '', value));
      return row;
    };
    tip.append(line('HYPE unlocking', hypeText(bar.hype)), line('USD value', usd(bar.hype * price)), line('Unlocks', count(bar.items.length)));
    if (position === peak) tip.append(element('span', 'tooltip-more peak-note', `Biggest ${grain} in the queue`));
    const top = [...bar.items].sort((a, b) => b.hype - a.hype).slice(0, 5);
    if (top.length) {
      tip.append(element('span', 'tooltip-more', 'Largest unlocks'));
      for (const item of top) {
        const name = labels[item.user]?.name;
        tip.append(line(name || shortWallet(item.user), hypeText(item.hype), name ? 'tooltip-row my-label' : 'tooltip-row'));
      }
    }
    tip.hidden = false;
    const anchor = geometry.left + (position + 0.5) * geometry.stride;
    const fitsRight = anchor + 12 + tip.offsetWidth <= plot.clientWidth - 4;
    const tipLeft = fitsRight ? anchor + 12 : anchor - 12 - tip.offsetWidth;
    tip.style.left = `${Math.max(4, Math.min(plot.clientWidth - tip.offsetWidth - 4, tipLeft))}px`;
    if (keyboard) readout.textContent = `${label}. ${hypeText(bar.hype)}, ${usd(bar.hype * price)}, ${bar.items.length} unlocks.`;
    paint();
  }
  const pointAt = event => {
    if (!geometry) return;
    const index = Math.floor((event.clientX - canvas.getBoundingClientRect().left - geometry.left) / geometry.stride);
    if (index !== position) show(index);
  };
  const hide = () => { position = -1; tip.hidden = true; paint(); };
  canvas.addEventListener('pointermove', pointAt);
  canvas.addEventListener('pointerdown', pointAt);
  canvas.addEventListener('pointerleave', hide);
  canvas.addEventListener('blur', hide);
  canvas.addEventListener('keydown', event => {
    if (event.key === 'Escape') hide();
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    show({ ArrowRight: position + 1, ArrowLeft: position < 0 ? 0 : position - 1, Home: 0, End: Infinity }[event.key], true);
  });
  const observer = new ResizeObserver(paint);
  observer.observe(canvas);
  group.disposers.push(() => observer.disconnect());
  build();
}

function simpleTable(title, note, headers, rows, actions) {
  const card = element('section', 'card table-card');
  const head = element('div', 'card-head');
  const heading = element('div');
  const noteNode = element('p', 'card-note', note);
  heading.append(element('h3', '', title), noteNode);
  head.append(heading);
  if (actions) head.append(actions);
  const area = element('div', 'table-area');
  card.append(head, area);
  let sort = null;
  let shown = rows;
  const fill = (nextRows, nextNote) => {
    if (nextNote != null) noteNode.textContent = nextNote;
    shown = nextRows;
    if (!nextRows.length) { area.replaceChildren(element('p', 'message', 'No rows.')); return; }
    const table = element('table');
    table.setAttribute('aria-label', title);
    sortableHeader(table.createTHead().insertRow(), headers, sort, next => { sort = next; fill(shown); });
    const body = table.createTBody();
    for (const { cells, className } of sortBy(nextRows, (row, col) => row.cells[col], sort)) {
      const tr = body.insertRow();
      if (className) tr.className = className;
      for (const value of cells) {
        const cell = tr.insertCell();
        if (value instanceof Node) cell.append(value);
        else cell.textContent = value ?? '—';
      }
    }
    area.replaceChildren(table);
  };
  fill(rows);
  return { card, fill };
}

async function loadUnstaking(refresh) {
  const { data, timestamp } = await feed('hype-unstaking', {}, refresh);
  const { entries, price, labels } = data;
  if (!entries.length) throw new Error('The unstaking queue is empty right now.');
  return { through: null, timestamp, render(group) {
    const total = sum(entries.map(entry => entry.hype));
    // Overview of the next 7 days (UTC), today first.
    const today = Math.floor(Date.now() / 86_400_000) * 86_400_000;
    const days = Array.from({ length: 8 }, (_, i) => ({ start: today + i * 86_400_000, hype: 0, items: [] }));
    for (const entry of entries) days[Math.floor((entry.time - today) / 86_400_000)]?.items.push(entry);
    days.forEach(day => { day.hype = sum(day.items.map(item => item.hype)); });
    const upcoming = days.filter(day => day.items.length);
    const biggest = upcoming.reduce((best, day) => day.hype > best.hype ? day : best, upcoming[0]);
    const wallets = new Map();
    for (const entry of entries) {
      const wallet = wallets.get(entry.user) ?? { user: entry.user, hype: 0, count: 0, next: Infinity };
      wallet.hype += entry.hype;
      wallet.count += 1;
      wallet.next = Math.min(wallet.next, entry.time);
      wallets.set(entry.user, wallet);
    }
    const ranked = [...wallets.values()].sort((a, b) => b.hype - a.hype);
    const labeled = ranked.filter(wallet => labels[wallet.user]);
    statTiles(group, [
      { label: 'In the queue', value: hypeText(total), detail: `${usd(total * price)} · next 7 days` },
      { label: 'Biggest day', value: hypeText(biggest.hype), detail: `${utcDay.format(biggest.start)} · ${usd(biggest.hype * price)}` },
      { label: 'Wallets unstaking', value: count(wallets.size), detail: `${count(entries.length)} unlocks` },
      { label: 'Your labeled wallets', value: count(labeled.length), detail: labeled.length ? `${hypeText(sum(labeled.map(wallet => wallet.hype)))} in the queue` : 'None in the queue' },
    ]);
    queueChart(group, entries, price, labels);

    const overview = simpleTable('Next 7 days', `UTC days · HYPE at ${usdFull(price)}`,
      ['Day', 'HYPE unlocking', 'USD value', 'Share of queue', 'Unlocks', 'Largest wallet'],
      days.filter(day => day.items.length).map(day => {
        const largest = [...day.items].sort((a, b) => b.hype - a.hype)[0];
        const dayLabel = element('span', '', utcDay.format(day.start));
        dayLabel.dataset.sort = day.start;
        if (day === biggest) dayLabel.append(element('small', 'peak-badge', 'Biggest day'));
        return { className: day === biggest ? 'peak-row' : '', cells: [dayLabel, numberCell(day.hype, hypeText),
          numberCell(day.hype * price), element('span', 'numeric', percent(day.hype / total * 100)), element('span', 'numeric', count(day.items.length)),
          walletCell(largest.user, labels[largest.user])] };
      }));
    overview.card.classList.add('day-table');
    group.body.append(overview.card);

    let view = 'top';
    const walletRows = list => list.map((wallet, i) => ({ className: labels[wallet.user] ? 'labeled-row' : '', cells: [
      String(ranked.indexOf(wallet) + 1), walletCell(wallet.user, labels[wallet.user]), numberCell(wallet.hype, hypeText),
      numberCell(wallet.hype * price), element('span', 'numeric', percent(wallet.hype / total * 100)), element('span', 'numeric', count(wallet.count)),
      numberCell(wallet.next, utcStamp),
    ] }));
    const notes = {
      top: 'Largest total in the queue per wallet · rows in your labels are highlighted',
      mine: `Every wallet in the queue that is in your labels (${count(data.labelCount)} labeled wallets checked)`,
    };
    const picker = buttons({ top: 'Top 25', mine: `My labels (${labeled.length})` }, view, 'Wallet list', next => {
      view = next;
      for (const button of picker.children) button.setAttribute('aria-pressed', String(button.dataset.value === next));
      wallets25.fill(walletRows(next === 'top' ? ranked.slice(0, 25) : labeled), notes[next]);
    });
    const wallets25 = simpleTable('Wallets in the queue', notes.top,
      ['Rank', 'Wallet · your label', 'HYPE', 'USD value', 'Share', 'Unlocks', 'Next unlock'], walletRows(ranked.slice(0, 25)), picker);
    group.body.append(wallets25.card);

    const source = element('p', 'card-note source-note');
    source.append('Data: ', sourceLink(links.unstaking, 'Hypurrscan unstaking queue'), ' (same queue as ', sourceLink('https://hl.eco/unstaking-queue', 'hl.eco/unstaking-queue'),
      '). Unstaked HYPE unlocks 7 days after the request. USD values use the live HYPE price. Labels come from your labels.json file.');
    group.body.append(source);
  } };
}

// ---- HYPE TWAPs (hl.eco/twaps, hypurrscan.io/dashboard) ----
const durationText = minutes => minutes >= 1440 ? `${+(minutes / 1440).toFixed(1)}d` : minutes >= 60 ? `${+(minutes / 60).toFixed(1)}h` : `${minutes}m`;
const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });

// HYPE a TWAP still has to fill right now: its real unfilled size at the last check (from its fills),
// run down at the pace it must keep to finish on time. Hyperliquid TWAPs catch up when behind, so the
// rest is spread evenly over the time left.
function twapLeft(row, now) {
  const left = Math.max(0, row.size - row.executed);
  const span = row.end - row.checkedAt;
  return span > 0 ? left * Math.max(0, Math.min(1, (row.end - now) / span)) : 0;
}

// USD each TWAP fills inside the window, split into buys and sells.
function twapPressure(rows, now, windowMs) {
  let buy = 0;
  let sell = 0;
  for (const row of rows) {
    if (row.end <= now) continue;
    const amount = twapLeft(row, now) * row.price * Math.max(0, Math.min(row.end, now + windowMs) - now) / (row.end - now);
    if (row.buy) buy += amount;
    else sell += amount;
  }
  return { buy, sell, net: buy - sell };
}

function pressureCard(label) {
  const card = element('div', 'card pressure');
  const title = element('span', 'stat-label', label);
  const net = element('strong', 'pressure-net');
  const bar = element('div', 'pressure-bar');
  const fill = element('i');
  bar.append(fill);
  const sides = element('div', 'pressure-sides');
  const buy = element('span', 'side-buy');
  const sell = element('span', 'side-sell');
  sides.append(buy, sell);
  card.append(title, net, bar, sides);
  return { card, set({ buy: b, sell: s, net: n }) {
    net.textContent = `${n >= 0 ? '+' : '−'}${usd(Math.abs(n))}`;
    net.className = `pressure-net ${n >= 0 ? 'side-buy' : 'side-sell'}`;
    fill.style.width = `${b + s > 0 ? b / (b + s) * 100 : 50}%`;
    buy.textContent = `Buy ${usd(b)}`;
    sell.textContent = `Sell ${usd(s)}`;
    card.title = `Buy ${usdFull(b)} · Sell ${usdFull(s)}`;
  } };
}

async function loadTwaps(refresh) {
  const first = await feed('hype-twaps', {}, refresh);
  return { through: null, timestamp: first.timestamp, render(group) {
    let data = first.data;
    let fetchedAt = first.timestamp;
    let liveNote = '';
    let market = 'all';
    let who = 'all';
    let side = 'all';
    // Time window for the table's fill column; Total left is everything each TWAP still has to fill.
    const spans = { h1: ['Next 1h', 3_600_000], h24: ['Next 24h', 86_400_000], d7: ['Next 7d', 604_800_000], all: ['Total left', Infinity] };
    let span = 'all';
    const grid = element('div', 'pressure-grid');
    const cards = Object.values(spans).map(([label]) => pressureCard(label));
    const mine = element('div', 'card stat');
    const mineValue = element('strong', 'stat-value');
    const mineDetail = element('span', 'stat-detail');
    mine.append(element('span', 'stat-label', 'Your labeled wallets'), mineValue, mineDetail);
    grid.append(...cards.map(item => item.card), mine);
    group.body.append(grid);
    const select = (picker, value) => { for (const button of picker.children) button.setAttribute('aria-pressed', String(button.dataset.value === value)); };
    const marketPicker = buttons({ all: 'All', Perp: 'Perp', Spot: 'Spot', 'HIP-3': 'HIP-3' }, market, 'TWAP market', next => { market = next; select(marketPicker, next); update(); });
    const sidePicker = buttons({ all: 'All sides', buy: 'Buys', sell: 'Sells' }, side, 'TWAP side', next => { side = next; select(sidePicker, next); update(); });
    const whoPicker = buttons({ all: 'All wallets', mine: 'My labels' }, who, 'TWAP wallets', next => { who = next; select(whoPicker, next); update(); });
    const spanPicker = buttons(Object.fromEntries(Object.entries(spans).map(([key, [label]]) => [key, label])), span, 'TWAP time window', next => { span = next; select(spanPicker, next); update(); });
    const actions = element('div', 'table-actions');
    actions.append(spanPicker, marketPicker, sidePicker, whoPicker);
    const headers = ['Market', 'Side', 'Size', 'Value', 'Left to fill', 'Progress', 'Wallet · your label', 'Started'];
    const table = simpleTable('Running HYPE TWAPs', '', headers, [], actions);
    table.card.classList.add('day-table');
    group.body.append(table.card);
    const shown = () => data.rows.filter(row => (market === 'all' || row.market === market)
      && (side === 'all' || row.buy === (side === 'buy')) && (who === 'all' || row.label));

    function tick() {
      const now = Date.now();
      const rows = shown();
      Object.entries(spans).forEach(([key, [, windowMs]], i) => {
        cards[i].set(twapPressure(rows, now, windowMs));
        cards[i].card.classList.toggle('active', key === span);
      });
      const labeled = rows.filter(row => row.label && row.end > now);
      mineValue.textContent = count(labeled.length);
      mineDetail.textContent = labeled.length ? `running · ${usd(sum(labeled.map(row => twapLeft(row, now) * row.price)))} left to fill` : 'running HYPE TWAPs';
    }
    function update() {
      const now = Date.now();
      const rows = shown().filter(row => row.end > now).map(row => {
        const filled = row.size > 0 ? 1 - twapLeft(row, now) / row.size : 0;
        return { ...row, value: row.size * row.price, remaining: twapPressure([row], now, spans[span][1])[row.buy ? 'buy' : 'sell'], filled };
      }).sort((a, b) => b.value - a.value);
      headers[4] = span === 'all' ? 'Left to fill' : `Fills in ${spans[span][0].toLowerCase()}`;
      table.fill(rows.map(row => ({ className: [row.label ? 'labeled-row' : '', row.buy ? 'buy-row' : ''].join(' ').trim(), cells: [
        venueCell(row.pair, null, row.market), element('span', row.buy ? 'side-buy' : 'side-sell', row.buy ? 'Buy' : 'Sell'),
        numberCell(row.size, hypeText), numberCell(row.value), numberCell(row.remaining),
        numberCell(row.filled * 100, () => `${percent(row.filled * 100)} filled${row.exact ? '' : ' (approx.)'} · ${durationText(Math.ceil(Math.max(0, row.end - now) / 60_000))} left of ${durationText(row.minutes)}`),
        walletCell(row.user, row.label), numberCell(row.start, utcStamp),
      ] })), `${rows.length} running · live, updated ${clock.format(fetchedAt)}${liveNote}${data.tracker.queued ? ` · checking ${data.tracker.queued} more wallets` : ''} · rows in your labels are highlighted`);
      tick();
    }
    update();

    // Live: re-poll every 5 seconds while this tab is open; pressure ticks every second.
    const poll = setInterval(async () => {
      if (group.host.hidden || document.hidden) return;
      try {
        const next = await feed('hype-twaps');
        data = next.data;
        fetchedAt = next.timestamp;
        liveNote = '';
      } catch {
        liveNote = ' · live update failed, retrying';
      }
      update();
    }, 5_000);
    const ticker = setInterval(() => { if (!group.host.hidden && !document.hidden) tick(); }, 1_000);
    group.disposers.push(() => { clearInterval(poll); clearInterval(ticker); });

    const source = element('p', 'card-note source-note');
    source.append('Every active HYPE TWAP (perp, HYPE spot pairs and HIP-3 HYPE perps), however long ago it started. Each is verified with Hyperliquid’s API: ',
      'its status, and its filled amount from its actual fills. Pressure is the USD still to fill inside the window, at each market’s live price. ',
      'Wallets are found from ', sourceLink(links.twaps, 'Hypurrscan’s TWAP feed'), ' (new TWAPs) and from live HYPE trades (a TWAP is found the first time it fills a slice). ',
      `Tracking since ${utcStamp(data.tracker.since)}${data.tracker.socketOpen ? '' : ' · live trade feed reconnecting'}.`);
    group.body.append(source);
  } };
}

async function loadPerps(refresh) {
  const { data, timestamp } = await feed('perp-charts', {}, refresh);
  const days = cutoff(data.days, data.complete_through);
  const rows = perpRows(data, days);
  const volume = series(rows, 'volume_usd', days);
  return { through: data.complete_through, timestamp, render(group) {
    const last = days.length - 1;
    const byDex = new Map(data.perp_dexes.map(row => [row.perp_dex, row]));
    statTiles(group, [
      ...data.perp_dexes.map(dex => {
        const dexApps = data.apps.filter(app => app.perp_dex === dex.perp_dex);
        // Like the source page: Hyperliquid's tile excludes the builder apps that get their own tiles.
        const hl = dex.perp_dex === 'hyperliquid' ? rows.find(row => row.path === links.builders) : null;
        const latest = hl ? hl.volume_usd[last]
          : sum(dexApps.map(app => app.volume_usd?.[last - (app.start ?? 0)]));
        const oi = hl ? hl.oi_usd[last] : sum(dexApps.map(app => {
          const value = app.oi_usd?.[last - (app.start ?? 0)];
          return app.oi_convention === 'pool_long_short' && Number.isFinite(value) ? value / 2 : value;
        }));
        return { label: nameOf(dex), path: dex.listed ? `/perps/${encodeURIComponent(dex.perp_dex)}` : null, value: usd(latest),
          detail: `Latest complete day · volume · OI ${usd(oi)}` };
      }),
      ...data.apps.filter(app => app.kind === 'builder').map(app => ({ label: nameOf(app), path: `/bot/${encodeURIComponent(app.app)}`,
        value: usd(app.volume_usd?.[last - (app.start ?? 0)]), detail: `${nameOf(byDex.get(app.perp_dex) ?? { name: 'Hyperliquid' })} builder · daily volume` })),
    ]);
    createChartGroup(group, days, data.volume_usd.slice(0, days.length), [{ title: 'Perp DEX volume', series: volume, wide: true }], refresh);
    makeTable(group, { title: 'Perp DEX and app stats', note: 'Open interest uses each venue’s convention.', load(window) {
      const [lo, hi] = windowIndexes(days, window);
      const total = aggregate(data.volume_usd, lo, hi);
      const sorted = rows.map(row => ({ row, volume: aggregate(row.volume_usd, lo, hi) }))
        .filter(row => row.volume != null).sort((a, b) => b.volume - a.volume);
      const daily = window === '1d';
      return { through: data.complete_through, headers: ['Perp DEX / app', 'Volume', 'Share', ...(daily ? ['Traders'] : []), 'Fees', 'Open interest'],
        rows: sorted.map(({ row, volume }) => [venueCell(nameOf(row), row.path, row.detail), numberCell(volume),
          numberCell(total ? 100 * volume / total : null, percent), ...(daily ? [numberCell(row.traders[hi], count)] : []),
          numberCell(aggregate(row.fees_usd, lo, hi)), numberCell(row.oi_usd[hi])]) };
    } });
    makeTable(group, { title: 'Top perp markets', modes: { asset: 'By asset', market: 'By market' }, async load(window, mode) {
      const { data: markets } = await feed('perp-markets', { window, mode }, refresh);
      const list = mode === 'asset' ? markets.assets : markets.markets;
      const daily = window === '1d';
      return { through: markets.to, headers: [mode === 'asset' ? 'Asset' : 'Market', 'Perp DEX / app', 'Volume', ...(daily ? ['Traders'] : []), 'Open interest'], rows: list.map(row => [
        row.asset && mode === 'asset' ? row.asset : row.market || row.market_id,
        marketCell(row, mode), numberCell(row.volume_usd), ...(daily ? [numberCell(row.traders, count)] : []),
        numberCell(row.oi_one_sided),
      ]) };
    } });
  } };
}

// Tehcscreener's "short vs long" (/bot/fomo): what FOMO traders hold right now per market, short $ left of a
// centre line and long $ right. Like the source: API order, top 10 + show more, square-root bar lengths against
// the largest side shown (now or 24h ago), each side's 24h change, a tick where the bar was 24h ago, and a
// hover with wallets short / long, the short / long split by $ and the market's volume on the latest full day.
function shortLongCard(group, positions, dayMarkets) {
  const card = element('section', 'card table-card short-long');
  const head = element('div', 'card-head');
  const heading = element('div');
  const asOf = positions.as_of ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(Date.parse(positions.as_of)) : '';
  heading.append(element('h3', '', 'Short vs long'), element('p', 'card-note', `Open positions held by FOMO traders, per market${asOf ? ` · as of ${asOf}` : ''} · tick = 24h ago`));
  head.append(heading);
  const axis = element('div', 'sl-axis');
  axis.append(element('span', '', '← short'), element('span', '', 'long →'));
  const list = element('div', 'sl-rows');
  const more = element('button', 'more-button');
  more.type = 'button';
  const footer = element('div', 'table-footer');
  footer.append(more);
  const tip = element('div', 'tooltip sl-tip');
  tip.hidden = true;
  card.append(head, axis, list, footer, tip);
  group.body.append(card);

  const rows = positions.markets ?? [];
  const n = value => Number.isFinite(+value) ? +value : 0;
  const n24 = value => value == null || !Number.isFinite(+value) ? null : +value;
  const max = Math.max(0, ...rows.flatMap(m => [n(m.long_usd), n(m.short_usd), n24(m.long_usd_24h) ?? 0, n24(m.short_usd_24h) ?? 0]));
  const scale = value => max > 0 && value > 0 ? Math.sqrt(value) / Math.sqrt(max) : 0;
  const ticker = m => String(m.market_id || '').replace(/^[^:]*:/, '');
  const volume = dayMarkets ? new Map(dayMarkets.markets.map(m => [m.market_id, n(m.volume_usd)])) : null;
  const delta = (now, then) => {
    if (then == null) return null;
    const change = now - then;
    const big = Math.max(Math.abs(now), Math.abs(then));
    const [div, suffix, places] = big >= 1e9 ? [1e9, 'B', 2] : big >= 1e6 ? [1e6, 'M', 1] : big >= 1e3 ? [1e3, 'K', 0] : [1, '', 0];
    const text = Math.abs(change / div).toFixed(places);
    if (+text === 0) return element('span', 'sl-delta', '±0');
    return element('span', `sl-delta ${change > 0 ? 'side-buy' : 'side-sell'}`, `${change > 0 ? '+' : '−'}${text}${suffix}`);
  };
  const side = (kind, now, then) => {
    const host = element('div', `sl-side sl-${kind}`);
    const edge = kind === 'short' ? 'right' : 'left';
    const at = x => `calc(${(100 * x).toFixed(3)}% - ${x.toFixed(4)} * var(--sl-label))`;
    if (now > 0) {
      const bar = element('span', 'sl-bar');
      bar.style.width = `max(1px, ${at(scale(now))})`;
      host.append(bar);
    }
    if (then != null) {
      const tick = element('span', 'sl-tick');
      tick.style[edge] = at(scale(then));
      host.append(tick);
    }
    const value = element('span', 'sl-value', usd(now));
    const change = delta(now, then);
    if (change) value.append(change);
    value.style[edge] = at(Math.max(scale(now), then == null ? 0 : scale(then)));
    host.append(value);
    return host;
  };
  const split = (short, long) => {
    if (!(short + long > 0)) return '—';
    const longShare = Math.round(100 * long / (short + long));
    return `${100 - longShare}% / ${longShare}%`;
  };
  function showTip(m, event) {
    const line = (label, value) => {
      const row = element('div', 'tooltip-row');
      row.append(element('i'), element('span', '', label), element('b', '', value));
      return row;
    };
    tip.replaceChildren(element('strong', 'tooltip-date', ticker(m)),
      line('Wallets short / long', `${count(n(m.short_wallets))} / ${count(n(m.long_wallets))}`),
      line('Short / long', split(n(m.short_usd), n(m.long_usd))));
    if (volume) tip.append(line(`Volume ${dateLabel(dayMarkets.to, true)}`, volume.has(m.market_id) ? usd(volume.get(m.market_id)) : '–'));
    tip.hidden = false;
    const bounds = card.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const left = x + 14 + tip.offsetWidth <= bounds.width - 4 ? x + 14 : x - 14 - tip.offsetWidth;
    tip.style.left = `${Math.max(4, left)}px`;
    tip.style.top = `${event.clientY - bounds.top + 14}px`;
  }
  let expanded = false;
  function draw() {
    list.replaceChildren(...rows.slice(0, expanded ? rows.length : 10).map(m => {
      const row = element('div', 'sl-row');
      row.tabIndex = 0;
      row.setAttribute('aria-label', `${ticker(m)}: ${usd(n(m.short_usd))} short, ${usd(n(m.long_usd))} long`);
      const name = element('span', 'sl-name', ticker(m));
      name.title = m.market_id;
      if (m.dex) name.append(element('small', '', m.dex));
      row.append(name, side('short', n(m.short_usd), n24(m.short_usd_24h)), side('long', n(m.long_usd), n24(m.long_usd_24h)));
      row.addEventListener('pointermove', event => showTip(m, event));
      row.addEventListener('pointerleave', () => { tip.hidden = true; });
      row.addEventListener('focus', () => { const r = row.getBoundingClientRect(); showTip(m, { clientX: r.left + r.width / 2, clientY: r.bottom - 10 }); });
      row.addEventListener('blur', () => { tip.hidden = true; });
      return row;
    }));
    footer.hidden = rows.length <= 10;
    more.textContent = expanded ? 'Show fewer markets' : `Show all ${rows.length} markets`;
    more.setAttribute('aria-expanded', String(expanded));
  }
  more.addEventListener('click', () => { expanded = !expanded; draw(); });
  draw();
}

async function loadFomoPerps(refresh) {
  const [{ data: spot, timestamp }, { data: perps }, positions, dayMarkets] = await Promise.all([
    feed('fomo-spot', { window: 'all' }, refresh), feed('fomo-perps', {}, refresh),
    feed('fomo-positions', {}, refresh).then(result => result.data).catch(() => null),
    feed('fomo-perp-day', {}, refresh).then(result => result.data).catch(() => null),
  ]);
  const days = [...new Set([...spot.days, ...perps.days])].sort();
  const tokenRevenue = sumRows(series(spot.series, 'fees_usd', spot.days), spot.days);
  const make = (label, color, values, axis) => ({ label, color, values: align(values, axis, days) });
  const perpVolume = make('Perps', '#639cff', perps.volume_usd, perps.days);
  return { through: days.at(-1), timestamp, render(group) {
    statTiles(group, [
      { label: 'FOMO revenue', value: usd(sum([spot.totals.fees_usd, perps.totals.fees_usd])), detail: 'All time · token trading and perps' },
      { label: 'FOMO perps volume', value: usd(perps.totals.volume_usd), detail: 'All time · notional' },
    ]);
    createChartGroup(group, days, perpVolume.values, [{ wide: true, views: [
      { label: 'Perps volume', title: 'FOMO perps volume', note: 'Notional', series: [perpVolume] },
      { label: 'Perps traders', title: 'FOMO active perps traders', series: [make('Unique traders', '#639cff', perps.wallets, perps.days)], average: true, unit: 'count' },
      { label: 'Revenue', title: 'FOMO revenue', series: [make('Token trading', '#66dfbf', tokenRevenue, spot.days), make('Perps', '#639cff', perps.fees_usd, perps.days)] },
    ] }], refresh);
    if (positions?.markets?.length) shortLongCard(group, positions, dayMarkets?.markets ? dayMarkets : null);
    else group.body.append(element('div', 'card message', 'Short vs long is unavailable right now. Use Refresh to retry.'));
  } };
}

async function loadFomoSpot(refresh) {
  const { data: spot, timestamp } = await feed('fomo-spot', { window: 'all' }, refresh);
  const { days } = spot;
  const volume = series(spot.series, 'volume_usd', days);
  return { through: spot.through, timestamp, render(group) {
    statTiles(group, [
      { label: 'FOMO token trading volume', value: usd(spot.totals.volume_usd), detail: 'All time' },
    ]);
    createChartGroup(group, days, sumRows(volume, days), [
      { wide: true, views: [
        { label: 'Volume', title: 'FOMO token trading volume', note: 'By chain', series: volume },
        { label: 'Volume share', title: 'FOMO token trading volume share', note: 'By chain', series: volume, mode: 'share' },
        { label: 'Active traders', title: 'FOMO active traders', note: 'Token trading', series: [{ label: 'Unique traders', color: '#66dfbf', values: spot.wallets_dedup }], unit: 'count', average: true },
      ] },
      { title: 'Top traded token by day', winner: 'fomo-winners', wide: true },
    ], refresh);
  } };
}

navigate();
