import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, RefreshCw } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Layout from '../components/Layout';
import ChartTooltip from '../components/ChartTooltip';
import EmptyState from '../components/EmptyState';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CHART_COLORS, CURRENCIES } from '../lib/constants';
import { formatCurrency, formatDateTime } from '../lib/format';

export default function AnalyticsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [currency, setCurrency] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Live verified currency converter state
  const [fxAmount, setFxAmount] = useState('100');
  const [fxFrom, setFxFrom] = useState(user?.preferred_currency || 'INR');
  const [fxTo, setFxTo] = useState(user?.preferred_currency === 'USD' ? 'INR' : 'USD');
  const [fxResult, setFxResult] = useState(null);
  const [fxError, setFxError] = useState('');
  const [fxLoading, setFxLoading] = useState(false);

  const [ratesTable, setRatesTable] = useState(null);
  const [ratesError, setRatesError] = useState('');
  const [ratesLoading, setRatesLoading] = useState(false);

  const loadRatesTable = (base = user?.preferred_currency || 'INR', force = false) => {
    setRatesLoading(true);
    setRatesError('');
    api
      .getRates(base, force)
      .then((res) => setRatesTable(res))
      .catch((err) => {
        setRatesTable(null);
        setRatesError(err.message || 'Live rates unavailable.');
      })
      .finally(() => setRatesLoading(false));
  };

  useEffect(() => {
    loadRatesTable(fxFrom, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setLoading(true);
    api
      .getDashboard(currency)
      .then((res) => {
        setData(res);
      })
      .catch((err) => {
        toast.error(err.message || 'Could not load analytics data.');
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currency]);

  const handleConvert = async (e) => {
    e.preventDefault();
    setFxLoading(true);
    setFxError('');
    setFxResult(null);
    try {
      const res = await api.convertCurrency(fxAmount, fxFrom, fxTo);
      setFxResult(res);
    } catch (err) {
      setFxError(err.message || 'Live exchange rate service is unavailable.');
    } finally {
      setFxLoading(false);
    }
  };

  const activeCur = data?.active_currency || user?.preferred_currency || 'INR';
  const tz = user?.preferences?.timezone || 'UTC';

  return (
    <Layout
      title="Analytics & Currency Tools"
      subtitle="Spending insights, category & member trends, and verified live exchange-rate lookup."
      actions={
        data?.available_currencies?.length > 1 && (
          <select
            value={activeCur}
            onChange={(e) => setCurrency(e.target.value)}
            className="slate-input w-28 py-2 text-xs font-semibold"
          >
            {data.available_currencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )
      }
    >
      {/* Live Currency Converter */}
      <div className="slate-card mb-6 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <ArrowRightLeft className="h-4 w-4 text-emerald-600" /> Live Exchange-Rate Converter
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Powered strictly by live provider rates with timestamp. Never invents fallback rates.
            </p>
          </div>
        </div>
        <form onSubmit={handleConvert} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            className="slate-input tabular-nums"
            value={fxAmount}
            onChange={(e) => setFxAmount(e.target.value)}
            placeholder="Amount"
            required
          />
          <select
            className="slate-input"
            value={fxFrom}
            onChange={(e) => {
              const next = e.target.value;
              setFxFrom(next);
              loadRatesTable(next, false);
            }}
          >
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                From: {c.code} ({c.symbol})
              </option>
            ))}
          </select>
          <select className="slate-input" value={fxTo} onChange={(e) => setFxTo(e.target.value)}>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                To: {c.code} ({c.symbol})
              </option>
            ))}
          </select>
          <button type="submit" className="btn-navy" disabled={fxLoading}>
            <RefreshCw className={`h-4 w-4 ${fxLoading ? 'animate-spin' : ''}`} />
            {fxLoading ? 'Fetching...' : 'Convert'}
          </button>
        </form>
        {fxError && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            {fxError}
          </p>
        )}
        {fxResult && (
          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm dark:border-emerald-500/30 dark:bg-emerald-500/10">
            <span className="tabular-nums font-bold text-emerald-900 dark:text-emerald-200">
              {formatCurrency(fxResult.original_amount, fxResult.from_currency)} ={' '}
              {formatCurrency(fxResult.converted_amount, fxResult.to_currency)}
            </span>
            <span className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
              Rate {Number(fxResult.rate).toFixed(6)} · Source: {fxResult.provider} ·{' '}
              {formatDateTime(fxResult.fetched_at, tz)}
            </span>
          </div>
        )}

        {/* Compact live rates reference */}
        <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Live Reference Rates (Base: {ratesTable?.base || fxFrom})
              {ratesTable && (
                <span className="ml-2 font-normal normal-case text-slate-400">
                  {ratesTable.provider} · {ratesTable.cached ? 'Cached' : 'Live'} ·{' '}
                  {formatDateTime(ratesTable.fetched_at, tz)}
                </span>
              )}
            </p>
            <button
              type="button"
              onClick={() => loadRatesTable(fxFrom, true)}
              disabled={ratesLoading}
              className="btn-secondary px-2.5 py-1 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${ratesLoading ? 'animate-spin' : ''}`} />
              Refresh Rates
            </button>
          </div>
          {ratesError ? (
            <p className="text-xs text-amber-700 dark:text-amber-300">{ratesError}</p>
          ) : ratesTable?.rates ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {['INR', 'USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'SGD', 'AED']
                .filter((code) => ratesTable.rates[code] !== undefined)
                .map((code) => (
                  <div
                    key={code}
                    className="rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-navy-950"
                  >
                    <span className="font-bold text-slate-700 dark:text-slate-200">{code}</span>
                    <span className="tabular-nums ml-1.5 text-slate-500 dark:text-slate-400">
                      {Number(ratesTable.rates[code]).toFixed(code === 'JPY' ? 2 : 4)}
                    </span>
                  </div>
                ))}
            </div>
          ) : null}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="slate-card h-72 animate-pulse" />
          ))}
        </div>
      ) : !data?.monthly_summary?.length ? (
        <EmptyState
          title="No analytics data yet"
          description={`Add expenses in ${activeCur} to visualize monthly trends, category shares, group totals, and settlement history.`}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="slate-card p-5">
            <h3 className="mb-4 text-base font-bold text-slate-900 dark:text-white">
              Monthly Spending Trend ({activeCur})
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.monthly_summary}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip content={<ChartTooltip currency={activeCur} />} />
                  <Line type="monotone" dataKey="amount" name="Spent" stroke="#6366F1" strokeWidth={2.2} dot={{ r: 3.5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="slate-card p-5">
            <h3 className="mb-4 text-base font-bold text-slate-900 dark:text-white">
              Category Breakdown ({activeCur})
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.spending_by_category}
                    dataKey="amount"
                    nameKey="category"
                    innerRadius={52}
                    outerRadius={90}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {data.spending_by_category.map((_e, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip currency={activeCur} />} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="slate-card p-5">
            <h3 className="mb-4 text-base font-bold text-slate-900 dark:text-white">
              Spending by Group ({activeCur})
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.group_overview} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis type="number" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis dataKey="group_name" type="category" width={120} tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip cursor={{ fill: 'rgba(113,113,122,0.10)' }} content={<ChartTooltip currency={activeCur} />} />
                  <Bar dataKey="amount" name="Total" fill="#0EA5E9" radius={[0, 4, 4, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="slate-card p-5">
            <h3 className="mb-4 text-base font-bold text-slate-900 dark:text-white">
              Paid by Member ({activeCur})
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.member_spending}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip cursor={{ fill: 'rgba(113,113,122,0.10)' }} content={<ChartTooltip currency={activeCur} />} />
                  <Bar dataKey="amount" name="Paid" fill="#6366F1" radius={[4, 4, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {data?.settlement_trends?.length > 0 && (
            <div className="slate-card p-5 lg:col-span-2">
              <h3 className="mb-4 text-base font-bold text-slate-900 dark:text-white">
                Settlement Trends ({activeCur})
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.settlement_trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                    <Tooltip cursor={{ fill: 'rgba(113,113,122,0.10)' }} content={<ChartTooltip currency={activeCur} />} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="completed" name="Completed" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="pending" name="Pending" fill="#F59E0B" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}
    </Layout>
  );
}
