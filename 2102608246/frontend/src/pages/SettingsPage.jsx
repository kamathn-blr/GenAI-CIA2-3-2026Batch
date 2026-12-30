import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Download, Lock, Trash2, User } from 'lucide-react';
import Layout from '../components/Layout';
import { api, resolveMediaUrl } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { COMMON_TIMEZONES, COUNTRIES, CURRENCIES } from '../lib/constants';
import { formatDate, getCurrencyMinorUnits, getInitials } from '../lib/format';

export default function SettingsPage() {
  const { user, setUser, applyAuthUpdate } = useAuth();
  const { mode, setMode } = useTheme();
  const toast = useToast();
  const fileRef = useRef(null);

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [usernameStatus, setUsernameStatus] = useState(null);
  const [upiId, setUpiId] = useState(user?.upi_id || '');
  const [country, setCountry] = useState(user?.country || 'IN');
  const [currency, setCurrency] = useState(user?.preferred_currency || 'INR');
  const [monthlyBudget, setMonthlyBudget] = useState(() => {
    const raw = user?.preferences?.monthly_budget_minor;
    if (!raw) return '';
    const mu = getCurrencyMinorUnits(user?.preferred_currency || 'INR');
    return String(raw / 10 ** mu);
  });
  const [timezone, setTimezone] = useState(user?.preferences?.timezone || 'UTC');
  const [language, setLanguage] = useState(user?.preferences?.language || 'en');
  const [notifyInvitations, setNotifyInvitations] = useState(
    user?.preferences?.notify_invitations ?? true
  );
  const [notifyExpenses, setNotifyExpenses] = useState(
    user?.preferences?.notify_expenses ?? true
  );
  const [notifySettlements, setNotifySettlements] = useState(
    user?.preferences?.notify_settlements ?? true
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const [curPassword, setCurPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  useEffect(() => {
    const cleaned = username.trim().replace(/^@+/, '').toLowerCase();
    if (!cleaned || cleaned === (user?.username || '').toLowerCase()) {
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
  }, [username, user?.username]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await api.updateMe({
        full_name: fullName.trim(),
        username: username.trim() ? username.trim().replace(/^@+/, '') : null,
        upi_id: upiId.trim(),
        country,
        preferred_currency: currency,
        preferences: {
          timezone,
          language,
          theme: mode,
          notify_invitations: notifyInvitations,
          notify_expenses: notifyExpenses,
          notify_settlements: notifySettlements,
          monthly_budget_minor:
            monthlyBudget.trim() && Number(monthlyBudget) > 0
              ? Math.round(Number(monthlyBudget) * 10 ** getCurrencyMinorUnits(currency))
              : 0,
        },
      });
      setUser(updated);
      toast.success('Profile and preferences saved.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const updated = await api.uploadAvatar(file);
      setUser(updated);
      toast.success('Profile picture updated.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      e.target.value = '';
    }
  };

  const handleDeleteAvatar = async () => {
    try {
      const updated = await api.deleteAvatar();
      setUser(updated);
      toast.info('Profile picture removed.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match.');
      return;
    }
    setSavingPass(true);
    try {
      const res = await api.changePassword({
        current_password: curPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      applyAuthUpdate(res);
      setCurPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated and other sessions invalidated.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPass(false);
    }
  };

  const handleExportMyData = async () => {
    try {
      const data = await api.exportMyData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `slate-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Downloaded your categorized SLATE data (JSON).');
    } catch (err) {
      toast.error(err.message || 'Could not export your data.');
    }
  };

  return (
    <Layout
      title="Settings & Profile"
      subtitle="Manage your profile, international defaults, appearance, and account security."
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Profile Form */}
        <div className="slate-card p-6 lg:col-span-7">
          <div className="mb-6 flex flex-wrap items-center gap-4 border-b border-slate-100 pb-6 dark:border-slate-800">
            {user?.avatar_url ? (
              <img
                src={resolveMediaUrl(user.avatar_url)}
                alt={user.full_name}
                className="h-16 w-16 rounded-2xl object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#111111] text-lg font-semibold text-white dark:bg-[#F4F4F5] dark:text-[#111111]">
                {getInitials(user?.full_name)}
              </div>
            )}
            <div className="flex-1">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{user?.full_name}</h2>
              <p className="text-xs text-slate-500">
                {user?.username ? <span className="font-semibold text-emerald-700 dark:text-emerald-400">@{user.username}</span> : null}
                {user?.username ? ' · ' : ''}
                {user?.email}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>Member since {formatDate(user?.created_at, timezone)}</span>
                {user?.auth_provider === 'google' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" /> Google Account
                  </span>
                )}
                {user?.email_verified && (
                  <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                    Verified
                  </span>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={handleAvatarChange}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                <Camera className="h-3.5 w-3.5" /> Upload
              </button>
              {user?.avatar_url && (
                <button
                  type="button"
                  onClick={handleDeleteAvatar}
                  className="btn-secondary px-2.5 py-1.5 text-xs text-rose-600"
                  title="Remove avatar"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <User className="h-4 w-4 text-emerald-600" /> Profile &amp; International Preferences
            </h3>
            <div>
              <label className="slate-label">Full Name</label>
              <input
                className="slate-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="slate-label">Unique Username</label>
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
                  placeholder="your_unique_handle"
                  maxLength={30}
                />
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Friends can invite you to groups using <strong>@{username || 'username'}</strong> or your email.
              </p>
            </div>

            <div>
              <label className="slate-label">UPI ID (Optional · for INR settlements)</label>
              <input
                className="slate-input"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value.replace(/\s+/g, ''))}
                placeholder="name@okaxis or 9876543210@ybl"
                maxLength={120}
              />
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                Shown only to fellow group members so they can pay you directly via GPay / PhonePe / Paytm QR.
              </p>
            </div>

            <div>
              <label className="slate-label">Monthly Budget Limit (Optional · {currency})</label>
              <input
                type="number"
                min="0"
                step="any"
                className="slate-input tabular-nums"
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
                placeholder="e.g. 15000 (shows progress alert on Dashboard)"
              />
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                Leave blank to disable budget tracking. Turns amber at 80% and red at 100%.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="slate-label">Country</label>
                <select className="slate-input" value={country} onChange={(e) => setCountry(e.target.value)}>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="slate-label">Preferred Currency</label>
                <select className="slate-input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="slate-label">Time Zone</label>
                <select className="slate-input" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="slate-label">Language</label>
                <select className="slate-input" value={language} onChange={(e) => setLanguage(e.target.value)}>
                  <option value="en">English (en)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="slate-label">Appearance</label>
              <div className="grid grid-cols-3 gap-2">
                {['light', 'dark', 'system'].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setMode(opt)}
                    className={`rounded-xl border py-2 text-xs font-semibold capitalize transition ${
                      mode === opt
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="slate-label">In-App Notifications</label>
              <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={notifyInvitations}
                    onChange={(e) => setNotifyInvitations(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Group invitations &amp; new members
                </label>
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={notifyExpenses}
                    onChange={(e) => setNotifyExpenses(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  New and updated expenses
                </label>
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={notifySettlements}
                    onChange={(e) => setNotifySettlements(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Settlement requests &amp; completed payments
                </label>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button type="submit" className="btn-primary" disabled={savingProfile}>
                {savingProfile ? 'Saving...' : 'Save Preferences'}
              </button>
            </div>
          </form>
        </div>

        {/* Security & Data Export */}
        <div className="space-y-6 lg:col-span-5">
          <div className="slate-card h-fit p-6">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Lock className="h-4 w-4 text-emerald-600" /> Change Password
            </h3>
            {user?.auth_provider === 'google' ? (
              <p className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-600 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-300">
                You sign in securely using your <strong>Google Account</strong>. Password management is handled through Google.
              </p>
            ) : (
              <form onSubmit={handleChangePassword} className="space-y-4">
                <div>
                  <label className="slate-label">Current Password</label>
                  <input
                    type="password"
                    className="slate-input"
                    value={curPassword}
                    onChange={(e) => setCurPassword(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="slate-label">New Password</label>
                  <input
                    type="password"
                    className="slate-input"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min. 8 characters"
                    required
                  />
                </div>
                <div>
                  <label className="slate-label">Confirm New Password</label>
                  <input
                    type="password"
                    className="slate-input"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>
                <button type="submit" className="btn-navy w-full" disabled={savingPass}>
                  {savingPass ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            )}
          </div>

          <div className="slate-card h-fit p-6">
            <h3 className="mb-1.5 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Download className="h-4 w-4 text-emerald-600" /> Export My Data
            </h3>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              Download a categorized JSON snapshot of your profile, groups, expenses, allocations, and settlements (excludes passwords and API secrets).
            </p>
            <button type="button" onClick={handleExportMyData} className="btn-secondary w-full">
              <Download className="h-4 w-4" /> Download JSON Backup
            </button>
          </div>
        </div>
      </div>
    </Layout>
  );
}
