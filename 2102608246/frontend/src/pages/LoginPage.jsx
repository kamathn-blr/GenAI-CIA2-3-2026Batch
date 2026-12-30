import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import BrandMark from '../components/BrandMark';
import GoogleSignInButton, { consumeGoogleRedirectHash } from '../components/GoogleSignInButton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function LoginPage() {
  const { login, loginWithGoogle } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const result = consumeGoogleRedirectHash();
    if (!result) return;
    if (result.error) {
      setError(result.error);
      return;
    }
    const tz = (() => {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      } catch {
        return 'UTC';
      }
    })();
    const { redirectTo: oauthRedirectTo, ...googlePayload } = result;
    const target = oauthRedirectTo || redirectTo;
    setLoading(true);
    loginWithGoogle({ ...googlePayload, timezone: googlePayload.timezone || tz })
      .then(() => {
        toast.success('Signed in with Google.');
        navigate(target, { replace: true });
      })
      .catch((err) => setError(err.message || 'Google sign-in failed.'))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email.trim(), password);
      toast.success('Welcome back to SLATE.');
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Sign in failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F7F5] px-4 py-12 dark:bg-[#0E0E10]">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <Link to="/" className="transition-opacity hover:opacity-80">
            <BrandMark size={36} />
          </Link>
          <h1 className="mt-6 text-2xl font-semibold tracking-[-0.02em] text-[#111111] dark:text-white">
            Sign in to SLATE
          </h1>
          <p className="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
            Split fair. Settle smart.
          </p>
        </div>

        <div className="rounded-xl border border-[#E5E5E2] bg-white p-6 shadow-card sm:p-7 dark:border-[#26262A] dark:bg-[#161618]">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                {error}
              </div>
            )}

            <div>
              <label className="slate-label">Email Address</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
                <input
                  type="email"
                  className="slate-input pl-9"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                />
              </div>
            </div>

            <div>
              <label className="slate-label">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
                <input
                  type={showPass ? 'text' : 'password'}
                  className="slate-input pl-9 pr-9"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2.5 top-2 rounded p-0.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                  aria-label="Toggle password visibility"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn-primary w-full py-2.5" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-5">
            <GoogleSignInButton
              label="Continue with Google"
              redirectTo={redirectTo}
              onError={(msg) => setError(msg)}
            />
          </div>

          <p className="mt-6 text-center text-sm text-neutral-500 dark:text-neutral-400">
            New to SLATE?{' '}
            <Link
              to="/register"
              className="font-medium text-[#111111] underline underline-offset-4 hover:opacity-75 dark:text-white"
            >
              Create an account
            </Link>
          </p>
        </div>

        <p className="mt-6 text-center text-xs text-neutral-400 dark:text-neutral-500">
          By continuing, you agree to our{' '}
          <Link to="/privacy" className="underline hover:text-neutral-600 dark:hover:text-neutral-300">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
