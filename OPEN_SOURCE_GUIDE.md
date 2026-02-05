# Guide: Open Sourcing ORIONA

**Current setup: one repo (monorepo).** You have a single repository with `server/`, `oriona-admin/`, `oriona-mobile-official/`, `oriona-contracts/`, `oriona-blockchain/`. Do the pre-publish checklist once at the repo root, then push that one repo to GitHub. The sections below about "5 separate repos" apply if you later split into five repositories; for now, use "Pre-publish checklist" and "Quick checklist" with one repo in mind.

---

## What gets exposed if you open source server and admin

If you make **oriona-server** and **oriona-admin** public, anyone can see in the **code**:

- **Income / financial logic** — How revenue, deposits, user vault, and financial reports are calculated (endpoints, SQL, dashboard UI).
- **Bot / market-price logic** — How the Ghost Protocol engine works: tick loop, set target, price matrix, bot activity log, and how the bot changes market prices.

**Important:** Opening the repo exposes the **mechanism** (how it works), not your **live data**. Your actual revenue, user counts, and bot activity live in your database and runtime; they are not in the repo. So unless you deploy the admin publicly without auth, people see the *code*, not your *numbers*.

If you **do not** want anyone to see how income is aggregated or how the bot drives prices, keep **server** and **admin** **private** and open source only the rest (see options below).

---

## Previous commits will appear — clean history or use a fresh repo

When you make a repo **public**, **all past commits** are visible. Anyone can run `git log`, browse old commits, or run `git show <old-commit>:.env.example` and see what `.env.example` (or any file) contained in the past. So if you ever committed:

- Real values in **.env.example** (e.g. real JWT_SECRET, ADMIN_QUERY_KEY, API keys, private keys),
- Or **.env** before it was gitignored,
- Or secrets in any other file,

those values are still in the **history** and will be exposed when the repo goes public.

**You must either clean history or publish without history.**

### Option A: Publish with no history (recommended — simplest and safest)

Create a **new** repo that has **only the current state**, no past commits. Then push that as the public repo.

**For each repo you want to make public:**

1. **Copy the current files** (excluding `.env`, `node_modules`, build artifacts, logs). Do **not** copy `.git`.
   ```bash
   # Example for "server" — adjust path and exclude list
   cd /path/to/ORIONA
   mkdir oriona-server-public && cd oriona-server-public
   rsync -av --exclude='.git' --exclude='node_modules' --exclude='.env' --exclude='logs' ../server/ .
   # Or use xcopy / robocopy on Windows, or manually copy and skip .git, node_modules, .env, logs
   ```
2. **Ensure .env.example has only placeholders** (no real keys, no real JWT_SECRET, no real private keys). Edit if needed.
3. **Init a new Git repo and make one commit:**
   ```bash
   git init
   git add .
   git status   # confirm no .env, no secrets
   git commit -m "Initial public release"
   git branch -M main
   git remote add origin https://github.com/RayNguyen23/oriona-server.git
   git push -u origin main
   ```
4. The **public repo** now has **no history** — only this one commit. Old commits (and any past .env.example or secrets) are not in this repo.

**Keep your original repo (with full history) private or local.** Use the “public” copy only for pushing to GitHub. For future updates: change files in the public copy (or re-rsync from your main repo after cleaning), commit, push.

### Option B: Rewrite history in the existing repo

If you want to **keep** the same repo and its history but remove or change sensitive content in **all** past commits, use history-rewriting tools. This rewrites every commit and is more involved.

