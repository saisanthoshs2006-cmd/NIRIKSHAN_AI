import { useEffect, useMemo, useState } from 'react'
import { Download, Filter, Search, Sparkles, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { RiskBadge } from '../components/RiskBadge'
import { RiskScore } from '../components/RiskScore'
import { useWorks } from '../hooks/useWorks'

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value)

const riskLevels = ['All', 'Low', 'Medium', 'High', 'Critical'] as const

// Real MPLADS portal data can run to tens of thousands of works nationally —
// rendering all of them as DOM cards at once would freeze the page, so the
// list renders incrementally instead of all at once.
const RENDER_PAGE_SIZE = 60

type SortOption = 'risk-desc' | 'risk-asc'

export function RiskQueuePage() {
  const navigate = useNavigate()
  const { works: mpladsWorks, isLoading, error } = useWorks()
  const [searchTerm, setSearchTerm] = useState('')
  const [riskFilter, setRiskFilter] = useState<(typeof riskLevels)[number]>('All')
  const [districtFilter, setDistrictFilter] = useState('All districts')
  const [categoryFilter, setCategoryFilter] = useState('All categories')
  const [sortMode, setSortMode] = useState<SortOption>('risk-desc')
  const [showFilters, setShowFilters] = useState(true)
  const [visibleCount, setVisibleCount] = useState(RENDER_PAGE_SIZE)

  const districts = ['All districts', ...new Set(mpladsWorks.map((work) => work.district))].sort((a, b) => a.localeCompare(b))
  const categories = ['All categories', ...new Set(mpladsWorks.map((work) => work.category))].sort((a, b) => a.localeCompare(b))

  const filteredWorks = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()

    return [...mpladsWorks]
      .filter((work) => {
        const matchesQuery =
          !query ||
          [work.id, work.workName, work.district, work.vendor, work.implementingAgency]
            .join(' ')
            .toLowerCase()
            .includes(query)

        const matchesRisk = riskFilter === 'All' || work.riskLevel === riskFilter
        const matchesDistrict = districtFilter === 'All districts' || work.district === districtFilter
        const matchesCategory = categoryFilter === 'All categories' || work.category === categoryFilter

        return matchesQuery && matchesRisk && matchesDistrict && matchesCategory
      })
      .sort((a, b) => {
        if (sortMode === 'risk-asc') return a.riskScore - b.riskScore
        return b.riskScore - a.riskScore
      })
  }, [categoryFilter, districtFilter, riskFilter, searchTerm, sortMode, mpladsWorks])

  useEffect(() => {
    setVisibleCount(RENDER_PAGE_SIZE)
  }, [categoryFilter, districtFilter, riskFilter, searchTerm, sortMode])

  const visibleWorks = filteredWorks.slice(0, visibleCount)

  const resetFilters = () => {
    setSearchTerm('')
    setRiskFilter('All')
    setDistrictFilter('All districts')
    setCategoryFilter('All categories')
    setSortMode('risk-desc')
  }

  const handleExportQueue = () => {
    if (filteredWorks.length === 0) return

    const headers = ['ID', 'Work Name', 'District', 'Category', 'Agency', 'Vendor', 'Risk Level', 'Risk Score', 'Sanction Amount', 'Financial Progress', 'Physical Progress']
    const rows = filteredWorks.map((work) => [
      work.id,
      work.workName,
      work.district,
      work.category,
      work.implementingAgency,
      work.vendor,
      work.riskLevel,
      String(work.riskScore),
      String(work.sanctionedAmount),
      String(work.financialProgress),
      String(work.physicalProgress),
    ])

    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'nirikshan-ai-risk-queue.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  if (isLoading) {
    return <div className="p-6 text-sm text-slate-500">Loading works…</div>
  }

  if (error) {
    return <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">{error}</div>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-[10px] uppercase tracking-[0.28em] text-slate-500">Investigative queue</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">AI risk queue</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFilters((current) => !current)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:border-slate-300"
          >
            <Filter className="h-4 w-4" />
            {showFilters ? 'Hide filters' : 'Filters'}
          </button>
          <button
            type="button"
            onClick={handleExportQueue}
            disabled={filteredWorks.length === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-sm text-cyan-700 transition disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Export queue
          </button>
        </div>
      </div>

      {showFilters && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            <label className="flex min-w-0 flex-col gap-2 text-xs uppercase tracking-[0.18em] text-slate-500">
              Search
              <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-left text-sm text-slate-700">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="ID, work, district..."
                  className="w-full min-w-0 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            </label>

            <label className="flex min-w-0 flex-col gap-2 text-xs uppercase tracking-[0.18em] text-slate-500">
              Risk level
              <select
                value={riskFilter}
                onChange={(event) => setRiskFilter(event.target.value as (typeof riskLevels)[number])}
                className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none"
              >
                {riskLevels.map((level) => (
                  <option key={level} value={level}>{level}</option>
                ))}
              </select>
            </label>

            <label className="flex min-w-0 flex-col gap-2 text-xs uppercase tracking-[0.18em] text-slate-500">
              District
              <select
                value={districtFilter}
                onChange={(event) => setDistrictFilter(event.target.value)}
                className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none"
              >
                {districts.map((district) => (
                  <option key={district} value={district}>{district}</option>
                ))}
              </select>
            </label>

            <label className="flex min-w-0 flex-col gap-2 text-xs uppercase tracking-[0.18em] text-slate-500">
              Category
              <select
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none"
              >
                {categories.map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
            </label>

            <label className="flex min-w-0 flex-col gap-2 text-xs uppercase tracking-[0.18em] text-slate-500">
              Sort by
              <select
                value={sortMode}
                onChange={(event) => setSortMode(event.target.value as SortOption)}
                className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none"
              >
                <option value="risk-desc">Risk score: high to low</option>
                <option value="risk-asc">Risk score: low to high</option>
              </select>
            </label>
          </div>

          <div className="mt-4 flex items-center justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:border-slate-300"
            >
              <X className="h-4 w-4" />
              Reset filters
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>
          Showing {visibleWorks.length} of {filteredWorks.length} matching works ({mpladsWorks.length} total)
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {visibleWorks.map((work) => (
          <article key={work.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">{work.id}</p>
                <h3 className="mt-2 text-lg font-semibold text-slate-900">{work.workName}</h3>
              </div>
              <RiskBadge level={work.riskLevel} />
            </div>

            <p className="mt-3 text-sm text-slate-600">{work.district} • {work.implementingAgency}</p>

            <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Risk score</p>
                <RiskScore score={work.riskScore} size="sm" />
              </div>
              <div className="text-right">
                <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Amount</p>
                <p className="mt-1 font-semibold text-slate-900">{formatCurrency(work.sanctionedAmount)}</p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 text-sm text-slate-600">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs uppercase tracking-[0.18em] text-slate-500">Financial</div>
                <div className="mt-2 font-semibold text-slate-900">{work.financialProgress}%</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs uppercase tracking-[0.18em] text-slate-500">Physical</div>
                <div className="mt-2 font-semibold text-slate-900">{work.physicalProgress}%</div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {((work.analysis?.explanations ?? work.riskSignals) as string[]).slice(0, 3).map((tag) => (
                <span key={`${work.id}-${tag}`} className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600">
                  {tag.slice(0, 26)}
                </span>
              ))}
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-4">
              <span className="inline-flex items-center gap-2 text-xs text-cyan-700">
                <Sparkles className="h-3.5 w-3.5" />
                AI summary ready
              </span>
              <button
                type="button"
                onClick={() => navigate(`/investigation/${work.id}`)}
                className="rounded-xl bg-cyan-50 px-3 py-2 text-sm font-medium text-cyan-700 transition hover:bg-cyan-100"
              >
                Review case
              </button>
            </div>
          </article>
        ))}
      </div>

      {visibleWorks.length < filteredWorks.length && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((count) => count + RENDER_PAGE_SIZE)}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-700 hover:border-cyan-300 hover:text-cyan-700"
          >
            Load {Math.min(RENDER_PAGE_SIZE, filteredWorks.length - visibleWorks.length)} more
          </button>
        </div>
      )}

      {filteredWorks.length === 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">
          No works match the current filters.
        </div>
      )}
    </div>
  )
}
