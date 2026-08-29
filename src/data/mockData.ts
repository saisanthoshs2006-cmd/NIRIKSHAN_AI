import type { RiskAnalysisResult } from '../lib/riskEngine'

export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Critical'

export interface MetricItem {
  label: string
  value: string
  delta: string
  trend: 'up' | 'down' | 'neutral'
  icon: 'shield' | 'alert' | 'rupee' | 'clock'
}

export interface WorkItem {
  id: string
  title: string
  district: string
  scheme: string
  agency: string
  status: string
  riskLevel: RiskLevel
  riskScore: number
  amount: number
  progress: number
  physicalProgress: number
  startDate: string
  expectedCompletion: string
  vendor: string
  tags: string[]
}

export interface AnomalySignals {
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
}

// Shape returned by GET /api/works — risk fields are computed server-side from
// server/riskEngine.js against the live dataset, not hardcoded here.
export interface MpladsWork extends AnomalySignals {
  id: string
  workName: string
  description: string
  district: string
  state: string
  category: string
  latitude: number | null
  longitude: number | null
  sanctionedAmount: number
  expenditure: number
  physicalProgress: number
  financialProgress: number
  recommendationDate: string
  sanctionDate: string | null
  expectedCompletionDate: string | null
  currentStatus: string
  implementingAgency: string
  vendor: string
  constituency: string
  mp: string
  riskLevel: RiskLevel
  riskScore: number
  anomalyScore: number
  analysis?: RiskAnalysisResult
}

