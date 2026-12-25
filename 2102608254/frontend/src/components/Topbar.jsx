export default function Topbar({ title, userEmail, onLogout, onMenuClick }) {
  return (
    <header className="sticky top-0 z-30 flex min-h-[76px] items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-6 lg:px-10">
      <div className="flex min-w-0 items-center gap-3">
        <button type="button" aria-label="Open navigation" onClick={onMenuClick} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 lg:hidden">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 6.5h16M4 12h16M4 17.5h16" /></svg>
        </button>
        <div className="min-w-0"><p className="hidden text-[11px] font-medium text-slate-400 sm:block">Insurance workspace</p><h1 className="truncate text-lg font-semibold tracking-tight text-slate-900">{title}</h1></div>
      </div>
      <div className="flex min-w-0 items-center gap-3"><span className="hidden max-w-48 truncate text-xs text-slate-500 sm:block" title={userEmail}>{userEmail}</span><button type="button" onClick={onLogout} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Sign out</button></div>
    </header>
  )
}
