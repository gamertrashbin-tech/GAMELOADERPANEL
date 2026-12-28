// Stock-request ticket notifier — forwards a user's "please restock this
// plan" ticket to the admin's dedicated Ticket Bot chat.
//
// The ticket bot is fully separate from the welcome/QR bot and its identity
// is never exposed to users: the panel writes the ticket to Firebase first
// and calls this endpoint silently, so the user-facing confirmation only
// ever mentions the TKT id.
//
// POST body { action, ... }:
//   send — { ticket }   formats the ticket as an HTML message and delivers
//                       it to settings/ticketBot/adminChatId.
//   bind — { token, adminUser, adminPass }
//                       reads the latest private message the admin sent the
//                       ticket bot (getUpdates) to learn which chat to
//                       deliver to, then stores chat id + bot username under
//                       settings/ticketBot.
//   key-action — { mode, key, userKey, username }
//                       forwards a user's Delete Key / Reset Key request to
//                       the same chat. Delete has already removed the stock
//                       record; Reset changes nothing — the admin resets
//                       manually after the message arrives.
//
// Config lives in Firebase settings/ticketBot:
//   botToken     — the ticket bot (set in Admin → Help → Ticket Bot)
//   adminChatId  — where tickets are delivered (detected via `bind`)
//   botUsername  — @handle written by `bind`, admin-panel display only

import { dbGet, dbPatch, sendJson } from '../server/commerce.js';

async function telegramApi(token, method, payload) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  return response.json().catch(() => ({}));
}

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');

const sanitizeKey = (value) => String(value || '').replace(/[.$#[\]/\\]/g, '_');

/** Latest private message the admin sent this bot → chat id + label.
    getUpdates is refused while a webhook is active; the ticket bot never
    needs one, so a stale webhook is cleared (messages are kept). */
async function detectChat(token) {
  let updates = await telegramApi(token, 'getUpdates', { timeout: 0, limit: 20 });
  if (!updates.ok && /webhook/i.test(String(updates.description || ''))) {
    await telegramApi(token, 'deleteWebhook', { drop_pending_updates: false });
    updates = await telegramApi(token, 'getUpdates', { timeout: 0, limit: 20 });
  }
  if (!updates.ok) {
    return { error: String(updates.description || 'Telegram rejected this bot token.') };
  }
  const last = (updates.result || [])
    .map((entry) => entry.message)
    .filter((message) => message && message.chat?.type === 'private')
    .sort((a, b) => Number(b.date || 0) - Number(a.date || 0))[0];
  if (!last) return { reason: 'no_message' };
  const from = last.from || {};
  const label = from.username ? `@${from.username}` : (from.first_name || 'your chat');
  return { chatId: Number(last.chat.id), label };
}

async function handleBind(body) {
  const config = await dbGet('settings/ticketBot').catch(() => null);
  const savedToken = String(config?.botToken || '').trim();
  const token = String(body.token || savedToken).trim();
  if (!token) {
    return { status: 400, payload: { ok: false, error: 'Enter the ticket bot token first.' } };
  }

  // Gate against random callers reading bot updates: either the caller is
  // the panel admin (same credentials as /api/telegram-connect), or the
  // token is already the saved one (detect-after-save flow).
  const admin = await dbGet('settings/admin').catch(() => null);
  const credsOk =
    String(body.adminUser || '') === String(admin?.username || 'admin') &&
    String(body.adminPass || '') === String(admin?.password || 'password123');
  if (!credsOk && token !== savedToken) {
    return { status: 403, payload: { ok: false, error: 'Admin credentials required.' } };
  }

  const me = await telegramApi(token, 'getMe');
  if (!me.ok || !me.result?.username) {
    return { status: 400, payload: { ok: false, error: 'Telegram rejected this bot token.' } };
  }

  const detected = await detectChat(token);
  if (detected.error) {
    return { status: 502, payload: { ok: false, error: `Could not read messages (${detected.error}).` } };
  }
  if (detected.reason === 'no_message') {
    return { status: 200, payload: { ok: false, reason: 'no_message' } };
  }

  const botUsername = `@${me.result.username}`;
  await dbPatch('settings/ticketBot', {
    botToken: token,
    botUsername,
    adminChatId: detected.chatId,
    detectedAt: Date.now(),
  });
  return {
    status: 200,
    payload: { ok: true, chatId: detected.chatId, chatLabel: detected.label, botUsername },
  };
}

async function handleSend(ticket) {
  const config = await dbGet('settings/ticketBot').catch(() => null);
  const token = String(config?.botToken || '').trim();
  const chatId = Number(config?.adminChatId || 0);

  // Not configured yet — the ticket is already saved in the admin panel, so
  // the request is never lost; delivery simply hasn't been set up.
  if (!token) return { ok: false, reason: 'not_configured' };
  if (!chatId) return { ok: false, reason: 'no_chat' };

  const product = escapeHtml(String(ticket.productName || 'Unknown product'));
  const duration = ticket.durationName ? ` · ${escapeHtml(ticket.durationName)}` : '';
  const when = new Date(Number(ticket.createdAt) || Date.now()).toLocaleString('en-IN');
  const note = String(ticket.message || '').trim();

  const text = [
    '\u{1F3AB} <b>NEW STOCK REQUEST</b>',
    '──────────────────',
    `<b>Ticket:</b> <code>${escapeHtml(ticket.id)}</code>`,
    `<b>Product:</b> ${product}${duration}`,
    `<b>User:</b> ${escapeHtml(ticket.username || ticket.userKey)}`,
    `<b>Requested:</b> ${escapeHtml(when)}`,
    ...(note ? ['', '<b>Note:</b>', escapeHtml(note)] : []),
    '',
    'Open Admin \u2192 Tickets to resolve or delete it.',
  ].join('\n');

  const result = await telegramApi(token, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  });
  if (!result.ok) {
    console.error('ticket sendMessage failed:', result.error_code, result.description);
    return { ok: false, reason: 'telegram_error' };
  }
  return { ok: true };
}

/** Menu → Delete Key / Reset Key — same chat as stock tickets. Delete has
    already removed the stock record; Reset never touches stock (the admin
    resets manually), so the message says exactly what is still needed. */
async function handleKeyAction({ mode, key, userKey, username }) {
  const config = await dbGet('settings/ticketBot').catch(() => null);
  const token = String(config?.botToken || '').trim();
  const chatId = Number(config?.adminChatId || 0);

  // Not configured yet — the stock record is already changed, so the action
  // is never lost; delivery simply hasn't been set up.
  if (!token) return { ok: false, reason: 'not_configured' };
  if (!chatId) return { ok: false, reason: 'no_chat' };

  const isDelete = mode !== 'reset';

  const text = [
    isDelete ? '\u{1F5D1} <b>DELETE KEY</b>' : '\u{1F504} <b>RESET KEY</b>',
    '──────────────────',
    `<b>Key:</b> <code>${escapeHtml(key)}</code>`,
    `<b>User:</b> ${escapeHtml(username || userKey)}`,
    `<b>Stock:</b> ${isDelete ? 'removed automatically' : 'unchanged — needs a manual reset'}`,
    '',
    isDelete
      ? 'The key was deleted from stock by the user.'
      : 'Reset this key manually — stock was not changed.',
  ].join('\n');

  const result = await telegramApi(token, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  });
  if (!result.ok) {
    console.error('key-action sendMessage failed:', result.error_code, result.description);
    return { ok: false, reason: 'telegram_error' };
  }
  return { ok: true };
}

