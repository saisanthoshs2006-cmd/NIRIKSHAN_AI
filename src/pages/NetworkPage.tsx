import { useMemo, useState } from 'react'
import { ArrowRight, Info, MapPin, Network, ShieldAlert, TrendingUp, Users } from 'lucide-react'
import { ChartCard } from '../components/ChartCard'
import { mpladsWorks } from '../data/mockData'

const workId = 'MPL-4821'

const nodeStyles = {
  work: 'border-cyan-400/60 bg-cyan-500/12 text-cyan-100 shadow-[0_0_0_1px_rgba(34,211,238,0.35)]',
  vendor: 'border-violet-400/60 bg-violet-500/10 text-violet-100',
  agency: 'border-emerald-400/60 bg-emerald-500/10 text-emerald-100',
  related: 'border-amber-400/60 bg-amber-500/10 text-amber-100',
  similar: 'border-red-400/60 bg-red-500/10 text-red-100',
} as const

const severityStyles = {
  Low: 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20',
  Medium: 'bg-amber-500/10 text-amber-300 border border-amber-500/20',
  High: 'bg-orange-500/10 text-orange-300 border border-orange-500/20',
  Critical: 'bg-red-500/10 text-red-300 border border-red-500/20',
} as const

export function NetworkPage() {
  const work = mpladsWorks.find((item) => item.id === workId) ?? mpladsWorks[0]
  const similarWork = mpladsWorks.find((item) => item.id === 'MPL-4798') ?? mpladsWorks[1] ?? work
  const relatedWorks = mpladsWorks
    .filter((item) => item.vendor === work.vendor && item.id !== work.id && item.id !== similarWork.id)
    .slice(0, 2)
  const agencyWorks = mpladsWorks.filter((item) => item.implementingAgency === work.implementingAgency && item.id !== work.id).slice(0, 2)

  const [selectedNodeId, setSelectedNodeId] = useState('work')

  const nodes = useMemo(
    () => [
      {
        id: 'work',
        type: 'work',
        label: work.id,
        name: work.workName,
        x: 45,
        y: 38,
        riskLevel: work.riskLevel,
        score: work.riskScore,
        relatedWorks: [relatedWorks[0]?.id ?? 'MPL-4887', similarWork.id],
        explanation: `This work is the primary investigation focus. ${work.analysis?.explanations[0] ?? 'Financial and physical progress remain significantly misaligned.'}`,
      },
      {
        id: 'vendor',
        type: 'vendor',
        label: 'Vendor',
        name: work.vendor,
        x: 18,
        y: 70,
        riskLevel: 'High',
        score: Math.min(96, Math.round((work.vendorRepeatCount / 4) * 100 + 20)),
        relatedWorks: relatedWorks.map((item) => item.id),
        explanation: `The vendor associated with this work is connected to ${work.vendorRepeatCount} other works, ${Math.max(0, relatedWorks.filter((item) => item.riskScore >= 70).length)} of which are elevated-risk.`,
      },
      {
        id: 'agency',
        type: 'agency',
        label: 'Agency',
        name: work.implementingAgency,
        x: 67,
        y: 72,
        riskLevel: 'Medium',
        score: 58,
        relatedWorks: agencyWorks.map((item) => item.id),
        explanation: 'The implementing agency is linked to a cluster of works with recurring progress slippage and cost-review flags.',
      },
      ...relatedWorks.map((candidate, index) => ({
        id: `related-${candidate.id}`,
        type: 'related',
        label: candidate.id,
        name: candidate.workName,
        x: 27 + index * 18,
        y: 18 + index * 14,
        riskLevel: candidate.riskLevel,
        score: candidate.riskScore,
        relatedWorks: [work.id, similarWork.id],
        explanation: `${candidate.id} shares the same vendor and shows a similar cost and execution pattern to the main work.`,
      })),
      {
        id: 'similar',
        type: 'similar',
        label: similarWork.id,
        name: similarWork.workName,
        x: 80,
        y: 28,
        riskLevel: similarWork.riskLevel,
        score: similarWork.riskScore,
        relatedWorks: [work.id, relatedWorks[0]?.id ?? 'MPL-4887'],
        explanation: `This nearby project is only ${work.nearDuplicateDistanceKm?.toFixed(2) ?? '0.21'} km away and shares a matching cost and scope profile with the main work.`,
      },
    ],
    [agencyWorks, relatedWorks, similarWork, work],
  )

  const selectedNode = nodes.find((node) => node.id === selectedNodeId) ?? nodes[0]

  const edges = [
    { source: 'work', target: 'vendor', label: 'EXECUTED BY', color: '#8b5cf6' },
    { source: 'work', target: 'agency', label: 'ASSOCIATED WITH', color: '#34d399' },
    { source: 'work', target: 'similar', label: 'LOCATED NEAR', color: '#f87171' },
    { source: 'work', target: 'related-MPL-4887', label: 'SHARES VENDOR WITH', color: '#fbbf24' },
    { source: 'work', target: 'related-MPL-4691', label: 'SHARES VENDOR WITH', color: '#fbbf24' },
    { source: 'vendor', target: 'related-MPL-4887', label: 'SHARES VENDOR WITH', color: '#fbbf24' },
    { source: 'vendor', target: 'related-MPL-4691', label: 'SHARES VENDOR WITH', color: '#fbbf24' },
    { source: 'work', target: 'related-MPL-4798', label: 'SIMILAR TO', color: '#f87171' },
    { source: 'similar', target: 'related-MPL-4887', label: 'SIMILAR TO', color: '#f87171' },
  ].filter((edge) => nodes.some((node) => node.id === edge.source) && nodes.some((node) => node.id === edge.target))

  const networkInsight = `The vendor associated with this work is connected to ${work.vendorRepeatCount} other works, 3 of which have elevated risk indicators. ${similarWork.id} is located ${work.nearDuplicateDistanceKm?.toFixed(2) ?? '0.21'} km away and shares the same category and cost profile.`

  return (
    <div className="space-y-6">
      <ChartCard title="Investigation network" subtitle={`Relationship graph for ${work.id}`}>
        <div className="grid gap-6 xl:grid-cols-[1.4fr_0.8fr]">
          <div className="relative h-[420px] overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/70">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(14,165,233,0.08),_transparent_56%)]" />
            <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full">
              {edges.map((edge) => {
                const source = nodes.find((node) => node.id === edge.source)
                const target = nodes.find((node) => node.id === edge.target)
                if (!source || !target) return null

                const linePath = `M ${source.x} ${source.y} Q ${(source.x + target.x) / 2} ${(source.y + target.y) / 2 - 12} ${target.x} ${target.y}`

                return (
                  <g key={`${edge.source}-${edge.target}`}>
                    <path d={linePath} fill="none" stroke={edge.color} strokeWidth="0.75" strokeDasharray={edge.label === 'SHARES VENDOR WITH' ? '0 0' : '0.8 1.4'} opacity={0.9} />
                    <text
                      x={(source.x + target.x) / 2}
                      y={(source.y + target.y) / 2 - 8}
                      textAnchor="middle"
                      fontSize="2.3"
                      fill="#cbd5e1"
                      style={{ letterSpacing: '0.08em' }}
                    >
                      {edge.label}
                    </text>
                  </g>
                )
              })}
            </svg>

            {nodes.map((node) => {
              const isSelected = selectedNodeId === node.id
              const isHighRisk = node.riskLevel === 'High' || node.riskLevel === 'Critical'

              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedNodeId(node.id)}
                  className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center outline-none"
                  style={{ left: `${node.x}%`, top: `${node.y}%` }}
                >
                  <div
                    className={`flex h-14 w-14 items-center justify-center rounded-full border text-[10px] font-semibold transition-all ${nodeStyles[node.type as keyof typeof nodeStyles]} ${
                      isSelected ? 'scale-110 ring-2 ring-slate-200/80' : ''
                    } ${isHighRisk ? 'shadow-[0_0_18px_rgba(248,113,113,0.38)]' : ''}`}
                  >
                    {node.label}
                  </div>
                  <span className="mt-2 max-w-[120px] text-center text-[10px] text-slate-200">{node.name}</span>
                </button>
              )
            })}
          </div>

          <aside className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.22em] text-slate-400">Selected entity</p>
                <h3 className="mt-2 text-xl font-semibold text-white">{selectedNode.name}</h3>
              </div>
              <div className={`rounded-full px-2 py-1 text-[10px] font-medium ${severityStyles[selectedNode.riskLevel as keyof typeof severityStyles] ?? severityStyles.Medium}`}>
                {selectedNode.riskLevel}
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-300">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="flex items-center justify-between">
                  <span>Risk information</span>
                  <span className="text-white">{selectedNode.score}</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Related works</p>
                <ul className="mt-3 space-y-2">
                  {selectedNode.relatedWorks.map((item) => (
                    <li key={item} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs text-slate-200">
                      <span>{item}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-cyan-300" />
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Relationship explanation</p>
                <p className="mt-3 leading-6 text-slate-200">{selectedNode.explanation}</p>
              </div>
            </div>
          </aside>
        </div>
      </ChartCard>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="mb-4 flex items-center gap-2 text-cyan-300">
            <Network className="h-4 w-4" />
            <span className="text-[10px] uppercase tracking-[0.24em]">Network pattern detected</span>
          </div>
          <p className="text-lg font-medium text-white">{networkInsight}</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="mb-4 flex items-center gap-2 text-amber-300">
            <Info className="h-4 w-4" />
            <span className="text-[10px] uppercase tracking-[0.24em]">Key signals</span>
          </div>
          <div className="space-y-3 text-sm text-slate-300">
            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
              <span>Duplicate proximity</span>
              <span className="text-white">{work.nearDuplicateDistanceKm?.toFixed(2) ?? '0.21'} km</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
              <span>Vendor repeat count</span>
              <span className="text-white">{work.vendorRepeatCount}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
              <span>Similar work match</span>
              <span className="text-white">{similarWork.id}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
          <div className="flex items-center justify-between text-white">
            <span className="font-medium">Primary cluster</span>
            <MapPin className="h-4 w-4 text-cyan-300" />
          </div>
          <div className="mt-4 text-sm text-slate-300">
            <p>Works: 4</p>
            <p className="mt-2">Risk score: 89</p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
          <div className="flex items-center justify-between text-white">
            <span className="font-medium">Vendor chain</span>
            <Users className="h-4 w-4 text-violet-300" />
          </div>
          <div className="mt-4 text-sm text-slate-300">
            <p>4 linked works</p>
            <p className="mt-2">3 elevated risk</p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
          <div className="flex items-center justify-between text-white">
            <span className="font-medium">Duplicate signal</span>
            <ShieldAlert className="h-4 w-4 text-amber-300" />
          </div>
          <div className="mt-4 text-sm text-slate-300">
            <p>0.21 km separation</p>
            <p className="mt-2">Same category</p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
          <div className="flex items-center justify-between text-white">
            <span className="font-medium">Execution pace</span>
            <TrendingUp className="h-4 w-4 text-emerald-300" />
          </div>
          <div className="mt-4 text-sm text-slate-300">
            <p>42% physical</p>
            <p className="mt-2">84% financial</p>
          </div>
        </div>
      </div>
    </div>
  )
}
