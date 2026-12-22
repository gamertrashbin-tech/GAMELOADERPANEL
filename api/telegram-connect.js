// Registers the welcome-message webhook with Telegram.
//
// Called by the Admin panel (Settings → Save) with the bot token the admin
// wants the welcome message to come from:
//
//   1. getMe       — validates the token and learns the bot's @username
//   2. setWebhook  — points Telegram at /api/telegram-webhook with a
//                    per-installation secret token
//   3. Firebase    — stores the secret, the site origin and the bot
//                    username under settings/telegram (merge, so the token
//                    and welcome message written by the panel survive)
//
// Body: { token, origin, adminUser, adminPass }
//   origin        — window.location.origin; must be https for setWebhook
//                   (Telegram rejects plain http, so local dev validates the
//                   token but skips registration — the panel shows a warning)
//   adminUser/Pass — checked against settings/admin so random callers cannot
//                   re-point the configured bot.

import crypto from 'node:crypto';
import { dbGet, dbPatch, sendJson } from '../server/commerce.js';

async function telegramApi(token, method, payload) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  return response.json().catch(() => ({}));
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
    const token = String(body.token || '').trim();

    // Cheap gate against random callers re-pointing the configured bot —
    // the panel has just saved these credentials in the same save pass.
    const admin = await dbGet('settings/admin').catch(() => null);
    const expectedUser = String(admin?.username || 'admin');
    const expectedPass = String(admin?.password || 'password123');
    if (String(body.adminUser || '') !== expectedUser || String(body.adminPass || '') !== expectedPass) {
      return sendJson(response, 403, { error: 'Admin credentials required to connect a bot.' });
    }

    // Token cleared in the panel — nothing to register.
    if (!token) {
      return sendJson(response, 200, { ok: true, connected: false, reason: 'no_token' });
    }

    const me = await telegramApi(token, 'getMe');
    if (!me.ok || !me.result?.username) {
      const detail = String(me.description || '').slice(0, 200);
      return sendJson(response, 400, { ok: false, error: `Telegram rejected this bot token.${detail ? ` (${detail})` : ''}` });
    }
    const botUsername = `@${me.result.username}`;

    const siteOrigin = String(body.origin || '').replace(/\/+$/, '');
    const originHost = siteOrigin.replace(/^https?:\/\//i, '').split('/')[0].split(':')[0];
    // Telegram only accepts publicly reachable https webhooks — the deployed
    // site qualifies, localhost/WebView origins (dev, Capacitor) do not.
    if (!/^https:\/\//i.test(siteOrigin) || /^(localhost|127\.0\.0\.1)$/i.test(originHost)) {
      await dbPatch('settings/telegram', { botToken: token, botUsername });
      return sendJson(response, 200, { ok: true, botUsername, webhook: 'skipped_insecure_origin' });
    }

    const secret = crypto.randomBytes(24).toString('hex');
    const webhookUrl = `${siteOrigin}/api/telegram-webhook`;
    const hook = await telegramApi(token, 'setWebhook', {
      url: webhookUrl,
      secret_token: secret,
      // A fresh connect must not replay queued old messages as a burst of
      // welcome replies.
      drop_pending_updates: true,
      allowed_updates: ['message'],
    });
    if (!hook.ok) {
      const detail = String(hook.description || '').slice(0, 200);
      await dbPatch('settings/telegram', { botToken: token, botUsername });
      return sendJson(response, 502, { ok: false, botUsername, error: `Webhook registration failed.${detail ? ` (${detail})` : ''}` });
    }

    // Merge — the welcome message written by the panel in the same pass stays.
    // botToken is written here too so the stored token always matches the one
    // that owns the webhook.
    await dbPatch('settings/telegram', {
      botToken: token,
      botUsername,
      webhookSecret: secret,
      siteUrl: siteOrigin,
      webhookUrl,
      webhookSetAt: Date.now(),
    });

    return sendJson(response, 200, { ok: true, botUsername, webhook: 'set' });
  } catch (error) {
    console.error('Telegram connect failed:', error?.message);
    return sendJson(response, 500, { error: 'Could not connect the bot. Please try again.' });
  }
}
