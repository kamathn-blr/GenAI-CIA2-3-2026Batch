import { FileText, FileUp, Link2 } from 'lucide-react'

export const DOC_TYPE_META = {
  note: {
    label: 'Note',
    icon: FileText,
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25',
    iconClass: 'bg-indigo-500/15 text-indigo-400',
  },
  link: {
    label: 'Link',
    icon: Link2,
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    iconClass: 'bg-sky-500/15 text-sky-400',
  },
  pdf: {
    label: 'PDF',
    icon: FileUp,
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    iconClass: 'bg-amber-500/15 text-amber-400',
  },
}

export const DOC_STATUS_META = {
  pending: {
    label: 'Processing',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    spin: true,
  },
  ready: {
    label: 'Ready',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    spin: false,
  },
  failed: {
    label: 'Failed',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
    spin: false,
  },
}

export function formatDocDate(isoString) {
  if (!isoString) return ''
  return new Date(isoString).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}
