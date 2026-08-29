import {
  AlertTriangle,
  ArrowUpRight,
  Clock3,
  IndianRupee,
  ShieldCheck,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartCard } from '../components/ChartCard'
import { MetricCard } from '../components/MetricCard'
import { WorkTable } from '../components/WorkTable'
import { useWorks } from '../hooks/useWorks'
import { deriveRiskQueue } from '../lib/deriveMetrics'

type MetricIconKey = 'alert' | 'rupee' | 'clock' | 'shield'

const icons: Record<MetricIconKey, LucideIcon> = {
  alert: AlertTriangle,
  rupee: IndianRupee,
  clock: Clock3,
  shield: ShieldCheck,
}

const riskPalette = ['#22c55e', '#f59e0b', '#f97316', '#ef4444']
const chartTooltipStyle = { backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12 }
const chartLabelStyle = { color: '#0f172a' }
const chartTickStyle = { fill: '#64748b' }

export function DashboardPage() {
  const navigate = useNavigate()
  const { works: mpladsWorks, isLoading, error } = useWorks()
  const rankedWorks = [...mpladsWorks].sort((a, b) => b.riskScore - a.riskScore)
  const priorityQueue = rankedWorks.slice(0, 5)
  const activeInterventions = deriveRiskQueue(mpladsWorks)

  const totalWorks = mpladsWorks.length
  const stateCount = new Set(mpladsWorks.map((work) => work.state)).size
  const highRiskWorks = mpladsWorks.filter((work) => work.riskLevel === 'High' || work.riskLevel === 'Critical').length
  const potentialDuplicates = mpladsWorks.filter((work) => work.isDuplicateCandidate).length
  const predictedDelays = mpladsWorks.filter((work) => work.isDelayed).length

  if (isLoading) {
    return <div className="p-6 text-sm text-slate-500">Loading works…</div>
  }

  if (error) {
    return <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">{error}</div>
  }

  const riskDistribution = [
    { name: 'Low', value: mpladsWorks.filter((work) => work.riskLevel === 'Low').length },
    { name: 'Medium', value: mpladsWorks.filter((work) => work.riskLevel === 'Medium').length },
    { name: 'High', value: mpladsWorks.filter((work) => work.riskLevel === 'High').length },
    { name: 'Critical', value: mpladsWorks.filter((work) => work.riskLevel === 'Critical').length },
  ]

  const highRiskProgress = rankedWorks
    .filter((work) => work.riskLevel !== 'Low')
    .slice(0, 6)
    .map((work) => ({
      name: work.id,
      financial: work.financialProgress,
      physical: work.physicalProgress,
    }))

  const categoryRisk = Object.entries(
    rankedWorks.reduce<Record<string, { total: number; count: number }>>((acc, work) => {
      if (!acc[work.category]) acc[work.category] = { total: 0, count: 0 }
      acc[work.category].total += work.riskScore
      acc[work.category].count += 1
      return acc
    }, {}),
  )
    .map(([category, values]) => ({
      category,
      averageRisk: Math.round(values.total / values.count),
    }))
    .sort((a, b) => b.averageRisk - a.averageRisk)
    .slice(0, 5)

  const recentAlerts = rankedWorks.slice(0, 4).map((work) => ({
    id: work.id,
    title: work.workName,
    reason: work.analysis?.explanations[0] ?? 'AI signal indicates elevated monitoring need.',
    district: work.district,
  }))

  const metrics = [
    {
      label: 'Total Works Analysed',
      value: String(totalWorks),
      delta: `Across ${stateCount} states`,
      trend: 'up' as const,
      icon: 'shield',
    },
    {
      label: 'High Risk Works',
      value: String(highRiskWorks),
      delta: 'Priority interventions',
      trend: 'up' as const,
      icon: 'alert',
    },
    {
      label: 'Potential Duplicate Works',
      value: String(potentialDuplicates),
      delta: 'Cluster review',
      trend: 'up' as const,
      icon: 'rupee',
    },
    {
      label: 'Predicted Delays',
      value: String(predictedDelays),
      delta: 'Ahead of schedule',
      trend: 'down' as const,
      icon: 'clock',
    },
  ]

  return (
    <div className="space-y-6">
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <MetricCard
            key={metric.label}
            label={metric.label}
            value={metric.value}
            delta={metric.delta}
            trend={metric.trend}
            icon={icons[metric.icon as MetricIconKey]}
          />
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.28em] text-slate-500">AI triage</p>
              <h3 className="mt-1 text-xl font-semibold text-slate-900">AI Priority Queue</h3>
            </div>
            <button className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:border-slate-300">
              Review all
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3">
            {priorityQueue.map((work) => (
              <button
                key={work.id}
                type="button"
                onClick={() => navigate(`/investigation/${work.id}`)}
                className="flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-cyan-300 hover:bg-white hover:shadow-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-3">
                    <span className="rounded-lg bg-cyan-50 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.2em] text-cyan-700">
                      {work.id}
                    </span>
                    <span className="text-xs text-slate-500">{work.district}</span>
                  </div>
                  <p className="mt-2 truncate text-base font-medium text-slate-900">{work.workName}</p>
                  <p className="mt-1 text-xs text-slate-500">{work.analysis?.explanations[0] ?? work.riskSignals[0]}</p>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <div className="text-right">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Risk</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900">{work.riskScore}</p>
                  </div>
                  <div className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700">
                    {work.riskLevel}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-[10px] uppercase tracking-[0.28em] text-slate-500">Focus work</p>
          {rankedWorks[0] && (
            <>
              <div className="mt-4 rounded-2xl border border-cyan-200 bg-cyan-50 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-[0.2em] text-cyan-700">{rankedWorks[0].id}</span>
                  <span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-medium text-amber-800">{rankedWorks[0].riskLevel}</span>
                </div>
                <h3 className="mt-3 break-words text-lg font-semibold text-slate-900">{rankedWorks[0].workName}</h3>
                <p className="mt-2 text-sm text-slate-600">
                  {rankedWorks[0].district} • Financial progress {rankedWorks[0].financialProgress}% vs physical {rankedWorks[0].physicalProgress}%
                </p>
                <button
                  type="button"
                  onClick={() => navigate(`/investigation/${rankedWorks[0].id}`)}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-cyan-700"
                >
                  Open investigation
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 space-y-3">
                {(rankedWorks[0].analysis?.explanations ?? rankedWorks[0].riskSignals).slice(0, 2).map((reason, index) => (
                  <div key={reason} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs uppercase tracking-[0.18em] text-slate-500">{index === 0 ? 'Main reason' : 'Additional signal'}</p>
                    <p className="mt-2 text-sm text-slate-700">{reason}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      <WorkTable rows={activeInterventions} />

      <section className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Risk distribution" subtitle="Work mix by risk level">
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={riskDistribution} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={90} paddingAngle={4}>
                  {riskDistribution.map((entry, index) => (
                    <Cell key={entry.name} fill={riskPalette[index]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartLabelStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-sm text-slate-600">
            {riskDistribution.map((entry, index) => (
              <div key={entry.name} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: riskPalette[index] }} />
                  {entry.name}
                </div>
                <span className="font-medium text-slate-900">{entry.value}</span>
              </div>
            ))}
          </div>
        </ChartCard>

        <ChartCard title="Financial vs physical progress" subtitle="High-risk works">
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={highRiskProgress}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ ...chartTickStyle, fontSize: 11 }} />
                <YAxis domain={[0, 100]} tickLine={false} axisLine={false} tick={{ ...chartTickStyle, fontSize: 12 }} />
                <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartLabelStyle} />
                <Bar dataKey="financial" fill="#0891b2" radius={[5, 5, 0, 0]} />
                <Bar dataKey="physical" fill="#f97316" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <ChartCard title="Risk trend by category" subtitle="Average AI risk score">
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryRisk}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="category" tickLine={false} axisLine={false} tick={{ ...chartTickStyle, fontSize: 11 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ ...chartTickStyle, fontSize: 12 }} />
                <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartLabelStyle} />
                <Bar dataKey="averageRisk" fill="#0e7490" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Recent AI alerts" subtitle="Auto-generated just now">
          <div className="space-y-3">
            {recentAlerts.map((alert) => (
              <div key={alert.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs uppercase tracking-[0.2em] text-slate-500">{alert.id}</span>
                  <span className="inline-flex items-center gap-1 text-amber-600">
                    <TrendingUp className="h-3.5 w-3.5" />
                    alert
                  </span>
                </div>
                <p className="mt-2 text-sm font-medium text-slate-900">{alert.title}</p>
                <p className="mt-1 text-xs text-slate-500">{alert.district}</p>
                <p className="mt-3 text-sm text-slate-600">{alert.reason}</p>
              </div>
            ))}
          </div>
        </ChartCard>
      </section>
    </div>
  )
}
