import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Receipt, Search, Users, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/format';

export default function CommandSearch({ open, onClose }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState({ groups: [], expenses: [] });
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults({ groups: [], expenses: [] });
      return;
    }
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !query.trim()) {
      setResults({ groups: [], expenses: [] });
      return;
    }
    const timer = setTimeout(() => {
      setLoading(true);
      api
        .search(query.trim())
        .then((res) => setResults({ groups: res.groups || [], expenses: res.expenses || [] }))
        .catch(() => setResults({ groups: [], expenses: [] }))
        .finally(() => setLoading(false));
    }, 220);
    return () => clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;

  const go = (path) => {
    onClose();
    navigate(path);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-navy-950/60 px-4 pt-20 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-elevated dark:border-slate-800 dark:bg-navy-900">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-5 w-5 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search groups, expenses, categories, or notes..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder-slate-400 focus:outline-none dark:text-white"
          />
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-3">
          {!query.trim() ? (
            <p className="px-3 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Type to search across your SLATE groups and expenses.
            </p>
          ) : loading ? (
            <p className="px-3 py-8 text-center text-sm text-slate-500">Searching...</p>
          ) : results.groups.length === 0 && results.expenses.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No matches found for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <div className="space-y-4">
              {results.groups.length > 0 && (
                <div>
                  <p className="px-2 pb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Groups
                  </p>
                  {results.groups.map((g) => (
                    <button
                      key={g.id}
                      onClick={() => go(`/groups/${g.id}`)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-100 dark:hover:bg-navy-800"
                    >
                      <span className="flex items-center gap-2.5">
                        <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">{g.name}</span>
                      </span>
                      <span className="text-xs text-slate-500">{g.category} · {g.default_currency}</span>
                    </button>
                  ))}
                </div>
              )}
              {results.expenses.length > 0 && (
                <div>
                  <p className="px-2 pb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Expenses
                  </p>
                  {results.expenses.map((e) => (
                    <button
                      key={e.id}
                      onClick={() => go(`/groups/${e.group_id}`)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-100 dark:hover:bg-navy-800"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Receipt className="h-4 w-4 shrink-0 text-slate-500" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {e.title}
                          </span>
                          <span className="block truncate text-xs text-slate-500">
                            {e.group_name} · {e.category}
                          </span>
                        </span>
                      </span>
                      <span className="tabular-nums ml-3 shrink-0 text-sm font-semibold text-slate-800 dark:text-slate-200">
                        {formatCurrency(e.amount, e.currency)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
