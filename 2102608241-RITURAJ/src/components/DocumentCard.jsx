import { Calendar, Loader2, Tag } from 'lucide-react'
import { DOC_STATUS_META, DOC_TYPE_META, formatDocDate } from '../lib/documentMeta'

export default function DocumentCard({ document, onSelect }) {
  const meta = DOC_TYPE_META[document.type] || DOC_TYPE_META.note
  const statusMeta = DOC_STATUS_META[document.status] || DOC_STATUS_META.pending
  const Icon = meta.icon
  const tags = Array.isArray(document.tags) ? document.tags : []

  return (
    <button
      type="button"
      onClick={() => onSelect(document)}
      className="group w-full text-left rounded-2xl border border-slate-800 bg-slate-900/70 p-5 hover:border-indigo-500/40 hover:bg-slate-900 transition-all flex flex-col justify-between gap-4 shadow-sm"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.iconClass}`}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
            >
              {statusMeta.spin && <Loader2 className="h-3 w-3 animate-spin" />}
              {statusMeta.label}
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
            >
              {meta.label}
            </span>
          </div>
        </div>

        <h3 className="font-semibold text-slate-100 group-hover:text-indigo-300 transition-colors line-clamp-2">
          {document.title}
        </h3>
      </div>

      <div className="space-y-2.5 pt-2 border-t border-slate-800/70">
        {tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Tag className="h-3 w-3 text-slate-500 shrink-0" />
            {tags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300"
              >
                {tag}
              </span>
            ))}
            {tags.length > 4 && (
              <span className="text-[11px] text-slate-500">+{tags.length - 4}</span>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <Calendar className="h-3.5 w-3.5 text-slate-500" />
          <span>{formatDocDate(document.created_at)}</span>
        </div>
      </div>
    </button>
  )
}
