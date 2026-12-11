import { aggregate, buckets, compactCount, count, dateLabel, enrichTokens, percent, tokenInfo, tokenLabel, usd, usdFull, windowIndexes } from './data.js';

export function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content != null) node.textContent = content;
  return node;
}

export function buttons(options, active, label, onChange) {
  const group = element('div', 'button-group');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  for (const [key, text] of Object.entries(options)) {
    const button = element('button', '', text);
    button.type = 'button';
    button.dataset.value = key;
    button.addEventListener('click', () => onChange(key));
    group.append(button);
  }
  selectButton(group, active);
  return group;
}

function selectButton(group, active) {
  for (const button of group.children) button.setAttribute('aria-pressed', String(button.dataset.value === active));
}

export function surface(canvas) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return null;
  const ratio = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, width, height };
}

export function rangeControls(days, overview, onChange, defaultRange = '90d') {
  const host = element('div', 'range-controls');
  let granularity = 'daily';
  let [start, end] = windowIndexes(days, defaultRange);
  let preset = defaultRange;
  const gran = buttons({ daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' }, granularity, 'Chart time frame', next => {
    granularity = next;
    selectButton(gran, next);
    onChange(start, end, granularity);
  });
  const presets = buttons({ '30d': '30D', '90d': '90D', '365d': '1Y', all: 'All' }, preset, 'Chart date presets', next => {
    [start, end] = windowIndexes(days, next);
    preset = next;
    update();
  });
  const controls = element('div', 'range-buttons');
  controls.append(gran, presets);
  const overviewCanvas = element('canvas', 'overview');
  overviewCanvas.setAttribute('aria-hidden', 'true');
  const track = element('div', 'range-track');
  const shade = element('div', 'range-selection');
  const makeInput = label => {
    const slider = element('input', 'range-input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = Math.max(1, days.length - 1);
    slider.setAttribute('aria-label', label);
    slider.disabled = days.length < 2;
    return slider;
  };
  const low = makeInput('Start date');
  const high = makeInput('End date');
  const dates = element('div', 'range-dates');
  const startDate = element('span');
  const endDate = element('span');
  dates.append(startDate, endDate);
  track.append(overviewCanvas, shade, low, high);
  host.append(controls, track, dates);

  function sync() {
    const last = Math.max(1, days.length - 1);
    shade.style.left = `${100 * start / last}%`;
    shade.style.right = `${100 * (1 - end / last)}%`;
    low.value = start;
    high.value = end;
    low.setAttribute('aria-valuetext', dateLabel(days[start], true));
    high.setAttribute('aria-valuetext', dateLabel(days[end], true));
    startDate.textContent = dateLabel(days[start], true);
    endDate.textContent = dateLabel(days[end], true);
    selectButton(presets, preset);
  }

  function update() {
    sync();
    onChange(start, end, granularity);
  }

  low.addEventListener('input', () => {
    start = Math.min(Number(low.value), end - 1);
    preset = null;
    update();
  });
  high.addEventListener('input', () => {
    end = Math.max(Number(high.value), start + 1);
    preset = null;
    update();
  });
  track.addEventListener('pointerdown', event => {
    if (event.target === low || event.target === high || days.length < 2) return;
    const bounds = track.getBoundingClientRect();
    const index = Math.round((event.clientX - bounds.left) / bounds.width * (days.length - 1));
    if (Math.abs(index - start) < Math.abs(index - end)) start = Math.min(index, end - 1);
    else end = Math.max(index, start + 1);
    preset = null;
    update();
  });
  const observer = new ResizeObserver(() => {
    const plot = surface(overviewCanvas);
    if (!plot || !overview.length) return;
    const { ctx, width, height } = plot;
    const max = overview.reduce((peak, value) => Math.max(peak, value ?? 0), 1);
    ctx.beginPath();
    ctx.moveTo(0, height);
    overview.forEach((value, index) => ctx.lineTo(index / Math.max(1, overview.length - 1) * width, height - (value ?? 0) / max * (height - 3)));
    ctx.lineTo(width, height);
    ctx.fillStyle = '#527d7875';
    ctx.fill();
  });
  observer.observe(overviewCanvas);
  sync();
  return { host, update, dispose: () => observer.disconnect() };
}

function axisStep(maximum, minimum) {
  const size = Math.max(maximum - minimum, 1) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(size));
  return [1, 2, 2.5, 5, 10].find(value => value * magnitude >= size) * magnitude;
}

