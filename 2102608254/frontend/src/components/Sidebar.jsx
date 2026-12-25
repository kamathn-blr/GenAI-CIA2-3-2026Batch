import { navigationItems } from './navigation.js'
import Icon from './Icon.jsx'

function BrandMark() {
  return (
    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-200">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3 19 6v5.5c0 4.2-2.8 7.5-7 9.5-4.2-2-7-5.3-7-9.5V6l7-3Z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    </div>
  )
}

export default function Sidebar({ activePage, isOpen, onNavigate, onClose }) {
  return (
    <>
      {isOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
        />
      )}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0 ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-[76px] items-center gap-3 border-b border-slate-100 px-6">
          <BrandMark />
          <div>
            <p className="text-[15px] font-semibold tracking-tight text-slate-900">PolicyDesk</p>
            <p className="mt-0.5 text-[11px] font-medium text-slate-500">Insurance workspace</p>
          </div>
        </div>
        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-5">
          {['Workspace', 'Manage'].map((group) => (
            <div key={group} className={group === 'Manage' ? 'mt-7' : ''}>
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.13em] text-slate-400">{group}</p>
              <ul className="space-y-1">
                {navigationItems.filter((item) => item.group === group).map((item) => {
                  const isActive = activePage === item.id
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onNavigate(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium transition-colors ${isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}
                      >
                        <Icon name={item.icon} className={`h-[18px] w-[18px] shrink-0 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
                        <span>{item.label}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-slate-100 px-5 py-4">
          <p className="text-xs font-medium text-slate-700">Policy workspace</p>
          <p className="mt-1 text-[11px] leading-4 text-slate-500">Your policy overview will appear here once documents are available.</p>
        </div>
      </aside>
    </>
  )
}

