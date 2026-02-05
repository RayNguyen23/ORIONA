# Oriona Mobile — Documentation

Mobile app for the ORIONA ecosystem. This file covers setup and trading-platform research (Binance, NFT platforms vs OrionA).

**Part of ORIONA (one repo).** For the full stack and how to run everything together, see the repo root [README](../README.md) and [INTEGRATION.md](../INTEGRATION.md).

**API & engine:** This folder contains the Oriona mobile app only. Prices and market data come from the ORIONA server (see **server/**). On-chain fragment ownership is handled by the **oriona-contracts/** folder when blockchain is enabled.

---

## Setup & run

- Set **EXPO_PUBLIC_ORIONA_API_URL** in `.env` (e.g. `http://your-server:3001`). See `.env.example`.
- `npm install` then `npm start` (Expo).

---

## Trading platform research: Binance, NFT vs OrionA

Comparison of Binance/Coinbase/Kraken and OpenSea/Blur with oriona-mobile; improvement list.

### Professional crypto (Binance-style)

- **Pro platforms:** Order types (market + limit + advanced); order book; TradingView/candlestick; price alerts; watchlist; portfolio PnL; transactions filter/export; search/filter; 2FA.
- **OrionA today:** Market only; no order book; TradingView area + timeframes; watchlist & price alerts implemented; portfolio PnL implemented; marketplace search/filter/sort implemented; transactions filter + CSV export; auth (no 2FA yet).

### NFT (OpenSea, Blur)

- Discovery, search, filter, collection stats. Blur: trader vs collector mode; portfolio; analytics; bidding.
- OrionA: marketplace grid, live price, search/filter/sort, watchlist on Home.

### OrionA mobile today (summary)

- Auth, home (balance, yield, assets, stats, trending, watchlist), marketplace (search, filter, sort), asset detail (3D, chart, buy/sell), portfolio (PnL), transactions (filter, export), profile, real-time, i18n.
- **Gaps vs research:** No order book/limit orders; no 2FA; chart is area (not candlestick).

---

## Recommended improvements (prioritized)

**High impact (done or feasible):**

1. Persist watchlist/favorites — API + DB; show on Home. ✅
2. Marketplace search, filter, sort. ✅
3. Portfolio PnL (per position + total). ✅
4. Price alerts (in-app). ✅
5. Transactions filter + CSV export. ✅

**Medium:**

- Order book/depth if backend allows; limit orders; chart candlestick/indicators; **2FA (TOTP)**.

**Lower:**

- Pro vs simple mode; dashboard customization; performance/polish.

---

## Summary table

| Area          | Binance/NFT     | OrionA today        | Top improvement           |
|---------------|-----------------|---------------------|---------------------------|
| Orders        | Market + limit  | Market only         | Limit if backend allows   |
| Discovery     | Search, filter  | List + search/filter| Watchlist + sort ✅       |
| Portfolio     | PnL, history    | Value + yield + PnL ✅ | Per-asset PnL + ranges  |
| Chart         | Candlestick     | Area, timeframes    | Candlestick + indicators  |
| Alerts        | Price alerts    | Price alerts ✅     | In-app first              |
| Security      | 2FA             | Password            | 2FA (TOTP)                |
| Transactions  | Filter, export  | Filter + export ✅  | CSV export                |

Watchlist, search/filter/sort, portfolio PnL, price alerts, and transaction export are implemented. 2FA would strengthen trust.

---

## Security (mobile app)

- **Token storage:** expo-secure-store on native (encrypted); AsyncStorage on web.
- **401:** Any API 401 clears token and emits OrionaUnauthorized; AuthContext signs out and clears session.
