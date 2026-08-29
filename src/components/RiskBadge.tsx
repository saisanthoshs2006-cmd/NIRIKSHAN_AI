import type { RiskLevel } from '../data/mockData'

const toneMap: Record<RiskLevel, string> = {
  Low: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
  Medium: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200',
  High: 'bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-200',
  Critical: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200',
}

interface RiskBadgeProps {
  level: RiskLevel
}

export function RiskBadge({ level }: RiskBadgeProps) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium ${toneMap[level]}`}>{level}</span>
}
