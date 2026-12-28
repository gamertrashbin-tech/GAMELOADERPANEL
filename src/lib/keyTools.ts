// Key tools — the user's Menu → Delete Key / Reset Key.
//
// Delete removes the pasted key from stock. Reset NEVER touches stock: it
// validates the key and sends the admin a "please reset this key" request,
// and the admin resets it manually after it arrives. Both actions notify
// the same chat as Request Stock. The Telegram delivery is best-effort and
// silent — no bot identity, nothing that could leak which bot is used back
// to the user. Only keys the signed-in account generated may be acted on.

import { getData, deleteData } from './firebase';
import { LicenseKey } from '../types';

export type KeyActionMode = 'delete' | 'reset';

export type KeyActionError =
  | 'empty'
  | 'not_found'
  | 'not_owned'
  | 'already_available'
  | 'failed';

export interface KeyActionResult {
  ok: boolean;
  error?: KeyActionError;
}

/** Stock records also carry `usedBy` (written when the key is issued). */
type KeyRecord = Omit<LicenseKey, 'id'>;

/** Fire-and-forget delivery to the admin's ticket bot (the same chat as
    Request Stock). Never throws and never reports bot details. */
function notifyKeyAction(
  mode: KeyActionMode,
  key: string,
  userKey: string,
  username: string
): void {
  fetch('/api/ticket-bot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'key-action', mode, key, userKey, username }),
  }).catch(() => {
    /* the stock record is already updated — the admin sees the effect in stock either way */
  });
}

/** Applies the action to the stock record, then notifies the admin. */
export async function performKeyAction(options: {
  mode: KeyActionMode;
  key: string;
  userKey: string;
  username: string;
  ownedKeys: string[];
}): Promise<KeyActionResult> {
  const mode: KeyActionMode = options.mode === 'reset' ? 'reset' : 'delete';
  const key = String(options.key || '').trim();
  const userKey = String(options.userKey || '').trim();
  if (!key || !userKey) return { ok: false, error: 'empty' };

  let records: Record<string, KeyRecord> | null = null;
  try {
    records = await getData<Record<string, KeyRecord>>('licenseKeys');
  } catch {
    return { ok: false, error: 'failed' };
  }

  const entry = Object.entries(records || {}).find(
    ([, record]) => String(record?.key || '').trim() === key
  );
  if (!entry) return { ok: false, error: 'not_found' };

  const [id, record] = entry;

  // Ownership: the account's orders carry the keys it generated, and issued
  // stock records carry `usedBy` — either one proves this key is theirs.
  const owned =
    options.ownedKeys.includes(key) || String(record.usedBy || '') === userKey;
  if (!owned) return { ok: false, error: 'not_owned' };

  try {
    if (mode === 'delete') {
      await deleteData(`licenseKeys/${id}`);
    } else {
      // Reset never changes stock — the admin resets manually once the
      // request arrives. Only a key that is already unused is refused,
      // since there would be nothing to reset.
      if (!record.used) return { ok: false, error: 'already_available' };
    }
  } catch {
    return { ok: false, error: 'failed' };
  }

  notifyKeyAction(mode, key, userKey, options.username);
  return { ok: true };
}
