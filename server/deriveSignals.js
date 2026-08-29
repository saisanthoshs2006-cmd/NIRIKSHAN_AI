import { tokenize, tokenSetSimilarity, getDistanceKm } from './similarity.js'

// Turns a *raw* work record (the fields a real MPLADS dataset would actually
// contain — no pre-labelled "anomaly" flags) into the derived signal fields
// the risk engine needs (costVariancePct, delayDays, duplicateMatchWorkIds, ...).
// Used whenever a work is created/updated via the API or bulk-imported, so a
// human never has to hand-author "isCostAnomaly: true" themselves.

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

const median = (values) => {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle]
}

const percentile = (sortedValues, p) => {
  if (sortedValues.length === 0) return 0
  const index = clamp(Math.floor(sortedValues.length * p), 0, sortedValues.length - 1)
  return sortedValues[index]
}

// How divergent a work's cost needs to be from its category's median to
// count as an anomaly. A single fixed percentage (e.g. "15% above median")
// works for a curated demo dataset where a category is a narrow, comparable
// scope of work. Real MPLADS categories are coarse labels spanning wildly
// different project scales (e.g. "Street lights" covers both a single pole
// and a 274-location bulk contract) — their median absolute variance runs
// ~45%, so a fixed 15% threshold flags roughly three-quarters of everything.
// Using each category's own 85th-percentile variance as the bar keeps this
// adaptive to whatever dataset is loaded, always flagging roughly the top
// slice rather than "most of it" or "almost none of it".
const COST_ANOMALY_PERCENTILE = 0.85
const MIN_COST_ANOMALY_THRESHOLD_PCT = 15

const categoryVarianceThreshold = (categoryPeers, categoryMedian) => {
  if (!categoryMedian || categoryPeers.length < 5) return MIN_COST_ANOMALY_THRESHOLD_PCT
  const variances = categoryPeers
    .map((entry) => Math.abs(((entry.sanctionedAmount - categoryMedian) / categoryMedian) * 100))
    .sort((a, b) => a - b)
  return Math.max(percentile(variances, COST_ANOMALY_PERCENTILE), MIN_COST_ANOMALY_THRESHOLD_PCT)
}

const daysBetween = (a, b) => Math.round((a.getTime() - b.getTime()) / (1000 * 60 * 60 * 24))
const hasCoords = (w) => typeof w.latitude === 'number' && typeof w.longitude === 'number'

const DUPLICATE_DISTANCE_KM = 2
const DUPLICATE_SIMILARITY_THRESHOLD = 0.55
// Real MPLADS descriptions are often terse, standard-rate boilerplate
// ("purchase of street lights") that recurs legitimately across dozens of
// separate, unrelated works in the same constituency — matched purely on
// text, a 3-word description is never a meaningful duplicate signal, so
// works below this length are excluded from the non-geo comparison entirely
// (profiled: without this filter, ~80% of a real dataset gets flagged).
const MIN_DESCRIPTION_TOKENS_FOR_DUPLICATE_CHECK = 6
// The non-geo path has no distance component, so its similarity score is a
// blend of just text + cost with a flat same-constituency floor — needs a
// much higher bar than the geo path's threshold to mean anything.
const DUPLICATE_SIMILARITY_THRESHOLD_NO_GEO = 0.85

const groupBy = (items, keyFn) => {
  const map = new Map()
  for (const item of items) {
    const key = keyFn(item)
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(item)
  }
  return map
}

/**
 * @param {object} work - raw work fields (must include id, category, sanctionedAmount,
 *   physicalProgress, financialProgress, expectedCompletionDate, sanctionDate,
 *   currentStatus, vendor, description; latitude/longitude/constituency optional)
 * @param {object[]} allWorks - every other raw work in the dataset (context for
 *   category medians, vendor concentration, and duplicate detection)
 * @param {Date} asOfDate - reference date for delay calculations. For an
 *   in-progress work this should be "now"; for an already-completed work it
 *   should be that work's own completion date — comparing a finished work's
 *   history against today's date would be meaningless (and would silently
 *   suppress "finished late" cases, since physicalProgress is already 100).
 */
