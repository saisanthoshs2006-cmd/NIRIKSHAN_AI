import { useMemo, useState } from 'react'
import { ArrowRight, Bot, MessageSquareQuote, Send, Sparkles } from 'lucide-react'
import type { MpladsWork } from '../data/mockData'
import { useWorks } from '../hooks/useWorks'
import { apiFetch } from '../lib/api'

type ChatMessage = {
  id: string
  role: 'assistant' | 'user'
  text: string
  items?: Array<{
    id: string
    title: string
    subtitle?: string
    meta: string[]
  }>
}

const buildSuggestionPrompts = (works: MpladsWork[]): string[] => {
  const topRisk = [...works].sort((a, b) => (b.riskScore ?? 0) - (a.riskScore ?? 0))[0]
  const districtWithHighRisk = works.find((work) => work.riskLevel === 'High' || work.riskLevel === 'Critical')?.district

  return [
    'Which works should I investigate today?',
    topRisk ? `Why is ${topRisk.id} risky?` : 'Why is this work risky?',
    'Show delayed works',
    'Show potential duplicates',
    districtWithHighRisk ? `Show high risk works in ${districtWithHighRisk}` : 'Show high risk works in my district',
    'What is the biggest financial anomaly?',
  ]
}

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount)

const getRiskLabel = (score: number) => {
  if (score >= 75) return 'High'
  if (score >= 45) return 'Medium'
  return 'Low'
}

const parseQuery = (query: string) => query.toLowerCase().trim()

