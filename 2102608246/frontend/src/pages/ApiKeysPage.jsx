import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, KeyRound, Plus, Trash2 } from 'lucide-react';
import Layout from '../components/Layout';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusBadge from '../components/StatusBadge';
import { API_BASE_URL, api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDateTime } from '../lib/format';

export default function ApiKeysPage() {
  const { user } = useAuth();
  const toast = useToast();
  const tz = user?.preferences?.timezone || 'UTC';
  const baseHost = API_BASE_URL || 'http://localhost:8000';

  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState(['read', 'write']);
  const [expiresDays, setExpiresDays] = useState('90');
  const [createdSecret, setCreatedSecret] = useState(null);
  const [copied, setCopied] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [snippetLang, setSnippetLang] = useState('curl');
  const [revoking, setRevoking] = useState(null);

  const loadKeys = useCallback(() => {
    setLoading(true);
    api
      .listApiKeys()
      .then((res) => setKeys(res.api_keys || []))
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadKeys();
  }, [loadKeys]);

  const toggleScope = (scope) => {
    setScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (scopes.length === 0) {
      toast.error('Select at least one permission scope.');
      return;
    }
    try {
      const res = await api.createApiKey({
        name: name.trim(),
        scopes,
        expires_in_days: expiresDays ? Number(expiresDays) : null,
      });
      setCreatedSecret(res);
      setName('');
      setShowCreate(false);
      loadKeys();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRevoke = async () => {
    if (!revoking) return;
    try {
      await api.revokeApiKey(revoking.id);
      toast.success(`Revoked API key "${revoking.name}".`);
      setRevoking(null);
      loadKeys();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const copySecret = async () => {
    if (!createdSecret?.secret_key) return;
    try {
      await navigator.clipboard.writeText(createdSecret.secret_key);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy key. Please copy it manually.');
    }
  };

  const snippets = {
    curl: `curl -X GET "${baseHost}/api/groups" \\
  -H "X-API-Key: sl_live_YOUR_API_KEY"`,
    javascript: `const res = await fetch("${baseHost}/api/groups", {
  headers: {
    "X-API-Key": "sl_live_YOUR_API_KEY",
    "Accept": "application/json",
  },
});
const data = await res.json();
console.log(data.groups);`,
    python: `import httpx

resp = httpx.get(
    "${baseHost}/api/groups",
    headers={"X-API-Key": "sl_live_YOUR_API_KEY"},
)
resp.raise_for_status()
print(resp.json()["groups"])`,
  };

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(snippets[snippetLang]);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 1800);
    } catch {
      toast.error('Could not copy snippet. Please copy it manually.');
    }
  };

  return (
    <Layout
      title="API Keys & External Integration"
      subtitle="Generate scoped developer keys to integrate external apps with SLATE's REST API."
      actions={
        <>
          <a
            href={`${baseHost}/docs`}
            target="_blank"
            rel="noreferrer"
            className="btn-secondary"
          >
            Swagger Docs <ExternalLink className="h-4 w-4" />
          </a>
          <button onClick={() => setShowCreate(true)} className="btn-primary">
            <Plus className="h-4 w-4" /> Generate API Key
          </button>
        </>
      }
    >
      <div className="space-y-6">
        {createdSecret && (
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 dark:border-emerald-500/40 dark:bg-emerald-500/10">
            <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
              API Key Created: {createdSecret.name}
            </p>
            <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">
              {createdSecret.notice}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <code className="flex-1 overflow-x-auto rounded-xl bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-900 dark:bg-navy-950 dark:text-emerald-300">
                {createdSecret.secret_key}
              </code>
              <button onClick={copySecret} className="btn-primary shrink-0">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <button
              onClick={() => setCreatedSecret(null)}
              className="mt-3 text-xs font-semibold text-emerald-800 underline dark:text-emerald-300"
            >
              I have saved this key — hide it
            </button>
          </div>
        )}

        <div className="slate-card overflow-hidden">
          {loading ? (
            <div className="h-40 animate-pulse p-5" />
          ) : keys.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <KeyRound className="h-10 w-10 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                No API keys generated yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Keys are securely HMAC-SHA256 hashed on the server and never confused with login tokens.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-navy-950/60">
                  <tr>
                    <th className="px-5 py-3">Name</th>
                    <th className="px-4 py-3">Prefix</th>
                    <th className="px-4 py-3">Scopes</th>
                    <th className="px-4 py-3">Usage</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {keys.map((k) => (
                    <tr key={k.id}>
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-white">{k.name}</p>
                        <p className="text-xs text-slate-400">
                          Created {formatDateTime(k.created_at, tz)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <code className="rounded bg-slate-100 px-2 py-0.5 text-xs dark:bg-navy-800">
                          {k.key_prefix}...
                        </code>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {k.scopes.map((s) => (
                            <span
                              key={s}
                              className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-600 dark:bg-navy-800 dark:text-slate-300"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                        <span className="tabular-nums font-bold">{k.usage_count}</span> call(s)
                        {k.last_used_at && (
                          <span className="block text-slate-400">
                            Last: {formatDateTime(k.last_used_at, tz)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge
                          status={k.is_active ? 'active' : k.is_expired ? 'expired' : 'revoked'}
                        />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {k.is_active && (
                          <button
                            onClick={() => setRevoking(k)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/20"
                            title="Revoke key"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Example snippets */}
        <div className="slate-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Quick Integration Examples</h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Pass your external key in the <code className="font-semibold">X-API-Key</code> header. Never embed
                personal API keys in public client-side code.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {[
                { id: 'curl', label: 'cURL' },
                { id: 'javascript', label: 'JavaScript' },
                { id: 'python', label: 'Python' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSnippetLang(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    snippetLang === tab.id
                      ? 'bg-[#111111] text-white dark:bg-[#F4F4F5] dark:text-[#111111]'
                      : 'bg-[#F2F2EE] text-neutral-600 hover:bg-[#E7E7E2] dark:bg-[#222226] dark:text-neutral-300 dark:hover:bg-[#2C2C31]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              <button
                type="button"
                onClick={copySnippet}
                className="btn-secondary ml-1 px-2.5 py-1 text-xs"
              >
                {copiedSnippet ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedSnippet ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
          <pre className="mt-3 overflow-x-auto rounded-xl bg-navy-950 p-4 text-xs text-emerald-300">
            {snippets[snippetLang]}
          </pre>
        </div>
      </div>

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Generate API Key">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="slate-label">Key Label</label>
            <input
              className="slate-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Accounting Sync Bot"
              required
            />
          </div>
          <div>
            <label className="slate-label">Scopes</label>
            <div className="flex flex-wrap gap-2">
              {['read', 'write', 'ai'].map((sc) => (
                <label
                  key={sc}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold uppercase ${
                    scopes.includes(sc)
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={scopes.includes(sc)}
                    onChange={() => toggleScope(sc)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  {sc}
                </label>
              ))}
            </div>
          </div>
          <div>
            <label className="slate-label">Expiration (Days, optional)</label>
            <input
              type="number"
              min="1"
              max="365"
              className="slate-input"
              value={expiresDays}
              onChange={(e) => setExpiresDays(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Generate Key
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(revoking)}
        onClose={() => setRevoking(null)}
        onConfirm={handleRevoke}
        title="Revoke API key?"
        message={`Applications using "${revoking?.name}" will immediately lose access.`}
        confirmLabel="Revoke Key"
      />
    </Layout>
  );
}
