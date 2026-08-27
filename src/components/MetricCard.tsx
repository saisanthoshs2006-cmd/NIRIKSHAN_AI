import type { LucideIcon } from 'lucide-react'

interface MetricCardProps {
  label: string
  value: string
  delta: string
  trend: 'up' | 'down' | 'neutral'
  icon: LucideIcon
}

const trendStyles = {
  up: 'text-emerald-300 bg-emerald-500/10',
  down: 'text-cyan-300 bg-cyan-500/10',
  neutral: 'text-slate-300 bg-slate-700/40',
}

export function MetricCard({ label, value, delta, trend, icon: Icon }: MetricCardProps) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 shadow-lg shadow-slate-950/20">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-slate-400">{label}</p>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-white">{value}</p>
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800 text-slate-200">
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <div className={`mt-4 inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${trendStyles[trend]}`}>
        {delta}
      </div>
    </div>
  )
}
