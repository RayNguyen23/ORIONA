# ORIONA

**The First 3D-Asset Fractionalized Invest-Betting Ecosystem.**

Democratizing high-value 3D assets through fractional ownership, real-time trading, and gamified returns (streaming dividends, Ghost Protocol).

---

## Repo structure (all in one repo)

ORIONA is a **single repository** with five main packages:

| Folder | Description |
|--------|-------------|
| **server/** | Node.js API, Socket.IO, price engine, migrations, admin & auth. See [server/README.md](server/README.md). |
| **oriona-admin/** | React admin dashboard: users, assets, transactions, AI assistant, system. See [oriona-admin/README.md](oriona-admin/README.md). |
| **oriona-mobile-official/** | Expo (React Native) app: auth, portfolio, trading, 2FA, i18n. See [oriona-mobile-official/README.md](oriona-mobile-official/README.md). |
| **oriona-contracts/** | Solidity: **OrionaFragments** (mint/burn). Used by server for on-chain sync after buy/sell. See [oriona-contracts/README.md](oriona-contracts/README.md). |
| **oriona-blockchain/** | Solidity: **OrionaRWA** (ERC1155 RWA). Optional; deploy for RWA metadata/ownership. |

---

## How they work together

1. **Database** — Server uses MySQL. Run migrations from `server/` on first run.
2. **Blockchain (optional)** — Deploy **OrionaFragments** from `oriona-contracts/`; put the deployed address in **server/.env** as `ORIONA_CONTRACT_ADDRESS` and set `BLOCKCHAIN_ENABLED=1`.
3. **Server** — API + Socket.IO + engine. Admin and mobile call this.
4. **Admin** — Points to server via `REACT_APP_API_URL` (default `http://localhost:3001`).
5. **Mobile** — Points to server via `EXPO_PUBLIC_ORIONA_API_URL` (e.g. `http://YOUR_IP:3001` for device, `http://localhost:3001` for simulator).

See **[INTEGRATION.md](INTEGRATION.md)** for step-by-step “run everything together.”

---

## Quick start (development)

Clone this repo once, then run each package from its folder:

```bash
git clone https://github.com/RayNguyen23/ORIONA.git
cd ORIONA
```

1. **Server:**  
   `cd server && cp .env.example .env` — set `JWT_SECRET`, DB, etc. Then `npm install && npm start`.

2. **Admin:**  
   `cd oriona-admin && npm install && npm start` — set `REACT_APP_API_URL` in `.env` if server is not on localhost:3001.

3. **Mobile:**  
   `cd oriona-mobile-official && cp .env.example .env` — set `EXPO_PUBLIC_ORIONA_API_URL`. Then `npm install && npx expo start`.

4. **Contracts (OrionaFragments, for server sync):**  
   `cd oriona-contracts && cp .env.example .env` — set `ORIONA_CHAIN_RPC_URL`, `ORIONA_BLOCKCHAIN_PRIVATE_KEY`.  
   `npx hardhat run scripts/deploy.js --network polygon` — add the printed address to **server/.env** as `ORIONA_CONTRACT_ADDRESS` and `BLOCKCHAIN_ENABLED=1`.

5. **Blockchain (OrionaRWA, optional):**  
   `cd oriona-blockchain && cp .env.example .env` — same env vars. `npm run compile && npm run deploy` when needed.

Full details in [INTEGRATION.md](INTEGRATION.md).

---

## Production & open source

- **Before your first push:** See [PRE_PUSH_CHECKLIST.md](PRE_PUSH_CHECKLIST.md) (no secrets, no `.env`, verify .gitignore).
- **Secrets:** All secrets live in `.env` in each package folder; `.env` is gitignored (see root [.gitignore](.gitignore)). Use each package’s `.env.example` as a template.
- **Production:** Set a strong `JWT_SECRET`, restrict `CORS_ORIGIN`, use Redis for multi-node; see [server/README.md](server/README.md) and server SCALING.md if present.
- **License:** MIT — see [LICENSE](LICENSE).
- **Open sourcing:** See [OPEN_SOURCE_GUIDE.md](OPEN_SOURCE_GUIDE.md). [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) describe how to contribute and report security issues.
