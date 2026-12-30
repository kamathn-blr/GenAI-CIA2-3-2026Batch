import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, loading, sessionError, retrySession, clearSession } = useAuth();
  const location = useLocation();
  const [slowLoad, setSlowLoad] = useState(false);

  useEffect(() => {
    if (!loading) {
      setSlowLoad(false);
      return;
    }
    const timer = setTimeout(() => setSlowLoad(true), 4000);
    return () => clearTimeout(timer);
  }, [loading]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F7F5] px-4 dark:bg-[#0E0E10]">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#111111] border-t-transparent dark:border-[#F4F4F5] dark:border-t-transparent" />
          <p className="text-sm font-medium text-neutral-600 dark:text-neutral-300">Loading SLATE...</p>
          {slowLoad && (
            <p className="max-w-xs text-xs text-neutral-400 dark:text-neutral-500">
              Waking up the server — first load after idle can take 30–60 seconds.
            </p>
          )}
        </div>
      </div>
    );
  }

  if (!isAuthenticated && sessionError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F7F5] px-4 dark:bg-[#0E0E10]">
        <div className="slate-card w-full max-w-sm p-6 text-center">
          <p className="text-base font-semibold text-slate-900 dark:text-white">
            Server is still waking up
          </p>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{sessionError}</p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button type="button" onClick={retrySession} className="btn-primary px-4 py-2 text-sm">
              Retry
            </button>
            <button
              type="button"
              onClick={clearSession}
              className="btn-secondary px-4 py-2 text-sm"
            >
              Sign in again
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return children;
}
