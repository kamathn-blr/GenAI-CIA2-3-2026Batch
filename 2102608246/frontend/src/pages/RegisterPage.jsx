import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import BrandMark from '../components/BrandMark';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { COUNTRIES, CURRENCIES } from '../lib/constants';

export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const browserTz = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  })();

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [country, setCountry] = useState('IN');
  const [preferredCurrency, setPreferredCurrency] = useState('INR');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const cleaned = username.trim().replace(/^@+/, '');
    if (!cleaned) {
      setUsernameStatus(null);
      return;
    }
    const timer = setTimeout(() => {
      api
        .checkUsername(cleaned)
        .then((res) => setUsernameStatus(res))
        .catch(() => setUsernameStatus(null));
    }, 280);
    return () => clearTimeout(timer);
  }, [username]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and confirmation password do not match.');
      return;
    }

    setLoading(true);
    try {
      await register({
        full_name: fullName.trim(),
        username: username.trim() ? username.trim().replace(/^@+/, '') : null,
        email: email.trim(),
        password,
        confirm_password: confirmPassword,
        country,
        preferred_currency: preferredCurrency,
        timezone: browserTz,
      });
      toast.success('Your SLATE account is ready!');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F7F5] px-4 py-10 dark:bg-[#0E0E10]">
      <div className="w-full max-w-[460px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <Link to="/" className="transition-opacity hover:opacity-80">
            <BrandMark size={36} />
          </Link>
          <h1 className="mt-5 text-2xl font-semibold tracking-[-0.02em] text-[#111111] dark:text-white">
            Create your account
          </h1>
          <p className="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
            Defaults to INR (₹) — switch to any of 40+ currencies anytime.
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
              <label className="slate-label">Full Name</label>
              <input
                className="slate-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Alex Rivera"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="slate-label">Unique Username (optional)</label>
                {usernameStatus && (
                  <span
                    className={`mb-1.5 text-[11px] font-semibold ${
                      usernameStatus.available
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {usernameStatus.available
                      ? `@${usernameStatus.username} available`
                      : usernameStatus.reason}
                  </span>
                )}
              </div>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-2.5 text-sm font-semibold text-slate-400">
                  @
                </span>
                <input
                  className="slate-input pl-8"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                  placeholder="alex_rivera (auto-created if blank)"
                  maxLength={30}
                />
              </div>
            </div>

            <div>
              <label className="slate-label">Email Address</label>
              <input
                type="email"
                className="slate-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@example.com"
                autoComplete="email"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="slate-label">Password</label>
                <input
                  type="password"
                  className="slate-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 8 characters"
                  autoComplete="new-password"
                  required
                />
              </div>
              <div>
                <label className="slate-label">Confirm Password</label>
                <input
                  type="password"
                  className="slate-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  autoComplete="new-password"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="slate-label">Country</label>
                <select
                  className="slate-input"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="slate-label">Preferred Currency</label>
                <select
                  className="slate-input"
                  value={preferredCurrency}
                  onChange={(e) => setPreferredCurrency(e.target.value)}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button type="submit" className="btn-primary w-full py-3" disabled={loading}>
              {loading ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <div className="mt-5">
            <GoogleSignInButton
              label="Continue with Google"
              signupPrefs={{ country, preferred_currency: preferredCurrency, timezone: browserTz }}
              onError={(msg) => setError(msg)}
            />
          </div>

          <p className="mt-6 text-center text-sm text-neutral-500 dark:text-neutral-400">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-medium text-[#111111] underline underline-offset-4 hover:opacity-75 dark:text-white"
            >
              Sign in
            </Link>
          </p>
        </div>

        <p className="mt-6 text-center text-xs text-slate-400 dark:text-slate-500">
          By creating an account, you agree to our{' '}
          <Link to="/privacy" className="underline hover:text-slate-600 dark:hover:text-slate-300">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