function priceBuckets(history, groups) {
  return groups.map(({ start, end }) => {
    let candle = null;
    for (let i = start; i <= end; i++) {
      const day = history[i];
      if (!day) continue;
      if (!candle) candle = { ...day };
      else {
        candle.high = Math.max(candle.high, day.high);
        candle.low = Math.min(candle.low, day.low);
        candle.close = day.close;
      }
    }
    return candle;
  });
}

const hypeLine = '#d5bcff';

function drawLogPrice(ctx, candles, mode, x, y, stride) {
  if (mode === 'line') {
    let connected = false;
    ctx.beginPath();
    candles.forEach((candle, i) => {
      if (!candle) { connected = false; return; }
      if (connected) ctx.lineTo(x(i), y(candle.close));
      else ctx.moveTo(x(i), y(candle.close));
      connected = true;
    });
    ctx.strokeStyle = hypeLine;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    candles.forEach((candle, i) => {
      if (!candle || candles[i - 1] || candles[i + 1]) return;
      const cy = y(candle.close);
      ctx.moveTo(x(i) + 3, cy);
      ctx.arc(x(i), cy, 3, 0, Math.PI * 2);
    });
    ctx.fillStyle = hypeLine;
    ctx.fill();
    return;
  }

  const bodyWidth = Math.max(1, Math.min(10, stride * 0.62));
  ctx.lineWidth = 1;
  candles.forEach((candle, i) => {
    if (!candle) return;
    const center = x(i);
    const open = y(candle.open);
    const close = y(candle.close);
    ctx.strokeStyle = ctx.fillStyle = candle.close >= candle.open ? hypeLine : '#ff92ae';
    ctx.beginPath();
    ctx.moveTo(center, y(candle.high));
    ctx.lineTo(center, y(candle.low));
    ctx.stroke();
    ctx.fillRect(center - bodyWidth / 2, Math.min(open, close), bodyWidth, Math.max(1, Math.abs(open - close)));
  });
}

