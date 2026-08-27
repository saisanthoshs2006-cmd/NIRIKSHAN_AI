import { Bell, Download, Search } from 'lucide-react'
import { useLocation } from 'react-router-dom'

export function TopHeader() {
  const location = useLocation()

  const pageTitle = (() => {
    if (location.pathname === '/') return 'Command Center Dashboard'
    if (location.pathname.startsWith('/risk-queue')) return 'AI Risk Queue'
    if (location.pathname.startsWith('/investigation')) return 'Work Investigation Detail'
    if (location.pathname.startsWith('/network')) return 'Investigation Network'
    if (location.pathname.startsWith('/copilot')) return 'AI Copilot'
    return 'Command Center Dashboard'
  })()

  return (
    <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/70 backdrop-blur-xl">
      <div className="flex items-center justify-between gap-4 px-4 py-4 md:px-6">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.3em] text-slate-400">National monitoring cell</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-white">{pageTitle}</h2>
        </div>

        <div className="flex items-center gap-3">
          <label className="hidden items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-400 md:flex">
            <Search className="h-4 w-4" />
            <input
              aria-label="Search investigations"
              placeholder="Search work IDs or districts"
              className="w-64 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
            />
          </label>

          <button className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-200 transition hover:border-slate-600 hover:text-white">
            <Download className="h-4 w-4" />
            Export
          </button>

          <button className="relative rounded-xl border border-slate-700 bg-slate-900/80 p-2 text-slate-200 hover:text-white">
            <Bell className="h-4 w-4" />
            <span className="absolute -right-1 -top-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-amber-400" />
          </button>
        </div>
      </div>
    </header>
  )
}
