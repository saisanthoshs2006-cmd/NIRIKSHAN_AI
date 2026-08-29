import { tokenize, tokenSetSimilarity, getDistanceKm } from './similarity.js'

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)
const hasCoords = (w) => typeof w.latitude === 'number' && typeof w.longitude === 'number'
// See the matching constants in server/deriveSignals.js for why these exist:
// real MPLADS descriptions are often terse boilerplate that recurs
// legitimately across many unrelated works, so a plain text+cost match needs
// both a minimum description length and a much higher bar than the
// geo-distance path to mean anything.
const MIN_DESCRIPTION_TOKENS_FOR_DUPLICATE_CHECK = 6

const groupBy = (items, keyFn) => {
  const map = new Map()
  for (const item of items) {
    const key = keyFn(item)
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(item)
  }
  return map
}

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

// See the matching comment in server/deriveSignals.js: real MPLADS
// categories span wildly different project scales, so how divergent a cost
// needs to be to count as an anomaly is scaled to each category's own
// 85th-percentile variance rather than a fixed percentage.
const COST_ANOMALY_PERCENTILE = 0.85
const MIN_COST_ANOMALY_THRESHOLD_PCT = 15

const categoryVarianceThreshold = (categoryPeers, categoryMedian) => {
  if (!categoryMedian || categoryPeers.length < 5) return MIN_COST_ANOMALY_THRESHOLD_PCT
  const variances = categoryPeers
    .map((entry) => Math.abs(((entry.sanctionedAmount - categoryMedian) / categoryMedian) * 100))
    .sort((a, b) => a - b)
  return Math.max(percentile(variances, COST_ANOMALY_PERCENTILE), MIN_COST_ANOMALY_THRESHOLD_PCT)
}

const calculateCostAnomalyScore = (work, categoryMedian, varianceThreshold) => {
  if (!categoryMedian) return { score: 0, explanation: '' }

  const variance = ((work.sanctionedAmount - categoryMedian) / categoryMedian) * 100
  const rawCostSignal = Math.abs(work.costVariancePct || variance)

  if (rawCostSignal <= varianceThreshold * 0.5 && !work.isCostAnomaly) {
    return { score: 0, explanation: `Cost is within range of comparable ${work.category.toLowerCase()} works.` }
  }

  // Scored relative to this category's own variance threshold rather than a
  // fixed multiplier, so a work right at the threshold lands in the "worth a
  // look" range and only the genuine tail approaches 100.
  const score = clamp(Math.round((rawCostSignal / varianceThreshold) * 55 + (work.isCostAnomaly ? 15 : 0)), 0, 100)

  return {
    score,
    explanation: `Cost is ${Math.abs(variance).toFixed(0)}% above comparable ${work.category.toLowerCase()} works.`,
  }
}

const calculateMismatchScore = (work) => {
  const mismatch = Math.abs(work.financialProgress - work.physicalProgress)
  const score = clamp(Math.round((mismatch / 45) * 100), 0, 100)
  if (mismatch <= 5) {
    return { score: 0, explanation: 'Financial and physical progress are aligned.' }
  }

  return {
    score,
    explanation: `Financial progress exceeds physical progress by ${mismatch}%`,
  }
}

// Uses the work's own recorded delayDays/progressGap rather than diffing against
// the live system clock: expectedCompletionDate is anchored to whenever the
// dataset was authored, so recomputing "days overdue" against wall-clock time
// drifts further from reality (and further inflates every score) with every day
// that passes after the dataset was written.
const calculateDelayRisk = (work) => {
  const overdueDays = Math.max(0, Math.round(work.delayDays || 0))
  const progressGap = clamp(work.progressGap || 0, 0, 100)

  let delayScore = 0
  const explanations = []

  if (overdueDays > 0 && work.physicalProgress < 100) {
    delayScore += clamp((overdueDays / 180) * 100, 0, 80)
    explanations.push(`Project has exceeded expected completion date by ${overdueDays} days.`)
  }

  if (progressGap > 12) {
    delayScore += clamp(progressGap, 0, 40)
    explanations.push('Current physical progress trails expected project pace.')
  }

  if (work.isDelayed) {
    delayScore += 15
    explanations.push('Status indicates project delay or slippage.')
  }

  return {
    score: clamp(Math.round(delayScore), 0, 100),
    explanations,
  }
}

