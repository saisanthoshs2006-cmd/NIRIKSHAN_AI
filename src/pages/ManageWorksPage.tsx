import { useState, type FormEvent } from 'react'
import { Loader2, Pencil, Plus, Trash2, X } from 'lucide-react'
import { RiskBadge } from '../components/RiskBadge'
import { useWorks } from '../hooks/useWorks'
import { apiFetch, ApiError } from '../lib/api'

interface RawWorkForm {
  id: string
  workName: string
  description: string
  district: string
  state: string
  category: string
  latitude: string
  longitude: string
  sanctionedAmount: string
  expenditure: string
  physicalProgress: string
  financialProgress: string
  recommendationDate: string
  sanctionDate: string
  expectedCompletionDate: string
  currentStatus: string
  implementingAgency: string
  vendor: string
  constituency: string
  mp: string
}

const emptyForm: RawWorkForm = {
  id: '',
  workName: '',
  description: '',
  district: '',
  state: '',
  category: '',
  latitude: '',
  longitude: '',
  sanctionedAmount: '',
  expenditure: '',
  physicalProgress: '',
  financialProgress: '',
  recommendationDate: '',
  sanctionDate: '',
  expectedCompletionDate: '',
  currentStatus: 'On track',
  implementingAgency: '',
  vendor: '',
  constituency: '',
  mp: '',
}

const numericFields: (keyof RawWorkForm)[] = [
  'sanctionedAmount', 'expenditure', 'physicalProgress', 'financialProgress',
]
// Real MPLADS portal data has no coordinates — keep these optional rather
// than forcing every work to a fabricated lat/long.
const optionalNumericFields: (keyof RawWorkForm)[] = ['latitude', 'longitude']

const field = (label: string, key: keyof RawWorkForm, form: RawWorkForm, onChange: (key: keyof RawWorkForm, value: string) => void, opts: { type?: string; disabled?: boolean; required?: boolean } = {}) => (
  <label className="flex min-w-0 flex-col gap-1.5 text-xs uppercase tracking-[0.14em] text-slate-500">
    {label}
    <input
      type={opts.type ?? 'text'}
      value={form[key]}
      disabled={opts.disabled}
      onChange={(event) => onChange(key, event.target.value)}
      required={opts.required ?? true}
      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 normal-case tracking-normal focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
    />
  </label>
)

// At real MPLADS-portal scale (thousands of works) rendering every row as a
// DOM node at once makes the table unusable — search first, then browse.
const RENDER_PAGE_SIZE = 60

