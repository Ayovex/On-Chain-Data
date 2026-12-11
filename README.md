# Daily Desk

Run `node server.mjs` with Node.js 20 or newer, then open `http://127.0.0.1:4173`. The dashboard runs locally and needs internet access to fetch source data. It has no package dependencies or API keys.

Use **Hyperliquid** or **On-chain** to switch categories, then choose a view. Only the selected view is displayed. Charts have Daily, Weekly, and Monthly views. Drag either handle on a range bar or choose a date preset. Ranking tables have their own time windows. **Refresh** reloads the selected view from the source.

Hyperliquid Market Activity uses Tehcscreener for perp volume, fees, and combined open-interest history. Perpys supplies the native and HIP-3 breakdown and the latest open-interest snapshot. DefiLlama supplies spot volume and fees. The Open interest view can overlay Hyperliquid's HYPE/USDC spot prices as a line or candlesticks on a separate logarithmic scale. DexScreener supplies optional FOMO token metadata.

Source dates are UTC. Each group shows the latest date published for its main feed. The local server forwards a fixed list of read-only requests and keeps a short in-memory cache.
