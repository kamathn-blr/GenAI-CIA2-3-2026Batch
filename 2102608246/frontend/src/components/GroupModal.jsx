import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Pencil,
  Share2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { CURRENCIES, GROUP_CATEGORIES } from '../lib/constants';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Modal from './Modal';
import StatusBadge from './StatusBadge';

export default function GroupModal({
  open,
  onClose,
  onSaved,
  onRequestRemoveMember,
  onGroupUpdated,
  initialGroup = null,
}) {
  const { user } = useAuth();
  const toast = useToast();
  const isEdit = Boolean(initialGroup);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Travel');
  const [defaultCurrency, setDefaultCurrency] = useState(user?.preferred_currency || 'INR');
  const [memberEmails, setMemberEmails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Direct member management inside Edit Group
  const [liveGroup, setLiveGroup] = useState(initialGroup);
  const [newMemberInput, setNewMemberInput] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [memberError, setMemberError] = useState('');
  const [latestInvite, setLatestInvite] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Inline edit for placeholder/guest member name or email
  const [editingMemberId, setEditingMemberId] = useState(null);
  const [editMemberName, setEditMemberName] = useState('');
  const [editMemberEmail, setEditMemberEmail] = useState('');
  const [savingMemberEdit, setSavingMemberEdit] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setMemberError('');
    setNewMemberInput('');
    setLatestInvite(null);
    setCopiedLink(false);
    setEditingMemberId(null);
    setLiveGroup(initialGroup);

    if (initialGroup) {
      setName(initialGroup.name || '');
      setDescription(initialGroup.description || '');
      setCategory(initialGroup.category || 'Other');
      setDefaultCurrency(initialGroup.default_currency || 'INR');
      setMemberEmails('');
    } else {
      setName('');
      setDescription('');
      setCategory('Travel');
      setDefaultCurrency(user?.preferred_currency || 'INR');
      setMemberEmails('');
    }
    // Only reset form fields when opening the modal or switching to a different group
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialGroup?.id, user?.preferred_currency]);

  // Keep member list synced when parent refreshes group data without wiping unsaved form edits or invite link banner
  useEffect(() => {
    if (!open || !initialGroup?.id) return;
    setLiveGroup((prev) => (prev && prev.id === initialGroup.id ? initialGroup : prev));
  }, [open, initialGroup]);

  const members = liveGroup?.members || [];
  const pendingInvitations = (liveGroup?.pending_invitations || []).filter((inv) => {
    if (!inv.invited_email) return true;
    return !members.some((m) => (m.email || '').toLowerCase() === inv.invited_email.toLowerCase());
  });

  const handleAddMemberDirectly = async () => {
    const raw = newMemberInput.trim();
    if (!raw || !liveGroup) return;
    setMemberError('');
    setAddingMember(true);
    try {
      const looksLikeEmailOrHandle = raw.includes('@');
      const payload = looksLikeEmailOrHandle
        ? { identifier: raw, role: 'member' }
        : { full_name: raw, role: 'member' };
      const updated = await api.addMember(liveGroup.id, payload);
      setLiveGroup(updated);
      onGroupUpdated?.(updated);
      setNewMemberInput('');
      if (updated.invite_url) {
        setLatestInvite({ label: raw, url: updated.invite_url, emailSent: Boolean(updated.email_sent) });
      }
      toast.success(updated.message || `Added ${raw}.`);
    } catch (err) {
      setMemberError(err.message || 'Could not add member.');
    } finally {
      setAddingMember(false);
    }
  };

  const handleStartEditMember = (m) => {
    setEditingMemberId(m.user_id);
    setEditMemberName(m.full_name || '');
    setEditMemberEmail(m.is_guest ? '' : m.email || '');
    setMemberError('');
  };

  const handleSaveMemberEdit = async (memberUserId) => {
    if (!liveGroup || !editMemberName.trim()) return;
    setSavingMemberEdit(true);
    setMemberError('');
    try {
      const payload = { full_name: editMemberName.trim() };
      if (editMemberEmail.trim()) payload.email = editMemberEmail.trim();
      const updated = await api.updateMember(liveGroup.id, memberUserId, payload);
      setLiveGroup(updated);
      onGroupUpdated?.(updated);
      setEditingMemberId(null);
      if (updated.invite_url) {
        setLatestInvite({
          label: editMemberEmail.trim() || editMemberName.trim(),
          url: updated.invite_url,
          emailSent: Boolean(updated.email_sent),
        });
      }
      toast.success(
        updated.email_sent
          ? `Updated member and sent an invite email to ${editMemberEmail.trim()}.`
          : 'Updated member details.'
      );
    } catch (err) {
      setMemberError(err.message || 'Could not update member.');
    } finally {
      setSavingMemberEdit(false);
    }
  };

  const handleRevokeInvite = async (invitationId) => {
    if (!liveGroup) return;
    try {
      await api.revokeInvitation(liveGroup.id, invitationId);
      const refreshed = await api.getGroup(liveGroup.id);
      setLiveGroup(refreshed);
      onGroupUpdated?.(refreshed);
      toast.info('Invitation revoked.');
    } catch (err) {
      setMemberError(err.message || 'Could not revoke invitation.');
    }
  };

  const copyInviteUrl = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      toast.error('Could not copy link.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Group name must be at least 2 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (isEdit) {
        const updated = await api.updateGroup(initialGroup.id, {
          name: name.trim(),
          description: description.trim(),
          category,
          default_currency: defaultCurrency,
        });
        toast.success(`Updated group "${updated.name}".`);
        onSaved?.(updated);
      } else {
        const emails = memberEmails
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const created = await api.createGroup({
          name: name.trim(),
          description: description.trim() || null,
          category,
          default_currency: defaultCurrency,
          member_identifiers: emails,
        });
        const emailNote =
          created.emails_sent_count > 0
            ? ` Sent ${created.emails_sent_count} invite ${created.emails_sent_count === 1 ? 'email' : 'emails'}.`
            : '';
        if (created.added_unregistered_emails?.length && created.invited_emails?.length) {
          toast.success(
            `Added ${created.added_unregistered_emails.length} unregistered ${
              created.added_unregistered_emails.length === 1 ? 'email' : 'emails'
            } and invited ${created.invited_emails.length} ${
              created.invited_emails.length === 1 ? 'user' : 'users'
            }.${emailNote}`
          );
        } else if (created.added_unregistered_emails?.length) {
          toast.success(
            `Group created. Added ${created.added_unregistered_emails.join(', ')}.${emailNote}`
          );
        } else if (created.invited_emails?.length) {
          toast.success(
            `Group "${created.name}" created. ${created.invited_emails.length === 1 ? 'Invitation' : 'Invitations'} sent.${emailNote}`
          );
        } else if (created.unregistered_emails?.length) {
          toast.info(
            `Group created! Check unrecognized entries (${created.unregistered_emails.join(
              ', '
            )}) — use full email addresses to add unregistered friends.`,
            'Member note'
          );
        } else {
          toast.success(`Created group "${created.name}".`);
        }
        onSaved?.(created);
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save group.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit Group & Members' : 'Create New Group'}
      subtitle={
        isEdit
          ? 'Update group details, add people by email / @username / name, or remove members.'
          : 'Create a group and invite members by email or @username.'
      }
      maxWidth={isEdit ? 'max-w-xl' : 'max-w-lg'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}

        <div>
          <label className="slate-label">Group Name</label>
          <input
            className="slate-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Tokyo Trip 2027, Apartment 4B"
            required
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="slate-label">Category</label>
            <select
              className="slate-input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {GROUP_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="slate-label">Default Currency</label>
            <select
              className="slate-input"
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value)}
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name} ({c.symbol})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="slate-label">Description (optional)</label>
          <textarea
            className="slate-input min-h-[68px]"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Context, dates, or shared budget notes..."
          />
        </div>

        {!isEdit && (
          <div>
            <label className="slate-label">Members (optional)</label>
            <input
              className="slate-input"
              value={memberEmails}
              onChange={(e) => setMemberEmails(e.target.value)}
              placeholder="name@example.com, @username"
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Separate multiple entries with commas.
            </p>
          </div>
        )}

        {/* DIRECT MEMBER MANAGEMENT INSIDE EDIT GROUP */}
        {isEdit && liveGroup && (
          <div className="space-y-3 rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 dark:border-[#2A2A2F] dark:bg-[#111113]">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                <Users className="h-3.5 w-3.5" />
                Members ({members.length})
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Add by email, @username, or name
              </span>
            </div>

            {memberError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {memberError}
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="text"
                className="slate-input flex-1 py-1.5 text-xs"
                value={newMemberInput}
                onChange={(e) => setNewMemberInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddMemberDirectly();
                  }
                }}
                placeholder="Email, @username, or name"
              />
              <button
                type="button"
                onClick={handleAddMemberDirectly}
                disabled={addingMember || !newMemberInput.trim()}
                className="btn-primary shrink-0 px-3 py-1.5 text-xs"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {addingMember ? 'Adding...' : 'Add'}
              </button>
            </div>

            {latestInvite && (
              <div className="rounded-xl border border-emerald-200 bg-white p-2.5 text-xs dark:border-emerald-500/30 dark:bg-[#161618]">
                <p className="mb-1.5 font-medium text-emerald-800 dark:text-emerald-300">
                  {latestInvite.emailSent
                    ? `Invite email sent to ${latestInvite.label}! You can also share the link:`
                    : `Share invite link with ${latestInvite.label}:`}
                </p>
                <div className="flex items-center gap-1.5">
                  <input readOnly value={latestInvite.url} className="slate-input flex-1 py-1 text-[11px]" />
                  <button
                    type="button"
                    onClick={() => copyInviteUrl(latestInvite.url)}
                    className="btn-secondary px-2 py-1 text-xs"
                    title="Copy invite link"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Join my SLATE group "${liveGroup.name}": ${latestInvite.url}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary px-2 py-1 text-xs"
                    title="Share on WhatsApp"
                  >
                    <Share2 className="h-3.5 w-3.5 text-green-600 dark:text-green-400" />
                  </a>
                </div>
              </div>
            )}

            <div className="max-h-52 divide-y divide-slate-200/70 overflow-y-auto rounded-xl border border-[#E5E5E2] bg-white px-3 dark:divide-slate-800 dark:border-[#26262A] dark:bg-[#161618]">
              {members.map((m) => {
                const isEditingThis = editingMemberId === m.user_id;
                return (
                  <div key={m.user_id} className="py-2.5">
                    {isEditingThis ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            className="slate-input py-1 text-xs"
                            value={editMemberName}
                            onChange={(e) => setEditMemberName(e.target.value)}
                            placeholder="Display name"
                          />
                          <input
                            type="email"
                            className="slate-input py-1 text-xs"
                            value={editMemberEmail}
                            onChange={(e) => setEditMemberEmail(e.target.value)}
                            placeholder="Email (optional)"
                          />
                        </div>
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingMemberId(null)}
                            className="rounded-md px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <X className="inline h-3 w-3" /> Cancel
                          </button>
                          <button
                            type="button"
                            disabled={savingMemberEdit}
                            onClick={() => handleSaveMemberEdit(m.user_id)}
                            className="btn-primary px-2.5 py-1 text-[11px]"
                          >
                            {savingMemberEdit ? 'Saving...' : 'Save'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                              {m.full_name}
                            </span>
                            {m.user_id === user?.id && (
                              <span className="text-[10px] text-slate-400">(You)</span>
                            )}
                            {m.is_placeholder ? (
                              <StatusBadge status={m.is_guest ? 'guest' : 'unregistered'} />
                            ) : (
                              <StatusBadge status={m.role} />
                            )}
                          </div>
                          {!m.is_guest && (
                            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {m.email}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {m.is_placeholder && (
                            <button
                              type="button"
                              onClick={() => handleStartEditMember(m)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                              title="Edit name or email"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {m.role !== 'owner' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (onRequestRemoveMember) {
                                  onClose();
                                  onRequestRemoveMember(m);
                                }
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/20 dark:hover:text-rose-400"
                              title={m.user_id === user?.id ? 'Leave group' : 'Remove member'}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {pendingInvitations.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Pending Invites ({pendingInvitations.length})
                </p>
                {pendingInvitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-sky-200/80 bg-white px-2.5 py-1.5 text-[11px] dark:border-sky-500/30 dark:bg-[#161618]"
                  >
                    <span className="truncate text-slate-700 dark:text-slate-200">
                      {inv.invited_email || 'Shareable link'}
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      <StatusBadge status="invited" label="Pending" />
                      <button
                        type="button"
                        onClick={() => handleRevokeInvite(inv.id)}
                        className="font-semibold text-rose-600 hover:underline dark:text-rose-400"
                      >
                        Revoke
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Group'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
