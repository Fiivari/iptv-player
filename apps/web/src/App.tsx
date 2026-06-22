import { Routes, Route, Navigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import TopBar from './components/layout/TopBar'
import Sidebar from './components/layout/Sidebar'
import { useUiStore } from './store/uiStore'
import SetupPage from './pages/SetupPage'
import LivePage from './pages/LivePage'
import SettingsPage from './pages/SettingsPage'
import client from './api/client'

function Layout({ children }: { children: React.ReactNode }) {
  const sidebarOpen = useUiStore((s) => s.sidebarOpen)

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      <TopBar />
      <div className="flex flex-1 overflow-hidden">
        {sidebarOpen && <Sidebar />}
        <main className="flex-1 overflow-hidden">{children}</main>
      </div>
    </div>
  )
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const [hasSource, setHasSource] = useState<boolean | null>(null)

  useEffect(() => {
    client
      .get('/sources')
      .then((r) => setHasSource(r.data.length > 0))
      .catch(() => setHasSource(false))
  }, [])

  if (hasSource === null) return null
  if (!hasSource) return <Navigate to="/setup" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <Routes>
      <Route path="/setup" element={<SetupPage />} />
      <Route
        path="/live"
        element={
          <ProtectedRoute>
            <Layout>
              <LivePage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <Layout>
              <SettingsPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/movies"
        element={
          <ProtectedRoute>
            <Layout>
              <div className="flex items-center justify-center h-full text-muted text-sm">
                Movies — coming in Phase 4
              </div>
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/series"
        element={
          <ProtectedRoute>
            <Layout>
              <div className="flex items-center justify-center h-full text-muted text-sm">
                Series — coming in Phase 4
              </div>
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route path="/" element={<Navigate to="/live" replace />} />
      <Route path="*" element={<Navigate to="/live" replace />} />
    </Routes>
  )
}
