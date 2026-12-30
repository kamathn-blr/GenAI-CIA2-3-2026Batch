import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Mail,
  Mic,
  MicOff,
  ScanLine,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { CURRENCIES, EXPENSE_CATEGORIES, SPLIT_METHODS } from '../lib/constants';
import { formatCurrency, getCurrencyMinorUnits, getInitials } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useVoiceInput } from '../hooks/useVoiceInput';
import Modal from './Modal';

function memberDisplayTag(m) {
  if (!m?.is_placeholder) return null;
  return m.is_guest ? 'Guest' : 'Unregistered';
}

export default function ExpenseModal({
  open,
  onClose,
  onSaved,
  onGroupUpdated,
  groups = [],
  defaultGroupId = null,
  initialExpense = null,
  initialMagicText = '',
}) {
  const { user } = useAuth();
  const toast = useToast();
  const isEdit = Boolean(initialExpense);

  // 'ai' is the default option when adding a new expense; 'manual' when editing.
  const [entryMode, setEntryMode] = useState(isEdit ? 'manual' : 'ai');
  const [groupOverrides, setGroupOverrides] = useState({});

  const [groupId, setGroupId] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [category, setCategory] = useState('Food');
  const [paidById, setPaidById] = useState('');
  const [expenseDate, setExpenseDate] = useState('');
  const [recurrence, setRecurrence] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [splitMethod, setSplitMethod] = useState('equal');
  const [convertToGroup, setConvertToGroup] = useState(true);

  // Per-member split state: { [userId]: { included: bool, value: string, label: string } }
  const [allocMap, setAllocMap] = useState({});
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // AI Quick Add & Receipt Scanner state
  const receiptInputRef = useRef(null);
  const magicInputRef = useRef(null);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [itemAssignees, setItemAssignees] = useState({});
  const [magicText, setMagicText] = useState('');
  const [parsingMagic, setParsingMagic] = useState(false);
  const [aiParsed, setAiParsed] = useState(false);
  const [aiUsedFallback, setAiUsedFallback] = useState(false);

  // Unmatched person resolution state
  // unresolvedNames: [{ name: string, isPayer: bool, emailInput: string, mapToId: string, mode: 'create' | 'map' }]
  const [unresolvedNames, setUnresolvedNames] = useState([]);
  const [resolvingName, setResolvingName] = useState('');

  const effectiveGroups = useMemo(
    () => groups.map((g) => groupOverrides[g.id] || g),
    [groups, groupOverrides]
  );

  const selectedGroup = useMemo(
    () => effectiveGroups.find((g) => String(g.id) === String(groupId)) || null,
    [effectiveGroups, groupId]
  );

  const members = useMemo(() => selectedGroup?.members || [], [selectedGroup]);

  const pendingInvitedEmails = useMemo(() => {
    const memberEmails = new Set(members.map((m) => (m.email || '').toLowerCase()));
    return (selectedGroup?.pending_invitations || [])
      .map((inv) => inv.invited_email)
      .filter((em) => em && !memberEmails.has(em.toLowerCase()));
  }, [selectedGroup, members]);

  const resetAiAndScanner = () => {
    setScanning(false);
    setScanResult(null);
    setItemAssignees({});
    setMagicText('');
    setParsingMagic(false);
    setAiParsed(false);
    setAiUsedFallback(false);
    setUnresolvedNames([]);
    setResolvingName('');
    if (receiptInputRef.current) receiptInputRef.current.value = '';
  };

  useEffect(() => {
    if (!open) return;
    setError('');
    setPreview(null);
    setPreviewError('');
    setGroupOverrides({});
    resetAiAndScanner();

    if (initialExpense) {
      setEntryMode('manual');
      setGroupId(String(initialExpense.group_id));
      setTitle(initialExpense.title || '');
      setAmount(initialExpense.amount || '');
      setCurrency(initialExpense.currency || 'INR');
      setCategory(initialExpense.category || 'Other');
      setPaidById(String(initialExpense.paid_by_id));
      setExpenseDate(
        initialExpense.expense_date
          ? new Date(initialExpense.expense_date).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10)
      );
      setDescription(initialExpense.description || '');
      setNotes(initialExpense.notes || '');
      setRecurrence(initialExpense.recurrence_frequency || '');
      setSplitMethod(initialExpense.split_method || 'equal');
      setConvertToGroup(true);

      const grp = groups.find((g) => g.id === initialExpense.group_id);
      const nextMap = {};
      (grp?.members || []).forEach((m) => {
        const existing = initialExpense.allocations?.find((a) => a.user_id === m.user_id);
        nextMap[m.user_id] = {
          included: Boolean(existing),
          value:
            existing && initialExpense.split_method !== 'equal'
              ? String(existing.input_value ?? existing.share_amount ?? '')
              : '',
          label: existing?.label || '',
        };
      });
      setAllocMap(nextMap);
    } else {
      setEntryMode('ai');
      const targetGid = defaultGroupId || groups[0]?.id || '';
      const grp = groups.find((g) => String(g.id) === String(targetGid));
      setGroupId(targetGid ? String(targetGid) : '');
      setTitle('');
      setAmount('');
      setCurrency(grp?.default_currency || user?.preferred_currency || 'INR');
      setCategory('Food');
      setPaidById(
        grp?.members?.some((m) => m.user_id === user?.id)
          ? String(user.id)
          : String(grp?.members?.[0]?.user_id || user?.id || '')
      );
      setExpenseDate(new Date().toISOString().slice(0, 10));
      setRecurrence('');
      setDescription('');
      setNotes('');
      setSplitMethod('equal');
      setConvertToGroup(true);

      const nextMap = {};
      (grp?.members || []).forEach((m) => {
        nextMap[m.user_id] = { included: true, value: '', label: '' };
      });
      setAllocMap(nextMap);

      const seededText = (initialMagicText || '').trim();
      let timer;
      if (seededText && targetGid) {
        setMagicText(seededText);
        timer = setTimeout(() => {
          handleMagicParse(seededText, {
            groupIdOverride: String(targetGid),
            membersOverride: grp?.members || [],
          });
        }, 40);
      } else {
        timer = setTimeout(() => magicInputRef.current?.focus(), 60);
      }
      return () => {
        if (timer) clearTimeout(timer);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialExpense?.id, defaultGroupId, user?.id, initialMagicText]);

  // If groups load asynchronously after modal opens in create mode, initialize the first group
  useEffect(() => {
    if (!open || isEdit || groupId || groups.length === 0) return;
    handleGroupChange(String(defaultGroupId || groups[0].id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, groupId, groups, defaultGroupId]);

  const handleGroupChange = (newGid) => {
    setGroupId(newGid);
    setUnresolvedNames([]);
    setAiParsed(false);
    const grp = effectiveGroups.find((g) => String(g.id) === String(newGid));
    if (grp) {
      setCurrency(grp.default_currency);
      setPaidById(
        grp.members.some((m) => m.user_id === user?.id)
          ? String(user.id)
          : String(grp.members[0]?.user_id || '')
      );
      const nextMap = {};
      grp.members.forEach((m) => {
        nextMap[m.user_id] = { included: true, value: '', label: '' };
      });
      setAllocMap(nextMap);
    }
  };

  const handleMagicParse = async (overrideText, opts = {}) => {
    const trimmed = (overrideText ?? magicText).trim();
    const targetGid = opts.groupIdOverride || groupId;
    const targetMembers = opts.membersOverride || members;
    if (!trimmed) {
      setError('Enter an expense description, e.g. "Dinner 1200 split equally".');
      return;
    }
    if (!targetGid) {
      setError('Please select a group first.');
      return;
    }
    setError('');
    setParsingMagic(true);
    try {
      const res = await api.parseExpense(targetGid, trimmed);
      if (res.title) setTitle(res.title);
      if (res.amount) setAmount(String(res.amount));
      if (res.currency) setCurrency(res.currency);
      if (res.category && EXPENSE_CATEGORIES.includes(res.category)) setCategory(res.category);
      if (res.date) setExpenseDate(res.date);
      if (res.paid_by_id) setPaidById(String(res.paid_by_id));
      if (res.notes) setNotes(res.notes);

      const matchedIds = new Set((res.participant_ids || []).map(Number));
      const nextMap = {};
      targetMembers.forEach((m) => {
        nextMap[m.user_id] = {
          included: matchedIds.has(m.user_id),
          value: '',
          label: '',
        };
      });
      setSplitMethod('equal');
      setAllocMap(nextMap);
      setAiParsed(true);
      setAiUsedFallback(Boolean(res.used_fallback));

      const rawUnmatched = Array.isArray(res.unmatched_names) ? res.unmatched_names : [];
      const defaultMapId = targetMembers[0]?.user_id ? String(targetMembers[0].user_id) : '';
      const payerNameLower = (res.paid_by_name || '').toLowerCase();
      setUnresolvedNames(
        rawUnmatched.map((name) => ({
          name,
          isPayer: Boolean(res.unmatched_payer && payerNameLower && name.toLowerCase() === payerNameLower),
          emailInput: '',
          mapToId: defaultMapId,
          mode: 'create',
        }))
      );

      if (rawUnmatched.length > 0) {
        toast.info(
          `Found ${rawUnmatched.length} ${rawUnmatched.length === 1 ? 'person' : 'people'} not in this group (${rawUnmatched.join(
            ', '
          )}). Create or map them below before adding.`,
          'Action needed'
        );
      } else {
        toast.success('Parsed! Review the split below and tap Add Expense.');
      }
    } catch (err) {
      setError(err.message || 'Could not parse that expense.');
    } finally {
      setParsingMagic(false);
    }
  };

  const updateUnresolved = (name, patch) => {
    setUnresolvedNames((prev) =>
      prev.map((item) => (item.name === name ? { ...item, ...patch } : item))
    );
  };

  const handleCreatePersonForUnmatched = async (entry) => {
    if (!groupId) return;
    setError('');
    setResolvingName(entry.name);
    try {
      const emailTrim = (entry.emailInput || '').trim();
      const payload = emailTrim
        ? { identifier: emailTrim, full_name: entry.name, role: 'member' }
        : { full_name: entry.name, role: 'member' };
      const updatedGroup = await api.addMember(groupId, payload);
      const newMember = updatedGroup.member;

      setGroupOverrides((prev) => ({ ...prev, [updatedGroup.id]: updatedGroup }));
      onGroupUpdated?.(updatedGroup);

      if (newMember) {
        setAllocMap((prev) => {
          const next = { ...prev };
          (updatedGroup.members || []).forEach((m) => {
            if (!next[m.user_id]) {
              next[m.user_id] = { included: m.user_id === newMember.user_id, value: '', label: '' };
            }
          });
          next[newMember.user_id] = { included: true, value: '', label: '' };
          return next;
        });
        if (entry.isPayer) {
          setPaidById(String(newMember.user_id));
        }
      }

      setUnresolvedNames((prev) => prev.filter((item) => item.name !== entry.name));
      if (updatedGroup.member_status === 'invited' && !newMember) {
        toast.info(
          updatedGroup.message ||
            `Invitation sent to ${emailTrim}. They will appear in splits once they accept.`,
          'Invite sent'
        );
      } else {
        toast.success(
          emailTrim
            ? `Added ${entry.name} (${emailTrim}) to the group and split.`
            : `Added guest "${entry.name}" to the group and split.`
        );
      }
    } catch (err) {
      setError(err.message || `Could not add "${entry.name}".`);
    } finally {
      setResolvingName('');
    }
  };

  const handleMapUnmatched = (entry) => {
    const targetId = Number(entry.mapToId);
    if (!targetId) return;
    const matchedMember = members.find((m) => m.user_id === targetId);
    setAllocMap((prev) => ({
      ...prev,
      [targetId]: { ...(prev[targetId] || { value: '', label: '' }), included: true },
    }));
    if (entry.isPayer) {
      setPaidById(String(targetId));
    }
    setUnresolvedNames((prev) => prev.filter((item) => item.name !== entry.name));
    toast.success(`Mapped "${entry.name}" → ${matchedMember?.full_name || 'member'}.`);
  };

  const voice = useVoiceInput({
    onResult: (transcript) => {
      setMagicText(transcript);
      handleMagicParse(transcript);
    },
  });

  const handleSkipUnmatched = (name) => {
    setUnresolvedNames((prev) => prev.filter((item) => item.name !== name));
  };

  const handleReceiptSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setScanning(true);
    try {
      const res = await api.scanReceipt(file);
      if (res.merchant) setTitle(res.merchant);
      if (res.total) setAmount(String(res.total));
      if (res.currency) setCurrency(res.currency);
      if (res.category && EXPENSE_CATEGORIES.includes(res.category)) setCategory(res.category);
      if (res.date) setExpenseDate(res.date);
      if (res.notes) setNotes(res.notes);
      setScanResult(res);
      setEntryMode('manual');

      const defaultIds = members.map((m) => m.user_id);
      const nextAssign = {};
      (res.items || []).forEach((it) => {
        nextAssign[it.id] = defaultIds;
      });
      setItemAssignees(nextAssign);
      toast.success(
        res.items?.length
          ? `Scanned ${res.items.length} ${res.items.length === 1 ? 'item' : 'items'} from receipt.`
          : 'Receipt details filled in!'
      );
    } catch (err) {
      setError(err.message || 'Could not scan receipt image.');
    } finally {
      setScanning(false);
      if (receiptInputRef.current) receiptInputRef.current.value = '';
    }
  };

  const toggleItemAssignee = (itemId, userId) => {
    setItemAssignees((prev) => {
      const cur = prev[itemId] || [];
      if (cur.includes(userId)) {
        return { ...prev, [itemId]: cur.length > 1 ? cur.filter((id) => id !== userId) : cur };
      }
      return { ...prev, [itemId]: [...cur, userId] };
    });
  };

  const applyItemizedSplit = () => {
    if (!scanResult?.items?.length || !members.length) return;
    const mu = getCurrencyMinorUnits(currency);
    const scale = 10 ** mu;

    const totalNum = Number(amount || scanResult.total || 0);
    const targetMinor = Math.round(totalNum * scale);
    if (!Number.isFinite(targetMinor) || targetMinor <= 0) {
      setError('Enter a valid total amount before applying itemized split.');
      return;
    }

    const rawByUser = {};
    members.forEach((m) => {
      rawByUser[m.user_id] = 0;
    });
    scanResult.items.forEach((it) => {
      const assigned = itemAssignees[it.id] || [];
      if (!assigned.length) return;
      const itemMinor = Number(it.amount || 0) * scale;
      const each = itemMinor / assigned.length;
      assigned.forEach((uid) => {
        if (rawByUser[uid] !== undefined) rawByUser[uid] += each;
      });
    });

    const rawSum = Object.values(rawByUser).reduce((a, b) => a + b, 0);
    if (rawSum <= 0) {
      setError('Assign at least one item to a member.');
      return;
    }

    const scaled = members.map((m) => ({
      user_id: m.user_id,
      raw: (rawByUser[m.user_id] / rawSum) * targetMinor,
    }));
    const floored = scaled.map((s) => ({ ...s, minor: Math.floor(s.raw) }));
    const remainder = targetMinor - floored.reduce((a, b) => a + b.minor, 0);
    const order = floored
      .map((s, idx) => ({ idx, frac: s.raw - s.minor }))
      .sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < remainder; i += 1) {
      floored[order[i % order.length].idx].minor += 1;
    }

    const nextMap = {};
    floored.forEach((row) => {
      nextMap[row.user_id] = {
        included: row.minor > 0,
        value: (row.minor / scale).toFixed(mu),
        label: '',
      };
    });
    setSplitMethod('exact');
    setAllocMap(nextMap);
    toast.success('Applied exact itemized split (tax/tip distributed proportionally).');
  };

  const fillEvenly = (method = splitMethod) => {
    const includedIds = members.filter((m) => allocMap[m.user_id]?.included).map((m) => m.user_id);
    const count = includedIds.length || 1;
    const totalNum = Number(amount);
    const minorUnits = getCurrencyMinorUnits(currency);

    setAllocMap((prev) => {
      const next = { ...prev };
      includedIds.forEach((uid, idx) => {
        const cur = next[uid] || { included: true, value: '', label: '' };
        if (method === 'percentage') {
          const base = Math.floor(10000 / count) / 100;
          const rem = (100 - base * count).toFixed(2);
          next[uid] = { ...cur, value: idx === 0 ? (base + Number(rem)).toFixed(2) : base.toFixed(2) };
        } else if (method === 'shares') {
          next[uid] = { ...cur, value: '1' };
        } else if (method === 'exact' || method === 'custom') {
          if (Number.isFinite(totalNum) && totalNum > 0) {
            const factor = Math.pow(10, minorUnits);
            const totalMinor = Math.round(totalNum * factor);
            const q = Math.floor(totalMinor / count);
            const r = totalMinor - q * count;
            const shareMinor = q + (idx < r ? 1 : 0);
            next[uid] = { ...cur, value: (shareMinor / factor).toFixed(minorUnits) };
          }
        }
      });
      return next;
    });
  };

  const clearSplitValues = () => {
    setAllocMap((prev) => {
      const next = { ...prev };
      members.forEach((m) => {
        const cur = next[m.user_id] || { included: true, value: '', label: '' };
        next[m.user_id] = { ...cur, value: '' };
      });
      return next;
    });
  };

  const handleMethodChange = (method) => {
    const prevMethod = splitMethod;
    setSplitMethod(method);
    if (method === prevMethod) return;
    if (method === 'shares') {
      fillEvenly('shares');
    } else if (method === 'percentage' || method === 'exact' || method === 'custom') {
      clearSplitValues();
    }
  };

  const buildAllocationsPayload = () =>
    members
      .filter((m) => allocMap[m.user_id]?.included)
      .map((m) => {
        const entry = allocMap[m.user_id] || {};
        return {
          user_id: m.user_id,
          value: splitMethod === 'equal' ? null : entry.value || '0',
          label: entry.label?.trim() || null,
        };
      });

  // Live deterministic split preview via backend engine
  useEffect(() => {
    if (!open || !amount || Number(amount) <= 0 || members.length === 0) {
      setPreview(null);
      setPreviewError('');
      return;
    }
    const allocs = buildAllocationsPayload();
    if (allocs.length === 0) {
      setPreview(null);
      setPreviewError('Select at least one participant.');
      return;
    }

    const timer = setTimeout(() => {
      api
        .previewSplit({
          amount: String(amount).trim(),
          currency,
          split_method: splitMethod,
          allocations: allocs,
        })
        .then((res) => {
          setPreview(res);
          setPreviewError('');
        })
        .catch((err) => {
          setPreview(null);
          setPreviewError(err.message || 'Split values do not balance yet.');
        });
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, amount, currency, splitMethod, allocMap, members]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (unresolvedNames.length > 0) {
      setError(
        `Please create or map ${unresolvedNames.map((u) => `"${u.name}"`).join(', ')} before adding this expense.`
      );
      return;
    }
    if (!groupId) {
      setError('Please select a group.');
      return;
    }
    if (!title.trim()) {
      setError('Expense title is required.');
      return;
    }
    if (!amount || Number(amount) <= 0) {
      setError('Enter a valid positive amount.');
      return;
    }
    const allocations = buildAllocationsPayload();
    if (allocations.length === 0) {
      setError('Include at least one participant.');
      return;
    }

    const payload = {
      group_id: Number(groupId),
      title: title.trim(),
      description: description.trim() || null,
      notes: notes.trim() || null,
      category,
      amount: String(amount).trim(),
      currency,
      paid_by_id: Number(paidById || user?.id),
      split_method: splitMethod,
      allocations,
      expense_date: expenseDate ? `${expenseDate}T12:00:00Z` : null,
      recurrence_frequency: recurrence || null,
      convert_to_group_currency: convertToGroup,
    };

    setSubmitting(true);
    try {
      const saved = isEdit
        ? await api.updateExpense(initialExpense.id, payload)
        : await api.createExpense(payload);

      if (saved.warning) {
        toast.info(saved.warning, 'Saved with original currency');
      } else {
        toast.success(isEdit ? `Updated "${saved.title}".` : `Added "${saved.title}".`);
      }
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to save expense.');
    } finally {
      setSubmitting(false);
    }
  };

  const previewMap = useMemo(() => {
    const map = {};
    (preview?.allocations || []).forEach((a) => {
      map[a.user_id] = a;
    });
    return map;
  }, [preview]);

  const splitSummaryText = useMemo(() => {
    const included = members.filter((m) => allocMap[m.user_id]?.included);
    const vals = included
      .map((m) => Number(allocMap[m.user_id]?.value || 0))
      .map((v) => (Number.isFinite(v) ? v : 0));
    const sum = vals.reduce((acc, v) => acc + v, 0);
    if (splitMethod === 'percentage') {
      const rem = 100 - sum;
      return `Entered: ${sum.toFixed(2)}% · Remaining: ${rem.toFixed(2)}% (must equal 100%)`;
    }
    if (splitMethod === 'shares') {
      return `Total shares: ${sum % 1 === 0 ? sum : sum.toFixed(2)}`;
    }
    if (splitMethod === 'exact' || splitMethod === 'custom') {
      const totalNum = Number(amount || 0);
      const rem = (Number.isFinite(totalNum) ? totalNum : 0) - sum;
      return `Entered: ${formatCurrency(sum, currency)} · Remaining: ${formatCurrency(rem, currency)}`;
    }
    return 'Split evenly among selected members.';
  }, [members, allocMap, splitMethod, amount, currency]);

  const minorUnits = getCurrencyMinorUnits(currency);
  const diffCurrency = selectedGroup && selectedGroup.default_currency !== currency;
  const includedMembers = members.filter((m) => allocMap[m.user_id]?.included);

  const examplePrompts = useMemo(() => {
    const firstNames = members
      .filter((m) => m.user_id !== user?.id)
      .slice(0, 2)
      .map((m) => m.full_name.split(' ')[0]);
    if (firstNames.length >= 2) {
      return [
        `Spent 200 for tea between ${firstNames[0]}, ${firstNames[1]}`,
        `Dinner 1200 paid by me split equally`,
        `Uber 450 with ${firstNames[0]}`,
      ];
    }
    if (firstNames.length === 1) {
      return [
        `Spent 200 for tea between ${firstNames[0]} and me`,
        `Dinner 1200 paid by me split equally`,
        `Cab 350 with ${firstNames[0]}`,
      ];
    }
    return [
      'Dinner 1200 split equally',
      'Coffee 320 with Alex and Sam',
      'Cab 450 paid by me',
    ];
  }, [members, user?.id]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit Expense' : 'Add Expense'}
      subtitle={
        isEdit
          ? 'Update expense details and split.'
          : 'Just type what you spent — AI matches members (including unregistered emails) and splits it.'
      }
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Hidden receipt file input shared across both modes */}
        <input
          ref={receiptInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          onChange={handleReceiptSelected}
          className="hidden"
        />

        {/* Mode toggle (AI Quick Add is DEFAULT when creating) */}
        {!isEdit && (
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#E5E5E2] bg-[#F2F2EE] p-1 dark:border-[#2A2A2F] dark:bg-[#111113]">
            <button
              type="button"
              onClick={() => setEntryMode('ai')}
              className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                entryMode === 'ai'
                  ? 'bg-[#111111] text-white shadow-sm dark:bg-[#F4F4F5] dark:text-[#111111]'
                  : 'text-neutral-600 hover:text-[#111111] dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI Quick Add
            </button>
            <button
              type="button"
              onClick={() => setEntryMode('manual')}
              className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                entryMode === 'manual'
                  ? 'bg-[#111111] text-white shadow-sm dark:bg-[#F4F4F5] dark:text-[#111111]'
                  : 'text-neutral-600 hover:text-[#111111] dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Manual Entry
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Group selector when multiple groups are available in AI mode */}
        {entryMode === 'ai' && !isEdit && effectiveGroups.length > 1 && (
          <div>
            <label className="slate-label">Group</label>
            <select
              className="slate-input"
              value={groupId}
              onChange={(e) => handleGroupChange(e.target.value)}
              required
            >
              {effectiveGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.default_currency}) · {g.members?.length || 0}{' '}
                  {(g.members?.length || 0) === 1 ? 'member' : 'members'}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* AI QUICK ADD VIEW (DEFAULT) */}
        {entryMode === 'ai' && !isEdit && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 dark:border-[#2A2A2F] dark:bg-[#111113]">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#111111] dark:text-white">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  Describe your expense naturally
                </span>
                <div className="flex items-center gap-1.5">
                  {voice.supported && (
                    <button
                      type="button"
                      onClick={voice.toggle}
                      title={voice.listening ? 'Stop listening' : 'Speak expense'}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                        voice.listening
                          ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300'
                          : 'border-[#DCDCD8] bg-white text-[#111111] hover:bg-[#F2F2EE] dark:border-[#2E2E33] dark:bg-[#1A1A1D] dark:text-[#E4E4E7]'
                      }`}
                    >
                      {voice.listening ? (
                        <MicOff className="h-3 w-3 animate-pulse" />
                      ) : (
                        <Mic className="h-3 w-3" />
                      )}
                      {voice.listening ? 'Listening...' : 'Voice'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => receiptInputRef.current?.click()}
                    disabled={scanning}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCDCD8] bg-white px-2.5 py-1 text-[11px] font-medium text-[#111111] transition hover:bg-[#F2F2EE] dark:border-[#2E2E33] dark:bg-[#1A1A1D] dark:text-[#E4E4E7]"
                  >
                    {scanning ? (
                      <span className="h-3 w-3 animate-spin rounded-full border-2 border-neutral-400 border-t-transparent" />
                    ) : (
                      <ScanLine className="h-3 w-3" />
                    )}
                    {scanning ? 'Scanning...' : 'Scan Receipt'}
                  </button>
                </div>
              </div>

              <textarea
                ref={magicInputRef}
                rows={2}
                value={magicText}
                onChange={(e) => setMagicText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleMagicParse();
                  }
                }}
                placeholder='e.g. "Dinner 1200 split equally" or "Coffee 320 with Alex"'
                className="slate-input resize-none text-sm"
              />

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                {!aiParsed ? (
                  <div className="flex flex-wrap gap-1.5">
                    {examplePrompts.map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => {
                          setMagicText(ex);
                          handleMagicParse(ex);
                        }}
                        className="rounded-full border border-[#DFDFDB] bg-white px-2.5 py-1 text-[11px] text-neutral-600 transition hover:border-[#111111] hover:text-[#111111] dark:border-[#2C2C32] dark:bg-[#18181B] dark:text-neutral-400 dark:hover:border-neutral-400 dark:hover:text-white"
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Edit the sentence and press <kbd className="rounded border border-neutral-300 px-1 py-0.5 font-sans text-[10px] dark:border-neutral-600">Enter</kbd> to re-parse.
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleMagicParse()}
                  disabled={parsingMagic || !magicText.trim()}
                  className={`${aiParsed ? 'btn-secondary' : 'btn-primary'} shrink-0 px-3.5 py-1.5 text-xs`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {parsingMagic ? 'Parsing...' : aiParsed ? 'Re-parse' : 'Parse with AI'}
                </button>
              </div>
            </div>

            {/* Active group members quick-reference */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
              <span className="font-medium text-neutral-600 dark:text-neutral-300">
                In {selectedGroup?.name || 'group'}:
              </span>
              {members.map((m) => (
                <span
                  key={m.user_id}
                  title={!m.is_guest && m.email ? m.email : m.full_name}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E5E5E2] bg-white px-2 py-0.5 text-neutral-700 dark:border-[#2A2A2F] dark:bg-[#18181B] dark:text-neutral-300"
                >
                  <span>{m.full_name}</span>
                  {m.is_placeholder && !m.is_guest && m.email && (
                    <span className="text-[10px] text-neutral-400">({m.email})</span>
                  )}
                  {m.is_placeholder && (
                    <span className="rounded bg-amber-100 px-1 text-[9px] font-semibold uppercase text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                      {memberDisplayTag(m)}
                    </span>
                  )}
                </span>
              ))}
              {pendingInvitedEmails.length > 0 && (
                <span className="text-sky-600 dark:text-sky-400">
                  · Pending invite: {pendingInvitedEmails.join(', ')}
                </span>
              )}
            </div>

            {/* UNMATCHED PERSON RESOLUTION PANEL */}
            {unresolvedNames.length > 0 && (
              <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50/80 p-4 dark:border-amber-500/40 dark:bg-amber-500/10">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div>
                    <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                      {unresolvedNames.length} unmatched{' '}
                      {unresolvedNames.length === 1 ? 'person' : 'people'} — resolve before adding
                    </p>
                    <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                      We couldn&apos;t find everyone in this group. Create a new person or map them to an existing member.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {unresolvedNames.map((entry) => {
                    const isBusy = resolvingName === entry.name;
                    return (
                      <div
                        key={entry.name}
                        className="rounded-xl border border-amber-200 bg-white p-3.5 dark:border-amber-500/30 dark:bg-[#161618]"
                      >
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                              {getInitials(entry.name)}
                            </span>
                            <div>
                              <p className="text-sm font-bold text-slate-900 dark:text-white">
                                &ldquo;{entry.name}&rdquo;
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {entry.isPayer ? 'Paid the bill & participant' : 'Split participant'}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSkipUnmatched(entry.name)}
                            className="text-[11px] font-medium text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                          >
                            Skip
                          </button>
                        </div>

                        <div className="mb-2.5 flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateUnresolved(entry.name, { mode: 'create' })}
                            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                              entry.mode === 'create'
                                ? 'border-[#111111] bg-[#111111] text-white dark:border-[#F4F4F5] dark:bg-[#F4F4F5] dark:text-[#111111]'
                                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#111113] dark:text-slate-300'
                            }`}
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            Create new person &ldquo;{entry.name}&rdquo;
                          </button>
                          <button
                            type="button"
                            onClick={() => updateUnresolved(entry.name, { mode: 'map' })}
                            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                              entry.mode === 'map'
                                ? 'border-[#111111] bg-[#111111] text-white dark:border-[#F4F4F5] dark:bg-[#F4F4F5] dark:text-[#111111]'
                                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#111113] dark:text-slate-300'
                            }`}
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            Map to existing member
                          </button>
                        </div>

                        {entry.mode === 'create' ? (
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <div className="relative flex-1">
                              <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                              <input
                                type="email"
                                value={entry.emailInput}
                                onChange={(e) => updateUnresolved(entry.name, { emailInput: e.target.value })}
                                placeholder={`Optional email for ${entry.name} (leave empty for guest)`}
                                className="slate-input py-1.5 pl-8 text-xs"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleCreatePersonForUnmatched(entry)}
                              className="btn-primary shrink-0 px-3.5 py-1.5 text-xs"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              {isBusy ? 'Adding...' : `Add ${entry.name}`}
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <select
                              value={entry.mapToId}
                              onChange={(e) => updateUnresolved(entry.name, { mapToId: e.target.value })}
                              className="slate-input flex-1 py-1.5 text-xs"
                            >
                              {members.map((m) => (
                                <option key={m.user_id} value={m.user_id}>
                                  {m.full_name}
                                  {m.is_guest ? ' (Guest)' : m.email ? ` — ${m.email}` : ''}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleMapUnmatched(entry)}
                              className="btn-primary shrink-0 px-3.5 py-1.5 text-xs"
                            >
                              <ArrowRight className="h-3.5 w-3.5" />
                              Map
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* PARSED RESULT PREVIEW CARD */}
            {aiParsed && amount && Number(amount) > 0 && (
              <div
                className={`rounded-2xl border p-4 ${
                  unresolvedNames.length > 0
                    ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#161618]'
                    : 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-500/30 dark:bg-emerald-500/5'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      {unresolvedNames.length === 0 ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-amber-500" />
                      )}
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-[#222226] dark:text-slate-300">
                        {category}
                      </span>
                      {aiUsedFallback && (
                        <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
                          Smart Parser
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span>{expenseDate}</span>
                      <span>·</span>
                      <label className="inline-flex items-center gap-1.5">
                        <span>Paid by</span>
                        <select
                          aria-label="Paid by"
                          value={paidById}
                          onChange={(e) => setPaidById(e.target.value)}
                          className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold text-slate-800 focus:border-[#111111] focus:outline-none dark:border-slate-700 dark:bg-[#1A1A1E] dark:text-slate-100"
                        >
                          {members.map((m) => (
                            <option key={m.user_id} value={m.user_id}>
                              {m.full_name}
                              {m.user_id === user?.id ? ' (You)' : ''}
                              {m.is_placeholder ? ` (${memberDisplayTag(m)})` : ''}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                  <p className="tabular-nums text-xl font-bold text-slate-900 dark:text-white">
                    {formatCurrency(amount, currency)}
                  </p>
                </div>

                <div className="mt-3 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                  <div className="mb-2 flex items-center justify-between text-[11px]">
                    <span className="font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Split equally ({includedMembers.length} member{includedMembers.length === 1 ? '' : 's'})
                    </span>
                    <button
                      type="button"
                      onClick={() => setEntryMode('manual')}
                      className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      Edit details / custom split
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {includedMembers.map((m) => {
                      const computed = previewMap[m.user_id];
                      return (
                        <div
                          key={m.user_id}
                          title={!m.is_guest && m.email ? m.email : m.full_name}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-[#1A1A1E]"
                        >
                          <div className="flex flex-col leading-tight">
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-white">
                              {m.full_name}
                              {m.is_placeholder && (
                                <span className="rounded bg-amber-100 px-1 text-[9px] font-semibold uppercase text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                                  {memberDisplayTag(m)}
                                </span>
                              )}
                            </span>
                            {m.is_placeholder && !m.is_guest && m.email && (
                              <span className="text-[10px] text-slate-400">{m.email}</span>
                            )}
                          </div>
                          <span className="tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                            {computed ? formatCurrency(computed.share_amount, currency) : '—'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {previewError && (
                    <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{previewError}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* MANUAL ENTRY VIEW */}
        {(entryMode === 'manual' || isEdit) && (
          <>
            {!isEdit && (
              <div className="rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] p-3.5 dark:border-[#2A2A2F] dark:bg-[#111113]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span className="font-medium text-[#111111] dark:text-white">
                      {scanning ? 'Reading receipt with Gemini Vision...' : 'Scan a receipt photo to auto-fill'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {scanResult && (
                      <button
                        type="button"
                        onClick={resetAiAndScanner}
                        className="rounded-md p-1 text-neutral-400 hover:bg-[#E7E7E2] hover:text-[#111111] dark:hover:bg-[#222226] dark:hover:text-white"
                        title="Clear scanned receipt"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => receiptInputRef.current?.click()}
                      disabled={scanning}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      {scanning ? (
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-neutral-400 border-t-transparent" />
                      ) : (
                        <ScanLine className="h-3.5 w-3.5" />
                      )}
                      {scanning ? 'Scanning...' : scanResult ? 'Rescan' : 'Scan Receipt'}
                    </button>
                  </div>
                </div>

                {scanResult?.items?.length > 0 && (
                  <div className="mt-3 space-y-2 border-t border-[#E5E5E2] pt-3 dark:border-[#242428]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        Itemized split · tap who shared each item
                      </p>
                      <button
                        type="button"
                        onClick={applyItemizedSplit}
                        className="btn-primary px-3 py-1 text-xs"
                      >
                        Apply itemized split
                      </button>
                    </div>
                    <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                      {scanResult.items.map((it) => {
                        const assigned = itemAssignees[it.id] || [];
                        return (
                          <div
                            key={it.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E5E2] bg-white px-3 py-2 text-xs dark:border-[#26262A] dark:bg-[#161618]"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="font-medium text-[#111111] dark:text-white">
                                {it.quantity > 1 ? `${it.quantity}× ` : ''}
                                {it.name}
                              </span>
                              <span className="tabular-nums ml-2 text-neutral-500 dark:text-neutral-400">
                                {formatCurrency(it.amount, currency)}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {members.map((m) => {
                                const active = assigned.includes(m.user_id);
                                return (
                                  <button
                                    key={m.user_id}
                                    type="button"
                                    onClick={() => toggleItemAssignee(it.id, m.user_id)}
                                    title={m.full_name}
                                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                                      active
                                        ? 'bg-[#111111] text-white dark:bg-[#F4F4F5] dark:text-[#111111]'
                                        : 'bg-[#F0F0EC] text-neutral-500 hover:bg-[#E4E4DF] dark:bg-[#222226] dark:text-neutral-400'
                                    }`}
                                  >
                                    {getInitials(m.full_name)}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {Number(scanResult.tax_or_tip || 0) !== 0 && (
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        Tax / tip / adjustment ({formatCurrency(scanResult.tax_or_tip, currency)}) will be distributed proportionally when applied.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="slate-label">Group</label>
                <select
                  className="slate-input"
                  value={groupId}
                  onChange={(e) => handleGroupChange(e.target.value)}
                  disabled={isEdit}
                  required
                >
                  {effectiveGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.default_currency})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="slate-label">Title</label>
                <input
                  className="slate-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Shinkansen tickets, Monthly rent"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="slate-label">Amount</label>
                <input
                  className="slate-input tabular-nums"
                  type="text"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={minorUnits === 0 ? '5000' : minorUnits === 3 ? '12.500' : '125.50'}
                  required
                />
              </div>
              <div>
                <label className="slate-label">Currency</label>
                <select
                  className="slate-input"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="slate-label">Category</label>
                <select
                  className="slate-input"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {diffCurrency && (
              <label className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
                <input
                  type="checkbox"
                  checked={convertToGroup}
                  onChange={(e) => setConvertToGroup(e.target.checked)}
                  className="mt-0.5 rounded border-sky-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  Snapshot verified live exchange rate from <strong>{currency}</strong> to group currency{' '}
                  <strong>{selectedGroup.default_currency}</strong>. Original {currency} amount is always preserved;
                  if the FX API is unavailable, no unverified rate will be invented.
                </span>
              </label>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="slate-label">Paid By</label>
                <select
                  className="slate-input"
                  value={paidById}
                  onChange={(e) => setPaidById(e.target.value)}
                  required
                >
                  {members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.full_name}
                      {m.user_id === user?.id ? ' (You)' : ''}
                      {m.is_placeholder ? ` (${memberDisplayTag(m)})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="slate-label">Date</label>
                <input
                  type="date"
                  className="slate-input"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="slate-label">Repeat</label>
                <select
                  className="slate-input"
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value)}
                >
                  <option value="">Does not repeat</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
            </div>

            {/* 5 Splitting Methods */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-navy-950/60">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Split Method
                </span>
                {preview ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Exact match ({formatCurrency(preview.amount, currency)})
                  </span>
                ) : previewError ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {previewError}
                  </span>
                ) : null}
              </div>

              <div className="mb-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                {SPLIT_METHODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleMethodChange(m.id)}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                      splitMethod === m.id
                        ? 'border-[#111111] bg-[#111111] text-white dark:border-[#F4F4F5] dark:bg-[#F4F4F5] dark:text-[#111111]'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="tabular-nums">{splitSummaryText}</span>
                {splitMethod !== 'equal' && (
                  <span className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fillEvenly(splitMethod)}
                      className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      Fill even
                    </button>
                    <button
                      type="button"
                      onClick={clearSplitValues}
                      className="font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                    >
                      Clear
                    </button>
                  </span>
                )}
              </div>

              <div className="space-y-2">
                {members.map((m) => {
                  const entry = allocMap[m.user_id] || { included: true, value: '', label: '' };
                  const computed = previewMap[m.user_id];
                  return (
                    <div
                      key={m.user_id}
                      className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-navy-900"
                    >
                      <label className="flex min-w-[160px] flex-1 cursor-pointer items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={entry.included}
                          onChange={(e) =>
                            setAllocMap((prev) => ({
                              ...prev,
                              [m.user_id]: { ...entry, included: e.target.checked },
                            }))
                          }
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-medium text-slate-900 dark:text-white">
                              {m.full_name}
                              {m.user_id === user?.id && (
                                <span className="ml-1 text-xs text-slate-400">(You)</span>
                              )}
                            </span>
                            {m.is_placeholder && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                                {memberDisplayTag(m)}
                              </span>
                            )}
                          </div>
                          {!m.is_guest && m.email && (
                            <p className="truncate text-[11px] text-slate-400">{m.email}</p>
                          )}
                        </div>
                      </label>

                      {entry.included && splitMethod !== 'equal' && (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={entry.value}
                            onChange={(e) =>
                              setAllocMap((prev) => ({
                                ...prev,
                                [m.user_id]: { ...entry, value: e.target.value },
                              }))
                            }
                            placeholder={
                              splitMethod === 'percentage'
                                ? '%'
                                : splitMethod === 'shares'
                                ? 'shares'
                                : currency
                            }
                            className="slate-input tabular-nums w-24 py-1.5 text-right text-xs"
                          />
                          <span className="w-8 text-xs font-semibold text-slate-400">
                            {splitMethod === 'percentage' ? '%' : splitMethod === 'shares' ? 'sh' : currency}
                          </span>
                        </div>
                      )}

                      {entry.included && splitMethod === 'custom' && (
                        <input
                          type="text"
                          value={entry.label}
                          onChange={(e) =>
                            setAllocMap((prev) => ({
                              ...prev,
                              [m.user_id]: { ...entry, label: e.target.value },
                            }))
                          }
                          placeholder="Label (e.g. dessert)"
                          className="slate-input w-32 py-1.5 text-xs"
                        />
                      )}

                      <div className="tabular-nums w-24 text-right text-xs font-bold text-slate-700 dark:text-slate-200">
                        {entry.included && computed
                          ? formatCurrency(computed.share_amount, currency)
                          : '—'}
                      </div>
                    </div>
                  );
                })}
              </div>

              {pendingInvitedEmails.length > 0 && (
                <p className="mt-2.5 text-[11px] text-sky-700 dark:text-sky-300">
                  Pending {pendingInvitedEmails.length === 1 ? 'invite' : 'invites'}:{' '}
                  {pendingInvitedEmails.join(', ')}.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="slate-label">Description (optional)</label>
                <input
                  className="slate-input"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short summary of the purchase"
                />
              </div>
              <div>
                <label className="slate-label">Notes (optional)</label>
                <input
                  className="slate-input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Receipt ref, invoice #, or context"
                />
              </div>
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="text-xs text-amber-700 dark:text-amber-300">
            {unresolvedNames.length > 0
              ? `Resolve ${unresolvedNames.map((u) => `"${u.name}"`).join(', ')} to continue.`
              : ''}
          </div>
          <div className="flex items-center gap-2.5">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={
                submitting ||
                unresolvedNames.length > 0 ||
                (entryMode === 'ai' && !isEdit && (!aiParsed || !amount || Number(amount) <= 0))
              }
            >
              {submitting ? 'Saving...' : isEdit ? 'Update Expense' : 'Add Expense'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