1. **Back up the repo** (copy the whole folder elsewhere).
2. **Rotate all secrets** that ever appeared in the repo (JWT, API keys, DB passwords, private keys). Assume they are compromised.
3. **Remove or replace sensitive files in history:**
   - **git filter-repo** (recommended): e.g. remove `.env` from all commits, or replace `.env.example` with a safe version in all commits. See [git filter-repo](https://github.com/newren/git-filter-repo).
   - **BFG Repo-Cleaner**: e.g. delete a file from history or replace a string in all commits.
4. **Force-push** to the (new) public remote. Anyone who had cloned the old repo will need to re-clone.

**Summary:** Prefer **Option A (fresh repo, no history)** so nothing from the past can leak. Use Option B only if you need to preserve commit history and are comfortable with history rewriting.

---

## Repos to open source (you can choose which)

| Repo | Contents | If public, they see … |
|------|----------|------------------------|
| **server** | Node.js API, Socket.IO, **engine, financial endpoints, bot endpoints** | Income logic, Ghost Protocol / bot logic, how prices are driven |
| **oriona-admin** | React admin dashboard | UI for financial overview, bot controls, AI assistant — structure of what admins see |
| **oriona-mobile-official** | Expo (React Native) app | Client app only; no server income or bot logic |
| **oriona-contracts** | OrionaFragments (mint/burn), Hardhat 2 | On-chain ownership contract only |
| **oriona-blockchain** | OrionaRWA (ERC1155), Hardhat 3 | RWA contract only |

**Options:**

1. **Open source only mobile + contracts + blockchain (recommended if you want to hide income and bot logic)**  
   Keep **oriona-server** and **oriona-admin** **private**. Publish only **oriona-mobile**, **oriona-contracts**, **oriona-blockchain**. In the meta repo README, list only these three as public; say “Backend and admin are private” and that others need to run their own server (or use your hosted API) to use the mobile app.

2. **Open source everything**  
   Accept that the *mechanism* (income aggregation, Ghost Protocol / bot) is visible in code. Your *data* (revenue, bot logs) stays in your DB and is not exposed unless you deploy admin publicly.

3. **Open source a “community” server/admin**  
   Maintain a second, stripped version of server (no engine, no financial report, no bot endpoints) and admin (no financial dashboard, no bot controls) and publish those. More work; you maintain two codebases.

---

## Repos to open source (full list)

| Repo | Contents | Suggested name on GitHub |
|------|----------|---------------------------|
| **server** | Node.js API, Socket.IO, engine, migrations | `oriona-server` or `oriona-backend` |
| **oriona-admin** | React admin dashboard | `oriona-admin` |
| **oriona-mobile-official** | Expo (React Native) app | `oriona-mobile` or `oriona-app` |
| **oriona-contracts** | OrionaFragments (mint/burn), Hardhat 2 | `oriona-contracts` |
| **oriona-blockchain** | OrionaRWA (ERC1155), Hardhat 3 | `oriona-blockchain` |

**Optional 6th repo (meta):** A small repo (e.g. `ORIONA` or `oriona-platform`) that **only** contains:
- README.md (overview + table of links to the **public** repos only — e.g. only mobile, contracts, blockchain if server and admin are private)
- INTEGRATION.md (clone-and-run steps; if server/admin are private, describe “run your own server” or “use hosted API” for the mobile app)
- CONTRIBUTING.md, SECURITY.md, LICENSE

No code. This gives one landing page (e.g. `github.com/RayNguyen23/ORIONA`) for the whole project. Each public repo keeps its own LICENSE and README (with a “Part of ORIONA” link to the meta repo).

---

## 1. Pre-publish checklist (do this in each repo)

Run these in **each repo you choose to make public** (e.g. only oriona-mobile, oriona-contracts, oriona-blockchain if server and admin stay private — and in the meta repo if you use one).

### 1.1 No secrets

- [ ] **No `.env` committed** — `.env` must be in `.gitignore`. Check:
  ```bash
  cd path/to/repo
  git status
  git check-ignore .env && echo ".env is ignored" || echo "WARNING: .env not ignored"
  ```
- [ ] **No real keys in `.env.example`** — Only placeholders (e.g. `your-strong-secret-here`, `0x...`). Remember: **old commits** are visible too. If `.env.example` or any file ever had real values in the past, use a **fresh repo (no history)** or **rewrite history** (see section “Previous commits will appear”) before pushing to public.
- [ ] **No secrets in code** — Search for accidental paste (API keys, JWT, private keys) and move them to env.

### 1.2 Each repo has

- [ ] **LICENSE** — Copy the same MIT LICENSE into each repo; keep copyright and year correct.
- [ ] **README.md** — Describes that repo and links to the **meta repo** (or to INTEGRATION.md) for “how everything works together.” Use placeholder URLs until you create the meta repo, e.g. `https://github.com/RayNguyen23/ORIONA`.
- [ ] **.gitignore** — `.env`, `node_modules`, logs, build artifacts (already set per package).

### 1.3 Meta repo only (if you use one)

- [ ] **README.md** — Overview of ORIONA and a table of the 5 repo links (see below).
- [ ] **INTEGRATION.md** — How to run server, admin, mobile, contracts, blockchain together; use **full repo URLs** (e.g. `https://github.com/RayNguyen23/oriona-server`).
- [ ] **CONTRIBUTING.md** — How to contribute (any repo).
- [ ] **SECURITY.md** — How to report vulnerabilities; add your contact (email or GitHub private reporting).
- [ ] **LICENSE** — MIT.

---

## 2. Create the public repositories

### 2.1 Create 5 (or 6) repos on GitHub

1. Go to GitHub → New repository (or your org).
2. Create **one repo per component**:
   - `oriona-server` (or `oriona-backend`) — from your **server** folder
   - `oriona-admin` — from **oriona-admin**
   - `oriona-mobile` (or `oriona-app`) — from **oriona-mobile-official**
   - `oriona-contracts` — from **oriona-contracts**
   - `oriona-blockchain` — from **oriona-blockchain**
3. Optional: create **ORIONA** (or `oriona-platform`) as the **meta repo** — no code, only README, INTEGRATION.md, CONTRIBUTING.md, SECURITY.md, LICENSE.

For each repo: **Public**, do **not** “Add a README” (you already have content).

### 2.2 Push each repo

In **each** of the 5 project directories (and meta if you use it):

```bash
cd path/to/server   # then oriona-admin, oriona-mobile-official, etc.
git remote add origin https://github.com/YOUR_USERNAME/oriona-server.git
# or: git remote set-url origin https://github.com/YOUR_USERNAME/oriona-server.git
git add .
git status   # confirm no .env or secrets
git branch -M main
git push -u origin main
```

Repeat for:

- `oriona-admin` → `https://github.com/YOUR_USERNAME/oriona-admin.git`
- `oriona-mobile-official` → `https://github.com/YOUR_USERNAME/oriona-mobile.git` (or same name)
- `oriona-contracts` → `https://github.com/YOUR_USERNAME/oriona-contracts.git`
- `oriona-blockchain` → `https://github.com/YOUR_USERNAME/oriona-blockchain.git`

### 2.3 Meta repo (optional)

If you created a 6th “meta” repo:

```bash
mkdir ORIONA-meta && cd ORIONA-meta
git init
# Copy README.md, INTEGRATION.md, CONTRIBUTING.md, SECURITY.md, LICENSE from your current ORIONA root
# Edit README.md and INTEGRATION.md: replace relative links with full repo URLs (see below)
git add .
git commit -m "Meta repo: ORIONA project overview and integration guide"
git remote add origin https://github.com/YOUR_USERNAME/ORIONA.git
git push -u origin main
```

---

## 3. Link the repos in docs

### 3.1 Meta repo README

Use a **table of repo URLs** (example; replace `RayNguyen23` with your GitHub user or org):

| Repo | Description | Link |
|------|-------------|------|
| **oriona-server** | Node.js API, Socket.IO, engine | https://github.com/RayNguyen23/oriona-server |
| **oriona-admin** | React admin dashboard | https://github.com/RayNguyen23/oriona-admin |
| **oriona-mobile** | Expo app | https://github.com/RayNguyen23/oriona-mobile |
| **oriona-contracts** | OrionaFragments (mint/burn) | https://github.com/RayNguyen23/oriona-contracts |
| **oriona-blockchain** | OrionaRWA (ERC1155) | https://github.com/RayNguyen23/oriona-blockchain |

Quick start: “Clone and run each repo as in [INTEGRATION.md](INTEGRATION.md).”

### 3.2 INTEGRATION.md (in meta repo)

Replace “cd server” / “cd oriona-admin” with **clone** steps and repo URLs:

```markdown
## 2. Server

git clone https://github.com/RayNguyen23/oriona-server.git
cd oriona-server
cp .env.example .env
# Edit .env: JWT_SECRET, DB_*, ...
npm install
npm start
```

Do the same for admin, mobile, contracts, blockchain — each section starts with `git clone <repo-url>`.

### 3.3 Each of the 5 repos: README

At the top or bottom of each repo’s README, add:

- **Part of ORIONA.** For the full stack and how to run everything together, see [ORIONA](https://github.com/RayNguyen23/ORIONA) (or your meta repo URL).

---

## 4. Per-repo settings on GitHub

For **each** of the 5 repos (and meta):

- **About** — Short description and topics (e.g. `nodejs`, `react`, `expo`, `solidity`, `ethereum`, `oriona` as needed).
- **Features** — Enable Issues (and optionally Discussions).

---

## 5. First release (optional)

In each repo where you want versioning:

```bash
cd path/to/repo
git tag -a v1.0.0 -m "Initial open source release"
git push origin v1.0.0
```

Then create a GitHub Release from that tag and add a short note (e.g. “Initial public release; see README and INTEGRATION in the meta repo.”).

---

## 6. If you ever committed secrets

If any repo ever had `.env` or real keys committed:

1. **Rotate** all affected secrets (JWT, DB, API keys, blockchain keys).
2. **Clean history** in that repo (e.g. `git filter-repo` or BFG), then force-push. Coordinate with collaborators.
3. In **SECURITY.md** (meta or that repo), note that keys were rotated.

---

## Quick checklist (5 separate repos)

| Step | Action |
|------|--------|
| 0 | **Decide which repos to open source:** All 5, or only mobile + contracts + blockchain (keep server and admin private to hide income and bot logic). |
| 0b | **Avoid leaking past commits:** If any repo ever had real values in `.env.example` or `.env` (or other secrets) in **any** commit, do **not** push that history. Use a **fresh repo** (copy files, init git, one commit, push) or **rewrite history** (git filter-repo / BFG). See section “Previous commits will appear”. |
| 1 | In **each repo you will publish**: confirm no `.env`/secrets in **current** files, LICENSE, README, .gitignore |
| 2 | Create **public repos** on GitHub for those only (and optionally 1 meta repo) |
| 3 | In each project folder you publish: add `origin` remote, push `main` |
| 4 | (Optional) Create meta repo, push README + INTEGRATION + CONTRIBUTING + SECURITY + LICENSE; if server/admin are private, list only the public repos and describe how others run the app (e.g. self-host server or use your API) |
| 5 | In README / INTEGRATION: use **full repo URLs** so clone-and-run works |
| 6 | In each public repo README: add “Part of ORIONA” and link to meta repo |
| 7 | (Optional) Tag v1.0.0 and create a Release in each public repo |

Once this is done, ORIONA is open source for the repos you chose to publish.