export function chart(spec) {
  // A card can hold several metrics (spec.views); buttons switch which one is drawn, like hl.eco's chart.
  const views = spec.views?.length ? spec.views : [{}];
  let viewIndex = 0;
  let opt = { ...spec, ...views[viewIndex] };
  const card = element('figure', 'card chart-card');
  const header = element('figcaption', 'card-head');
  const title = element('h3', '', opt.title);
  const note = element('p', 'card-note', opt.note);
  const headText = element('div');
  headText.append(title, note);
  header.append(headText);
  if (!opt.note) note.hidden = true;
  let mode = opt.mode || 'stack';
  let current;
  let shapeButtons;
  const actions = element('div', 'chart-actions');
  if (views.length > 1) {
    const choices = Object.fromEntries(views.map((view, i) => [String(i), view.label]));
    const picker = buttons(choices, '0', 'Chart metric', value => {
      viewIndex = Number(value);
      opt = { ...spec, ...views[viewIndex] };
      mode = opt.mode || 'stack';
      selectButton(picker, value);
      title.textContent = opt.title;
      canvas.setAttribute('aria-label', `${opt.title}. Use left and right arrow keys to read values.`);
      if (current) draw(...current);
    });
    actions.append(picker);
  }
  if (spec.switchShare) {
    const share = buttons({ stack: 'USD', share: 'Share' }, mode, 'Volume view', value => {
      mode = value;
      selectButton(share, value);
      if (current) draw(...current);
    });
    actions.append(share);
  }
  // Bars or line for every chart; a view's own default applies until the reader picks one.
  let chosenShape = null;
  const shape = () => chosenShape ?? (['line', 'area'].includes(mode) ? 'line' : 'bar');
  if (!spec.winner) {
    const shapes = buttons({ bar: 'Bars', line: 'Line' }, shape(), 'Chart style', value => {
      chosenShape = value;
      if (current) draw(...current);
    });
    shapeButtons = shapes;
    actions.append(shapes);
  }
  let priceMode = 'line';
  let priceControl;
  let priceStatus;
  if (spec.priceHistory || views.some(view => view.priceHistory)) {
    priceControl = element('div', 'price-control');
    priceStatus = element('span', 'price-status');
    priceStatus.setAttribute('role', 'status');
    const styles = buttons({ off: 'Off', line: 'Line', candles: 'Candles' }, priceMode, 'HYPE price overlay', value => {
      priceMode = value;
      selectButton(styles, value);
      if (current) draw(...current);
    });
    priceControl.append(element('span', 'price-title', 'HYPE price · log'), styles, priceStatus);
    priceControl.hidden = !opt.priceHistory;
    actions.append(priceControl);
  }
  if (actions.children.length) header.append(actions);
  const stats = element('div', 'chart-stats');
  stats.hidden = true;

  const plot = element('div', 'plot');
  const canvas = element('canvas', 'chart-canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `${opt.title}. Use left and right arrow keys to read values.`);
  const empty = element('div', 'plot-empty');
  empty.hidden = true;
  const tip = element('div', 'tooltip');
  tip.hidden = true;
  const readout = element('span', 'sr-only');
  readout.setAttribute('aria-live', 'polite');
  plot.append(canvas, empty, tip, readout);
  const legend = element('div', 'legend');
  legend.setAttribute('role', 'group');
  legend.setAttribute('aria-label', 'Chart series');
  card.append(header, stats, plot, legend);
  const observer = new ResizeObserver(() => { if (current) paint(); });
  observer.observe(canvas);

  let model;
  let position = -1;
  const selections = new Map();
  let legendSource;
  let seriesButtons = [];
  let allButton;
  const selected = () => model?.groups[position];
  const isCount = () => opt.unit === 'count';
  const amount = value => isCount() ? count(value) : usdFull(value);
  const display = value => mode === 'share' ? percent(value) : amount(value);

  function drawLegend(source) {
    if (legendSource !== source) {
      legendSource = source;
      legend.replaceChildren();
      allButton = null;
      if (source.length > 1) {
        allButton = element('button', 'legend-item legend-all', 'All');
        allButton.type = 'button';
        allButton.setAttribute('aria-label', 'All series');
        allButton.addEventListener('click', () => {
          selections.delete(viewIndex);
          draw(...current);
        });
        legend.append(allButton);
      }
      seriesButtons = source.map((row, index) => {
        const button = element('button', row.totalLine ? 'legend-item legend-line' : 'legend-item');
        button.type = 'button';
        const swatch = element('i');
        swatch.style.background = row.color;
        button.append(swatch, row.label);
        button.addEventListener('click', () => {
          const active = selections.get(viewIndex);
          const next = new Set(active ?? (source.length === 1 ? [0] : []));
          if (next.has(index)) next.delete(index);
          else next.add(index);
          selections.set(viewIndex, next);
          draw(...current);
        });
        legend.append(button);
        return button;
      });
    }
    legend.hidden = !source.length;
    const active = selections.get(viewIndex);
    allButton?.setAttribute('aria-pressed', String(!active || active.size === source.length));
    seriesButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(!active || active.has(i))));
  }

  function draw(days, start, end, granularity, replacement) {
    current = [days, start, end, granularity, replacement];
    if (shapeButtons) selectButton(shapeButtons, shape());
    const groups = buckets(days, start, end, granularity);
    const source = replacement?.series ?? opt.series ?? [];
    const winners = replacement?.winners;
    if (opt.winner) title.textContent = `Top traded token by ${{ daily: 'day', weekly: 'week', monthly: 'month' }[granularity]}`;
    const word = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' }[granularity];
    if (!opt.winner) {
      note.textContent = [opt.note, opt.average && granularity !== 'daily' ? `${word} average` : word].filter(Boolean).join(' · ');
      note.hidden = false;
    }
    const details = opt.winner ? groups.map(bucket => {
      if (!winners) return null;
      const key = granularity === 'weekly' ? new Date(bucket.key).toISOString().slice(0, 10)
        : granularity === 'monthly' ? `${bucket.key}-01` : bucket.firstDay;
      return winners.get(key);
    }) : [];
    const active = selections.get(viewIndex);
    const included = index => !active || active.has(index);
    const periodSamples = opt.openInterest ? groups.map(group => {
      let count = 0;
      for (let i = group.start; i <= group.end; i++) {
        if (source.some(row => Number.isFinite(row.values[i]))) count++;
      }
      return count;
    }) : null;
    const bucketed = source.map((row, index) => ({ ...row, index, buckets: opt.winner ? details.map(item => item?.volume_usd ?? null)
      : groups.map((group, i) => {
        const value = aggregate(row.values, group.start, group.end, opt.average && !periodSamples);
        // Use one denominator for the whole stack when a period crosses a change in coverage.
        return periodSamples?.[i] && value != null ? value / periodSamples[i] : value;
      }) }));
    const components = bucketed.filter(row => !row.totalLine);
    const rows = components.filter(row => included(row.index));
    const totalLine = bucketed.find(row => row.totalLine && included(row.index));

    let positive = 0;
    let negative = 0;
    const totals = [];
    const referenceTotals = opt.openInterest ? [] : null;
    const bar = shape() === 'bar';
    for (let i = 0; i < groups.length; i++) {
      const values = rows.map(row => row.buckets[i]).filter(Number.isFinite);
      totals[i] = values.length ? values.reduce((sum, value) => sum + value, 0) : null;
      if (referenceTotals) referenceTotals[i] = components.reduce((sum, row) => sum + (row.buckets[i] ?? 0), 0);
      if (mode === 'share') {
        const total = components.reduce((sum, row) => sum + (row.buckets[i] ?? 0), 0);
        rows.forEach(row => { row.buckets[i] = total > 0 && Number.isFinite(row.buckets[i]) ? row.buckets[i] / total * 100 : null; });
        positive = 100;
      } else if (bar && !opt.noTotal) {
        positive = Math.max(positive, values.reduce((sum, value) => sum + Math.max(0, value), 0));
        negative = Math.min(negative, values.reduce((sum, value) => sum + Math.min(0, value), 0));
      } else {
        positive = Math.max(positive, ...values);
        negative = Math.min(negative, ...values);
      }
      if (Number.isFinite(totalLine?.buckets[i])) {
        positive = Math.max(positive, totalLine.buckets[i]);
        negative = Math.min(negative, totalLine.buckets[i]);
      }
    }
    const prices = priceMode !== 'off' && opt.priceHistory ? priceBuckets(opt.priceHistory, groups) : [];
    const hasPrice = prices.some(Boolean);
    const hasPrimary = rows.some(row => row.buckets.some(Number.isFinite)) || !!totalLine?.buckets.some(Number.isFinite);
    if (priceControl) {
      priceControl.hidden = !opt.priceHistory;
      priceStatus.textContent = opt.priceHistory && priceMode !== 'off' && !hasPrice ? 'No HYPE prices in range' : '';
    }
    card.classList.toggle('interest-chart', !!opt.openInterest);
    model = { groups, rows, totalLine, details, positive, negative, prices: hasPrice ? prices : null, hasPrimary, referenceTotals,
      totals: !opt.winner && !opt.noTotal && (opt.openInterest ? rows.length > 0 : rows.length > 1) ? totals : null,
      totalLabel: rows.length < components.length ? 'Selected total' : 'Total' };
    summarize(days, start, end, totalLine ? [totalLine] : rows);
    drawLegend(source);
    const hasData = hasPrice || hasPrimary;
    empty.hidden = hasData;
    empty.textContent = replacement?.message || (active?.size === 0 ? 'Select a series in the legend.' : 'No data in this date range.');
    canvas.tabIndex = hasData ? 0 : -1;
    position = -1;
    tip.hidden = true;
    paint();
  }

  // hl.eco-style figures for the selected range, computed from the daily values the chart is drawn from.
  function summarize(days, start, end, source) {
    stats.hidden = !opt.summary;
    if (!opt.summary) return;
    const daily = [];
    for (let i = start; i <= end; i++) {
      const values = source.map(row => row.values?.[i]).filter(Number.isFinite);
      if (values.length) daily.push({ day: days[i], value: values.reduce((sum, value) => sum + value, 0) });
    }
    if (!daily.length) { stats.replaceChildren(); return; }
    const closed = opt.openInterest ? daily.filter(item => item.day !== opt.partialDay) : daily;
    const peak = closed.reduce((best, item) => !best || item.value > best.value ? item : best, null);
    const average = closed.length ? closed.reduce((sum, item) => sum + item.value, 0) / closed.length : null;
    const latest = daily.at(-1);
    const items = opt.average ? [
      [opt.openInterest && latest.day === opt.partialDay ? 'Latest snapshot' : `Close on ${dateLabel(latest.day, true)}`, latest.value, true],
      ['Highest close in range', peak?.value, false, peak?.day],
      ['Average close', average],
    ] : [
      [`Total · ${dateLabel(daily[0].day)} – ${dateLabel(latest.day, true)}`, daily.reduce((sum, item) => sum + item.value, 0), true],
      ['Daily average', average],
      ['Peak day in range', peak.value, false, peak.day],
      [`Latest day · ${dateLabel(latest.day)}`, latest.value],
    ];
    stats.replaceChildren(...items.filter(([, value]) => Number.isFinite(value)).map(([label, value, accent, day]) => {
      const item = element('div', accent ? 'chart-stat accent' : 'chart-stat');
      item.append(element('span', '', label), element('strong', '', `${isCount() ? compactCount(value) : usd(value)}${day ? ` · ${dateLabel(day)}` : ''}`));
      return item;
    }));
  }

  function paint() {
    const context = surface(canvas);
    if (!context || !model || !empty.hidden) return;
    const { ctx, width, height } = context;
    const { groups, rows, totalLine, positive, negative, prices, hasPrimary } = model;
    const showPrimaryAxis = hasPrimary || !prices;
    const left = showPrimaryAxis ? (width < 440 ? 56 : 69) : 10;
    const right = width - (prices ? 59 : 10);
    const top = 12;
    const bottom = height - 30;
    const step = mode === 'share' ? 25 : axisStep(positive, negative);
    const ceiling = Math.max(step, Math.ceil(positive / step) * step);
    const floor = Math.floor(negative / step) * step;
    const y = value => bottom - (value - floor) / (ceiling - floor) * (bottom - top);
    const stride = (right - left) / groups.length;
    const x = i => left + (i + 0.5) * stride;
    let priceY;
    model.geometry = { left, right, stride };
    ctx.font = '12px system-ui';
    ctx.fillStyle = '#96a8a4';
    ctx.strokeStyle = '#293a39';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; showPrimaryAxis && i <= Math.round((ceiling - floor) / step); i++) {
      const value = floor + i * step;
      const label = mode === 'share' ? `${Math.round(value)}%` : isCount() ? compactCount(value) : usd(value);
      ctx.fillText(label, left - 9, y(value));
      ctx.beginPath();
      ctx.moveTo(left, y(value));
      ctx.lineTo(right, y(value));
      ctx.stroke();
    }
    if (prices) {
      const candles = prices.filter(Boolean);
      const low = Math.log(Math.min(...candles.map(candle => candle.low)));
      const high = Math.log(Math.max(...candles.map(candle => candle.high)));
      const pad = Math.max((high - low) * 0.06, 0.025);
      const min = low - pad;
      const span = high - low + 2 * pad;
      priceY = value => bottom - (Math.log(value) - min) / span * (bottom - top);
      ctx.fillStyle = hypeLine;
      ctx.textAlign = 'left';
      for (let i = 0; i <= 4; i++) {
        const value = Math.exp(min + (i / 4) * span);
        ctx.fillText(usd(value), right + 8, priceY(value));
      }
      ctx.fillStyle = '#96a8a4';
    }
    ctx.textAlign = 'center';
    const ticks = Math.max(1, Math.min(groups.length, Math.floor((right - left) / 82)));
    for (let j = 0; j < ticks; j++) {
      const i = ticks === 1 ? 0 : Math.round(j * (groups.length - 1) / (ticks - 1));
      const labelX = Math.min(right - 18, Math.max(left + 14, x(i)));
      const withYear = groups.at(-1).lastDay.slice(0, 4) !== groups[0].firstDay.slice(0, 4);
      const label = withYear ? dateLabel(groups[i].firstDay, true) : dateLabel(groups[i].firstDay);
      const offset = withYear ? 35 : 18;
      ctx.fillText(label, Math.min(right - offset, Math.max(left + offset, labelX)), bottom + 15);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top + 1);
    ctx.clip();
    const lines = shape() === 'line' ? [...rows] : [];
    if (totalLine) lines.push(totalLine);
    if (shape() === 'bar') {
      const barWidth = Math.max(0.8, Math.min(32, stride * 0.79));
      for (let i = 0; i < groups.length; i++) {
        let pos = 0;
        let neg = 0;
        if (opt.openInterest) {
          ctx.globalAlpha = position >= 0 ? (position === i ? 1 : 0.38) : (groups[i].lastDay === opt.partialDay ? 0.6 : 0.9);
        }
        // Series that are parts of each other (noTotal) overlap from zero, largest behind, instead of stacking.
        const order = opt.noTotal ? [...rows].sort((a, b) => (b.buckets[i] ?? 0) - (a.buckets[i] ?? 0)) : rows;
        for (const row of order) {
          const value = row.buckets[i];
          if (!Number.isFinite(value) || value === 0) continue;
          const from = opt.noTotal ? 0 : value > 0 ? pos : neg;
          const to = from + value;
          ctx.fillStyle = model.details[i] ? winnerColor(model.details[i]) : row.color;
          ctx.fillRect(x(i) - barWidth / 2, Math.min(y(to), y(from)), barWidth, Math.abs(y(from) - y(to)));
          if (value > 0) pos = to;
          else neg = to;
        }
      }
    }
    ctx.globalAlpha = 1;
    for (const row of lines) {
      let segment = [];
      const drawSegment = () => {
        if (!segment.length) return;
        ctx.beginPath();
        segment.forEach(([i, value], j) => j ? ctx.lineTo(x(i), y(value)) : ctx.moveTo(x(i), y(value)));
        if (mode === 'area' && rows.length === 1 && !row.totalLine && segment.length > 1) {
          ctx.lineTo(x(segment.at(-1)[0]), y(0));
          ctx.lineTo(x(segment[0][0]), y(0));
          const gradient = ctx.createLinearGradient(0, top, 0, bottom);
          gradient.addColorStop(0, `${row.color}55`);
          gradient.addColorStop(1, `${row.color}05`);
          ctx.fillStyle = gradient;
          ctx.fill();
          ctx.beginPath();
          segment.forEach(([i, value], j) => j ? ctx.lineTo(x(i), y(value)) : ctx.moveTo(x(i), y(value)));
        }
        ctx.strokeStyle = row.color;
        ctx.lineWidth = row.totalLine ? 2.5 : 1.8;
        ctx.stroke();
        if (segment.length === 1) {
          ctx.beginPath();
          ctx.arc(x(segment[0][0]), y(segment[0][1]), 3, 0, Math.PI * 2);
          ctx.fillStyle = row.color;
          ctx.fill();
        }
        segment = [];
      };
      row.buckets.forEach((value, i) => Number.isFinite(value) ? segment.push([i, value]) : drawSegment());
      drawSegment();
    }
    if (priceY) drawLogPrice(ctx, prices, priceMode, x, priceY, stride);
    if (position >= 0) {
      ctx.strokeStyle = '#e0f4eb88';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x(position), top);
      ctx.lineTo(x(position), bottom);
      ctx.stroke();
    }
    ctx.restore();
  }

  function show(index, keyboard = false) {
    if (!model?.geometry || !model.groups.length || !empty.hidden) return;
    position = Math.min(model.groups.length - 1, Math.max(0, index));
    const group = selected();
    const focus = model.details[position];
    const price = model.prices?.[position];
    let label = group.firstDay === group.lastDay ? dateLabel(group.firstDay, true)
      : `${dateLabel(group.firstDay)} – ${dateLabel(group.lastDay, true)}`;
    if (focus && current[3] === 'weekly') label = `Week of ${dateLabel(focus.day, true)}`;
    if (focus && current[3] === 'monthly') label = dateLabel(focus.day, true);
    tip.replaceChildren(element('strong', 'tooltip-date', label));
    const values = model.rows.map(row => ({ label: row.label, value: row.buckets[position], color: row.color }))
      .filter(row => Number.isFinite(row.value)).sort((a, b) => b.value - a.value);
    if (focus && values.length) {
      values[0].label = `${tokenInfo(focus)?.baseToken?.symbol || tokenLabel(focus.token)} · ${focus.chain}`;
      values[0].color = winnerColor(focus);
    }
    const combined = model.totalLine?.buckets[position];
    const total = Number.isFinite(combined) ? combined : model.totals?.[position];
    const totalLabel = Number.isFinite(combined) ? model.totalLine.label : model.totalLabel;
    const referenceTotal = model.referenceTotals?.[position];
    const reading = row => referenceTotal > 0 ? `${display(row.value)} · ${percent(100 * row.value / referenceTotal)}` : display(row.value);
    if (!values.length && !Number.isFinite(total) && !price) tip.append(element('span', '', 'No data'));
    for (const row of values.slice(0, 9)) {
      const item = element('div', 'tooltip-row');
      const swatch = element('i');
      swatch.style.background = row.color;
      item.append(swatch, element('span', '', row.label), element('b', '', reading(row)));
      tip.append(item);
    }
    const priceReadings = price ? (priceMode === 'candles' ? [
      ['Open', price.open], ['High', price.high], ['Low', price.low], ['Close', price.close],
    ] : [['Close', price.close]]) : [];
    if (priceReadings.length) {
      const prices = element('div', 'tooltip-prices');
      prices.append(element('strong', '', 'HYPE/USDC'));
      for (const [label, value] of priceReadings) {
        const item = element('div', 'tooltip-price');
        item.append(element('span', '', label), element('b', '', usdFull(value)));
        prices.append(item);
      }
      tip.append(prices);
    }
    if (values.length > 9) tip.append(element('span', 'tooltip-more', `+ ${values.length - 9} more series`));
    if (Number.isFinite(total)) {
      const item = element('div', 'tooltip-row tooltip-total');
      const swatch = element('i', Number.isFinite(combined) ? 'line-swatch' : '');
      if (Number.isFinite(combined)) swatch.style.background = model.totalLine.color;
      item.append(swatch, element('span', '', totalLabel), element('b', '', amount(total)));
      tip.append(item);
    }
    if (focus?.partial || (opt.partialDay >= group.firstDay && opt.partialDay <= group.lastDay)) {
      tip.append(element('span', 'tooltip-more', 'Partial period'));
    }
    tip.hidden = false;
    const { left, stride } = model.geometry;
    const anchor = left + (position + 0.5) * stride;
    // Sit to the right of the hovered bar; flip to its left near the right edge so the tooltip never covers it.
    const fitsRight = anchor + 12 + tip.offsetWidth <= plot.clientWidth - 4;
    const tipLeft = fitsRight ? anchor + 12 : anchor - 12 - tip.offsetWidth;
    tip.style.left = `${Math.max(4, Math.min(plot.clientWidth - tip.offsetWidth - 4, tipLeft))}px`;
    if (keyboard) {
      const readings = values.map(row => `${row.label} ${reading(row)}`);
      if (Number.isFinite(total)) readings.push(`${totalLabel} ${amount(total)}`);
      for (const [label, value] of priceReadings) readings.push(`HYPE ${label} ${usdFull(value)}`);
      readout.textContent = `${label}. ${readings.join('. ') || 'No data'}`;
    }
    paint();
    if (focus && values.length && tokenInfo(focus) === undefined) {
      enrichTokens([focus]).then(() => {
        if (!tip.hidden && model.details[position] === focus && tokenInfo(focus)) show(position, keyboard);
      });
    }
  }

  function hide() {
    position = -1;
    tip.hidden = true;
    paint();
  }

  function pointAt(event) {
    const geometry = model?.geometry;
    if (!geometry) return;
    const index = Math.floor((event.clientX - canvas.getBoundingClientRect().left - geometry.left) / geometry.stride);
    if (index !== position) show(index);
  }
  canvas.addEventListener('pointermove', pointAt);
  canvas.addEventListener('pointerdown', pointAt);
  canvas.addEventListener('pointerleave', hide);
  canvas.addEventListener('blur', hide);
  canvas.addEventListener('keydown', event => {
    if (event.key === 'Escape') hide();
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const index = { ArrowRight: position + 1, ArrowLeft: position < 0 ? 0 : position - 1, Home: 0, End: Infinity }[event.key];
    show(index, true);
  });
  return { card, draw, dispose: () => observer.disconnect() };
}

function winnerColor(row) {
  const palette = ['#66dfbf', '#639cff', '#f5b568', '#b497f6', '#f98caa', '#59c7e9', '#cfdf76', '#de8d72'];
  let index = 0;
  for (const letter of row.token) index = (index * 31 + letter.charCodeAt(0)) >>> 0;
  return palette[index % palette.length];
}
