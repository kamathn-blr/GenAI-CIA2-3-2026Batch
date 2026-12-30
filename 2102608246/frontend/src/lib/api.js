const RAW_BASE = import.meta.env.VITE_API_BASE_URL || '';
export const API_BASE_URL = RAW_BASE.replace(/\/+$/, '');
const TOKEN_STORAGE_KEY = 'slate_access_token';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage quota errors
  }
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

let unauthorizedHandler = null;
export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export async function apiRequest(path, options = {}) {
  const {
    method = 'GET',
    body,
    headers = {},
    isFormData = false,
    skipAuth = false,
    timeoutMs = 65000,
  } = options;
  const token = skipAuth ? null : getStoredToken();

  const reqHeaders = { ...headers };
  if (token) {
    reqHeaders.Authorization = `Bearer ${token}`;
  }
  if (!isFormData && body !== undefined && !reqHeaders['Content-Type']) {
    reqHeaders['Content-Type'] = 'application/json';
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId =
    controller && timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;

  let res;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: reqHeaders,
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller?.signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new ApiError(
        'Request timed out. The server may still be waking up — please retry.',
        504
      );
    }
    throw new ApiError(
      'Unable to reach the server. Please check your connection and try again.',
      0
    );
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    if (res.status === 401 && !skipAuth && unauthorizedHandler) {
      unauthorizedHandler();
    }
    const msg =
      (data && (data.detail || data.message)) ||
      `Request failed with status ${res.status}`;
    throw new ApiError(msg, res.status, data);
  }

  return data;
}

