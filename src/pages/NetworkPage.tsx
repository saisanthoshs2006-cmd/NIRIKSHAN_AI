import { useMemo, useState } from 'react'
import { ArrowRight, Info, MapPin, Network, ShieldAlert, TrendingUp, Users } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { ChartCard } from '../components/ChartCard'
import type { MpladsWork } from '../data/mockData'
import { useWorks } from '../hooks/useWorks'

const nodeStyles = {
  work: 'border-cyan-700 bg-cyan-600 text-white',
  vendor: 'border-violet-700 bg-violet-600 text-white',
  agency: 'border-emerald-700 bg-emerald-600 text-white',
  related: 'border-amber-600 bg-amber-500 text-white',
  similar: 'border-red-600 bg-red-500 text-white',
} as const

const severityStyles = {
  Low: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  Medium: 'bg-amber-50 text-amber-700 border border-amber-200',
  High: 'bg-orange-50 text-orange-700 border border-orange-200',
  Critical: 'bg-red-50 text-red-700 border border-red-200',
} as const

export function NetworkPage() {
  const { id } = useParams()
  const { works, isLoading, error } = useWorks()
  const rankedWorks = [...works].sort((a, b) => b.riskScore - a.riskScore)
  const work = works.find((entry) => entry.id === id) ?? rankedWorks[0]

  if (isLoading) {
    return <div className="p-6 text-sm text-slate-500">Loading network…</div>
  }

  if (error) {
    return <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">{error}</div>
  }

  if (!work) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">No works available yet.</div>
  }

  return <NetworkDetail work={work} allWorks={works} />
}