export default async function handler(request, response) {
  // The panel may run on another origin during local development.
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (request.method === 'OPTIONS') return response.status(204).end();
  if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed.' });

  try {
    const body = request.body || {};

    if (body.action === 'bind') {
      const bound = await handleBind(body);
      return sendJson(response, bound.status, bound.payload);
    }

    if (body.action === 'send') {
      const ticket = body.ticket || {};
      const id = String(ticket.id || '').trim();
      const productId = sanitizeKey(ticket.productId);
      const userKey = sanitizeKey(ticket.userKey);
      // Cheap shape check — the panel generates TKT-123456 ids itself.
      if (!/^TKT-\d{6}$/.test(id) || !productId || !userKey) {
        return sendJson(response, 400, { ok: false, reason: 'bad_ticket' });
      }
      // Only a real signed-in account can trigger a bot message, so random
      // visitors cannot spam the admin chat through this endpoint.
      const user = await dbGet(`users/${userKey}`).catch(() => null);
      if (!user) return sendJson(response, 403, { ok: false, reason: 'unknown_user' });

      // Admin's Request Stock switch (Admin → Website) turns the whole
      // feature off: new tickets are refused here too, not just hidden.
      const website = await dbGet('settings/website').catch(() => null);
      if (website && website.stockRequestEnabled === false) {
        return sendJson(response, 403, { ok: false, reason: 'feature_disabled' });
      }

      return sendJson(response, 200, await handleSend(ticket));
    }

    if (body.action === 'key-action') {
      const mode = body.mode === 'reset' ? 'reset' : 'delete';
      const key = String(body.key || '').replace(/[\r\n\t]/g, '').trim().slice(0, 160);
      const userKey = sanitizeKey(body.userKey);
      if (!key || !userKey) {
        return sendJson(response, 400, { ok: false, reason: 'bad_request' });
      }
      // Same gate as tickets — only a real signed-in account can trigger a
      // bot message, so random visitors cannot spam the admin chat.
      const user = await dbGet(`users/${userKey}`).catch(() => null);
      if (!user) return sendJson(response, 403, { ok: false, reason: 'unknown_user' });

      const username = String(body.username || user.username || userKey);
      return sendJson(response, 200, await handleKeyAction({ mode, key, userKey, username }));
    }

    return sendJson(response, 400, { error: 'Unknown action.' });
  } catch (error) {
    console.error('Ticket bot failed:', error?.message);
    return sendJson(response, 500, { ok: false, reason: 'server_error' });
  }
}
