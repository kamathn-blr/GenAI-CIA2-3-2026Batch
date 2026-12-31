import React, { useState } from 'react';
import { Sparkles, Lock, Mail, User, ArrowRight, ShieldCheck, AlertCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import { signIn, signUp, signInAsGuest } from '../utils/auth';

export default function AuthScreen({ onAuthSuccess }) {
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const session =
        mode === 'signup'
          ? await signUp({ name, email, password })
          : await signIn({ email, password });
      onAuthSuccess(session);
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGuest = () => {
    const session = signInAsGuest();
    onAuthSuccess(session);
  };

  return (
    <div className="min-h-screen bg-[#0F1115] text-[#F3F4F6] flex flex-col items-center justify-center p-4 sm:p-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        {/* Brand Header */}
        <div className="text-center mb-7">
          <div className="w-11 h-11 rounded-2xl bg-[#F5B742]/15 border border-[#F5B742]/40 flex items-center justify-center text-[#F5B742] mx-auto mb-3">
            <Sparkles className="w-5 h-5" />
          </div>
          <h1 className="font-serif text-4xl text-[#F3F4F6] tracking-tight">
            Smriti
          </h1>
          <p className="text-xs font-mono uppercase tracking-widest text-[#9CA3AF] mt-1">
            Digital Diary & Personal AI Companion
          </p>
        </div>

        {/* Auth Card */}
        <div className="editorial-card p-6 sm:p-7 space-y-5">
          {/* Mode Toggle */}
          <div className="p-1 rounded-xl bg-[#0F1115] border border-[#262B36] grid grid-cols-2 gap-1">
            {[
              { id: 'signin', label: 'Sign In' },
              { id: 'signup', label: 'Create Account' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setMode(t.id);
                  setError('');
                }}
                className={`py-2 rounded-lg text-xs font-medium transition-colors ${
                  mode === t.id
                    ? 'bg-[#1D212B] text-[#F5B742] border border-[#262B36]'
                    : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-[#FF6B6B]/10 border border-[#FF6B6B]/40 text-xs text-[#FF6B6B] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <label className="block">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#9CA3AF] block mb-1.5">
                  Your Name
                </span>
                <div className="relative">
                  <User className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Siddharth"
                    required
                    className="w-full rounded-xl bg-[#0F1115] border border-[#262B36] pl-10 pr-4 py-2.5 text-sm text-[#F3F4F6] placeholder-[#9CA3AF]/40 focus:outline-none focus:border-[#F5B742]"
                  />
                </div>
              </label>
            )}

            <label className="block">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#9CA3AF] block mb-1.5">
                Email Address
              </span>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@university.edu"
                  required
                  className="w-full rounded-xl bg-[#0F1115] border border-[#262B36] pl-10 pr-4 py-2.5 text-sm text-[#F3F4F6] placeholder-[#9CA3AF]/40 focus:outline-none focus:border-[#F5B742]"
                />
              </div>
            </label>

            <label className="block">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#9CA3AF] block mb-1.5">
                Password
              </span>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  required
                  className="w-full rounded-xl bg-[#0F1115] border border-[#262B36] pl-10 pr-4 py-2.5 text-sm text-[#F3F4F6] placeholder-[#9CA3AF]/40 focus:outline-none focus:border-[#F5B742]"
                />
              </div>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-[#F5B742] hover:bg-[#f7c564] text-[#0F1115] font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <span>{mode === 'signup' ? 'Create Private Diary' : 'Unlock My Diary'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[#262B36]" />
            <span className="shrink mx-3 font-mono text-[10px] uppercase tracking-wider text-[#9CA3AF]">
              or
            </span>
            <div className="flex-grow border-t border-[#262B36]" />
          </div>

          {/* One-Click Guest / Demo User */}
          <button
            type="button"
            onClick={handleGuest}
            className="w-full py-2.5 px-4 rounded-xl bg-[#1D212B] border border-[#262B36] hover:border-[#4ECDC4]/60 text-xs font-medium text-[#F3F4F6] flex items-center justify-center gap-2 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#4ECDC4]" />
            <span>Try as Guest / Demo User (6 Sample Entries)</span>
          </button>

          <p className="text-[11px] text-[#9CA3AF] flex items-start gap-2 pt-1 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#4ECDC4] shrink-0 mt-0.5" />
            <span>
              Your entries are private to your account, isolated per user in local browser storage with salted SHA-256 hashing.
            </span>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
