// Local development API server — mirrors the Vercel `api/` folder so
// `npm run dev` can talk to the same endpoints in production.
//
//   npm run dev:api     → this server on :8787
//   npm run dev         → vite on :3000 (proxies /api → :8787)
//
// Production keeps using Vercel's serverless functions unchanged.

import express from 'express';
import createPaymentOrder from './create-payment-order.js';
import verifyAndIssueKey from './verify-and-issue-key.js';
import createBalanceOrder from './create-balance-order.js';
import verifyBalanceOrder from './verify-balance-order.js';
import generateKey from './generate-key.js';
import qrImage from './qr-image.js';
import sendQr from './send-qr.js';
import openUpi from './open-upi.js';
import telegramWebhook from './telegram-webhook.js';
import telegramConnect from './telegram-connect.js';
import ticketBot from './ticket-bot.js';

const PORT = Number(process.env.API_PORT || 8787);
const app = express();
app.use(express.json({ limit: '1mb' }));

const mount = (path, handler) => {
  app.all(path, (request, response) => {
    Promise.resolve(handler(request, response)).catch((error) => {
      console.error(`Unhandled API error on ${path}:`, error?.message);
      if (!response.headersSent) response.status(500).json({ error: 'Internal server error.' });
    });
  });
};

mount('/api/create-payment-order', createPaymentOrder);
mount('/api/verify-and-issue-key', verifyAndIssueKey);
mount('/api/create-balance-order', createBalanceOrder);
mount('/api/verify-balance-order', verifyBalanceOrder);
mount('/api/generate-key', generateKey);
mount('/api/qr-image', qrImage);
mount('/api/send-qr', sendQr);
mount('/api/open-upi', openUpi);
mount('/api/telegram-webhook', telegramWebhook);
mount('/api/telegram-connect', telegramConnect);
mount('/api/ticket-bot', ticketBot);

app.listen(PORT, () => {
  console.log(`[api] dev API server listening on http://localhost:${PORT}`);
});
