// Imports a real MPLADS dataset (JSON array or CSV) into the SQLite DB,
// auto-deriving the risk-signal fields (cost anomaly, delay, duplicate
// candidates, vendor concentration) so the team only has to hand over the
// raw operational fields — no need to hand-label anomalies.
//
// Usage:
//   node server/scripts/importWorks.js path/to/works.json
//   node server/scripts/importWorks.js path/to/works.csv --merge
//
// Expected raw fields per work (CSV header row or JSON object keys):
//   id, workName, description, district, state, category, latitude, longitude,
//   sanctionedAmount, expenditure, physicalProgress, financialProgress,
//   recommendationDate, sanctionDate, expectedCompletionDate, currentStatus,
//   implementingAgency, vendor
// Dates should be ISO (YYYY-MM-DD). latitude/longitude are optional — without
// them, duplicate/overlap detection for that work is skipped.
//
// Default mode REPLACES the entire works table. Pass --merge to upsert
// instead (existing rows not in the file are left untouched).

import fs from 'node:fs'
import path from 'node:path'
import { db, listWorks, createWork, updateWork, getWorkById } from '../db.js'
import { deriveSignalsForDataset } from '../deriveSignals.js'

const numericFields = [
  'latitude', 'longitude', 'sanctionedAmount', 'expenditure', 'physicalProgress', 'financialProgress',
]

const parseCsv = (text) => {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"'
        i += 1
      } else if (char === '"') {
        inQuotes = false
      } else {
        field += char
      }
    } else if (char === '"') {
      inQuotes = true
    } else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += char
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  const [header, ...body] = rows.filter((r) => r.length > 1 || r[0] !== '')
  return body.map((cells) => {
    const record = {}
    header.forEach((key, index) => {
      const raw = cells[index] ?? ''
      record[key.trim()] = numericFields.includes(key.trim()) && raw !== '' ? Number(raw) : raw
    })
    return record
  })
}

const loadRawWorks = (filePath) => {
  const text = fs.readFileSync(filePath, 'utf8')
  const ext = path.extname(filePath).toLowerCase()

  if (ext === '.json') {
    const parsed = JSON.parse(text)
    return Array.isArray(parsed) ? parsed : parsed.works
  }
  if (ext === '.csv') {
    return parseCsv(text)
  }
  throw new Error(`Unsupported file type "${ext}". Use .json or .csv.`)
}

const main = () => {
  const [, , filePath, ...flags] = process.argv
  if (!filePath) {
    console.error('Usage: node server/scripts/importWorks.js <path-to-works.json|.csv> [--merge]')
    process.exit(1)
  }

  const merge = flags.includes('--merge')
  const rawWorks = loadRawWorks(path.resolve(filePath))

  if (!Array.isArray(rawWorks) || rawWorks.length === 0) {
    console.error('No work records found in the input file.')
    process.exit(1)
  }

  const missingIds = rawWorks.filter((work) => !work.id || !work.workName)
  if (missingIds.length > 0) {
    console.error(`${missingIds.length} record(s) are missing an id or workName. Aborting.`)
    process.exit(1)
  }

  // Cross-work signals (cost anomaly vs category median, vendor concentration,
  // duplicate detection) need the *full resulting dataset* as context, not
  // just the file being imported — otherwise a partial --merge batch would
  // compute medians/duplicates against only itself.
  const importIds = new Set(rawWorks.map((work) => work.id))
  const contextWorks = merge
    ? [...listWorks().filter((existing) => !importIds.has(existing.id)), ...rawWorks]
    : rawWorks

  console.log(`Deriving risk signals for ${rawWorks.length} works (context: ${contextWorks.length} works)...`)
  const scoredContext = deriveSignalsForDataset(contextWorks)
  const scoredWorks = scoredContext.filter((work) => importIds.has(work.id))

  if (!merge) {
    db.exec('DELETE FROM works')
    console.log('Cleared existing works table (replace mode; pass --merge to upsert instead).')
  }

  let created = 0
  let updated = 0
  for (const work of scoredWorks) {
    if (getWorkById(work.id)) {
      updateWork(work.id, work)
      updated += 1
    } else {
      createWork(work)
      created += 1
    }
  }

  console.log(`Import complete: ${created} created, ${updated} updated. Total works in DB: ${listWorks().length}`)
}

main()
