export default function UnavailablePage({ page }) {
  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-7 sm:mb-9">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-blue-600">Workspace</p>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">{page.label}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">This area is part of your insurance workspace.</p>
      </div>
      <section className="flex min-h-[330px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm shadow-slate-200/40">
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" /><path d="M12 10.5v5M12 7.5h.01" />
          </svg>
        </div>
        <h3 className="text-lg font-semibold text-slate-900">{page.label} is not available yet</h3>
        <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">This section needs backend support before it can load or process policy information. No data or actions are available here yet.</p>
      </section>
    </div>
  )
}
