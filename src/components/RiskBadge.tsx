import type { RiskLevel } from '../data/mockData'

const toneMap: Record<RiskLevel, string> = {
  Low: 'bg-emerald-500/10 text-emerald-300 ring-1 ring-inset ring-emerald-500/20',
  Medium: 'bg-amber-500/10 text-amber-300 ring-1 ring-inset ring-amber-500/20',
  High: 'bg-orange-500/10 text-orange-300 ring-1 ring-inset ring-orange-500/25',
  Critical: 'bg-red-500/10 text-red-300 ring-1 ring-inset ring-red-500/25',
}

interface RiskBadgeProps {
  level: RiskLevel
}

export function RiskBadge({ level }: RiskBadgeProps) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium ${toneMap[level]}`}>{level}</span>
}
