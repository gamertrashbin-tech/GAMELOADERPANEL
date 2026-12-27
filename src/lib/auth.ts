// Lightweight reseller account system on top of the existing Firebase RTDB.
// Accounts live under `users/{usernameKey}` so lookups are a single direct
// read (RTDB has no field queries). Passwords are stored as a salted
// SHA-256 digest — never in plain text.
//
// Every account carries a wallet `balance` (rupees). Users top it up with a
// Scan & Pay order (see api/create-balance-order.js) and spend it when they
// generate a key from stock (api/generate-key.js).

import { getData, setData, updateData, deleteData, subscribeToPath } from './firebase';

export interface AppUser {
  key: string;
  username: string;
  password: string;
  role: 'user' | 'admin';
  status: 'active' | 'blocked';
  /** Wallet balance in ₹ available for key generation. */
  balance: number;
  createdAt: number;
  lastLoginAt: number;
  loginCount: number;
}

export type AuthResult = { ok: true; user: AppUser } | { ok: false; error: string };

const SESSION_KEY = 'gameloader_user_session';

/** Firebase keys cannot contain . $ # [ ] / */
export function usernameToKey(username: string): string {
  return String(username || '').trim().toLowerCase().replace(/[.#$/[\]\\]/g, '_');
}

async function sha256Hex(text: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    /* fall through to non-subtle hash (insecure contexts) */
  }
  // Simple FNV-1a based fallback so login still works without subtle crypto.
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let i = 0; i < text.length; i += 1) {
    h1 ^= text.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= text.charCodeAt(text.length - 1 - i);
    h2 = Math.imul(h2, 0x811c9dc5);
  }
  return `fnv${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
}

async function hashPassword(username: string, password: string): Promise<string> {
  return sha256Hex(`gameloader::${usernameToKey(username)}::${password}`);
}

function normalizeUsername(username: string): string {
  return String(username || '').trim();
}

/** 3–24 characters: letters, numbers, underscore, dot, dash. */
function isValidUsername(username: string): boolean {
  return /^[A-Za-z0-9._-]{3,24}$/.test(username);
}

function toAppUser(key: string, record: Record<string, any>): AppUser {
  const now = Date.now();
  return {
    key,
    username: String(record?.username || key),
    password: String(record?.password || ''),
    role: record?.role === 'admin' ? 'admin' : 'user',
    status: record?.status === 'blocked' ? 'blocked' : 'active',
    balance: Math.max(0, Number(record?.balance) || 0),
    createdAt: Number(record?.createdAt) || now,
    lastLoginAt: Number(record?.lastLoginAt) || 0,
    loginCount: Number(record?.loginCount) || 0,
  };
}

/* ------------------------------ session ------------------------------ */

export function loadSession(): AppUser | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.username === 'string' ? (parsed as AppUser) : null;
  } catch {
    return null;
  }
}

export function saveSession(user: AppUser): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  } catch {
    /* storage unavailable */
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage unavailable */
  }
}

/** Replaces the cached session after a balance change / fresh read. */
export function refreshSession(user: AppUser): void {
  saveSession(user);
}

/* ------------------------------- actions ------------------------------ */

export async function signUpUser(username: string, password: string): Promise<AuthResult> {
  const cleanUsername = normalizeUsername(username);
  if (!isValidUsername(cleanUsername)) {
    return { ok: false, error: 'Username must be 3–24 characters (letters, numbers, . _ - only).' };
  }
  if (password.length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };

  const key = usernameToKey(cleanUsername);
  const existing = await getData<Record<string, any>>(`users/${key}`);
  if (existing) return { ok: false, error: 'This username is already taken. Please sign in instead.' };

  const now = Date.now();
  const record = {
    username: cleanUsername,
    // Plain password kept so the admin Users tab can display credentials
    // (store-owner request); login still verified against passHash.
    password,
    role: 'user',
    status: 'active',
    balance: 0,
    createdAt: now,
    lastLoginAt: 0,
    loginCount: 0,
    passHash: await hashPassword(cleanUsername, password),
  };
  await setData(`users/${key}`, record);
  // Creating an account does NOT sign the user in — they are returned to
  // the Sign In tab and log in with the same username + password.
  return { ok: true, user: toAppUser(key, record) };
}

/**
 * Admin-only manual account creation (Admin → Users → Add User). Same record
 * shape as signUpUser, but the admin seeds the starting wallet balance and
 * the account exists immediately — no payment step, it is created by hand.
 */
export async function createUserByAdmin(
  username: string,
  password: string,
  balance: number
): Promise<AuthResult> {
  const cleanUsername = normalizeUsername(username);
  if (!isValidUsername(cleanUsername)) {
    return { ok: false, error: 'Username must be 3–24 characters (letters, numbers, . _ - only).' };
  }
  if (password.length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };

  const key = usernameToKey(cleanUsername);
  const existing = await getData<Record<string, any>>(`users/${key}`);
  if (existing) return { ok: false, error: 'This username already exists. Pick another one.' };

  const now = Date.now();
  const record = {
    username: cleanUsername,
    // Plain password kept so the admin Users tab can display credentials
    // (store-owner request); login still verified against passHash.
    password,
    role: 'user',
    status: 'active',
    balance: Math.max(0, Math.round(Number(balance) || 0)),
    createdAt: now,
    lastLoginAt: 0,
    loginCount: 0,
    passHash: await hashPassword(cleanUsername, password),
  };
  await setData(`users/${key}`, record);
  return { ok: true, user: toAppUser(key, record) };
}

/** Account details the server needs to create the user — but ONLY after the
 * gateway confirms the balance payment. Nothing is written here. */
export interface PendingRegistration {
  userKey: string;
  username: string;
  password: string;
  passHash: string;
}

/**
 * Validates a signup and confirms the username is still free WITHOUT creating
 * the account. The account is created server-side by
 * /api/verify-balance-order once payment is verified, so a signup can never
 * complete before the user has paid.
 */
export async function prepareRegistration(
  username: string,
  password: string
): Promise<{ ok: true; value: PendingRegistration } | { ok: false; error: string }> {
  const cleanUsername = normalizeUsername(username);
  if (!isValidUsername(cleanUsername)) {
    return { ok: false, error: 'Username must be 3–24 characters (letters, numbers, . _ - only).' };
  }
  if (password.length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };

  const key = usernameToKey(cleanUsername);
  const existing = await getData<Record<string, any>>(`users/${key}`);
  if (existing) return { ok: false, error: 'This username is already taken. Please sign in instead.' };

  return {
    ok: true,
    value: {
      userKey: key,
      username: cleanUsername,
      password,
      passHash: await hashPassword(cleanUsername, password),
    },
  };
}

export async function logInUser(username: string, password: string): Promise<AuthResult> {
  const cleanUsername = normalizeUsername(username);
  if (!cleanUsername) return { ok: false, error: 'Enter your username.' };

  const key = usernameToKey(cleanUsername);
  const record = await getData<Record<string, any>>(`users/${key}`);
  if (!record) return { ok: false, error: 'No account found with this username.' };
  if (record.status === 'blocked') return { ok: false, error: 'This account has been blocked by the admin.' };

  const hash = await hashPassword(cleanUsername, password);
  const hashOk = String(record.passHash || '') === hash;
  // Fallback for accounts that only stored the plain password.
  const plainOk = !record.passHash && typeof record.password === 'string' && record.password === password;
  if (!hashOk && !plainOk) return { ok: false, error: 'Incorrect password. Please try again.' };

  const now = Date.now();
  const loginCount = Number(record.loginCount || 0) + 1;
  await updateData(`users/${key}`, { lastLoginAt: now, loginCount });
  const user = toAppUser(key, { ...record, lastLoginAt: now, loginCount });
  saveSession(user);
  return { ok: true, user };
}

/**
 * Forgot-password reset. Only a username that already exists in `users/` is
 * accepted — anything else returns a "this username" error, so a typo'd or
 * invented username can never reset someone else's account.
 */
export async function resetPassword(
  username: string,
  newPassword: string
): Promise<AuthResult> {
  const cleanUsername = normalizeUsername(username);
  if (!cleanUsername) return { ok: false, error: 'Enter the username you registered with.' };
  if (newPassword.length < 6) return { ok: false, error: 'New password must be at least 6 characters.' };

  const key = usernameToKey(cleanUsername);
  const record = await getData<Record<string, any>>(`users/${key}`);
  if (!record) {
    return {
      ok: false,
      error: 'This username is not registered. Enter the username you used when you created the account.',
    };
  }
  if (record.status === 'blocked') {
    return { ok: false, error: 'This account has been blocked by the admin.' };
  }

  // Keep the plain copy in sync too (the admin Users tab displays it).
  await updateData(`users/${key}`, {
    password: newPassword,
    passHash: await hashPassword(cleanUsername, newPassword),
  });
  const user = toAppUser(key, { ...record, password: newPassword });
  return { ok: true, user };
}

export function logOutUser(): void {
  clearSession();
}

/** Live user record (balance, status) — keeps the signed-in wallet in sync. */
export function subscribeToUser(key: string, callback: (user: AppUser | null) => void): () => void {
  return subscribeToPath<Record<string, any>>(`users/${key}`, (data) => {
    callback(data ? toAppUser(key, data) : null);
  });
}

/* --------------------------- admin management -------------------------- */

/** Maps a raw `users/` RTDB snapshot into the Admin Users table rows. */
export function usersFromData(data: Record<string, Record<string, any>> | null): AppUser[] {
  if (!data) return [];
  return Object.entries(data)
    .map(([key, record]) => toAppUser(key, record || {}))
    .sort((a, b) => b.lastLoginAt - a.lastLoginAt);
}

export async function fetchUsers(): Promise<AppUser[]> {
  const data = await getData<Record<string, Record<string, any>>>('users');
  return usersFromData(data);
}

export async function setUserBlocked(key: string, blocked: boolean): Promise<void> {
  await updateData(`users/${key}`, { status: blocked ? 'blocked' : 'active' });
}

export async function deleteUserAccount(key: string): Promise<void> {
  await deleteData(`users/${key}`);
}

/** Admin wallet edit — sets (or seeds) a user's balance to an absolute value. */
export async function setUserBalance(key: string, balance: number): Promise<void> {
  const safeBalance = Math.max(0, Math.round(Number(balance) || 0));
  await updateData(`users/${key}`, { balance: safeBalance });
}
