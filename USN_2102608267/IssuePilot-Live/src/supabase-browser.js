import { createClient } from '@supabase/supabase-js';

const HISTORY_KEY = 'issuepilot-history';
const TABLE = 'issue_analyses';
let supabase = null;
let currentSession = null;
let syncQueue = Promise.resolve();
let suppressHistoryEvent = false;
let lastSyncedUserId = null;

const byId = (id) => document.getElementById(id);

function readLocalHistory() {
  try {
    const value = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(value) ? value.filter((item) => item && typeof item.id === 'string' && item.isDemo !== true) : [];
  } catch {
    return [];
  }
}

function writeLocalHistory(items) {
  suppressHistoryEvent = true;
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
  } finally {
    suppressHistoryEvent = false;
  }
}

function setMessage(text, kind = 'info') {
  const target = byId('ip-cloud-message');
  if (!target) return;
  target.textContent = text;
  target.dataset.kind = kind;
  target.hidden = !text;
}

function setPanelOpen(open) {
  const panel = byId('ip-cloud-panel');
  const trigger = byId('ip-cloud-trigger');
  if (!panel || !trigger) return;
  panel.hidden = !open;
  trigger.setAttribute('aria-expanded', String(open));
  if (open) byId('ip-cloud-email')?.focus();
}

function renderAuthState() {
  const trigger = byId('ip-cloud-trigger');
  const email = byId('ip-cloud-account');
  const form = byId('ip-cloud-login-form');
  const logout = byId('ip-cloud-signout');
  if (!trigger || !email || !form || !logout) return;

  if (currentSession?.user?.email) {
    trigger.textContent = 'History synced';
    trigger.dataset.connected = 'true';
    email.textContent = `Signed in as ${currentSession.user.email}`;
    form.hidden = true;
    logout.hidden = false;
  } else if (supabase) {
    trigger.textContent = 'Sync history';
    trigger.dataset.connected = 'false';
    email.textContent = 'Sign in to sync analysis history across sessions.';
    form.hidden = false;
    logout.hidden = true;
  } else {
    trigger.textContent = 'Local history';
    trigger.dataset.connected = 'false';
    email.textContent = 'Supabase is unavailable. IssuePilot continues using this browser’s local history.';
    form.hidden = true;
    logout.hidden = true;
  }
}