export const deriveSignalFields = (work, allWorks, asOfDate = new Date()) => {
  const others = allWorks.filter((entry) => entry.id !== work.id)
  const categoryPeers = others.filter((entry) => entry.category === work.category)
  const vendorRepeatCount = allWorks.filter((entry) => entry.vendor === work.vendor).length
  const categoryMedian = median(categoryPeers.map((entry) => entry.sanctionedAmount))
  const varianceThreshold = categoryVarianceThreshold(categoryPeers, categoryMedian)

  const duplicateCandidates = hasCoords(work)
    ? categoryPeers.filter(hasCoords)
    : categoryPeers.filter((candidate) => Boolean(work.constituency) && candidate.constituency === work.constituency)
  const tokensById = new Map()
  tokensById.set(work.id, tokenize(work.description || ''))
  for (const candidate of duplicateCandidates) tokensById.set(candidate.id, tokenize(candidate.description || ''))

  return deriveFromContext(work, categoryMedian, varianceThreshold, duplicateCandidates, vendorRepeatCount, tokensById, asOfDate)
}

// Shared computation once the caller has already worked out a work's category
// median/variance-threshold, duplicate candidates, and vendor count —
// factored out so bulk imports (deriveSignalsForDataset) can compute those
// once per category instead of once per work (see below). tokensById holds
// pre-tokenized descriptions so the (potentially expensive) tokenize step
// never repeats per pairwise comparison.
const deriveFromContext = (work, categoryMedian, varianceThreshold, duplicateCandidates, vendorRepeatCount, tokensById, asOfDate) => {
  // Cost anomaly: compare against the category median sanctioned amount,
  // flagged only past that category's own 85th-percentile variance (see
  // categoryVarianceThreshold above for why a fixed percentage doesn't work).
  const costVariancePct = categoryMedian > 0 ? ((work.sanctionedAmount - categoryMedian) / categoryMedian) * 100 : 0
  const isCostAnomaly = Math.abs(costVariancePct) > varianceThreshold

  // Delay: days between the reference date and the expected completion date,
  // and how far progress trails the elapsed proportion of the project
  // timeline. Skipped entirely for works with no sanction/expected-completion
  // date yet (e.g. only recommended, not yet sanctioned).
  let overdueDays = 0
  let progressGap = 0
  if (work.sanctionDate && work.expectedCompletionDate) {
    const dueDate = new Date(work.expectedCompletionDate)
    const sanctionDate = new Date(work.sanctionDate)
    overdueDays = dueDate < asOfDate ? Math.max(0, daysBetween(asOfDate, dueDate)) : 0

    const totalMs = dueDate.getTime() - sanctionDate.getTime()
    const elapsedMs = asOfDate.getTime() - sanctionDate.getTime()
    const elapsedRatio = totalMs > 0 ? clamp(elapsedMs / totalMs, 0, 1.5) : 0
    progressGap = Math.round(clamp((elapsedRatio - work.physicalProgress / 100) * 100, 0, 100))
  }

  const isDelayed = overdueDays > 0 || /delay/i.test(work.currentStatus || '')

  // Duplicate/overlap detection: similar description + comparable cost, in
  // the same category. When both works have coordinates, physical proximity
  // is part of the similarity score; otherwise (real MPLADS portal data has
  // no lat/long) we only compare within the same constituency — both because
  // a duplicate claim spanning two different MPs' constituencies isn't a
  // meaningful signal, and because without that filter a category can have
  // thousands of nationwide peers, making this comparison O(n^2) over the
  // whole category instead of over a small local group.
  const workTokens = tokensById.get(work.id)
  const workIsGeo = hasCoords(work)
  let bestMatch = null
  const duplicateMatchWorkIds = []
  // A too-generic description can't meaningfully accuse anything of being a
  // duplicate of it, in either direction.
  if (workIsGeo || workTokens.size >= MIN_DESCRIPTION_TOKENS_FOR_DUPLICATE_CHECK) {
    for (const candidate of duplicateCandidates) {
      const candidateTokens = tokensById.get(candidate.id)
      if (!workIsGeo && candidateTokens.size < MIN_DESCRIPTION_TOKENS_FOR_DUPLICATE_CHECK) continue

      const tokenSimilarity = tokenSetSimilarity(workTokens, candidateTokens)
      const costRatio = 1 - Math.min(Math.abs(work.sanctionedAmount - candidate.sanctionedAmount) / Math.max(work.sanctionedAmount, candidate.sanctionedAmount, 1), 1)

      let similarity
      let distanceKm = null
      let threshold = DUPLICATE_SIMILARITY_THRESHOLD_NO_GEO
      if (workIsGeo && hasCoords(candidate)) {
        distanceKm = getDistanceKm(work.latitude, work.longitude, candidate.latitude, candidate.longitude)
        similarity = 0.35 * tokenSimilarity + 0.3 * (distanceKm < DUPLICATE_DISTANCE_KM ? 1 - distanceKm / DUPLICATE_DISTANCE_KM : 0) + 0.2 * costRatio + 0.15 * (candidate.category === work.category ? 1 : 0)
        threshold = DUPLICATE_SIMILARITY_THRESHOLD
      } else {
        similarity = 0.55 * tokenSimilarity + 0.25 * costRatio + 0.2
      }

      if (similarity >= threshold) {
        duplicateMatchWorkIds.push(candidate.id)
        if (distanceKm !== null && (!bestMatch || distanceKm < bestMatch.distanceKm)) bestMatch = { distanceKm }
      }
    }
  }
  const isDuplicateCandidate = duplicateMatchWorkIds.length > 0

  const riskSignals = [
    isCostAnomaly && 'cost anomaly',
    isDelayed && 'delay',
    isDuplicateCandidate && 'duplicate work',
    vendorRepeatCount >= 3 && 'vendor repeat',
  ].filter(Boolean)
  if (riskSignals.length === 0) riskSignals.push('stable execution')

  return {
    costVariancePct: Math.round(costVariancePct * 10) / 10,
    progressGap,
    delayDays: overdueDays,
    nearDuplicateDistanceKm: bestMatch ? Math.round(bestMatch.distanceKm * 100) / 100 : null,
    duplicateMatchWorkIds,
    vendorRepeatCount,
    isCostAnomaly,
    isDuplicateCandidate,
    isDelayed,
    riskSignals,
  }
}

