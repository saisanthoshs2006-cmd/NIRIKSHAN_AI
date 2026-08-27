import { useMemo, useState } from 'react'
import { ArrowRight, Bot, MessageSquareQuote, Send, Sparkles } from 'lucide-react'
import { mpladsWorks } from '../data/mockData'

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

const suggestionPrompts = [
  'Which works should I investigate today?',
  'Why is MPL-4821 risky?',
  'Show delayed works',
  'Show potential duplicates',
  'Show high risk works in Chennai',
  'What is the biggest financial anomaly?',
]

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount)

const getRiskLabel = (score: number) => {
  if (score >= 75) return 'High'
  if (score >= 45) return 'Medium'
  return 'Low'
}

const parseQuery = (query: string) => query.toLowerCase().trim()

const buildLocalResponse = (input: string): { text: string; items?: ChatMessage['items'] } => {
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

  const matchId = input.match(/MPL-\d+/i)?.[0]?.toUpperCase()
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

  if (normalized.includes('high risk works in chennai')) {
    const works = mpladsWorks.filter((work) => work.district.toLowerCase() === 'chennai' && (work.riskLevel === 'High' || work.riskLevel === 'Critical'))
    if (works.length === 0) {
      return {
        text: 'No high-risk works are present in Chennai within the current demo dataset. The available MPLADS work data does not include Chennai records, so this result is limited to the local dataset. Recommendations are based on the available MPLADS data and should be verified by the appropriate authority.',
      }
    }

    return {
      text: `The dataset includes ${works.length} high-risk work(s) in Chennai. These require review against location, expenditure pacing, and implementation quality. Recommendations are based on the available MPLADS work data and should be verified by the appropriate authority.`,
      items: works.map((work) => ({
        id: work.id,
        title: work.workName,
        subtitle: `${work.district} • ${work.currentStatus}`,
        meta: [`Risk ${work.riskScore}`, `District ${work.district}`, `Vendor ${work.vendor}`],
      })),
    }
  }

  if (normalized.includes('biggest financial anomaly') || normalized.includes('financial anomaly')) {
    const largest = [...mpladsWorks].sort((a, b) => (b.costVariancePct || 0) - (a.costVariancePct || 0))[0]
    return {
      text: `${largest?.id ?? 'MPL-4612'} shows the strongest financial anomaly in the current dataset, with a cost variance of ${largest?.costVariancePct?.toFixed(1) ?? '0'}% against comparable works. This pattern requires review of billing records, scope revisions, and procurement justification. Recommendations are based on the available MPLADS work data and should be verified by the appropriate authority.`,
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

  const suggestionSet = useMemo(() => suggestionPrompts, [])

  const sendQuery = async (query: string) => {
    const trimmed = query.trim()
    if (!trimmed || isLoading) return

    const nextUserMessage: ChatMessage = { id: `${Date.now()}-user`, role: 'user', text: trimmed }
    setMessages((current) => [...current, nextUserMessage])
    setInput('')
    setIsLoading(true)

    const workData = [...mpladsWorks].sort((a, b) => (b.riskScore ?? 0) - (a.riskScore ?? 0)).slice(0, 5)
    const targetWork =
      mpladsWorks.find((work) => trimmed.toLowerCase().includes(work.id.toLowerCase())) ??
      mpladsWorks.find((work) => work.riskLevel === 'High' || work.riskLevel === 'Critical')
    const riskScore = targetWork?.riskScore ?? workData[0]?.riskScore ?? 0
    const anomalyExplanations = targetWork?.analysis?.explanations ?? workData[0]?.analysis?.explanations ?? []
    const relatedWorks = targetWork
      ? mpladsWorks.filter((work) => work.category === targetWork.category && work.id !== targetWork.id).slice(0, 3)
      : workData.slice(0, 3)

    try {
      const response = await fetch('/api/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed, workData, riskScore, anomalyExplanations, relatedWorks }),
      })

      const payload = await response.json()

      if (!response.ok) {
        throw new Error(payload?.error || 'The AI service could not answer this request.')
      }

      setMessages((current) => [
        ...current,
        {
          id: `${Date.now()}-assistant`,
          role: 'assistant',
          text: payload.answer || 'The assistant did not return a response.',
        },
      ])
    } catch (error) {
      const fallback = buildLocalResponse(trimmed)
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
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 shadow-xl shadow-slate-950/20">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.28em] text-slate-400">Government AI assistant</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">AI Copilot</h2>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-sm text-cyan-200">
            <Bot className="h-4 w-4" />
            Live reasoning
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 shadow-xl shadow-slate-950/20">
          <div className="mb-4 flex items-center gap-2 text-cyan-300">
            <MessageSquareQuote className="h-4 w-4" />
            <span className="text-[10px] uppercase tracking-[0.22em]">Officer briefing</span>
          </div>

          <div className="flex max-h-[560px] min-h-[420px] flex-col gap-4 overflow-y-auto pr-1">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`max-w-[85%] rounded-2xl border p-4 ${
                  message.role === 'user'
                    ? 'ml-auto border-cyan-500/30 bg-cyan-500/10 text-cyan-50'
                    : 'border-slate-800 bg-slate-950/60 text-slate-200'
                }`}
              >
                <p className="text-sm leading-6">{message.text}</p>

                {message.items && message.items.length > 0 && (
                  <div className="mt-4 space-y-3">
                    {message.items.map((item) => (
                      <div key={item.id} className="rounded-xl border border-slate-700 bg-slate-900/80 p-3">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-[10px] uppercase tracking-[0.18em] text-slate-400">{item.id}</p>
                            <p className="mt-1 font-medium text-white">{item.title}</p>
                          </div>
                          {item.meta[0] && <span className="text-xs text-cyan-200">{item.meta[0]}</span>}
                        </div>
                        {item.subtitle && <p className="mt-2 text-xs text-slate-400">{item.subtitle}</p>}
                        <div className="mt-3 flex flex-wrap gap-2">
                          {item.meta.map((metaItem) => (
                            <span key={`${item.id}-${metaItem}`} className="rounded-full border border-slate-700 bg-slate-950/60 px-2 py-1 text-[10px] text-slate-300">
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

          <div className="mt-5 flex gap-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-3">
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  void sendQuery(input)
                }
              }}
              placeholder="Ask about risk, delay, duplicates or district filters"
              className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void sendQuery(input)}
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-sm font-medium text-cyan-200 transition hover:bg-cyan-500/15 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? 'Thinking...' : 'Send'}
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 shadow-xl shadow-slate-950/20">
            <div className="flex items-center gap-2 text-amber-300">
              <Sparkles className="h-4 w-4" />
              <span className="text-[10px] uppercase tracking-[0.22em]">Suggested prompts</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {suggestionSet.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendQuery(prompt)}
                  className="rounded-full border border-slate-700 bg-slate-950/60 px-3 py-1.5 text-xs text-slate-200 transition hover:border-cyan-500/40 hover:text-cyan-100"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 shadow-xl shadow-slate-950/20">
            <div className="flex items-center gap-2 text-emerald-300">
              <Bot className="h-4 w-4" />
              <span className="text-[10px] uppercase tracking-[0.22em]">Operational note</span>
            </div>
            <p className="mt-4 text-sm leading-6 text-slate-300">
              Recommendations are generated from the available MPLADS work dataset and should be verified by the appropriate authority before action or escalation.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 shadow-xl shadow-slate-950/20">
            <div className="flex items-center gap-2 text-cyan-300">
              <ArrowRight className="h-4 w-4" />
              <span className="text-[10px] uppercase tracking-[0.22em]">Quick summary</span>
            </div>
            <div className="mt-4 space-y-3 text-sm text-slate-300">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">Top priority: MPL-4821</div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">Duplicate cluster: 3 linked works</div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">Delayed portfolio: 7 works</div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
