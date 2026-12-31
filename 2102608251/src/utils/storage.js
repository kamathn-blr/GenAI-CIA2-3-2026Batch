import { DEFAULT_SETTINGS, SEED_ENTRIES } from '../data/seedEntries';

function userKeys(userId = 'guest') {
  return {
    ENTRIES: `smriti_user_${userId}_entries`,
    SETTINGS: `smriti_user_${userId}_settings`,
    WEEKLY_DIGEST: `smriti_user_${userId}_weekly_digest`,
    DRAFT: `smriti_user_${userId}_draft`,
  };
}

export function loadEntries(userId = 'guest') {
  const keys = userKeys(userId);
  try {
    const raw = localStorage.getItem(keys.ENTRIES);
    if (!raw) {
      // Only seed demo entries for the Guest/Demo user; private accounts start fresh
      const initial = userId === 'guest' ? SEED_ENTRIES : [];
      localStorage.setItem(keys.ENTRIES, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return userId === 'guest' ? SEED_ENTRIES : [];
  }
}

export function saveEntries(entries, userId = 'guest') {
  const keys = userKeys(userId);
  try {
    localStorage.setItem(keys.ENTRIES, JSON.stringify(entries));
  } catch (e) {
    console.error('Failed to persist entries:', e);
  }
}

export function loadSettings(userId = 'guest', defaultName) {
  const keys = userKeys(userId);
  const base = {
    ...DEFAULT_SETTINGS,
    ...(defaultName ? { userName: defaultName } : {}),
  };
  try {
    const raw = localStorage.getItem(keys.SETTINGS);
    if (!raw) {
      localStorage.setItem(keys.SETTINGS, JSON.stringify(base));
      return base;
    }
    return { ...base, ...JSON.parse(raw) };
  } catch {
    return base;
  }
}

export function saveSettings(settings, userId = 'guest') {
  const keys = userKeys(userId);
  try {
    localStorage.setItem(keys.SETTINGS, JSON.stringify(settings));
  } catch (e) {
    console.error('Failed to persist settings:', e);
  }
}

export function loadWeeklyDigest(userId = 'guest') {
  const keys = userKeys(userId);
  try {
    const raw = localStorage.getItem(keys.WEEKLY_DIGEST);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveWeeklyDigest(digest, userId = 'guest') {
  const keys = userKeys(userId);
  try {
    localStorage.setItem(keys.WEEKLY_DIGEST, JSON.stringify(digest));
  } catch (e) {
    console.error('Failed to persist weekly digest:', e);
  }
}

export function loadDraft(userId = 'guest') {
  const keys = userKeys(userId);
  try {
    const raw = localStorage.getItem(keys.DRAFT);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveDraft(draft, userId = 'guest') {
  const keys = userKeys(userId);
  try {
    localStorage.setItem(keys.DRAFT, JSON.stringify(draft));
  } catch (e) {
    console.error('Failed to persist draft:', e);
  }
}

export function clearDraft(userId = 'guest') {
  const keys = userKeys(userId);
  try {
    localStorage.removeItem(keys.DRAFT);
  } catch {
    // ignore
  }
}

export function resetDemoData(userId = 'guest') {
  const keys = userKeys(userId);
  try {
    localStorage.setItem(keys.ENTRIES, JSON.stringify(SEED_ENTRIES));
    localStorage.removeItem(keys.WEEKLY_DIGEST);
    localStorage.removeItem(keys.DRAFT);
    return SEED_ENTRIES;
  } catch {
    return SEED_ENTRIES;
  }
}