export function resolveMediaUrl(path) {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${API_BASE_URL}${path}`;
}

export const api = {
  // Auth
  register: (payload) => apiRequest('/api/auth/register', { method: 'POST', body: payload, skipAuth: true }),
  login: (payload) => apiRequest('/api/auth/login', { method: 'POST', body: payload, skipAuth: true }),
  getAuthProviders: () => apiRequest('/api/auth/providers', { skipAuth: true }),
  loginWithGoogle: (payload) => apiRequest('/api/auth/google', { method: 'POST', body: payload, skipAuth: true }),
  logout: () => apiRequest('/api/auth/logout', { method: 'POST' }),
  changePassword: (payload) => apiRequest('/api/auth/change-password', { method: 'POST', body: payload }),

  // Users
  checkUsername: (username) =>
    apiRequest(`/api/users/username-available?username=${encodeURIComponent(username)}`, { skipAuth: true }),
  getMe: () => apiRequest('/api/users/me'),
  updateMe: (payload) => apiRequest('/api/users/me', { method: 'PUT', body: payload }),
  exportMyData: () => apiRequest('/api/users/me/export'),
  uploadAvatar: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiRequest('/api/users/me/avatar', { method: 'POST', body: fd, isFormData: true });
  },
  deleteAvatar: () => apiRequest('/api/users/me/avatar', { method: 'DELETE' }),

  // Dashboard & Search
  getDashboard: (currency) =>
    apiRequest(`/api/dashboard/summary${currency ? `?currency=${encodeURIComponent(currency)}` : ''}`),
  search: (q) => apiRequest(`/api/search?q=${encodeURIComponent(q)}`),

  // Groups
  listGroups: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.category) qs.set('category', params.category);
    if (params.include_archived) qs.set('include_archived', 'true');
    const q = qs.toString();
    return apiRequest(`/api/groups${q ? `?${q}` : ''}`);
  },
  getGroup: (id) => apiRequest(`/api/groups/${id}`),
  createGroup: (payload) => apiRequest('/api/groups', { method: 'POST', body: payload }),
  updateGroup: (id, payload) => apiRequest(`/api/groups/${id}`, { method: 'PUT', body: payload }),
  deleteGroup: (id) => apiRequest(`/api/groups/${id}`, { method: 'DELETE' }),
  addMember: (groupId, payload) => apiRequest(`/api/groups/${groupId}/members`, { method: 'POST', body: payload }),
  updateMember: (groupId, userId, payload) => apiRequest(`/api/groups/${groupId}/members/${userId}`, { method: 'PATCH', body: payload }),
  getMemberImpact: (groupId, userId) => apiRequest(`/api/groups/${groupId}/members/${userId}/impact`),
  reassignAndRemoveMember: (groupId, userId, payload) =>
    apiRequest(`/api/groups/${groupId}/members/${userId}/reassign-and-remove`, { method: 'POST', body: payload }),
  removeMember: (groupId, userId) => apiRequest(`/api/groups/${groupId}/members/${userId}`, { method: 'DELETE' }),
  createInvitation: (groupId, payload) => apiRequest(`/api/groups/${groupId}/invitations`, { method: 'POST', body: payload }),
  revokeInvitation: (groupId, invId) => apiRequest(`/api/groups/${groupId}/invitations/${invId}`, { method: 'DELETE' }),
  listMyInvitations: () => apiRequest('/api/groups/invitations/mine'),
  previewInvitation: (token) => apiRequest(`/api/groups/invitations/token/${encodeURIComponent(token)}`),
  acceptInvitationById: (invId) => apiRequest(`/api/groups/invitations/by-id/${invId}/accept`, { method: 'POST' }),
  declineInvitationById: (invId) => apiRequest(`/api/groups/invitations/by-id/${invId}/decline`, { method: 'POST' }),
  acceptInvitation: (token) => apiRequest(`/api/groups/invitations/${encodeURIComponent(token)}/accept`, { method: 'POST' }),
  declineInvitation: (token) => apiRequest(`/api/groups/invitations/${encodeURIComponent(token)}/decline`, { method: 'POST' }),
  getGroupActivity: (groupId) => apiRequest(`/api/groups/${groupId}/activity`),

  // Expenses
  listExpenses: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const q = qs.toString();
    return apiRequest(`/api/expenses${q ? `?${q}` : ''}`);
  },
  getExpense: (id) => apiRequest(`/api/expenses/${id}`),
  createExpense: (payload) => apiRequest('/api/expenses', { method: 'POST', body: payload }),
  updateExpense: (id, payload) => apiRequest(`/api/expenses/${id}`, { method: 'PUT', body: payload }),
  deleteExpense: (id) => apiRequest(`/api/expenses/${id}`, { method: 'DELETE' }),
  previewSplit: (payload) => apiRequest('/api/expenses/preview-split', { method: 'POST', body: payload }),

  // Balances & Settlements
  getGroupBalances: (groupId) => apiRequest(`/api/groups/${groupId}/balances`),
  listAllSettlements: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.group_id) qs.set('group_id', params.group_id);
    const q = qs.toString();
    return apiRequest(`/api/settlements${q ? `?${q}` : ''}`);
  },
  listGroupSettlements: (groupId, status) =>
    apiRequest(`/api/groups/${groupId}/settlements${status ? `?status=${status}` : ''}`),
  createSettlement: (groupId, payload) =>
    apiRequest(`/api/groups/${groupId}/settlements`, { method: 'POST', body: payload }),
  completeSettlement: (id, note) =>
    apiRequest(`/api/settlements/${id}/complete`, { method: 'POST', body: { note } }),
  cancelSettlement: (id, note) =>
    apiRequest(`/api/settlements/${id}/cancel`, { method: 'POST', body: { note } }),

  // Currencies
  listCurrencies: () => apiRequest('/api/currencies', { skipAuth: true }),
  getRates: (base = 'INR', forceRefresh = false) =>
    apiRequest(`/api/currencies/rates?base=${encodeURIComponent(base)}${forceRefresh ? '&force_refresh=true' : ''}`, { skipAuth: true }),
  convertCurrency: (amount, from, to) =>
    apiRequest(`/api/currencies/convert?amount=${encodeURIComponent(amount)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { skipAuth: true }),

  // AI
  aiStatus: () => apiRequest('/api/ai/status'),
  askAi: (payload) => apiRequest('/api/ai/assistant', { method: 'POST', body: payload }),
  scanReceipt: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiRequest('/api/ai/scan-receipt', { method: 'POST', body: fd, isFormData: true });
  },
  parseExpense: (groupId, text) =>
    apiRequest('/api/ai/parse-expense', { method: 'POST', body: { group_id: Number(groupId), text } }),
  parseSettlement: (groupId, text) =>
    apiRequest('/api/ai/parse-settlement', { method: 'POST', body: { group_id: Number(groupId), text } }),

  // API Keys
  listApiKeys: () => apiRequest('/api/api-keys'),
  createApiKey: (payload) => apiRequest('/api/api-keys', { method: 'POST', body: payload }),
  revokeApiKey: (id) => apiRequest(`/api/api-keys/${id}`, { method: 'DELETE' }),

  // Notifications
  listNotifications: (unreadOnly = false) =>
    apiRequest(`/api/notifications${unreadOnly ? '?unread_only=true' : ''}`),
  markNotificationRead: (id) => apiRequest(`/api/notifications/${id}/read`, { method: 'POST' }),
  markAllNotificationsRead: () => apiRequest('/api/notifications/read-all', { method: 'POST' }),
};