function addAuthPanel() {
  if (byId('ip-cloud-root')) return;
  const root = document.createElement('section');
  root.id = 'ip-cloud-root';
  root.innerHTML = `
    <button id="ip-cloud-trigger" type="button" aria-expanded="false" aria-controls="ip-cloud-panel">Connecting to Supabase…</button>
    <div id="ip-cloud-panel" role="region" aria-label="Supabase history sync" hidden>
      <div class="ip-cloud-panel-head">
        <strong>IssuePilot history</strong>
        <button id="ip-cloud-close" type="button" aria-label="Close">×</button>
      </div>
      <p id="ip-cloud-account"></p>
      <form id="ip-cloud-login-form">
        <label for="ip-cloud-email">Email</label>
        <input id="ip-cloud-email" name="email" type="email" autocomplete="email" required maxlength="254" placeholder="you@example.com" />
        <button class="ip-cloud-primary" type="submit">Send sign-in link</button>
      </form>
      <button id="ip-cloud-signout" type="button" hidden>Sign out</button>
      <p id="ip-cloud-message" role="status" aria-live="polite" hidden></p>
      <small>Your analyses are private to your signed-in account. Your browser history remains available locally.</small>
    </div>`;
  document.body.append(root);
  byId('ip-cloud-trigger').addEventListener('click', () => setPanelOpen(byId('ip-cloud-panel').hidden));
  byId('ip-cloud-close').addEventListener('click', () => setPanelOpen(false));
  byId('ip-cloud-login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!supabase) return;
    const emailInput = byId('ip-cloud-email');
    const email = emailInput.value.trim();
    if (!emailInput.reportValidity() || !email) return;
    const submit = event.currentTarget.querySelector('button[type="submit"]');
    submit.disabled = true;
    setMessage('Sending a secure sign-in link…');
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${location.origin}${location.pathname}${location.hash}` },
      });
      if (error) throw error;
      setMessage('Check your email for the sign-in link.');
    } catch (error) {
      setMessage(error.message || 'Could not send the sign-in link. Try again.', 'error');
    } finally {
      submit.disabled = false;
    }
  });
  byId('ip-cloud-signout').addEventListener('click', async () => {
    if (!supabase) return;
    const button = byId('ip-cloud-signout');
    button.disabled = true;
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      currentSession = null;
      lastSyncedUserId = null;
      setMessage('Signed out. Browser-local history is still available.');
      renderAuthState();
    } catch (error) {
      setMessage(error.message || 'Could not sign out. Try again.', 'error');
    } finally {
      button.disabled = false;
    }
  });
  renderAuthState();
}

function messageForDatabaseError(error) {
  const text = String(error?.message || '');
  if (/Could not find the table|schema cache|issue_analyses/i.test(text)) {
    return 'The database migration is not applied yet. Local history still works.';
  }
  if (/row-level security|permission denied|42501/i.test(text)) {
    return 'Supabase rejected this history operation. Check that the migration and RLS policies are applied.';
  }
  return 'Supabase history sync failed. Your local history is unchanged.';
}

async function fetchRemoteHistory(userId) {
  const { data, error } = await supabase
    .from(TABLE)
    .select('client_id, analysis')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

function toDatabaseRow(item, userId) {
  const clientId = String(item.id || '').trim();
  if (!clientId || clientId.length > 200) return null;
  const parsedDate = Date.parse(item.createdAtISO || '');
  return {
    user_id: userId,
    client_id: clientId,
    title: String(item.title || 'Untitled analysis').slice(0, 500),
    repository_url: typeof item.repository === 'string' ? item.repository.slice(0, 2000) : null,
    issue_url: typeof item.url === 'string' ? item.url.slice(0, 2000) : null,
    analysis: item,
    created_at: Number.isFinite(parsedDate) ? new Date(parsedDate).toISOString() : new Date().toISOString(),
  };
}

async function syncHistoryNow(items, userId) {
  if (!supabase || !userId) return;
  const rows = items.map((item) => toDatabaseRow(item, userId)).filter(Boolean);
  if (rows.length) {
    const { error } = await supabase.from(TABLE).upsert(rows, { onConflict: 'user_id,client_id' });
    if (error) throw error;
  }

  const { data: existing, error: listError } = await supabase
    .from(TABLE)
    .select('client_id')
    .eq('user_id', userId);
  if (listError) throw listError;
  const keep = new Set(rows.map((row) => row.client_id));
  const removed = (existing || []).map((row) => row.client_id).filter((id) => !keep.has(id));
  for (let offset = 0; offset < removed.length; offset += 100) {
    const batch = removed.slice(offset, offset + 100);
    const { error } = await supabase.from(TABLE).delete().eq('user_id', userId).in('client_id', batch);
    if (error) throw error;
  }
}

function queueHistorySync(items) {
  if (!supabase || !currentSession?.user?.id) return;
  const userId = currentSession.user.id;
  const snapshot = Array.isArray(items) ? items.filter((item) => item && item.isDemo !== true) : [];
  syncQueue = syncQueue
    .catch(() => {})
    .then(() => syncHistoryNow(snapshot, userId))
    .then(() => setMessage('History synced with Supabase.'))
    .catch((error) => setMessage(messageForDatabaseError(error), 'error'));
}

async function loadAndMergeHistory(session) {
  if (!session?.user?.id || !supabase) return;
  const userId = session.user.id;
  if (lastSyncedUserId === userId) return;
  lastSyncedUserId = userId;
  try {
    const remoteRows = await fetchRemoteHistory(userId);
    const merged = new Map();
    for (const row of remoteRows) {
      if (row?.analysis && typeof row.analysis.id === 'string') merged.set(row.analysis.id, row.analysis);
    }
    for (const item of readLocalHistory()) merged.set(item.id, item);
    const next = [...merged.values()];
    const current = readLocalHistory();
    const changed = JSON.stringify(current) !== JSON.stringify(next);
    if (changed) writeLocalHistory(next);
    await syncHistoryNow(next, userId);
    setMessage('History synced with Supabase.');
    if (changed && sessionStorage.getItem('issuepilot-cloud-reload-user') !== userId) {
      sessionStorage.setItem('issuepilot-cloud-reload-user', userId);
      location.reload();
      return;
    }
    if (!changed) sessionStorage.removeItem('issuepilot-cloud-reload-user');
  } catch (error) {
    setMessage(messageForDatabaseError(error), 'error');
  }
}

async function loadConfigUrl() {
  const configuredApi = (localStorage.getItem('issuepilot-api') || '').trim().replace(/\/+$/, '');
  return `${configuredApi}/api/supabase-config`;
}

async function initialize() {
  addAuthPanel();
  window.addEventListener('issuepilot:history', (event) => {
    if (!suppressHistoryEvent) queueHistorySync(event.detail);
  });
  try {
    const response = await fetch(await loadConfigUrl(), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    const config = await response.json().catch(() => ({}));
    if (!response.ok || !config.configured || !config.url || !config.publishableKey) {
      setMessage(config.error || 'Configure Supabase URL and publishable key on the API server.', 'error');
      renderAuthState();
      return;
    }
    supabase = createClient(config.url, config.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    currentSession = data.session;
    renderAuthState();
    if (currentSession) void loadAndMergeHistory(currentSession);
    supabase.auth.onAuthStateChange((event, session) => {
      currentSession = session;
      renderAuthState();
      if (event === 'SIGNED_IN' && session) queueMicrotask(() => void loadAndMergeHistory(session));
    });
  } catch (error) {
    setMessage(error.message || 'Supabase is unavailable. Local history remains available.', 'error');
    renderAuthState();
  }
}

void initialize();
