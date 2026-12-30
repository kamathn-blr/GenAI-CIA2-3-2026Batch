import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Send, Sparkles, ShieldCheck } from 'lucide-react';
import Layout from '../components/Layout';
import { api } from '../lib/api';

const QUICK_PROMPTS = [
  'Who owes me money right now?',
  'Which category consumed the most spending?',
  'Explain our current settlement situation.',
  'Summarise my group expenses this month.',
  'What were our biggest expenses?',
  'Suggest ways to reduce our shared expenses.',
];

export default function AssistantPage() {
  const [groups, setGroups] = useState([]);
  const [groupId, setGroupId] = useState('');
  const [status, setStatus] = useState(null);
  const [messages, setMessages] = useState([
    {
      role: 'model',
      content:
        'Hi! I am **SLATE AI**. I read your real expenses and balances to answer questions accurately — never inventing numbers. Ask me about your groups, spending, or who owes whom.',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    Promise.all([api.aiStatus(), api.listGroups()])
      .then(([st, grpRes]) => {
        setStatus(st);
        setGroups(grpRes.groups || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const ask = async (questionText) => {
    const q = (questionText ?? input).trim();
    if (!q || sending) return;
    setInput('');
    const nextHistory = messages.filter((m) => !m.isError).slice(-6);
    setMessages((prev) => [...prev, { role: 'user', content: q }]);
    setSending(true);
    try {
      const res = await api.askAi({
        question: q,
        group_id: groupId ? Number(groupId) : null,
        history: nextHistory.map((h) => ({ role: h.role, content: h.content })),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          content: res.answer,
          meta: `${res.model} · Grounded in ${res.grounded_group_count} group(s)`,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          content: err.message || 'SLATE AI could not complete this request.',
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <Layout
      title="SLATE AI"
      subtitle="Gemini-powered financial insights grounded strictly in verified backend balances."
      actions={
        <select
          className="slate-input w-56 py-2 text-xs font-semibold"
          value={groupId}
          onChange={(e) => setGroupId(e.target.value)}
        >
          <option value="">Scope: All My Groups</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              Group: {g.name}
            </option>
          ))}
        </select>
      }
    >
      {status && !status.configured && (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-bold">Gemini API Key Not Yet Configured</p>
            <p className="mt-0.5 text-xs">
              Add <code className="rounded bg-amber-100 px-1.5 py-0.5 dark:bg-amber-500/20">GEMINI_API_KEY</code>{' '}
              to <code className="rounded bg-amber-100 px-1.5 py-0.5 dark:bg-amber-500/20">backend/.env</code>{' '}
              and restart the backend to enable live Google Gemini responses. The key stays strictly on the server.
            </p>
          </div>
        </div>
      )}

      <div className="slate-card flex h-[calc(100vh-250px)] min-h-[480px] flex-col overflow-hidden">
        {/* Status strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 text-xs dark:border-slate-800">
          <span className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
            <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            {status?.provider || 'Google Gemini API'} · {status?.model || 'gemini-3.5-flash-lite'}
          </span>
          <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="h-4 w-4" /> Backend-only API key · Verified data context
          </span>
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[75%] ${
                  m.role === 'user'
                    ? 'bg-[#111111] text-white dark:bg-[#F4F4F5] dark:text-[#111111]'
                    : m.isError
                    ? 'border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'
                    : 'bg-slate-100 text-slate-800 dark:bg-navy-800 dark:text-slate-100'
                }`}
              >
                <div className="whitespace-pre-wrap">{m.content}</div>
                {m.meta && (
                  <p className="mt-2 border-t border-slate-300/40 pt-1.5 text-[11px] opacity-70">
                    {m.meta}
                  </p>
                )}
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-500 dark:bg-navy-800 dark:text-slate-300">
                Analyzing verified ledger data with Gemini...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Quick prompts */}
        <div className="flex gap-2 overflow-x-auto border-t border-slate-100 px-5 py-2.5 dark:border-slate-800/80">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              onClick={() => ask(q)}
              disabled={sending}
              className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 transition hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-50 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-300"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask();
          }}
          className="flex items-center gap-2.5 border-t border-slate-200 p-4 dark:border-slate-800"
        >
          <input
            className="slate-input flex-1"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about who owes money, category trends, or settlement explanations..."
            disabled={sending}
          />
          <button type="submit" className="btn-primary px-4" disabled={sending || !input.trim()}>
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </Layout>
  );
}
