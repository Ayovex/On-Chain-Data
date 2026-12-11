# Daily Desk: notes for coding agents

Daily Desk is a personal dashboard. It mirrors chosen charts and figures from other sites (hl.eco, Tehcscreener, Coinalyze, DefiLlama, Hypurrscan, Hyperliquid) by fetching their data, not by inventing new math.

Two agents add charts to it: **Claude** (Claude Code) and **Codex**. The owner compares both versions of a chart to see which is more accurate and closer to hl.eco. Keep your work separate from the other agent's.

## Where your work goes

If you are Codex, use the Codex column below. If you are Claude, use the Claude column.

| | Claude | Codex |
|---|---|---|
| Charts (browser) | `public/hl/claude.js` | `public/hl/codex.js` |
| Data feeds (server) | `feeds/claude.mjs` | `feeds/codex.mjs` |
| Tab and feed name prefix | `claude-` | `codex-` |

- Only edit your own two files. Never edit the other agent's files.
- Don't change shared files (`server.mjs`, `public/app.js`, `public/charts.js`, `public/data.js`, `public/styles.css`, `twap-tracker.mjs`) unless the owner asks. If you truly need a shared helper, add it to your own file instead.
- Charts appear in the **Hyperliquid** section, inside one of its categories: Markets, $HYPE, Burns, Revenue or Ecosystem. Give the category as a 5th item; without one, the tab goes under an "hl.eco" category. The author (Claude or Codex) shows when hovering a tab, taken automatically from the file it comes from. Don't add your own labels.
- Every tab id and feed name must start with your prefix, or it is ignored.

### Chart file (`public/hl/<you>.js`)

```js
export default function groups(kit) {
  return [
    ['codex-liquidations', 'Liquidations', async refresh => {
      const { data, timestamp } = await kit.feed('codex-liquidations', {}, refresh);
      return { through: null, timestamp, render(group) { /* build into group.body */ } };
    }, 'https://hl.eco/liquidations', 'Markets'],   // 4th item: the hl.eco page it mirrors; 5th: its category
  ];
}
```

`kit` has:
- **Data:** `feed(name, params, refresh)`, and the `data.js` formatters `usd`, `usdFull`, `count`, `compactCount`, `percent`, `dateLabel`, `utc`, `sum`, `sumRows`, `series`, `align`, `cutoff`, `aggregate`, `windowIndexes`.
- **Charts:** `createChartGroup(group, days, overview, specs, refresh)` gives a range bar with Daily/Weekly/Monthly plus charts with metric switches, Bars/Line and tooltip totals. `chart` and `rangeControls` are the lower-level pieces.
- **Tables:** `simpleTable` and `makeTable` are sortable by clicking a header. `numberCell`, `venueCell`, `walletCell` (shows the owner's wallet labels) and `sourceLink` format cells and links.
- **Low level:** `element`, `buttons`, `surface`.

Look at the HYPE TWAPs and unstaking tabs in `public/app.js` for full examples.

### Feed file (`feeds/<you>.mjs`)

```js
export default function register(kit) {
  return {
    sources: { 'codex-something': 'https://api.example.com/path' },       // fetched and cached for 3 minutes
    special: { 'codex-other': async (refresh, params) => ({ timestamp: Date.now(), data: {} }) },
  };
}
```

`kit` has:
- `getFeed(url, refresh, headers, body, ttlMs)`: GET, or POST when `body` is given. Cached, with one retry.
- `hlInfo(type, refresh, extraBody, ttlMs)`: Hyperliquid info API.
- `labelIndex()`: the owner's wallet labels, a Map from lowercase address to `{ name, label, confidence }`.
- `hypeMarkets()`: every HYPE perp, spot and HIP-3 market.

## Accuracy rules (most important)

- The owner needs exact numbers. Never approximate when an exact source exists. If something has to be approximate, say so in the chart.
- Mirror the site. Find where hl.eco gets its data and how it computes each figure, use the same public source, then check your totals against the live hl.eco page before saying you are done.
- hl.eco's own `/api/*` needs a login. Don't try to get around its login or Turnstile check. To see how a page works, read its code:
  `node tools/inspect-site.mjs https://hl.eco/<page> "<chart title>"`
  This lists the page's API paths (open or login-only), the outside data hosts it calls and the info request types, and prints the code around each keyword.
- Good free sources:
  - the Hyperliquid info API and websocket (`https://api.hyperliquid.xyz/info`, `wss://api.hyperliquid.xyz/ws`)
  - Hypurrscan (`https://api.hypurrscan.io`)
  - DefiLlama
  - Tehcscreener (`https://tehcscreener.com/api`)
  - Coinalyze (key in `.env`)
- Hydromancer (used by hl.eco) is paid. Don't assume the owner has a key.
- Wherever it applies, use time-frame filters (Daily/Weekly/Monthly) and a range bar, and put a Total row in tooltips.

## Running and checking

- Start the server: `node server.mjs`. It serves http://127.0.0.1:4173. Node 24 is at `C:\nvm4w\nodejs\node.exe`.
- After changing anything server-side (`feeds/*.mjs`, `server.mjs`), restart the server. Browser-side files only need a page refresh.
  ```powershell
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*server.mjs*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
  Start-Process C:\nvm4w\nodejs\node.exe server.mjs -WorkingDirectory "C:\Users\vex\Documents\CryptoCoding\Data Dashboard" -WindowStyle Minimized
  ```
- Check syntax with `node --check <file>`, and check the feed with `curl http://127.0.0.1:4173/api/<feed-name>`.

## Private files: never print, commit or share

- `.env`: API keys. It holds `COINALYZE_API_KEY` and `CHAINSTACK_HYPERLIQUID_URL`.
- `labels.json`: the owner's wallet labels.
- `twap-state.json`: the TWAP tracker's saved state.
