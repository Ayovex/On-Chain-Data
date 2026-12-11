// Claude's charts for the hl.eco section. Only Claude edits this file.
//
// Export a function that takes the dashboard kit and returns the groups (tabs) to show:
//   [[id, title, async load(refresh) => ({ through, timestamp, render(group) { ... } }), sourceUrl]]
// Every id must start with "claude-". The dashboard labels each tab "Claude" automatically.
// The kit has the same helpers the rest of the dashboard uses: feed, createChartGroup, statTiles,
// simpleTable, makeTable, numberCell, venueCell, walletCell, sourceLink, chart, element, buttons, and data.js formatters.

const DAY = 86_400_000;
const STYLE = `
.cl-row { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 330px), 1fr)); }
.cl-card { padding: 14px 16px 14px; display: grid; gap: 9px; align-content: start; }
.cl-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 10px; }
.cl-controls { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }
.cl-big { font-family: var(--mono); font-size: 1.45rem; font-weight: 650; letter-spacing: -.035em; color: var(--accent); font-variant-numeric: tabular-nums; }
.cl-sub { color: var(--muted); font-size: .74rem; font-variant-numeric: tabular-nums; }
.cl-sub b { color: var(--text); font-weight: 600; }
.cl-plot { position: relative; }
.cl-plot canvas { display: block; width: 100%; height: 230px; }
.cl-plot.short canvas { height: 190px; }
.cl-empty { position: absolute; inset: 0; display: grid; place-items: center; color: var(--muted); font-size: .9rem; text-align: center; padding: 12px; }
.cl-legend { display: flex; flex-wrap: wrap; gap: 5px 8px; font-size: .74rem; color: var(--muted); }
.cl-legend span { display: inline-flex; align-items: center; gap: 6px; }
.cl-legend i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
.cl-legend i.line { height: 2px; width: 14px; border-radius: 1px; }
.cl-foot { display: flex; flex-wrap: wrap; gap: 8px 30px; padding-top: 9px; border-top: 1px solid var(--stroke); }
.cl-foot:empty { display: none; }
.cl-foot div { display: grid; gap: 2px; }
.cl-foot span { color: var(--muted); font-size: .68rem; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; }
.cl-foot strong { font-family: var(--mono); font-size: .95rem; font-weight: 650; font-variant-numeric: tabular-nums; }
.cl-foot .accent strong { color: var(--accent); font-size: 1.2rem; }
.cl-note { color: var(--muted); font-size: .72rem; line-height: 1.5; }
.cl-sources { color: var(--muted); font-size: .72rem; }
.cl-sources summary { cursor: pointer; width: fit-content; text-transform: uppercase; letter-spacing: .06em; font-weight: 700; font-size: .64rem; color: #7f948e; }
.cl-sources summary:hover { color: var(--accent); }
.cl-sources[open] .cl-note { margin-top: 6px; max-width: 1100px; }
.cl-note b { color: var(--text); font-weight: 600; }
.cl-alloc { display: flex; height: 16px; border-radius: 8px; overflow: hidden; border: 1px solid var(--stroke); background: var(--inset); }
.cl-alloc i { display: block; height: 100%; min-width: 2px; }
.cl-bars { display: grid; gap: 9px; }
.cl-expand { border: 1px solid var(--stroke); background: var(--inset); color: var(--muted); border-radius: 4px; width: 18px; height: 18px; padding: 0; font-size: .7rem; line-height: 1; display: inline-grid; place-items: center; }
.cl-expand:hover, .cl-expand[aria-expanded='true'] { color: var(--accent); border-color: #2f5f53; }
.cl-children { margin: -2px 0 4px 26px; padding: 8px 0 4px 12px; border-left: 1px solid #2f4c45; gap: 7px; }
.cl-children .cl-bar-top { font-size: .76rem; }
.cl-children .cl-track { height: 6px; }
.cl-children .cl-track i { opacity: .6; }
.cl-subhead { margin-top: 6px; font-size: .66rem; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; color: var(--muted); }
.cl-bar-row { display: grid; gap: 4px; }
.cl-bar-top { display: flex; justify-content: space-between; gap: 10px; font-size: .82rem; font-variant-numeric: tabular-nums; }
.cl-bar-top span:first-child { display: inline-flex; gap: 7px; align-items: center; }
.cl-bar-top i { width: 9px; height: 9px; border-radius: 2px; display: inline-block; }
.cl-bar-top span:last-child { color: var(--muted); }
.cl-track { height: 9px; border-radius: 3px; background: #22302e; overflow: hidden; }
.cl-track i { display: block; height: 100%; border-radius: 3px; opacity: .85; }
.cl-tiles { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 178px), 1fr)); }
.cl-tile { padding: 14px 16px; display: grid; gap: 5px; align-content: start; }
.cl-tile > span:first-child { color: var(--muted); font-size: .66rem; font-weight: 700; text-transform: uppercase; letter-spacing: .07em; }
.cl-tile strong em { font-style: normal; font-size: .62em; font-weight: 600; color: var(--muted); letter-spacing: 0; }
.cl-tile strong { white-space: nowrap; font-family: var(--mono); font-weight: 700; font-size: 1.32rem; letter-spacing: -.03em; font-variant-numeric: tabular-nums; font-weight: 650; }
.cl-tile.accent strong { color: var(--accent); }
.cl-tile.down strong { color: #f98caa; }
.cl-tile small { color: var(--muted); font-family: var(--mono); font-size: .68rem; font-variant-numeric: tabular-nums; }
.cl-kv { display: grid; grid-template-columns: auto auto; justify-content: start; gap: 2px 18px; margin-top: 3px; font-size: .72rem; font-variant-numeric: tabular-nums; }
.cl-kv span { color: var(--muted); }
.cl-kv b { white-space: nowrap; font-family: var(--mono); font-size: .78rem; font-weight: 600; text-align: right; }
.cl-months { display: grid; gap: 6px; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); }
.cl-months button { border: 1px solid var(--stroke); background: var(--inset); color: var(--text); border-radius: 8px; padding: 7px 4px; display: grid; gap: 2px; font-size: .8rem; cursor: pointer; }
.cl-months button small { color: var(--muted); font-size: .72rem; font-variant-numeric: tabular-nums; }
.cl-months button[aria-pressed='true'] { border-color: #4e8c79; background: #1f3a33; color: #c8fceb; }
.cl-pill { display: inline-flex; gap: 6px; align-items: center; width: fit-content; padding: 5px 10px; border-radius: 7px; background: #a3e63512; border: 1px solid #a3e63540; font-size: .74rem; font-variant-numeric: tabular-nums; }
.cl-pill b { color: #c9f27a; font-weight: 650; }
.cl-picks { padding: 0 0 4px; }
.cl-rank th:nth-child(2), .cl-rank td:nth-child(2), .cl-rank th:nth-child(3), .cl-rank td:nth-child(3) { text-align: left; }
.cl-rank td:nth-child(2) { font-family: inherit; }
.cl-pills { display: flex; flex-wrap: wrap; gap: 8px; }
.cl-pill.priority { background: #fbbf2412; border-color: #fbbf2440; }
.cl-pill.priority b { color: #fcd34d; }
.cl-tip { pointer-events: none; z-index: 3; position: absolute; top: 6px; min-width: 210px; max-width: 94%; padding: 10px 12px; border: 1px solid #4b6560; border-radius: 8px; background: #101a19f8; box-shadow: 0 6px 22px #0006; font-size: .78rem; }
.cl-tip strong { display: block; margin-bottom: 6px; }
.cl-tip div { display: grid; grid-template-columns: 9px minmax(0, 1fr) auto; gap: 7px; align-items: center; min-height: 19px; }
.cl-tip div i { width: 8px; height: 8px; border-radius: 2px; }
.cl-tip div b { font-family: var(--mono); font-size: .74rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.cl-tip .total { margin-top: 5px; padding-top: 5px; border-top: 1px solid #4b6560; }
.cl-table { width: 100%; max-width: 620px; border-collapse: collapse; font-size: .88rem; font-variant-numeric: tabular-nums; }
.cl-table th { text-align: right; color: var(--muted); font-weight: 600; font-size: .76rem; padding: 6px 10px; border-bottom: 1px solid var(--stroke); }
.cl-table td { text-align: right; padding: 10px 12px; border-top: 0; border-bottom: 1px solid #22312f; font-family: var(--mono); font-size: .84rem; }
.cl-table td:first-child { width: auto; color: var(--text); font-family: inherit; font-size: .88rem; }
.cl-table th { background: transparent; text-transform: uppercase; letter-spacing: .06em; font-size: .68rem; font-weight: 700; border-top: 0; border-bottom: 1px solid #3a504b; }
.cl-table th:first-child { width: auto; }
.cl-table { min-width: 0; }
.cl-table th:first-child, .cl-table td:first-child { text-align: left; }
.cl-table td i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 8px; }
.cl-pace { max-width: none; margin-top: 8px; font-size: .8rem; }
.cl-pace td { padding: 7px 10px; font-size: .8rem; }
.cl-pace td:first-child { font-size: .82rem; }
.cl-pace-total td { color: var(--accent, #66dfbf); font-weight: 700; border-top: 1px solid #3a504b; }
.cl-table tr.total td { font-weight: 650; border-bottom: 0; }
.cl-section { margin: 16px 0 0; font-size: .74rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
.cl-tip em { display: block; margin-top: 5px; color: var(--muted); font-style: normal; }
.cl-heat { position: relative; display: grid; grid-template-columns: 38px repeat(24, minmax(0, 1fr)); gap: 2px; font-size: .64rem; color: var(--muted); font-variant-numeric: tabular-nums; }
.cl-heat span { display: grid; place-items: center; min-height: 14px; }
.cl-heat i { display: block; height: 26px; border-radius: 3px; cursor: default; }
.cl-heat i:hover { outline: 1px solid #c8fceb; }
.cl-heat .day { justify-content: start; font-weight: 700; letter-spacing: .04em; }
.cl-scale { display: flex; align-items: center; gap: 8px; font-size: .68rem; color: var(--muted); }
.cl-scale b { display: inline-block; width: 160px; height: 8px; border-radius: 4px; }
.cl-sess { width: 100%; max-width: none; }
.cl-sess td:nth-child(2) { text-align: left; color: var(--muted); font-family: inherit; font-size: .76rem; }
.cl-sess th:nth-child(2) { text-align: left; }
.cl-xyz th { cursor: pointer; user-select: none; }
.cl-xyz th[data-sort]::after { content: ' ▾'; color: var(--accent); }
.cl-xyz th[data-sort='asc']::after { content: ' ▴'; }
.cl-xyz td:nth-child(3) { text-align: left; color: var(--muted); font-family: inherit; font-size: .76rem; }
.cl-xyz th:nth-child(3) { text-align: left; }
.cl-xyz { max-width: none; }
.cl-xyz td.up { color: #66dfbf; }
.cl-xyz td.down { color: #f98caa; }
.cl-scroll { max-height: 520px; overflow: auto; }
`;

