import type { MetricItem, MpladsWork, WorkItem } from '../data/mockData'

// Aggregations derived from the live works dataset (fetched from /api/works),
// mirroring what used to be static exports in mockData.ts.

export const deriveMetrics = (works: MpladsWork[]): MetricItem[] => [
  {
    label: 'High-risk works',
    value: String(works.filter((work) => work.riskLevel === 'High' || work.riskLevel === 'Critical').length),
    delta: '+7 this month',
    trend: 'down',
    icon: 'alert',
  },
  {
    label: 'Funds released',
    value: `₹${(works.reduce((total, work) => total + work.expenditure, 0) / 10000000).toFixed(2)} Cr`,
    delta: '+8.3% vs target',
    trend: 'up',
    icon: 'rupee',
  },
  {
    label: 'Delayed projects',
    value: String(works.filter((work) => work.isDelayed).length),
    delta: '-3 than last month',
    trend: 'down',
    icon: 'clock',
  },
  {
    label: 'AI anomaly score',
    value: works.length ? `${Math.round(works.reduce((total, work) => total + work.anomalyScore, 0) / works.length)}/100` : '0/100',
    delta: '3 districts flagged',
    trend: 'up',
    icon: 'shield',
  },
]

export const deriveRiskQueue = (works: MpladsWork[]): WorkItem[] =>
  works
    .filter((work) => work.riskLevel !== 'Low')
    .sort((a, b) => b.riskScore - a.riskScore)
    .slice(0, 8)
    .map((work) => ({
      id: work.id,
      title: work.workName,
      district: work.district,
      scheme: work.category,
      agency: work.implementingAgency,
      status: work.currentStatus,
      riskLevel: work.riskLevel,
      riskScore: work.riskScore,
      amount: work.sanctionedAmount,
      progress: work.financialProgress,
      physicalProgress: work.physicalProgress,
      startDate: work.sanctionDate ?? 'Not yet sanctioned',
      expectedCompletion: work.expectedCompletionDate ?? 'Pending',
      vendor: work.vendor,
      tags: (work.analysis?.explanations ?? work.riskSignals).slice(0, 3).map((entry) => entry.slice(0, 26)),
    }))