const buildLocalResponse = (input: string, mpladsWorks: MpladsWork[]): { text: string; items?: ChatMessage['items'] } => {
  const normalized = parseQuery(input)
  const priorityWorks = [...mpladsWorks].sort((a, b) => (b.riskScore ?? 0) - (a.riskScore ?? 0)).slice(0, 5)

  if (normalized.includes('which works should i investigate today') || normalized.includes('investigate today')) {
    return {
      text:
        'Priority queue for review: these works demonstrate the strongest risk patterns in the current MPLADS dataset. All recommendations are based on the available work data and should be verified by the appropriate authority before action.',
      items: priorityWorks.map((work) => ({
        id: work.id,
        title: work.workName,
        subtitle: `${work.district} • ${work.currentStatus}`,
        meta: [`Risk ${work.riskScore}`, `District ${work.district}`, `Vendor ${work.vendor}`],
      })),
    }
  }

  // Matches both the old demo ID shape (MPL-4821) and real MPLADS portal IDs
  // (MP18041-2024-2025-142733) — both start "MP", optionally "L", then a
  // dash-separated digit run.
  const matchId = input.match(/MPL?-?\d+(?:-\d+)*/i)?.[0]?.toUpperCase()
  if (normalized.includes('why is') && matchId) {
    const work = mpladsWorks.find((item) => item.id === matchId) ?? mpladsWorks[0]
    const reasons = work.analysis?.explanations ?? ['No specific explanation available.']
    const summary = reasons.slice(0, 3).join(' ')

    return {
      text: `${work.id} is high risk because ${summary} Recommendations are based on the available MPLADS dataset and should be verified by the appropriate authority before escalation.`,
      items: [
        {
          id: work.id,
          title: work.workName,
          subtitle: `${work.district} • ${work.currentStatus}`,
          meta: [`Risk ${work.riskScore}`, `Gap ${Math.abs(work.financialProgress - work.physicalProgress)}%`, `Vendor ${work.vendor}`],
        },
      ],
    }
  }

  if (normalized.includes('show delayed works') || normalized.includes('delayed works')) {
    const works = mpladsWorks.filter((work) => work.isDelayed || work.currentStatus.toLowerCase().includes('delayed'))
    return {
      text: `The current dataset contains ${works.length} delayed work(s). The delays appear to align with progress slippage, completion-date overruns, or unusual expenditure pacing. Recommendations are based on the available MPLADS data and should be verified by the appropriate authority.`,
      items: works.slice(0, 5).map((work) => ({
        id: work.id,
        title: work.workName,
        subtitle: `${work.district} • Expected completion ${work.expectedCompletionDate}`,
        meta: [`Risk ${work.riskScore}`, `Progress ${work.physicalProgress}%`, `Cost ${formatCurrency(work.sanctionedAmount)}`],
      })),
    }
  }

  if (normalized.includes('show potential duplicates') || normalized.includes('potential duplicates')) {
    const works = mpladsWorks.filter((work) => work.isDuplicateCandidate || work.duplicateMatchWorkIds.length > 0)
    return {
      text: `The AI has identified ${works.length} potential duplicate or overlap candidate(s) in the current dataset. These cases require verification against nearby works, scope similarity, and implementation records. Recommendations are based on the available MPLADS dataset and should be verified by the appropriate authority.`,
      items: works.slice(0, 5).map((work) => ({
        id: work.id,
        title: work.workName,
        subtitle: `${work.district} • Similarity cluster ${work.duplicateMatchWorkIds[0] ?? 'nearby'}`,
        meta: [`Risk ${work.riskScore}`, `Distance ${work.nearDuplicateDistanceKm ? `${work.nearDuplicateDistanceKm.toFixed(2)} km` : 'N/A'}`, `Vendor ${work.vendor}`],
      })),
    }
  }

  const districtQueryMatch = normalized.match(/high risk works? in ([a-z\s]+)$/)
  if (districtQueryMatch) {
    const queriedDistrict = districtQueryMatch[1].trim()
    const works = mpladsWorks.filter(
      (work) => work.district.toLowerCase().includes(queriedDistrict) && (work.riskLevel === 'High' || work.riskLevel === 'Critical'),
    )
    if (works.length === 0) {
      return {
        text: `No high-risk works matching "${queriedDistrict}" were found in the current dataset. Recommendations are based on the available MPLADS data and should be verified by the appropriate authority.`,
      }
    }

    return {
      text: `The dataset includes ${works.length} high-risk work(s) matching "${queriedDistrict}". These require review against location, expenditure pacing, and implementation quality. Recommendations are based on the available MPLADS work data and should be verified by the appropriate authority.`,
      items: works.slice(0, 5).map((work) => ({
        id: work.id,
        title: work.workName,
        subtitle: `${work.district} • ${work.currentStatus}`,
        meta: [`Risk ${work.riskScore}`, `District ${work.district}`, `Vendor ${work.vendor}`],
      })),
    }
  }

  if (normalized.includes('biggest financial anomaly') || normalized.includes('financial anomaly')) {
    const largest = [...mpladsWorks].sort((a, b) => (b.costVariancePct || 0) - (a.costVariancePct || 0))[0]
    if (!largest) {
      return { text: 'No works are available in the current dataset to assess for financial anomalies.' }
    }
    return {
      text: `${largest.id} shows the strongest financial anomaly in the current dataset, with a cost variance of ${largest.costVariancePct?.toFixed(1) ?? '0'}% against comparable works. This pattern requires review of billing records, scope revisions, and procurement justification. Recommendations are based on the available MPLADS work data and should be verified by the appropriate authority.`,
      items: [
        {
          id: largest.id,
          title: largest.workName,
          subtitle: `${largest.district} • ${largest.category}`,
          meta: [`Sanctioned ${formatCurrency(largest.sanctionedAmount)}`, `Expenditure ${formatCurrency(largest.expenditure)}`, `Variance ${largest.costVariancePct.toFixed(1)}%`],
        },
      ],
    }
  }

  const candidate = mpladsWorks.filter((work) => work.riskLevel === 'High' || work.riskLevel === 'Critical').slice(0, 3)
  return {
    text: 'I can help prioritise investigations, explain risk factors, and filter works by delay, duplicates, or district. Use the suggestion chips or ask for a specific work or risk pattern. Recommendations are based on the available MPLADS work data and should be verified by the appropriate authority.',
    items: candidate.map((work) => ({
      id: work.id,
      title: work.workName,
      subtitle: `${work.district} • ${getRiskLabel(work.riskScore)}`,
      meta: [`Risk ${work.riskScore}`, `Status ${work.currentStatus}`, `Vendor ${work.vendor}`],
    })),
  }
}


