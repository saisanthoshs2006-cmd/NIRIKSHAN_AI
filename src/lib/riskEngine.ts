// Type definitions for the risk analysis shape returned by GET /api/works.
// The actual scoring algorithm lives server-side in server/riskEngine.js —
// keeping a single source of truth instead of two copies that can drift.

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
