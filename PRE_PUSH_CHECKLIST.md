# Pre-push checklist — ORIONA (one repo)

Run this **before your first push** to a public (or new) Git remote.

---

## 1. No secrets or sensitive files

- [ ] **No `.env` committed** — The root `.gitignore` ignores `.env` everywhere. From repo root run:
  ```bash
  git status
  ```
  Confirm **no** `.env` file appears under "Changes to be committed" or "Untracked files". If it does, do **not** add it; it is ignored for a reason.

- [ ] **No real values in `.env.example`** — All `.env.example` files must contain only placeholders (e.g. `your-strong-secret-here`, `0x...`, `YOUR_KEY`). Never put real JWT_SECRET, API keys, or private keys in `.env.example`.

- [ ] **No secrets in source** — Search for accidental paste:
  - No `Bearer OE7...` or other API keys in `.js`/`.ts`/`.tsx`.
  - No real private keys (long `0x...` hex) in code.
  - **ORIONA_SECRET** in `server/src` is the **dev-only JWT fallback**; production refuses to start if `JWT_SECRET` is missing or equals `ORIONA_SECRET` (see `server/server.js`). No change needed; just ensure production uses a real `JWT_SECRET`.

---

## 2. Security-related

- [ ] **server/test-api.js** — Contains test passwords (`AdminPassword123`, `UserPassword123`) for **local automated tests only**. The file header states "LOCAL/DEV ONLY. Do not run against production." Do not run this script against a production server or database.

- [ ] **Admin / Database** — If you use `ADMIN_QUERY_KEY` or `ADMIN_API_KEY`, they must exist only in `.env`, never in the repo.

---

## 3. Git ignore

- [ ] Root **.gitignore** includes: `.env`, `.env.local`, `.env.*.local`, `node_modules/`, `server/logs/`, `server/public/uploads/`, and package-specific build/artifact dirs. No need to commit lock files unless you want reproducible installs (then remove `package-lock.json` from `.gitignore`).

---

## 4. Docs and links

- [ ] **README.md** and **INTEGRATION.md** describe the **one-repo** layout (folders: server, oriona-admin, oriona-mobile-official, oriona-contracts, oriona-blockchain).
- [ ] Links between root README and package READMEs use relative paths (e.g. `[server/README.md](server/README.md)`); they work from the repo root.

---

## 5. Before you push

```bash
cd /path/to/ORIONA
git status
git add .
git status   # again — confirm no .env, no secrets
```

If anything sensitive appears, **unstage** it and fix (e.g. remove from tracking or add to `.gitignore`). Then:

```bash
git commit -m "Initial public release"
git remote add origin https://github.com/RayNguyen23/ORIONA.git
git push -u origin main
```

---

## Quick summary

| Check | Action |
|-------|--------|
| .env | Must not appear in `git status` (ignored by .gitignore) |
| .env.example | Placeholders only; no real keys |
| test-api.js | Local/dev only; do not run vs production |
| ORIONA_SECRET in code | Dev fallback only; set real JWT_SECRET in production |
| One repo | README/INTEGRATION match current layout |

Once these are done, the repo is ready to push.
