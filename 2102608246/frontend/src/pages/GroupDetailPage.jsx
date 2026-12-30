import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileDown,
  Link2,
  Mic,
  MicOff,
  MoreHorizontal,
  Pencil,
  QrCode,
  Receipt,
  Scale,
  Search,
  Settings2,
  Share2,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import Layout from '../components/Layout';
import StatusBadge from '../components/StatusBadge';
import EmptyState from '../components/EmptyState';
import ConfirmDialog from '../components/ConfirmDialog';
import GroupModal from '../components/GroupModal';
import ExpenseModal from '../components/ExpenseModal';
import ExpenseDetailDrawer from '../components/ExpenseDetailDrawer';
import RemoveMemberModal from '../components/RemoveMemberModal';
import SettlementModal from '../components/SettlementModal';
import UpiPaymentModal from '../components/UpiPaymentModal';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { formatCurrency, formatDate, formatDateTime, formatRelativeTime } from '../lib/format';
import { buildWhatsAppSummary, printGroupStatement } from '../lib/printStatement';

const SETTLEMENT_INTENT_RE = /\b(received|got|collected|settled|transferred)\b|\b(?:i\s+)?(?:paid|sent|gave)\s+(?:@?[a-zA-Z][a-zA-Z0-9._-]*\s+)?\d|\b\d[\d,]*(?:\.\d+)?\s+(?:to|from)\s+@?[a-zA-Z]/i;
const EXPENSE_INTENT_RE = /\b(for|between|among|split|dinner|lunch|breakfast|tea|coffee|uber|ola|cab|taxi|rent|bill|grocery|groceries|tickets?|hotel|flight)\b/i;

function isLikelySettlementText(raw) {
  const txt = (raw || '').trim();
  if (!txt) return false;
  if (EXPENSE_INTENT_RE.test(txt)) return false;
  return SETTLEMENT_INTENT_RE.test(txt);
}

const TABS = [
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'balances', label: 'Balances', icon: Scale },
  { id: 'settlements', label: 'Settlements', icon: ArrowLeftRight },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'activity', label: 'Activity', icon: Settings2 },
];

