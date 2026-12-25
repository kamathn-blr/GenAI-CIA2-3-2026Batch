import { useState } from 'react'
import { supabase } from './services/supabase.js'
import { useAuth } from './components/AuthProvider.jsx'
import Sidebar from './components/Sidebar.jsx'
import Topbar from './components/Topbar.jsx'
import { navigationItems } from './components/navigation.js'
import DashboardPage from './pages/DashboardPage.jsx'
import UnavailablePage from './pages/UnavailablePage.jsx'
import UploadPoliciesPage from './pages/UploadPoliciesPage.jsx'
import AuthPage from './pages/AuthPage.jsx'
import ResetPasswordPage from './pages/ResetPasswordPage.jsx'
import PolicyAnalysisPage from './pages/PolicyAnalysisPage.jsx'
import PolicyComparisonPage from './pages/PolicyComparisonPage.jsx'
import AskAIPage from './pages/AskAIPage.jsx'
import ReportsPage from './pages/ReportsPage.jsx'
import HistoryPage from './pages/HistoryPage.jsx'

function App() {
  const { session, user, loading, configured, authFeedback, setAuthFeedback, recoveryStatus } = useAuth()
  const [activePage, setActivePage] = useState('dashboard')
  const [selectedDocumentId, setSelectedDocumentId] = useState('')
  const [historyDiagnostic, setHistoryDiagnostic] = useState(null)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const currentPage = navigationItems.find((item) => item.id === activePage)

  if (!configured) return <AuthPage />
  if (loading) return <main className="grid min-h-screen place-items-center bg-slate-50 text-sm text-slate-500">Checking your session…</main>
  if (recoveryStatus !== 'idle') return <ResetPasswordPage />
  if (!session) return <AuthPage />

  function navigateTo(pageId) {
    setActivePage(pageId)
    setMobileNavOpen(false)
  }

  async function logout() {
    setAuthFeedback('')
    try {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
    } catch {
      setAuthFeedback('We could not sign you out. Please try again.')
    }
  }

  function openHistoryDocument(documentId) {
    setSelectedDocumentId(documentId)
    setHistoryDiagnostic({
      selectedDocumentId: documentId,
      idInLoadedDocumentList: 'Checking…',
      analysisRequestStarted: false,
      requestPath: 'Not started',
      httpResponseStatus: 'Not received',
      apiErrorCode: 'None',
      apiErrorMessage: 'None',
    })
    navigateTo('analysis')
  }

  function updateHistoryDiagnostic(update) {
    setHistoryDiagnostic((current) => current ? { ...current, ...update } : current)
  }

  const showHistoryDiagnostic = historyDiagnostic && ['history', 'analysis'].includes(activePage)

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Sidebar activePage={activePage} isOpen={mobileNavOpen} onNavigate={navigateTo} onClose={() => setMobileNavOpen(false)} />
      <div className="min-h-screen lg:pl-64">
        <Topbar title={currentPage.label} userEmail={user?.email} onLogout={logout} onMenuClick={() => setMobileNavOpen(true)} />
        <main className="mx-auto w-full max-w-[1440px] px-4 py-7 sm:px-6 lg:px-10 lg:py-10">
          {authFeedback && (
            <p role="alert" className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
              {authFeedback}
            </p>
          )}
          {showHistoryDiagnostic && (
            <section aria-labelledby="history-diagnostic-heading" className="mx-auto mb-5 max-w-5xl rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 id="history-diagnostic-heading" className="font-semibold">History → Analysis diagnostics</h2>
                  <p className="mt-1 text-xs text-amber-900/80">Temporary troubleshooting details. No credentials or policy text are shown.</p>
                </div>
                <button type="button" onClick={() => setHistoryDiagnostic(null)} className="rounded-md border border-amber-300 px-2.5 py-1 text-xs font-medium hover:bg-amber-100">Clear</button>
              </div>
              <dl className="mt-3 grid gap-x-5 gap-y-2 sm:grid-cols-2">
                <div className="min-w-0"><dt className="text-xs font-medium text-amber-900/70">Selected document ID</dt><dd className="break-all font-mono text-xs">{historyDiagnostic.selectedDocumentId || 'Missing'}</dd></div>
                <div><dt className="text-xs font-medium text-amber-900/70">ID in loaded document list</dt><dd>{String(historyDiagnostic.idInLoadedDocumentList)}</dd></div>
                <div><dt className="text-xs font-medium text-amber-900/70">Analysis request started</dt><dd>{historyDiagnostic.analysisRequestStarted ? 'Yes' : 'No'}</dd></div>
                <div className="min-w-0"><dt className="text-xs font-medium text-amber-900/70">Request path</dt><dd className="break-all font-mono text-xs">{historyDiagnostic.requestPath}</dd></div>
                <div><dt className="text-xs font-medium text-amber-900/70">HTTP response status</dt><dd>{historyDiagnostic.httpResponseStatus}</dd></div>
                <div><dt className="text-xs font-medium text-amber-900/70">API error code</dt><dd>{historyDiagnostic.apiErrorCode}</dd></div>
                <div className="sm:col-span-2"><dt className="text-xs font-medium text-amber-900/70">API error message</dt><dd className="break-words">{historyDiagnostic.apiErrorMessage}</dd></div>
              </dl>
            </section>
          )}
          {activePage === 'dashboard' ? <DashboardPage onUploadClick={() => navigateTo('upload')} /> : activePage === 'upload' ? <UploadPoliciesPage /> : activePage === 'analysis' ? <PolicyAnalysisPage onUploadClick={() => navigateTo('upload')} initialDocumentId={selectedDocumentId} onDiagnosticUpdate={updateHistoryDiagnostic} /> : activePage === 'comparison' ? <PolicyComparisonPage onUploadClick={() => navigateTo('upload')} /> : activePage === 'assistant' ? <AskAIPage onUploadClick={() => navigateTo('upload')} /> : activePage === 'reports' ? <ReportsPage /> : activePage === 'history' ? <HistoryPage onOpenDocument={openHistoryDocument} /> : <UnavailablePage page={currentPage} />}
        </main>
      </div>
    </div>
  )
}

export default App
