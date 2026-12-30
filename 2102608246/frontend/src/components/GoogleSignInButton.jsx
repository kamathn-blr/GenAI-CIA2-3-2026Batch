import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';

const OAUTH_STATE_KEY = 'slate_google_oauth_state';
const OAUTH_PREFS_KEY = 'slate_google_oauth_prefs';
const OAUTH_REDIRECT_KEY = 'slate_google_oauth_redirect';
const CACHED_CLIENT_ID_KEY = 'slate_google_client_id';

function safeRelativePath(path) {
  if (typeof path !== 'string') return '';
  const trimmed = path.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '';
  return trimmed;
}

function readCachedClientId() {
  try {
    return localStorage.getItem(CACHED_CLIENT_ID_KEY) || '';
  } catch {
    return '';
  }
}

function writeCachedClientId(id) {
  try {
    if (id) localStorage.setItem(CACHED_CLIENT_ID_KEY, id);
    else localStorage.removeItem(CACHED_CLIENT_ID_KEY);
  } catch {
    // ignore storage errors
  }
}

function GoogleIcon() {
  return (
    <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

export function consumeGoogleRedirectHash() {
  const rawHash = window.location.hash || '';
  if (!rawHash.includes('access_token=') && !rawHash.includes('error=')) {
    return null;
  }

  const params = new URLSearchParams(rawHash.replace(/^#/, ''));
  const accessToken = params.get('access_token');
  const error = params.get('error');
  const returnedState = params.get('state');

  // Remove sensitive token fragment from URL bar immediately
  window.history.replaceState(null, '', window.location.pathname + window.location.search);

  const expectedState = sessionStorage.getItem(OAUTH_STATE_KEY);
  const rawPrefs = sessionStorage.getItem(OAUTH_PREFS_KEY);
  const savedRedirect = safeRelativePath(sessionStorage.getItem(OAUTH_REDIRECT_KEY));
  sessionStorage.removeItem(OAUTH_STATE_KEY);
  sessionStorage.removeItem(OAUTH_PREFS_KEY);
  sessionStorage.removeItem(OAUTH_REDIRECT_KEY);

  let prefs = {};
  if (rawPrefs) {
    try {
      prefs = JSON.parse(rawPrefs);
    } catch {
      prefs = {};
    }
  }

  if (error) {
    if (error === 'access_denied') {
      return {
        error:
          'Google Sign-In was cancelled or blocked for this account. If this app is in Google Testing mode, ensure your email is added as a test user.',
      };
    }
    return { error: `Google Sign-In was cancelled or failed (${error}).` };
  }
  if (!accessToken) {
    return { error: 'Google Sign-In did not return an access token.' };
  }
  if (!expectedState || returnedState !== expectedState) {
    return { error: 'Google Sign-In session check failed (invalid state). Please try again.' };
  }

  return { access_token: accessToken, ...(savedRedirect ? { redirectTo: savedRedirect } : {}), ...prefs };
}

export default function GoogleSignInButton({
  onError,
  label = 'Continue with Google',
  signupPrefs = null,
  redirectTo = '',
}) {
  const initialClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || readCachedClientId();
  const [clientId, setClientId] = useState(initialClientId);
  const [configured, setConfigured] = useState(Boolean(initialClientId));
  const [loaded, setLoaded] = useState(Boolean(initialClientId));
  const [slowLoad, setSlowLoad] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    if (loaded || configured) {
      setSlowLoad(false);
      return undefined;
    }
    const timer = setTimeout(() => setSlowLoad(true), 4000);
    return () => clearTimeout(timer);
  }, [loaded, configured]);

  useEffect(() => {
    let active = true;
    let retryTimer = null;

    const fetchProviders = (attempt = 0) => {
      api
        .getAuthProviders()
        .then((res) => {
          if (!active) return;
          if (res?.google_enabled === false) {
            writeCachedClientId('');
            setClientId('');
            setConfigured(false);
            setLoaded(true);
            return;
          }
          const id = res?.google_client_id || import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
          if (id) writeCachedClientId(id);
          setClientId(id);
          setConfigured(Boolean(id));
          setLoaded(true);
        })
        .catch(() => {
          if (!active) return;
          if (attempt < 2) {
            retryTimer = setTimeout(() => fetchProviders(attempt + 1), 2500);
            return;
          }
          // Keep any cached/env client ID visible if the backend is temporarily waking up
          const fallback = import.meta.env.VITE_GOOGLE_CLIENT_ID || readCachedClientId();
          setClientId(fallback);
          setConfigured(Boolean(fallback));
          setLoaded(true);
        });
    };

    fetchProviders(0);
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, []);

  // Full-page OAuth 2.0 redirect — NEVER blocked by popup blockers, ad blockers, or mobile browsers!
  const handleClick = () => {
    if (!clientId || redirecting) return;
    setRedirecting(true);
    try {
      const state =
        window.crypto?.randomUUID?.() ||
        `${Date.now()}_${Math.random().toString(36).slice(2)}`;
      sessionStorage.setItem(OAUTH_STATE_KEY, state);
      const safeTarget = safeRelativePath(redirectTo);
      if (safeTarget) {
        sessionStorage.setItem(OAUTH_REDIRECT_KEY, safeTarget);
      } else {
        sessionStorage.removeItem(OAUTH_REDIRECT_KEY);
      }
      if (signupPrefs) {
        sessionStorage.setItem(OAUTH_PREFS_KEY, JSON.stringify(signupPrefs));
      } else {
        sessionStorage.removeItem(OAUTH_PREFS_KEY);
      }

      const authParams = new URLSearchParams({
        client_id: clientId,
        redirect_uri: `${window.location.origin}/login`,
        response_type: 'token',
        scope: 'openid email profile',
        prompt: 'select_account',
        state,
      });

      window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${authParams.toString()}`);
    } catch {
      setRedirecting(false);
      onError?.('Could not redirect to Google Sign-In. Please try again.');
    }
  };

  if (!loaded && !configured) {
    return (
      <div className="space-y-4">
        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          <span className="mx-3 shrink-0 text-[11px] font-medium uppercase tracking-widest text-slate-400 dark:text-slate-500">
            or continue with
          </span>
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
        </div>
        <div className="flex h-11 w-full animate-pulse items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-slate-100 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-navy-800/60 dark:text-slate-400">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
          {slowLoad ? 'Waking up server for Google Sign-In...' : 'Loading Google Sign-In...'}
        </div>
      </div>
    );
  }

  if (!configured) {
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="relative flex items-center py-0.5">
        <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
        <span className="mx-3 shrink-0 text-[11px] font-medium uppercase tracking-widest text-slate-400 dark:text-slate-500">
          or continue with
        </span>
        <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
      </div>

      <button
        type="button"
        onClick={handleClick}
        disabled={redirecting}
        className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300/90 bg-white px-4 text-sm font-semibold text-slate-800 shadow-sm transition-all duration-150 hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700/90 dark:bg-navy-800/80 dark:text-slate-100 dark:hover:border-slate-500 dark:hover:bg-navy-800"
      >
        {redirecting ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
        ) : (
          <GoogleIcon />
        )}
        <span>{redirecting ? 'Redirecting to Google...' : label}</span>
      </button>
    </div>
  );
}