function NetworkDetail({ work, allWorks }: { work: MpladsWork; allWorks: MpladsWork[] }) {
  const similarWork =
    allWorks
      .filter((item) => item.id !== work.id && item.category === work.category)
      .sort((a, b) => (b.riskScore ?? 0) - (a.riskScore ?? 0))[0] ?? work

  const relatedWorks = allWorks
    .filter((item) => item.vendor === work.vendor && item.id !== work.id && item.id !== similarWork.id)
    .slice(0, 2)
  const agencyWorks = allWorks.filter((item) => item.implementingAgency === work.implementingAgency && item.id !== work.id).slice(0, 2)

  const [selectedNodeId, setSelectedNodeId] = useState('work')

  const nodes = useMemo(
    () => {
      // The work node sits at the center; every other node is placed evenly
      // around it on a circle instead of at fixed coordinates — fixed
      // positions were tuned for the original 5-node demo cluster and, with
      // real (longer, variable-count) work names, ended up overlapping the
      // center node entirely for some clusters.
      type OuterNode = {
        id: string
        type: string
        label: string
        name: string
        riskLevel: string
        score: number
        relatedWorks: string[]
        explanation: string
      }
      const outerNodes: OuterNode[] = [
        {
          id: 'vendor',
          type: 'vendor',
          label: 'Vendor/Office',
          name: work.vendor,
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
          riskLevel: 'Medium',
          score: 58,
          relatedWorks: agencyWorks.map((item) => item.id),
          explanation: 'The implementing agency is linked to a cluster of works with recurring progress slippage and cost-review flags.',
        },
        ...relatedWorks.map((candidate) => ({
          id: `related-${candidate.id}`,
          type: 'related',
          label: candidate.id,
          name: candidate.workName,
          riskLevel: candidate.riskLevel,
          score: candidate.riskScore,
          relatedWorks: [work.id, similarWork.id],
          explanation: `${candidate.id} shares the same vendor and shows a similar cost and execution pattern to the main work.`,
        })),
        ...(similarWork.id !== work.id
          ? [
              {
                id: 'similar',
                type: 'similar',
                label: similarWork.id,
                name: similarWork.workName,
                riskLevel: similarWork.riskLevel,
                score: similarWork.riskScore,
                relatedWorks: [work.id, relatedWorks[0]?.id].filter(Boolean) as string[],
                explanation: work.nearDuplicateDistanceKm
                  ? `This nearby project is only ${work.nearDuplicateDistanceKm.toFixed(2)} km away and shares a matching cost and scope profile with the main work.`
                  : `This project shares the same category (${work.category}) and a similar cost profile with the main work.`,
              },
            ]
          : []),
      ]

      const centerX = 50
      const centerY = 46
      const radiusX = 34
      const radiusY = 30
      const positioned = outerNodes.map((node, index) => {
        const angle = -90 + (360 / outerNodes.length) * index
        const radians = (angle * Math.PI) / 180
        return {
          ...node,
          x: Math.round((centerX + radiusX * Math.cos(radians)) * 10) / 10,
          y: Math.round((centerY + radiusY * Math.sin(radians)) * 10) / 10,
        }
      })

      return [
        {
          id: 'work',
          type: 'work',
          label: work.id,
          name: work.workName,
          x: centerX,
          y: centerY,
          riskLevel: work.riskLevel,
          score: work.riskScore,
          relatedWorks: [relatedWorks[0]?.id, similarWork.id !== work.id ? similarWork.id : undefined].filter(Boolean) as string[],
          explanation: `This work is the primary investigation focus. ${work.analysis?.explanations[0] ?? 'Financial and physical progress remain significantly misaligned.'}`,
        },
        ...positioned,
      ]
    },
    [agencyWorks, relatedWorks, similarWork, work],
  )

  const selectedNode = nodes.find((node) => node.id === selectedNodeId) ?? nodes[0]

  // Edges are derived from the actual nodes present for this work's cluster,
  // rather than a fixed table of IDs that only matched the original demo work.
  const edges = useMemo(() => {
    const generated: { source: string; target: string; label: string; color: string }[] = []
    const hasNode = (id: string) => nodes.some((node) => node.id === id)

    if (hasNode('vendor')) generated.push({ source: 'work', target: 'vendor', label: 'EXECUTED BY', color: '#7c3aed' })
    if (hasNode('agency')) generated.push({ source: 'work', target: 'agency', label: 'ASSOCIATED WITH', color: '#059669' })
    if (hasNode('similar')) generated.push({ source: 'work', target: 'similar', label: 'LOCATED NEAR', color: '#dc2626' })

    for (const candidate of relatedWorks) {
      const nodeId = `related-${candidate.id}`
      if (!hasNode(nodeId)) continue
      generated.push({ source: 'work', target: nodeId, label: 'SHARES VENDOR WITH', color: '#d97706' })
      generated.push({ source: 'vendor', target: nodeId, label: 'SHARES VENDOR WITH', color: '#d97706' })
      if (hasNode('similar')) generated.push({ source: 'similar', target: nodeId, label: 'SIMILAR TO', color: '#dc2626' })
    }

    return generated
  }, [nodes, relatedWorks])

  const elevatedVendorWorks = relatedWorks.filter((item) => item.riskScore >= 70).length
  const networkInsight = `The vendor associated with this work is connected to ${work.vendorRepeatCount} other works, ${elevatedVendorWorks} of which have elevated risk indicators.${
    similarWork.id !== work.id
      ? ` ${similarWork.id} is ${work.nearDuplicateDistanceKm ? `located ${work.nearDuplicateDistanceKm.toFixed(2)} km away and shares` : 'in the same category and shares'} a similar cost profile.`
      : ''
  }`

  const clusterSize = nodes.length
  const avgClusterRisk = Math.round(nodes.reduce((total, node) => total + node.score, 0) / clusterSize)

  return (
    <div className="space-y-6">
      <ChartCard title="Investigation network" subtitle={`Relationship graph for ${work.id}`}>
        <div className="grid gap-6 xl:grid-cols-[1.4fr_0.8fr]">
          <div className="flex min-w-0 flex-col gap-3">
          <div className="relative h-[420px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(8,145,178,0.06),_transparent_56%)]" />
            <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full">
              {edges.map((edge) => {
                const source = nodes.find((node) => node.id === edge.source)
                const target = nodes.find((node) => node.id === edge.target)
                if (!source || !target) return null

                // Hub edges (from the central work node) run straight; the
                // few lateral edges (e.g. vendor-to-related) curve slightly
                // so they read as distinct from the radial spokes crossing
                // near them, instead of a fixed vertical bow that looked odd
                // for nodes positioned below center.
                const isHubEdge = edge.source === 'work'
                const midX = (source.x + target.x) / 2
                const midY = (source.y + target.y) / 2
                const dx = target.x - source.x
                const dy = target.y - source.y
                const bowX = midX - dy * 0.12
                const bowY = midY + dx * 0.12
                const linePath = isHubEdge
                  ? `M ${source.x} ${source.y} L ${target.x} ${target.y}`
                  : `M ${source.x} ${source.y} Q ${bowX} ${bowY} ${target.x} ${target.y}`

                return (
                  <path
                    key={`${edge.source}-${edge.target}-${edge.label}`}
                    d={linePath}
                    fill="none"
                    stroke={edge.color}
                    strokeWidth="0.6"
                    strokeDasharray={edge.label === 'SHARES VENDOR WITH' ? '0 0' : '1.2 1.4'}
                    opacity={0.6}
                  />
                )
              })}
            </svg>

            {nodes.map((node) => {
              const isSelected = selectedNodeId === node.id
              const isHighRisk = node.riskLevel === 'High' || node.riskLevel === 'Critical'
              // Full work IDs (MP18041-2024-2025-142795) don't fit inside a
              // 56px circle — show just the trailing serial number, which is
              // still enough to distinguish nodes at a glance; the full ID
              // is always visible in the label underneath and the sidebar.
              const shortLabel = node.type === 'work' || node.type === 'related' || node.type === 'similar'
                ? node.label.split('-').pop()
                : node.type === 'vendor'
                  ? 'Vendor'
                  : node.label
              const shortName = node.name.length > 34 ? `${node.name.slice(0, 34)}…` : node.name

              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedNodeId(node.id)}
                  className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center outline-none"
                  style={{ left: `${node.x}%`, top: `${node.y}%` }}
                >
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-full border text-[9px] font-semibold leading-none shadow-sm transition-all ${nodeStyles[node.type as keyof typeof nodeStyles]} ${
                      isSelected ? 'scale-110 ring-2 ring-offset-2 ring-slate-900' : ''
                    } ${isHighRisk ? 'ring-4 ring-red-100' : ''}`}
                  >
                    {shortLabel}
                  </div>
                  <span className="mt-1.5 w-24 text-center text-[9px] leading-tight text-slate-600">{shortName}</span>
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[10px] text-slate-500">
            {[...new Map(edges.map((edge) => [edge.label, edge.color])).entries()].map(([label, color]) => (
              <span key={label} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                {label.charAt(0) + label.slice(1).toLowerCase()}
              </span>
            ))}
            <span className="ml-auto text-slate-400">Node labels show the work's trailing serial number — full IDs are in the panel and below each node.</span>
          </div>
          </div>

          <aside className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.22em] text-slate-500">Selected entity</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-900">{selectedNode.name}</h3>
              </div>
              <div className={`rounded-full px-2 py-1 text-[10px] font-medium ${severityStyles[selectedNode.riskLevel as keyof typeof severityStyles] ?? severityStyles.Medium}`}>
                {selectedNode.riskLevel}
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-600">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between">
                  <span>Risk information</span>
                  <span className="text-slate-900">{selectedNode.score}</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Related works</p>
                <ul className="mt-3 space-y-2">
                  {selectedNode.relatedWorks.length === 0 && <li className="text-xs text-slate-400">No linked works detected.</li>}
                  {selectedNode.relatedWorks.map((item) => (
                    <li key={item} className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700">
                      <span>{item}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-cyan-700" />
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Relationship explanation</p>
                <p className="mt-3 leading-6 text-slate-700">{selectedNode.explanation}</p>
              </div>
            </div>
          </aside>
        </div>
      </ChartCard>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2 text-cyan-700">
            <Network className="h-4 w-4" />
            <span className="text-[10px] uppercase tracking-[0.24em]">Network pattern detected</span>
          </div>
          <p className="text-lg font-medium text-slate-900">{networkInsight}</p>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2 text-amber-700">
            <Info className="h-4 w-4" />
            <span className="text-[10px] uppercase tracking-[0.24em]">Key signals</span>
          </div>
          <div className="space-y-3 text-sm text-slate-600">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <span>Duplicate proximity</span>
              <span className="text-slate-900">{work.nearDuplicateDistanceKm ? `${work.nearDuplicateDistanceKm.toFixed(2)} km` : 'None detected'}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <span>Vendor/office repeat count</span>
              <span className="text-slate-900">{work.vendorRepeatCount}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <span>Similar work match</span>
              <span className="text-slate-900">{similarWork.id !== work.id ? similarWork.id : 'None found'}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-900">
            <span className="font-medium">Primary cluster</span>
            <MapPin className="h-4 w-4 text-cyan-700" />
          </div>
          <div className="mt-4 text-sm text-slate-600">
            <p>Works: {clusterSize}</p>
            <p className="mt-2">Avg. risk score: {avgClusterRisk}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-900">
            <span className="font-medium">Vendor/office chain</span>
            <Users className="h-4 w-4 text-violet-700" />
          </div>
          <div className="mt-4 text-sm text-slate-600">
            <p>{work.vendorRepeatCount} linked works</p>
            <p className="mt-2">{elevatedVendorWorks} elevated risk</p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-900">
            <span className="font-medium">Duplicate signal</span>
            <ShieldAlert className="h-4 w-4 text-amber-700" />
          </div>
          <div className="mt-4 text-sm text-slate-600">
            <p>{work.nearDuplicateDistanceKm ? `${work.nearDuplicateDistanceKm.toFixed(2)} km separation` : 'No proximity signal'}</p>
            <p className="mt-2">{work.isDuplicateCandidate ? 'Duplicate candidate' : 'Not flagged'}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-900">
            <span className="font-medium">Execution pace</span>
            <TrendingUp className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-4 text-sm text-slate-600">
            <p>{work.physicalProgress}% physical</p>
            <p className="mt-2">{work.financialProgress}% financial</p>
          </div>
        </div>
      </div>
    </div>
  )
}
