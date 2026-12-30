import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  Mic,
  MicOff,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { api } from '../lib/api';
import { CURRENCIES, PAYMENT_METHODS } from '../lib/constants';
import { formatCurrency } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useVoiceInput } from '../hooks/useVoiceInput';
import Modal from './Modal';

function memberTag(m) {
  if (!m?.is_placeholder) return '';
  return m.is_guest ? ' (Guest)' : ' (Unregistered)';
}

export default function SettlementModal({
  open,
  onClose,
  onSaved,
  group,
  prefill = null,
  initialQuickText = '',
}) {
  const { user } = useAuth();
  const toast = useToast();
  const members = useMemo(() => group?.members || [], [group?.members]);
  const inputRef = useRef(null);

  const [entryMode, setEntryMode] = useState(prefill ? 'manual' : 'ai');
  const [quickText, setQuickText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [aiParsed, setAiParsed] = useState(false);
  const [aiUsedFallback, setAiUsedFallback] = useState(false);
  const [unmatchedNames, setUnmatchedNames] = useState([]);

  const [fromUserId, setFromUserId] = useState('');
  const [toUserId, setToUserId] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer');
  const [referenceNote, setReferenceNote] = useState('');
  const [markCompleted, setMarkCompleted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !group) return;
    setError('');
    setQuickText('');
    setParsing(false);
    setAiParsed(false);
    setAiUsedFallback(false);
    setUnmatchedNames([]);
    setEntryMode(prefill ? 'manual' : 'ai');
    setFromUserId(String(prefill?.from_user_id || user?.id || members[0]?.user_id || ''));
    const fallbackTo = members.find((m) => String(m.user_id) !== String(prefill?.from_user_id || user?.id || ''))?.user_id;
    setToUserId(String(prefill?.to_user_id || fallbackTo || ''));
    setAmount(prefill?.amount ? String(prefill.amount) : '');
    setCurrency(prefill?.currency || group.default_currency || 'INR');
    setPaymentMethod(prefill?.payment_method || (group.default_currency === 'INR' ? 'UPI' : 'Bank Transfer'));
    setReferenceNote(prefill?.reference_note || prefill?.reason || '');
    setMarkCompleted(true);
    const seeded = (initialQuickText || '').trim();
    let timer;
    if (!prefill && seeded) {
      setQuickText(seeded);
      timer = setTimeout(() => handleParse(seeded), 40);
    } else if (!prefill) {
      timer = setTimeout(() => inputRef.current?.focus(), 60);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, group?.id, prefill, initialQuickText]);

  const examplePrompts = useMemo(() => {
    const other = members.find((m) => m.user_id !== user?.id);
    const otherName = other ? other.full_name.split(' ')[0] : 'Alex';
    return [
      `Paid ${otherName} 200 via UPI`,
      `${otherName} paid me 500 cash`,
      `Settled 1000 with ${otherName}`,
    ];
  }, [members, user?.id]);

  const handleParse = async (overrideText) => {
    const trimmed = (overrideText ?? quickText).trim();
    if (!trimmed) {
      setError('Describe the payment, e.g. "Paid Alex 200 via UPI".');
      return;
    }
    if (!group?.id) return;
    setError('');
    setParsing(true);
    try {
      const res = await api.parseSettlement(group.id, trimmed);
      if (res.from_user_id) setFromUserId(String(res.from_user_id));
      if (res.to_user_id) setToUserId(String(res.to_user_id));
      if (res.amount) setAmount(String(res.amount));
      if (res.currency) setCurrency(res.currency);
      if (res.payment_method) setPaymentMethod(res.payment_method);
      if (res.reference_note) setReferenceNote(res.reference_note);
      setAiUsedFallback(Boolean(res.used_fallback));
      setUnmatchedNames(Array.isArray(res.unmatched_names) ? res.unmatched_names : []);
      setAiParsed(true);

      if (res.unmatched_names?.length) {
        toast.info(
          `Could not match: ${res.unmatched_names.join(', ')}. Select the sender and receiver below.`,
          'Action needed'
        );
      } else {
        toast.success('Parsed! Review and click Record Payment.');
      }
    } catch (err) {
      setError(err.message || 'Could not parse that payment note.');
    } finally {
      setParsing(false);
    }
  };

  const voice = useVoiceInput({
    onResult: (transcript) => {
      setQuickText(transcript);
      handleParse(transcript);
    },
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!fromUserId || !toUserId || fromUserId === toUserId) {
      setError('Please choose two different group members.');
      return;
    }
    if (!amount || Number(amount) <= 0) {
      setError('Please enter a valid positive settlement amount.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.createSettlement(group.id, {
        from_user_id: Number(fromUserId),
        to_user_id: Number(toUserId),
        amount: String(amount).trim(),
        currency,
        payment_method: paymentMethod,
        reference_note: referenceNote.trim() || null,
        mark_completed: markCompleted,
      });
      toast.success(
        markCompleted
          ? 'Payment recorded and marked completed.'
          : 'Pending settlement record created.'
      );
      onSaved?.(created);
      onClose();
    } catch (err) {
      setError(err.message || 'Could not record settlement.');
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit =
    !submitting &&
    Boolean(fromUserId) &&
    Boolean(toUserId) &&
    fromUserId !== toUserId &&
    Number(amount) > 0 &&
    (entryMode === 'manual' || aiParsed);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record Settlement Payment"
      subtitle={`Group: ${group?.name || ''}`}
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Mode toggle */}
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#E5E5E2] bg-[#F2F2EE] p-1 dark:border-[#2A2A2F] dark:bg-[#111113]">
          <button
            type="button"
            onClick={() => setEntryMode('ai')}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
              entryMode === 'ai'
                ? 'bg-[#111111] text-white shadow-sm dark:bg-[#F4F4F5] dark:text-[#111111]'
                : 'text-neutral-600 hover:text-[#111111] dark:text-neutral-400 dark:hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Quick Settle
          </button>
          <button
            type="button"
            onClick={() => setEntryMode('manual')}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
              entryMode === 'manual'
                ? 'bg-[#111111] text-white shadow-sm dark:bg-[#F4F4F5] dark:text-[#111111]'
                : 'text-neutral-600 hover:text-[#111111] dark:text-neutral-400 dark:hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Manual Entry
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* AI QUICK SETTLE VIEW */}
        {entryMode === 'ai' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 dark:border-[#2A2A2F] dark:bg-[#111113]">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#111111] dark:text-white">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  Describe the payment in one line
                </span>
                {voice.supported && (
                  <button
                    type="button"
                    onClick={voice.toggle}
                    title={voice.listening ? 'Stop listening' : 'Speak payment'}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      voice.listening
                        ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300'
                        : 'border-[#DCDCD8] bg-white text-[#111111] hover:bg-[#F2F2EE] dark:border-[#2E2E33] dark:bg-[#1A1A1D] dark:text-[#E4E4E7]'
                    }`}
                  >
                    {voice.listening ? (
                      <MicOff className="h-3 w-3 animate-pulse" />
                    ) : (
                      <Mic className="h-3 w-3" />
                    )}
                    {voice.listening ? 'Listening...' : 'Voice'}
                  </button>
                )}
              </div>
              <textarea
                ref={inputRef}
                rows={2}
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleParse();
                  }
                }}
                placeholder='e.g. "Paid Alex 200 via UPI" or "Sam paid me 500 cash"'
                className="slate-input resize-none text-sm"
              />
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                {!aiParsed ? (
                  <div className="flex flex-wrap gap-1.5">
                    {examplePrompts.map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => {
                          setQuickText(ex);
                          handleParse(ex);
                        }}
                        className="rounded-full border border-[#DFDFDB] bg-white px-2.5 py-1 text-[11px] text-neutral-600 transition hover:border-[#111111] hover:text-[#111111] dark:border-[#2C2C32] dark:bg-[#18181B] dark:text-neutral-400 dark:hover:border-neutral-400 dark:hover:text-white"
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Edit and press{' '}
                    <kbd className="rounded border border-neutral-300 px-1 py-0.5 font-sans text-[10px] dark:border-neutral-600">
                      Enter
                    </kbd>{' '}
                    to re-parse.
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleParse()}
                  disabled={parsing || !quickText.trim()}
                  className={`${aiParsed ? 'btn-secondary' : 'btn-primary'} shrink-0 px-3.5 py-1.5 text-xs`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {parsing ? 'Parsing...' : aiParsed ? 'Re-parse' : 'Parse with AI'}
                </button>
              </div>
            </div>

            {unmatchedNames.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  Could not match <strong>{unmatchedNames.join(', ')}</strong>. Confirm the sender and receiver below before recording.
                </span>
              </div>
            )}

            {aiParsed && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      Parsed Payment
                    </span>
                    {aiUsedFallback && (
                      <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
                        Smart Parser
                      </span>
                    )}
                  </div>
                  {Number(amount) > 0 ? (
                    <p className="tabular-nums text-xl font-bold text-slate-900 dark:text-white">
                      {formatCurrency(amount, currency)}
                    </p>
                  ) : (
                    <input
                      aria-label="Settlement amount"
                      type="text"
                      inputMode="decimal"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="Amount"
                      className="slate-input w-28 py-1 text-right text-sm font-bold tabular-nums"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
                  <select
                    aria-label="Sender"
                    value={fromUserId}
                    onChange={(e) => {
                      setFromUserId(e.target.value);
                      setUnmatchedNames([]);
                    }}
                    className="slate-input py-1.5 text-xs font-semibold"
                  >
                    <option value="">Select sender...</option>
                    {members.map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.full_name}
                        {m.user_id === user?.id ? ' (You)' : ''}
                        {memberTag(m)}
                      </option>
                    ))}
                  </select>
                  <ArrowRight className="mx-auto hidden h-4 w-4 text-emerald-600 sm:block dark:text-emerald-400" />
                  <select
                    aria-label="Receiver"
                    value={toUserId}
                    onChange={(e) => {
                      setToUserId(e.target.value);
                      setUnmatchedNames([]);
                    }}
                    className="slate-input py-1.5 text-xs font-semibold"
                  >
                    <option value="">Select receiver...</option>
                    {members.map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.full_name}
                        {m.user_id === user?.id ? ' (You)' : ''}
                        {memberTag(m)}
                      </option>
                    ))}
                  </select>
                </div>

                {fromUserId && toUserId && fromUserId === toUserId && (
                  <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                    Sender and receiver must be two different group members.
                  </p>
                )}

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <span>via</span>
                    <select
                      aria-label="Payment method"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-[#1A1A1E] dark:text-slate-100"
                    >
                      {PAYMENT_METHODS.map((pm) => (
                        <option key={pm} value={pm}>
                          {pm}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => setEntryMode('manual')}
                    className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Edit details
                  </button>
                </div>
              </div>
            )}

            <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <Info className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              Records payment status only — no real bank or card transfer is initiated.
            </p>
          </div>
        )}

        {/* MANUAL ENTRY VIEW */}
        {entryMode === 'manual' && (
          <>
            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                SLATE records payment statuses and reconciles group balances. It does{' '}
                <strong>not</strong> initiate a real bank or card transfer.
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="slate-label">Sender (Paid By)</label>
                <select
                  className="slate-input"
                  value={fromUserId}
                  onChange={(e) => setFromUserId(e.target.value)}
                  required
                >
                  {members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.full_name}
                      {memberTag(m)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="slate-label">Receiver (Paid To)</label>
                <select
                  className="slate-input"
                  value={toUserId}
                  onChange={(e) => setToUserId(e.target.value)}
                  required
                >
                  {members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.full_name}
                      {memberTag(m)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="slate-label">Amount</label>
                <input
                  className="slate-input tabular-nums"
                  type="text"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  required
                />
              </div>
              <div>
                <label className="slate-label">Currency</label>
                <select
                  className="slate-input"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="slate-label">Payment Method</label>
              <select
                className="slate-input"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="slate-label">Reference / Note (optional)</label>
              <input
                className="slate-input"
                value={referenceNote}
                onChange={(e) => setReferenceNote(e.target.value)}
                placeholder="Transaction reference, bank memo, or note"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3.5 py-2.5 dark:border-slate-700">
              <input
                type="checkbox"
                checked={markCompleted}
                onChange={(e) => setMarkCompleted(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Mark as completed immediately (updates group balances)
              </span>
            </label>
          </>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!canSubmit}>
            {submitting
              ? 'Recording...'
              : markCompleted
              ? 'Record Completed Payment'
              : 'Save Pending Record'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
