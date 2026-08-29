import { Activity, AlertTriangle, Bot, LayoutDashboard, LogOut, Network, Settings, ShieldCheck, Sparkles, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useWorks } from '../hooks/useWorks'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/risk-queue', label: 'Risk Queue', icon: AlertTriangle },
  { to: '/investigation', label: 'Investigation', icon: Activity },
  { to: '/network', label: 'Network Intelligence', icon: Network },
  { to: '/copilot', label: 'AI Copilot', icon: Bot },
]

const adminNavItems = [{ to: '/admin/works', label: 'Manage Works', icon: Settings }]

interface SidebarProps {
  isMobileOpen: boolean
  onCloseMobile: () => void
}

export function Sidebar({ isMobileOpen, onCloseMobile }: SidebarProps) {
  const { user, logout } = useAuth()
  const { works } = useWorks()
  const items = user?.role === 'admin' ? [...navItems, ...adminNavItems] : navItems
  const flaggedCount = works.filter((work) => work.riskLevel === 'High' || work.riskLevel === 'Critical').length

  const content = (
    <>
      <div className="flex items-center justify-between border-b border-slate-200 p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.32em] text-slate-500">MPLADS</p>
            <h1 className="text-lg font-semibold tracking-tight text-slate-900">NIRIKSHAN AI</h1>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 xl:hidden"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-2 p-4">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={onCloseMobile}
            className={({ isActive }) =>
              [
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                isActive
                  ? 'bg-cyan-50 text-cyan-700 ring-1 ring-inset ring-cyan-200'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
              ].join(' ')
            }
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-slate-200 p-4">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
          <div className="mb-2 flex items-center gap-2 text-emerald-700">
            <Sparkles className="h-4 w-4" />
            <span className="text-xs font-medium uppercase tracking-[0.2em]">AI Pulse</span>
          </div>
          <div className="text-2xl font-semibold text-slate-900">{works.length.toLocaleString('en-IN')}</div>
          <p className="mt-1 text-xs text-slate-500">
            Works monitored{flaggedCount > 0 ? ` · ${flaggedCount.toLocaleString('en-IN')} flagged for review` : ''}.
          </p>
        </div>

        {user && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2">
            <div>
              <p className="text-xs font-medium text-slate-900">{user.name}</p>
              <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">{user.role}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:border-red-300 hover:text-red-600"
              title="Log out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </>
  )

  return (
    <>
      {/* Persistent desktop sidebar */}
      <aside className="hidden w-72 shrink-0 border-r border-slate-200 bg-white xl:flex xl:flex-col">
        {content}
      </aside>

      {/* Mobile off-canvas drawer */}
      <div className={`fixed inset-0 z-40 xl:hidden ${isMobileOpen ? '' : 'pointer-events-none'}`}>
        <div
          className={`absolute inset-0 bg-slate-900/40 transition-opacity ${isMobileOpen ? 'opacity-100' : 'opacity-0'}`}
          onClick={onCloseMobile}
          aria-hidden="true"
        />
        <aside
          className={`absolute inset-y-0 left-0 flex w-72 flex-col overflow-y-auto bg-white shadow-xl transition-transform duration-200 ${
            isMobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {content}
        </aside>
      </div>
    </>
  )
}