// Derives signal fields for an entire dataset at once. Builds category/vendor/
// token indices ONCE up front rather than re-filtering and re-tokenizing for
// every work (which is what calling deriveSignalFields in a loop would do) —
// the difference between this finishing in under a second and taking tens of
// seconds at real MPLADS-portal scale (tens of thousands of works).
// asOfDateFor lets the caller give each work its own reference date (see the
// deriveSignalFields doc comment above) — defaults to "now" for every work.
export const deriveSignalsForDataset = (rawWorks, asOfDateFor = () => new Date()) => {
  const byCategory = groupBy(rawWorks, (work) => work.category)
  const byCategoryConstituency = groupBy(rawWorks, (work) => `${work.category}|${work.constituency}`)
  const vendorCounts = new Map()
  for (const work of rawWorks) vendorCounts.set(work.vendor, (vendorCounts.get(work.vendor) ?? 0) + 1)
  const tokensById = new Map()
  for (const work of rawWorks) tokensById.set(work.id, tokenize(work.description || ''))

  const categoryMedians = new Map()
  const categoryVarianceThresholds = new Map()
  for (const [category, peers] of byCategory) {
    const categoryMedian = median(peers.map((w) => w.sanctionedAmount))
    categoryMedians.set(category, categoryMedian)
    categoryVarianceThresholds.set(category, categoryVarianceThreshold(peers, categoryMedian))
  }

  return rawWorks.map((work) => {
    const categoryPeers = byCategory.get(work.category) ?? []
    const duplicateCandidates = hasCoords(work)
      ? categoryPeers.filter((entry) => entry.id !== work.id && hasCoords(entry))
      : (byCategoryConstituency.get(`${work.category}|${work.constituency}`) ?? []).filter((entry) => entry.id !== work.id)
    const vendorRepeatCount = vendorCounts.get(work.vendor) ?? 1
    return {
      ...work,
      ...deriveFromContext(
        work,
        categoryMedians.get(work.category) ?? 0,
        categoryVarianceThresholds.get(work.category) ?? MIN_COST_ANOMALY_THRESHOLD_PCT,
        duplicateCandidates,
        vendorRepeatCount,
        tokensById,
        asOfDateFor(work),
      ),
    }
  })
}
