import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken, setUnauthorizedHandler } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');

  const clearSession = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setSessionError('');
  }, []);

  const bootstrapSession = useCallback(() => {
    const token = getStoredToken();
    if (!token) {
      setSessionError('');
      setLoading(false);
      return;
    }
    setLoading(true);
    setSessionError('');
    api
      .getMe()
      .then((me) => {
        setUser(me);
        setSessionError('');
      })
      .catch((err) => {
        // Only clear saved login token on actual auth rejection (401/403).
        // Never log the user out due to a temporary Render cold-start timeout or network blip.
        if (err?.status === 401 || err?.status === 403) {
          clearSession();
        } else {
          setSessionError(
            err?.message || 'Unable to connect to the server. Please try again.'
          );
        }
      })
      .finally(() => setLoading(false));
  }, [clearSession]);

  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    bootstrapSession();
  }, [clearSession, bootstrapSession]);

  const login = useCallback(async (email, password) => {
    const res = await api.login({ email, password });
    setStoredToken(res.access_token);
    setUser(res.user);
    setSessionError('');
    return res.user;
  }, []);

  const loginWithGoogle = useCallback(async (payload) => {
    const res = await api.loginWithGoogle(payload);
    setStoredToken(res.access_token);
    setUser(res.user);
    setSessionError('');
    return res.user;
  }, []);

  const register = useCallback(async (payload) => {
    const res = await api.register(payload);
    setStoredToken(res.access_token);
    setUser(res.user);
    setSessionError('');
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Clear local session even if server already expired the token
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const me = await api.getMe();
    setUser(me);
    return me;
  }, []);

  const applyAuthUpdate = useCallback((authResponse) => {
    if (authResponse?.access_token) {
      setStoredToken(authResponse.access_token);
    }
    if (authResponse?.user) {
      setUser(authResponse.user);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionError,
        isAuthenticated: Boolean(user),
        login,
        loginWithGoogle,
        register,
        logout,
        refreshUser,
        retrySession: bootstrapSession,
        clearSession,
        setUser,
        applyAuthUpdate,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
