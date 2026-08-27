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
import { mpladsWorks } from '../data/mockData'

type MetricIconKey = 'alert' | 'rupee' | 'clock' | 'shield'

const icons: Record<MetricIconKey, LucideIcon> = {
  alert: AlertTriangle,
  rupee: IndianRupee,
  clock: Clock3,
  shield: ShieldCheck,
}

const riskPalette = ['#22c55e', '#f59e0b', '#f97316', '#ef4444']

export function DashboardPage() {
  const navigate = useNavigate()
  const rankedWorks = [...mpladsWorks].sort((a, b) => b.riskScore - a.riskScore)
  const priorityQueue = rankedWorks.slice(0, 5)

  const totalWorks = mpladsWorks.length
  const highRiskWorks = mpladsWorks.filter((work) => work.riskLevel === 'High' || work.riskLevel === 'Critical').length
  const potentialDuplicates = mpladsWorks.filter((work) => work.isDuplicateCandidate).length
  const predictedDelays = mpladsWorks.filter((work) => work.isDelayed).length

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
      delta: '40+ local works',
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
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-lg shadow-slate-950/20">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.28em] text-slate-400">AI triage</p>
              <h3 className="mt-1 text-xl font-semibold text-white">AI Priority Queue</h3>
            </div>
            <button className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200">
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
                className="flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-3 text-left transition hover:border-cyan-500/30 hover:bg-slate-900"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-3">
                    <span className="rounded-lg bg-cyan-500/10 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.2em] text-cyan-200">
                      {work.id}
                    </span>
                    <span className="text-xs text-slate-400">{work.district}</span>
                  </div>
                  <p className="mt-2 truncate text-base font-medium text-white">{work.workName}</p>
                  <p className="mt-1 text-xs text-slate-400">{work.analysis?.explanations[0] ?? work.riskSignals[0]}</p>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <div className="text-right">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">Risk</p>
                    <p className="mt-1 text-lg font-semibold text-white">{work.riskScore}</p>
                  </div>
                  <div className="rounded-full border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-medium text-slate-200">
                    {work.riskLevel}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-lg shadow-slate-950/20">
          <p className="text-[10px] uppercase tracking-[0.28em] text-slate-400">Focus work</p>
          <div className="mt-4 rounded-2xl border border-cyan-500/20 bg-cyan-500/10 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-[0.2em] text-cyan-200">MPL-4821</span>
              <span className="rounded-full bg-amber-500/10 px-2 py-1 text-[10px] font-medium text-amber-300">High</span>
            </div>
            <h3 className="mt-3 text-lg font-semibold text-white">Community Hall Renovation and Annex Block</h3>
            <p className="mt-2 text-sm text-slate-300">Sambalpur • Financial progress 84% vs physical 42%</p>
            <button
              type="button"
              onClick={() => navigate('/investigation/MPL-4821')}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-3 py-2 text-sm font-medium text-slate-950 transition hover:bg-cyan-400"
            >
              Open investigation
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-5 space-y-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Main reason</p>
              <p className="mt-2 text-sm text-slate-200">Financial progress exceeds physical progress by 42%.</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Duplicate risk</p>
              <p className="mt-2 text-sm text-slate-200">Similar work found 0.21 km away.</p>
            </div>
          </div>
        </div>
      </section>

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
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: 12 }}
                  labelStyle={{ color: '#f8fafc' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-sm text-slate-300">
            {riskDistribution.map((entry, index) => (
              <div key={entry.name} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: riskPalette[index] }} />
                  {entry.name}
                </div>
                <span className="font-medium text-white">{entry.value}</span>
              </div>
            ))}
          </div>
        </ChartCard>

        <ChartCard title="Financial vs physical progress" subtitle="High-risk works">
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={highRiskProgress}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis domain={[0, 100]} tickLine={false} axisLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: 12 }}
                  labelStyle={{ color: '#f8fafc' }}
                />
                <Bar dataKey="financial" fill="#38bdf8" radius={[5, 5, 0, 0]} />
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
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                <XAxis dataKey="category" tickLine={false} axisLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: 12 }}
                  labelStyle={{ color: '#f8fafc' }}
                />
                <Bar dataKey="averageRisk" fill="#22d3ee" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Recent AI alerts" subtitle="Auto-generated just now">
          <div className="space-y-3">
            {recentAlerts.map((alert) => (
              <div key={alert.id} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs uppercase tracking-[0.2em] text-slate-400">{alert.id}</span>
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <TrendingUp className="h-3.5 w-3.5" />
                    alert
                  </span>
                </div>
                <p className="mt-2 text-sm font-medium text-white">{alert.title}</p>
                <p className="mt-1 text-xs text-slate-400">{alert.district}</p>
                <p className="mt-3 text-sm text-slate-300">{alert.reason}</p>
              </div>
            ))}
          </div>
        </ChartCard>
      </section>
    </div>
  )
}
