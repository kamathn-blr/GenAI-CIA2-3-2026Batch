import React, { useState, useRef } from 'react';
import {
  Cpu,
  KeyRound,
  RotateCcw,
  Check,
  ShieldCheck,
  User,
  Eye,
  EyeOff,
  Download,
  Upload,
  Database,
} from 'lucide-react';

export default function SettingsView({
  settings,
  entries,
  weeklyDigest,
  onUpdateSettings,
  onImportBackup,
  onResetDemoData,
}) {
  const [showKey, setShowKey] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [resetNotice, setResetNotice] = useState(false);
  const [backupStatus, setBackupStatus] = useState('');
  const fileInputRef = useRef(null);

  const handleChange = (patch) => {
    onUpdateSettings({ ...settings, ...patch });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleReset = () => {
    onResetDemoData();
    setResetNotice(true);
    setTimeout(() => setResetNotice(false), 2500);
  };

  const handleExportJson = () => {
    const payload = {
      app: 'Smriti',
      version: 1,
      exportedAt: new Date().toISOString(),
      entries,
      weeklyDigest,
      settings: {
        ...settings,
        geminiApiKey: '', // Omit secret key from backup file for safety
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smriti-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupStatus('Exported full local backup (.json)');
    setTimeout(() => setBackupStatus(''), 3000);
  };

  const handleImportJson = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (!Array.isArray(parsed.entries)) {
          throw new Error('Invalid backup format: missing entries array.');
        }
        onImportBackup(parsed);
        setBackupStatus(`Imported ${parsed.entries.length} entries successfully`);
      } catch (err) {
        setBackupStatus(err.message || 'Failed to parse JSON backup');
      } finally {
        e.target.value = '';
        setTimeout(() => setBackupStatus(''), 3500);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-8 lg:px-10 py-6 sm:py-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-end justify-between">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-[#9CA3AF]">
              Configuration & Privacy
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl text-[#F3F4F6] mt-1">
              Settings
            </h1>
          </div>
          {savedNotice && (
            <span className="font-mono text-xs text-[#4ECDC4] flex items-center gap-1">
              <Check className="w-3.5 h-3.5" /> Saved to browser
            </span>
          )}
        </div>

        {/* Dual-Mode AI Engine */}
        <div className="editorial-card p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#F5B742]" />
            <h2 className="font-serif text-2xl text-[#F3F4F6]">
              Dual-Mode AI Engine
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => handleChange({ aiMode: 'demo' })}
              className={`p-4 rounded-xl border text-left transition-all ${
                settings.aiMode === 'demo'
                  ? 'bg-[#1D212B] border-[#F5B742]'
                  : 'bg-[#0F1115] border-[#262B36] hover:border-[#3A4152]'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-semibold text-[#F3F4F6]">
                  Smart Demo Mode
                </span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#F5B742]" />
              </div>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                100% offline rule-based summarisation, RAG Q&A, and voice cleanup. Ideal for classroom demos without API keys.
              </p>
            </button>

            <button
              onClick={() => handleChange({ aiMode: 'live' })}
              className={`p-4 rounded-xl border text-left transition-all ${
                settings.aiMode === 'live'
                  ? 'bg-[#1D212B] border-[#4ECDC4]'
                  : 'bg-[#0F1115] border-[#262B36] hover:border-[#3A4152]'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-semibold text-[#F3F4F6]">
                  Gemini Live Mode
                </span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#4ECDC4]" />
              </div>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Connects directly from your browser to Google Gemini REST API using your personal API key.
              </p>
            </button>
          </div>

          {/* API Key Input */}
          <div className="pt-2 space-y-3">
            <label className="block">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#9CA3AF] flex items-center gap-1.5 mb-2">
                <KeyRound className="w-3.5 h-3.5 text-[#4ECDC4]" /> Gemini API Key
              </span>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={settings.geminiApiKey}
                  onChange={(e) => handleChange({ geminiApiKey: e.target.value })}
                  placeholder="AIzaSy..."
                  className="w-full rounded-xl bg-[#0F1115] border border-[#262B36] px-4 py-2.5 pr-10 text-sm font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/40 focus:outline-none focus:border-[#4ECDC4]"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#F3F4F6]"
                  aria-label="Toggle API key visibility"
                >
                  {showKey ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </label>

            <label className="block">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#9CA3AF] block mb-2">
                Gemini Model
              </span>
              <select
                value={settings.geminiModel}
                onChange={(e) => handleChange({ geminiModel: e.target.value })}
                className="w-full sm:w-64 rounded-xl bg-[#0F1115] border border-[#262B36] px-3 py-2 text-sm text-[#F3F4F6] focus:outline-none focus:border-[#4ECDC4]"
              >
                <option value="gemini-2.5-flash">gemini-2.5-flash (Fastest)</option>
                <option value="gemini-2.5-pro">gemini-2.5-pro (Deepest)</option>
                <option value="gemini-2.0-flash">gemini-2.0-flash</option>
              </select>
            </label>

            <p className="text-xs text-[#9CA3AF] flex items-center gap-2 pt-1">
              <ShieldCheck className="w-4 h-4 text-[#4ECDC4] shrink-0" />
              Your API key is stored only in your browser’s localStorage and never sent to any third-party backend.
            </p>
          </div>
        </div>

        {/* Personalization */}
        <div className="editorial-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[#F5B742]" />
            <h2 className="font-serif text-2xl text-[#F3F4F6]">
              Journal Personalization
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block sm:col-span-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#9CA3AF] block mb-1.5">
                Your Name
              </span>
              <input
                type="text"
                value={settings.userName}
                onChange={(e) => handleChange({ userName: e.target.value })}
                className="w-full sm:w-72 rounded-xl bg-[#0F1115] border border-[#262B36] px-3.5 py-2 text-sm text-[#F3F4F6] focus:outline-none focus:border-[#F5B742]"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#9CA3AF] block mb-1.5">
                Daily Reflection Prompt
              </span>
              <textarea
                rows={2}
                value={settings.dailyPrompt}
                onChange={(e) => handleChange({ dailyPrompt: e.target.value })}
                className="w-full rounded-xl bg-[#0F1115] border border-[#262B36] px-3.5 py-2.5 text-sm text-[#F3F4F6] leading-relaxed resize-none focus:outline-none focus:border-[#F5B742]"
              />
            </label>
          </div>
        </div>

        {/* Local-First Data Ownership & Demo Reset */}
        <div className="editorial-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#4ECDC4]" />
              <h2 className="font-serif text-2xl text-[#F3F4F6]">
                Local-First Data & Backup
              </h2>
            </div>
            {backupStatus && (
              <span className="font-mono text-xs text-[#4ECDC4]">
                {backupStatus}
              </span>
            )}
          </div>
          <p className="text-xs text-[#9CA3AF] leading-relaxed">
            Smriti stores 100% of your journal entries in your browser’s <code className="font-mono text-[#F3F4F6]">localStorage</code> with zero cloud lock-in. Back up, restore, or reset your sample journal archive anytime.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={handleExportJson}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1D212B] border border-[#262B36] text-xs font-medium text-[#F3F4F6] hover:border-[#4ECDC4]/60 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#4ECDC4]" />
              Export My Data (.json)
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1D212B] border border-[#262B36] text-xs font-medium text-[#F3F4F6] hover:border-[#F5B742]/60 transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-[#F5B742]" />
              Import Backup (.json)
            </button>
            <button
              onClick={handleReset}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1D212B] border border-[#262B36] text-xs font-medium text-[#F3F4F6] hover:border-[#FF6B6B]/60 hover:text-[#FF6B6B] transition-colors sm:ml-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{resetNotice ? 'Demo Data Restored!' : 'Reset Demo Data'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportJson}
              className="hidden"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
