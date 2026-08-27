import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Sidebar } from './components/Sidebar'
import { TopHeader } from './components/TopHeader'
import { CopilotPage } from './pages/CopilotPage'
import { DashboardPage } from './pages/DashboardPage'
import { InvestigationPage } from './pages/InvestigationPage'
import { NetworkPage } from './pages/NetworkPage'
import { RiskQueuePage } from './pages/RiskQueuePage'

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-slate-950 text-slate-100">
        <div className="flex min-h-screen">
          <Sidebar />
          <div className="flex min-h-screen flex-1 flex-col">
            <TopHeader />
            <main className="flex-1 p-4 md:p-6 xl:p-8">
              <Routes>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/risk-queue" element={<RiskQueuePage />} />
                <Route path="/investigation" element={<InvestigationPage />} />
                <Route path="/investigation/:id" element={<InvestigationPage />} />
                <Route path="/network" element={<NetworkPage />} />
                <Route path="/copilot" element={<CopilotPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
          </div>
        </div>
      </div>
    </BrowserRouter>
  )
}

export default App
