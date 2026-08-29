import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AdminRoute } from './components/AdminRoute'
import { ProtectedRoute } from './components/ProtectedRoute'
import { Sidebar } from './components/Sidebar'
import { TopHeader } from './components/TopHeader'
import { AuthProvider } from './context/AuthContext'
import { WorksProvider } from './context/WorksContext'
import { CopilotPage } from './pages/CopilotPage'
import { DashboardPage } from './pages/DashboardPage'
import { InvestigationPage } from './pages/InvestigationPage'
import { LoginPage } from './pages/LoginPage'
import { ManageWorksPage } from './pages/ManageWorksPage'
import { NetworkPage } from './pages/NetworkPage'
import { RiskQueuePage } from './pages/RiskQueuePage'

function AppShell() {
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)

  return (
    <ProtectedRoute>
      <WorksProvider>
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <div className="flex min-h-screen">
            <Sidebar isMobileOpen={isMobileNavOpen} onCloseMobile={() => setIsMobileNavOpen(false)} />
            <div className="flex min-h-screen min-w-0 flex-1 flex-col">
              <TopHeader onOpenMenu={() => setIsMobileNavOpen(true)} />
              <main className="min-w-0 flex-1 p-4 md:p-6 xl:p-8">
                <Routes>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/risk-queue" element={<RiskQueuePage />} />
                  <Route path="/investigation" element={<InvestigationPage />} />
                  <Route path="/investigation/:id" element={<InvestigationPage />} />
                  <Route path="/network" element={<NetworkPage />} />
                  <Route path="/network/:id" element={<NetworkPage />} />
                  <Route path="/copilot" element={<CopilotPage />} />
                  <Route
                    path="/admin/works"
                    element={
                      <AdminRoute>
                        <ManageWorksPage />
                      </AdminRoute>
                    }
                  />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </main>
            </div>
          </div>
        </div>
      </WorksProvider>
    </ProtectedRoute>
  )
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/*" element={<AppShell />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
