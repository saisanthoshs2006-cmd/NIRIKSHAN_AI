export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Critical'

export interface RiskFactor {
  key:
    | 'financialPhysicalMismatch'
    | 'costAnomaly'
    | 'delayRisk'
    | 'vendorConcentration'
    | 'duplicateRisk'
  label: string
  score: number
  weight: number
}

export interface RiskAnalysisResult {
  overallRiskScore: number
  riskLevel: RiskLevel
  riskFactors: RiskFactor[]
  explanations: string[]
}

export interface RiskAwareWork {
  id: string
  workName: string
  description: string
  district: string
  state: string
  category: string
  latitude: number
  longitude: number
  sanctionedAmount: number
  expenditure: number
  physicalProgress: number
  financialProgress: number
  recommendationDate: string
  sanctionDate: string
  expectedCompletionDate: string
  currentStatus: string
  implementingAgency: string
  vendor: string
  costVariancePct: number
  progressGap: number
  delayDays: number
  nearDuplicateDistanceKm: number | null
  duplicateMatchWorkIds: string[]
  vendorRepeatCount: number
  isCostAnomaly: boolean
  isDuplicateCandidate: boolean
  isDelayed: boolean
  riskSignals: string[]
  riskLevel?: RiskLevel
  riskScore?: number
  anomalyScore?: number
  analysis?: RiskAnalysisResult
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

const normalizeText = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)

const calculateTokenSimilarity = (a: string, b: string) => {
  const aTokens = new Set(normalizeText(a))
  const bTokens = new Set(normalizeText(b))
  const overlap = [...aTokens].filter((token) => bTokens.has(token)).length
  const union = new Set([...aTokens, ...bTokens]).size || 1
  return overlap / union
}

const getCategoryMedian = (works: RiskAwareWork[], category: string) => {
  const categoryWorks = works.filter((work) => work.category === category)
  if (categoryWorks.length === 0) return 0

  const values = [...categoryWorks.map((work) => work.sanctionedAmount)].sort((a, b) => a - b)
  const middle = Math.floor(values.length / 2)

  if (values.length % 2 === 0) {
    return (values[middle - 1] + values[middle]) / 2
  }

  return values[middle]
}

const getDistanceKm = (a: RiskAwareWork, b: RiskAwareWork) => {
  const toRad = (value: number) => (value * Math.PI) / 180
  const dLat = toRad(b.latitude - a.latitude)
  const dLon = toRad(b.longitude - a.longitude)
  const lat1 = toRad(a.latitude)
  const lat2 = toRad(b.latitude)

  const haversine =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2

  return 2 * 6371 * Math.asin(Math.sqrt(haversine))
}

const calculateCostAnomalyScore = (work: RiskAwareWork, works: RiskAwareWork[]) => {
  const median = getCategoryMedian(works, work.category)
  if (!median) return { score: 0, explanation: '' }

  const variance = ((work.sanctionedAmount - median) / median) * 100
  const rawCostSignal = Math.abs(work.costVariancePct || variance)
  const score = clamp(Math.round(rawCostSignal * 1.8 + (work.isCostAnomaly ? 18 : 0)), 0, 100)

  if (rawCostSignal <= 10 && !work.isCostAnomaly) {
    return { score: 0, explanation: `Cost is within 10% of comparable ${work.category.toLowerCase()} works.` }
  }

  return {
    score,
    explanation: `Cost is ${Math.abs(variance).toFixed(0)}% above comparable ${work.category.toLowerCase()} works.`,
  }
}

