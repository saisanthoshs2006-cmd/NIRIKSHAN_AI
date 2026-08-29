import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'
import fs from 'node:fs'
import bcrypt from 'bcryptjs'
import rawWorks from './data/rawWorks.json' with { type: 'json' }
import { deriveSignalsForDataset } from './deriveSignals.js'

const dataDir = path.resolve(process.cwd(), 'server/data')
fs.mkdirSync(dataDir, { recursive: true })
const dbPath = path.join(dataDir, 'nirikshan.db')

export const db = new DatabaseSync(dbPath)

db.exec(`
  CREATE TABLE IF NOT EXISTS works (
    id TEXT PRIMARY KEY,
    workName TEXT NOT NULL,
    description TEXT NOT NULL,
    district TEXT NOT NULL,
    state TEXT NOT NULL,
    category TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    sanctionedAmount REAL NOT NULL,
    expenditure REAL NOT NULL,
    physicalProgress REAL NOT NULL,
    financialProgress REAL NOT NULL,
    recommendationDate TEXT NOT NULL,
    sanctionDate TEXT,
    expectedCompletionDate TEXT,
    currentStatus TEXT NOT NULL,
    implementingAgency TEXT NOT NULL,
    vendor TEXT NOT NULL,
    constituency TEXT NOT NULL DEFAULT '',
    mp TEXT NOT NULL DEFAULT '',
    costVariancePct REAL NOT NULL DEFAULT 0,
    progressGap REAL NOT NULL DEFAULT 0,
    delayDays INTEGER NOT NULL DEFAULT 0,
    nearDuplicateDistanceKm REAL,
    duplicateMatchWorkIds TEXT NOT NULL DEFAULT '[]',
    vendorRepeatCount INTEGER NOT NULL DEFAULT 1,
    isCostAnomaly INTEGER NOT NULL DEFAULT 0,
    isDuplicateCandidate INTEGER NOT NULL DEFAULT 0,
    isDelayed INTEGER NOT NULL DEFAULT 0,
    riskSignals TEXT NOT NULL DEFAULT '[]',
    createdAt TEXT NOT NULL DEFAULT (datetime('now')),
    updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    passwordHash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'officer',
    createdAt TEXT NOT NULL DEFAULT (datetime('now'))
  );
`)

const workColumns = [
  'id', 'workName', 'description', 'district', 'state', 'category', 'latitude', 'longitude',
  'sanctionedAmount', 'expenditure', 'physicalProgress', 'financialProgress', 'recommendationDate',
  'sanctionDate', 'expectedCompletionDate', 'currentStatus', 'implementingAgency', 'vendor',
  'constituency', 'mp',
  'costVariancePct', 'progressGap', 'delayDays', 'nearDuplicateDistanceKm', 'duplicateMatchWorkIds',
  'vendorRepeatCount', 'isCostAnomaly', 'isDuplicateCandidate', 'isDelayed', 'riskSignals',
]

const rowToWork = (row) => ({
  ...row,
  duplicateMatchWorkIds: JSON.parse(row.duplicateMatchWorkIds),
  riskSignals: JSON.parse(row.riskSignals),
  isCostAnomaly: Boolean(row.isCostAnomaly),
  isDuplicateCandidate: Boolean(row.isDuplicateCandidate),
  isDelayed: Boolean(row.isDelayed),
})

const insertWorkStmt = db.prepare(`
  INSERT INTO works (${workColumns.join(', ')})
  VALUES (${workColumns.map((col) => `@${col}`).join(', ')})
`)

const toRowParams = (work) => ({
  ...work,
  duplicateMatchWorkIds: JSON.stringify(work.duplicateMatchWorkIds ?? []),
  riskSignals: JSON.stringify(work.riskSignals ?? []),
  isCostAnomaly: work.isCostAnomaly ? 1 : 0,
  isDuplicateCandidate: work.isDuplicateCandidate ? 1 : 0,
  isDelayed: work.isDelayed ? 1 : 0,
  nearDuplicateDistanceKm: work.nearDuplicateDistanceKm ?? null,
  latitude: work.latitude ?? null,
  longitude: work.longitude ?? null,
  constituency: work.constituency ?? '',
  mp: work.mp ?? '',
  sanctionDate: work.sanctionDate ?? null,
  expectedCompletionDate: work.expectedCompletionDate ?? null,
})

const seedIfEmpty = () => {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM works').get()
  if (count === 0) {
    // rawWorks.json holds raw fields only (no pre-labelled anomaly flags,
    // whether it's the curated demo set or a real portal-data dump) — derive
    // risk signals the same way the API and importer do, rather than
    // inserting rows with every signal silently defaulted to "no risk".
    const scoredWorks = deriveSignalsForDataset(
      rawWorks,
      (work) => (work._actualCompletionDate ? new Date(work._actualCompletionDate) : new Date()),
    )
    for (const work of scoredWorks) {
      const { _actualCompletionDate, ...clean } = work
      insertWorkStmt.run(toRowParams(clean))
    }
    console.log(`Seeded ${rawWorks.length} works into ${dbPath}`)
  }

  const { count: userCount } = db.prepare('SELECT COUNT(*) AS count FROM users').get()
  if (userCount === 0) {
    const insertUser = db.prepare('INSERT INTO users (name, email, passwordHash, role) VALUES (?, ?, ?, ?)')
    const seedUsers = [
      { name: 'District Admin', email: 'admin@nirikshan.ai', password: 'Admin@123', role: 'admin' },
      { name: 'Field Officer', email: 'officer@nirikshan.ai', password: 'Officer@123', role: 'officer' },
    ]
    for (const user of seedUsers) {
      const passwordHash = bcrypt.hashSync(user.password, 10)
      insertUser.run(user.name, user.email, passwordHash, user.role)
    }
    console.log(`Seeded ${seedUsers.length} demo users (see server/README-AUTH.md)`)
  }
}

seedIfEmpty()

export const listWorks = () => db.prepare('SELECT * FROM works ORDER BY id').all().map(rowToWork)

export const getWorkById = (id) => {
  const row = db.prepare('SELECT * FROM works WHERE id = ?').get(id)
  return row ? rowToWork(row) : null
}

export const createWork = (work) => {
  insertWorkStmt.run(toRowParams(work))
  return getWorkById(work.id)
}

export const updateWork = (id, updates) => {
  const existing = getWorkById(id)
  if (!existing) return null

  const merged = { ...existing, ...updates, id }
  const params = toRowParams(merged)
  const setClause = workColumns.filter((col) => col !== 'id').map((col) => `${col} = @${col}`).join(', ')
  db.prepare(`UPDATE works SET ${setClause}, updatedAt = datetime('now') WHERE id = @id`).run(params)
  return getWorkById(id)
}

export const deleteWork = (id) => {
  const result = db.prepare('DELETE FROM works WHERE id = ?').run(id)
  return result.changes > 0
}

export const getUserByEmail = (email) => db.prepare('SELECT * FROM users WHERE email = ?').get(email)

export const getUserById = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id)

export const createUser = ({ name, email, password, role }) => {
  const passwordHash = bcrypt.hashSync(password, 10)
  const result = db.prepare('INSERT INTO users (name, email, passwordHash, role) VALUES (?, ?, ?, ?)').run(name, email, passwordHash, role)
  return getUserById(Number(result.lastInsertRowid))
}