export default function GroupDetailPage() {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState('expenses');
  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [balances, setBalances] = useState(null);
  const [settlements, setSettlements] = useState([]);
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showEditGroup, setShowEditGroup] = useState(false);
  const [showDeleteGroup, setShowDeleteGroup] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [drawerExpense, setDrawerExpense] = useState(null);
  const [deletingExpense, setDeletingExpense] = useState(null);
  const [removingMember, setRemovingMember] = useState(null);
  const [showSettlementModal, setShowSettlementModal] = useState(false);
  const [settlementPrefill, setSettlementPrefill] = useState(null);
  const [upiTransfer, setUpiTransfer] = useState(null);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const moreMenuRef = useRef(null);

  // Inline Smart Quick Bar state (auto-routes expense vs settlement)
  const [quickInput, setQuickInput] = useState('');
  const [expenseSearch, setExpenseSearch] = useState('');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState('');
  const [expenseMagicSeed, setExpenseMagicSeed] = useState('');
  const [settlementMagicSeed, setSettlementMagicSeed] = useState('');
  const [initialInviteLinks, setInitialInviteLinks] = useState(
    location.state?.inviteLinks || []
  );

  useEffect(() => {
    if (!showMoreMenu) return;
    const onClickOutside = (e) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setShowMoreMenu(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setShowMoreMenu(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [showMoreMenu]);

  const handleQuickLaunch = (rawText) => {
    const trimmed = (rawText ?? quickInput).trim();
    if (!trimmed) return;
    setQuickInput('');
    if (isLikelySettlementText(trimmed)) {
      setSettlementPrefill(null);
      setSettlementMagicSeed(trimmed);
      setShowSettlementModal(true);
    } else {
      setEditingExpense(null);
      setExpenseMagicSeed(trimmed);
      setShowExpenseModal(true);
    }
  };

  const quickVoice = useVoiceInput({
    onResult: (transcript) => {
      setQuickInput(transcript);
      handleQuickLaunch(transcript);
    },
  });

  const [memberEmail, setMemberEmail] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [latestInviteUrl, setLatestInviteUrl] = useState('');
  const [latestMemberInvite, setLatestMemberInvite] = useState(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  // Inline edit for placeholder/guest members on Members tab
  const [editingMemberId, setEditingMemberId] = useState(null);
  const [editMemberName, setEditMemberName] = useState('');
  const [editMemberEmail, setEditMemberEmail] = useState('');
  const [savingMemberEdit, setSavingMemberEdit] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [grp, expRes, balRes, stlRes, actRes] = await Promise.all([
        api.getGroup(groupId),
        api.listExpenses({ group_id: groupId }),
        api.getGroupBalances(groupId),
        api.listGroupSettlements(groupId),
        api.getGroupActivity(groupId),
      ]);
      setGroup(grp);
      setExpenses(expRes.expenses || []);
      setBalances(balRes);
      setSettlements(stlRes.settlements || []);
      setActivity(actRes.activity || []);
    } catch (err) {
      setError(err.message || 'Could not load group details.');
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    setTab('expenses');
    setDrawerExpense(null);
    setEditingExpense(null);
    setDeletingExpense(null);
    setRemovingMember(null);
    setShowMoreMenu(false);
    setQuickInput('');
    setExpenseSearch('');
    setExpenseCategoryFilter('');
    setLatestInviteUrl('');
    setLatestMemberInvite(null);
    setEditingMemberId(null);
    setInitialInviteLinks(location.state?.inviteLinks || []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const tz = user?.preferences?.timezone || 'UTC';
  const canManage = group?.viewer_role === 'owner' || group?.viewer_role === 'admin';
  const isOwner = group?.viewer_role === 'owner';

  const handleDeleteGroup = async () => {
    setActionBusy(true);
    try {
      await api.deleteGroup(group.id);
      toast.success(`Deleted group "${group.name}".`);
      navigate('/groups');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActionBusy(false);
      setShowDeleteGroup(false);
    }
  };

  const handleDeleteExpense = async () => {
    if (!deletingExpense) return;
    setActionBusy(true);
    try {
      await api.deleteExpense(deletingExpense.id);
      toast.success(`Deleted "${deletingExpense.title}".`);
      setDeletingExpense(null);
      loadAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    const raw = memberEmail.trim();
    if (!raw) return;
    try {
      const payload = raw.includes('@')
        ? { identifier: raw, role: 'member' }
        : { full_name: raw, role: 'member' };
      const res = await api.addMember(group.id, payload);
      toast.success(res.message || 'Member updated.');
      setMemberEmail('');
      if (res.invite_url) {
        setLatestMemberInvite({
          label: raw,
          url: res.invite_url,
          status: res.member_status,
          emailSent: Boolean(res.email_sent),
        });
      }
      loadAll();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleSaveMemberEdit = async (memberUserId) => {
    if (!editMemberName.trim()) return;
    setSavingMemberEdit(true);
    try {
      const payload = { full_name: editMemberName.trim() };
      if (editMemberEmail.trim()) payload.email = editMemberEmail.trim();
      await api.updateMember(group.id, memberUserId, payload);
      setEditingMemberId(null);
      toast.success('Updated member details.');
      loadAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingMemberEdit(false);
    }
  };

  const handleCopyText = async (text, label = 'Link copied!') => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(label);
    } catch {
      toast.error('Could not copy. Please copy manually.');
    }
  };

  const handleCreateInvite = async (e) => {
    e.preventDefault();
    try {
      const res = await api.createInvitation(group.id, {
        invited_email: inviteEmail.trim() || null,
        expires_in_hours: 168,
        max_uses: inviteEmail.trim() ? 1 : 10,
      });
      setLatestInviteUrl(res.invite_url);
      setInviteEmail('');
      toast.success(
        res.email_sent
          ? `Invitation email sent to ${res.invited_email}!`
          : 'Secure invitation link generated.'
      );
      loadAll();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const copyInvite = async () => {
    if (!latestInviteUrl) return;
    try {
      await navigator.clipboard.writeText(latestInviteUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      toast.error('Could not copy link. Please copy it manually.');
    }
  };

  const handleRevokeInvite = async (invitationId) => {
    try {
      await api.revokeInvitation(group.id, invitationId);
      toast.info('Invitation link revoked.');
      loadAll();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleCompleteSettlement = async (id) => {
    try {
      await api.completeSettlement(id);
      toast.success('Settlement marked completed. Balances updated.');
      loadAll();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleCancelSettlement = async (id) => {
    try {
      await api.cancelSettlement(id);
      toast.info('Pending settlement cancelled.');
      loadAll();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (loading && !group) {
    return (
      <Layout title="Loading group...">
        <div className="slate-card h-64 animate-pulse" />
      </Layout>
    );
  }

  if (error || !group) {
    return (
      <Layout title="Group unavailable">
        <EmptyState
          icon={Users}
          title="Could not open group"
          description={error || 'This group does not exist or you do not have access.'}
          action={
            <Link to="/groups" className="btn-secondary">
              <ArrowLeft className="h-4 w-4" /> Back to Groups
            </Link>
          }
        />
      </Layout>
    );
  }

  return (
    <Layout
      title={group.name}
      subtitle={`${group.category} · ${group.default_currency} · ${group.member_count} ${
        group.member_count === 1 ? 'member' : 'members'
      }${group.description ? ` — ${group.description}` : ''}`}
      actions={
        <div className="flex w-full items-center gap-2 sm:w-auto">
          {canManage && (
            <button
              type="button"
              onClick={() => setShowEditGroup(true)}
              className="btn-secondary px-3 py-2 text-xs"
              title="Edit group details and manage members"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Edit</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSettlementPrefill(null);
              setSettlementMagicSeed('');
              setShowSettlementModal(true);
            }}
            className="btn-secondary flex-1 py-2 text-xs sm:flex-none"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" /> Settle Up
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingExpense(null);
              setExpenseMagicSeed('');
              setShowExpenseModal(true);
            }}
            className="btn-primary flex-1 py-2 text-xs sm:flex-none"
          >
            <Sparkles className="h-3.5 w-3.5" /> Add Expense
          </button>
          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setShowMoreMenu((prev) => !prev)}
              className="btn-secondary px-2.5 py-2 text-xs"
              aria-label="More group actions"
              aria-expanded={showMoreMenu}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {showMoreMenu && (
              <div className="absolute right-0 top-full z-30 mt-1.5 w-48 overflow-hidden rounded-xl border border-[#E5E5E2] bg-white py-1 shadow-elevated dark:border-[#2A2A2F] dark:bg-[#1A1A1D]">
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    printGroupStatement(group, expenses, balances, tz);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-neutral-700 hover:bg-[#F5F5F3] dark:text-neutral-200 dark:hover:bg-[#242428]"
                >
                  <FileDown className="h-3.5 w-3.5" /> Export PDF Statement
                </button>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      setShowDeleteGroup(true);
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete Group
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      }
    >
      {/* Subtle breadcrumb back to Groups */}
      <div className="mb-4">
        <Link
          to="/groups"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 transition hover:text-[#111111] dark:text-neutral-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> All Groups
        </Link>
      </div>
      {/* Shareable invite links banner shown right after creating a group with emails */}
      {initialInviteLinks.length > 0 && (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                Group ready! Share invite links with your friends
              </p>
              <p className="mt-0.5 text-xs text-emerald-800/80 dark:text-emerald-300/80">
                Unregistered emails are already added as members so you can split bills right away. Share these links so they can sign up and claim their bills:
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInitialInviteLinks([])}
              className="rounded-md p-1 text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
              aria-label="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 space-y-2">
            {initialInviteLinks.map((lnk, idx) => (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200/80 bg-white px-3 py-2 text-xs dark:border-emerald-500/20 dark:bg-[#161618]"
              >
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-white">{lnk.email}</span>
                  <StatusBadge
                    status={lnk.status === 'added_unregistered' ? 'unregistered' : 'invited'}
                    label={lnk.status === 'added_unregistered' ? 'Added · Unregistered' : 'Invite Sent'}
                  />
                  {lnk.email_sent && (
                    <StatusBadge status="active" label="Email Sent" />
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopyText(lnk.invite_url, `Copied invite link for ${lnk.email}`)}
                    className="btn-secondary px-2.5 py-1 text-xs"
                  >
                    <Copy className="h-3 w-3" /> Copy Link
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Join my SLATE group "${group.name}": ${lnk.invite_url}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary px-2.5 py-1 text-xs"
                  >
                    <Share2 className="h-3 w-3 text-green-600 dark:text-green-400" /> WhatsApp
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick group summary strip */}
      {expenses.length > 0 && (() => {
        const spendList = Object.values(group.total_spend_by_currency || {});
        const myNetList = Object.values(group.user_net_by_currency || {});
        return (
          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="slate-card px-4 py-3">
              <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Total Spend
              </p>
              <p className="tabular-nums mt-1 text-lg font-bold text-[#111111] dark:text-white">
                {spendList.length > 0
                  ? spendList.map((s) => formatCurrency(s.amount, s.currency)).join(' · ')
                  : formatCurrency(0, group.default_currency)}
              </p>
            </div>
            <div className="slate-card px-4 py-3">
              <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Your Net Balance
              </p>
              {myNetList.length > 0 ? (
                <div className="mt-1 flex flex-wrap gap-x-2">
                  {myNetList.map((n) => (
                    <span
                      key={n.currency}
                      className={`tabular-nums text-lg font-bold ${
                        n.net_balance_minor > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : n.net_balance_minor < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {n.net_balance_minor > 0 ? '+' : ''}
                      {formatCurrency(n.net_balance, n.currency)}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="tabular-nums mt-1 text-lg font-bold text-neutral-500 dark:text-neutral-400">
                  Settled
                </p>
              )}
            </div>
            <div className="slate-card col-span-2 px-4 py-3 sm:col-span-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Group Snapshot
              </p>
              <p className="mt-1 text-sm font-semibold text-[#111111] dark:text-white">
                {group.member_count} member{group.member_count === 1 ? '' : 's'} · {expenses.length}{' '}
                expense{expenses.length === 1 ? '' : 's'}
                {group.pending_settlement_count > 0 && (
                  <span className="ml-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                    · {group.pending_settlement_count} pending
                  </span>
                )}
              </p>
            </div>
          </div>
        );
      })()}

      {/* Tabs */}
      <div className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-[#E5E5E2] bg-white p-1 dark:border-[#26262A] dark:bg-[#161618]">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          const badgeCount =
            t.id === 'expenses'
              ? expenses.length
              : t.id === 'members'
              ? group.members?.length || 0
              : t.id === 'settlements'
              ? settlements.length
              : null;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors sm:px-3.5 sm:text-sm ${
                active
                  ? 'bg-[#111111] text-white dark:bg-[#F4F4F5] dark:text-[#111111]'
                  : 'text-neutral-600 hover:bg-[#F5F5F3] hover:text-[#111111] dark:text-neutral-400 dark:hover:bg-[#222226] dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>{t.label}</span>
              {badgeCount !== null && badgeCount > 0 && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                    active
                      ? 'bg-white/20 text-white dark:bg-black/15 dark:text-[#111111]'
                      : 'bg-neutral-100 text-neutral-600 dark:bg-[#25252A] dark:text-neutral-300'
                  }`}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB: EXPENSES */}
      {tab === 'expenses' && (
        <div className="space-y-4">
          {/* Always-visible AI Quick Bar (expense or payment in one line) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleQuickLaunch();
            }}
            className="flex items-center gap-2 rounded-2xl border border-[#E5E5E2] bg-white p-2 shadow-card transition focus-within:border-[#111111] dark:border-[#2A2A2F] dark:bg-[#161618] dark:focus-within:border-[#52525B]"
          >
            <Sparkles className="ml-2 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <input
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder='Quick add: "Dinner 1200 split equally" or "Paid Alex 200 via UPI"'
              className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-[#111111] placeholder-neutral-400 focus:outline-none dark:text-white dark:placeholder-neutral-500"
            />
            {quickVoice.supported && (
              <button
                type="button"
                onClick={quickVoice.toggle}
                title={quickVoice.listening ? 'Stop listening' : 'Speak expense or payment'}
                className={`rounded-lg p-2 transition ${
                  quickVoice.listening
                    ? 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400'
                    : 'text-neutral-400 hover:bg-[#F5F5F3] hover:text-[#111111] dark:hover:bg-[#242428] dark:hover:text-white'
                }`}
              >
                {quickVoice.listening ? (
                  <MicOff className="h-4 w-4 animate-pulse" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>
            )}
            <button
              type="submit"
              disabled={!quickInput.trim()}
              className="btn-primary shrink-0 px-3.5 py-1.5 text-xs"
            >
              Parse <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          {expenses.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="No expenses yet"
              description="Type an expense in the bar above or click below to add your first shared bill."
              action={
                <button
                  onClick={() => {
                    setEditingExpense(null);
                    setExpenseMagicSeed('');
                    setShowExpenseModal(true);
                  }}
                  className="btn-primary"
                >
                  <Sparkles className="h-4 w-4" /> Add Expense
                </button>
              }
            />
          ) : (() => {
            const categories = [...new Set(expenses.map((e) => e.category).filter(Boolean))].sort();
            const query = expenseSearch.trim().toLowerCase();
            const filteredExpenses = expenses.filter((e) => {
              if (expenseCategoryFilter && e.category !== expenseCategoryFilter) return false;
              if (!query) return true;
              return (
                (e.title || '').toLowerCase().includes(query) ||
                (e.notes || '').toLowerCase().includes(query) ||
                (e.paid_by?.full_name || '').toLowerCase().includes(query) ||
                (e.category || '').toLowerCase().includes(query)
              );
            });

            return (
              <div className="space-y-3">
                {expenses.length >= 4 && (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                      <input
                        type="text"
                        value={expenseSearch}
                        onChange={(e) => setExpenseSearch(e.target.value)}
                        placeholder="Search expenses, payer, or notes..."
                        className="slate-input py-1.5 pl-8 text-xs"
                      />
                    </div>
                    {categories.length > 1 && (
                      <select
                        value={expenseCategoryFilter}
                        onChange={(e) => setExpenseCategoryFilter(e.target.value)}
                        className="slate-input py-1.5 text-xs sm:w-44"
                      >
                        <option value="">All Categories</option>
                        {categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                {filteredExpenses.length === 0 ? (
                  <div className="slate-card px-5 py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                    No matching expenses.{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setExpenseSearch('');
                        setExpenseCategoryFilter('');
                      }}
                      className="font-semibold text-[#111111] underline dark:text-white"
                    >
                      Clear filters
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Mobile stacked expense cards */}
                    <div className="space-y-2.5 sm:hidden">
                      {filteredExpenses.map((e) => (
                        <div
                          key={e.id}
                          onClick={() => setDrawerExpense({ ...e, group_name: e.group_name || group.name })}
                          className="slate-card cursor-pointer p-4 transition active:scale-[0.99]"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                {e.title}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                {e.paid_by?.full_name} paid · {formatDate(e.expense_date, tz)}
                              </p>
                            </div>
                            <p className="tabular-nums shrink-0 text-sm font-bold text-slate-900 dark:text-white">
                              {formatCurrency(e.amount, e.currency)}
                            </p>
                          </div>
                          <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-600 dark:bg-navy-800 dark:text-slate-300">
                                {e.category}
                              </span>
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium capitalize text-slate-600 dark:bg-navy-800 dark:text-slate-300">
                                {e.split_method} · {e.allocations.length}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  setEditingExpense(e);
                                  setExpenseMagicSeed('');
                                  setShowExpenseModal(true);
                                }}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-navy-700"
                                title="Edit expense"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  setDeletingExpense(e);
                                }}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-500/20 dark:hover:text-rose-400"
                                title="Delete expense"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop table */}
                    <div className="slate-card hidden overflow-hidden sm:block">
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[680px] text-left text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-navy-950/60 dark:text-slate-400">
                            <tr>
                              <th className="px-5 py-3">Expense</th>
                              <th className="px-4 py-3">Category</th>
                              <th className="px-4 py-3">Paid By</th>
                              <th className="px-4 py-3">Split</th>
                              <th className="px-4 py-3 text-right">Amount</th>
                              <th className="px-4 py-3 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {filteredExpenses.map((e) => (
                              <tr
                                key={e.id}
                                onClick={() => setDrawerExpense({ ...e, group_name: e.group_name || group.name })}
                                className="cursor-pointer transition hover:bg-slate-50/80 dark:hover:bg-navy-800/40"
                                title="Click to view split breakdown"
                              >
                                <td className="px-5 py-3.5">
                                  <p className="font-semibold text-slate-900 dark:text-white">{e.title}</p>
                                  <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {formatDate(e.expense_date, tz)}
                                    {e.notes ? ` · ${e.notes}` : ''}
                                  </p>
                                </td>
                                <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">{e.category}</td>
                                <td className="px-4 py-3.5 text-slate-700 dark:text-slate-200">
                                  {e.paid_by?.full_name}
                                </td>
                                <td className="px-4 py-3.5">
                                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold capitalize text-slate-600 dark:bg-navy-800 dark:text-slate-300">
                                    {e.split_method} ({e.allocations.length})
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 text-right">
                                  <p className="tabular-nums font-bold text-slate-900 dark:text-white">
                                    {formatCurrency(e.amount, e.currency)}
                                  </p>
                                  {e.currency !== e.group_currency && e.converted_amount && (
                                    <p className="tabular-nums text-xs text-slate-400">
                                      ≈ {formatCurrency(e.converted_amount, e.group_currency)} @{' '}
                                      {Number(e.exchange_rate_used).toFixed(4)}
                                    </p>
                                  )}
                                </td>
                                <td className="px-4 py-3.5 text-right">
                                  <div className="inline-flex gap-1">
                                    <button
                                      onClick={(ev) => {
                                        ev.stopPropagation();
                                        setEditingExpense(e);
                                        setExpenseMagicSeed('');
                                        setShowExpenseModal(true);
                                      }}
                                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-navy-700 dark:hover:text-white"
                                      title="Edit expense"
                                    >
                                      <Pencil className="h-4 w-4" />
                                    </button>
                                    <button
                                      onClick={(ev) => {
                                        ev.stopPropagation();
                                        setDeletingExpense(e);
                                      }}
                                      className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-500/20 dark:hover:text-rose-400"
                                      title="Delete expense"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB: BALANCES & DEBT SIMPLIFICATION */}
      {tab === 'balances' && (
        <div className="space-y-6">
          {balances?.multi_currency_notice && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
              {balances.multi_currency_notice}
            </div>
          )}

          {!balances?.ledgers?.length ? (
            <EmptyState
              icon={Scale}
              title="No ledger entries yet"
              description="Balances and suggested payments appear here once you add an expense."
            />
          ) : (
            balances.ledgers.map((ledger) => (
              <div key={ledger.currency} className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {ledger.currency} Ledger
                  </h2>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                      ledger.explanation?.reconciles_to_zero
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'border-rose-200 bg-rose-50 text-rose-700'
                    }`}
                  >
                    {ledger.explanation?.reconciles_to_zero ? 'Balanced' : 'Check totals'}
                  </span>
                </div>

                {/* Member balance cards */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {ledger.member_balances.map((mb) => (
                    <div key={mb.user_id} className="slate-card p-5">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-bold text-slate-900 dark:text-white">
                              {mb.user?.full_name}
                            </p>
                            {mb.user?.is_placeholder && (
                              <StatusBadge
                                status={mb.user.email?.endsWith('@guest.slate.local') ? 'guest' : 'unregistered'}
                                label={mb.user.email?.endsWith('@guest.slate.local') ? 'Guest' : 'Unregistered'}
                              />
                            )}
                          </div>
                          {mb.user?.email && !mb.user.email.endsWith('@guest.slate.local') && (
                            <p className="text-xs text-slate-500">{mb.user.email}</p>
                          )}
                        </div>
                        <StatusBadge status={mb.status} />
                      </div>
                      <p
                        className={`tabular-nums mt-4 text-2xl font-bold ${
                          mb.net_balance_minor > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : mb.net_balance_minor < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {mb.net_balance_minor > 0 ? '+' : ''}
                        {formatCurrency(mb.net_balance, ledger.currency)}
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <div>
                          <span className="block">Paid</span>
                          <strong className="tabular-nums text-slate-800 dark:text-slate-200">
                            {formatCurrency(mb.total_paid, ledger.currency)}
                          </strong>
                        </div>
                        <div>
                          <span className="block">Share</span>
                          <strong className="tabular-nums text-slate-800 dark:text-slate-200">
                            {formatCurrency(mb.total_share, ledger.currency)}
                          </strong>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Simplified Settlement Plan */}
                <div className="slate-card p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Suggested Simplified Settlements ({ledger.currency})
                      </h3>
                      <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                        {ledger.explanation?.summary}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {ledger.explanation?.transactions_saved > 0 && (
                        <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          {ledger.explanation.transactions_saved}{' '}
                          {ledger.explanation.transactions_saved === 1 ? 'payment' : 'payments'} saved
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(buildWhatsAppSummary(group, balances));
                            toast.success('Summary copied for WhatsApp!');
                          } catch {
                            toast.error('Could not copy summary.');
                          }
                        }}
                        className="btn-secondary px-2.5 py-1 text-xs"
                      >
                        <Copy className="h-3.5 w-3.5" /> Copy Summary
                      </button>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(buildWhatsAppSummary(group, balances))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary px-2.5 py-1 text-xs"
                      >
                        <Share2 className="h-3.5 w-3.5 text-green-600 dark:text-green-400" /> WhatsApp
                      </a>
                    </div>
                  </div>

                  {ledger.simplified_settlements.length === 0 ? (
                    <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                      <CheckCircle2 className="h-5 w-5" /> Everyone is settled in {ledger.currency}!
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {ledger.simplified_settlements.map((tr, idx) => (
                        <div
                          key={idx}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center dark:border-slate-700 dark:bg-navy-950/60"
                        >
                          <div>
                            <p className="text-sm font-bold text-slate-900 dark:text-white">
                              {tr.from_user?.full_name}{' '}
                              <span className="mx-1.5 text-emerald-600">→</span>{' '}
                              {tr.to_user?.full_name}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {tr.reason}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="tabular-nums mr-1 text-base font-bold text-emerald-700 dark:text-emerald-400">
                              {formatCurrency(tr.amount, tr.currency)}
                            </span>
                            {tr.currency === 'INR' && (
                              <button
                                type="button"
                                onClick={() => setUpiTransfer(tr)}
                                className="btn-secondary px-3 py-1.5 text-xs"
                                title="Pay with UPI QR code or GPay / PhonePe / Paytm"
                              >
                                <QrCode className="h-3.5 w-3.5" />
                                Pay via UPI
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setSettlementPrefill(tr);
                                setShowSettlementModal(true);
                              }}
                              className="btn-primary px-3 py-1.5 text-xs"
                            >
                              Record Payment
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {ledger.explanation?.steps?.length > 0 && (
                    <details className="mt-5 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                      <summary className="cursor-pointer font-semibold text-slate-600 dark:text-slate-300">
                        View calculation explanation ({ledger.explanation.steps.length}{' '}
                        {ledger.explanation.steps.length === 1 ? 'step' : 'steps'})
                      </summary>
                      <ol className="mt-2.5 list-decimal space-y-1.5 pl-5 text-slate-500 dark:text-slate-400">
                        {ledger.explanation.steps.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ol>
                    </details>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: SETTLEMENTS */}
      {tab === 'settlements' && (
        <div className="space-y-4">
          {settlements.length === 0 ? (
            <EmptyState
              icon={ArrowLeftRight}
              title="No settlement records yet"
              description="Record a payment from the Balances tab or click Record Payment to track settlements."
              action={
                <button
                  onClick={() => {
                    setSettlementPrefill(null);
                    setShowSettlementModal(true);
                  }}
                  className="btn-primary"
                >
                  Record Payment
                </button>
              }
            />
          ) : (
            <div className="space-y-3">
              {settlements.map((s) => (
                <div key={s.id} className="slate-card p-5">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={s.status} />
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {s.from_user?.full_name} → {s.to_user?.full_name}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {s.payment_method || 'Recorded Payment'} · {formatDateTime(s.created_at, tz)}
                        {s.reference_note ? ` · ${s.reference_note}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="tabular-nums text-lg font-bold text-slate-900 dark:text-white">
                        {formatCurrency(s.amount, s.currency)}
                      </span>
                      {s.status === 'pending' && (
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleCompleteSettlement(s.id)}
                            className="btn-primary px-3 py-1.5 text-xs"
                          >
                            <Check className="h-3.5 w-3.5" /> Complete
                          </button>
                          <button
                            onClick={() => handleCancelSettlement(s.id)}
                            className="btn-secondary px-3 py-1.5 text-xs text-rose-600 dark:text-rose-400"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: MEMBERS & INVITES */}
      {tab === 'members' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="slate-card p-5 lg:col-span-7">
            <h3 className="mb-4 text-base font-bold text-slate-900 dark:text-white">
              Group Members ({group.members.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {group.members.map((m) => {
                const isEditingThis = editingMemberId === m.user_id;
                return (
                  <div key={m.user_id} className="py-3">
                    {isEditingThis ? (
                      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#111113]">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            className="slate-input py-1.5 text-xs"
                            value={editMemberName}
                            onChange={(e) => setEditMemberName(e.target.value)}
                            placeholder="Display name"
                          />
                          <input
                            type="email"
                            className="slate-input py-1.5 text-xs"
                            value={editMemberEmail}
                            onChange={(e) => setEditMemberEmail(e.target.value)}
                            placeholder="Email (optional)"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingMemberId(null)}
                            className="btn-secondary px-2.5 py-1 text-xs"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={savingMemberEdit}
                            onClick={() => handleSaveMemberEdit(m.user_id)}
                            className="btn-primary px-3 py-1 text-xs"
                          >
                            {savingMemberEdit ? 'Saving...' : 'Save'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {m.full_name}{' '}
                            {m.username && (
                              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                @{m.username}
                              </span>
                            )}{' '}
                            {m.user_id === user?.id && (
                              <span className="text-xs text-slate-400">(You)</span>
                            )}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {m.is_guest
                              ? 'Guest member (no email added yet)'
                              : `${m.email} · ${m.country} · ${m.preferred_currency}`}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {m.is_placeholder ? (
                            <StatusBadge status={m.is_guest ? 'guest' : 'unregistered'} />
                          ) : (
                            <StatusBadge status={m.role} />
                          )}
                          {m.is_placeholder && canManage && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMemberId(m.user_id);
                                setEditMemberName(m.full_name || '');
                                setEditMemberEmail(m.is_guest ? '' : m.email || '');
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                              title="Edit name or email"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {m.role !== 'owner' && (canManage || m.user_id === user?.id) && (
                            <button
                              type="button"
                              onClick={() => setRemovingMember(m)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/20"
                              title={m.user_id === user?.id ? 'Leave group' : 'Remove member'}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-5 lg:col-span-5">
            {canManage ? (
              <>
                <div className="slate-card p-5">
                  <h3 className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <UserPlus className="h-4 w-4 text-emerald-600" /> Add or Invite Member
                  </h3>
                  <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                    Add by email, @username, or name.
                  </p>
                  <form onSubmit={handleAddMember} className="flex gap-2">
                    <input
                      type="text"
                      className="slate-input"
                      value={memberEmail}
                      onChange={(e) => setMemberEmail(e.target.value)}
                      placeholder="Email, @username, or name"
                      required
                    />
                    <button type="submit" className="btn-navy shrink-0">
                      Add / Invite
                    </button>
                  </form>

                  {latestMemberInvite && (
                    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs dark:border-emerald-500/30 dark:bg-emerald-500/10">
                      <p className="mb-1.5 font-medium text-emerald-900 dark:text-emerald-200">
                        {latestMemberInvite.emailSent
                          ? `Invite email sent to ${latestMemberInvite.label}! Backup link:`
                          : `Share link with ${latestMemberInvite.label}:`}
                      </p>
                      <div className="flex items-center gap-1.5">
                        <input
                          readOnly
                          value={latestMemberInvite.url}
                          className="slate-input flex-1 py-1 text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => handleCopyText(latestMemberInvite.url)}
                          className="btn-secondary px-2 py-1"
                          title="Copy invite link"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(
                            `Join my SLATE group "${group.name}": ${latestMemberInvite.url}`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary px-2 py-1"
                          title="Share on WhatsApp"
                        >
                          <Share2 className="h-3.5 w-3.5 text-green-600 dark:text-green-400" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                <div className="slate-card p-5">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Link2 className="h-4 w-4 text-emerald-600" /> Generate Invite Link
                  </h3>
                  <form onSubmit={handleCreateInvite} className="space-y-3">
                    <input
                      type="email"
                      className="slate-input"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="Optional email lock (leave empty for shareable link)"
                    />
                    <button type="submit" className="btn-primary w-full">
                      Create Secure Invite Link
                    </button>
                  </form>

                  {latestInviteUrl && (
                    <div className="mt-4 rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] p-3.5 dark:border-[#2A2A2F] dark:bg-[#111113]">
                      <p className="mb-2 text-xs font-medium text-[#111111] dark:text-neutral-200">
                        Share this link or scan QR (expires in 7 days):
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          readOnly
                          value={latestInviteUrl}
                          className="slate-input flex-1 py-1.5 text-xs"
                        />
                        <button type="button" onClick={copyInvite} className="btn-secondary px-2.5 py-1.5">
                          {copiedInvite ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                        </button>
                      </div>
                      <div className="mt-3 flex flex-col items-center rounded-lg border border-[#E5E5E2] bg-white p-3.5 dark:border-[#26262A]">
                        <QRCodeSVG
                          value={latestInviteUrl}
                          size={140}
                          level="M"
                          bgColor="#FFFFFF"
                          fgColor="#111111"
                        />
                        <p className="mt-2 text-[11px] text-neutral-500">
                          Scan to preview &amp; tap Accept
                        </p>
                      </div>
                    </div>
                  )}

                  {group.pending_invitations?.length > 0 && (
                    <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Active Pending Invitations ({group.pending_invitations.length})
                      </p>
                      <div className="space-y-2">
                        {group.pending_invitations.map((inv) => (
                          <div
                            key={inv.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-800 dark:text-slate-200">
                                {inv.invited_email || 'Shareable link'}
                              </p>
                              <p className="text-slate-400">
                                Uses: {inv.use_count}/{inv.max_uses} · Expires {formatDate(inv.expires_at, tz)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRevokeInvite(inv.id)}
                              className="shrink-0 rounded-lg px-2 py-1 font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                            >
                              Revoke
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="slate-card p-5 text-sm text-slate-500 dark:text-slate-400">
                Only group owners and admins can add members or create invitation links.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: ACTIVITY */}
      {tab === 'activity' && (
        <div className="slate-card p-5">
          <h3 className="mb-4 text-base font-bold text-slate-900 dark:text-white">
            Group Activity History
          </h3>
          {activity.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">No recorded activity yet.</p>
          ) : (
            <div className="space-y-4">
              {activity.map((act) => (
                <div key={act.id} className="flex items-start gap-3 border-l-2 border-emerald-500/40 pl-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-slate-800 dark:text-slate-200">{act.summary}</p>
                    <p className="text-xs text-slate-400">
                      {formatDateTime(act.created_at, tz)} · {formatRelativeTime(act.created_at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <GroupModal
        open={showEditGroup}
        onClose={() => setShowEditGroup(false)}
        initialGroup={group}
        onSaved={loadAll}
        onGroupUpdated={(updated) => {
          setGroup(updated);
          loadAll();
        }}
        onRequestRemoveMember={(m) => setRemovingMember(m)}
      />
      <ExpenseModal
        open={showExpenseModal}
        onClose={() => {
          setShowExpenseModal(false);
          setEditingExpense(null);
          setExpenseMagicSeed('');
        }}
        onSaved={loadAll}
        onGroupUpdated={(updated) => {
          setGroup(updated);
          loadAll();
        }}
        groups={[group]}
        defaultGroupId={group.id}
        initialExpense={editingExpense}
        initialMagicText={expenseMagicSeed}
      />
      <ExpenseDetailDrawer
        expense={drawerExpense}
        timezone={tz}
        onClose={() => setDrawerExpense(null)}
        onEdit={(exp) => {
          setDrawerExpense(null);
          setEditingExpense(exp);
          setExpenseMagicSeed('');
          setShowExpenseModal(true);
        }}
        onDelete={(exp) => {
          setDrawerExpense(null);
          setDeletingExpense(exp);
        }}
      />
      <RemoveMemberModal
        open={Boolean(removingMember)}
        onClose={() => setRemovingMember(null)}
        group={group}
        member={removingMember}
        isSelf={removingMember?.user_id === user?.id}
        onRemoved={({ leftGroup }) => {
          if (leftGroup) navigate('/groups');
          else loadAll();
        }}
        onSettleRequested={(prefill) => {
          setSettlementMagicSeed('');
          setSettlementPrefill(prefill);
          setShowSettlementModal(true);
        }}
      />
      <SettlementModal
        open={showSettlementModal}
        onClose={() => {
          setShowSettlementModal(false);
          setSettlementPrefill(null);
          setSettlementMagicSeed('');
        }}
        onSaved={loadAll}
        group={group}
        prefill={settlementPrefill}
        initialQuickText={settlementMagicSeed}
      />
      <UpiPaymentModal
        open={Boolean(upiTransfer)}
        onClose={() => setUpiTransfer(null)}
        transfer={upiTransfer}
        groupName={group.name}
        onRecordPayment={(tr, method) => {
          setSettlementPrefill({ ...tr, payment_method: method });
          setShowSettlementModal(true);
        }}
      />
      <ConfirmDialog
        open={showDeleteGroup}
        onClose={() => setShowDeleteGroup(false)}
        onConfirm={handleDeleteGroup}
        title="Delete group?"
        message={`This will permanently delete "${group.name}", all of its expenses, balances, and settlement history. This action cannot be undone.`}
        confirmLabel="Delete Group"
        loading={actionBusy}
      />
      <ConfirmDialog
        open={Boolean(deletingExpense)}
        onClose={() => setDeletingExpense(null)}
        onConfirm={handleDeleteExpense}
        title="Delete expense?"
        message={`Delete "${deletingExpense?.title}"? Group balances will be recalculated automatically.`}
        confirmLabel="Delete Expense"
        loading={actionBusy}
      />
    </Layout>
  );
}
