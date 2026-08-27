import type { ReactNode } from 'react'

interface ChartCardProps {
  title: string
  subtitle?: string
  children: ReactNode
}

export function ChartCard({ title, subtitle, children }: ChartCardProps) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 shadow-lg shadow-slate-950/20">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-slate-400">Overview</p>
          <h3 className="mt-1 text-lg font-semibold text-white">{title}</h3>
        </div>
        {subtitle ? <span className="text-xs text-slate-400">{subtitle}</span> : null}
      </div>
      {children}
    </div>
  )
}