export function CopilotPage() {
  const { works: mpladsWorks } = useWorks()
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text:
        'I can prioritise investigations, explain risk patterns, and filter works by delay, duplicates, or district. Ask about the current MPLADS work dataset or use one of the suggestions below.',
    },
  ])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const suggestionSet = useMemo(() => buildSuggestionPrompts(mpladsWorks), [mpladsWorks])
  const topPriorityWork = useMemo(() => [...mpladsWorks].sort((a, b) => (b.riskScore ?? 0) - (a.riskScore ?? 0))[0], [mpladsWorks])

  const sendQuery = async (query: string) => {
    const trimmed = query.trim()
    if (!trimmed || isLoading) return

    const nextUserMessage: ChatMessage = { id: `${Date.now()}-user`, role: 'user', text: trimmed }
    setMessages((current) => [...current, nextUserMessage])
    setInput('')
    setIsLoading(true)

    try {
      // The server retrieves the works relevant to this question itself
      // (server/retrieval.js) instead of us guessing a fixed top-N slice here.
      const payload = await apiFetch<{ answer: string }>('/copilot', {
        method: 'POST',
        body: JSON.stringify({ question: trimmed }),
      })

      setMessages((current) => [
        ...current,
        {
          id: `${Date.now()}-assistant`,
          role: 'assistant',
          text: payload.answer || 'The assistant did not return a response.',
        },
      ])
    } catch {
      const fallback = buildLocalResponse(trimmed, mpladsWorks)
      setMessages((current) => [
        ...current,
        {
          id: `${Date.now()}-assistant`,
          role: 'assistant',
          text: fallback.text,
          items: fallback.items,
        },
      ])
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.28em] text-slate-500">Government AI assistant</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">AI Copilot</h2>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-sm text-cyan-700">
            <Bot className="h-4 w-4" />
            Live reasoning
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex items-center gap-2 text-cyan-700">
            <MessageSquareQuote className="h-4 w-4" />
            <span className="text-[10px] uppercase tracking-[0.22em]">Officer briefing</span>
          </div>

          <div className="flex max-h-[560px] min-h-[420px] flex-col gap-4 overflow-y-auto pr-1">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`max-w-[85%] rounded-2xl border p-4 ${
                  message.role === 'user'
                    ? 'ml-auto border-cyan-200 bg-cyan-50 text-cyan-900'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                <p className="text-sm leading-6">{message.text}</p>

                {message.items && message.items.length > 0 && (
                  <div className="mt-4 space-y-3">
                    {message.items.map((item) => (
                      <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">{item.id}</p>
                            <p className="mt-1 font-medium text-slate-900">{item.title}</p>
                          </div>
                          {item.meta[0] && <span className="text-xs text-cyan-700">{item.meta[0]}</span>}
                        </div>
                        {item.subtitle && <p className="mt-2 text-xs text-slate-500">{item.subtitle}</p>}
                        <div className="mt-3 flex flex-wrap gap-2">
                          {item.meta.map((metaItem) => (
                            <span key={`${item.id}-${metaItem}`} className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] text-slate-600">
                              {metaItem}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="mt-5 flex gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  void sendQuery(input)
                }
              }}
              placeholder="Ask about risk, delay, duplicates or district filters"
              className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void sendQuery(input)}
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-sm font-medium text-cyan-700 transition hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? 'Thinking...' : 'Send'}
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>

        <aside className="min-w-0 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-amber-700">
              <Sparkles className="h-4 w-4" />
              <span className="text-[10px] uppercase tracking-[0.22em]">Suggested prompts</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {suggestionSet.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendQuery(prompt)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 transition hover:border-cyan-300 hover:text-cyan-700"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-emerald-700">
              <Bot className="h-4 w-4" />
              <span className="text-[10px] uppercase tracking-[0.22em]">Operational note</span>
            </div>
            <p className="mt-4 text-sm leading-6 text-slate-600">
              Recommendations are generated from the available MPLADS work dataset and should be verified by the appropriate authority before action or escalation.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-cyan-700">
              <ArrowRight className="h-4 w-4" />
              <span className="text-[10px] uppercase tracking-[0.22em]">Quick summary</span>
            </div>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">Top priority: {topPriorityWork?.id ?? 'No works yet'}</div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                Duplicate cluster: {mpladsWorks.filter((work) => work.isDuplicateCandidate).length} linked works
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                Delayed portfolio: {mpladsWorks.filter((work) => work.isDelayed).length} works
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
