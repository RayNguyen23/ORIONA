# Oriona Admin — Documentation

Admin dashboard for the ORIONA server: stats, users, transactions, assets, Ghost Protocol bot targets.

**Part of ORIONA (one repo).** For the full stack and how to run everything together, see the repo root [README](../README.md) and [INTEGRATION.md](../INTEGRATION.md).

---

## Setup

1. **Server** must be running (e.g. `cd server && npm start` on port 3001).

2. **Admin user:** Log in with a user that has `role = 'ADMIN'`. If you have no admin yet:
   - Register via the Oriona mobile app or `/api/auth/register`, then in MySQL:
   - `UPDATE users SET role = 'ADMIN' WHERE email = 'your@email.com';`

3. **API URL (optional):** By default the dashboard calls `http://localhost:3001`. To use another server:
   - `REACT_APP_API_URL=http://your-server:3001` (create `.env` in this folder or set before `npm start`).

4. **Admin key (optional):** If the server has `ADMIN_API_KEY` set, set the same value in the admin app so every request sends the X-Admin-Key header:
   - `REACT_APP_ADMIN_API_KEY=your-admin-api-key` in `.env`.

---

## Run

```bash
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). Sign in with an admin account.

---

## Features

- **Overview** — Total users, money in, platform revenue, user vault, fragments circulating (from `/api/admin/financial/report`).
- **Users** — List, search, paginate; reset balance/portfolio, ban, activate.
- **Transactions** — List with type filter (BUY, SELL, DIVIDEND, DEPOSIT, RESET) and pagination.
- **Assets** — List assets, add new 3D assets (name, value, APY, .obj), set Ghost Protocol bot target / price matrix.
- **Database** — View tables, run read-only SQL (with ADMIN_QUERY_KEY).

---

## Security (admin app)

- **Inactivity:** Auto-logout after 15 min with no activity (mouse, key, touch, scroll).
- **401:** Any API response 401 clears token and logs out globally.

---

## Scripts

- `npm start` — Development mode (http://localhost:3000).
- `npm test` — Test runner.
- `npm run build` — Production build to `build/`.

See [Create React App documentation](https://facebook.github.io/create-react-app/docs/getting-started) for deployment and troubleshooting.
