import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarClock,
  FileText,
  MapPin,
  Network,
  Search,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { RiskBadge } from '../components/RiskBadge'
import { RiskScore } from '../components/RiskScore'
import type { MpladsWork } from '../data/mockData'
import { useWorks } from '../hooks/useWorks'
import { apiFetch } from '../lib/api'
import { calculateTokenSimilarity as tokenOverlap, getDistanceKm } from '../lib/similarity'

const calculateTokenSimilarity = (a: string, b: string) => tokenOverlap(a, b) * 100
const calculateDistanceKm = getDistanceKm

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount)

const severityStyles = {
  Low: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  Medium: 'bg-amber-50 text-amber-700 border border-amber-200',
  High: 'bg-orange-50 text-orange-700 border border-orange-200',
  Critical: 'bg-red-50 text-red-700 border border-red-200',
} as const

export function InvestigationPage() {
  const { id } = useParams()
  const { works, isLoading, error } = useWorks()
  const work = works.find((entry) => entry.id === id) ?? works[0]

  if (isLoading) {
    return <div className="p-6 text-sm text-slate-500">Loading works…</div>
  }

  if (error) {
    return <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">{error}</div>
  }

  if (!work) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">No works available yet.</div>
  }

  return <InvestigationDetail work={work} allWorks={works} />
}