const calculateVendorRisk = (work, vendorPeers) => {
  const concentration = vendorPeers.filter(
    (entry) => entry.id !== work.id && (entry.vendorRepeatCount >= 2 || entry.isDelayed || entry.isDuplicateCandidate || entry.isCostAnomaly),
  ).length
  const score = clamp(Math.round((concentration / 4) * 100), 0, 100)

  if (concentration === 0) {
    return { score: 0, explanation: 'Vendor profile is not associated with other elevated-risk works.' }
  }

  return {
    score,
    explanation: `Vendor is associated with ${concentration} other high-risk works.`,
  }
}

// Mirrors the write-time matching in server/deriveSignals.js: when either
// work lacks coordinates (true for real MPLADS portal data, which has no
// lat/long at all), fall back to constituency match instead of distance.
// `candidates` is pre-filtered by the caller (evaluateDataset) to the work's
// category, and additionally to its constituency in the non-geo case — a
// handful of works, not the whole category (which can run to ~2,000 works
// nationally; filtering that per-work inside this function turns one
// dataset evaluation into an O(categorySize^2) scan).
const calculateDuplicateRisk = (work, candidates, tokensById) => {
  let bestMatch = 0
  let topDistance = null
  const workTokens = tokensById.get(work.id)
  const workIsGeo = hasCoords(work)

  // A too-generic description can't meaningfully match anything (see the
  // comment on MIN_DESCRIPTION_TOKENS_FOR_DUPLICATE_CHECK above).
  const eligible = workIsGeo || workTokens.size >= MIN_DESCRIPTION_TOKENS_FOR_DUPLICATE_CHECK

  for (const candidate of eligible ? candidates : []) {
    if (candidate.id === work.id) continue
    const candidateTokens = tokensById.get(candidate.id)
    if (!workIsGeo && candidateTokens.size < MIN_DESCRIPTION_TOKENS_FOR_DUPLICATE_CHECK) continue

    const tokenSimilarity = tokenSetSimilarity(workTokens, candidateTokens)
    const costRatio = 1 - Math.min(Math.abs(work.sanctionedAmount - candidate.sanctionedAmount) / Math.max(work.sanctionedAmount, candidate.sanctionedAmount), 1)

    let similarity
    let distance = null
    if (workIsGeo && hasCoords(candidate)) {
      distance = getDistanceKm(work.latitude, work.longitude, candidate.latitude, candidate.longitude)
      similarity = 0.35 * tokenSimilarity + 0.3 * (distance < 2 ? 1 - distance / 2 : 0) + 0.2 * costRatio + 0.15 * (candidate.category === work.category ? 1 : 0)
    } else {
      similarity = 0.5 * tokenSimilarity + 0.25 * costRatio + 0.25
    }

    if (similarity > bestMatch) {
      bestMatch = similarity
      topDistance = distance
    }
  }

  const duplicateScore = clamp(
    Math.round(bestMatch * 100 + (work.isDuplicateCandidate ? 20 : 0) + (work.nearDuplicateDistanceKm !== null && work.nearDuplicateDistanceKm <= 0.5 ? 15 : 0)),
    0,
    100,
  )

  if (duplicateScore < 35 && !work.isDuplicateCandidate && work.nearDuplicateDistanceKm === null) {
    return { score: 0, explanation: 'No meaningful duplicate or overlap signal detected.' }
  }

  const explanations = []
  if (topDistance !== null) {
    explanations.push(`Similar work found ${topDistance.toFixed(2)} km away.`)
  }
  explanations.push('Scope and cost profile are closely aligned with a neighbouring work.')

  return { score: duplicateScore, explanation: explanations.join(' ') }
}

