import { Bell, Download, LogOut, Menu, Search } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

interface TopHeaderProps {
  onOpenMenu: () => void
}

export function TopHeader({ onOpenMenu }: TopHeaderProps) {
  const location = useLocation()
  const { user, logout } = useAuth()

  const pageTitle = (() => {
    if (location.pathname === '/') return 'Command Center Dashboard'
    if (location.pathname.startsWith('/risk-queue')) return 'AI Risk Queue'
    if (location.pathname.startsWith('/investigation')) return 'Work Investigation Detail'
    if (location.pathname.startsWith('/network')) return 'Investigation Network'
    if (location.pathname.startsWith('/copilot')) return 'AI Copilot'
    return 'Command Center Dashboard'
  })()

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur-xl">
      <div className="flex items-center justify-between gap-4 px-4 py-4 md:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMenu}
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:text-slate-900 xl:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.3em] text-slate-500">National monitoring cell</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">{pageTitle}</h2>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500 md:flex">
            <Search className="h-4 w-4" />
            <input
              aria-label="Search investigations"
              placeholder="Search work IDs or districts"
              className="w-64 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
          </label>

          <button className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 transition hover:border-slate-300 hover:text-slate-900">
            <Download className="h-4 w-4" />
            Export
          </button>

          <button className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:text-slate-900">
            <Bell className="h-4 w-4" />
            <span className="absolute -right-1 -top-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-amber-400" />
          </button>

          {user && (
            <div className="hidden items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 md:flex">
              <div className="text-right">
                <p className="text-xs font-medium text-slate-900">{user.name}</p>
                <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">{user.role}</p>
              </div>
              <button
                type="button"
                onClick={logout}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:border-red-300 hover:text-red-600"
                title="Log out"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