function InvestigationDetail({ work, allWorks: mpladsWorks }: { work: MpladsWork; allWorks: MpladsWork[] }) {
  const navigate = useNavigate()
  const [showSimilarWorks, setShowSimilarWorks] = useState(false)

  const hasCoords = work.latitude !== null && work.longitude !== null

  const similarWorks = useMemo(
    () => {
      // Real MPLADS portal data has no coordinates and can have thousands of
      // national peers in one category — narrow to the same constituency
      // first (both a more meaningful "nearby" proxy and what keeps this
      // client-side computation from running over the whole category).
      const candidates = mpladsWorks.filter((entry) => {
        if (entry.category !== work.category || entry.id === work.id) return false
        if (hasCoords) return entry.latitude !== null && entry.longitude !== null
        return Boolean(work.constituency) && entry.constituency === work.constituency
      })

      return candidates
        .map((candidate) => {
          const descriptionSimilarity = calculateTokenSimilarity(work.description, candidate.description)
          const costSimilarity = 100 - (Math.abs(work.sanctionedAmount - candidate.sanctionedAmount) / Math.max(work.sanctionedAmount, candidate.sanctionedAmount)) * 100
          const distanceKm = hasCoords && candidate.latitude !== null && candidate.longitude !== null
            ? calculateDistanceKm(work.latitude as number, work.longitude as number, candidate.latitude, candidate.longitude)
            : null
          const proximityScore = distanceKm !== null ? Math.max(0, 100 - distanceKm * 100) : 100
          const overlapScore = Math.round(
            descriptionSimilarity * 0.45 + costSimilarity * 0.35 + proximityScore * 0.2,
          )

          return {
            ...candidate,
            descriptionSimilarity: Math.round(descriptionSimilarity),
            distanceKm,
            costSimilarity: Math.round(costSimilarity),
            overlapScore,
          }
        })
        .sort((a, b) => b.overlapScore - a.overlapScore)
        .slice(0, 4)
    },
    [work, mpladsWorks, hasCoords],
  )

  const strongestOverlap = similarWorks[0]
  const referenceDistanceKm = work.nearDuplicateDistanceKm ?? strongestOverlap?.distanceKm ?? null
  const referenceDistanceMeters = referenceDistanceKm !== null ? Math.round(referenceDistanceKm * 1000) : null
  const overlapSummary = strongestOverlap
    ? referenceDistanceMeters !== null
      ? `Potential overlap detected because both works have highly similar descriptions, similar sanctioned costs, and are located only ${referenceDistanceMeters} metres apart.`
      : `Potential overlap detected because both works have highly similar descriptions, similar sanctioned costs, and fall within the same constituency (${work.constituency || 'unknown'}).`
    : 'Potential overlap detected because both works share a similar scope and cost profile.'

  const riskFactors = (work.analysis?.riskFactors ?? []).map((factor) => {
    const explanationMap: Record<string, string> = {
      'financialPhysicalMismatch': work.analysis?.explanations.find((entry) => entry.includes('Financial progress exceeds')) ?? 'Financial progress is out of alignment with physical delivery.',
      'costAnomaly': work.analysis?.explanations.find((entry) => entry.includes('Cost is')) ?? 'Cost profile deviates from comparable works in the same category.',
      'delayRisk': work.analysis?.explanations.find((entry) => entry.includes('exceeded expected completion') || entry.includes('Current physical progress trails')) ?? 'Project is behind the expected execution pace.',
      'vendorConcentration': work.analysis?.explanations.find((entry) => entry.includes('Vendor is associated')) ?? 'Vendor is linked to multiple elevated-risk works.',
      'duplicateRisk': work.analysis?.explanations.find((entry) => entry.includes('Similar work found')) ?? 'A nearby work shows a strong duplicate or overlap signal.',
    }

    return {
      label: factor.label,
      contribution: Math.round(factor.score * factor.weight),
      score: factor.score,
      severity: factor.score >= 80 ? 'Critical' : factor.score >= 60 ? 'High' : factor.score >= 35 ? 'Medium' : 'Low',
      explanation: explanationMap[factor.key] ?? factor.label,
    }
  })

  const summary = (() => {
    const mismatch = work.analysis?.explanations.find((entry) => entry.includes('Financial progress exceeds')) ?? 'financial and physical progress are misaligned.'
    const duplicate = work.analysis?.explanations.find((entry) => entry.includes('Similar work found')) ?? 'a nearby project in the same category shows a strong scope match.'
    const delay = work.analysis?.explanations.find((entry) => entry.includes('exceeded expected completion')) ?? 'project progress remains behind timeline expectations.'

    const formatSentence = (text: string) => text.replace(/[.]$/, '').replace(/^./, (char) => char.toLowerCase())

    return `AI assessment: This work requires priority verification because ${formatSentence(mismatch)}, and ${formatSentence(duplicate)}. The current pattern also indicates ${formatSentence(delay)}.`
  })()

  const progressData = [{ name: 'Current', financial: work.financialProgress, physical: work.physicalProgress }]

  const buildBrief = () => {
    const generatedAt = new Date().toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })

    const relatedWorks = similarWorks.slice(0, 3).map((similar) => similar.id).join(', ')
    const vendorWorks = mpladsWorks.filter((candidate) => candidate.vendor === work.vendor && candidate.id !== work.id).slice(0, 3).map((item) => item.id).join(', ')
    const agencyWorks = mpladsWorks.filter((candidate) => candidate.implementingAgency === work.implementingAgency && candidate.id !== work.id).slice(0, 3).map((item) => item.id).join(', ')
    const supportingEvidence = [
      `${work.financialProgress}% financial progress versus ${work.physicalProgress}% physical progress`,
      `${work.sanctionedAmount.toLocaleString('en-IN', { maximumFractionDigits: 0 })} sanctioned value with ${work.expenditure.toLocaleString('en-IN', { maximumFractionDigits: 0 })} expenditure recorded`,
      `${work.isDelayed ? 'Project completion is delayed relative to expected timeline.' : 'Project remains substantially on expected schedule.'}`,
    ]

    return {
      generatedAt,
      workId: work.id,
      workName: work.workName,
      district: work.district,
      state: work.state,
      agency: work.implementingAgency,
      vendor: work.vendor,
      score: work.riskScore,
      riskLevel: work.riskLevel,
      executiveSummary: `AI review indicates ${work.id} requires priority verification because the project shows a material gap between expenditure and delivery, similar nearby works, and repeated vendor-activity patterns. The available evidence points to a potential anomaly that warrants administrative review rather than a conclusive finding of wrongdoing.`,
      riskAssessment: `Overall risk score ${work.riskScore} (${work.riskLevel}) based on progress mismatch, cost variance, delay pattern, and duplicate-risk indicators.`,
      observations: work.analysis?.explanations?.slice(0, 5) ?? ['No additional risk explanations available.'],
      supportingEvidence,
      similarWorks: relatedWorks || 'No similar works detected',
      vendorWorks: vendorWorks || 'No related vendor transactions detected',
      agencyWorks: agencyWorks || 'No related agency works detected',
      actions: [
        'Verify physical progress on site',
        'Review expenditure and payment records',
        'Compare scope with nearby similar works',
        'Verify work completion timeline',
        'Review supporting documentation',
      ],
      disclaimer: 'AI-assisted decision support only. Final decisions remain with competent authorities. This analysis is intended to support verification and cannot establish wrongdoing without independent documentary evidence.',
    }
  }

  const [brief, setBrief] = useState(() => buildBrief())
  const [isGeneratingBrief, setIsGeneratingBrief] = useState(false)

  const generateInvestigationBrief = async () => {
    const localBrief = buildBrief()
    setBrief(localBrief)
    setIsGeneratingBrief(true)

    try {
      const payload = await apiFetch<{ brief?: string }>('/investigation-brief', {
        method: 'POST',
        body: JSON.stringify({ workId: work.id }),
      })

      if (payload?.brief && typeof payload.brief === 'string') {
        const parsed = payload.brief
          .split(/\n{2,}/)
          .filter(Boolean)
          .slice(0, 7)
          .map((section: string) => section.trim())

        if (parsed.length >= 2) {
          setBrief({
            ...localBrief,
            executiveSummary: parsed[0] || localBrief.executiveSummary,
            riskAssessment: parsed[1] || localBrief.riskAssessment,
            observations: parsed.slice(2, 5).length ? parsed.slice(2, 5) : localBrief.observations,
            supportingEvidence: parsed.slice(5, 7).length ? parsed.slice(5, 7) : localBrief.supportingEvidence,
          })
        }
      }
    } catch {
      setBrief(localBrief)
    } finally {
      setIsGeneratingBrief(false)
    }
  }

  const handlePrint = () => window.print()
  const handleExportPdf = () => {
    const printWindow = window.open('', '_blank', 'width=900,height=1200')
    if (!printWindow) return

    const content = document.getElementById('investigation-brief')?.innerHTML
    if (!content) return

    printWindow.document.write(`<!doctype html><html><head><title>${brief.workId} Brief</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a;background:#fff}h1,h2,h3{margin-bottom:8px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #cbd5e1;padding:8px;text-align:left}ul{padding-left:18px}.muted{color:#475569}.header{border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:18px}.badge{display:inline-block;padding:4px 10px;border-radius:999px;background:#dbeafe;color:#0f172a;font-size:12px;font-weight:700}.section{margin-top:18px}.small{font-size:12px;color:#475569}</style></head><body>${content}</body></html>`)
    printWindow.document.close()
    printWindow.focus()
    printWindow.print()
  }

  return (
    <div className="space-y-6">
      <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="rounded-full border border-cyan-200 bg-cyan-50 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.22em] text-cyan-700">
                {work.id}
              </span>
              <span className="text-[10px] uppercase tracking-[0.28em] text-slate-500">Work investigation</span>
            </div>
            <div>
              <h2 className="text-3xl font-semibold tracking-tight text-slate-900">{work.workName}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
              <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">
                <MapPin className="h-4 w-4 text-cyan-700" /> {work.district}, {work.state}
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">
                <Building2 className="h-4 w-4 text-cyan-700" /> {work.implementingAgency}
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">
                <CalendarClock className="h-4 w-4 text-cyan-700" /> {work.currentStatus}
              </span>
            </div>
          </div>

          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.22em] text-slate-500">Overall AI risk score</p>
                <p className="mt-2 text-3xl font-semibold text-slate-900">{work.riskScore}</p>
              </div>
              <RiskBadge level={work.riskLevel} />
            </div>
            <div className="mt-4">
              <RiskScore score={work.riskScore} />
            </div>
          </div>
        </div>
      </div>

      <section className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-center gap-2 text-cyan-700">
          <ShieldAlert className="h-5 w-5" />
          <span className="text-[10px] uppercase tracking-[0.28em]">Work digital twin</span>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Sanctioned amount</p>
            <p className="mt-3 text-2xl font-semibold text-slate-900">{formatCurrency(work.sanctionedAmount)}</p>
          </div>
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Expenditure</p>
            <p className="mt-3 text-2xl font-semibold text-slate-900">{formatCurrency(work.expenditure)}</p>
          </div>
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Financial progress</p>
            <p className="mt-3 text-2xl font-semibold text-slate-900">{work.financialProgress}%</p>
          </div>
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Physical progress</p>
            <p className="mt-3 text-2xl font-semibold text-slate-900">{work.physicalProgress}%</p>
          </div>
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Expected completion</p>
            <p className="mt-3 text-lg font-semibold text-slate-900">{work.expectedCompletionDate}</p>
          </div>
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Implementing agency</p>
            <p className="mt-3 text-base font-semibold text-slate-900">{work.implementingAgency}</p>
          </div>
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Vendor / Implementing Office</p>
            <p className="mt-3 text-base font-semibold text-slate-900">{work.vendor}</p>
          </div>
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Site signal</p>
            <p className="mt-3 text-base font-semibold text-slate-900">
              {work.nearDuplicateDistanceKm
                ? `${work.nearDuplicateDistanceKm.toFixed(2)} km proximity`
                : work.isDuplicateCandidate
                  ? 'Overlap flagged (same constituency)'
                  : 'No close duplicate'}
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-blue-700">
              <TrendingUp className="h-5 w-5" />
              <span className="text-[10px] uppercase tracking-[0.28em]">Financial vs physical progress</span>
            </div>
            <span className="text-xs text-slate-500">Current cycle</span>
          </div>

          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={progressData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                <YAxis domain={[0, 100]} tickLine={false} axisLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12 }}
                  labelStyle={{ color: '#0f172a' }}
                />
                <Bar dataKey="financial" fill="#0891b2" radius={[8, 8, 0, 0]} />
                <Bar dataKey="physical" fill="#f97316" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center gap-2 text-emerald-700">
            <FileText className="h-5 w-5" />
            <span className="text-[10px] uppercase tracking-[0.28em]">AI assessment</span>
          </div>
          <p className="text-base leading-7 text-slate-700">{summary}</p>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center gap-2 text-amber-700">
            <AlertTriangle className="h-5 w-5" />
            <span className="text-[10px] uppercase tracking-[0.28em]">Why AI flagged this work</span>
          </div>

          <div className="space-y-3">
            {riskFactors.map((factor) => (
              <div key={factor.label} className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{factor.label}</p>
                    <p className="mt-1 text-xs text-slate-500">{factor.explanation}</p>
                  </div>
                  <div className="text-right">
                    <div className="text-base font-semibold text-cyan-700">+{factor.contribution}</div>
                    <span className={`mt-1 inline-flex rounded-full px-2 py-1 text-[10px] font-medium ${severityStyles[factor.severity as keyof typeof severityStyles]}`}>
                      {factor.severity}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-5 flex items-center gap-2 text-cyan-700">
              <Search className="h-5 w-5" />
              <span className="text-[10px] uppercase tracking-[0.28em]">Investigation tools</span>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => navigate(`/network/${work.id}`)}
                className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-700 transition hover:border-cyan-300 hover:bg-white hover:shadow-sm"
              >
                <span className="inline-flex items-center gap-2"><Network className="h-4 w-4 text-cyan-700" /> View Investigation Network</span>
                <ArrowRight className="h-4 w-4 text-cyan-700" />
              </button>

              <button
                type="button"
                onClick={() => setShowSimilarWorks((current) => !current)}
                className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-700 transition hover:border-cyan-300 hover:bg-white hover:shadow-sm"
              >
                <span className="inline-flex items-center gap-2"><Search className="h-4 w-4 text-cyan-700" /> {showSimilarWorks ? 'Hide Similar Works' : 'Find Similar Works'}</span>
                <ArrowRight className="h-4 w-4 text-cyan-700" />
              </button>

              <button
                type="button"
                onClick={() => {
                  void generateInvestigationBrief()
                  const briefRef = document.getElementById('investigation-brief')
                  if (briefRef) {
                    briefRef.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                }}
                className="flex w-full items-center justify-between rounded-2xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-left text-sm font-medium text-cyan-700 transition hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isGeneratingBrief}
              >
                <span className="inline-flex items-center gap-2"><FileText className="h-4 w-4" /> {isGeneratingBrief ? 'Generating brief…' : 'Generate Investigation Brief'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {showSimilarWorks && (
            <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-amber-700">
                  <Search className="h-5 w-5" />
                  <span className="text-[10px] uppercase tracking-[0.28em]">Similar works comparison</span>
                </div>
                <span className="rounded-full border border-cyan-200 bg-cyan-50 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-cyan-700">
                  Strongest match: {strongestOverlap?.id ?? 'N/A'}
                </span>
              </div>

              <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
                <p>{overlapSummary}</p>
              </div>

              <div className="space-y-3">
                {similarWorks.map((candidate) => (
                  <div
                    key={candidate.id}
                    className={`rounded-2xl border p-4 ${candidate.id === strongestOverlap?.id ? 'border-cyan-300 bg-cyan-50' : 'border-slate-200 bg-slate-50'}`}
                  >
                    <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">{candidate.id}</p>
                          {candidate.id === strongestOverlap?.id && (
                            <span className="rounded-full border border-cyan-200 bg-cyan-50 px-2 py-1 text-[10px] uppercase tracking-[0.18em] text-cyan-700">
                              Highest overlap
                            </span>
                          )}
                        </div>
                        <h4 className="mt-2 text-lg font-semibold text-slate-900">{candidate.workName}</h4>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Overlap</span>
                        <span className="text-2xl font-semibold text-cyan-700">{candidate.overlapScore}%</span>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Description similarity</p>
                        <p className="mt-2 text-lg font-semibold text-slate-900">{candidate.descriptionSimilarity}%</p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Distance</p>
                        <p className="mt-2 text-lg font-semibold text-slate-900">
                          {candidate.distanceKm !== null
                            ? `${candidate.id === strongestOverlap?.id ? (referenceDistanceMeters ?? Math.round(candidate.distanceKm * 1000)) : Math.round(candidate.distanceKm * 1000)} m`
                            : 'Same constituency'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Cost similarity</p>
                        <p className="mt-2 text-lg font-semibold text-slate-900">{candidate.costSimilarity}%</p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-3 md:col-span-2 xl:col-span-2">
                        <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Potential overlap score</p>
                        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-cyan-500" style={{ width: `${candidate.overlapScore}%` }} />
                        </div>
                        <p className="mt-2 text-lg font-semibold text-slate-900">{candidate.overlapScore}/100</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-600">
                <p>
                  AI flags patterns for human verification. This does not establish fraud or wrongdoing.
                </p>
              </div>
            </div>
          )}

          <div id="investigation-brief" className="rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm">
            <div className="mb-6 border-b border-slate-300 pb-4">
              <div className="flex items-start justify-between gap-6">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.28em] text-slate-500">National monitoring cell</p>
                  <h3 className="mt-2 text-3xl font-bold tracking-tight">MPLADS AI Investigation Brief</h3>
                </div>
                <div className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-700">
                  AI-assisted decision support
                </div>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Executive Summary</p>
              <p className="mt-3 text-sm leading-6 text-slate-700">{brief.executiveSummary}</p>
            </div>

            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Work ID</p>
                <p className="mt-2 text-lg font-semibold">{brief.workId}</p>
              </div>
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Work Name</p>
                <p className="mt-2 text-lg font-semibold">{brief.workName}</p>
              </div>
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">District</p>
                <p className="mt-2 text-lg font-semibold">{brief.district}</p>
              </div>
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">State</p>
                <p className="mt-2 text-lg font-semibold">{brief.state}</p>
              </div>
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Implementing Agency</p>
                <p className="mt-2 text-base font-semibold">{brief.agency}</p>
              </div>
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Vendor / Implementing Office</p>
                <p className="mt-2 text-base font-semibold">{brief.vendor}</p>
              </div>
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-[0.7fr_1.3fr]">
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Risk Assessment</p>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="text-4xl font-bold text-slate-900">{brief.score}</span>
                  <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] ${severityStyles[brief.riskLevel as keyof typeof severityStyles] ?? severityStyles.Medium}`}>
                    {brief.riskLevel}
                  </span>
                </div>
                <p className="mt-3 text-sm text-slate-600">{brief.riskAssessment}</p>
                <p className="mt-3 text-sm text-slate-600">Generated on {brief.generatedAt}</p>
              </div>

              <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Key Observations</p>
                <ul className="mt-4 space-y-2 text-sm text-slate-700">
                  {brief.observations.map((observation) => (
                    <li key={observation} className="list-disc pl-5">{observation}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Supporting Evidence</p>
              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                {brief.supportingEvidence.map((item) => (
                  <li key={item} className="list-disc pl-5">{item}</li>
                ))}
              </ul>
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Related Works</p>
                <div className="mt-4 space-y-4 text-sm text-slate-700">
                  <div>
                    <p className="font-semibold text-slate-900">Similar works</p>
                    <p className="mt-1">{brief.similarWorks}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">Vendor/office-related works</p>
                    <p className="mt-1">{brief.vendorWorks}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">Agency-related works</p>
                    <p className="mt-1">{brief.agencyWorks}</p>
                  </div>
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Recommended Verification Actions</p>
                <ul className="mt-4 space-y-2 text-sm text-slate-700">
                  {brief.actions.map((action) => (
                    <li key={action} className="list-disc pl-5">{action}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
              <p>
                <strong>Disclaimer:</strong> {brief.disclaimer}
              </p>
            </div>

            <div className="mt-6 flex justify-end gap-3 print:hidden">
              <button
                type="button"
                onClick={handlePrint}
                className="rounded-xl border border-slate-300 bg-slate-100 px-4 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-200"
              >
                Print
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="rounded-xl border border-blue-300 bg-blue-100 px-4 py-2 text-sm font-medium text-blue-800 transition hover:bg-blue-200"
              >
                Export as PDF
              </button>
            </div>
          </div>

          <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[10px] uppercase tracking-[0.28em] text-slate-500">Key indicators</p>
            <div className="mt-4 space-y-4">
              <div>
                <div className="mb-1 flex items-center justify-between text-sm text-slate-600">
                  <span>Risk confidence</span>
                  <span>{work.riskScore}</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-red-500" style={{ width: `${work.riskScore}%` }} />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-sm text-slate-600">
                  <span>Progress alignment</span>
                  <span>{Math.abs(work.financialProgress - work.physicalProgress)}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-amber-400" style={{ width: `${Math.abs(work.financialProgress - work.physicalProgress)}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
