// Telegram webhook — sends the admin-configured welcome message when a
// user starts the bot (/start).
//
// Registered by /api/telegram-connect with a secret token; every delivery
// must echo it in X-Telegram-Bot-Api-Secret-Token, so only Telegram can
// trigger replies — nobody who merely guesses the URL.
//
// Config lives in Firebase settings/telegram:
//   botToken        — which bot speaks (falls back to TELEGRAM_BOT_TOKEN)
//   welcomeMessage  — template; {name} / {username} placeholders
//   siteUrl         — origin captured at connect time, used for the
//                     "Open Game Panel" mini-app button

import { dbGet, sendJson } from '../server/commerce.js';

const DEFAULT_WELCOME =
  '👋 Welcome to Game Panel, {name}!\n\n' +
  'Grab license keys, top up your balance and track orders — all in one place.\n\n' +
  'Tap the button below to open the panel 🚀';

export default async function handler(request, response) {
  if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed.' });

  const config = await dbGet('settings/telegram').catch(() => null);

  // Only accept updates signed with the secret we registered at connect time.
  const secret = config && typeof config.webhookSecret === 'string' ? config.webhookSecret : '';
  const provided = request.headers['x-telegram-bot-api-secret-token'];
  if (!secret || String(provided || '') !== secret) {
    return sendJson(response, 401, { error: 'Unauthorized.' });
  }

  const update = request.body || {};
  const message = update.message;
  // Private chats only, /start only (covers /start and /start <payload>).
  if (!message || message.chat?.type !== 'private') return sendJson(response, 200, { ok: true });
  const text = String(message.text || '').trim();
  if (!/^\/start(@\S+)?(\s|$)/.test(text)) return sendJson(response, 200, { ok: true });

  const token = String(config.botToken || '').trim() || String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = Number(message.chat?.id);
  if (!token || !chatId) return sendJson(response, 200, { ok: true });

  const firstName = String(message.from?.first_name || message.from?.username || 'there');
  const username = message.from?.username ? `@${message.from.username}` : firstName;
  const template = String(config.welcomeMessage || '').trim() || DEFAULT_WELCOME;
  const welcome = template
    .replace(/\{name\}/g, firstName)
    .replace(/\{username\}/g, username)
    .slice(0, 4000); // Telegram's message cap is 4096

  const payload = { chat_id: chatId, text: welcome };
  const siteUrl = String(config.siteUrl || '').replace(/\/+$/, '');
  if (/^https:\/\//i.test(siteUrl)) {
    payload.reply_markup = { inline_keyboard: [[{ text: '🚀 Open Game Panel', web_app: { url: siteUrl } }]] };
  }

  const send = (body) => fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).then((r) => r.json()).catch(() => ({}));

  let result = await send(payload);
  // If Telegram refuses the mini-app button (URL policy), the welcome text
  // still matters more — retry once without the keyboard.
  if (!result.ok && payload.reply_markup) {
    delete payload.reply_markup;
    result = await send(payload);
  }
  if (!result.ok) console.error('Welcome sendMessage failed:', result.error_code, result.description);

  // Always 2xx — Telegram retries non-2xx deliveries and would double-send.
  return sendJson(response, 200, { ok: !!result.ok });
}
