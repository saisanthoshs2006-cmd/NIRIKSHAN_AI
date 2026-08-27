import { Activity, AlertTriangle, Bot, LayoutDashboard, Network, ShieldCheck, Sparkles } from 'lucide-react'
import { NavLink } from 'react-router-dom'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/risk-queue', label: 'Risk Queue', icon: AlertTriangle },
  { to: '/investigation', label: 'Investigation', icon: Activity },
  { to: '/network', label: 'Network Intelligence', icon: Network },
  { to: '/copilot', label: 'AI Copilot', icon: Bot },
]

export function Sidebar() {
  return (
    <aside className="hidden w-72 shrink-0 border-r border-slate-800/80 bg-slate-950/80 backdrop-blur xl:flex xl:flex-col">
      <div className="border-b border-slate-800/80 p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 shadow-inner shadow-cyan-500/20">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.32em] text-slate-400">MPLADS</p>
            <h1 className="text-lg font-semibold tracking-tight text-white">NIRIKSHAN AI</h1>
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-2 p-4">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              [
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                isActive
                  ? 'bg-cyan-500/10 text-cyan-200 ring-1 ring-inset ring-cyan-500/30'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white',
              ].join(' ')
            }
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-slate-800/80 p-4">
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <div className="mb-2 flex items-center gap-2 text-emerald-300">
            <Sparkles className="h-4 w-4" />
            <span className="text-xs font-medium uppercase tracking-[0.2em]">AI Pulse</span>
          </div>
          <div className="text-2xl font-semibold text-white">89%</div>
          <p className="mt-1 text-xs text-slate-400">Signal confidence across active investigations.</p>
        </div>
      </div>
    </aside>
  )
}
