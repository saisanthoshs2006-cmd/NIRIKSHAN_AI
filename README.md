# NIRIKSHAN AI

AI-assisted monitoring dashboard for MPLADS infrastructure works — risk scoring, duplicate/overlap
detection, vendor-network analysis, and an AI copilot for government reviewers.

## Tech stack

- **Frontend**: React 19 + TypeScript, Vite, Tailwind CSS, React Router, Recharts
- **Backend**: Express 5, Node's built-in `node:sqlite`, JWT auth (`jsonwebtoken` + `bcryptjs`)
- **AI**: Groq (`openai/gpt-oss-20b`) for the copilot chat and investigation-brief generation

## Architecture

- `server/db.js` — SQLite schema, seeding, and CRUD helpers. Data lives in `server/data/nirikshan.db`
  (gitignored); seed data is `server/data/rawWorks.json`.
- `server/riskEngine.js` — the risk-scoring algorithm (single source of truth; the frontend no
  longer duplicates this — see `src/lib/riskEngine.ts` for just the shared TypeScript types).
- `server/retrieval.js` — picks the works relevant to a copilot question (district/vendor/work-ID/
  keyword matching) instead of always sending a fixed top-N slice to the LLM.
- `server/auth.js` — JWT issuing/verification + role middleware (`admin` / `officer`).
- `src/hooks/useWorks.ts` — fetches `/api/works` and is the data source for every page (replaces the
  old hardcoded `mockData.ts` array).

## Running locally

### 1. Prerequisites

```bash
node --version
```

Needs **Node.js v22.5 or newer** (v24 LTS recommended) — the backend uses Node's built-in
`node:sqlite`, no extra native DB dependency to install. Also needs `git`.

### 2. Clone the repo

```bash
git clone https://github.com/saisanthoshs2006-cmd/NIRIKSHAN_AI.git
cd NIRIKSHAN_AI
```

### 3. Install dependencies

```bash
npm install
```

### 4. Set up environment variables

```bash
cp .env.example .env
```

Open the new `.env` and fill in `GROQ_API_KEY` (free key from [console.groq.com](https://console.groq.com))
for the AI Copilot and investigation-brief endpoints to work; the rest of the app functions without it.

### 5. Start the backend (Terminal 1)

```bash
npm run server   # Express API on http://localhost:4001 (seeds the SQLite DB on first run)
```

Auto-seeds the SQLite database from the real MPLADS dataset on first run (only happens once —
creates `server/data/nirikshan.db`).

### 6. Start the frontend (Terminal 2)

```bash
npm run dev      # Vite dev server on http://localhost:5173 (proxies /api to the server above)
```

### 7. Open it

Go to **http://localhost:5173** and log in with a demo account below.

### Troubleshooting

- `node:sqlite` errors → Node version too old, upgrade to v22.5+.
- Port `4001` or `5173` already in use → kill whatever's on it, or edit the port in
  `vite.config.ts` / `server/index.js`.
- Copilot returns an error about `GROQ_API_KEY` → expected if `.env` wasn't filled in; everything
  else still works.

### Demo accounts

| Role    | Email                 | Password    |
|---------|------------------------|-------------|
| admin   | admin@nirikshan.ai     | Admin@123   |
| officer | officer@nirikshan.ai   | Officer@123 |

See `server/README-AUTH.md` for details.

## Dataset

The DB seeds from `server/data/rawWorks.json` on first run. This currently holds a **real dataset**
ingested from the MPLADS portal's PDF exports (Works Recommended/Sanctioned/Completed) — ~9,800
works nationwide, joined across their lifecycle by reference code, with risk signals derived (not
hand-labeled) from real fields. See `server/scripts/pdf-ingest/README.md` for the full pipeline and
its data-quality decisions, and `server/data/rawWorks.demo.json` for the original small curated
demo dataset (swap it back into `rawWorks.json` and delete `server/data/nirikshan.db` to revert).

## Known limitation

The SQLite database is a local file (`server/data/nirikshan.db`). This is correct for local
development and demos, but **will not persist on Vercel's serverless deployment** (ephemeral
filesystem, no shared state across invocations). For a live persistent deployment, swap
`server/db.js` for a hosted Postgres (e.g. Neon/Supabase) — the rest of the backend (routes, auth,
risk engine) is unaffected by that swap.
