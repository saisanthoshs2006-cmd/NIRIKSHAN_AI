import type { LucideIcon } from 'lucide-react'

interface MetricCardProps {
  label: string
  value: string
  delta: string
  trend: 'up' | 'down' | 'neutral'
  icon: LucideIcon
}

const trendStyles = {
  up: 'text-emerald-700 bg-emerald-50',
  down: 'text-cyan-700 bg-cyan-50',
  neutral: 'text-slate-600 bg-slate-100',
}

export function MetricCard({ label, value, delta, trend, icon: Icon }: MetricCardProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-slate-500">{label}</p>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <div className={`mt-4 inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${trendStyles[trend]}`}>
        {delta}
      </div>
    </div>
  )
}
