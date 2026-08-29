# Demo accounts

Seeded automatically on first run (see `server/db.js`). Change these before any real deployment.

| Role    | Email                | Password     |
|---------|-----------------------|--------------|
| admin   | admin@nirikshan.ai    | Admin@123    |
| officer | officer@nirikshan.ai  | Officer@123  |

- `admin` can create/edit/delete works (`POST/PUT/DELETE /api/works`).
- `officer` has read-only access to works and full access to the AI copilot / investigation brief endpoints.

Data lives in `server/data/nirikshan.db` (SQLite, gitignored, built with Node's built-in `node:sqlite`). Delete that file and restart the server to reseed from `server/data/rawWorks.json`.
