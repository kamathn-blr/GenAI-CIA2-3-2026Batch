import { CURRENCIES } from './constants';

const CURRENCY_MAP = Object.fromEntries(CURRENCIES.map((c) => [c.code, c]));

export function getCurrencyMinorUnits(code) {
  return CURRENCY_MAP[(code || 'INR').toUpperCase()]?.minorUnits ?? 2;
}

export function getCurrencySymbol(code) {
  return CURRENCY_MAP[(code || 'INR').toUpperCase()]?.symbol ?? code;
}

export function formatCurrency(amount, currency = 'INR', options = {}) {
  const code = (currency || 'INR').toUpperCase();
  const minorUnits = getCurrencyMinorUnits(code);
  const num = typeof amount === 'string' ? Number(amount) : Number(amount ?? 0);
  if (!Number.isFinite(num)) return `${code} 0`;

  const locale = options.locale || (code === 'INR' ? 'en-IN' : undefined);
  const formatted = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: code,
    minimumFractionDigits: options.compact ? 0 : minorUnits,
    maximumFractionDigits: minorUnits,
  }).format(num);

  return options.showCode ? `${formatted} ${code}` : formatted;
}

export function formatDate(isoString, timezone = 'UTC', style = 'medium') {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  if (style === 'iso') return d.toISOString().slice(0, 10);
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: style === 'long' ? 'long' : style === 'short' ? 'short' : 'medium',
      timeZone: timezone || 'UTC',
    }).format(d);
  } catch {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(d);
  }
}

export function formatDateTime(isoString, timezone = 'UTC') {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timezone || 'UTC',
    }).format(d);
  } catch {
    return d.toLocaleString();
  }
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  const diffSec = Math.round((d.getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  if (abs < 60) return rtf.format(diffSec, 'second');
  const min = Math.round(diffSec / 60);
  if (Math.abs(min) < 60) return rtf.format(min, 'minute');
  const hr = Math.round(min / 60);
  if (Math.abs(hr) < 24) return rtf.format(hr, 'hour');
  const day = Math.round(hr / 24);
  if (Math.abs(day) < 30) return rtf.format(day, 'day');
  return formatDate(isoString);
}

export function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function downloadCsv(filename, headers, rows) {
  const escape = (val) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