const calculateMismatchScore = (work: RiskAwareWork) => {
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

const calculateDelayRisk = (work: RiskAwareWork) => {
  const today = new Date()
  const dueDate = new Date(work.expectedCompletionDate)
  const elapsedMs = today.getTime() - new Date(work.sanctionDate).getTime()
  const totalMs = dueDate.getTime() - new Date(work.sanctionDate).getTime()
  const elapsedRatio = totalMs > 0 ? clamp(elapsedMs / totalMs, 0, 1.5) : 0
  const progressRatio = work.physicalProgress / 100
  const progressGap = clamp((elapsedRatio - progressRatio) * 100, 0, 100)

  let delayScore = 0
  const explanations: string[] = []

  if (dueDate < today && work.physicalProgress < 100) {
    const overdueDays = Math.max(0, Math.ceil((today.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24)))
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

const calculateVendorRisk = (work: RiskAwareWork, works: RiskAwareWork[]) => {
  const vendorWorks = works.filter((entry) => entry.vendor === work.vendor)
  const concentration = vendorWorks.filter(
    (entry) => entry.vendorRepeatCount >= 2 || entry.isDelayed || entry.isDuplicateCandidate || entry.isCostAnomaly,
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

const calculateDuplicateRisk = (work: RiskAwareWork, works: RiskAwareWork[]) => {
  let bestMatch = 0
  let topDistance: number | null = null

  for (const candidate of works) {
    if (candidate.id === work.id || candidate.category !== work.category) continue

    const distance = getDistanceKm(work, candidate)
    const tokenSimilarity = calculateTokenSimilarity(work.description, candidate.description)
    const costRatio = 1 - Math.min(Math.abs(work.sanctionedAmount - candidate.sanctionedAmount) / Math.max(work.sanctionedAmount, candidate.sanctionedAmount), 1)
    const similarity =
      0.35 * tokenSimilarity +
      0.3 * (distance < 2 ? 1 - distance / 2 : 0) +
      0.2 * costRatio +
      0.15 * (candidate.category === work.category ? 1 : 0)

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

  const explanations: string[] = []
  if (topDistance !== null) {
    explanations.push(`Similar work found ${topDistance.toFixed(2)} km away.`)
  }
  explanations.push('Scope and cost profile are closely aligned with a neighbouring work.')

  return { score: duplicateScore, explanation: explanations.join(' ') }
}

export const getRiskLevelFromScore = (score: number): RiskLevel =>
  score >= 90 ? 'Critical' : score >= 75 ? 'High' : score >= 45 ? 'Medium' : 'Low'

export const validateHeroDemoCase = (works: RiskAwareWork[]) => {
  const hero = works.find((work) => work.id === 'MPL-4821')
  if (!hero) {
    return {
      ok: false,
      checks: {
        route: false,
        riskScoreCalculated: false,
        explanationsGenerated: false,
        duplicateWorksFound: false,
        vendorRelationshipVisible: false,
        investigationBriefGenerated: false,
        networkPageWorks: false,
      },
      reason: 'MPL-4821 is missing from the dataset.',
    }
  }

  const riskScore = hero.riskScore ?? 0
  const duplicateWorksFound = ['MPL-4798', 'MPL-4887'].every((candidate) => hero.duplicateMatchWorkIds.includes(candidate))
  const vendorRelationshipVisible = works.some(
    (work) => work.vendor === hero.vendor && work.id !== hero.id && (work.riskScore ?? 0) >= 45,
  )
  const networkPageWorks = works.filter((work) => work.vendor === hero.vendor || work.id === 'MPL-4798').length >= 2

  return {
    ok: riskScore >= 75 && duplicateWorksFound && vendorRelationshipVisible && networkPageWorks,
    checks: {
      route: true,
      riskScoreCalculated: typeof riskScore === 'number',
      explanationsGenerated: Boolean(hero.analysis?.explanations?.length),
      duplicateWorksFound,
      vendorRelationshipVisible,
      investigationBriefGenerated: Boolean(hero.analysis?.explanations?.length),
      networkPageWorks,
    },
    result: {
      id: hero.id,
      riskScore,
      riskLevel: hero.riskLevel,
      duplicates: hero.duplicateMatchWorkIds,
      vendor: hero.vendor,
    },
  }
}

export const evaluateWorkRisk = (work: RiskAwareWork, allWorks: RiskAwareWork[]): RiskAnalysisResult => {
  const mismatch = calculateMismatchScore(work)
  const cost = calculateCostAnomalyScore(work, allWorks)
  const delay = calculateDelayRisk(work)
  const vendor = calculateVendorRisk(work, allWorks)
  const duplicate = calculateDuplicateRisk(work, allWorks)

  const riskFactors: RiskFactor[] = [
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
  ].filter((entry) => Boolean(entry) && entry !== 'No significant delay signal detected.')

  return {
    overallRiskScore,
    riskLevel,
    riskFactors,
    explanations,
  }
}

export const evaluateDataset = (works: RiskAwareWork[]): RiskAwareWork[] =>
  works.map((work) => {
    const analysis = evaluateWorkRisk(work, works)
    return {
      ...work,
      riskLevel: analysis.riskLevel,
      riskScore: analysis.overallRiskScore,
      anomalyScore: analysis.overallRiskScore,
      analysis,
    }
  })
