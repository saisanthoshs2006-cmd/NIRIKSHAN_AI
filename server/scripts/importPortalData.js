// Bulk-loads the transformed real MPLADS portal dataset (produced by the
// Python join/transform script from the raw Recommended/Sanctioned/Completed
// PDF exports) into the SQLite DB, replacing whatever's there.
//
// Usage: node --env-file=.env server/scripts/importPortalData.js server/data/rawWorks.portal.json

import fs from 'node:fs'
import path from 'node:path'
import { db, listWorks, createWork } from '../db.js'
import { deriveSignalsForDataset } from '../deriveSignals.js'

const main = () => {
  const [, , filePath] = process.argv
  if (!filePath) {
    console.error('Usage: node server/scripts/importPortalData.js <path-to-rawWorks.portal.json>')
    process.exit(1)
  }

  const rawWorks = JSON.parse(fs.readFileSync(path.resolve(filePath), 'utf8'))
  console.log(`Loaded ${rawWorks.length} raw works from ${filePath}`)

  console.log('Deriving risk signals (cost anomaly, delay, duplicates, IDA concentration)...')
  const t0 = Date.now()
  const scoredWorks = deriveSignalsForDataset(rawWorks, (work) =>
    work._actualCompletionDate ? new Date(work._actualCompletionDate) : new Date(),
  )
  console.log(`Derived signals for ${scoredWorks.length} works in ${((Date.now() - t0) / 1000).toFixed(1)}s`)

  console.log('Clearing existing works table...')
  db.exec('DELETE FROM works')

  console.log('Inserting into SQLite...')
  const t1 = Date.now()
  db.exec('BEGIN')
  try {
    for (const work of scoredWorks) {
      const { _actualCompletionDate, ...clean } = work
      createWork(clean)
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  console.log(`Inserted ${scoredWorks.length} works in ${((Date.now() - t1) / 1000).toFixed(1)}s`)
  console.log(`Total works in DB: ${listWorks().length}`)
}

main()