export function ManageWorksPage() {
  const { works, isLoading, error, refetch } = useWorks()
  const [form, setForm] = useState<RawWorkForm>(emptyForm)
  const [isEditing, setIsEditing] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [visibleCount, setVisibleCount] = useState(RENDER_PAGE_SIZE)

  const query = searchTerm.trim().toLowerCase()
  const filteredWorks = query
    ? works.filter((work) => [work.id, work.workName, work.district, work.vendor].join(' ').toLowerCase().includes(query))
    : works
  const visibleWorks = filteredWorks.slice(0, visibleCount)

  const handleChange = (key: keyof RawWorkForm, value: string) => setForm((current) => ({ ...current, [key]: value }))

  const handleSearchChange = (value: string) => {
    setSearchTerm(value)
    setVisibleCount(RENDER_PAGE_SIZE)
  }

  const startCreate = () => {
    setForm(emptyForm)
    setIsEditing(false)
    setFormError(null)
    setShowForm(true)
  }

  const startEdit = (workId: string) => {
    const work = works.find((entry) => entry.id === workId)
    if (!work) return
    setForm({
      id: work.id,
      workName: work.workName,
      description: work.description,
      district: work.district,
      state: work.state,
      category: work.category,
      latitude: work.latitude !== null ? String(work.latitude) : '',
      longitude: work.longitude !== null ? String(work.longitude) : '',
      sanctionedAmount: String(work.sanctionedAmount),
      expenditure: String(work.expenditure),
      physicalProgress: String(work.physicalProgress),
      financialProgress: String(work.financialProgress),
      recommendationDate: work.recommendationDate,
      sanctionDate: work.sanctionDate ?? '',
      expectedCompletionDate: work.expectedCompletionDate ?? '',
      currentStatus: work.currentStatus,
      implementingAgency: work.implementingAgency,
      vendor: work.vendor,
      constituency: work.constituency,
      mp: work.mp,
    })
    setIsEditing(true)
    setFormError(null)
    setShowForm(true)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    setIsSaving(true)

    const payload: Record<string, string | number | null> = { ...form }
    for (const key of numericFields) payload[key] = Number(form[key])
    for (const key of optionalNumericFields) payload[key] = form[key].trim() === '' ? null : Number(form[key])
    for (const key of ['sanctionDate', 'expectedCompletionDate'] as const) {
      if (form[key].trim() === '') payload[key] = null
    }

    try {
      if (isEditing) {
        await apiFetch(`/works/${form.id}`, { method: 'PUT', body: JSON.stringify(payload) })
      } else {
        await apiFetch('/works', { method: 'POST', body: JSON.stringify(payload) })
      }
      setShowForm(false)
      refetch()
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save this work.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async (workId: string) => {
    if (!window.confirm(`Delete ${workId}? This cannot be undone.`)) return
    setDeletingId(workId)
    try {
      await apiFetch(`/works/${workId}`, { method: 'DELETE' })
      refetch()
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : 'Unable to delete this work.')
    } finally {
      setDeletingId(null)
    }
  }

  if (isLoading) return <div className="p-6 text-sm text-slate-500">Loading works…</div>
  if (error) return <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">{error}</div>

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-[10px] uppercase tracking-[0.28em] text-slate-500">Admin</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Manage works</h2>
          <p className="mt-1 text-sm text-slate-500">
            Add raw work records — risk signals (cost anomaly, delay, duplicates, vendor concentration) are derived automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={startCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-cyan-700"
        >
          <Plus className="h-4 w-4" />
          Add work
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-slate-900">{isEditing ? `Edit ${form.id}` : 'New work'}</h3>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-slate-900">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {field('Work ID', 'id', form, handleChange, { disabled: isEditing })}
            {field('Work name', 'workName', form, handleChange)}
            {field('Vendor / implementing office', 'vendor', form, handleChange)}
            {field('District', 'district', form, handleChange)}
            {field('State', 'state', form, handleChange)}
            {field('Category', 'category', form, handleChange)}
            {field('Implementing agency', 'implementingAgency', form, handleChange)}
            {field('Current status', 'currentStatus', form, handleChange)}
            {field('Constituency', 'constituency', form, handleChange, { required: false })}
            {field('MP name', 'mp', form, handleChange, { required: false })}
            {field('Latitude (optional)', 'latitude', form, handleChange, { type: 'number', required: false })}
            {field('Longitude (optional)', 'longitude', form, handleChange, { type: 'number', required: false })}
            {field('Sanctioned amount (₹)', 'sanctionedAmount', form, handleChange, { type: 'number' })}
            {field('Expenditure (₹)', 'expenditure', form, handleChange, { type: 'number' })}
            {field('Physical progress (%)', 'physicalProgress', form, handleChange, { type: 'number' })}
            {field('Financial progress (%)', 'financialProgress', form, handleChange, { type: 'number' })}
            {field('Recommendation date', 'recommendationDate', form, handleChange, { type: 'date' })}
            {field('Sanction date (optional)', 'sanctionDate', form, handleChange, { type: 'date', required: false })}
            {field('Expected completion (optional)', 'expectedCompletionDate', form, handleChange, { type: 'date', required: false })}
          </div>

          <label className="mt-4 flex min-w-0 flex-col gap-1.5 text-xs uppercase tracking-[0.14em] text-slate-500">
            Description
            <textarea
              value={form.description}
              onChange={(event) => handleChange('description', event.target.value)}
              required
              rows={2}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 normal-case tracking-normal focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
          </label>

          {formError && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</p>}

          <div className="mt-5 flex items-center gap-3">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? 'Save changes' : 'Create work'}
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:text-slate-900">
              Cancel
            </button>
          </div>
        </form>
      )}

      <label className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 shadow-sm">
        Search
        <input
          value={searchTerm}
          onChange={(event) => handleSearchChange(event.target.value)}
          placeholder="Work ID, name, district, or vendor/office"
          className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <span className="text-xs text-slate-500">
          {visibleWorks.length} of {filteredWorks.length} {query ? 'matching' : ''} ({works.length} total)
        </span>
      </label>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Work</th>
                <th className="hidden px-5 py-3 font-medium md:table-cell">District</th>
                <th className="hidden px-5 py-3 font-medium md:table-cell">Vendor/Office</th>
                <th className="px-2 py-3 font-medium md:px-5">Risk</th>
                <th className="px-2 py-3 text-right font-medium md:px-5">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleWorks.map((work) => (
                <tr key={work.id} className="border-t border-slate-200 text-slate-700 hover:bg-slate-50">
                  <td className="min-w-0 max-w-[180px] px-3 py-4 md:max-w-none md:px-5">
                    <div className="break-all font-medium text-slate-900">{work.id}</div>
                    <div className="mt-1 break-words text-xs text-slate-500">{work.workName}</div>
                    <div className="mt-1 break-words text-xs text-slate-400 md:hidden">
                      {work.district} · {work.vendor}
                    </div>
                  </td>
                  <td className="hidden px-5 py-4 md:table-cell">{work.district}</td>
                  <td className="hidden px-5 py-4 md:table-cell">{work.vendor}</td>
                  <td className="px-2 py-4 md:px-5">
                    <div className="flex items-center gap-2">
                      <RiskBadge level={work.riskLevel} />
                      <span className="hidden text-xs text-slate-500 md:inline">{work.riskScore}</span>
                    </div>
                  </td>
                  <td className="px-2 py-4 md:px-5">
                    <div className="flex items-center justify-end gap-1 md:gap-2">
                      <button type="button" onClick={() => startEdit(work.id)} className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:border-cyan-300 hover:text-cyan-700 md:p-1.5">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(work.id)}
                        disabled={deletingId === work.id}
                        className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:border-red-300 hover:text-red-600 disabled:opacity-50 md:p-1.5"
                      >
                        {deletingId === work.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
    </div>
  )
}
