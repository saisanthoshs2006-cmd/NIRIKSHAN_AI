import { ArrowUpRight } from 'lucide-react'
import type { WorkItem } from '../data/mockData'
import { RiskBadge } from './RiskBadge'

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value)

interface WorkTableProps {
  rows: WorkItem[]
}

export function WorkTable({ rows }: WorkTableProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 shadow-lg shadow-slate-950/20">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-slate-400">Active interventions</p>
          <h3 className="mt-1 text-lg font-semibold text-white">Priority work list</h3>
        </div>
        <button className="inline-flex items-center gap-2 text-sm text-cyan-300">
          View all
          <ArrowUpRight className="h-4 w-4" />
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-950/60 text-slate-400">
            <tr>
              <th className="px-5 py-3 font-medium">Work ID</th>
              <th className="px-5 py-3 font-medium">District / Scheme</th>
              <th className="px-5 py-3 font-medium">Amount</th>
              <th className="px-5 py-3 font-medium">Risk</th>
              <th className="px-5 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-slate-800 text-slate-200 hover:bg-slate-800/40">
                <td className="px-5 py-4">
                  <div className="font-medium text-white">{row.id}</div>
                  <div className="mt-1 text-xs text-slate-400">{row.vendor}</div>
                </td>
                <td className="px-5 py-4">
                  <div className="font-medium text-white">{row.title}</div>
                  <div className="mt-1 text-xs text-slate-400">
                    {row.district} · {row.scheme}
                  </div>
                </td>
                <td className="px-5 py-4">{formatCurrency(row.amount)}</td>
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <RiskBadge level={row.riskLevel} />
                    <span className="text-xs text-slate-300">{row.riskScore}</span>
                  </div>
                </td>
                <td className="px-5 py-4">
                  <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">{row.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
