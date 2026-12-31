"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Ban,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { API_SCOPES, SCOPE_DESCRIPTIONS, type ApiScope } from "@/lib/validation/schemas";

interface ApiKeyRow {
  id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  rate_limit_per_min: number;
  is_active: boolean;
  expires_at: string | null;
  last_used_at: string | null;
  created_at: string;
  recent_requests: number;
}

interface UsageLogRow {
  api_key_id: string;
  status_code: number;
  endpoint: string;
  method: string;
  created_at: string;
}

interface SystemConfig {
  geminiConfigured: boolean;
  geminiModel: string;
  supabaseConfigured: boolean;
  adminAuthConfigured: boolean;
}

export default function ApiKeysPage() {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [config, setConfig] = useState<SystemConfig | null>(null);

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [logs, setLogs] = useState<UsageLogRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Create key form
  const [keyName, setKeyName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<ApiScope[]>([
    "profile:create",
    "datasets:read",
    "reports:export",
  ]);
  const [rateLimit, setRateLimit] = useState(20);
  const [creating, setCreating] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadKeys = useCallback(async () => {
    setError(null);
    const res = await fetch("/api/internal/api-keys");
    const json = await res.json();
    if (!res.ok) {
      setError(json.message || "Could not load API keys.");
      return;
    }
    setKeys(json.keys ?? []);
    setLogs(json.recentLogs ?? []);
  }, []);

  const checkStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/internal/auth/status");
      const json = await res.json();
      setAuthenticated(Boolean(json.authenticated));
      setConfig(json.config ?? null);
      if (json.authenticated && json.config?.supabaseConfigured) {
        await loadKeys();
      }
    } finally {
      setLoading(false);
    }
  }, [loadKeys]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/internal/auth/status");
        const json = await res.json();
        if (!active) return;
        setAuthenticated(Boolean(json.authenticated));
        setConfig(json.config ?? null);
        if (json.authenticated && json.config?.supabaseConfigured) {
          const kRes = await fetch("/api/internal/api-keys");
          const kJson = await kRes.json();
          if (!active) return;
          if (!kRes.ok) {
            setError(kJson.message || "Could not load API keys.");
          } else {
            setKeys(kJson.keys ?? []);
            setLogs(kJson.recentLogs ?? []);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setLoggingIn(true);
    try {
      const res = await fetch("/api/internal/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAuthError(json.message || "Login failed.");
        return;
      }
      setPassword("");
      setAuthenticated(true);
      await checkStatus();
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/internal/auth/logout", { method: "POST" });
    setAuthenticated(false);
    setKeys([]);
    setLogs([]);
    setNewlyCreatedKey(null);
  };

  const toggleScope = (scope: ApiScope) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNewlyCreatedKey(null);
    setCreating(true);
    try {
      const res = await fetch("/api/internal/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: keyName,
          scopes: selectedScopes,
          rateLimitPerMin: rateLimit,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || "Could not create API key.");
        return;
      }
      setNewlyCreatedKey(json.apiKey);
      setKeyName("");
      await loadKeys();
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (key: ApiKeyRow) => {
    const res = await fetch(`/api/internal/api-keys/${key.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !key.is_active }),
    });
    if (res.ok) {
      await loadKeys();
    }
  };

  const handleDeleteKey = async (key: ApiKeyRow) => {
    if (!confirm(`Permanently delete API key "${key.name}" and its logs?`)) {
      return;
    }
    const res = await fetch(`/api/internal/api-keys/${key.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadKeys();
    }
  };

  const copyNewKey = async () => {
    if (!newlyCreatedKey) return;
    await navigator.clipboard.writeText(newlyCreatedKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Checking authentication status...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            API Key Management
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Create, scope, monitor, and revoke keys for the external{" "}
            <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">
              /api/v1/*
            </code>{" "}
            endpoints. Only SHA-256 hashes are stored in Postgres.
          </p>
        </div>
        {authenticated && (
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        )}
      </div>

      {/* Environment readiness strip */}
      {config && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 flex items-center justify-between">
            <span className="text-slate-600">Gemini API</span>
            <span
              className={`font-semibold ${
                config.geminiConfigured ? "text-emerald-700" : "text-amber-700"
              }`}
            >
              {config.geminiConfigured ? `Ready (${config.geminiModel})` : "Not set"}
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 flex items-center justify-between">
            <span className="text-slate-600">Supabase Postgres</span>
            <span
              className={`font-semibold ${
                config.supabaseConfigured ? "text-emerald-700" : "text-amber-700"
              }`}
            >
              {config.supabaseConfigured ? "Connected" : "Not set"}
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 flex items-center justify-between">
            <span className="text-slate-600">Admin Auth Env</span>
            <span
              className={`font-semibold ${
                config.adminAuthConfigured ? "text-emerald-700" : "text-amber-700"
              }`}
            >
              {config.adminAuthConfigured ? "Configured" : "Not set"}
            </span>
          </div>
        </div>
      )}

      {!authenticated ? (
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-semibold text-slate-900">Admin Sign In</h2>
              <p className="text-xs text-slate-500">
                Protected so visitors cannot create or revoke your API keys
              </p>
            </div>
          </div>

          {!config?.adminAuthConfigured && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Set <code className="font-mono">ADMIN_PASSWORD</code> and{" "}
              <code className="font-mono">SESSION_SECRET</code> in{" "}
              <code className="font-mono">.env.local</code> (or Vercel env vars) and
              restart the server to sign in here.
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Admin Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter ADMIN_PASSWORD"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-10 text-sm focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-cyan-300 hover:bg-white/10 hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            {authError && (
              <p className="text-xs text-red-600">{authError}</p>
            )}
            <button
              type="submit"
              disabled={loggingIn}
              className="w-full rounded-lg bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {loggingIn ? "Signing in..." : "Unlock API Keys"}
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* One-time created key banner */}
          {newlyCreatedKey && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                <ShieldCheck className="h-4 w-4" />
                Copy your new API key now — it will never be shown again!
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-lg bg-white border border-emerald-200 px-3 py-2 text-xs sm:text-sm font-mono text-slate-900 break-all">
                  {newlyCreatedKey}
                </code>
                <button
                  type="button"
                  onClick={copyNewKey}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-800 shrink-0"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          )}

          {/* Create Key Form */}
          <form
            onSubmit={handleCreateKey}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
              <Plus className="h-4 w-4 text-indigo-600" />
              Generate New Scoped API Key
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Key Label
                </label>
                <input
                  type="text"
                  required
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  placeholder="e.g. Faculty Demo Key"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Rate limit (req / min)
                </label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={rateLimit}
                  onChange={(e) => setRateLimit(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-700 mb-2">
                Authorization Scopes (select permissions)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {API_SCOPES.map((scope) => (
                  <label
                    key={scope}
                    className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs cursor-pointer transition ${
                      selectedScopes.includes(scope)
                        ? "border-indigo-400 bg-indigo-50/60"
                        : "border-slate-200 bg-slate-50/50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedScopes.includes(scope)}
                      onChange={() => toggleScope(scope)}
                      className="mt-0.5 rounded border-slate-300 text-indigo-600"
                    />
                    <div>
                      <div className="font-mono font-semibold text-slate-900">
                        {scope}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {SCOPE_DESCRIPTIONS[scope]}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={creating || selectedScopes.length === 0 || !config?.supabaseConfigured}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4" />
              {creating ? "Generating..." : "Create API Key"}
            </button>
          </form>

          {/* Existing Keys Table */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3.5 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Active &amp; Revoked Keys ({keys.length})
              </h3>
              <button
                type="button"
                onClick={loadKeys}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-indigo-600"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>
            {keys.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No API keys created yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-500 uppercase">
                      <th className="px-4 py-2.5">Name / Prefix</th>
                      <th className="px-4 py-2.5">Scopes</th>
                      <th className="px-4 py-2.5">Limit / Usage</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {keys.map((k) => (
                      <tr key={k.id}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {k.name}
                          </div>
                          <div className="font-mono text-slate-500">
                            {k.key_prefix}…
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {k.scopes.map((s) => (
                              <span
                                key={s}
                                className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {k.recent_requests} reqs • {k.rate_limit_per_min}/min
                          <div className="text-[11px] text-slate-400">
                            Last used:{" "}
                            {k.last_used_at
                              ? new Date(k.last_used_at).toLocaleString()
                              : "Never"}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              k.is_active
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {k.is_active ? "Active" : "Revoked"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleActive(k)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Ban className="h-3 w-3" />
                            {k.is_active ? "Revoke" : "Restore"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteKey(k)}
                            className="inline-flex items-center rounded border border-slate-200 bg-white p-1 text-slate-500 hover:border-red-200 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent audit logs */}
          {logs.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-3 bg-slate-50">
                <h3 className="text-sm font-semibold text-slate-900">
                  Recent External API Logs
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((l, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-2 font-semibold text-slate-700">
                          {l.method}
                        </td>
                        <td className="px-4 py-2 text-slate-600">{l.endpoint}</td>
                        <td
                          className={`px-4 py-2 font-semibold ${
                            l.status_code >= 400
                              ? "text-rose-600"
                              : "text-emerald-700"
                          }`}
                        >
                          HTTP {l.status_code}
                        </td>
                        <td className="px-4 py-2 text-slate-400 text-right">
                          {new Date(l.created_at).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
