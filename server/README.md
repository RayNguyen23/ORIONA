# ORIONA Server — Documentation

Overview, security, scaling, and migrations for the **server** package.

**Part of ORIONA (one repo).** For the full stack and how to run everything together, see the repo root [README](../README.md) and [INTEGRATION.md](../INTEGRATION.md).

---

## 1. Overview — ORIONA: Own the Infinite

> **The First 3D-Asset Fractionalized Invest-Betting Ecosystem.**

- **Democratizing Assets:** Chia nhỏ tài sản triệu đô thành hàng triệu mảnh nhỏ.
- **Visual Investment:** Tương tác trực tiếp với tài sản qua mô hình 3D.
- **Gamified Returns:** Streaming dividends, Ghost Protocol, Reset hook.

### Tech stack

| Layer       | Technology        |
|------------|--------------------|
| Runtime    | Node.js (Express) |
| Real-time  | Socket.io          |
| Database   | MySQL 8.0          |
| Security   | JWT & Bcrypt       |
| Logging    | Winston            |

### Structure

```text
server/
├── src/
│   ├── config/         # Database & Socket
│   ├── controllers/    # API handling (Admin, Auth, Asset)
│   ├── middleware/     # JWT Auth & Authorization
│   ├── models/         # Data layer
│   ├── routes/         # Express routes
│   ├── services/       # Engine, Trade, Auth
│   └── utils/          # Logger
├── public/uploads/     # 3D models
├── logs/
└── server.js
```

Optional env: **ADMIN_QUERY_KEY** — secret for admin Database "Enter query" (read-only SQL).

---

## 2. Security (Highest)

### Protections

- **JWT:** JWT_SECRET required in production (long, random). No default in prod. Admin tokens shorter expiry (default 4h). User tokens default 24h.
- **Passwords:** bcrypt, configurable rounds (default 12, max 14) via BCRYPT_ROUNDS.
- **Rate limiting:** General RATE_LIMIT_MAX per IP per 15 min. Auth (login/register): RATE_LIMIT_AUTH_MAX (default 10) per IP per 15 min.
- **Admin:** Only role ADMIN for /api/admin/*. Optional X-Admin-Key header when ADMIN_API_KEY set. Database query only with ADMIN_QUERY_KEY; read-only SQL only.
- **Headers/CORS:** Helmet (HSTS, CSP in prod). CORS_ORIGIN for allowed origins in prod.
- **Body size:** express.json/urlencoded limit 1mb.

### Env (production)

| Variable              | Required (prod) | Description |
|-----------------------|----------------|-------------|
| JWT_SECRET            | **Yes**        | Long random (e.g. `openssl rand -base64 48`) |
| ADMIN_QUERY_KEY       | For DB query   | Key for /api/admin/database/query |
| ADMIN_API_KEY         | Optional       | If set, admin requests need header X-Admin-Key |
| BCRYPT_ROUNDS         | No             | 10–14, default 12 |
| JWT_EXPIRY / JWT_ADMIN_EXPIRY | No | e.g. 24h, 4h |
| CORS_ORIGIN            | Recommended   | Comma-separated origins |
| RATE_LIMIT_AUTH_MAX    | No             | Default 10 |

### Admin app

- Set REACT_APP_ADMIN_API_KEY = server ADMIN_API_KEY so admin sends X-Admin-Key.
- Inactivity: auto-logout 15 min. Any 401 clears token and logs out.

### Mobile

- Token: expo-secure-store on native; AsyncStorage on web. Any 401 clears token and emits OrionaUnauthorized; AuthContext signs out.

---

## 3. Scaling to 1M Users

### Implemented

1. **DB:** DB_POOL_SIZE (e.g. 100–200). Indexes: transactions (created_at, status), (user_id, created_at).
2. **Dividends:** Batched portfolio read (chunks of 5000) and batched earnings write (chunks of 200). O(chunks) DB round-trips.
3. **API:** compression(), rate limit, GET /health (200/503 with db check).
4. **Redis (optional):** REDIS_URL → Socket.IO Redis adapter for multi-node.
5. **Env:** DB_POOL_SIZE, REDIS_URL, RATE_LIMIT_MAX, RUN_ENGINE (set 0 on API-only instances).

### Architecture

- Load balancer → N app instances. One MySQL (or + read replicas). One Redis for Socket.IO. Engine runs on **one** instance only (RUN_ENGINE=0 on others).

### Checklist (1M users)

- [ ] MySQL max_connections for DB_POOL_SIZE × instances
- [ ] Migration 028 applied
- [ ] REDIS_URL when multiple instances
- [ ] Only one process runs engine
- [ ] Health check used by LB
- [ ] Monitoring (DB, Redis, CPU, memory)

### Run

- Dev: `npm run dev`. Prod: `npm start` (NODE_ENV=production + env vars).

---

## 4. Database Migrations

### How it works (src/migration)

- SQL files run in numerical order on server start.
- Flow: check DB connection → ensure DB exists → run migrations for missing tables.
- New migration: create `XXX_description.sql`, use CREATE TABLE IF NOT EXISTS. Runs on next start.

Manual: run SQL files in MySQL client (SOURCE path/to/001_....sql; etc.).

### Migration summary

**Core:** users (001), assets (002), portfolios (003), transactions (004), price_history (005).  
**System:** bot_trajectories (006), ghost_events (007), market_stats (012).  
**Activity:** whale_activity (013), earnings_history (014).  
**Schema updates:** 015 (assets columns), 016 (portfolios purchase_price_avg), 017 (seed).  
**Later:** 018–028 (uuid, withdraw, indexes for scale, etc.).  
**Blockchain:** 030 (users.wallet_address for linked Web3 wallet).

Execution order: 001 → 002 → … → 030. Idempotent (IF NOT EXISTS, duplicate column/index handled).

---

## 5. Blockchain (optional)

When **BLOCKCHAIN_ENABLED=1**, buy/sell are mirrored on-chain via the **OrionaFragments** contract (mint on buy, burn on sell). Users must link an Ethereum address in Profile (stored in `users.wallet_address`); migration **030** adds this column.

| Env | Description |
|-----|-------------|
| BLOCKCHAIN_ENABLED | `1` or `true` to enable on-chain sync |
| ORIONA_CONTRACT_ADDRESS | Deployed OrionaFragments contract address |
| ORIONA_CHAIN_RPC_URL | RPC URL (e.g. Sepolia, Polygon Amoy) |
| ORIONA_BLOCKCHAIN_PRIVATE_KEY | Backend wallet private key (minter); use KMS in production |

Deploy the contract from the **oriona-contracts/** folder in this repo (`cd oriona-contracts && npx hardhat run scripts/deploy.js --network polygon`), then add the printed address to this folder’s `.env` and set the minter to the same wallet used for ORIONA_BLOCKCHAIN_PRIVATE_KEY.
