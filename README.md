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

```bash
npm install
npm run server   # Express API on http://localhost:4001 (seeds the SQLite DB on first run)
npm run dev      # Vite dev server on http://localhost:5173 (proxies /api to the server above)
```

Requires a `.env` file (copy `.env.example`) with `GROQ_API_KEY` set for the AI copilot and
investigation-brief endpoints to work; the rest of the app functions without it.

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
