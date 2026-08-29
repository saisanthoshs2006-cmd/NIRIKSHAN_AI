import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { apiFetch } from '../lib/api'
import type { MpladsWork } from '../data/mockData'

interface WorksContextValue {
  works: MpladsWork[]
  isLoading: boolean
  error: string | null
  refetch: () => void
}

const WorksContext = createContext<WorksContextValue | undefined>(undefined)

// Fetched once per session (not per page) — the works payload is several
// megabytes at real MPLADS-portal scale, and every page uses the same data,
// so re-fetching on each navigation would mean a multi-hundred-ms stall on
// every click for no reason.
export function WorksProvider({ children }: { children: ReactNode }) {
  const [works, setWorks] = useState<MpladsWork[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  const refetch = useCallback(() => setReloadToken((token) => token + 1), [])

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError(null)

    apiFetch<{ works: MpladsWork[] }>('/works')
      .then((payload) => {
        if (!cancelled) setWorks(payload.works)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load works.')
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadToken])

  return <WorksContext.Provider value={{ works, isLoading, error, refetch }}>{children}</WorksContext.Provider>
}

export function useWorks() {
  const context = useContext(WorksContext)
  if (!context) throw new Error('useWorks must be used within WorksProvider')
  return context
}
