interface RiskScoreProps {
  score: number
  size?: 'sm' | 'md'
}

export function RiskScore({ score, size = 'md' }: RiskScoreProps) {
  const color =
    score >= 80 ? 'bg-red-500' : score >= 60 ? 'bg-amber-400' : score >= 40 ? 'bg-cyan-400' : 'bg-emerald-400'

  const width = `${Math.min(score, 100)}%`
  const barSize = size === 'sm' ? 'h-2 w-24' : 'h-2.5 w-32'

  return (
    <div className="flex items-center gap-3">
      <div className={`relative overflow-hidden rounded-full bg-slate-100 ${barSize}`}>
        <div className={`h-full rounded-full ${color}`} style={{ width }} />
      </div>
      <span className="text-sm font-medium text-slate-700">{score}</span>
    </div>
  )
}