export const getRiskLevelFromScore = (score) =>
  score >= 90 ? 'Critical' : score >= 75 ? 'High' : score >= 45 ? 'Medium' : 'Low'

const evaluateWorkRisk = (work, context) => {
  const vendorPeers = context.byVendor.get(work.vendor) ?? []
  const categoryMedian = context.categoryMedians.get(work.category) ?? 0
  const varianceThreshold = context.categoryVarianceThresholds.get(work.category) ?? MIN_COST_ANOMALY_THRESHOLD_PCT
  const duplicateCandidates = hasCoords(work)
    ? (context.byCategory.get(work.category) ?? []).filter(hasCoords)
    : context.byCategoryConstituency.get(`${work.category}|${work.constituency}`) ?? []

  const mismatch = calculateMismatchScore(work)
  const cost = calculateCostAnomalyScore(work, categoryMedian, varianceThreshold)
  const delay = calculateDelayRisk(work)
  const vendor = calculateVendorRisk(work, vendorPeers)
  const duplicate = calculateDuplicateRisk(work, duplicateCandidates, context.tokensById)

  const riskFactors = [
    { key: 'financialPhysicalMismatch', label: 'Financial-physical mismatch', score: mismatch.score, weight: 0.28 },
    { key: 'costAnomaly', label: 'Cost anomaly', score: cost.score, weight: 0.24 },
    { key: 'delayRisk', label: 'Delay risk', score: delay.score, weight: 0.22 },
    { key: 'vendorConcentration', label: 'Vendor concentration', score: vendor.score, weight: 0.14 },
    { key: 'duplicateRisk', label: 'Potential duplicate', score: duplicate.score, weight: 0.12 },
  ]

  const weightedScore = riskFactors.reduce((total, factor) => total + factor.score * factor.weight, 0)
  const signalBoost =
    (mismatch.score >= 40 ? 10 : 0) +
    (delay.score >= 70 ? 12 : 0) +
    (duplicate.score >= 50 ? 10 : 0) +
    (vendor.score > 0 ? 6 : 0) +
    (cost.score >= 25 ? 8 : 0)

  const overallRiskScore = clamp(Math.round(weightedScore + signalBoost * 0.7), 0, 100)
  const riskLevel = getRiskLevelFromScore(overallRiskScore)

  const explanations = [
    mismatch.explanation,
    cost.explanation,
    ...delay.explanations,
    vendor.explanation,
    duplicate.explanation,
  ].filter((entry) => Boolean(entry))

  return {
    overallRiskScore,
    riskLevel,
    riskFactors,
    explanations,
  }
}

// Builds category/vendor indices once per call instead of letting every
// work's risk factors re-filter the whole dataset — the difference between
// this being O(n) and O(n^2) at real MPLADS-portal scale (tens of thousands
// of works), where the latter would make every dashboard load unusable.
export const evaluateDataset = (works) => {
  const byCategory = groupBy(works, (work) => work.category)
  const byVendor = groupBy(works, (work) => work.vendor)
  const byCategoryConstituency = groupBy(works, (work) => `${work.category}|${work.constituency}`)
  const categoryMedians = new Map()
  const categoryVarianceThresholds = new Map()
  for (const [category, peers] of byCategory) {
    const categoryMedian = median(peers.map((w) => w.sanctionedAmount))
    categoryMedians.set(category, categoryMedian)
    categoryVarianceThresholds.set(category, categoryVarianceThreshold(peers, categoryMedian))
  }
  const tokensById = new Map()
  for (const work of works) tokensById.set(work.id, tokenize(work.description))

  const context = { byCategory, byVendor, byCategoryConstituency, categoryMedians, categoryVarianceThresholds, tokensById }

  return works.map((work) => {
    const analysis = evaluateWorkRisk(work, context)
    return {
      ...work,
      riskLevel: analysis.riskLevel,
      riskScore: analysis.overallRiskScore,
      anomalyScore: analysis.overallRiskScore,
      analysis,
    }
  })
}
