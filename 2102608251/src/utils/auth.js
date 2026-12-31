const USERS_KEY = 'smriti_users_v1';
const SESSION_KEY = 'smriti_session_v1';

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSalt() {
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return toHex(bytes);
}

async function hashPassword(password, salt) {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${salt}:${password}`);
  const digest = await window.crypto.subtle.digest('SHA-256', data);
  return toHex(digest);
}

function loadUsers() {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

export function getCurrentSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function signUp({ name, email, password }) {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  if (!cleanName || !cleanEmail || !password) {
    throw new Error('Please fill in your name, email, and password.');
  }
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  const users = loadUsers();
  if (users.some((u) => u.email === cleanEmail)) {
    throw new Error('An account with this email already exists. Please sign in.');
  }

  const salt = generateSalt();
  const passwordHash = await hashPassword(password, salt);
  const id = `u_${cleanEmail.replace(/[^a-z0-9]/g, '_')}_${Date.now().toString(36)}`;

  const newUser = {
    id,
    name: cleanName,
    email: cleanEmail,
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
  };

  saveUsers([...users, newUser]);

  const session = {
    userId: newUser.id,
    name: newUser.name,
    email: newUser.email,
    isGuest: false,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export async function signIn({ email, password }) {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new Error('Please enter both your email and password.');
  }

  const users = loadUsers();
  const user = users.find((u) => u.email === cleanEmail);
  if (!user) {
    throw new Error('No account found with that email.');
  }

  const candidateHash = await hashPassword(password, user.salt);
  if (candidateHash !== user.passwordHash) {
    throw new Error('Incorrect password. Please try again.');
  }

  const session = {
    userId: user.id,
    name: user.name,
    email: user.email,
    isGuest: false,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function signInAsGuest() {
  const session = {
    userId: 'guest',
    name: 'Guest Demo',
    email: 'guest@smriti.local',
    isGuest: true,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function signOut() {
  localStorage.removeItem(SESSION_KEY);
}