export default function groups(kit) {
  const { element, buttons, feed, usd, usdFull, count, compactCount, dateLabel, utc, surface } = kit;
  if (!document.getElementById('claude-hl-style')) {
    const style = document.createElement('style');
    style.id = 'claude-hl-style';
    style.textContent = STYLE;
    document.head.append(style);
  }

  // ---------- small formatting helpers ----------
  const hype = value => Number.isFinite(value) ? `${compactCount(value)} HYPE` : '—';
  const hypeFull = value => Number.isFinite(value) ? `${count(value)} HYPE` : '—';
  const pct = (value, digits = 2) => Number.isFinite(value) ? `${(100 * value).toFixed(digits)}%` : '—';
  const signed = (value, format) => Number.isFinite(value) ? `${value > 0 ? '+' : value < 0 ? '−' : ''}${format(Math.abs(value))}` : '—';
  const dayOf = time => new Date(time).toISOString().slice(0, 10);
  const when = time => new Date(time).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', hour12: false }) + ' UTC';
  const press = (group, value) => { for (const button of group.children) button.setAttribute('aria-pressed', String(button.dataset.value === value)); };
  const toggle = (options, active, label, onChange) => {
    const group = buttons(options, active, label, value => { press(group, value); onChange(value); });
    return group;
  };

  function tiles(items) {
    const host = element('div', 'cl-tiles');
    for (const item of items) {
      const tile = element('div', `card cl-tile${item.accent ? ` ${item.accent}` : ''}`);
      // Units ("HYPE", "/ day") render as a small suffix so long figures stay on one line.
      const value = element('strong');
      const match = /^(.*?)\s((?:HYPE)?(?:\s?\/\s?day)?)$/.exec(item.value);
      if (match && match[2].trim()) value.append(match[1], element('em', '', ' ' + match[2].trim()));
      else value.textContent = item.value;
      tile.append(element('span', '', item.label), value);
      if (item.detail) tile.append(element('small', '', item.detail));
      if (item.rows) {
        const kv = element('div', 'cl-kv');
        for (const [label, value] of item.rows) kv.append(element('span', '', label), element('b', '', value));
        tile.append(kv);
      }
      if (item.title) tile.title = item.title;
      host.append(tile);
    }
    return host;
  }

  // Long source and method notes sit behind a one-line toggle to keep the page clean.
  function sources(html) {
    const box = element('details', 'cl-sources');
    const body = element('p', 'cl-note');
    body.innerHTML = html;
    box.append(element('summary', '', 'Sources & method'), body);
    return box;
  }

  function note(html) {
    const p = element('p', 'cl-note');
    p.innerHTML = html;
    return p;
  }

  function barList(rows, total, format) {
    const host = element('div', 'cl-bars');
    for (const row of rows) {
      const share = total > 0 ? row.value / total : 0;
      const item = element('div', 'cl-bar-row');
      const top = element('div', 'cl-bar-top');
      const name = element('span');
      const swatch = element('i');
      swatch.style.background = row.color;
      name.append(swatch, row.label);
      top.append(name, element('span', '', `${format(row.value)} · ${pct(share, 1)}${row.extra ? ` · ${row.extra}` : ''}`));
      const track = element('div', 'cl-track');
      const fill = element('i');
      fill.style.width = `${Math.max(0, Math.min(100, share * 100))}%`;
      fill.style.background = row.color;
      track.append(fill);
      item.append(top, track);
      host.append(item);
      // Rows with children get an arrow that opens their breakdown (shares are of the parent row).
      if (row.children?.length) {
        const arrow = element('button', 'cl-expand', '▸');
        arrow.type = 'button';
        arrow.setAttribute('aria-expanded', 'false');
        arrow.setAttribute('aria-label', `Show the breakdown of ${row.label}`);
        name.prepend(arrow);
        const kids = barList(row.children.map(child => ({ color: row.color, ...child })), row.value, row.childFormat || format);
        kids.classList.add('cl-children');
        if (row.childNote) kids.append(element('p', 'cl-note', row.childNote));
        kids.hidden = true;
        const toggle = () => {
          kids.hidden = !kids.hidden;
          arrow.setAttribute('aria-expanded', String(!kids.hidden));
          arrow.textContent = kids.hidden ? '▸' : '▾';
        };
        arrow.addEventListener('click', toggle);
        name.style.cursor = 'pointer';
        name.addEventListener('click', event => { if (event.target !== arrow) toggle(); });
        host.append(kids);
      }
    }
    return host;
  }

  // ---------- one canvas chart that handles every view these tabs need ----------
  // opts.rows: [{ date, ...values }] sorted by date (or opts.categories: rows with their own label, no time buckets)
  // opts.series: [{ key, label, color, line?, signColors? }]; opts.value(row, key, unit) reads a value
  // opts.units: { key: label } toggle (HYPE / USD); opts.format(value, unit, full) formats
  // opts.agg: 'sum' (flows) or 'last' (levels); opts.modes: subset of stacked/share/cumulative; opts.shape 'bars'|'lines'
  function flexChart(opts) {
    const card = element('section', 'card cl-card');
    const head = element('div', 'cl-head');
    const headText = element('div');
    const title = element('h3', '', opts.title);
    const sub = element('p', 'card-note', opts.note || '');
    headText.append(title, sub);
    const controls = element('div', 'cl-controls');
    head.append(headText, controls);
    const summary = element('div', 'cl-sub');
    const legend = element('div', 'cl-legend');
    const plot = element('div', `cl-plot${opts.short ? ' short' : ''}`);
    const canvas = element('canvas');
    const empty = element('div', 'cl-empty');
    empty.hidden = true;
    const tip = element('div', 'cl-tip');
    tip.hidden = true;
    plot.append(canvas, empty, tip);
    const foot = element('div', 'cl-foot');
    const extra = element('div');
    card.append(head, summary, legend, plot, foot, extra);
    if (opts.wide !== false) card.classList.add('wide');

    const state = {
      unit: opts.units ? Object.keys(opts.units)[0] : null,
      grain: opts.categories ? null : opts.defaultGrain || 'daily',
      mode: opts.modes ? opts.defaultMode || opts.modes[0] : 'stacked',
      range: opts.ranges ? opts.defaultRange || 'all' : 'all',
      shape: opts.shape || 'bars',
    };
    if (opts.units) controls.append(toggle(opts.units, state.unit, 'Unit', value => { state.unit = value; draw(); }));
    if (opts.modes) {
      const names = { stacked: 'Stacked', share: 'Share %', cumulative: 'Cumulative' };
      controls.append(toggle(Object.fromEntries(opts.modes.map(mode => [mode, names[mode]])), state.mode, 'Mode', value => { state.mode = value; draw(); }));
    }
    if (opts.shapeToggle) controls.append(toggle({ bars: 'Bars', lines: 'Line' }, state.shape, 'Chart style', value => { state.shape = value; draw(); }));

    // Time charts use the dashboard's own range bar: Daily/Weekly/Monthly, date presets,
    // and a draggable window over an overview of the whole history.
    let ready = false;
    let disposeRange = () => {};
    const valueOfFirstUnit = (row, key) => opts.value ? opts.value(row, key, opts.units ? Object.keys(opts.units)[0] : null) : row[key];
    const days = opts.categories ? [] : [...new Set(opts.rows.map(row => row.date))];
    if (!opts.categories) {
      const lineKeys = new Set(opts.series.filter(s => s.line).map(s => s.key));
      const perDay = new Map();
      for (const row of opts.rows) {
        let v = 0;
        for (const s of opts.series) {
          if (lineKeys.has(s.key)) continue;
          const value = valueOfFirstUnit(row, s.key);
          if (Number.isFinite(value)) v += opts.signed ? Math.abs(value) : value;
        }
        perDay.set(row.date, opts.agg === 'last' ? v : (perDay.get(row.date) ?? 0) + v);
      }
      const overview = days.map(day => perDay.get(day) ?? 0);
      const range = kit.rangeControls(days, overview, (start, end, grain) => {
        state.start = start;
        state.end = end;
        state.grain = grain;
        state.range = start === 0 && end === days.length - 1 ? 'all' : `${dateLabel(days[start], true)} – ${dateLabel(days[end], true)}`;
        if (ready) draw();
      }, opts.defaultRange || 'all');
      range.host.classList.add('cl-range');
      disposeRange = range.dispose;
      const [first, last] = kit.windowIndexes(days, opts.defaultRange || 'all');
      state.start = Math.max(0, first);
      state.end = last;
      state.range = opts.defaultRange && opts.defaultRange !== 'all' ? 'window' : 'all';
      if (state.range !== 'all') state.range = `${dateLabel(days[state.start], true)} – ${dateLabel(days[state.end], true)}`;
      const granButtons = range.host.querySelector('.range-buttons').firstElementChild;
      if (opts.grains === false) granButtons.hidden = true;
      else if (state.grain !== 'daily') granButtons.querySelector(`[data-value="${state.grain}"]`)?.click();
      else state.grain = 'daily';
      head.after(range.host);
    }

    let model = null;
    let hover = -1;
    const unitKeys = opts.units ? Object.keys(opts.units) : [null];
    const hidden = new Set();
    const shown = s => !hidden.has(s.key);
    const valueOf = (row, key, unit) => opts.value ? opts.value(row, key, unit) : row[key];
    const formatIn = (value, unit, full = false) => opts.format ? opts.format(value, unit, full) : (full ? usdFull(value) : usd(value));
    const format = (value, full = false) => formatIn(value, state.unit, full);
    // The tooltip shows the unit picked with the HYPE / USD switch; opts.dualTooltip adds the other unit beside it.
    const otherUnit = () => opts.dualTooltip && unitKeys.length > 1 ? unitKeys.find(unit => unit !== state.unit) : null;

    function bucketKey(date) {
      if (state.grain === 'monthly') return date.slice(0, 7);
      if (state.grain === 'weekly') {
        const time = utc(date);
        return dayOf(time - ((new Date(time).getUTCDay() + 6) % 7) * DAY);
      }
      return date;
    }

    function build() {
      let rows = opts.rows;
      if (!opts.categories && days.length) {
        const from = days[state.start];
        const to = days[state.end];
        rows = rows.filter(row => row.date >= from && row.date <= to);
      }
      if (!opts.categories && state.grain === 'daily' && opts.dailyFrom) rows = rows.filter(row => row.date >= opts.dailyFrom);
      const buckets = [];
      for (const row of rows) {
        const key = opts.categories ? row.id ?? row.label : bucketKey(row.date);
        let bucket = buckets.at(-1);
        if (!bucket || bucket.key !== key) {
          bucket = { key, first: row.date, last: row.date, rows: [], label: row.label };
          buckets.push(bucket);
        }
        bucket.last = row.date;
        bucket.rows.push(row);
      }
      const stackKeys = opts.series.filter(s => !s.line && shown(s)).map(s => s.key);
      // Values in every unit, so the tooltip can show HYPE and USD side by side.
      const byUnit = buckets.map(() => ({}));
      for (const unit of unitKeys) {
        const running = {};
        buckets.forEach((bucket, b) => {
          const values = {};
          for (const s of opts.series) {
            if (!shown(s)) { values[s.key] = null; continue; }
            let value = null;
            for (const row of bucket.rows) {
              const v = valueOf(row, s.key, unit);
              if (!Number.isFinite(v)) continue;
              value = (s.agg ?? opts.agg) === 'last' ? v : (value ?? 0) + v;
            }
            if (state.mode === 'cumulative' && !s.line) {
              if (Number.isFinite(value)) running[s.key] = (running[s.key] ?? 0) + value;
              value = running[s.key] ?? null;
            }
            values[s.key] = value;
          }
          byUnit[b][unit] = { values, total: stackKeys.reduce((sum, key) => sum + (values[key] ?? 0), 0) };
        });
      }
      buckets.forEach((bucket, b) => {
        const own = byUnit[b][state.unit];
        bucket.values = { ...own.values };
        bucket.raw = { ...own.values };
        bucket.total = own.total;
        const alt = otherUnit();
        if (alt) { bucket.alt = byUnit[b][alt].values; bucket.altTotal = byUnit[b][alt].total; }
        bucket.flags = bucket.rows.map(row => opts.flag?.(row)).filter(Boolean);
        if (state.mode === 'share') {
          for (const key of stackKeys) bucket.values[key] = bucket.total ? 100 * (bucket.values[key] ?? 0) / bucket.total : null;
        }
      });
      return { buckets, stackKeys };
    }

    // Legend items are filters, like the rest of the dashboard: the first click shows only that series,
    // further clicks add or remove series, and All brings every series back.
    function drawLegend() {
      const items = [];
      if (opts.series.length > 1) {
        const all = element('button', 'legend-item legend-all', 'All');
        all.type = 'button';
        all.setAttribute('aria-pressed', String(hidden.size === 0));
        all.addEventListener('click', () => { hidden.clear(); draw(); });
        items.push(all);
      }
      for (const s of opts.series) {
        const item = element('button', s.line ? 'legend-item legend-line' : 'legend-item');
        item.type = 'button';
        const swatch = element('i');
        swatch.style.background = s.color;
        item.append(swatch, s.label);
        item.setAttribute('aria-pressed', String(shown(s)));
        item.title = 'Click to filter the chart to this series';
        item.addEventListener('click', () => {
          if (opts.series.length === 1) return;
          if (hidden.size === 0) opts.series.forEach(other => { if (other.key !== s.key) hidden.add(other.key); });
          else if (hidden.has(s.key)) hidden.delete(s.key);
          else hidden.add(s.key);
          if (hidden.size === opts.series.length) hidden.clear();
          draw();
        });
        items.push(item);
      }
      legend.replaceChildren(...items);
    }

    function draw() {
      model = build();
      hover = -1;
      tip.hidden = true;
      const { buckets } = model;
      drawLegend();
      empty.hidden = buckets.length > 0;
      empty.textContent = 'No data in this range.';
      const visible = opts.series.filter(shown).map(s => s.key);
      opts.onDraw?.({ buckets, state, summary, foot, extra, format, formatIn, visible });
      paint();
    }

    function paint() {
      const context = surface(canvas);
      if (!context || !model) return;
      const { ctx, width, height } = context;
      const { buckets } = model;
      if (!buckets.length) return;
      const share = state.mode === 'share';
      const lines = state.shape === 'lines';
      let max = 0;
      let min = 0;
      for (const bucket of buckets) {
        let pos = 0;
        let neg = 0;
        for (const s of opts.series) {
          const v = bucket.values[s.key];
          if (!Number.isFinite(v)) continue;
          if (s.line || lines || opts.overlap) { max = Math.max(max, v); min = Math.min(min, v); continue; }
          if (v >= 0) pos += v; else neg += v;
        }
        max = Math.max(max, pos);
        min = Math.min(min, neg);
      }
      if (share) { max = 100; min = 0; }
      if (opts.zeroBased === false && lines) {
        const values = buckets.flatMap(bucket => opts.series.map(s => bucket.values[s.key])).filter(Number.isFinite);
        min = Math.min(...values);
        max = Math.max(...values);
        const pad = (max - min) * 0.08 || Math.abs(max) * 0.01 || 1;
        min -= pad;
        max += pad;
      }
      const span = Math.max(max - min, 1e-9);
      const magnitude = 10 ** Math.floor(Math.log10(span / 4));
      const step = [1, 2, 2.5, 5, 10].map(f => f * magnitude).find(s => s * 4 >= span) || span / 4;
      const top = Math.ceil(max / step) * step || step;
      const bottomValue = Math.floor(min / step) * step;
      const left = width < 480 ? 58 : 72;
      const right = width - 10;
      const plotTop = 10;
      const plotBottom = height - 28;
      const y = v => plotBottom - (v - bottomValue) / (top - bottomValue) * (plotBottom - plotTop);
      const stride = (right - left) / buckets.length;
      const x = i => left + (i + 0.5) * stride;
      model.geometry = { left, stride };
      ctx.font = '12px system-ui';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let v = bottomValue; v <= top + step / 2; v += step) {
        ctx.fillStyle = '#96a8a4';
        ctx.fillText(share ? `${Math.round(v)}%` : format(v), left - 8, y(v));
        ctx.strokeStyle = Math.abs(v) < step / 1e6 ? '#4a605c' : '#293a39';
        ctx.beginPath();
        ctx.moveTo(left, y(v));
        ctx.lineTo(right, y(v));
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = '#96a8a4';
      const ticks = Math.max(1, Math.min(buckets.length, Math.floor((right - left) / 86)));
      for (let j = 0; j < ticks; j++) {
        const i = ticks === 1 ? 0 : Math.round(j * (buckets.length - 1) / (ticks - 1));
        const text = opts.categories ? buckets[i].label : tickLabel(buckets[i]);
        ctx.fillText(text, Math.min(right - 30, Math.max(left + 30, x(i))), plotBottom + 15);
      }
      const barWidth = Math.max(1, Math.min(38, stride * 0.78));
      for (let i = 0; i < buckets.length; i++) {
        const bucket = buckets[i];
        ctx.globalAlpha = hover >= 0 && hover !== i ? 0.45 : (bucket.flags.length && opts.dimFlagged ? 0.6 : 1);
        if (!lines) {
          let pos = 0;
          let neg = 0;
          const order = opts.overlap ? [...opts.series].sort((a, b) => (bucket.values[b.key] ?? 0) - (bucket.values[a.key] ?? 0)) : opts.series;
          for (const s of order) {
            if (s.line) continue;
            const v = bucket.values[s.key];
            if (!Number.isFinite(v) || v === 0) continue;
            const from = opts.overlap ? 0 : v > 0 ? pos : neg;
            const to = from + v;
            ctx.fillStyle = s.signColors ? (v >= 0 ? s.signColors[0] : s.signColors[1]) : s.color;
            ctx.fillRect(x(i) - barWidth / 2, Math.min(y(from), y(to)), barWidth, Math.max(1, Math.abs(y(from) - y(to))));
            if (!opts.overlap) { if (v > 0) pos = to; else neg = to; }
          }
        }
      }
      ctx.globalAlpha = 1;
      for (const s of opts.series) {
        if (!s.line && !lines) continue;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.line ? 2.2 : 1.9;
        ctx.beginPath();
        let started = false;
        buckets.forEach((bucket, i) => {
          const v = bucket.values[s.key];
          if (!Number.isFinite(v)) { started = false; return; }
          if (started) ctx.lineTo(x(i), y(v)); else ctx.moveTo(x(i), y(v));
          started = true;
        });
        ctx.stroke();
      }
      if (hover >= 0) {
        ctx.strokeStyle = '#e0f4eb88';
        ctx.beginPath();
        ctx.moveTo(x(hover), plotTop);
        ctx.lineTo(x(hover), plotBottom);
        ctx.stroke();
      }
    }

    function tickLabel(bucket) {
      if (state.grain === 'monthly') return new Date(utc(`${bucket.key}-01`)).toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
      const multiYear = model.buckets[0].first.slice(0, 4) !== model.buckets.at(-1).first.slice(0, 4);
      return multiYear ? new Date(utc(bucket.first)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit', timeZone: 'UTC' }) : dateLabel(bucket.first);
    }

    function periodLabel(bucket) {
      if (opts.categories) return bucket.label;
      if (state.grain === 'monthly') return new Date(utc(`${bucket.key}-01`)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      if (state.grain === 'weekly') return `Week of ${dateLabel(bucket.key, true)}`;
      return dateLabel(bucket.first, true);
    }

    function show(index) {
      if (!model?.geometry || !model.buckets.length) return;
      hover = Math.max(0, Math.min(model.buckets.length - 1, index));
      const bucket = model.buckets[hover];
      tip.replaceChildren(element('strong', '', `${periodLabel(bucket)}${state.mode === 'cumulative' ? ' · cumulative' : ''}`));
      const rows = opts.series.map(s => ({ s, v: bucket.values[s.key], raw: bucket.raw[s.key] })).filter(r => Number.isFinite(r.v));
      if (!opts.keepOrder) rows.sort((a, b) => Math.abs(b.raw ?? 0) - Math.abs(a.raw ?? 0));
      for (const { s, v, raw } of rows) {
        const line = element('div');
        const swatch = element('i');
        swatch.style.background = s.signColors ? (v >= 0 ? s.signColors[0] : s.signColors[1]) : s.color;
        const alt = otherUnit() && Number.isFinite(bucket.alt?.[s.key]) ? ` · ${opts.signed ? signed(bucket.alt[s.key], a => formatIn(a, otherUnit(), true)) : formatIn(bucket.alt[s.key], otherUnit(), true)}` : '';
        const text = (state.mode === 'share' ? `${v.toFixed(1)}% · ${format(raw)}` : (opts.signed ? signed(v, a => format(a, true)) : format(v, true))) + alt;
        line.append(swatch, element('span', '', s.label), element('b', '', text));
        tip.append(line);
      }
      const stack = opts.series.filter(s => !s.line && shown(s));
      if (stack.length > 1 && opts.total !== false) {
        const line = element('div', 'total');
        const altTotal = otherUnit() && Number.isFinite(bucket.altTotal) ? ` · ${opts.signed ? signed(bucket.altTotal, a => formatIn(a, otherUnit(), true)) : formatIn(bucket.altTotal, otherUnit(), true)}` : '';
        line.append(element('i'), element('span', '', opts.totalLabel || 'Total'), element('b', '', (opts.signed ? signed(bucket.total, a => format(a, true)) : format(bucket.total, true)) + altTotal));
        tip.append(line);
      }
      const extraLines = opts.tipExtra?.(bucket, state) || [];
      for (const text of extraLines) tip.append(element('em', '', text));
      tip.hidden = false;
      const anchor = model.geometry.left + (hover + 0.5) * model.geometry.stride;
      const room = plot.clientWidth;
      const leftPos = anchor + 14 + tip.offsetWidth <= room - 4 ? anchor + 14 : anchor - 14 - tip.offsetWidth;
      tip.style.left = `${Math.max(4, Math.min(room - tip.offsetWidth - 4, leftPos))}px`;
      opts.onHover?.(bucket, state);
      paint();
    }

    function hide() {
      hover = -1;
      tip.hidden = true;
      opts.onHover?.(null, state);
      paint();
    }

    const pick = event => {
      if (!model?.geometry) return;
      const index = Math.floor((event.clientX - canvas.getBoundingClientRect().left - model.geometry.left) / model.geometry.stride);
      if (index !== hover) show(index);
    };
    canvas.addEventListener('pointermove', pick);
    canvas.addEventListener('pointerleave', hide);
    canvas.addEventListener('click', () => { if (hover >= 0) opts.onClick?.(model.buckets[hover]); });
    const observer = new ResizeObserver(() => paint());
    observer.observe(canvas);
    ready = true;
    return { card, draw, state, dispose: () => { observer.disconnect(); disposeRange(); }, get model() { return model; } };
  }

  // ======================= 1. Team unlocks (Qwantify, as hl.eco) =======================
  async function loadTeamUnlocks(refresh) {
    const { data, timestamp } = await feed('claude-team-unlocks', {}, refresh);
    return { through: null, timestamp, render(group) {
      const { months, price } = data;
      const sumOf = key => months.reduce((sum, m) => sum + m[key], 0);
      const all = { id: 'all', label: 'All months', distributed: sumOf('distributed'), sentOut: sumOf('sentOut'), sentOutUsd: sumOf('sentOutUsd'),
        sold: sumOf('sold'), soldUsd: sumOf('soldUsd'), heldSpot: sumOf('heldSpot'), heldStaked: sumOf('heldStaked'), heldTotal: sumOf('heldTotal'),
        walletCount: sumOf('walletCount'), emptyWallets: sumOf('emptyWallets') };
      let selected = 'all';
      const tileHost = element('div');
      const picker = element('div', 'cl-months');
      const shortLabel = label => { const [m, y] = label.split(' '); return `${m.slice(0, 3)} '${y.slice(2)}`; };
      const pickButtons = [];
      for (const scope of [all, ...months]) {
        const button = element('button');
        button.type = 'button';
        button.dataset.value = scope.id;
        button.append(element('span', '', scope.id === 'all' ? 'All months' : shortLabel(scope.label)), element('small', '', hype(scope.distributed)), element('small', '', usd(scope.distributed * price)));
        button.title = `${hypeFull(scope.distributed)} · ${usdFull(scope.distributed * price)} at today's price`;
        button.addEventListener('click', () => select(scope.id));
        pickButtons.push(button);
        picker.append(button);
      }
      function select(id) {
        selected = id;
        pickButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.value === id)));
        const s = id === 'all' ? all : months.find(m => m.id === id);
        const retained = s.distributed ? s.heldTotal / s.distributed : 0;
        tileHost.replaceChildren(tiles([
          { label: `Distributed · ${s.label}`, value: hypeFull(s.distributed), detail: `${usd(s.distributed * price)} at today's price` },
          { label: 'Still in the wallets', value: pct(retained, 1), detail: `${hypeFull(s.heldTotal)} · ${usd(s.heldTotal * price)}`, accent: 'accent' },
          { label: 'Of that, staked', value: pct(s.heldTotal ? s.heldStaked / s.heldTotal : 0, 1), detail: `${hypeFull(s.heldStaked)} · ${usd(s.heldStaked * price)}` },
          { label: 'Sent out', value: hypeFull(s.sentOut), detail: `${usd(s.sentOutUsd)} when sent · ${usd(s.sentOut * price)} today` },
          { label: 'Inferred sold', value: pct(s.distributed ? s.sold / s.distributed : 0, 1), detail: `${hypeFull(s.sold)} · ${usd(s.soldUsd)} when sold`, accent: 'down' },
          { label: 'Recipient wallets', value: count(s.walletCount), detail: `${s.emptyWallets} now hold nothing` },
        ]));
      }
      const intro = element('section', 'card cl-card');
      intro.append(picker, tileHost, sources(`Team HYPE paid out of the HyperLabs wallet each month, traced to what is still held, staked, sent on, or sold. Data: <b>Qwantify</b> team-wallet tracker (the source hl.eco shows). HYPE at <b>${usdFull(price)}</b> (Hyperliquid mid). “When sent / when sold” USD is Qwantify's value at the time of each flow; held and “today” USD use the live price.`));
      group.body.append(intro);
      select('all');

      const series = [
        { key: 'held', label: 'Still held', color: '#66dfbf' },
        { key: 'sent', label: 'Sent out', color: '#96b2c4' },
        { key: 'sold', label: 'Sold · inferred', color: '#e0655f' },
      ];
      const chart = flexChart({
        title: 'Month by month', note: 'Click a month to focus the tiles.',
        categories: true, dualTooltip: true, rows: months.map(m => ({ ...m, date: m.startAt.slice(0, 10), label: shortLabel(m.label) })), series,
        modes: ['stacked', 'share', 'cumulative'], units: { hype: 'HYPE', usd: 'USD' }, keepOrder: true,
        value(row, key, unit) {
          if (unit === 'hype') return { held: row.heldTotal, sent: row.sentOut, sold: row.sold }[key];
          return { held: row.heldTotal * price, sent: row.sentOutUsd, sold: row.soldUsd }[key];
        },
        format: (value, unit, full) => unit === 'hype' ? (full ? hypeFull(value) : compactCount(value)) : (full ? usdFull(value) : usd(value)),
        tipExtra(bucket, state) {
          const m = bucket.rows[0];
          const lines = [`Distributed ${hypeFull(m.distributed)} to ${m.walletCount} wallets (${m.startAt.slice(0, 10)} → ${m.endAt.slice(0, 10)})`];
          if (state.unit === 'usd') lines.push('Held at today\'s price; sent and sold at the time they happened.');
          return lines;
        },
        onClick: bucket => select(bucket.rows[0].id),
        onDraw({ buckets, summary, state }) {
          summary.textContent = '';
          if (state.mode === 'cumulative') return;
          const t = unit => months.reduce((sum, m) => sum + (unit === 'hype' ? m.heldTotal + m.sentOut + m.sold : m.heldTotal * price + m.sentOutUsd + m.soldUsd), 0);
          summary.innerHTML = `All months: <b>${hypeFull(t('hype'))}</b> · <b>${usd(t('usd'))}</b>`;
        },
      });
      group.body.append(chart.card);
      chart.draw();
      group.body.append(sources('Sent out is gross of transfers between team wallets, so part of it stays inside the team. Sold is what the flows imply is gone, not an observed sell order. Source: <a href="https://www.qwantify.io/app/team-wallets" target="_blank" rel="noreferrer">qwantify.io/team-wallets</a>.'));
      group.disposers.push(() => chart.dispose());
    } };
  }

  // ======================= 2. HYPE burns detail + AF + buybacks =======================
  async function loadBurns(refresh) {
    const [{ data: s, timestamp }, { data: b }, rev, evm] = await Promise.all([feed('claude-supply', {}, refresh), feed('claude-buybacks', {}, refresh),
      feed('claude-revenue', {}, refresh).catch(() => null), feed('claude-evm-burns', {}, refresh).catch(() => null)]);
    return { through: null, timestamp, render(group) {
      const price = s.price;
      const totalBurnt = s.burns.af + s.burns.hypercore + (s.burns.evm ?? 0) + s.burns.nullDead;
      const share = value => pct(value / totalBurnt, 1);
      // HyperCore burns by source. Hyperliquid publishes only the total (1B − total supply); DefiLlama has the
      // priority-fee and spot-auction burns in USD per day, turned into HYPE at each day's close. The rest is "other".
      const burntHypeOf = key => (rev?.data?.days ?? []).reduce((sum, row) => {
        const close = s.prices[row.date]?.close;
        return sum + (row[key] > 0 && close ? row[key] / close : 0);
      }, 0);
      // USD as paid: DefiLlama's own daily USD figures summed (what hl.eco shows), not HYPE × today's price.
      const paidUsdOf = key => (rev?.data?.days ?? []).reduce((sum, row) => sum + (row[key] > 0 ? row[key] : 0), 0);
      const coreParts = rev ? [
        { label: 'Spot deployment auctions', value: burntHypeOf('spotAuction'), paid: paidUsdOf('spotAuction') },
        { label: 'Order priority fees', value: burntHypeOf('priority'), paid: paidUsdOf('priority') },
        { label: 'Gossip priority fees', value: burntHypeOf('gossip'), paid: paidUsdOf('gossip') },
      ] : [];
      const coreKnown = coreParts.reduce((sum, part) => sum + part.value, 0);
      if (coreParts.length) coreParts.push({ label: 'Other (spot fees, etc.)', value: Math.max(0, s.burns.hypercore - coreKnown) });
      const top = element('div', 'cl-row');
      const left = element('section', 'card cl-card');
      left.append(element('h3', '', 'Supply & burns'));
      left.append(tiles([
        { label: 'Formally burnt', value: hypeFull(totalBurnt), accent: 'accent', rows: [
          ['USD value', `${usd(totalBurnt * price)} at ${usdFull(price)}`],
          ['% of total supply', pct(totalBurnt / s.totalSupply)],
          ['% of circulating (all burns)', pct(totalBurnt / s.circulating)],
        ] },
        { label: 'Circulating', value: hypeFull(s.circulating), rows: [['% of total supply', pct(s.circulating / s.totalSupply, 1)], ['Total supply', hypeFull(s.totalSupply)]] },
      ]));
      const alloc = [
        { label: 'Circulating', value: s.circulating, color: '#66dfbf' },
        { label: 'Core contributors (HyperLabs)', value: s.hyperLabs, color: '#639cff' },
        { label: 'Assistance Fund (burnt)', value: s.burns.af, color: '#ffb454' },
        { label: 'Null + dead (burnt)', value: s.burns.nullDead, color: '#7d8b88' },
        { label: 'Future emissions', value: s.futureEmissions, color: '#5a6b68' },
      ];
      const bar = element('div', 'cl-alloc');
      for (const part of alloc) {
        const piece = element('i');
        piece.style.width = `${100 * part.value / s.totalSupply}%`;
        piece.style.background = part.color;
        piece.title = `${part.label} · ${hypeFull(part.value)} · ${pct(part.value / s.totalSupply)}`;
        bar.append(piece);
      }
      const allocLegend = element('div', 'cl-legend');
      for (const part of alloc) {
        const item = element('span');
        const swatch = element('i');
        swatch.style.background = part.color;
        item.append(swatch, `${part.label} · ${pct(part.value / s.totalSupply)} · ${compactCount(part.value)}`);
        allocLegend.append(item);
      }
      left.append(element('strong', '', `Total supply allocation · ${hypeFull(s.totalSupply)}`), bar, allocLegend);

      const right = element('section', 'card cl-card');
      right.append(element('h3', '', `Of the ${hypeFull(totalBurnt)} formally burnt`));
      // Assistance Fund: HYPE it held when buybacks began, then what it bought each year (buyback history; adds up exactly).
      const boughtByYear = {};
      for (const row of b.days) boughtByYear[row.date.slice(0, 4)] = (boughtByYear[row.date.slice(0, 4)] ?? 0) + row.hype;
      const boughtTotal = Object.values(boughtByYear).reduce((sum, v) => sum + v, 0);
      const afParts = [
        { label: `Held when buybacks began (${dateLabel(b.days[0].date, true)})`, value: s.burns.af - boughtTotal },
        ...Object.entries(boughtByYear).sort().map(([year, value]) => ({ label: `Bought back in ${year}${year === dayOf(Date.now()).slice(0, 4) ? ' (so far)' : ''}`, value })),
      ];
      // HyperEVM gas: DefiLlama's base / priority split (from Aug 26, 2026; one combined figure before), in HYPE at each
      // day's close, scaled to hypeburn's exact total so the parts add up to it.
      const evmDays = evm?.data?.days ?? [];
      const evmHype = key => evmDays.reduce((sum, row) => { const close = s.prices[row.date]?.close; return sum + (row[key] > 0 && close ? row[key] / close : 0); }, 0);
      const evmRaw = { unsplit: evmHype('unsplit'), base: evmHype('base'), priority: evmHype('priority') };
      const evmSum = evmRaw.unsplit + evmRaw.base + evmRaw.priority;
      const splitFrom = evmDays.find(row => row.base > 0 || row.priority > 0)?.date;
      const evmScale = s.burns.evm && evmSum ? s.burns.evm / evmSum : 0;
      const evmParts = evmScale ? [
        { label: `Base fees (since ${dateLabel(splitFrom, true)})`, value: evmRaw.base * evmScale },
        { label: `Priority fees (since ${dateLabel(splitFrom, true)})`, value: evmRaw.priority * evmScale },
        { label: `Before ${dateLabel(splitFrom, true)} (not split)`, value: evmRaw.unsplit * evmScale },
      ] : [];
      const nullParts = [
        { label: 'Zero address 0x0000…0000', value: s.nonCirculating['0x0000000000000000000000000000000000000000'] ?? 0 },
        { label: 'Dead address 0x…dead', value: s.nonCirculating['0x000000000000000000000000000000000000dead'] ?? 0 },
      ];
      const withUsd = parts => parts.map(part => ({ ...part, extra: part.paid ? `${usd(part.paid)} when paid · ${usd(part.value * price)} now` : usd(part.value * price) }));
      right.append(barList([
        { label: 'Assistance Fund', value: s.burns.af, color: '#ffb454', extra: usd(s.burns.af * price), children: withUsd(afParts) },
        { label: 'HyperCore protocol burns', value: s.burns.hypercore, color: '#fb923c', extra: usd(s.burns.hypercore * price),
          children: withUsd(coreParts), childFormat: v => `~${hypeFull(v)}`, childNote: 'Split estimated from DefiLlama (priority fees tracked from Apr 13, 2026). Total exact. "When paid" = USD at the time of each burn; "now" = HYPE × today\'s price.' },
        { label: 'HyperEVM gas burns', value: s.burns.evm ?? 0, color: '#6fc4ff', extra: s.burns.evm == null ? 'unavailable' : usd(s.burns.evm * price),
          children: withUsd(evmParts), childFormat: v => `~${hypeFull(v)}`, childNote: 'Split estimated from DefiLlama, scaled to the exact hypeburn.fun total.' },
        { label: 'Null + dead addresses', value: s.burns.nullDead, color: '#7d8b88', extra: usd(s.burns.nullDead * price), children: withUsd(nullParts) },
      ].map(row => ({ ...row, extra: `${row.extra} · ${pct(row.value / s.circulating)} of circulating` })), totalBurnt, hypeFull));
      // Burn pace: HYPE removed over recent windows, by source.
      // AF: buyback history (complete UTC days). HyperCore: exact drop in total supply between snapshots n days apart.
      // HyperEVM: DefiLlama USD / each day's close (estimate, marked ~).
      const hist = s.supplyHistory;
      const coreOver = n => hist.length > n ? hist.at(-1 - n).totalSupply - hist.at(-1).totalSupply : null;
      const doneDays = (b.days ?? []).filter(row => !row.partial);
      const afOver = n => doneDays.slice(-n).reduce((sum, row) => sum + (row.hype || 0), 0);
      const revDays = rev?.data?.days ?? [];
      const evmOver = n => revDays.slice(-n).reduce((sum, row) => {
        const close = s.prices[row.date]?.close;
        return sum + (row.hyperevmGas > 0 && close ? row.hyperevmGas / close : 0);
      }, 0);
      const windows = [7, 30, 90];
      const paceRows = [
        ['Assistance Fund buybacks', '#ffb454', afOver, ''],
        ['HyperCore protocol burns', '#fb923c', coreOver, ''],
        ['HyperEVM gas burns', '#6fc4ff', evmOver, '~'],
      ];
      const totals = windows.map(n => paceRows.reduce((sum, [, , fn]) => sum + (fn(n) ?? 0), 0));
      const pace = element('table', 'cl-table cl-pace');
      const head = element('tr');
      for (const text of ['Burn pace', 'Last 7d', 'Last 30d', 'Last 90d', 'Per day (30d)']) head.append(element('th', '', text));
      pace.append(head);
      const short = v => v == null ? '—' : compactCount(v);
      for (const [label, color, fn, mark] of paceRows) {
        const tr = element('tr');
        const name = element('td');
        const swatch = element('i');
        swatch.style.background = color;
        name.append(swatch, label);
        tr.append(name, ...windows.map(n => element('td', '', mark + short(fn(n)))), element('td', '', mark + short(fn(30) / 30)));
        pace.append(tr);
      }
      const totalRow = element('tr', 'cl-pace-total');
      totalRow.append(element('td', '', 'Total HYPE removed'), ...totals.map(v => element('td', '', short(v))), element('td', '', short(totals[1] / 30)));
      const usdRow = element('tr');
      usdRow.append(element('td', '', 'USD at today\'s price'), ...totals.map(v => element('td', '', usd(v * price))), element('td', '', usd(totals[1] / 30 * price)));
      const rateRow = element('tr');
      rateRow.append(element('td', '', 'Annualized · % of circulating'), ...windows.map((n, i) => element('td', '', pct(totals[i] / n * 365 / s.circulating, 2))), element('td', '', ''));
      pace.append(totalRow, usdRow, rateRow);
      right.append(element('p', 'cl-subhead', 'Burn pace · HYPE taken out of circulation'), pace);
      right.append(element('p', 'cl-note', `Windows end on the last complete UTC day (${dateLabel(doneDays.at(-1)?.date, true)}), so today's buybacks are left out. The buyback chart's "last 7d" includes today, so it can differ. HyperCore = exact drop in total supply between daily snapshots; ~ = HyperEVM estimated from DefiLlama USD at each day's close.`));
      // Left box: staking, and new HYPE from staking rewards against HYPE removed (same windows as the burn pace).
      left.append(tiles([
        { label: 'Staked', value: hypeFull(s.staked), rows: [['% of total supply', pct(s.staked / s.totalSupply, 1)], ['Circulating staked', hypeFull(s.circulatingStaked)], ['HyperLabs staked', hypeFull(s.labsStaked)]] },
        { label: 'Staking rewards', value: `${count(Math.round(s.issuancePerDay))} HYPE / day`, rows: [['Reward rate (APR)', pct(s.rewardRate, 2)], ['Per year', hypeFull(s.issuancePerDay * 365)], ['USD / day', usd(s.issuancePerDay * price)]] },
      ]));
      const issued = (s.issuance ?? []).filter(row => row.date <= (doneDays.at(-1)?.date ?? '9999'));
      const issuedOver = n => issued.slice(-n).reduce((sum, row) => sum + (row.hype || 0), 0);
      const net = element('table', 'cl-table cl-pace');
      const netHead = element('tr');
      for (const text of ['Burns vs rewards', 'Last 7d', 'Last 30d', 'Last 90d']) netHead.append(element('th', '', text));
      net.append(netHead);
      const netRows = [
        ['New HYPE · staking rewards', '#639cff', windows.map(n => issuedOver(n))],
        ['HYPE removed · burns + buybacks', '#ffb454', totals],
      ];
      for (const [label, color, values] of netRows) {
        const tr = element('tr');
        const name = element('td');
        const swatch = element('i');
        swatch.style.background = color;
        name.append(swatch, label);
        tr.append(name, ...values.map(v => element('td', '', short(v))));
        net.append(tr);
      }
      const netTotal = element('tr', 'cl-pace-total');
      netTotal.append(element('td', '', 'Net (removed − issued)'), ...windows.map((n, i) => element('td', '', signed(totals[i] - issuedOver(n), short))));
      const ratio = element('tr');
      ratio.append(element('td', '', 'Removed per HYPE issued'), ...windows.map((n, i) => element('td', '', issuedOver(n) > 0 ? `${(totals[i] / issuedOver(n)).toFixed(2)}×` : '—')));
      net.append(netTotal, ratio);
      left.append(element('p', 'cl-subhead', 'Burns vs new HYPE from staking'), net,
        element('p', 'cl-note', 'Staking rewards are paid to all stakers (HyperLabs and the Foundation included) from future emissions; daily amounts from the reward rate × staked HYPE. Same complete-day windows as the burn pace.'));
      right.append(sources('<b>Assistance Fund</b>: HYPE at 0xfefe…fefe, formally recognised as burnt by the 24 Dec 2025 validator vote. <b>HyperCore</b>: the 1B starting supply minus the current total supply (spot-fee, auction and priority burns remove HYPE from total supply). <b>HyperEVM</b>: hypeburn.fun\'s total (base + priority fees), the figure hl.eco uses. Supply from Hyperliquid tokenDetails. <b>HyperCore by source</b>: Hyperliquid publishes only the total. Spot auction and priority-fee burns are DefiLlama\'s daily USD figures turned into HYPE at each day\'s close, so they are estimates; DefiLlama has priority fees from Apr 13, 2026. "Other" is the exact total minus those. <b>HyperEVM by type</b>: DefiLlama splits base and priority fees only from Aug 26, 2026; amounts converted at each day\'s close and scaled to the exact hypeburn.fun total. <b>Assistance Fund by year</b>: the buyback history (same data as the chart below); "held when buybacks began" is the live balance minus everything bought since, so the parts add up exactly. <b>Null + dead</b>: exact balances from Hyperliquid tokenDetails.'));
      top.append(left, right);
      group.body.append(top);

      // Assistance Fund holdings
      const af = s.af;
      const value = af.hype * price;
      group.body.append(tiles([
        { label: 'Assistance Fund · HYPE held', value: hypeFull(af.hype), detail: `${pct(af.hype / s.totalSupply)} of total supply`, accent: 'accent' },
        { label: 'USD value · mid', value: usd(value), detail: `${usdFull(value)} at ${usdFull(price)}` },
        { label: 'Assistance Fund · % of circulating', value: pct(af.hype / s.circulating), detail: `AF only · all burns ${pct(totalBurnt / s.circulating)}` },
        { label: 'Average entry · all-time', value: usdFull(af.avgEntry), detail: `cost basis ${usd(af.entryNtl)} (Hyperliquid entryNtl)` },
        { label: 'Unrealized · at mid', value: signed(value - af.entryNtl, usd), detail: `${pct((price - af.avgEntry) / af.avgEntry, 1)} vs entry`, accent: value >= af.entryNtl ? 'accent' : 'down' },
      ]));

      // Buybacks per week
      const rows = b.days;
      const sumWindow = days => {
        const end = utc(rows.at(-1).date);
        return rows.filter(r => utc(r.date) > end - days * DAY).reduce((acc, r) => ({ hype: acc.hype + r.hype, usd: acc.usd + (r.usd ?? 0) }), { hype: 0, usd: 0 });
      };
      const chart = flexChart({
        title: 'HYPE bought back', note: 'Assistance Fund buybacks, all HYPE pairs.',
        rows, series: [{ key: 'bought', label: 'HYPE bought', color: '#ffb454' }], units: { hype: 'HYPE', usd: 'USD' },
        defaultGrain: 'weekly', ranges: { '90d': '90D', '180d': '180D', '365d': '1Y', all: 'All' }, defaultRange: 'all', dailyFrom: b.dailyFrom,
        value: (row, key, unit) => unit === 'hype' ? row.hype : row.usd,
        format: (v, unit, full) => unit === 'hype' ? (full ? hypeFull(v) : compactCount(v)) : (full ? usdFull(v) : usd(v)),
        flag: row => row.approx ? 'approx' : row.partial ? 'partial' : null,
        tipExtra(bucket, state) {
          const lines = [];
          const h = bucket.rows.reduce((sum, r) => sum + r.hype, 0);
          const u = bucket.rows.reduce((sum, r) => sum + (r.usd ?? 0), 0);
          if (h > 0) lines.push(`Average price ${usdFull(u / h)}`);
          if (bucket.flags.includes('approx')) lines.push(state.unit === 'usd' ? 'Includes days measured by AF balance change; USD estimated at the day\'s typical price.' : 'Includes days measured by the AF\'s balance change between Hypurrscan snapshots.');
          if (bucket.flags.includes('partial')) lines.push('Today so far');
          return lines;
        },
        onDraw({ buckets, summary, foot, format }) {
          const total = buckets.reduce((sum, bk) => sum + (bk.raw.bought ?? 0), 0);
          const latest = buckets.at(-1);
          const peak = buckets.reduce((best, bk) => !best || (bk.raw.bought ?? 0) > (best.raw.bought ?? 0) ? bk : best, null);
          summary.replaceChildren();
          const d1 = sumWindow(1);
          const d7 = sumWindow(7);
          const d30 = sumWindow(30);
          summary.innerHTML = `Today so far <b>${hypeFull(d1.hype)}</b> (${usd(d1.usd)}) · last 7d <b>${hypeFull(d7.hype)}</b> (${usd(d7.usd)}) · last 30d <b>${hypeFull(d30.hype)}</b> (${usd(d30.usd)})`;
          foot.replaceChildren(...[['Total · in range', format(total, true), true], ['Latest period', format(latest?.raw.bought, true)], ['Peak period', format(peak?.raw.bought, true)]].map(([label, text, accent]) => {
            const cell = element('div', accent ? 'accent' : '');
            cell.append(element('span', '', label), element('strong', '', text));
            return cell;
          }));
        },
      });
      group.body.append(chart.card);
      chart.draw();
      const gapText = b.gap ? ` ${dateLabel(b.gap.from, true)} to ${dateLabel(b.gap.to, true)} (between ASXN's last day and the oldest AF fill Hyperliquid still serves) is the change in the AF's HYPE balance between Hypurrscan snapshots taken near midnight UTC.` : '';
      group.body.append(sources(`<b>Sources.</b> From ${dateLabel(b.asxnFrom, true)} to ${dateLabel(b.asxnThrough, true)}: ASXN's daily AF buyback totals (built from the AF's fills; they match the AF's Hypurrscan balance change to 0.03%). After that: the AF's own fills from the Hyperliquid API.${gapText} Before ${dateLabel(b.asxnFrom, true)}: the change in the AF's HYPE balance between daily Hypurrscan snapshots, with USD estimated at each day's typical price (marked in the tooltip).${b.dailyFrom > (b.days[1]?.date ?? '') ? ` Daily snapshots are still loading, so the Daily view starts ${dateLabel(b.dailyFrom, true)} for now.` : ''} Those balances are exact, but each snapshot falls up to a few hours before the midnight it stands for, so HYPE can shift a little between neighbouring periods. The AF also held 1.28M HYPE at launch, before any of these buybacks.`));
      group.disposers.push(() => chart.dispose());
    } };
  }

  // Real inflation and HYPE supply share one tab. HYPE's total supply can only shrink (staking rewards come out of the
  // future-emissions reserve that is already part of total supply), so "inflation" means HYPE entering circulation.
  const loadSupplyInflation = refresh => loadSupply(refresh);

  // ======================= 4. HYPE supply: circulating, staked, unstaked =======================
  async function loadSupply(refresh) {
    const [{ data: s, timestamp }, rev] = await Promise.all([feed('claude-supply', {}, refresh), feed('claude-revenue', {}, refresh).catch(() => null)]);
    return { through: null, timestamp, render(group) {
      const supplyTiles = tiles([
        { label: 'Circulating supply', value: hypeFull(s.circulating), detail: `${pct(s.circulating / s.totalSupply, 1)} of total supply · ${usd(s.circulating * s.price)}`, accent: 'accent' },
        { label: 'Total staked', value: hypeFull(s.staked), detail: `${pct(s.staked / s.totalSupply, 1)} of total supply` },
        { label: 'Circulating · staked', value: hypeFull(s.circulatingStaked), detail: `${pct(s.circulatingStaked / s.circulating, 1)} of circulating (staked minus HyperLabs)` },
        { label: 'Circulating · unstaked', value: hypeFull(s.circulatingUnstaked), detail: `${pct(s.circulatingUnstaked / s.circulating, 1)} of circulating · ${usd(s.circulatingUnstaked * s.price)}`, accent: 'down' },
        { label: 'HyperLabs (core contributors)', value: hypeFull(s.labsStaked), detail: `staked, not circulating${s.labsPending ? ` · ${compactCount(s.labsPending)} unstaking` : ''}` },
        { label: 'Assistance Fund', value: hypeFull(s.af.hype), detail: 'not circulating (burnt)' },
        { label: 'Future emissions', value: hypeFull(s.futureEmissions), detail: 'staking reward reserve' },
      ]);

      const history = [...s.supplyHistory];
      // Close the series with the live figures so the last period runs to now.
      const today = dayOf(Date.now());
      const live = { date: today, circulating: s.circulating, circulatingStaked: s.circulatingStaked, circulatingUnstaked: s.circulatingUnstaked, staked: s.staked, hyperLabsStaked: s.labsStaked, af: s.af.hype, totalSupply: s.totalSupply, futureEmissions: s.futureEmissions, live: true };
      const points = history.filter(row => row.date < today);
      points.push(live);
      const pointIndex = new Map(points.map((row, i) => [row, i]));
      // Changes between consecutive readings, dated to the start of the period they cover.
      const changes = [];
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const z = points[i];
        changes.push({ date: a.date, until: z.date, fromAt: a.at, toAt: z.at ?? Date.now(), staked: z.staked - a.staked, labs: z.hyperLabsStaked - a.hyperLabsStaked,
          otherStaked: (z.staked - z.hyperLabsStaked) - (a.staked - a.hyperLabsStaked), unstaked: z.circulatingUnstaked - a.circulatingUnstaked,
          circulating: z.circulating - a.circulating, partial: !!z.live, approx: z.approxBurns || a.approxBurns });
      }
      // Split HyperLabs' net stake change into rewards, unstaking (team unlocks) and re-staking.
      // HyperLabs' rewards compound into its stake (~14.7K HYPE/day), so on ordinary days the change IS the reward.
      // Rewards are paid once a day, so on days with an unstake or re-stake the reward is the median daily reward
      // of the surrounding ordinary days (±15 readings), and the rest of the exact net change is the unstake / re-stake.
      // A reading with no change at all means no reward was paid or Hypurrscan's reading was stale; the reward then
      // lands in the next reading, so that one may carry two days of rewards.
      {
        // The live period runs from the last reading to now, so it can hold more than one daily payout.
        const daysIn = row => row.partial && row.fromAt ? Math.max(1, Math.ceil((row.toAt - row.fromAt) / DAY))
          : Math.max(1, Math.round((utc(row.until) - utc(row.date)) / DAY));
        const perDay = changes.map(row => row.labs > 0 ? row.labs / daysIn(row) : null);
        const median = list => { const v = list.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[v.length >> 1] : null; };
        let missed = 0;
        changes.forEach((row, i) => {
          const local = median(perDay.slice(Math.max(0, i - 15), i + 16));
          row.labsRewards = row.labs;
          row.labsUnstaked = 0;
          row.labsRestaked = 0;
          if (row.labs === 0) { missed += 1; return; }
          const catchUp = missed;
          missed = 0;
          if (local == null) return;
          const expected = local * daysIn(row);
          const diff = row.labs - expected;
          if (Math.abs(diff) <= Math.max(0.3 * expected, 2000)) return;
          if (diff > 0 && row.labs <= (expected + catchUp * local) * 1.3) return;
          row.labsRewards = expected;
          row.labsEstimated = true;
          if (diff < 0) row.labsUnstaked = diff;
          else row.labsRestaked = diff;
        });
      }
      // Why circulating supply changed. circulating = total supply − future emissions − HyperLabs staked − AF − null/dead, so
      // Δcirculating = burns (Δ total supply) + staking rewards (−Δ future emissions) − Δ HyperLabs staked − Δ AF.
      // HyperLabs' own rewards stay in its stake, so they are taken out of the reward line.
      changes.forEach((row, i) => {
        const a = points[i];
        const z = points[i + 1];
        const parts = Number.isFinite(a.totalSupply) && Number.isFinite(z.totalSupply) && Number.isFinite(a.futureEmissions) && Number.isFinite(a.af) && Number.isFinite(z.af);
        if (!parts) return;
        row.cBurns = z.totalSupply - a.totalSupply;
        row.cRewards = (a.futureEmissions - z.futureEmissions) - row.labsRewards;
        row.cUnlocks = -row.labsUnstaked;
        row.cRestaked = -row.labsRestaked;
        row.cBuybacks = -(z.af - a.af);
        row.cOther = row.circulating - (row.cBurns + row.cRewards + row.cUnlocks + row.cRestaked + row.cBuybacks);
      });
      // HyperEVM gas burns. HYPE bridged to HyperEVM sits in the 0x2222… bridge address on HyperCore, which Hyperliquid
      // counts as circulating; gas burnt on HyperEVM can never come back, so it is taken out here. DefiLlama's daily
      // gas burn in USD, turned into HYPE at that day's close; summed over the UTC days each reading period covers.
      const gasByDay = new Map((rev?.data?.days ?? []).map(row => [row.date, row.hyperevmGas]));
      const closeOn = date => s.prices[date]?.close ?? null;
      for (const row of changes) {
        let evm = 0;
        for (let t = utc(row.date); t < utc(row.until) || (row.partial && t <= utc(row.until)); t += DAY) {
          const date = dayOf(t);
          const gas = gasByDay.get(date);
          const close = closeOn(date);
          if (Number.isFinite(gas) && close) evm += gas / close;
        }
        row.cEvm = -evm;
        row.realNet = row.circulating + row.cEvm;
      }
      const dailyFrom = (() => {
        for (let i = points.length - 1; i > 0; i--) if (utc(points[i].date) - utc(points[i - 1].date) > DAY && !points[i].live) return points[i].date;
        return points[0]?.date;
      })();
      const progress = s.snapshots.running ? ` Loading history from Hypurrscan: ${s.snapshots.done} of ${s.snapshots.total} snapshots so far; refresh in a few minutes.` : '';

      const levels = flexChart({
        title: 'Circulating supply: staked vs unstaked', note: 'HyperLabs stake is not circulating, so it is left out.',
        rows: points, agg: 'last', defaultGrain: 'weekly', dailyFrom, keepOrder: true,
        ranges: { '30d': '30D', '90d': '90D', '180d': '180D', all: 'All' }, defaultRange: 'all',
        series: [{ key: 'circulatingStaked', label: 'Circulating · staked', color: '#b497f6' }, { key: 'circulatingUnstaked', label: 'Circulating · unstaked', color: '#f5b568' }],
        totalLabel: 'Circulating supply',
        format: (v, unit, full) => full ? hypeFull(v) : compactCount(v),
        flag: row => row.approxBurns ? 'approx' : null,
        tipExtra: bucket => {
          const r = bucket.rows.at(-1);
          const lines = [`Hypurrscan reading at ${r.live ? 'now (live)' : when(r.at)}`, `Total staked ${hypeFull(r.staked)} (HyperLabs ${compactCount(r.hyperLabsStaked)})`];
          // Change since the reading before this period, so big moves (e.g. a HyperLabs unstake) are visible.
          const prev = points[pointIndex.get(bucket.rows[0]) - 1];
          if (prev) {
            lines.push(`Change this period: holders staked ${signed(r.circulatingStaked - prev.circulatingStaked, hypeFull)}`);
            lines.push(`HyperLabs staked ${signed(r.hyperLabsStaked - prev.hyperLabsStaked, hypeFull)} · unstaked (liquid) ${signed(r.circulatingUnstaked - prev.circulatingUnstaked, hypeFull)}`);
          }
          if (r.approxBurns) lines.push('HyperCore burns interpolated (±0.1M)');
          return lines;
        },
      });
      const unitOf = (row, value, unit) => unit === 'usd' ? (Number.isFinite(value) && closeOn(row.date) ? value * closeOn(row.date) : null) : value;
      const why = flexChart({
        title: 'Real inflation: HYPE entering or leaving circulation', note: 'Above 0: HYPE entering circulation. Below 0: leaving it. Line: net.',
        rows: changes, units: { hype: 'HYPE', usd: 'USD' }, defaultGrain: 'weekly', dailyFrom, defaultRange: '365d', keepOrder: true,
        series: [
          { key: 'cUnlocks', label: 'Team unlocks (+)', color: '#3f6fe0' },
          { key: 'cRewards', label: 'Staking rewards to holders (+)', color: '#b497f6' },
          { key: 'cBuybacks', label: 'Assistance Fund buybacks (−)', color: '#50d2c1' },
          { key: 'cBurns', label: 'HyperCore burns (−)', color: '#f98caa' },
          { key: 'cEvm', label: 'HyperEVM gas burns (−)', color: '#ffb454' },
          { key: 'cRestaked', label: 'HyperLabs re-staked (−)', color: '#5ad1ff' },
          { key: 'realNet', label: 'Real inflation (net, line)', color: '#e8eceb', line: true },
        ],
        value: (row, key, unit) => unitOf(row, row[key], unit),
        signed: true, total: false,
        format: (v, unit, full) => unit === 'usd' ? (full ? usdFull(v) : usd(v)) : (full ? hypeFull(v) : compactCount(v)),
        flag: row => row.partial ? 'partial' : row.approx ? 'approx' : null,
        tipExtra: (bucket, st) => {
          const lines = [];
          const first = bucket.rows[0];
          const last = bucket.rows.at(-1);
          lines.push(`Readings ${when(first.fromAt)} → ${last.partial ? 'now' : when(last.toAt)}`);
          const fmt = st.unit === 'usd' ? usdFull : hypeFull;
          const sumOf = key => bucket.rows.reduce((sum, r) => sum + (unitOf(r, r[key], st.unit) ?? 0), 0);
          lines.push(`Hyperliquid circulating Δ ${signed(sumOf('circulating'), fmt)} (incl. EVM-burnt)`);
          const other = sumOf('cOther');
          if (Math.abs(other) >= 1) lines.push(`Not explained by the parts above ${signed(other, fmt)}`);
          if (bucket.rows.some(r => r.labsEstimated)) lines.push('Unlock = exact stake change − est. reward');
          if (bucket.flags.includes('approx')) lines.push('HyperCore burns interpolated (data gap)');
          if (st.unit === 'usd') lines.push('USD at daily close');
          return lines;
        },
      });

      // 30-day pace of each part, from complete readings.
      const recent = changes.filter(r => !r.partial && utc(r.date) >= utc(dayOf(Date.now())) - 31 * DAY);
      const days30 = Math.max(1, recent.reduce((sum, r) => sum + Math.max(1, Math.round((utc(r.until) - utc(r.date)) / DAY)), 0));
      const total30 = key => recent.reduce((sum, r) => sum + (r[key] ?? 0), 0);
      const perDay = key => total30(key) / days30;
      const net = perDay('realNet');
      const burns = perDay('cBurns') + perDay('cEvm');
      const inflationTiles = tiles([
        { label: `Real inflation · last ${days30}d`, value: `${signed(net, hypeFull)} / day`, accent: net > 0 ? 'down' : 'accent', rows: [
          ['Per year', `${signed(net * 365, compactCount)} HYPE`],
          ['% circ. / yr', signed(100 * net * 365 / s.circulating, v => `${v.toFixed(2)}%`)],
          ['hl.eco figure', `${signed(s.issuancePerDay + perDay('cBuybacks'), hypeFull)} / day`],
        ] },
        { label: 'Staking rewards to holders', value: `+${hypeFull(perDay('cRewards'))} / day`, rows: [
          ['All emissions', `${hypeFull(s.issuancePerDay)} / day`],
          ['HyperLabs (locked)', `${hypeFull(s.issuancePerDay - perDay('cRewards'))} / day`],
        ] },
        { label: `Team unlocks · last ${days30}d`, value: `+${hypeFull(total30('cUnlocks'))}`, detail: 'HyperLabs HYPE paid out to the team' },
        { label: 'Assistance Fund buybacks', value: `${signed(perDay('cBuybacks'), hypeFull)} / day`, detail: `${usd(-perDay('cBuybacks') * s.price)} / day at today's price` },
        { label: 'Burns', value: `${signed(burns, hypeFull)} / day`, rows: [['HyperCore', `${signed(perDay('cBurns'), hypeFull)} / day`], ['HyperEVM gas', `${signed(perDay('cEvm'), hypeFull)} / day`]] },
      ]);
      const flows = flexChart({
        title: 'Is HYPE being staked or unstaked?', note: 'Bars: change in stake. Orange line: change in liquid HYPE.',
        rows: changes, defaultGrain: 'weekly', dailyFrom, ranges: { '30d': '30D', '90d': '90D', '180d': '180D', all: 'All' }, defaultRange: '180d', keepOrder: true,
        series: [
          { key: 'otherStaked', label: 'Staked by holders (+ staked / − unstaked)', color: '#b497f6' },
          { key: 'labsRewards', label: 'HyperLabs staking rewards (+)', color: '#8fb8ff' },
          { key: 'labsUnstaked', label: 'HyperLabs unstaked for team unlocks (−)', color: '#3f6fe0' },
          { key: 'labsRestaked', label: 'HyperLabs re-staked (+)', color: '#5ad1ff' },
          { key: 'unstaked', label: 'Liquid unstaked HYPE (line)', color: '#f5b568', line: true },
        ],
        signed: true, totalLabel: 'Change in total staked',
        format: (v, unit, full) => full ? hypeFull(v) : compactCount(v),
        flag: row => row.partial ? 'partial' : row.approx ? 'approx' : null,
        tipExtra: bucket => {
          const lines = [];
          const first = bucket.rows[0];
          const last = bucket.rows.at(-1);
          lines.push(`Readings ${when(first.fromAt)} → ${last.partial ? 'now' : when(last.toAt)}`);
          const labsNet = bucket.rows.reduce((sum, r) => sum + r.labs, 0);
          lines.push(`HyperLabs net stake change ${signed(labsNet, hypeFull)} (exact)`);
          if (bucket.rows.some(r => r.labsEstimated)) lines.push('Rewards estimated on unlock / re-stake days');
          const circ = bucket.rows.reduce((sum, r) => sum + r.circulating, 0);
          lines.push(`Circulating supply ${signed(circ, hypeFull)}`);
          if (bucket.flags.includes('approx')) lines.push('HyperCore burns interpolated (data gap)');
          return lines;
        },
      });
      group.body.append(element('h2', 'cl-section', 'Real inflation'), inflationTiles, why.card);
      group.body.append(element('h2', 'cl-section', 'Supply & staking'), supplyTiles, levels.card, flows.card);
      // Foundation vs non-foundation stake, live from Hyperliquid validatorSummaries.
      const stakeCard = element('section', 'card cl-card');
      stakeCard.append(element('h3', '', 'Foundation vs non-foundation stake'));
      const table = element('table', 'cl-table');
      const head = element('tr');
      for (const label of ['Validators', 'HYPE staked', '% of total stake']) head.append(element('th', '', label));
      table.append(head);
      for (const [label, value, color, strong] of [['Hyper Foundation', s.foundation, '#639cff'], ['Everyone else', s.nonFoundation, '#66dfbf'], ['Total staked', s.staked, null, true]]) {
        const tr = element('tr', strong ? 'total' : '');
        const name = element('td');
        if (color) { const swatch = element('i'); swatch.style.background = color; name.append(swatch); }
        name.append(label);
        tr.append(name, element('td', '', hypeFull(value)), element('td', '', pct(value / s.staked, 2)));
        table.append(tr);
      }
      stakeCard.append(table);
      group.body.append(stakeCard);
      levels.draw();
      why.draw();
      flows.draw();
      group.body.append(sources(`<b>Today's figures are exact</b> (Hyperliquid tokenDetails, validatorSummaries, HyperLabs delegatorSummary, AF balance): circulating unstaked = circulating − (total staked − HyperLabs staked). <b>History</b> is rebuilt from Hypurrscan snapshots requested for 00:00 UTC each day (Hypurrscan returns its latest reading before that time, up to a few hours earlier; the tooltip shows the exact time) since staking began, from Hypurrscan's exact staked totals and HyperLabs stake at that moment, with circulating = total supply − HyperLabs − AF − null/dead − future emissions. Total supply comes from ASXN's daily HyperCore burns (interpolated across ASXN's Jan–Dec 2026 gap), the AF balance from the buyback history, and future emissions by adding back modeled staking issuance, so past values carry a small modeling error; day-to-day changes are dominated by the exact staked figures. HYPE in the unstaking queue counts as unstaked. The Daily view starts ${dateLabel(dailyFrom, true)} (daily snapshots).${progress}`));
      group.disposers.push(() => { levels.dispose(); why.dispose(); flows.dispose(); });
    } };
  }

  // ======================= HL vs DeFi: fee / revenue rank, TVL vs chains (hl.eco/vs-chains, /tvl-vs-chains) =======================
  async function loadDefiRank(refresh) {
    const { data, timestamp } = await feed('claude-defi-rank', {}, refresh);
    return { through: null, timestamp, render(group) {
      const state = { metric: 'fees', view: 'protocols', period: 'd24', hideStables: true };
      const prevKey = { d24: 'prev24', d7: 'prev7', d30: 'prev30' };
      const ranked = (metric, view, period, hideStables) => data[metric]
        .filter(r => view === 'chains' ? (r.type === 'chain' || r.hl) : true)
        .filter(r => !hideStables || r.category !== 'Stablecoin Issuer')
        .filter(r => r[period] > 0)
        .sort((a, b) => b[period] - a[period]);
      const rankOf = list => list.findIndex(r => r.hl) + 1;
      const fees24 = ranked('fees', 'protocols', 'd24', true), rev24 = ranked('revenue', 'protocols', 'd24', true);
      const hlFees = fees24.find(r => r.hl), hlRev = rev24.find(r => r.hl);
      const hlChainRank = data.chains.findIndex(c => c.name === 'Hyperliquid L1') + 1;
      const hlChain = data.chains[hlChainRank - 1];
      group.body.append(tiles([
        { label: 'Fee rank · 24h', value: `#${rankOf(fees24)}`, detail: `${usd(hlFees?.d24)} fees · of ${fees24.length} protocols, stables hidden`, accent: 'accent' },
        { label: 'Revenue rank · 24h', value: `#${rankOf(rev24)}`, detail: `${usd(hlRev?.d24)} revenue` },
        { label: 'Fee rank · 30d', value: `#${rankOf(ranked('fees', 'protocols', 'd30', true))}`, detail: `${usd(hlFees?.d30)} fees in 30d` },
        { label: 'TVL rank vs chains', value: hlChainRank ? `#${hlChainRank}` : '—', detail: `${usd(hlChain?.tvl)} · Hyperliquid L1 (DefiLlama)` },
      ]));

      // Rank table, as hl.eco's "Fee Rank · HL vs all of DeFi".
      const card = element('section', 'card cl-card');
      const head = element('div', 'cl-head');
      const headText = element('div');
      const title = element('h3', '', '');
      const sub = element('p', 'card-note', 'Where Hyperliquid sits on DefiLlama\'s live protocol leaderboard. Hyperliquid = Perps + Spot + HLP + Outcomes.');
      headText.append(title, sub);
      const controls = element('div', 'cl-controls');
      head.append(headText, controls);
      const tableHost = element('div');
      card.append(head, tableHost);
      const pctChange = (now, before) => before > 0 ? now / before - 1 : null;
      function drawTable() {
        const list = ranked(state.metric, state.view, state.period, state.hideStables);
        const word = state.metric === 'fees' ? 'Fees' : 'Revenue';
        title.textContent = `${word} rank · HL vs ${state.view === 'chains' ? 'chains' : 'all of DeFi'}`;
        const hlIndex = list.findIndex(r => r.hl);
        const shown = list.slice(0, 25);
        if (hlIndex >= 25) shown.push(list[hlIndex]);
        const table = element('table', 'cl-table cl-pace cl-rank');
        const hr = element('tr');
        for (const h of ['#', state.view === 'chains' ? 'Chain' : 'Protocol', 'Category', `${state.period.slice(1)} ${word.toLowerCase()}`, `Δ vs prior ${state.period.slice(1)}`, 'Share of top 25']) hr.append(element('th', '', h));
        table.append(hr);
        const top25 = list.slice(0, 25).reduce((sum, r) => sum + r[state.period], 0);
        for (const r of shown) {
          const tr = element('tr', r.hl ? 'cl-pace-total' : '');
          const change = pctChange(r[state.period], r[prevKey[state.period]]);
          const changeCell = element('td', '', change == null ? '—' : change > 9.99 ? '>+999%' : `${change >= 0 ? '+' : '−'}${Math.abs(change * 100).toFixed(1)}%`);
          if (change != null) changeCell.style.color = change >= 0 ? 'var(--accent, #66dfbf)' : '#f08a8a';
          tr.append(element('td', '', String(list.indexOf(r) + 1)), element('td', '', r.name), element('td', '', r.category ?? ''), element('td', '', usd(r[state.period])), changeCell, element('td', '', pct(r[state.period] / top25, 1)));
          table.append(tr);
        }
        tableHost.replaceChildren(table);
      }
      controls.append(
        toggle({ fees: 'Fees', revenue: 'Revenue' }, state.metric, 'Metric', v => { state.metric = v; drawTable(); }),
        toggle({ protocols: 'Top protocols', chains: 'HL vs chains' }, state.view, 'View', v => { state.view = v; drawTable(); }),
        toggle({ d24: '24H', d7: '7D', d30: '30D' }, state.period, 'Period', v => { state.period = v; drawTable(); }),
        toggle({ hide: 'Hide stables', show: 'Show stables' }, 'hide', 'Stablecoin issuers', v => { state.hideStables = v === 'hide'; drawTable(); }),
      );
      drawTable();
      group.body.append(card);

      const names = Object.keys(data.history);
      const days = [...new Set(names.flatMap(n => data.history[n].map(([d]) => d)))].sort().filter(d => d >= '2024-12-01');
      const byName = Object.fromEntries(names.map(n => [n, new Map(data.history[n])]));
      const tvlChart = flexChart({
        title: 'TVL over time', note: 'Hyperliquid L1 against the largest chains. Click a legend item to isolate it.',
        rows: days.map(date => ({ date, ...Object.fromEntries(names.map(n => [n, byName[n].get(date) ?? null])) })),
        series: names.map((n, i) => ({ key: n, label: n, color: n === 'Hyperliquid L1' ? '#66dfbf' : VENUE_COLORS[i % VENUE_COLORS.length] })),
        agg: 'last', shape: 'lines', total: false, defaultRange: '365d', ranges: true,
      });
      group.body.append(tvlChart.card);
      tvlChart.draw();
      group.body.append(sources(`<b>Fees and revenue</b>: DefiLlama fees overview (api.llama.fi/overview/fees, and dataType=dailyRevenue), the leaderboard hl.eco ranks. Hyperliquid is shown as one row, summing every protocol under DefiLlama's Hyperliquid parent (Perps, Spot Orderbook, HLP, Outcomes), as hl.eco does; checked Dec 11, 2026: $4.46M and +56.3% vs hl.eco's $4.5M and +56.3%. "Hide stables" drops DefiLlama's Stablecoin Issuer category (Tether, Circle, Paxos…). "HL vs chains" keeps rows DefiLlama marks as chains (gas fees of Tron, Solana, Ethereum…). Δ compares with the prior period of the same length. <b>TVL</b>: DefiLlama /v2/chains and /v2/historicalChainTvl.`));
    } };
  }

  // ======================= Wall Street: HYPE held by treasury companies and ETFs =======================
  async function loadWallStreet(refresh) {
    const [{ data: w, timestamp }, { data: s }] = await Promise.all([feed('claude-wall-street', {}, refresh), feed('claude-supply', {}, refresh)]);
    return { through: null, timestamp, render(group) {
      const price = s.price;
      const purrGecko = w.companies.find(c => /PURR/.test(c.symbol));
      const holders = [
        w.purr && { id: 'purr', label: 'Hyperliquid Strategies (PURR)', kind: 'DAT', hype: w.purr.hypeM * 1e6, source: `hypestrat.xyz, week of ${dateLabel(w.purr.effective, true)} (one-week lag)`, color: '#66dfbf' },
        ...w.companies.filter(c => !/PURR/.test(c.symbol)).map((c, i) => ({ id: c.symbol, label: `${c.name.replace(/ Holdings Ltd| Holding$| Inc\.?$/, '')} (${c.symbol.replace('.US', '')})`, kind: 'DAT', hype: c.hype, source: 'CoinGecko public treasuries (may lag filings)', color: ['#639cff', '#a78bfa', '#f472b6', '#fb923c'][i % 4] })),
        // ETFs: BHYP from Bitwise's own HYPE-in-trust figure; THYP and HYPG = DefiLlama AUM ÷ HYPE close on the AUM date (estimate).
        ...(w.etfs ?? []).map((e, i) => {
          if (e.ticker === 'BHYP' && w.bhyp) return { id: 'bhyp', label: 'Bitwise BHYP (ETF)', kind: 'ETF', hype: w.bhyp.hype, source: `Bitwise (bhypetf.com), as of ${dateLabel(w.bhyp.asOf, true)}`, color: '#fbbf24' };
          const close = s.prices[e.aumAsOf]?.close ?? price;
          return { id: e.ticker, label: `${e.issuer} ${e.ticker} (ETF)`, kind: 'ETF', hype: e.aum / close, approx: true, source: `~ DefiLlama AUM ${usd(e.aum)} ÷ HYPE close ${usdFull(close)} on ${dateLabel(e.aumAsOf, true)}`, color: ['#f59e0b', '#fcd34d', '#eab308'][i % 3] };
        }),
      ].filter(Boolean);
      const total = holders.reduce((sum, h) => sum + h.hype, 0);
      const dats = holders.filter(h => h.kind === 'DAT').reduce((sum, h) => sum + h.hype, 0);
      const etfs = total - dats;
      const burnt = s.burns.af + s.burns.hypercore + (s.burns.evm ?? 0) + s.burns.nullDead;
      group.body.append(tiles([
        { label: 'Wall Street holds', value: hypeFull(total), detail: `${usd(total * price)} · treasury companies + ETFs tracked`, accent: 'accent' },
        { label: '% of circulating', value: pct(total / s.circulating, 2), detail: `of ${hypeFull(s.circulating)} circulating` },
        { label: '% of total supply', value: pct(total / s.totalSupply, 2), detail: `DATs ${pct(dats / s.totalSupply, 2)} · ETFs ${pct(etfs / s.totalSupply, 2)}` },
        { label: 'vs HYPE burnt', value: `${(total / burnt).toFixed(2)}×`, detail: `burnt ${hypeFull(burnt)} (${pct(burnt / s.totalSupply, 2)} of supply)` },
      ]));

      // One chart: each holder as a bar, switchable between HYPE, USD and % of circulating; legend filters DATs / ETFs.
      const unitFmt = { hype: v => compactCount(v), usd: v => usd(v), pct: v => `${v.toFixed(2)}%` };
      const holdersChart = flexChart({
        title: 'Who holds the HYPE', note: 'Listed treasury companies (DATs) and ETFs. Switch the unit; click DATs or ETFs to isolate them.',
        categories: true, keepOrder: true,
        rows: [...holders].sort((a, b) => b.hype - a.hype).map(h => ({ id: h.id, label: h.label.replace(/ \(.*\)$/, ''), date: '2026-01-01', dat: h.kind === 'DAT' ? h.hype : null, etf: h.kind === 'ETF' ? h.hype : null })),
        series: [{ key: 'dat', label: 'Treasury companies (DATs)', color: '#66dfbf' }, { key: 'etf', label: 'ETFs', color: '#fbbf24' }],
        units: { hype: 'HYPE', usd: 'USD', pct: '% of circ.' },
        value: (row, key, unit) => row[key] == null ? null : unit === 'usd' ? row[key] * price : unit === 'pct' ? 100 * row[key] / s.circulating : row[key],
        format: (value, unit, full) => !Number.isFinite(value) ? '—' : unit === 'hype' ? (full ? hypeFull(value) : compactCount(value)) : unit === 'usd' ? (full ? usdFull(value) : usd(value)) : `${value.toFixed(full ? 3 : 2)}%`,
        total: false,
      });
      group.body.append(holdersChart.card);
      holdersChart.draw();
      const list = element('section', 'card cl-card');
      list.append(element('h3', '', 'Holders and sources'));
      list.append(barList(holders.map(h => ({ label: h.label + (h.approx ? ' ~' : ''), value: h.hype, color: h.color, extra: `${usd(h.hype * price)} · ${pct(h.hype / s.circulating, 2)} of circ. · ${h.source}` })), total, hypeFull));
      list.append(element('p', 'cl-note', '~ = estimated: THYP and HYPG holdings are DefiLlama\'s AUM divided by that day\'s HYPE close (the issuers\' own HYPE counts are not readable automatically). Not included: European ETPs and smaller treasuries CoinGecko does not list, so the total is a floor.'));
      group.body.append(list);

      // ETF flows over time: DefiLlama daily total net flows for HYPE ETFs (US), with the latest day per fund.
      if (w.flows?.length) {
        const cum = w.flows.reduce((sum, r) => sum + r.flow, 0);
        const inflow = Math.max(...w.flows.map(r => r.flow)), outflow = Math.min(...w.flows.map(r => r.flow));
        const etfAum = (w.etfs ?? []).reduce((sum, e) => sum + e.aum, 0);
        group.body.append(tiles([
          { label: 'US HYPE ETFs · AUM', value: usd(etfAum), detail: (w.etfs ?? []).map(e => `${e.ticker} ${usd(e.aum)}`).join(' · '), accent: 'accent' },
          { label: 'Cumulative net flows', value: signed(cum, usd), detail: `since ${dateLabel(w.flows[0].date, true)} · ${w.flows.length} trading days` },
          { label: 'Largest inflow', value: usd(inflow), detail: dateLabel(w.flows.find(r => r.flow === inflow)?.date, true) },
          { label: 'Largest outflow', value: signed(outflow, usd), detail: dateLabel(w.flows.find(r => r.flow === outflow)?.date, true) },
        ]));
        const flowChart = flexChart({
          title: 'ETF flow over time', note: `Daily net flows (inflows − outflows), all US HYPE ETFs combined. Latest day by fund: ${(w.etfs ?? []).map(e => `${e.ticker} ${signed(e.flow, usd)}`).join(' · ')}.`,
          rows: w.flows, series: [{ key: 'flow', label: 'Net flow', color: '#66dfbf', signColors: ['#66dfbf', '#f08a8a'] }],
          modes: ['stacked', 'cumulative'], signed: true, total: false, defaultRange: 'all', ranges: true,
        });
        group.body.append(flowChart.card);
        flowChart.draw();
      }

      // Where all HYPE sits: 1B starting supply split into mutually exclusive parts.
      const otherCirc = s.circulating - total;
      const parts = [
        { label: 'Wall Street (DATs + ETFs)', value: total, color: '#fbbf24', note: 'circulating' },
        { label: 'Other circulating · staked', value: Math.max(0, s.circulatingStaked - total), color: '#639cff', note: 'circulating · assumes Wall Street HYPE is staked' },
        { label: 'Other circulating · liquid', value: Math.max(0, otherCirc - Math.max(0, s.circulatingStaked - total)), color: '#66dfbf', note: `circulating · incl. ${hypeFull(s.burns.evm ?? 0)} burnt as HyperEVM gas, still counted` },
        { label: 'HyperLabs (core contributors)', value: s.hyperLabs, color: '#a78bfa', note: 'not circulating' },
        { label: 'Assistance Fund (burnt)', value: s.burns.af, color: '#f08a5d', note: 'not circulating' },
        { label: 'HyperCore burns', value: s.burns.hypercore, color: '#fb923c', note: 'removed from total supply' },
        { label: 'Null + dead (burnt)', value: s.burns.nullDead, color: '#7d8b88', note: 'not circulating' },
        { label: 'Future emissions', value: s.futureEmissions, color: '#5a6b68', note: 'not yet issued' },
      ];
      const allocCard = element('section', 'card cl-card');
      allocCard.append(element('h3', '', 'Where all HYPE sits · 1B starting supply'),
        element('p', 'card-note', `Circulating ${hypeFull(s.circulating)}: Wall Street holds ${pct(total / s.circulating, 2)} of it. Burnt HYPE is not part of circulating supply (except HyperEVM gas, which Hyperliquid still counts via the bridge escrow).`));
      const bar = element('div', 'cl-alloc');
      const sum = parts.reduce((a, p) => a + p.value, 0);
      for (const p of parts) {
        const piece = element('i');
        piece.style.width = `${100 * p.value / sum}%`;
        piece.style.background = p.color;
        piece.title = `${p.label} · ${hypeFull(p.value)} · ${pct(p.value / sum, 2)}`;
        bar.append(piece);
      }
      allocCard.append(bar, barList(parts.map(p => ({ ...p, extra: `${pct(p.value / sum, 2)} of 1B · ${p.note}` })), sum, hypeFull));
      group.body.append(allocCard);

      // Hyperliquid Strategies: weekly holdings, HYPE added and cash (dry powder).
      const weeks = w.purrWeeks.map((row, i, all) => ({ date: row.date, held: row.hypeM * 1e6, added: i ? (row.hypeM - all[i - 1].hypeM) * 1e6 : null, cash: row.cashM != null ? row.cashM * 1e6 : null, shares: row.sharesM }));
      const last = weeks.at(-1);
      group.body.append(tiles([
        { label: 'PURR · HYPE held', value: hypeFull(last?.held), detail: `${pct((last?.held ?? 0) / s.circulating, 2)} of circulating · ${pct((last?.held ?? 0) / 1e9, 2)} of 1B`, accent: 'accent' },
        { label: 'PURR · cash (dry powder)', value: usd(last?.cash), detail: `${hypeFull((last?.cash ?? 0) / price)} at today's price` },
        { label: 'PURR · HYPE per share', value: last?.shares ? (last.held / (last.shares * 1e6)).toFixed(4) : '—', detail: `${last?.shares}M basic shares` },
        { label: 'PURR · added since ' + dateLabel(weeks[0]?.date, true), value: hypeFull((last?.held ?? 0) - (weeks[0]?.held ?? 0)), detail: `${weeks.length} weekly updates` },
      ]));
      const purrChart = flexChart({
        title: 'Hyperliquid Strategies · weekly treasury', note: 'From the company\'s weekly dashboard (hypestrat.xyz). Switch between HYPE added each week, total HYPE held, and cash.',
        rows: weeks.filter(r => r.added != null || r.held), series: [{ key: 'v', label: 'Hyperliquid Strategies', color: '#66dfbf' }],
        units: { added: 'HYPE added', held: 'HYPE held', cash: 'Cash' }, grains: false, agg: 'last', total: false,
        value: (row, key, unit) => row[unit],
        format: (value, unit, full) => !Number.isFinite(value) ? '—' : unit === 'cash' ? (full ? usdFull(value) : usd(value)) : (full ? hypeFull(value) : compactCount(value)),
      });
      group.body.append(purrChart.card);
      purrChart.draw();
      group.body.append(sources(`<b>Hyperliquid Strategies (PURR)</b>: the company's own dashboard API (hypestrat.xyz /api/dashboard-inputs and /api/dashboard-history), HYPE and cash reported in millions to two decimals; weekly items lag the update date by one week. Weekly history starts ${dateLabel(weeks[0]?.date, true)} (what the dashboard publishes) and keeps growing as new weeks are saved. hl.eco shows the same figure (39.0M HYPE, 3.90% of 1B). CoinGecko still lists PURR at ${hypeFull(purrGecko?.hype)} (its June 30 figure), so it is not used for PURR. <b>Hyperion DeFi, Galaxy, Lion Group</b>: CoinGecko public treasuries (company-reported, can lag). <b>BHYP</b>: Bitwise's fund data on bhypetf.com (HYPE in trust). <b>THYP, HYPG</b>: DefiLlama ETF snapshot (etfs.llama.fi, what defillama.com/etfs shows) AUM ÷ HYPE close on the AUM date — estimated. <b>ETF flows</b>: DefiLlama daily total net flows (etfs.llama.fi/flows), all US HYPE ETFs combined; per-fund history is not published there, only each fund's latest day. <b>Supply</b>: Hyperliquid tokenDetails (circulating ${hypeFull(s.circulating)}, total ${hypeFull(s.totalSupply)}), burns as on the Burns tab. Wall Street HYPE counts as circulating: these are ordinary holders on-chain. The staked/liquid split assumes all Wall Street HYPE is staked (both main treasuries say they stake); the true split per holder is not published.`));
    } };
  }

  // ======================= HL vs CEX & DEX (hl.eco/vs-cex, data from hypeflows.com) =======================
  // Market share = HL ÷ (HL + compared venues). Direct ratio = HL ÷ compared venues. Both on rolling sums
  // (hl.eco: moving average of the daily values, default 14 days). HL and CEXs: hypeflows (one-sided OI, HIP-3 included).
  // DEX OI: DefiLlama; DEX volume: CoinGecko (BTC × BTC close, rolling 24h) — marked approximate.
  const CEX_NAMES = { BINANCE: 'Binance', BYBIT: 'Bybit', OKX: 'OKX', HUOBI: 'HTX', COINBASE: 'Coinbase Intl', KRAKEN: 'Kraken', BITFINEX: 'Bitfinex', BITGET: 'Bitget' };
  const VENUE_COLORS = ['#3b82f6', '#e5484d', '#2fa36b', '#d97706', '#0891b2', '#a855f7', '#9ca3af', '#10b981', '#f472b6', '#facc15', '#fb923c', '#818cf8', '#22d3ee', '#84cc16'];

  async function loadVenues(refresh) {
    const { data, timestamp } = await feed('claude-venues', {}, refresh);
    const through = Object.keys(data.volume).at(-1);
    return { through, timestamp, render(group) {
      const metrics = {
        volume: { label: 'Volume', noun: 'perp volume', cex: data.volume, dex: data.dexVolume, dexSource: 'CoinGecko (approx.)' },
        oi: { label: 'Open interest', noun: 'open interest', cex: data.openInterest, dex: data.dexOi, dexSource: 'DefiLlama' },
      };
      // hypeflows halved Hyperliquid, Bybit and Bitget OI from Nov 11, 2026 (before it, HL equals DefiLlama's two-sided
      // figure). The "fixed" view halves those three before that date so the whole history is one-sided.
      const OI_BREAK = '2026-11-11';
      const halved = ['HYPERLIQUID', 'BYBIT', 'BITGET'];
      const mapTable = (table, fn) => Object.fromEntries(Object.entries(table).map(([date, row]) => [date, Object.fromEntries(Object.entries(row).map(([k, v]) => [k, fn(date, k, v)]))]));
      // hl.eco's spike filter: a day below half or above double both neighbours becomes their average.
      const despike = table => {
        const dates = Object.keys(table).sort();
        const out = Object.fromEntries(dates.map(d => [d, { ...table[d] }]));
        for (let i = 1; i < dates.length - 1; i++) for (const k of Object.keys(table[dates[i]])) {
          const a = table[dates[i - 1]][k], b = table[dates[i]][k], c = table[dates[i + 1]][k];
          if (a > 0 && b > 0 && c > 0 && (b < 0.5 * Math.min(a, c) || b > 2 * Math.max(a, c))) out[dates[i]][k] = (a + c) / 2;
        }
        return out;
      };
      metrics.volume.cex = despike(data.volume);
      metrics.oiFixed = { ...metrics.oi, cex: mapTable(data.openInterest, (date, k, v) => date < OI_BREAK && halved.includes(k) ? v / 2 : v) };
      // hl.eco's figures (checked Dec 11, 2026: HL 4.73B, Bybit 4.27B, Binance 23.03B, OKX 5.32B, Bitget 2.78B) equal
      // hypeflows with HL and Bybit doubled from Nov 11, compared against 4 CEXs (Binance, Bybit, OKX, Bitget).
      metrics.oiHleco = { ...metrics.oi, cexSet: ['BINANCE', 'BYBIT', 'OKX', 'BITGET'],
        cex: despike(mapTable(data.openInterest, (date, k, v) => date >= OI_BREAK && (k === 'HYPERLIQUID' || k === 'BYBIT') ? 2 * v : v)) };
      // Per metric: dates, HL by date, and every venue's values by date.
      for (const m of Object.values(metrics)) {
        m.dates = Object.keys(m.cex).filter(date => m.cex[date].HYPERLIQUID > 0).sort();
        m.hl = date => m.cex[date]?.HYPERLIQUID ?? 0;
        m.dexHas = date => Object.keys(m.dex[date] ?? {}).length > 0;
        const recent = m.dates.slice(-30);
        const dexTotals = {};
        for (const date of recent) for (const [venue, v] of Object.entries(m.dex[date] ?? {})) dexTotals[venue] = (dexTotals[venue] ?? 0) + v;
        m.dexRank = Object.entries(dexTotals).sort((a, b) => b[1] - a[1]).map(([venue]) => venue);
        m.topDex = m.dexRank[0] ?? null;
        m.venues = [
          ...data.cex.map(id => ({ id, name: CEX_NAMES[id] ?? id, kind: 'cex', value: date => m.cex[date]?.[id] ?? 0 })),
          ...m.dexRank.slice(0, 8).map(venue => ({ id: `dex:${venue}`, name: venue, kind: 'dex', value: date => m.dex[date]?.[venue] ?? 0 })),
        ];
      }
      const cexSum = (m, date) => (m.cexSet ?? data.cex).reduce((sum, id) => sum + (m.cex[date]?.[id] ?? 0), 0);
      const dexSum = (m, date) => Object.values(m.dex[date] ?? {}).reduce((sum, v) => sum + v, 0);
      // One comparison group = a function giving the compared venues' total on a day (null = no data that day).
      const groupFor = (m, compare) => ({
        cex: { label: m.cexSet ? `${m.cexSet.length} CEXs` : 'CEXs', fn: date => cexSum(m, date) || null },
        topdex: { label: m.topDex ?? 'top DEX', fn: date => m.dexHas(date) ? (m.dex[date][m.topDex] ?? 0) || null : null },
        dex: { label: 'perp DEXs', fn: date => m.dexHas(date) ? dexSum(m, date) || null : null },
        all: { label: 'CEXs + perp DEXs', fn: date => m.dexHas(date) ? (cexSum(m, date) + dexSum(m, date)) || null : null },
      })[compare];
      // hl.eco's method: the share or ratio for each day, then a moving average of the last `window` daily values
      // (fewer at the very start of the data). Days with no data for the compared venues are skipped.
      const daily = (m, fn, view) => m.dates.map(date => {
        const other = fn(date), hl = m.hl(date);
        if (other == null || !(other > 0)) return null;
        return view === 'market_share' ? 100 * hl / (hl + other) : 100 * hl / other;
      });
      const smooth = (values, window) => values.map((v, i) => {
        if (v == null) return null;
        const part = values.slice(Math.max(0, i - window + 1), i + 1).filter(x => x != null);
        return part.reduce((sum, x) => sum + x, 0) / part.length;
      });
      const seriesValues = (m, fn, view, window) => smooth(daily(m, fn, view), window);
      const lastValue = values => { for (let i = values.length - 1; i >= 0; i--) if (values[i] != null) return values[i]; return null; };
      const latestOf = (m, compare, view, window = 14) => lastValue(seriesValues(m, groupFor(m, compare).fn, view, window));
      const binance = date => metrics.volume.cex[date]?.BINANCE || null;
      const binanceOi = date => metrics.oiHleco.cex[date]?.BINANCE || null;
      const latestVs = (m, fn, view) => lastValue(seriesValues(m, fn, view, 14));
      const p = v => Number.isFinite(v) ? `${v.toFixed(1)}%` : '—';
      for (const [key, m] of [['volume', metrics.volume], ['oi', metrics.oiHleco]]) {
        const vsBin = latestVs(m, key === 'volume' ? binance : binanceOi, 'direct_ratio');
        group.body.append(tiles([
          { label: `${m.label} · share vs CEXs`, value: p(latestOf(m, 'cex', 'market_share')), detail: `HL ÷ (HL + ${(m.cexSet ?? data.cex).length} CEXs) · 14d${m.cexSet ? ' · hl.eco method' : ''}`, accent: 'accent' },
          { label: `${m.label} · direct ratio vs CEXs`, value: p(latestOf(m, 'cex', 'direct_ratio')), detail: `HL ÷ ${(m.cexSet ?? data.cex).length} CEXs combined · 14d` },
          { label: `${m.label} · vs Binance`, value: p(vsBin), detail: 'direct ratio · 14d', accent: vsBin >= 100 ? 'accent' : '' },
          { label: `${m.label} · share of perp DEXs`, value: p(latestOf(key === 'oi' ? metrics.oiFixed : m, 'dex', 'market_share')), detail: `${m.topDex ? `top DEX ${m.topDex} · ` : ''}${m.dexSource} · 14d` },
        ]));
      }

      function venueCard(metricKey) {
        const state = { view: 'market_share', compare: 'cex', window: 14, picks: new Set(['BINANCE', 'BYBIT', 'OKX']), source: 'hleco' };
        const host = element('div');
        let chart = null;
        function build() {
          chart?.dispose();
          const m = metricKey !== 'oi' ? metrics[metricKey] : { hleco: metrics.oiHleco, raw: metrics.oi, fix: metrics.oiFixed }[state.source];
          const custom = state.compare === 'custom';
          const picked = m.venues.filter(v => state.picks.has(v.id));
          const series = custom
            ? picked.map(v => ({ key: v.id, label: `vs ${v.name}${v.kind === 'dex' ? ' (DEX)' : ''}`, color: VENUE_COLORS[m.venues.indexOf(v) % VENUE_COLORS.length], fn: date => v.kind === 'dex' && !m.dexHas(date) ? null : v.value(date) || null }))
            : [{ key: 'v', label: `vs ${groupFor(m, state.compare).label}`, color: '#66dfbf', fn: groupFor(m, state.compare).fn }];
          const computed = series.map(s => seriesValues(m, s.fn, state.view, state.window));
          const rows = m.dates.map((date, i) => {
            const row = { date };
            series.forEach((s, k) => { row[s.key] = computed[k][i]; });
            return row;
          });
          const first = rows.findIndex(row => series.some(s => row[s.key] != null));
          const shown = first < 0 ? [] : rows.slice(first);
          const viewName = state.view === 'market_share' ? 'Market share' : 'Direct ratio';
          const usesDex = state.compare !== 'cex' && (state.compare !== 'custom' || picked.some(v => v.kind === 'dex'));
          chart = flexChart({
            title: `HL vs ${state.compare === 'custom' ? 'selected venues' : groupFor(m, state.compare).label} · ${m.label.toLowerCase()}`,
            note: `${viewName}, ${state.window}d average of daily values. ${state.view === 'market_share' ? `HL's ${m.noun} ÷ (HL + compared).` : `HL's ${m.noun} ÷ compared venues' ${m.noun} (above 100% = HL is bigger).`}`,
            rows: shown.length ? shown : [{ date: through, ...Object.fromEntries(series.map(s => [s.key, null])) }],
            series: series.map(({ fn, ...s }) => s), grains: false, agg: 'last', shape: 'lines', total: false,
            ranges: { '90d': '90D', '180d': '6M', '365d': '1Y', all: 'All' }, defaultRange: '180d',
            format: v => Number.isFinite(v) ? `${v.toFixed(1)}%` : '—',
            onDraw({ buckets, summary, foot }) {
              const last = buckets.at(-1), firstB = buckets[0];
              summary.innerHTML = series.map(s => `${s.label} <b>${p(last?.raw[s.key])}</b>`).join(' · ') + ` <span class="card-note">${last ? dateLabel(last.first, true) : ''}</span>`;
              const cells = series.slice(0, 4).map(s => {
                const peak = buckets.reduce((best, bk) => (bk.raw[s.key] ?? -1) > (best?.raw[s.key] ?? -1) ? bk : best, null);
                const change = (last?.raw[s.key] ?? NaN) - (firstB?.raw[s.key] ?? NaN);
                return [`${s.label} · peak`, `${p(peak?.raw[s.key])} · ${peak ? dateLabel(peak.first, true) : ''} · ${Number.isFinite(change) ? `${change >= 0 ? '+' : '−'}${Math.abs(change).toFixed(1)} pts in range` : ''}`];
              });
              foot.replaceChildren(...cells.map(([label, text]) => { const cell = element('div'); cell.append(element('span', '', label), element('strong', '', text)); return cell; }));
            },
          });
          const controls = chart.card.querySelector('.cl-controls');
          controls.append(
            toggle({ market_share: 'Market share', direct_ratio: 'Direct ratio' }, state.view, 'View', value => { state.view = value; build(); }),
            toggle({ cex: 'CEXs', dex: 'All DEXs', all: 'All', custom: 'Pick' }, state.compare, 'Compare with', value => { state.compare = value; build(); }),
            toggle({ 1: '1D', 7: '7D', 14: '14D', 30: '30D' }, String(state.window), 'Rolling window', value => { state.window = Number(value); build(); }),
          );
          if (metricKey === 'oi') controls.append(toggle({ hleco: 'hl.eco', raw: 'hypeflows raw', fix: 'One-sided' }, state.source, 'Data treatment', value => { state.source = value; build(); }));
          if (custom) {
            const chips = element('div', 'cl-legend cl-picks');
            for (const v of m.venues) {
              const chip = element('button', 'legend-item', `${v.name}${v.kind === 'dex' ? ' · DEX' : ''}`);
              chip.type = 'button';
              chip.setAttribute('aria-pressed', String(state.picks.has(v.id)));
              chip.addEventListener('click', () => { if (state.picks.has(v.id)) state.picks.delete(v.id); else state.picks.add(v.id); if (!state.picks.size) state.picks.add(v.id); build(); });
              chips.append(chip);
            }
            chart.card.querySelector('.cl-head').after(chips);
          }
          const notes = [];
          if (usesDex) notes.push(metricKey === 'volume'
            ? `DEX volume is approximate: CoinGecko's rolling-24h exchange volume in BTC × BTC's daily close, ${data.dexVolumeStatus.venues.length} DEXs (${data.dexVolumeStatus.venues.join(', ')}), last 365 days only.${data.dexVolumeStatus.pending ? ` Still loading ${data.dexVolumeStatus.pending} venue(s) from CoinGecko; refresh in a few minutes.` : ''}`
            : `DEX open interest is DefiLlama's, ${data.dexOiVenues.length} perp DEXs (Hyperliquid excluded), as each venue reports it.`);
          if (state.compare === 'topdex') notes.push(`Top DEX = largest by ${m.noun} over the last 30 days: ${m.topDex}.`);
          if (metricKey === 'oi') notes.push('Break in the source data: on Nov 11, 2026 hypeflows halved Hyperliquid, Bybit and Bitget OI overnight (HL 6.90B → 3.31B). Before that date its HL figure equals DefiLlama\'s two-sided OI (Oct 1: 8.38B vs 8.37B), so HL\'s share there is overstated. hl.eco view (default) reproduces hl.eco: HL and Bybit doubled from Nov 11, vs Binance, Bybit, OKX and Bitget — note hl.eco labels HL\'s 4.73B "one-sided" but it equals Hyperliquid\'s two-sided figure. hypeflows raw: as the API reports it, 8 CEXs. One-sided: HL, Bybit and Bitget halved before Nov 11 so the whole history is one-sided (the like-for-like view), 8 CEXs.');
          if (notes.length) chart.card.append(element('p', 'cl-note', notes.join(' ')));
          host.replaceChildren(chart.card);
          chart.draw();
        }
        build();
        return host;
      }
      group.body.append(venueCard('volume'), venueCard('oi'));
      group.body.append(sources(`<b>Source</b>: hypeflows.com /api/perp-data (the feed hl.eco/vs-cex uses), daily since Jan 1, 2024, complete UTC days through ${dateLabel(through, true)}: Hyperliquid (HIP-3 included) and Binance, Bybit, OKX, HTX, Coinbase International, Kraken, Bitfinex, Bitget. <b>Market share</b> = HL ÷ (HL + compared venues reporting that day); <b>direct ratio</b> = HL ÷ compared venues, HL excluded — each day's value, then a moving average over the chosen window (hl.eco's method, default 14 days; hypeflows instead divides rolling sums, which differs slightly). <b>DEXs</b>: open interest from DefiLlama's open-interest overview (perp DEXs, grouped by protocol); volume from CoinGecko exchange volume charts converted from BTC at Hyperliquid's BTC daily close, so DEX volume figures are approximate and cover the last 365 days. Coinbase International moved its perps to Deribit on Oct 1, 2026, so its data stops there. <b>Spike filter</b> (hl.eco's, applied to volume and to the hl.eco OI view): a day below half or above double both neighbouring days is replaced by their average; e.g. HL volume on Nov 29, 2026 ($2.82B) becomes $8.32B, which lifts the 14d volume share from 7.75% to 8.46%. hypeflows' latest row is a rolling 24h snapshot, included as hl.eco does. <b>Checked against hl.eco on Dec 11, 2026</b>: OI by venue matches exactly (HL 4.73B, Binance 23.03B, OKX 5.32B, Bybit 4.27B, Bitget 2.78B); aggregate OI share 11.7% vs hl.eco 11.5%, peak Oct 6 on both (12.8% vs 13.8%).`));
    } };
  }

  // ======================= Priority fees (hl.eco/priority-fees overview) =======================
  // Write priority = DefiLlama "Order Priority Fees" (queue-jump gas), read priority = "Gossip Priority Fees"
  // (data-read auction). Both are burnt. Revenue denominator = every revenue source incl. reserve yield, as hl.eco.
  async function loadPriority(refresh) {
    const [{ data, timestamp }, { data: s }] = await Promise.all([feed('claude-revenue', {}, refresh), feed('claude-supply', {}, refresh)]);
    return { through: data.through, timestamp, render(group) {
      const revTotal = row => REVENUE_SERIES.reduce((sum, ser) => sum + (row[ser.key] || 0), 0);
      const firstIndex = data.days.findIndex(row => (row.priority || 0) + (row.gossip || 0) > 0);
      if (firstIndex < 0) { group.body.append(note('DefiLlama has no priority-fee data yet.')); return; }
      const closeOf = date => s.prices[date]?.close;
      const base = data.days.slice(firstIndex).map(row => {
        const write = row.priority || 0, read = row.gossip || 0, close = closeOf(row.date);
        return { date: row.date, write, read, writeH: close ? write / close : null, readH: close ? read / close : null, revenue: revTotal(row) };
      });
      // Trailing averages over the last n days (only once n days exist).
      const trail = (i, n, fn) => i + 1 < n ? null : base.slice(i + 1 - n, i + 1).reduce((sum, r) => sum + fn(r), 0) / n;
      const shareOf = r => r.revenue > 0 ? 100 * (r.write + r.read) / r.revenue : null;
      const rows = base.map((r, i) => ({
        ...r,
        avg7: trail(i, 7, x => x.write + x.read),
        avg7H: trail(i, 7, x => (x.writeH ?? 0) + (x.readH ?? 0)),
        share: shareOf(r),
        share7: trail(i, 7, shareOf), share14: trail(i, 14, shareOf), share30: trail(i, 30, shareOf),
      }));
      const sumOf = (list, fn) => list.reduce((sum, r) => sum + fn(r), 0);
      const lastN = n => base.slice(-n);
      const write = sumOf(base, r => r.write), read = sumOf(base, r => r.read);
      const writeH = sumOf(base, r => r.writeH ?? 0), readH = sumOf(base, r => r.readH ?? 0);
      const avg7 = sumOf(lastN(7), r => r.write + r.read) / 7;
      const avg7H = sumOf(lastN(7), r => (r.writeH ?? 0) + (r.readH ?? 0)) / 7;
      const prior7 = base.length >= 14 ? sumOf(base.slice(-14, -7), r => r.write + r.read) / 7 : null;
      const share7 = 100 * sumOf(lastN(7), r => r.write + r.read) / sumOf(lastN(7), r => r.revenue);
      const latest = rows.at(-1);
      const through = dateLabel(data.through, true);

      group.body.append(tiles([
        { label: 'Total burned · all-time', value: usd(write + read), detail: `${hypeFull(writeH + readH)} · write + read priority`, accent: 'accent' },
        { label: 'Write priority', value: usd(write), detail: `${hypeFull(writeH)} · queue-jump gas, paid per fill` },
        { label: 'Read priority', value: usd(read), detail: `${hypeFull(readH)} · data-read auction` },
        { label: 'Share of protocol revenue · 7d', value: pct(share7 / 100, 1), detail: 'priority ÷ all HL revenue incl. reserve yield' },
      ]));
      group.body.append(tiles([
        { label: '7d trailing average', value: `${usd(avg7)} / day`, detail: `${hypeFull(avg7H)} / day · prior 7d ${usd(prior7)} / day`, accent: 'accent' },
        { label: 'Annualized · 7d avg × 365', value: usd(avg7 * 365), detail: `${hypeFull(avg7H * 365)} / yr at recent prices` },
        { label: 'Share of revenue · 7d avg', value: pct(latest.share7 / 100, 2), detail: `14d avg ${pct(latest.share14 / 100, 2)} · 30d avg ${pct(latest.share30 / 100, 2)}` },
        { label: 'Share of revenue · latest day', value: pct(latest.share / 100, 2), detail: `${dateLabel(latest.date, true)} · peak ${pct(Math.max(...rows.map(r => r.share ?? 0)) / 100, 1)}` },
      ]));

      const burned = flexChart({
        title: 'Priority burned since launch', note: 'Daily write + read priority burned, with the 7-day trailing average.',
        rows, grains: false, units: { usd: 'Burned $', hype: 'HYPE' },
        series: [
          { key: 'write', label: 'Write priority', color: '#50d2c1' },
          { key: 'read', label: 'Read priority', color: '#f08a5d' },
          { key: 'avg7', label: '7d trailing avg', color: '#fbbf24', line: true },
        ],
        value: (row, key, unit) => unit === 'hype' ? { write: row.writeH, read: row.readH, avg7: row.avg7H }[key] : row[key],
        format: (value, unit, full) => unit === 'hype' ? (full ? hypeFull(value) : compactCount(value)) : (full ? usdFull(value) : usd(value)),
        onDraw({ buckets, summary, foot, format }) {
          const total = buckets.reduce((sum, bk) => sum + (bk.raw.write ?? 0) + (bk.raw.read ?? 0), 0);
          const daily = bk => (bk.raw.write ?? 0) + (bk.raw.read ?? 0);
          const peak = buckets.reduce((best, bk) => !best || daily(bk) > daily(best) ? bk : best, null);
          const last = buckets.at(-1);
          summary.innerHTML = `<span class="cl-big">${format(total)}</span> &nbsp;priority burned in range · 7d avg <b>${format(last?.raw.avg7, true)}</b> / day`;
          foot.replaceChildren(...[['Total · in range', format(total, true), true], ['Latest day', format(last ? daily(last) : null, true)],
            ['Peak day', `${format(peak ? daily(peak) : null, true)} · ${peak ? dateLabel(peak.first, true) : ''}`], ['7d avg · annualized', format((last?.raw.avg7 ?? 0) * 365, true)]].map(([label, text, accent]) => {
            const cell = element('div', accent ? 'accent' : '');
            cell.append(element('span', '', label), element('strong', '', text));
            return cell;
          }));
        },
      });

      const shareChart = flexChart({
        title: 'Priority share of revenue', note: 'Daily priority ÷ all Hyperliquid revenue (reserve yield included), with trailing averages of the daily share.',
        rows, grains: false, agg: 'last', shape: 'lines', total: false, zeroBased: true,
        series: [
          { key: 'share', label: 'Daily', color: '#66dfbf' },
          { key: 'share7', label: '7d avg', color: '#fbbf24' },
          { key: 'share14', label: '14d avg', color: '#f08a5d' },
          { key: 'share30', label: '30d avg', color: '#818cf8' },
        ],
        format: value => Number.isFinite(value) ? `${value.toFixed(2)}%` : '—',
        onDraw({ buckets, summary, foot }) {
          const last = buckets.at(-1);
          const peak = buckets.reduce((best, bk) => !best || (bk.raw.share ?? 0) > (best.raw.share ?? 0) ? bk : best, null);
          const fmt = v => Number.isFinite(v) ? `${v.toFixed(2)}%` : '—';
          summary.innerHTML = `<span class="cl-big">${fmt(last?.raw.share)}</span> &nbsp;latest day · 7d avg <b>${fmt(last?.raw.share7)}</b>`;
          foot.replaceChildren(...[['7d avg', fmt(last?.raw.share7), true], ['14d avg', fmt(last?.raw.share14)], ['30d avg', fmt(last?.raw.share30)],
            ['Peak day', `${fmt(peak?.raw.share)} · ${peak ? dateLabel(peak.first, true) : ''}`]].map(([label, text, accent]) => {
            const cell = element('div', accent ? 'accent' : '');
            cell.append(element('span', '', label), element('strong', '', text));
            return cell;
          }));
        },
      });
      group.body.append(burned.card, shareChart.card);
      burned.draw();
      shareChart.draw();
      group.body.append(sources(`<b>Source</b>: DefiLlama's Hyperliquid revenue by label, complete UTC days from ${dateLabel(base[0].date, true)} through ${through}. Write priority = "Order Priority Fees", read priority = "Gossip Priority Fees". USD is the value when each fee was paid; HYPE = each day's USD ÷ that day's close (estimate). <b>7d trailing average</b> = the last 7 days' total ÷ 7; annualized = that × 365. <b>Share of revenue</b>: the 7d tile is 7-day priority ÷ 7-day revenue; the chart's 7d/14d/30d lines average the daily shares (hl.eco's method). Revenue = every source on the Revenue tab, reserve yield and HyperEVM gas included. Checked against hl.eco on Dec 9: totals within 0.5%, latest-day share 9.84% vs 9.82%, 14d avg 7.33% vs 7.33%.`));
    } };
  }

  // ======================= 5. Revenue (hl.eco/revenue daily section) =======================
  const REVENUE_SERIES = [
    { key: 'perp', label: 'Perps (native + HIP-3)', color: '#50d2c1' },
    { key: 'spot', label: 'Spot', color: '#38bdf8' },
    { key: 'outcome', label: 'HIP-4 outcome markets', color: '#e879f9' },
    { key: 'priority', label: 'Priority burns · orders', color: '#fbbf24' },
    { key: 'gossip', label: 'Priority burns · gossip', color: '#f59e0b' },
    { key: 'spotAuction', label: 'Spot auctions', color: '#fb923c' },
    { key: 'hyperevmGas', label: 'HyperEVM gas', color: '#818cf8' },
    { key: 'reserveYield', label: 'USDC reserve yield', color: '#a3e635' },
  ];

  async function loadRevenue(refresh) {
    const { data, timestamp } = await feed('claude-revenue', {}, refresh);
    return { through: data.through, timestamp, render(group) {
      const days = data.days;
      const totalOf = row => REVENUE_SERIES.reduce((sum, s) => sum + (row[s.key] || 0), 0);
      const allTime = days.reduce((sum, row) => sum + totalOf(row), 0);
      const last = n => days.slice(-n).reduce((sum, row) => sum + totalOf(row), 0);
      const ry = data.reserveYield;
      group.body.append(tiles([
        { label: 'All-time revenue', value: '$' + count(Math.round(allTime)), detail: `since ${dateLabel(days[0].date, true)}`, accent: 'accent' },
        { label: 'Annualized run-rate', value: usd(last(30) / 30 * 365), detail: 'trailing 30d × 365' },
        { label: 'Last 30 days', value: usd(last(30)), detail: `${usd(last(7))} last 7d` },
        { label: 'Avg / day', value: usd(allTime / days.length), detail: `${days.length} days tracked` },
      ]));
      // Growth, as hl.eco defines it: a trailing window against the window before it (YoY: last 30d vs the same 30 days a year earlier).
      const windowSum = (from, to) => days.slice(Math.max(0, days.length - to), days.length - from).reduce((sum, row) => sum + totalOf(row), 0);
      const growth = (now, before) => before > 0 ? now / before - 1 : null;
      const growthTile = (label, value, detail) => ({ label, value: Number.isFinite(value) ? signed(100 * value, v => `${v.toFixed(0)}%`) : '—', detail, accent: value >= 0 ? 'accent' : 'down' });
      group.body.append(tiles([
        growthTile('Growth · WoW', growth(last(7), windowSum(7, 14)), 'last 7d vs prior 7d'),
        growthTile('Growth · MoM', growth(last(30), windowSum(30, 60)), 'last 30d vs prior 30d'),
        growthTile('Growth · QoQ', growth(last(90), windowSum(90, 180)), 'last 90d vs prior 90d'),
        growthTile('Growth · YoY', days.length >= 395 ? growth(last(30), windowSum(365, 395)) : null, '30d vs same window last year'),
      ]));
      const pill = element('div', 'cl-pill');
      pill.innerHTML = `USDC reserve yield <b>${usd(ry.annualized)}</b> / yr · <b>${usd(ry.accrued)}</b> accrued since ${dateLabel(ry.since, true)}`;
      pill.title = `365.25 × latest daily charge ${usd(ry.latest?.interest)} at ${pct(ry.latest?.rate, 3)} on ${usd(ry.latest?.supply)} USDC · ${ry.days} days`;
      pill.title = 'Hyperliquid info API aqav2InterestHistory (active days), as hl.eco/reserve-yield-payments';
      // Priority fees (write + read): 7-day trailing average, annualized, and its share of revenue over the same 7 days.
      const priorityOf = row => (row.priority || 0) + (row.gossip || 0);
      const p7 = days.slice(-7).reduce((sum, row) => sum + priorityOf(row), 0);
      const pPrior7 = days.slice(-14, -7).reduce((sum, row) => sum + priorityOf(row), 0);
      const pShare7 = last(7) > 0 ? p7 / last(7) : null;
      const pShare30 = last(30) > 0 ? days.slice(-30).reduce((sum, row) => sum + priorityOf(row), 0) / last(30) : null;
      const pPill = element('div', 'cl-pill priority');
      pPill.innerHTML = `Priority fees <b>${usd(p7 / 7)}</b> / day 7d avg · <b>${usd(p7 / 7 * 365)}</b> / yr annualized · <b>${pct(pShare7, 1)}</b> of revenue (7d)`;
      pPill.title = `Write (order) + read (gossip) priority burns, DefiLlama, last 7 complete days through ${dateLabel(data.through, true)}. Prior 7d ${usd(pPrior7 / 7)} / day. Share = 7-day priority ÷ 7-day revenue (all sources incl. reserve yield); 30d share ${pct(pShare30, 1)}.`;
      const pills = element('div', 'cl-pills');
      pills.append(pill, pPill);
      group.body.append(pills);

      const composition = element('section', 'card cl-card');
      const compTitle = element('h3', '', 'Revenue composition');
      const compNote = element('p', 'card-note', '');
      const compBody = element('div');
      composition.append(compTitle, compNote, compBody);
      composition.hidden = true;
      let lastBuckets = [];
      function drawComposition(bucket) {
        const source = bucket ?? lastBuckets.at(-1);
        if (!source) return;
        const rows = REVENUE_SERIES.map(s => ({ label: s.label, color: s.color, value: source.raw[s.key] ?? 0 })).filter(r => r.value > 0).sort((a, b) => b.value - a.value);
        const total = rows.reduce((sum, r) => sum + r.value, 0);
        compNote.textContent = `Cumulative revenue by source from ${dateLabel(lastBuckets[0]?.first, true)} through ${dateLabel(source.last, true)}: ${usdFull(total)}. Hover the chart to move through time.`;
        compBody.replaceChildren(barList(rows, total, usd));
      }

      const chart = flexChart({
        title: 'Daily revenue', note: 'Stacked by source.',
        rows: days, series: REVENUE_SERIES, modes: ['stacked', 'share', 'cumulative'],
        ranges: { '30d': '30D', '90d': '90D', '180d': '180D', all: 'ALL' }, defaultRange: 'all',
        onHover: (bucket, state) => { if (state.mode === 'cumulative') drawComposition(bucket); },
        onDraw({ buckets, state, summary, foot, visible }) {
          title();
          const totalOf = row => visible.reduce((sum, key) => sum + (row[key] || 0), 0);
          lastBuckets = buckets;
          const total = buckets.reduce((sum, bk) => sum + bk.rows.reduce((acc, row) => acc + totalOf(row), 0), 0);
          const latest = buckets.at(-1);
          const latestTotal = latest ? latest.rows.reduce((acc, row) => acc + totalOf(row), 0) : null;
          const peak = buckets.reduce((best, bk) => {
            const v = bk.rows.reduce((acc, row) => acc + totalOf(row), 0);
            return !best || v > best.v ? { v, bk } : best;
          }, null);
          const noun = { daily: 'day', weekly: 'week', monthly: 'month' }[state.grain];
          summary.innerHTML = `<span class="cl-big">${usd(total)}</span> &nbsp;${visible.length < REVENUE_SERIES.length ? 'Selected sources' : 'Total'} · ${state.range === 'all' ? 'all-time' : state.range} · <b>${usd(latestTotal)}</b> latest ${noun}`;
          foot.replaceChildren(...[['Total · in range', usdFull(total), true], [`Latest ${noun}`, usdFull(latestTotal)], [`Peak ${noun}`, `${usdFull(peak?.v)}`]].map(([label, text, accent]) => {
            const cell = element('div', accent ? 'accent' : '');
            cell.append(element('span', '', label), element('strong', '', text));
            return cell;
          }));
          composition.hidden = state.mode !== 'cumulative';
          if (state.mode === 'cumulative') drawComposition(null);
        },
      });
      function title() {
        const word = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' }[chart?.state.grain ?? 'daily'];
        chart?.card.querySelector('h3') && (chart.card.querySelector('h3').textContent = `${word} revenue`);
      }
      group.body.append(chart.card, composition);
      chart.draw();
      group.body.append(sources(`<b>Sources.</b> Every source except reserve yield is DefiLlama's Hyperliquid revenue split by label (Perp Fees, Spot Fees, Outcome Fees, Order Priority Fees, Gossip Priority Fees, Spot Deployment Auction Burns), complete UTC days through ${dateLabel(data.through, true)}. HyperEVM gas is DefiLlama's HyperEVM (Hyperliquid L1) burn: base + priority fees, in USD per day; converted at each day's HYPE price it comes to within 0.3% of hypeburn.fun's on-chain total of HYPE burnt on HyperEVM. USDC reserve yield is Hyperliquid's own daily AQAv2 charge (info API <i>aqav2InterestHistory</i>, active days from ${dateLabel(ry.since, true)}), the record hl.eco uses. <b>Differences from hl.eco to expect:</b> DefiLlama counts the 99% of trading fees that funds HYPE buybacks (97% before 30 Aug 2025), while hl.eco also counts the ~1% HLP cut; DefiLlama does not split HIP-3 perps from native perps or list HIP-3 auctions; and DefiLlama only tracks priority fees from Apr 13, 2026 and spot auctions from Aug 2026.${data.unknownLabels.length ? ` Unmapped DefiLlama labels: ${data.unknownLabels.join(', ')}.` : ''}`));
      group.disposers.push(() => chart.dispose());
    } };
  }

  // ======================= trade[XYZ] (hl.eco/trade-xyz, plus my own trading-sessions view) =======================
  const XYZ_CLASSES = {
    stocks: ['Stocks', '#50d2c1'], indices: ['Indices', '#818cf8'], commodities: ['Commodities', '#fbbf24'],
    fx: ['FX', '#38bdf8'], preipo: ['Pre-IPO', '#e879f9'], other: ['Other', '#94a3b8'],
  };
  const footCells = (foot, items) => foot.replaceChildren(...items.map(([label, text, accent]) => {
    const cell = element('div', accent ? 'accent' : '');
    cell.append(element('span', '', label), element('strong', '', text));
    return cell;
  }));
  const total = (list, fn = x => x) => list.reduce((s, x) => s + (Number(fn(x)) || 0), 0);

  async function loadTradeXyz(refresh) {
    const { data, timestamp } = await feed('claude-trade-xyz', {}, refresh);
    const vol = data.volumeCandles?.length ? data.volumeCandles : data.volume;
    const fromCandles = vol === data.volumeCandles;
    const through = vol.at(-1)?.[0];
    return { through, timestamp, render(group) {
      const today = dayOf(Date.now());
      const live = data.assets.filter(a => !a.delisted);
      const vol24 = total(live, a => a.vol24);
      const oiNow = total(live, a => a.oi);
      const volAll = total(vol, r => r[1]);
      const last30 = rows => total(rows.slice(-30), r => r[1]);
      const peakOi = data.oi.reduce((best, r) => !best || r[1] > best[1] ? r : best, null);
      const tr = data.traders;
      const trackedHours = (Date.now() - tr.since) / 3_600_000;
      const cs = data.candleStatus;

      group.body.append(tiles([
        { label: 'Volume · 24h', value: usd(vol24), detail: `live rolling 24h · ${live.length} markets · ${dateLabel(through, true)}: ${usd(vol.at(-1)?.[1])}`, accent: 'accent' },
        { label: 'Open interest', value: usd(oiNow), detail: `live · peak ${usd(peakOi?.[1])} on ${peakOi ? dateLabel(peakOi[0], true) : '—'}` },
        { label: 'Volume · all-time', value: usd(volAll), detail: `since ${dateLabel(vol[0]?.[0], true)} · 7d ${usd(total(vol.slice(-7), r => r[1]))}` },
        { label: 'Fees · all-time', value: usd(data.feesAllTime), detail: `paid by traders · 30d ${usd(last30(data.fees))}` },
        { label: 'Revenue · all-time', value: usd(data.revenueAllTime), detail: `trade[XYZ]'s cut · ${pct(data.revenueAllTime / data.feesAllTime, 1)} of fees · 30d ${usd(last30(data.revenue))}` },
        { label: trackedHours >= 24 ? 'Active traders · 24h' : 'Active traders · tracked so far', value: count(tr.last24h), detail: `unique wallets · tracked since ${when(tr.since)}${tr.connected ? '' : ' · stream reconnecting'}` },
      ]));

      // ---- Volume, fees & revenue, open interest (DefiLlama) ----
      group.body.append(element('h3', 'cl-section', 'Volume, fees & revenue'));
      const volRows = vol.map(([date, volume], i, all) => ({
        date, volume, avg7: i >= 6 ? total(all.slice(i - 6, i + 1), r => r[1]) / 7 : null,
      }));
      const volume = flexChart({
        title: 'Daily volume', note: 'Notional traded on trade[XYZ] markets each UTC day, with the 7-day average.',
        rows: volRows, defaultRange: '180d',
        series: [{ key: 'volume', label: 'Volume', color: '#50d2c1' }, { key: 'avg7', label: '7d average / day', color: '#fbbf24', line: true, agg: 'last' }],
        onDraw({ buckets, summary, foot, format }) {
          const sumV = total(buckets, bk => bk.raw.volume);
          const peak = buckets.reduce((best, bk) => !best || (bk.raw.volume ?? 0) > (best.raw.volume ?? 0) ? bk : best, null);
          summary.innerHTML = `<span class="cl-big">${format(sumV)}</span> &nbsp;traded in range`;
          footCells(foot, [['Total · in range', format(sumV, true), true], ['Average per bar', format(sumV / Math.max(1, buckets.length), true)],
            ['Peak', `${format(peak?.raw.volume, true)} · ${peak ? dateLabel(peak.first, true) : ''}`], ['Latest 7d avg / day', format(buckets.at(-1)?.raw.avg7, true)]]);
        },
      });
      const split = new Map(data.toHyperliquid.map(([date, hl, ref]) => [date, { hl, ref }]));
      const revBy = new Map(data.revenue);
      const volBy = new Map(data.volume);
      const feeRows = data.fees.map(([date, fees]) => {
        const deployer = revBy.get(date) ?? 0, hl = split.get(date)?.hl ?? 0, ref = split.get(date)?.ref ?? 0;
        return { date, fees, deployer, hl, ref, volume: volBy.get(date) ?? 0 };
      });
      const feeChart = flexChart({
        title: 'Fees & revenue', note: 'Trading fees paid on trade[XYZ] markets, split by who keeps them.',
        rows: feeRows, defaultRange: '180d', modes: ['stacked', 'share', 'cumulative'],
        series: [
          { key: 'deployer', label: 'trade[XYZ] revenue', color: '#50d2c1' },
          { key: 'hl', label: 'To Hyperliquid', color: '#818cf8' },
          { key: 'ref', label: 'Referrals & discounts', color: '#f08a5d' },
        ],
        onDraw({ buckets, summary, foot, format }) {
          const fees = total(buckets, bk => bk.rows.reduce((s, r) => s + r.fees, 0));
          const rev = total(buckets, bk => bk.rows.reduce((s, r) => s + r.deployer, 0));
          const vol = total(buckets, bk => bk.rows.reduce((s, r) => s + r.volume, 0));
          summary.innerHTML = `<span class="cl-big">${usd(fees)}</span> &nbsp;fees in range · revenue <b>${usd(rev)}</b>`;
          footCells(foot, [['Fees · in range', usdFull(fees), true], ['trade[XYZ] revenue', `${usdFull(rev)} · ${pct(rev / fees, 1)}`],
            ['Fee rate', vol > 0 ? `${(fees / vol * 1e4).toFixed(2)} bps of volume` : '—'], ['Revenue per $1M traded', vol > 0 ? usdFull(rev / vol * 1e6) : '—']]);
        },
      });
      const oiChart = flexChart({
        title: 'Open interest', note: 'Total open interest across trade[XYZ] markets (DefiLlama daily snapshot; the tile above is live).',
        rows: data.oi.map(([date, oi]) => ({ date, oi })), agg: 'last', shape: 'lines', defaultRange: '180d', total: false,
        series: [{ key: 'oi', label: 'Open interest', color: '#818cf8' }],
        onDraw({ buckets, summary, foot, format }) {
          const last = buckets.at(-1), first = buckets[0];
          const peak = buckets.reduce((best, bk) => !best || (bk.raw.oi ?? 0) > (best.raw.oi ?? 0) ? bk : best, null);
          summary.innerHTML = `<span class="cl-big">${format(last?.raw.oi)}</span> &nbsp;latest · live now <b>${usd(oiNow)}</b>`;
          footCells(foot, [['Latest', format(last?.raw.oi, true), true], ['Change in range', first?.raw.oi ? signed(last.raw.oi / first.raw.oi - 1, v => pct(v, 1)) : '—'],
            ['Peak', `${format(peak?.raw.oi, true)} · ${peak ? dateLabel(peak.first, true) : ''}`]]);
        },
      });
      group.body.append(volume.card, feeChart.card, oiChart.card);
      volume.draw(); feeChart.draw(); oiChart.draw();
      group.disposers.push(() => { volume.dispose(); feeChart.dispose(); oiChart.dispose(); });

      // ---- Active traders (own tracker) ----
      group.body.append(element('h3', 'cl-section', 'Active traders'));
      const traderDays = tr.days.filter(d => d.traders > 0);
      if (traderDays.length >= 2) {
        const traders = flexChart({
          title: 'Active traders', note: 'Unique wallets on either side of a trade[XYZ] fill, per UTC day, with rolling 7-day (WAU) and 30-day (MAU) uniques.',
          rows: traderDays, grains: false, agg: 'last', total: false,
          series: [{ key: 'traders', label: 'Daily (DAU)', color: '#50d2c1' }, { key: 'wau', label: '7d unique', color: '#fbbf24', line: true }, { key: 'mau', label: '30d unique', color: '#818cf8', line: true }],
          format: (value, unit, full) => Number.isFinite(value) ? (full ? count(value) : compactCount(value)) : '—',
          onDraw({ buckets, summary, foot }) {
            const last = buckets.at(-1);
            const peak = buckets.reduce((best, bk) => !best || (bk.raw.traders ?? 0) > (best.raw.traders ?? 0) ? bk : best, null);
            const partial = buckets.filter(bk => bk.rows.some(r => r.coverage < 0.99 && r.date !== today)).length;
            summary.innerHTML = `<span class="cl-big">${count(last?.raw.traders)}</span> &nbsp;${last?.first === today ? 'today so far' : 'latest day'}${partial ? ` · ${partial} day(s) with stream gaps (undercounted)` : ''}`;
            footCells(foot, [['Last 24h', count(tr.last24h), true], ['Peak day', `${count(peak?.raw.traders)} · ${peak ? dateLabel(peak.first, true) : ''}`],
              ['Wallets seen since tracking', count(tr.lifetime)]]);
          },
        });
        group.body.append(traders.card);
        traders.draw();
        group.disposers.push(() => traders.dispose());
      } else {
        group.body.append(tiles([
          { label: 'Unique wallets · last 24h', value: count(tr.last24h), detail: trackedHours < 24 ? `only ${trackedHours.toFixed(1)}h tracked so far` : 'rolling 24h', accent: 'accent' },
          { label: 'Today so far (UTC)', value: count(traderDays.at(-1)?.traders), detail: dateLabel(today, true) },
          { label: 'Wallets seen since tracking', value: count(tr.lifetime), detail: `since ${when(tr.since)}` },
          { label: 'Markets streamed', value: count(tr.coins), detail: tr.connected ? 'live websocket connected' : 'reconnecting' },
        ]));
        group.body.append(note('The daily active-traders chart fills in from here on: one bar per UTC day, plus 7-day and 30-day unique wallets once that many days are tracked. No free source has trade[XYZ] trader history (hl.eco uses a paid indexer), so it starts from when this dashboard began counting.'));
      }

      // ---- Assets: what traders are trading ----
      group.body.append(element('h3', 'cl-section', 'What traders are trading'));
      group.body.append(assetsCard(data, live, today));
      const mix = classMixChart(data, today);
      if (mix) { group.body.append(mix.card); mix.draw(); group.disposers.push(() => mix.dispose()); }

      // ---- Sessions ----
      group.body.append(element('h3', 'cl-section', 'Trading sessions'));
      group.body.append(sessionsCard(data));

      const candleNote = cs.loading ? ` Per-asset history is still loading from Hyperliquid (${cs.done}/${cs.total} requests); press Refresh in a few minutes.` : '';
      group.body.append(sources(`<b>Volume</b>${fromCandles ? ': the sum of Hyperliquid daily candles across every trade[XYZ] market (size × average of open/high/low/close), from the first listing on Oct 13, 2025. Checked against hl.eco on Dec 11: all-time $819.5B vs $818.15B, 7d $22.46B vs $22.4B. DefiLlama reports ~3% less and starts Nov 1, 2025.' : ': DefiLlama (per-asset history still loading).'} <b>Fees, revenue, OI</b>: DefiLlama's trade[XYZ] adapter (complete UTC days through ${dateLabel(through, true)}): volume = notional traded; fees = all trading fees paid on trade[XYZ] markets; revenue = "Perps Fees To Deployer" (trade[XYZ]'s share after Hyperliquid's cut, referrals and discounts); "To Hyperliquid" and "Referrals & discounts" are DefiLlama's supply-side labels. 24h volume and live OI are Hyperliquid's own figures (info API <i>metaAndAssetCtxs</i>, dex "xyz"; OI = contracts × mark price). <b>Per-asset volume</b> (7D/30D/90D/All, class mix, sessions) is approximate: Hyperliquid candles give size traded per day or hour, valued at the candle's average of open/high/low/close. Summed across all markets it lands within ±1% of DefiLlama's daily total (checked Dec 7–9: +0.9%, −0.6%, +0.02%). The 24H column uses Hyperliquid's exact rolling 24h notional. Trade counts are exact (candle <i>n</i>). Asset classes are Hyperliquid's own <i>perpCategories</i>. <b>Active traders</b>: counted by this dashboard from Hyperliquid's public trade stream (both wallets of every fill, market makers included), since ${when(tr.since)}; days when the server was off are undercounted and flagged.${candleNote}`));
    } };
  }

  // Per-asset table with a time window and class filter; columns sort on click.
  function assetsCard(data, live, today) {
    const card = element('section', 'card cl-card wide');
    const head = element('div', 'cl-head');
    const headText = element('div');
    headText.append(element('h3', '', 'Volume by asset'), element('p', 'card-note', 'Which markets traders are using. Δ share compares with the window before it, so climbers stand out.'));
    const controls = element('div', 'cl-controls');
    head.append(headText, controls);
    const classes = element('div');
    const scroll = element('div', 'cl-scroll');
    const status = element('p', 'cl-note');
    card.append(head, classes, scroll, status);
    const state = { window: '7d', cls: 'all', sort: 'volume', dir: 'desc' };
    const windows = { '24h': '24H', '7d': '7D', '30d': '30D', '90d': '90D', all: 'All' };
    controls.append(toggle(windows, state.window, 'Window', value => { state.window = value; draw(); }));
    const clsOptions = { all: 'All', ...Object.fromEntries(Object.entries(XYZ_CLASSES).filter(([k]) => data.assets.some(a => a.cls === k)).map(([k, [label]]) => [k, label])) };
    controls.append(toggle(clsOptions, state.cls, 'Asset class', value => { state.cls = value; draw(); }));
    const byCoin = new Map(data.assets.map(a => [a.coin, a]));
    const lastDay = dayOf(Date.now() - DAY);

    function windowSum(coin, fromDay, toDay) {
      const d = data.daily[coin];
      if (!d) return 0;
      const startT = utc(d.start);
      let s = 0;
      for (let t = Math.max(utc(fromDay), startT); t <= utc(toDay); t += DAY) s += d.values[Math.round((t - startT) / DAY)] ?? 0;
      return s;
    }
    function draw() {
      const n = { '7d': 7, '30d': 30, '90d': 90 }[state.window];
      const rows = data.assets.map(a => {
        let volume, prior = null;
        if (state.window === '24h') volume = a.vol24;
        else if (state.window === 'all') volume = windowSum(a.coin, '2020-01-01', lastDay);
        else {
          volume = windowSum(a.coin, dayOf(utc(lastDay) - (n - 1) * DAY), lastDay);
          prior = windowSum(a.coin, dayOf(utc(lastDay) - (2 * n - 1) * DAY), dayOf(utc(lastDay) - n * DAY));
        }
        return { ...a, volume, prior };
      }).filter(r => r.volume > 0 || (state.window === '24h' && !r.delisted));
      const all = total(rows, r => r.volume);
      const allPrior = total(rows, r => r.prior);
      for (const r of rows) {
        r.share = all > 0 ? r.volume / all : 0;
        r.delta = r.prior !== null && allPrior > 0 ? r.share - r.prior / allPrior : null;
        r.change = r.prev > 0 ? r.mark / r.prev - 1 : null;
      }
      // Class split for the window.
      const sums = {};
      for (const r of rows) sums[r.cls] = (sums[r.cls] ?? 0) + r.volume;
      classes.replaceChildren(barList(Object.entries(sums).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: XYZ_CLASSES[k]?.[0] ?? k, color: XYZ_CLASSES[k]?.[1] ?? '#94a3b8', value: v })), all, usd));
      const shown = rows.filter(r => state.cls === 'all' || r.cls === state.cls);
      const dir = state.dir === 'asc' ? 1 : -1;
      shown.sort((a, b) => dir * (state.sort === 'name' ? a.name.localeCompare(b.name) : (a[state.sort] ?? -Infinity) - (b[state.sort] ?? -Infinity)));
      const table = element('table', 'cl-table cl-xyz');
      const cols = [['rank', '#'], ['name', 'Asset'], ['cls', 'Class'], ['volume', `Volume · ${windows[state.window]}`], ['share', 'Share'], ['delta', 'Δ share'], ['oi', 'OI now'], ['change', '24h price']];
      const tr = element('tr');
      for (const [key, label] of cols) {
        const th = element('th', '', label);
        if (key === state.sort) th.dataset.sort = state.dir;
        if (key !== 'rank') th.addEventListener('click', () => {
          if (state.sort === key) state.dir = state.dir === 'desc' ? 'asc' : 'desc';
          else { state.sort = key; state.dir = key === 'name' || key === 'cls' ? 'asc' : 'desc'; }
          draw();
        });
        tr.append(th);
      }
      const thead = element('thead');
      thead.append(tr);
      const tbody = element('tbody');
      shown.forEach((r, i) => {
        const row = element('tr');
        const cell = (text, cls = '') => { const td = element('td', cls, text); row.append(td); return td; };
        cell(String(i + 1));
        const name = cell('');
        const sw = element('i');
        sw.style.background = XYZ_CLASSES[r.cls]?.[1] ?? '#94a3b8';
        name.append(sw, r.name + (r.delisted ? ' (delisted)' : ''));
        cell(XYZ_CLASSES[r.cls]?.[0] ?? r.cls);
        cell(usd(r.volume)).title = usdFull(r.volume);
        cell(pct(r.share, 2));
        cell(r.delta === null ? '—' : `${r.delta >= 0 ? '+' : '−'}${(Math.abs(r.delta) * 100).toFixed(2)} pts`, r.delta > 0.0005 ? 'up' : r.delta < -0.0005 ? 'down' : '');
        cell(r.delisted ? '—' : usd(r.oi));
        cell(r.change === null || r.delisted ? '—' : signed(r.change, v => pct(v, 2)), r.change > 0 ? 'up' : r.change < 0 ? 'down' : '');
        tbody.append(row);
      });
      const foot = element('tr', 'total');
      for (const text of ['', `${shown.length} markets`, '', usd(total(shown, r => r.volume)), pct(total(shown, r => r.share), 1), '', usd(total(shown.filter(r => !r.delisted), r => r.oi)), '']) foot.append(element('td', '', text));
      tbody.append(foot);
      table.append(thead, tbody);
      scroll.replaceChildren(table);
      const cs = data.candleStatus;
      status.textContent = state.window === '24h'
        ? 'Hyperliquid rolling 24h notional (exact).'
        : `Complete UTC days through ${dateLabel(lastDay, true)}, from Hyperliquid candles (≈ ±1%).${cs.loading ? ` Still loading per-asset history (${cs.done}/${cs.total}); totals may be short until it finishes.` : ''}`;
    }
    draw();
    return card;
  }

  // Volume by asset class over time (share view shows what traders have moved into).
  function classMixChart(data, today) {
    const byDay = new Map();
    const assetCls = new Map(data.assets.map(a => [a.coin, a.cls]));
    for (const [coin, d] of Object.entries(data.daily)) {
      const cls = assetCls.get(coin) ?? 'other';
      d.values.forEach((v, i) => {
        const date = dayOf(utc(d.start) + i * DAY);
        if (date >= today) return;
        const row = byDay.get(date) ?? { date };
        row[cls] = (row[cls] ?? 0) + v;
        byDay.set(date, row);
      });
    }
    const rows = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
    if (rows.length < 2) return null;
    const keys = Object.keys(XYZ_CLASSES).filter(k => rows.some(r => r[k] > 0));
    return flexChart({
      title: 'Volume by asset class', note: 'Daily volume per asset class (≈, from candles). Share % shows how the mix is shifting.',
      rows, modes: ['share', 'stacked', 'cumulative'], defaultRange: '90d',
      series: keys.map(k => ({ key: k, label: XYZ_CLASSES[k][0], color: XYZ_CLASSES[k][1] })),
    });
  }

  // My own sessions view: weekday × hour heatmap in a chosen time zone, plus a table of market sessions
  // (US hours in New York time) comparing each session's share of volume with its share of the clock.
  function sessionsCard(data) {
    const card = element('section', 'card cl-card wide');
    const head = element('div', 'cl-head');
    const headText = element('div');
    headText.append(element('h3', '', 'When trade[XYZ] trades'), element('p', 'card-note', 'Average activity per hour, by weekday and hour of day. Hover a cell for details.'));
    const controls = element('div', 'cl-controls');
    head.append(headText, controls);
    const summary = element('div', 'cl-sub');
    const heat = element('div', 'cl-heat');
    const info = element('div', 'cl-sub');
    const scale = element('div', 'cl-scale');
    const sessHost = element('div');
    const status = element('p', 'cl-note');
    card.append(head, summary, heat, info, scale, sessHost, status);
    const tzName = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const state = { metric: 'volume', tz: 'America/New_York', days: 30, filter: 'all' };
    controls.append(toggle({ volume: 'Volume', trades: 'Trades', traders: 'Traders' }, state.metric, 'Metric', value => { state.metric = value; draw(); }));
    controls.append(toggle({ 'America/New_York': 'New York', UTC: 'UTC', [tzName]: 'Local' }, state.tz, 'Time zone', value => { state.tz = value; draw(); }));
    controls.append(toggle({ 7: '7D', 30: '30D', 90: '90D' }, String(state.days), 'Range', value => { state.days = Number(value); draw(); }));
    const select = element('select');
    select.setAttribute('aria-label', 'Markets');
    const addOption = (value, label) => { const o = element('option', '', label); o.value = value; select.append(o); };
    addOption('all', 'All markets');
    for (const [k, [label]] of Object.entries(XYZ_CLASSES)) if (data.byClass[k]) addOption(`class:${k}`, label);
    for (const coin of data.top) addOption(`coin:${coin}`, coin.replace(/^xyz:/, ''));
    select.addEventListener('change', () => { state.filter = select.value; draw(); });
    controls.append(select);

    const parts = new Map();
    const partsOf = (t, tz) => {
      const key = `${tz}|${t}`;
      let hit = parts.get(key);
      if (!hit) {
        const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(t));
        const wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(f.find(p => p.type === 'weekday').value);
        hit = [wd, Number(f.find(p => p.type === 'hour').value) % 24];
        parts.set(key, hit);
      }
      return hit;
    };
    const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    // Sessions in New York time. The 9:00 hour holds the 9:30 open; weekend runs Fri 20:00 to Sun 18:00 (futures reopen).
    const sessionOf = (wd, h) => {
      if (wd === 5 || (wd === 4 && h >= 20) || (wd === 6 && h < 18)) return 'weekend';
      if (wd <= 4 && h >= 9 && h < 16) return 'cash';
      if (wd <= 4 && h >= 4 && h < 9) return 'pre';
      if (wd <= 4 && h >= 16 && h < 20) return 'after';
      return 'overnight';
    };
    const SESSIONS = [
      ['cash', 'US market hours', 'Mon–Fri 9:00–16:00 ET'],
      ['pre', 'US pre-market · Europe', 'Mon–Fri 4:00–9:00 ET'],
      ['after', 'US after-hours', 'Mon–Fri 16:00–20:00 ET'],
      ['overnight', 'Overnight · Asia', 'Sun–Thu 20:00–4:00 ET'],
      ['weekend', 'Weekend (US closed)', 'Fri 20:00 – Sun 18:00 ET'],
    ];

    function series() {
      const now = Math.floor(Date.now() / 3_600_000) * 3_600_000;
      const from = now - state.days * DAY;
      if (state.metric === 'traders') {
        return { points: data.traders.hours.filter(([t]) => t >= from && t < now), fmt: v => count(Math.round(v)), label: 'unique traders' };
      }
      let src;
      if (state.filter === 'all') {
        src = { volume: new Array(data.hours.length).fill(0), trades: new Array(data.hours.length).fill(0) };
        for (const c of Object.values(data.byClass)) c[state.metric].forEach((v, i) => { src[state.metric][i] += v; });
      } else if (state.filter.startsWith('class:')) src = data.byClass[state.filter.slice(6)];
      else src = data.byAsset[state.filter.slice(5)];
      const values = src?.[state.metric] ?? [];
      const points = data.hours.map((t, i) => [t, values[i] ?? 0]).filter(([t]) => t >= from && t < now);
      return state.metric === 'volume' ? { points, fmt: usd, label: 'volume' } : { points, fmt: v => count(Math.round(v)), label: 'trades' };
    }

    function draw() {
      select.disabled = state.metric === 'traders';
      const { points, fmt, label } = series();
      const tzShort = state.tz === 'UTC' ? 'UTC' : state.tz === 'America/New_York' ? 'ET' : 'local';
      const sumGrid = Array.from({ length: 7 }, () => new Array(24).fill(0));
      const nGrid = Array.from({ length: 7 }, () => new Array(24).fill(0));
      const sess = Object.fromEntries(SESSIONS.map(([k]) => [k, { sum: 0, hours: 0 }]));
      for (const [t, v] of points) {
        const [wd, h] = partsOf(t, state.tz);
        sumGrid[wd][h] += v;
        nGrid[wd][h] += 1;
        const [nwd, nh] = partsOf(t, 'America/New_York');
        const s = sess[sessionOf(nwd, nh)];
        s.sum += v;
        s.hours += 1;
      }
      const grand = total(points, p => p[1]);
      const meanHour = points.length ? grand / points.length : 0;
      const avg = (wd, h) => nGrid[wd][h] ? sumGrid[wd][h] / nGrid[wd][h] : null;
      let max = 0, best = null;
      for (let wd = 0; wd < 7; wd++) for (let h = 0; h < 24; h++) { const a = avg(wd, h); if (a !== null && a > max) { max = a; best = [wd, h]; } }
      heat.replaceChildren(element('span'), ...Array.from({ length: 24 }, (_, h) => element('span', '', h % 3 === 0 ? String(h).padStart(2, '0') : '')));
      const hourLabel = h => `${String(h).padStart(2, '0')}:00–${String((h + 1) % 24).padStart(2, '0')}:00 ${tzShort}`;
      const describe = (wd, h) => {
        const a = avg(wd, h);
        info.innerHTML = a === null ? `${DAYS[wd]} ${hourLabel(h)} · no data` : `<b>${DAYS[wd]} ${hourLabel(h)}</b> · ${fmt(a)} ${label} per hour on average · <b>${meanHour > 0 ? (a / meanHour).toFixed(2) : '—'}×</b> the average hour · ${nGrid[wd][h]} hour${nGrid[wd][h] === 1 ? '' : 's'} sampled`;
      };
      for (let wd = 0; wd < 7; wd++) {
        heat.append(element('span', 'day', DAYS[wd]));
        for (let h = 0; h < 24; h++) {
          const a = avg(wd, h);
          const cell = element('i');
          const r = a === null || max <= 0 ? 0 : a / max;
          cell.style.background = a === null ? 'transparent' : `rgba(102, 223, 191, ${(0.06 + 0.94 * r).toFixed(3)})`;
          cell.addEventListener('mouseenter', () => describe(wd, h));
          heat.append(cell);
        }
      }
      if (best) describe(...best);
      else info.textContent = '';
      scale.innerHTML = `<span>low</span><b style="background: linear-gradient(90deg, rgba(102,223,191,.06), rgba(102,223,191,1))"></b><span>high · ${fmt(max)} per hour</span>`;
      summary.innerHTML = points.length
        ? `<span class="cl-big">${best ? `${DAYS[best[0]]} ${String(best[1]).padStart(2, '0')}:00 ${tzShort}` : '—'}</span> &nbsp;busiest hour · ${fmt(max)} ${label} per hour, <b>${meanHour > 0 ? (max / meanHour).toFixed(1) : '—'}×</b> the average hour`
        : 'No data in this range yet.';

      const table = element('table', 'cl-table cl-sess');
      const thead = element('thead');
      const htr = element('tr');
      for (const text of ['Session', 'When', `Share of ${label}`, 'Share of time', 'Intensity', `Avg ${label} / hour`]) htr.append(element('th', '', text));
      thead.append(htr);
      const tbody = element('tbody');
      const allHours = total(Object.values(sess), s => s.hours);
      const ranked = SESSIONS.map(([k, name, when]) => ({ k, name, when, ...sess[k] })).sort((a, b) => (b.hours ? b.sum / b.hours : 0) - (a.hours ? a.sum / a.hours : 0));
      for (const s of ranked) {
        const row = element('tr');
        const intensity = s.hours && meanHour > 0 ? (s.sum / s.hours) / meanHour : null;
        for (const [text, cls] of [[s.name], [s.when], [pct(grand > 0 ? s.sum / grand : null, 1)], [pct(allHours > 0 ? s.hours / allHours : null, 1)],
          [intensity === null ? '—' : `${intensity.toFixed(2)}×`, intensity > 1.05 ? 'up' : intensity < 0.95 ? 'down' : ''], [s.hours ? fmt(s.sum / s.hours) : '—']]) row.append(element('td', cls || '', text));
        tbody.append(row);
      }
      table.classList.add('cl-xyz');
      table.append(thead, tbody);
      sessHost.replaceChildren(table);
      const cs = data.candleStatus;
      status.textContent = state.metric === 'traders'
        ? `Unique wallets per hour from this dashboard's trade-stream tracker (since ${when(data.traders.since)}); all markets only.`
        : `Intensity = a session's share of ${label} ÷ its share of the clock (1.00× = an average hour). Sessions use New York time whatever zone the heatmap shows. Volume from Hyperliquid hourly candles (≈ ±1%); trades exact. Current hour excluded.${cs.loading ? ` Hourly history still loading (${cs.done}/${cs.total}).` : ''}`;
    }
    draw();
    return card;
  }

  // A standard daily chart with the usual summary line and footer: total in range, average per bar, peak, latest.
  function dailyChart({ title, note: noteText, rows, series, format = usd, fmtFull = usdFull, agg, word = 'in range', modes, defaultRange = '180d', shape, grains }) {
    const chart = flexChart({
      title, note: noteText, rows, series, agg, modes, defaultRange, shape, grains,
      format: (value, unit, full) => full ? fmtFull(value) : format(value),
      onDraw({ buckets, summary, foot }) {
        const keys = series.filter(s => !s.line).map(s => s.key);
        const sumOf = bk => keys.reduce((s, k) => s + (bk.raw[k] ?? 0), 0);
        const peak = buckets.reduce((best, bk) => !best || sumOf(bk) > sumOf(best) ? bk : best, null);
        const last = buckets.at(-1);
        if (agg === 'last') {
          summary.innerHTML = `<span class="cl-big">${format(last ? sumOf(last) : null)}</span> &nbsp;latest`;
          footCells(foot, [['Latest', fmtFull(last ? sumOf(last) : null), true], ['Peak', `${fmtFull(peak ? sumOf(peak) : null)} · ${peak ? dateLabel(peak.first, true) : ''}`],
            ['Average per bar', fmtFull(total(buckets, sumOf) / Math.max(1, buckets.length))]]);
          return;
        }
        const all = total(buckets, sumOf);
        summary.innerHTML = `<span class="cl-big">${format(all)}</span> &nbsp;${word}`;
        footCells(foot, [['Total · in range', fmtFull(all), true], ['Average per bar', fmtFull(all / Math.max(1, buckets.length))],
          ['Peak', `${fmtFull(peak ? sumOf(peak) : null)} · ${peak ? dateLabel(peak.first, true) : ''}`], ['Latest', fmtFull(last ? sumOf(last) : null)]]);
      },
    });
    return chart;
  }
  const countFmt = value => Number.isFinite(value) ? compactCount(value) : '—';
  const countFull = value => Number.isFinite(value) ? count(Math.round(value)) : '—';
  const PALETTE = ['#50d2c1', '#818cf8', '#fbbf24', '#f08a5d', '#38bdf8', '#e879f9', '#a3e635', '#f472b6', '#2dd4bf', '#facc15', '#c084fc', '#fb7185', '#4ade80', '#60a5fa', '#94a3b8'];
  const mount = (group, ...charts) => {
    for (const c of charts) { if (!c) continue; group.body.append(c.card); c.draw(); group.disposers.push(() => c.dispose()); }
  };
  // Click-to-toggle chips (multi-select); onChange gets the selected Set.
  function chips(items, label, onChange) {
    const host = element('div', 'cl-legend cl-picks');
    const selected = new Set(items.map(i => i.key));
    host.append(element('span', '', `${label}:`));
    const all = element('button', 'cl-expand', 'All');
    all.type = 'button';
    all.style.width = 'auto';
    all.style.padding = '0 6px';
    all.addEventListener('click', () => { items.forEach(i => selected.add(i.key)); paint(); onChange(selected); });
    host.append(all);
    const buttonsByKey = new Map();
    for (const item of items) {
      const b = element('button', 'chip');
      b.type = 'button';
      const sw = element('i');
      sw.style.background = item.color;
      b.append(sw, item.label);
      b.style.cssText = 'display:inline-flex;gap:6px;align-items:center;border:1px solid var(--stroke);background:var(--inset);color:var(--text);border-radius:6px;padding:3px 8px;font-size:.74rem;cursor:pointer';
      b.addEventListener('click', event => {
        if (event.shiftKey || selected.size === items.length) { selected.clear(); selected.add(item.key); }
        else if (selected.has(item.key)) { if (selected.size > 1) selected.delete(item.key); }
        else selected.add(item.key);
        paint();
        onChange(selected);
      });
      buttonsByKey.set(item.key, b);
      host.append(b);
    }
    function paint() { for (const [key, b] of buttonsByKey) b.style.opacity = selected.has(key) ? '1' : '.38'; }
    paint();
    return { host, selected };
  }

  // ======================= Builder codes (hl.eco builder-codes) =======================
  function renderBuilderFills(group, data) {
    const fills = data.fills;
    const tIndex = new Map(data.days.map((d, i) => [d, i]));
    const tAt = (arr, date) => { const i = tIndex.get(date); return i === undefined ? null : (Number(arr?.[i]) || null); };
    const direct = data.apps.find(a => a.kind === 'direct');
    const nameOf = a => data.names[a] || `${a.slice(0, 6)}…${a.slice(-4)}`;
    const dayTotal = (d, k) => Object.values(d.b).reduce((s, v) => s + v[k], 0);
    // Top builders by fees over the last 30 days get their own colour; the rest are "Other builders".
    const last30 = fills.slice(-30);
    const fee30 = new Map();
    for (const d of last30) for (const [a, v] of Object.entries(d.b)) fee30.set(a, (fee30.get(a) ?? 0) + v[1]);
    const allFee = new Map();
    for (const d of fills) for (const [a, v] of Object.entries(d.b)) allFee.set(a, (allFee.get(a) ?? 0) + v[1]);
    const top = [...fee30].sort((x, y) => y[1] - x[1]).slice(0, 15).map(([a]) => a);
    const OTHER = 'other';
    const colorOf = new Map(top.map((a, i) => [a, PALETTE[i % PALETTE.length]]));
    colorOf.set(OTHER, '#475569');
    const items = [...top.map(a => ({ key: a, label: nameOf(a), color: colorOf.get(a) })), { key: OTHER, label: 'Other builders', color: '#475569' }];
    const groupOf = a => top.includes(a) ? a : OTHER;
    const last = fills.at(-1);
    const latestDate = last.date;
    const hlVol = tAt(data.chain.volume, latestDate);
    const sinceSep = fills.filter(d => d.date >= '2025-09-01').reduce((s, d) => s + d.fresh, 0);
    const avg30 = last30.reduce((s, d) => s + dayTotal(d, 1), 0) / Math.max(1, last30.length);
    const fmtPct = v => Number.isFinite(v) ? `${v.toFixed(1)}%` : '—';

    group.body.append(tiles([
      { label: `Builder fees since ${dateLabel(fills[0].date, true)}`, value: usd(fills.reduce((s, d) => s + dayTotal(d, 1), 0)), detail: `${allFee.size} builders with fills · 30d avg ${usd(avg30)} / day`, accent: 'accent' },
      { label: `Builder fees · ${dateLabel(latestDate, true)}`, value: usd(dayTotal(last, 1)), detail: `${Object.keys(last.b).length} of the ${Object.keys(data.names).length - 1} tracked builders active` },
      { label: `Traders via builder codes · ${dateLabel(latestDate, true)}`, value: count(last.traders), detail: 'unique wallets across all builders' },
      { label: `Share of HL volume · ${dateLabel(latestDate, true)}`, value: hlVol ? pct(dayTotal(last, 0) / hlVol, 1) : '—', detail: `${usd(dayTotal(last, 0))} of ${usd(hlVol)}` },
      { label: `New traders · ${dateLabel(latestDate, true)}`, value: count(last.fresh), detail: `at least ${compactCount(sinceSep)} onboarded since Sep 1, 2025` },
    ]));
    const cut = fills.filter(d => d.est);
    if (cut.length) group.body.append(note(`Estimated days: on ${cut.length} days (${cut.length > 6 ? `mostly ${dateLabel(cut[Math.floor(cut.length * 0.3)].date, true)} – ${dateLabel(cut.at(-1).date, true)}` : cut.map(d => dateLabel(d.date, true)).join(', ')}) Hyperliquid published its builder files cut short, holding only ${Math.round(100 * Math.min(...cut.filter(d => d.cover > 0).map(d => d.cover)))}–${Math.round(100 * Math.max(...cut.map(d => d.cover)))}% of the day${cut.some(d => d.cover === 0) ? ` (and on ${cut.filter(d => d.cover === 0).map(d => dateLabel(d.date, true)).join(', ')} it published none)` : ''}. On those days the builders Tehcscreener tracks (the largest ones) use Tehcscreener's numbers, which match Hyperliquid's files exactly on complete days, every other builder's volume and fees are scaled up by the missing share, and the day's traders add the wallets Tehcscreener shows were missing, so those days are approximate (traders a little low). Wallets that only traded in the missing hours are never seen, so the onboarded total is a lower bound.`));
    if (data.live24?.current) {
      const c = data.live24.current;
      group.body.append(note(`Live, last 24h (Hypedexer): builder fees ${usd(c.totalBuilderFees)} · ${count(c.uniqueUsers)} traders · ${count(c.uniqueBuilders)} builders · ${usd(c.totalVolume)} volume. All Hyperliquid: ${count(data.activeTraders24h)} active traders.`));
    }

    const picker = chips(items, 'Builders', () => redraw());
    group.body.append(picker.host);
    const holder = element('div');
    group.body.append(holder);
    let live = [];
    function redraw() {
      for (const c of live) c.dispose();
      live = [];
      holder.replaceChildren();
      const set = picker.selected;
      const series = items.filter(i => set.has(i.key));
      const rowsOf = k => fills.map(d => {
        const row = { date: d.date };
        for (const [a, v] of Object.entries(d.b)) { const g = groupOf(a); if (set.has(g)) row[g] = (row[g] ?? 0) + v[k]; }
        return row;
      });
      const feesChart = dailyChart({ title: 'Daily builder fees', note: 'What builders earned each UTC day (their fee on top of Hyperliquid\'s), every builder code: core perps, HIP-3, spot and HIP-4.', rows: rowsOf(1), series, modes: ['stacked', 'share', 'cumulative'], word: 'builder fees in range' });
      const volChart = dailyChart({ title: 'Volume by builder', note: 'Notional traded through each builder code.', rows: rowsOf(0), series, modes: ['stacked', 'share', 'cumulative'], word: 'traded in range' });
      const shareRows = fills.map((d, k) => {
        const sel = x => Object.entries(x.b).reduce((s, [a, v]) => s + (set.has(groupOf(a)) ? v[0] : 0), 0);
        const win = fills.slice(Math.max(0, k - 6), k + 1);
        const hv = tAt(data.chain.volume, d.date);
        const hv7 = win.reduce((s, x) => s + (tAt(data.chain.volume, x.date) ?? 0), 0);
        return { date: d.date, share: hv ? 100 * sel(d) / hv : null, share7: hv7 && win.length === 7 ? 100 * win.reduce((s, x) => s + sel(x), 0) / hv7 : null };
      });
      const shareChart = flexChart({
        title: 'Builder codes\' share of HL volume', note: 'Volume through the selected builder codes ÷ all Hyperliquid volume (core perps, HIP-3, spot, HIP-4), daily and 7-day.',
        rows: shareRows, grains: false, agg: 'last', shape: 'lines', total: false, defaultRange: 'all',
        series: [{ key: 'share', label: 'Daily', color: '#50d2c1' }, { key: 'share7', label: '7-day', color: '#fbbf24' }],
        format: fmtPct,
        onDraw({ buckets, summary, foot }) {
          const l = buckets.at(-1);
          const peak = buckets.reduce((b, x) => !b || (x.raw.share7 ?? 0) > (b.raw.share7 ?? 0) ? x : b, null);
          const a30 = buckets.slice(-30).reduce((s, x) => s + (x.raw.share ?? 0), 0) / Math.min(30, buckets.length || 1);
          summary.innerHTML = `<span class="cl-big">${fmtPct(l?.raw.share)}</span> &nbsp;via builders · ${fmtPct(100 - (l?.raw.share ?? 0))} native`;
          footCells(foot, [['Share now', fmtPct(l?.raw.share), true], ['7-day', fmtPct(l?.raw.share7)], ['30-day avg', fmtPct(a30)], ['Peak (7-day)', `${fmtPct(peak?.raw.share7)} · ${peak ? dateLabel(peak.first, true) : ''}`]]);
        },
      });
      for (const c of [feesChart, shareChart, volChart]) { holder.append(c.card); c.draw(); }
      live = [feesChart, shareChart, volChart];
      holder.append(leaderboard(set));
    }
    function leaderboard(set) {
      const card = element('section', 'card cl-card wide');
      const head = element('div', 'cl-head');
      const ht = element('div');
      ht.append(element('h3', '', 'Builder leaderboard'), element('p', 'card-note', 'Every builder with fills in the window. Fee rate = builder fees ÷ volume; traders = unique wallets on the latest day.'));
      const controls = element('div', 'cl-controls');
      head.append(ht, controls);
      const body = element('div', 'cl-scroll');
      card.append(head, body);
      const state = { n: 30 };
      controls.append(toggle({ 1: '1D', 7: '7D', 30: '30D', 0: 'All' }, '30', 'Window', v => { state.n = Number(v); draw(); }));
      function draw() {
        const win = state.n ? fills.slice(-state.n) : fills;
        const prev = state.n ? fills.slice(-2 * state.n, -state.n) : [];
        const acc = new Map();
        const add = (map, d, k) => { for (const [a, v] of Object.entries(d.b)) { const r = map.get(a) ?? { vol: 0, fees: 0, fills: 0, first: d.date }; r.vol += v[0]; r.fees += v[1]; r.fills += v[2]; map.set(a, r); } };
        for (const d of win) add(acc, d);
        const before = new Map();
        for (const d of prev) add(before, d);
        const firstSeen = new Map();
        for (const d of fills) for (const a of Object.keys(d.b)) if (!firstSeen.has(a)) firstSeen.set(a, d.date);
        const rows = [...acc].filter(([a]) => set.has(groupOf(a))).map(([a, r]) => ({ a, ...r, users: last.b[a]?.[3] ?? 0, change: before.get(a)?.fees ? r.fees / before.get(a).fees - 1 : null })).sort((x, y) => y.fees - x.fees);
        const allFees = total(rows, r => r.fees), allVol = total(rows, r => r.vol);
        const hlV = win.reduce((s, d) => s + (tAt(data.chain.volume, d.date) ?? 0), 0);
        const table = element('table', 'cl-table cl-xyz');
        const tr = element('tr');
        for (const h of ['#', 'Builder', 'First fill', 'Builder fees', 'Δ vs prior', 'Fee share', 'Volume', 'Share of HL vol', 'Fee rate', 'Fills', 'Traders · latest']) tr.append(element('th', '', h));
        const thead = element('thead');
        thead.append(tr);
        const tbody = element('tbody');
        rows.slice(0, 200).forEach((r, i) => {
          const row = element('tr');
          const name = element('td');
          const sw = element('i');
          sw.style.background = colorOf.get(r.a) ?? '#475569';
          name.append(sw, nameOf(r.a));
          name.title = r.a;
          row.append(element('td', '', String(i + 1)), name, element('td', '', dateLabel(firstSeen.get(r.a), true)), element('td', '', usd(r.fees)),
            element('td', r.change > 0 ? 'up' : r.change < 0 ? 'down' : '', r.change === null ? '—' : signed(r.change, v => pct(v, 1))),
            element('td', '', pct(r.fees / allFees, 1)), element('td', '', usd(r.vol)), element('td', '', hlV ? pct(r.vol / hlV, 2) : '—'),
            element('td', '', r.vol > 0 ? `${(r.fees / r.vol * 1e4).toFixed(2)} bps` : '—'), element('td', '', count(r.fills)), element('td', '', count(r.users)));
          tbody.append(row);
        });
        const foot = element('tr', 'total');
        for (const t of ['', `${rows.length} builders`, '', usd(allFees), '', '100%', usd(allVol), hlV ? pct(allVol / hlV, 2) : '—', allVol > 0 ? `${(allFees / allVol * 1e4).toFixed(2)} bps` : '—', count(total(rows, r => r.fills)), '']) foot.append(element('td', '', t));
        tbody.append(foot);
        table.append(thead, tbody);
        body.replaceChildren(table);
      }
      draw();
      return card;
    }
    redraw();
    group.disposers.push(() => live.forEach(c => c.dispose()));

    // ---- Traders: onboarding, and who is trading on Hyperliquid ----
    group.body.append(element('h3', 'cl-section', 'Traders'));
    let cum = 0;
    const onboardRows = fills.map(d => { cum += d.fresh; return { date: d.date, fresh: d.fresh, cum }; });
    const onboard = flexChart({
      title: 'New traders onboarded through builder codes', note: 'Wallets trading through any builder code for the first time, per day, and the running total. A lower bound: wallets that only traded during the hours missing from Hyperliquid\'s cut-short files are not counted.',
      rows: onboardRows, defaultRange: 'all',
      series: [{ key: 'fresh', label: 'New that day', color: '#50d2c1' }, { key: 'cum', label: 'Running total', color: '#fbbf24', line: true, agg: 'last' }],
      format: (v, u, full) => full ? countFull(v) : countFmt(v),
      onDraw({ buckets, summary, foot }) {
        const inRange = total(buckets, b => b.raw.fresh);
        const peak = buckets.reduce((b, x) => !b || (x.raw.fresh ?? 0) > (b.raw.fresh ?? 0) ? x : b, null);
        summary.innerHTML = `<span class="cl-big">${compactCount(cum)}</span> &nbsp;onboarded since ${dateLabel(fills[0].date, true)} · <b>${compactCount(inRange)}</b> in range`;
        footCells(foot, [['Total onboarded', countFull(cum), true], ['In range', countFull(inRange)], ['Peak', `${countFull(peak?.raw.fresh)} · ${peak ? dateLabel(peak.first, true) : ''}`], ['Avg per bar', countFull(inRange / Math.max(1, buckets.length))]]);
      },
    });
    const xyzBy = new Map((data.xyzTraders ?? []).filter(d => d.coverage > 0.9 || d.date === dayOf(Date.now())).map(d => [d.date, d.traders]));
    const whoRows = fills.map(d => ({
      date: d.date, all: tAt(data.chain.traders, d.date), builders: d.traders, direct: tAt(direct?.traders, d.date), xyz: xyzBy.get(d.date) ?? null,
    })).filter(r => r.all);
    const whoKeys = ['builders', 'direct', 'xyz'];
    const who = flexChart({
      title: 'Who is trading on Hyperliquid', note: 'Daily active traders, and how many of them used builder codes, Hyperliquid\'s own front end, or trade[XYZ] markets. A wallet can be in more than one group, so the groups add to more than 100%.',
      rows: whoRows, grains: false, agg: 'last', shape: 'lines', total: false, defaultRange: '180d',
      units: { pct: '% of all traders', count: 'Traders' },
      series: [{ key: 'all', label: 'All Hyperliquid traders', color: '#e2e8f0' }, { key: 'builders', label: 'Via builder codes', color: '#818cf8' }, { key: 'direct', label: 'Hyperliquid front end / direct', color: '#50d2c1' }, { key: 'xyz', label: 'trade[XYZ] (HIP-3)', color: '#fbbf24' }],
      value: (row, key, unit) => unit === 'pct' ? (row[key] != null && row.all ? 100 * row[key] / row.all : null) : row[key],
      format: (v, unit, full) => unit === 'pct' ? fmtPct(v) : (full ? countFull(v) : countFmt(v)),
      onDraw({ buckets, summary, foot }) {
        const l = buckets.at(-1)?.rows.at(-1);
        if (!l) return;
        const p = k => l[k] != null && l.all ? 100 * l[k] / l.all : null;
        summary.innerHTML = `<span class="cl-big">${count(l.all)}</span> &nbsp;traders on ${dateLabel(l.date, true)} · <b>${fmtPct(p('builders'))}</b> via builder codes · <b>${fmtPct(p('direct'))}</b> HL front end · <b>${fmtPct(p('xyz'))}</b> trade[XYZ]`;
        footCells(foot, [['All traders', countFull(l.all), true], ['Via builder codes', `${countFull(l.builders)} · ${fmtPct(p('builders'))}`], ['HL front end', `${countFull(l.direct)} · ${fmtPct(p('direct'))}`], ['trade[XYZ]', l.xyz != null ? `${countFull(l.xyz)} · ${fmtPct(p('xyz'))}` : 'tracking from Dec 11, 2026']]);
      },
    });
    mount(group, onboard, who);
    group.body.append(sources(`<b>Builder data</b>: Hyperliquid's own builder_fills files (stats-data.hyperliquid.xyz), one per builder per UTC day, read for ${Object.keys(data.names).length - 1} builder addresses (DefiLlama's builder list plus Hypedexer's top builders), from ${dateLabel(fills[0].date, true)} through ${dateLabel(latestDate, true)}. Hyperliquid publishes each day about two days late, and on ${fills.filter(d => d.est).length} days its files were cut short (see the note at the top). Volume = price × size of every fill; builder fees = the builder_fee column; traders = unique wallets. <b>New traders onboarded</b> = wallets whose first fill through any builder code was that day (hl.eco's version counts first-ever Hyperliquid trades, which needs a paid indexer, so its numbers can be a little lower). <b>All Hyperliquid traders</b> and <b>front end / direct</b> = Tehcscreener's daily Hyperliquid totals. <b>trade[XYZ]</b> = this dashboard's own count from Hyperliquid's trade stream, from Dec 11, 2026. Live 24h figures: Hypedexer.`));
  }

  async function loadBuilderCodes(refresh) {
    const { data, timestamp } = await feed('claude-builders', {}, refresh);
    const lastFill = data.fills.at(-1)?.date;
    // Use Hyperliquid's own builder files (all builders) once they are read up to the last few days.
    if (lastFill && lastFill >= dayOf(Date.now() - 4 * DAY)) return { through: lastFill, timestamp, render: group => renderBuilderFills(group, data) };
    const through = data.through;
    return { through, timestamp, render(group) {
      const st = data.fillStatus;
      group.body.append(note(`Reading every builder's fills from Hyperliquid (${st.builders} builders): ${st.daysDone} of ${st.daysTotal} days done${st.day ? `, now at ${dateLabel(st.day, true)}` : ''}, ${Math.round(st.mb)} MB so far${st.error ? ` · last error: ${st.error}` : ''}. Until it finishes, this page shows the 14 builders Tehcscreener tracks. Press Refresh later.`));
      const end = data.days.indexOf(through) + 1 || data.days.length;
      const days = data.days.slice(0, end);
      const builders = data.apps.filter(a => a.kind === 'builder');
      const direct = data.apps.find(a => a.kind === 'direct');
      const first = Math.min(...builders.map(b => b.volume.findIndex(v => v > 0)).filter(i => i >= 0));
      const idx = days.map((d, i) => i).slice(first);
      const colorOf = (b, i) => b.color || PALETTE[i % PALETTE.length];
      const builderItems = builders.map((b, i) => ({ key: b.app, label: b.name, color: colorOf(b, i) }));
      const at = (arr, i) => Number(arr?.[i]) || 0;
      const sumB = (field, i, set) => builders.reduce((s, b) => s + (set && !set.has(b.app) ? 0 : at(b[field], i)), 0);
      const lastN = (n, fn) => idx.slice(-n).reduce((s, i) => s + fn(i), 0);
      const feesAll = idx.reduce((s, i) => s + sumB('fees', i), 0);
      const vol30 = lastN(30, i => sumB('volume', i)), hl30 = lastN(30, i => at(data.chain.volume, i));
      const fee30 = lastN(30, i => sumB('fees', i)), hlFee30 = lastN(30, i => at(data.chain.fees, i));
      const lastI = idx.at(-1);

      group.body.append(tiles([
        { label: 'Builder fees · all-time', value: usd(feesAll), detail: `${builders.length} builders · 30d ${usd(fee30)}`, accent: 'accent' },
        { label: 'Builder share of HL volume · 30d', value: pct(vol30 / hl30, 2), detail: `${usd(vol30)} of ${usd(hl30)}` },
        { label: 'Builder fees vs HL fees · 30d', value: pct(fee30 / (fee30 + hlFee30), 2), detail: `of all fees paid: builders ${usd(fee30)} · HL ${usd(hlFee30)}` },
        { label: 'Traders via builder codes', value: count(sumB('traders', lastI)), detail: `${dateLabel(days[lastI], true)} · sum of each builder's uniques` },
        { label: 'Traders on HL front end', value: count(at(direct?.traders, lastI)), detail: `${dateLabel(days[lastI], true)} · all HL ${count(at(data.chain.traders, lastI))}` },
      ]));

      // Builder filter shared by the charts below.
      const picker = chips(builderItems, 'Builders', () => redraw());
      group.body.append(picker.host);
      const holder = element('div');
      group.body.append(holder);
      let live = [];
      function redraw() {
        for (const c of live) c.dispose();
        live = [];
        holder.replaceChildren();
        const set = picker.selected;
        const chosen = builders.filter(b => set.has(b.app));
        const series = chosen.map(b => ({ key: b.app, label: b.name, color: colorOf(b, builders.indexOf(b)) }));
        const rowsOf = field => idx.map(i => ({ date: days[i], ...Object.fromEntries(chosen.map(b => [b.app, at(b[field], i)])) }));
        const feesChart = dailyChart({ title: 'Daily builder fees', note: 'Fees builders earn on top of Hyperliquid\'s own fee, per builder.', rows: rowsOf('fees'), series, modes: ['stacked', 'share', 'cumulative'], word: 'builder fees in range' });
        // Share of Hyperliquid: selected builders' volume and fees vs all of Hyperliquid, with 7d averages.
        const shareRows = idx.map((i, k) => {
          const window = idx.slice(Math.max(0, k - 6), k + 1);
          const r = (num, den) => { const d = window.reduce((s, j) => s + den(j), 0); return d > 0 ? 100 * window.reduce((s, j) => s + num(j), 0) / d : null; };
          const hv = at(data.chain.volume, i), hf = at(data.chain.fees, i), bv = sumB('volume', i, set), bf = sumB('fees', i, set);
          return {
            date: days[i],
            volShare: hv > 0 ? 100 * bv / hv : null, feeShare: hf + bf > 0 ? 100 * bf / (hf + bf) : null,
            vol7: r(j => sumB('volume', j, set), j => at(data.chain.volume, j)), fee7: r(j => sumB('fees', j, set), j => at(data.chain.fees, j) + sumB('fees', j, set)),
          };
        });
        const pctFmt = v => Number.isFinite(v) ? `${v.toFixed(2)}%` : '—';
        const shareChart = flexChart({
          title: 'Share of Hyperliquid', note: 'Selected builders\' volume ÷ all Hyperliquid volume, and their builder fees ÷ all fees paid (Hyperliquid\'s fees + builder fees).',
          rows: shareRows, grains: false, agg: 'last', shape: 'lines', total: false, defaultRange: '180d',
          series: [{ key: 'volShare', label: 'Volume share · daily', color: '#50d2c1' }, { key: 'vol7', label: 'Volume share · 7d', color: '#2dd4bf' }, { key: 'feeShare', label: 'Fee share · daily', color: '#fbbf24' }, { key: 'fee7', label: 'Fee share · 7d', color: '#f08a5d' }],
          format: pctFmt,
          onDraw({ buckets, summary, foot }) {
            const last = buckets.at(-1);
            summary.innerHTML = `<span class="cl-big">${pctFmt(last?.raw.vol7)}</span> &nbsp;of HL volume (7d) · <b>${pctFmt(last?.raw.fee7)}</b> of fees paid`;
            footCells(foot, [['Volume share · 7d', pctFmt(last?.raw.vol7), true], ['Fee share · 7d', pctFmt(last?.raw.fee7)], ['Volume share · latest day', pctFmt(last?.raw.volShare)], ['Fee share · latest day', pctFmt(last?.raw.feeShare)]]);
          },
        });
        const volChart = dailyChart({ title: 'Volume by builder', note: 'Notional traded through each builder code.', rows: rowsOf('volume'), series, modes: ['stacked', 'share', 'cumulative'], word: 'traded in range' });
        // Traders: builder codes (each builder's daily uniques, summed) vs Hyperliquid's own front end.
        const traderRows = idx.map(i => ({ date: days[i], builders: sumB('traders', i, set), direct: at(direct?.traders, i) || null }));
        const tradersChart = flexChart({
          title: 'Traders: builder codes vs Hyperliquid front end', note: 'Daily unique traders. Builder side = the selected builders\' daily uniques added up (a wallet on two builders counts twice).',
          rows: traderRows, agg: 'last', grains: false, modes: ['stacked', 'share'], defaultRange: '180d',
          series: [{ key: 'builders', label: 'Via builder codes', color: '#818cf8' }, { key: 'direct', label: 'Hyperliquid front end / direct', color: '#50d2c1' }],
          format: (v, u, full) => full ? countFull(v) : countFmt(v),
          onDraw({ buckets, summary, foot }) {
            const last = buckets.at(-1);
            const b = last?.raw.builders ?? 0, d = last?.raw.direct ?? 0;
            summary.innerHTML = `<span class="cl-big">${countFull(b)}</span> &nbsp;traders via builder codes vs <b>${countFull(d)}</b> on the HL front end · ${dateLabel(last?.first, true)}`;
            footCells(foot, [['Builder codes', countFull(b), true], ['HL front end', countFull(d)], ['Builder share', pct(b / (b + d), 1)]]);
          },
        });
        const tradersByBuilder = dailyChart({ title: 'Traders by builder', note: 'Daily unique traders per builder.', rows: rowsOf('traders'), series, agg: 'last', grains: false, modes: ['stacked', 'share'], format: countFmt, fmtFull: countFull });
        for (const c of [feesChart, shareChart, volChart, tradersChart, tradersByBuilder]) { holder.append(c.card); c.draw(); }
        live = [feesChart, shareChart, volChart, tradersChart, tradersByBuilder];
        holder.append(leaders(chosen));
      }
      function leaders(chosen) {
        const card = element('section', 'card cl-card wide');
        const head = element('div', 'cl-head');
        const ht = element('div');
        ht.append(element('h3', '', 'Builder leaderboard'), element('p', 'card-note', 'Totals over the window. Fee rate = builder fees ÷ volume.'));
        const controls = element('div', 'cl-controls');
        head.append(ht, controls);
        const body = element('div', 'cl-scroll');
        card.append(head, body);
        const state = { n: 30 };
        controls.append(toggle({ 1: '1D', 7: '7D', 30: '30D', 0: 'All' }, '30', 'Window', v => { state.n = Number(v); draw(); }));
        function draw() {
          const win = state.n ? idx.slice(-state.n) : idx;
          const rows = chosen.map(b => ({
            b, vol: win.reduce((s, i) => s + at(b.volume, i), 0), fees: win.reduce((s, i) => s + at(b.fees, i), 0),
            traders: at(b.traders, lastI), trades: win.reduce((s, i) => s + at(b.trades, i), 0),
          })).sort((x, y) => y.fees - x.fees);
          const allFees = total(rows, r => r.fees), allVol = total(rows, r => r.vol), hlVol = win.reduce((s, i) => s + at(data.chain.volume, i), 0);
          const table = element('table', 'cl-table cl-xyz');
          const tr = element('tr');
          for (const h of ['#', 'Builder', 'Since', 'Builder fees', 'Fee share', 'Volume', 'Share of HL vol', 'Fee rate', 'Fills', 'Traders · latest day']) tr.append(element('th', '', h));
          const thead = element('thead');
          thead.append(tr);
          const tbody = element('tbody');
          rows.forEach((r, i) => {
            const row = element('tr');
            const name = element('td');
            const sw = element('i');
            sw.style.background = colorOf(r.b, builders.indexOf(r.b));
            name.append(sw, r.b.name);
            row.append(element('td', '', String(i + 1)), name, element('td', '', dateLabel(r.b.firstDay, true)), element('td', '', usd(r.fees)), element('td', '', pct(r.fees / allFees, 1)),
              element('td', '', usd(r.vol)), element('td', '', pct(r.vol / hlVol, 2)), element('td', '', r.vol > 0 ? `${(r.fees / r.vol * 1e4).toFixed(2)} bps` : '—'),
              element('td', '', count(r.trades)), element('td', '', count(r.traders)));
            tbody.append(row);
          });
          const foot = element('tr', 'total');
          for (const t of ['', `${rows.length} builders`, '', usd(allFees), '100%', usd(allVol), pct(allVol / hlVol, 2), allVol > 0 ? `${(allFees / allVol * 1e4).toFixed(2)} bps` : '—', count(total(rows, r => r.trades)), '']) foot.append(element('td', '', t));
          tbody.append(foot);
          table.append(thead, tbody);
          body.replaceChildren(table);
        }
        draw();
        return card;
      }
      redraw();
      group.disposers.push(() => live.forEach(c => c.dispose()));
      group.body.append(note('Cumulative traders onboarded through builder codes (first-ever trade per wallet) is not here yet: it needs every builder\'s full fill history from Hyperliquid (several GB to download once). Ask if you want that backfill run.'));
      group.body.append(sources(`<b>Source</b>: Tehcscreener's Hyperliquid builder table (tehcscreener.com/api/perps, dex=hyperliquid), complete UTC days through ${dateLabel(through, true)}. It is built from Hyperliquid's public builder_fills files; I checked Phantom on Dec 8, 2026 against Hyperliquid's own file: volume $96,487,759, builder fees $49,639.92, 5,403 traders and 70,952 fills, all exact. <b>Builder fees</b> = the extra fee each builder charges (Hyperliquid's own fee not included). <b>HL volume / fees / traders</b> = Tehcscreener's Hyperliquid totals; "HL front end" = Tehcscreener's "Hyperliquid direct" (volume not through any tracked builder). Tehcscreener tracks ${builders.length} builders, so small builders are not split out.`));
    } };
  }

  // ======================= HIP-4 outcome markets (hl.eco/hip4, /hip4-competition) =======================
  const HIP4_CATS = { 'Crypto prices': '#50d2c1', 'Stocks & commodities': '#fbbf24', Sports: '#818cf8', 'Macro & politics': '#f08a5d', Other: '#94a3b8' };
  async function loadHip4(refresh) {
    const { data, timestamp } = await feed('claude-hip4', {}, refresh);
    const through = data.volume.at(-1)?.[0];
    return { through, timestamp, render(group) {
      const today = dayOf(Date.now());
      const feesAll = total(data.fees, r => r.outcome + r.builder);
      const live = data.outcomes.filter(o => o.live);
      const cs = data.candleStatus;
      const byDay = new Map();
      for (const o of data.outcomes) for (const [date, [v, n]] of Object.entries(o.days)) {
        if (date >= today) continue;
        const row = byDay.get(date) ?? { date, fills: 0 };
        row[o.cat] = (row[o.cat] ?? 0) + v;
        row[`n:${o.cat}`] = (row[`n:${o.cat}`] ?? 0) + n;
        row.fills += n;
        byDay.set(date, row);
      }
      // DefiLlama's face value is the day's complete total; what the per-market data has not seen (markets that settled before
      // this dashboard tracked them) is shown as Unattributed, so every day adds up to the exact total.
      const faceBy = new Map(data.face.map(([d, v]) => [d, v]));
      const liveCov = data.live?.coverage ?? {};
      for (const [date, v] of faceBy) { const row = byDay.get(date) ?? { date, fills: 0 }; byDay.set(date, row); }
      for (const row of byDay.values()) {
        const known = Object.keys(HIP4_CATS).reduce((t, c) => t + (row[c] ?? 0), 0);
        const all = faceBy.get(row.date);
        if (all != null) row.Unattributed = Math.max(0, all - known);
        row.full = (liveCov[row.date] ?? 0) >= 0.99;
      }
      const catRows = [...byDay.values()].filter(r => r.date < today && faceBy.has(r.date)).sort((a, b) => a.date.localeCompare(b.date));
      const lastCat = catRows.at(-1);
      const hd = (data.hd ?? []).filter(r => r.date < today);
      const hdLast = hd.at(-1);
      const sumHd = (k, n) => total(n ? hd.slice(-n) : hd, r => r[k]);
      const paidBy = new Map(data.volume.map(([d, v]) => [d, v]));
      const volRows = data.face.map(([date, face]) => ({ date, face, paid: paidBy.get(date) ?? null }));
      const sumV = (k, n) => total(n ? volRows.slice(-n) : volRows, r => r[k] ?? 0);
      const vLast = volRows.at(-1);
      group.body.append(tiles([
        { label: 'Volume · all-time', value: usd(sumV('face')), detail: `face value, trading only · dollars traded ${usd(sumV('paid'))}`, accent: 'accent' },
        { label: 'Volume · 30d', value: usd(sumV('face', 30)), detail: `7d ${usd(sumV('face', 7))} · ${dateLabel(vLast?.date, true)}: ${usd(vLast?.face)}` },
        { label: 'Fills · all-time', value: compactCount(sumHd('fills')), detail: `${dateLabel(hdLast?.date, true)}: ${count(hdLast?.fills)}` },
        { label: 'Fees · all-time', value: usd(sumHd('fees')), detail: `30d ${usd(sumHd('fees', 30))} · DefiLlama builder-code fees ${usd(total(data.fees, r => r.builder))}` },
        { label: 'Daily active traders', value: count(hdLast?.traders), detail: `${dateLabel(hdLast?.date, true)} · 30d avg ${count(Math.round(sumHd('traders', 30) / Math.min(30, hd.length || 1)))}` },
        { label: 'Markets live', value: count(live.length), detail: `${count(data.outcomes.length)} with trades saved` },
      ]));

      group.body.append(element('h3', 'cl-section', 'Volume, fees & activity'));
      const volume = flexChart({
        title: 'Daily volume', note: 'Face value: $1 per contract traded, counted once per trade (hl.eco\'s, Kalshi\'s and Polymarket\'s convention). Dollars traded: the price paid, once per trade. Mints, burns and settlement payouts are not volume.',
        rows: volRows, defaultRange: 'all', units: { face: 'Face value', paid: 'Dollars traded' }, dualTooltip: true,
        series: [{ key: 'v', label: 'Volume', color: '#50d2c1' }], value: (row, key, unit) => row[unit],
        format: (v, unit, full) => full ? usdFull(v) : usd(v),
        onDraw({ buckets, summary, foot, state }) {
          const all = total(buckets, b => b.raw.v ?? 0);
          const peak = buckets.reduce((b, x) => !b || (x.raw.v ?? 0) > (b.raw.v ?? 0) ? x : b, null);
          summary.innerHTML = `<span class="cl-big">${usd(all)}</span> &nbsp;${state.unit === 'face' ? 'face value' : 'dollars traded'} in range`;
          footCells(foot, [['Total · in range', usdFull(all), true], ['Average per bar', usdFull(all / Math.max(1, buckets.length))], ['Peak', `${usdFull(peak?.raw.v)} · ${peak ? dateLabel(peak.first, true) : ''}`], ['Latest', usdFull(buckets.at(-1)?.raw.v)]]);
        },
      });
      const cats = [...Object.keys(HIP4_CATS).filter(c => catRows.some(r => r[c] > 0)), 'Unattributed'];
      const catChart = catRows.length > 1 ? dailyChart({
        title: 'Volume by category · face value', note: `Contracts traded × $1 per category; each day adds up to DefiLlama's face-value total. Unattributed = markets that settled before this dashboard saw them. From ${dateLabel(dayOf(data.live?.since ?? Date.now()), true)} every trade is counted live, so Unattributed falls to about zero on full days.`,
        rows: catRows, series: cats.map(c => ({ key: c, label: c, color: HIP4_CATS[c] ?? '#475569' })), modes: ['stacked', 'share', 'cumulative'], word: 'face value in range',
      }) : null;
      const fees = dailyChart({ title: 'Fees', note: 'HIP-4 trading fees per UTC day (Hypedexer).', rows: hd, series: [{ key: 'fees', label: 'Fees', color: '#818cf8' }], word: 'fees in range', defaultRange: 'all' });
      const fills = dailyChart({ title: 'Fills', note: 'Fills per UTC day (Hypedexer; each trade has two fills).', rows: hd, series: [{ key: 'fills', label: 'Fills', color: '#fbbf24' }], format: countFmt, fmtFull: countFull, word: 'fills in range', defaultRange: 'all' });
      const traders = dailyChart({ title: 'Daily active traders', note: 'Unique wallets trading HIP-4 each UTC day (Hypedexer).', rows: hd, series: [{ key: 'traders', label: 'Traders', color: '#f08a5d' }], agg: 'last', grains: false, format: countFmt, fmtFull: countFull, defaultRange: 'all' });
      mount(group, volume, catChart, fees, fills, traders);
      if (!catRows.length) group.body.append(note(`Per-market history is loading from Hyperliquid (${cs.done}/${cs.total} requests). Press Refresh in a few minutes to see volume by category and fills.`));

      group.body.append(element('h3', 'cl-section', 'Top markets'));
      group.body.append(hip4Markets(data, today));

      group.body.append(element('h3', 'cl-section', 'vs other prediction markets'));
      const venues = new Map();
      for (const row of data.competition.slice(-30)) for (const [k, v] of Object.entries(row)) if (k !== 'date') venues.set(k, (venues.get(k) ?? 0) + v);
      const ranked = [...venues].sort((a, b) => b[1] - a[1]);
      const hlName = ranked.find(([k]) => /Hyperliquid/i.test(k))?.[0];
      const keep = ranked.slice(0, 8).map(([k]) => k);
      if (hlName && !keep.includes(hlName)) keep.push(hlName);
      const compRows = data.competition.filter(r => r.date >= '2025-06-01').map(r => {
        const out = { date: r.date, others: 0 };
        for (const [k, v] of Object.entries(r)) if (k !== 'date') { if (keep.includes(k)) out[k] = v; else out.others += v; }
        return out;
      });
      const all30 = total(ranked, r => r[1]);
      const hl30 = venues.get(hlName) ?? 0;
      group.body.append(tiles([
        { label: 'HIP-4 share of prediction markets · 30d', value: pct(hl30 / all30, 2), detail: `${usd(hl30)} of ${usd(all30)}`, accent: 'accent' },
        { label: 'HIP-4 rank · 30d volume', value: hlName ? `#${ranked.findIndex(([k]) => k === hlName) + 1}` : '—', detail: `of ${ranked.length} venues on DefiLlama` },
        { label: 'Largest · 30d', value: ranked[0]?.[0] ?? '—', detail: usd(ranked[0]?.[1]) },
      ]));
      const compChart = dailyChart({
        title: 'Prediction market volume', note: 'Daily notional volume by venue (DefiLlama Prediction Market category). Share % shows HIP-4\'s slice.',
        rows: compRows, modes: ['share', 'stacked'], defaultRange: '90d', word: 'traded in range',
        series: [...keep.map((k, i) => ({ key: k, label: k, color: k === hlName ? '#66dfbf' : PALETTE[(i + 1) % PALETTE.length] })), { key: 'others', label: 'Others', color: '#475569' }],
      });
      group.body.append(barList(ranked.slice(0, 12).map(([k, v], i) => ({ label: k, value: v, color: k === hlName ? '#66dfbf' : PALETTE[(i + 1) % PALETTE.length] })), all30, usd));
      mount(group, compChart);
      group.body.append(sources(`<b>Volume</b>: DefiLlama's Hyperliquid outcomes adapter, read from Hyperliquid's indexer. Face value = shares traded × $1, once per trade (its notional volume); dollars traded = price × shares, once per trade (its volume). Both leave out mints, burns and settlement payouts, so they match hl.eco with <i>Excl. settlement</i> selected. hl.eco's default view adds settlement payouts, which no free source publishes, so its headline is higher. <b>Volume by category</b> and <b>top markets</b>: face value per market from Hyperliquid (daily candles for listed markets, plus this dashboard's own count of every trade from Hyperliquid's trade stream since ${dateLabel(dayOf(data.live?.since ?? Date.now()), true)}, which catches markets that settle the same day). <b>Fills, fees, traders</b>: Hypedexer's HIP-4 analytics (fills match hl.eco: 46.3M vs 46M all-time; traders count every wallet with a fill, market makers included, about twice hl.eco's figure). <b>Competition</b>: DefiLlama notional volume for its Prediction Market category, Polymarket's products grouped (hl.eco uses Artemis).${cs.loading ? ` Per-market history still loading (${cs.done}/${cs.total}).` : ''}`));

    } };
  }

  function hip4Markets(data, today) {
    const card = element('section', 'card cl-card wide');
    const head = element('div', 'cl-head');
    const ht = element('div');
    ht.append(element('h3', '', 'Most traded markets'), element('p', 'card-note', 'Face value (contracts × $1) and trades per market over the window.'));
    const controls = element('div', 'cl-controls');
    head.append(ht, controls);
    const body = element('div', 'cl-scroll');
    card.append(head, body);
    const state = { n: 7, cat: 'all' };
    controls.append(toggle({ 1: '1D', 7: '7D', 30: '30D', 0: 'All' }, '7', 'Window', v => { state.n = Number(v); draw(); }));
    controls.append(toggle({ all: 'All', ...Object.fromEntries(Object.keys(HIP4_CATS).map(c => [c, c])) }, 'all', 'Category', v => { state.cat = v; draw(); }));
    function draw() {
      const from = state.n ? dayOf(Date.now() - state.n * DAY) : '0000';
      const rows = data.outcomes.filter(o => state.cat === 'all' || o.cat === state.cat).map(o => {
        let v = 0, n = 0;
        for (const [d, [vol, fills]] of Object.entries(o.days)) if (d >= from && d < today) { v += vol; n += fills; }
        return { o, v, n };
      }).filter(r => r.v > 0).sort((a, b) => b.v - a.v).slice(0, 40);
      const all = total(rows, r => r.v);
      const table = element('table', 'cl-table cl-xyz');
      const tr = element('tr');
      for (const h of ['#', 'Market', 'Category', 'Volume', 'Share', 'Fills', 'Status']) tr.append(element('th', '', h));
      const thead = element('thead');
      thead.append(tr);
      const tbody = element('tbody');
      rows.forEach((r, i) => {
        const row = element('tr');
        const name = element('td');
        const sw = element('i');
        sw.style.background = HIP4_CATS[r.o.cat] ?? '#94a3b8';
        name.append(sw, r.o.label);
        row.append(element('td', '', String(i + 1)), name, element('td', '', r.o.cat), element('td', '', usd(r.v)), element('td', '', pct(r.v / all, 1)), element('td', '', count(r.n)), element('td', '', r.o.live ? 'Live' : 'Settled'));
        tbody.append(row);
      });
      table.append(thead, tbody);
      body.replaceChildren(rows.length ? table : element('p', 'cl-note', 'No market history loaded yet.'));
    }
    draw();
    return card;
  }

  // ======================= HyperEVM (hl.eco/hyperevm) =======================
  async function loadHyperevm(refresh) {
    const { data, timestamp } = await feed('claude-hyperevm', {}, refresh);
    const through = data.txs.at(-1)?.[0];
    return { through, timestamp, render(group) {
      const last = rows => rows.at(-1)?.[1];
      const avg = (rows, n) => total(rows.slice(-n), r => r[1]) / Math.min(n, rows.length || 1);
      group.body.append(tiles([
        { label: 'Transactions · latest day', value: count(last(data.txs)), detail: `${dateLabel(through, true)} · 30d avg ${count(Math.round(avg(data.txs, 30)))}`, accent: 'accent' },
        { label: 'Active addresses · latest day', value: count(last(data.users)), detail: `30d avg ${count(Math.round(avg(data.users, 30)))}` },
        { label: 'New addresses · latest day', value: count(last(data.newUsers)), detail: `30d total ${count(total(data.newUsers.slice(-30), r => r[1]))}` },
        { label: 'Gas fees · all-time', value: usd(total(data.fees, r => r[1])), detail: `30d ${usd(total(data.fees.slice(-30), r => r[1]))} · paid in HYPE and burned` },
      ]));
      const byDate = (...lists) => {
        const map = new Map();
        lists.forEach(([key, rows]) => rows.forEach(([date, v]) => { const r = map.get(date) ?? { date }; r[key] = v; map.set(date, r); }));
        return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
      };
      mount(group,
        dailyChart({ title: 'Transactions', note: 'HyperEVM transactions per UTC day.', rows: byDate(['txs', data.txs]), series: [{ key: 'txs', label: 'Transactions', color: '#50d2c1' }], format: countFmt, fmtFull: countFull, word: 'transactions in range', defaultRange: 'all' }),
        dailyChart({ title: 'Active addresses', note: 'Addresses that sent a transaction that day; new = first transaction ever. Weekly/monthly bars show the latest day, not unique addresses over the period.', rows: byDate(['old', data.users.map(([d, v]) => [d, v - (new Map(data.newUsers).get(d) ?? 0)])], ['fresh', data.newUsers]), agg: 'last', grains: false, format: countFmt, fmtFull: countFull, defaultRange: 'all',
          series: [{ key: 'old', label: 'Returning', color: '#818cf8' }, { key: 'fresh', label: 'New', color: '#fbbf24' }] }),
        dailyChart({ title: 'Gas fees', note: 'Fees paid for HyperEVM gas (base fee burned, priority fee), in USD on the day.', rows: byDate(['fees', data.fees]), series: [{ key: 'fees', label: 'Gas fees', color: '#f08a5d' }], word: 'fees in range', defaultRange: '365d' }),
      );
      if (data.apps.length) {
        const card = element('section', 'card cl-card');
        card.append(element('h3', '', 'Most-used apps on HyperEVM'), element('p', 'card-note', 'Daily active addresses per app, latest day (apps DefiLlama tracks).'));
        card.append(barList(data.apps.map((a, i) => ({ label: a.name, value: a.users, color: PALETTE[i % PALETTE.length], extra: a.category })), data.apps[0].users, v => count(v)));
        group.body.append(card);
      }
      group.body.append(sources(`<b>Source</b>: DefiLlama's Hyperliquid L1 (HyperEVM) chain data: daily transactions, active and new addresses (DefiLlama runs these on Dune; history from ${dateLabel(data.txs[0]?.[0], true)}), and gas fees from ${dateLabel(data.fees[0]?.[0], true)}. Complete UTC days through ${dateLabel(through, true)}. Apps: DefiLlama's active-users table, HyperEVM column.`));
    } };
  }

  return [
    ['claude-builder-codes', 'Builder codes', loadBuilderCodes, 'https://hl.eco/builder-codes', 'Markets'],
    ['claude-hip4', 'HIP-4 outcomes', loadHip4, 'https://hl.eco/hip4', 'Markets'],
    ['claude-hyperevm', 'HyperEVM', loadHyperevm, 'https://hl.eco/hyperevm', 'Ecosystem'],
    // 5th item: the Hyperliquid category the tab sits in (Markets, $HYPE, Burns, Revenue, Ecosystem).
    ['claude-trade-xyz', 'trade[XYZ]', loadTradeXyz, 'https://hl.eco/trade-xyz', 'Ecosystem'],
    ['claude-hype-supply', 'Supply & inflation', loadSupplyInflation, 'https://hl.eco/real-inflation', '$HYPE'],
    ['claude-team-unlocks', 'Team unlocks', loadTeamUnlocks, 'https://hl.eco/team-unlocks', '$HYPE'],
    ['claude-hype-burns', 'Burns & buybacks', loadBurns, 'https://hl.eco/burns-detail', 'Burns'],
    ['claude-priority-fees', 'Priority fees', loadPriority, 'https://hl.eco/priority-fees', 'Burns'],
    ['claude-hl-vs-cex', 'HL vs CEX & DEX', loadVenues, 'https://hl.eco/vs-cex', 'Markets'],
    ['claude-wall-street', 'Wall Street', loadWallStreet, 'https://hl.eco/hypestrat', '$HYPE'],
    ['claude-revenue', 'Revenue overview', loadRevenue, 'https://hl.eco/revenue', 'Revenue'],
    ['claude-vs-defi', 'HL vs DeFi', loadDefiRank, 'https://hl.eco/vs-chains', 'Revenue'],
  ];
}
