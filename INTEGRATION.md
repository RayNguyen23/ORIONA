# ORIONA — Run everything together (one repo)

This guide gets **server**, **oriona-admin**, **oriona-mobile-official**, **oriona-contracts**, and **oriona-blockchain** working together. All live in **one repository**; clone once, then run each package from its folder.

## Prerequisites

- Node.js 18+ (22+ for oriona-blockchain Hardhat 3)
- MySQL 8 (for server)
- (Optional) Redis (for server rate limiting / Socket.IO scaling)
- (Optional) Polygon RPC and a wallet with gas for contract deploy

---

## 0. Clone the repo

```bash
git clone https://github.com/RayNguyen23/ORIONA.git
cd ORIONA
```

Replace `RayNguyen23` with your GitHub user or organization.

---

## 1. Database

Server uses MySQL. Create a database; the server runs migrations on first start.

```bash
# Create DB (MySQL client or GUI)
CREATE DATABASE oriona;
```

Set in **server/.env** (see step 2): `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_PORT`, `JWT_SECRET`.

---

## 2. Server

```bash
cd server
cp .env.example .env
# Edit .env: JWT_SECRET, DB_*, optional REDIS_URL, CORS_ORIGIN
npm install
npm start
```

Server listens on `http://0.0.0.0:3001`. Health: `GET http://localhost:3001/health`.

---

## 3. Blockchain (optional — for on-chain buy/sell sync)

Server can mirror buy/sell on-chain using **OrionaFragments** from **oriona-contracts**. Use the same RPC and key in server and oriona-contracts.

### 3.1 Deploy OrionaFragments (oriona-contracts)

```bash
cd oriona-contracts
cp .env.example .env
# Set ORIONA_CHAIN_RPC_URL, ORIONA_BLOCKCHAIN_PRIVATE_KEY (same as server)
npm install
npx hardhat run scripts/deploy.js --network polygon
```

Copy the printed **ORIONA_CONTRACT_ADDRESS** into **server/.env**:

```env
BLOCKCHAIN_ENABLED=1
ORIONA_CONTRACT_ADDRESS=0x...
ORIONA_CHAIN_RPC_URL=https://...
ORIONA_BLOCKCHAIN_PRIVATE_KEY=0x...
```

Restart the server. Buys/sells (when the user has a linked wallet) will mint/burn on-chain.

### 3.2 OrionaRWA (oriona-blockchain, optional)

**OrionaRWA** is an ERC1155 contract for RWA metadata. The server’s buy/sell sync uses **OrionaFragments** only. Deploy OrionaRWA only if you need it:

```bash
cd oriona-blockchain
cp .env.example .env
# Same ORIONA_CHAIN_RPC_URL, ORIONA_BLOCKCHAIN_PRIVATE_KEY
npm install
npm run compile
npm run deploy
```

---

## 4. Admin dashboard

```bash
cd oriona-admin
npm install
# Optional: .env with REACT_APP_API_URL=http://localhost:3001 (default)
# Optional: REACT_APP_ADMIN_API_KEY if server has ADMIN_API_KEY
npm start
```

Open [http://localhost:3000](http://localhost:3000). You need an admin user: register via mobile or API, then in MySQL:

```sql
UPDATE users SET role = 'ADMIN' WHERE email = 'your@email.com';
```

---

## 5. Mobile app

```bash
cd oriona-mobile-official
cp .env.example .env
# EXPO_PUBLIC_ORIONA_API_URL:
#   Simulator: http://localhost:3001
#   Physical device (same Wi‑Fi): http://YOUR_PC_IP:3001 (e.g. http://192.168.1.100:3001)
npm install
npx expo start
```

Run on simulator or device. Ensure the server is reachable at the URL you set (firewall, same network).

---

## Env var summary

| Variable | Folder | Purpose |
|----------|--------|--------|
| `JWT_SECRET` | server | Required; auth |
| `DB_*` | server | MySQL connection |
| `ORIONA_CHAIN_RPC_URL` | server, oriona-contracts, oriona-blockchain | RPC for chain (e.g. Polygon) |
| `ORIONA_BLOCKCHAIN_PRIVATE_KEY` | server, oriona-contracts, oriona-blockchain | Deployer / minter key |
| `ORIONA_CONTRACT_ADDRESS` | server | Deployed OrionaFragments address (after deploy from oriona-contracts) |
| `BLOCKCHAIN_ENABLED` | server | `1` or `true` to enable on-chain mint/burn |
| `REACT_APP_API_URL` | oriona-admin | Server URL (default localhost:3001) |
| `REACT_APP_ADMIN_API_KEY` | oriona-admin | Optional; must match server `ADMIN_API_KEY` |
| `EXPO_PUBLIC_ORIONA_API_URL` | oriona-mobile-official | Server URL (IP for device, localhost for simulator) |

Using the same `ORIONA_CHAIN_RPC_URL` and `ORIONA_BLOCKCHAIN_PRIVATE_KEY` in server, oriona-contracts, and oriona-blockchain keeps one wallet and one RPC for the whole stack.
