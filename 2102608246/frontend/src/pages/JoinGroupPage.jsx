import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, CheckCircle2, Users, X, XCircle } from 'lucide-react';
import BrandMark from '../components/BrandMark';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../lib/format';

export default function JoinGroupPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const tz = user?.preferences?.timezone || 'UTC';

  const [state, setState] = useState({ status: 'loading', invite: null, message: '', groupId: null });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    api
      .previewInvitation(token)
      .then((invite) => {
        if (invite.already_member) {
          setState({
            status: 'accepted',
            invite,
            message: `You are already a member of "${invite.group_name}".`,
            groupId: invite.group_id,
          });
        } else {
          setState({ status: 'pending', invite, message: '', groupId: invite.group_id });
        }
      })
      .catch((err) => {
        setState({
          status: 'error',
          invite: null,
          message: err.message || 'This invitation link is invalid or expired.',
          groupId: null,
        });
      });
  }, [token]);

  const handleAccept = async () => {
    setBusy(true);
    try {
      const res = await api.acceptInvitation(token);
      window.dispatchEvent(new Event('slate:notifications-updated'));
      setState({
        status: 'accepted',
        invite: state.invite,
        message: res.message || `Joined "${res.group_name}"!`,
        groupId: res.group_id,
      });
    } catch (err) {
      setState({
        status: 'error',
        invite: null,
        message: err.message || 'Could not accept invitation.',
        groupId: null,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDecline = async () => {
    setBusy(true);
    try {
      await api.declineInvitation(token);
      window.dispatchEvent(new Event('slate:notifications-updated'));
      setState({
        status: 'declined',
        invite: state.invite,
        message: 'You declined this group invitation and were not added.',
        groupId: null,
      });
    } catch (err) {
      setState({
        status: 'error',
        invite: null,
        message: err.message || 'Could not decline invitation.',
        groupId: null,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 dark:bg-navy-950">
      <div className="slate-card w-full max-w-md p-8 text-center">
        <div className="mb-6 flex justify-center">
          <BrandMark size={38} />
        </div>

        {state.status === 'loading' && (
          <>
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#111111] border-t-transparent dark:border-[#F4F4F5] dark:border-t-transparent" />
            <p className="mt-4 text-sm text-slate-500">Loading group invitation...</p>
          </>
        )}

        {state.status === 'pending' && state.invite && (
          <>
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Users className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Group Invitation
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              <strong>{state.invite.invited_by_name}</strong> invited you to join:
            </p>
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-navy-950">
              <p className="text-base font-bold text-slate-900 dark:text-white">
                {state.invite.group_name}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {state.invite.group_category} · {state.invite.default_currency} · Expires{' '}
                {formatDate(state.invite.expires_at, tz)}
              </p>
            </div>
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              You will only be added to this group if you click Accept.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                onClick={handleDecline}
                disabled={busy}
                className="btn-secondary flex-1 text-rose-600 dark:text-rose-400"
              >
                <X className="h-4 w-4" /> Decline
              </button>
              <button
                onClick={handleAccept}
                disabled={busy}
                className="btn-primary flex-1"
              >
                <Check className="h-4 w-4" /> {busy ? 'Joining...' : 'Accept & Join'}
              </button>
            </div>
          </>
        )}

        {state.status === 'accepted' && (
          <>
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
            <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
              Welcome to the group!
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{state.message}</p>
            <button
              onClick={() => navigate(`/groups/${state.groupId}`)}
              className="btn-primary mt-6 w-full"
            >
              Go to Group
            </button>
          </>
        )}

        {state.status === 'declined' && (
          <>
            <XCircle className="mx-auto h-12 w-12 text-slate-400" />
            <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
              Invitation Declined
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{state.message}</p>
            <Link to="/groups" className="btn-secondary mt-6 w-full">
              Back to Groups
            </Link>
          </>
        )}

        {state.status === 'error' && (
          <>
            <XCircle className="mx-auto h-12 w-12 text-rose-500" />
            <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
              Invitation Unavailable
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{state.message}</p>
            <Link to="/groups" className="btn-secondary mt-6 w-full">
              Back to Groups
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
