import { dbGet, dbPut, dbPatch, dbGetWithEtag, sendJson, publicError, getFamGatewayApiKey, sanitizeKey } from '../server/commerce.js';

const FAM_SUCCESS_STATUSES = ['success', 'paid', 'captured', 'completed', 'approved'];

// Authoritative server-to-server gateway check (same contract as the store
// checkout): /api/verify-order.php with X-Api-Key. Flat or nested responses
// are both accepted.
async function verifyFamPayment(famOrderId, apiKey) {
  const famResponse = await fetch(`https://famgateway.in/api/verify-order.php?order_id=${encodeURIComponent(famOrderId)}`, {
    headers: { 'X-Api-Key': apiKey },
  });
  if (famResponse.status === 401 || famResponse.status === 403) {
    const error = new Error('API key rejected');
    error.code = 'auth';
    throw error;
  }
  const fam = await famResponse.json().catch(() => ({}));
  const data = fam && typeof fam.data === 'object' ? fam.data : fam;
  const status = String(data?.status || fam?.status || '').toLowerCase();
  return { paid: FAM_SUCCESS_STATUSES.includes(status), data, fam, status };
}

// Idempotency marker for this credit, stored as a direct child of the user
// node. It MUST be a single valid RTDB key: Firebase rejects any key that
// contains . $ # [ ] / with HTTP 400, so a nested path like
// `balanceCredits/<orderId>` would make every wallet credit fail.
const creditMarkerKey = (famOrderId) => `credit_${sanitizeKey(famOrderId)}`;

// Credits the wallet in ONE atomic write to the user node: the new balance
// plus a per-order marker live in the same update, so a retry can never pay
// twice. If-Match makes the read-modify-write safe against concurrent
// logins / balance edits.
async function creditWallet(session, paymentId) {
  const userPath = `users/${session.userKey}`;
  const markerKey = creditMarkerKey(session.famOrderId);
  const amount = Math.round(Number(session.balance) || 0);

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const snapshot = await dbGetWithEtag(userPath);
    let user = snapshot.value;

    if (!user) {
      // A signup order: the account did not exist before this payment, so it
      // is created here — only now, with the payment already confirmed.
      if (!session.register) {
        const error = new Error('Account no longer exists.');
        error.code = 'missing_user';
        throw error;
      }
      const now = Date.now();
      user = {
        key: session.userKey,
        username: String(session.register.username || session.userKey),
        // Plain password kept only so the admin Users tab can show credentials;
        // login is verified against passHash.
        password: String(session.register.password || ''),
        role: 'user',
        status: 'active',
        balance: 0,
        createdAt: now,
        lastLoginAt: 0,
        loginCount: 0,
        passHash: String(session.register.passHash || ''),
        registeredAfterPayment: true,
      };
    } else if (session.register && !user[markerKey]) {
      // Username was taken while this signup was paying — do not overwrite
      // somebody else's account.
      const error = new Error('This username was taken while you were paying.');
      error.code = 'username_taken';
      throw error;
    }

    if (user[markerKey]) {
      // Already credited by a previous attempt — idempotent success.
      return Math.round(Number(user.balance) || 0);
    }
    const nextBalance = Math.round((Number(user.balance) || 0) + amount);
    try {
      await dbPut(userPath, {
        ...user,
        balance: nextBalance,
        [markerKey]: {
          amount,
          packageId: session.packageId,
          inr: session.inr,
          paymentId,
          at: Date.now(),
        },
      }, { 'if-match': snapshot.headers.get('etag') || '*' });
      return nextBalance;
    } catch {
      // Another write won the race — re-read and try again.
    }
  }

  const error = new Error('Wallet is busy, try again.');
  error.code = 'busy';
  throw error;
}

export default async function handler(request, response) {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (request.method === 'OPTIONS') return response.status(204).end();
  if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed.' });

  const body = request.body || {};
  const famOrderId = String(body.famOrderId || '').trim();
  if (!famOrderId) return sendJson(response, 400, { error: 'Payment verification details are missing.' });

  const sessionKey = sanitizeKey(famOrderId);

  try {
    const sessionResult = await dbGetWithEtag(`balanceOrders/${sessionKey}`);
    const session = sessionResult.value;
    if (!session) return sendJson(response, 404, { error: 'Balance payment session not found.' });

    if (session.status === 'credited') {
      const user = await dbGet(`users/${session.userKey}`);
      return sendJson(response, 200, {
        credited: true,
        alreadyCredited: true,
        balance: Math.round(Number(user?.balance) || 0),
        creditBalance: Math.round(Number(session.balance) || 0),
      });
    }

    const apiKey = await getFamGatewayApiKey();
    if (!apiKey) {
      return sendJson(response, 503, { error: 'Payment verification is unavailable. Please contact support with your payment ID.' });
    }

    const verification = await verifyFamPayment(famOrderId, apiKey);
    if (verification.code === 'auth') {
      await dbPatch(`balanceOrders/${sessionKey}`, { status: 'needs_review', reviewReason: 'Gateway rejected the stored API key', reviewUpdatedAt: Date.now() });
      return sendJson(response, 502, { error: 'Payment verification is temporarily failing. Please contact support with your payment ID.' });
    }
    if (!verification.paid) {
      // Not paid yet (or failed) — the wallet screen keeps polling until expiry.
      return sendJson(response, 202, { pending: true, status: verification.status || 'pending' });
    }

    const paidAmount = Number(verification.data?.amount ?? verification.data?.payable_amount ?? verification.fam?.amount ?? 0);
    if (Number.isFinite(paidAmount) && paidAmount > 0 && Math.abs(paidAmount - Number(session.inr)) > 1) {
      await dbPatch(`balanceOrders/${sessionKey}`, { status: 'needs_review', reviewReason: `Amount mismatch: expected ${session.inr}, got ${paidAmount}`, reviewUpdatedAt: Date.now() });
      return sendJson(response, 409, { error: 'This payment needs a manual review. Please contact support with your payment ID.' });
    }

    const paymentId = String(verification.data?.transaction_id || verification.data?.utr || verification.fam?.transaction_id || verification.fam?.utr || `FAM-${famOrderId}`);

    let newBalance;
    try {
      newBalance = await creditWallet(session, paymentId);
    } catch (error) {
      if (error?.code === 'username_taken') {
        await dbPatch(`balanceOrders/${sessionKey}`, { status: 'needs_review', reviewReason: 'Signup username was taken during payment', reviewUpdatedAt: Date.now() });
        return sendJson(response, 409, { error: 'That username was taken while you were paying, so no account was created. Please register again with a different username — contact support about your payment.' });
      }
      if (error?.code === 'missing_user') {
        await dbPatch(`balanceOrders/${sessionKey}`, { status: 'needs_review', reviewReason: 'Account was deleted before the credit landed', reviewUpdatedAt: Date.now() });
        return sendJson(response, 409, { error: 'This account no longer exists. Please contact support with your payment ID.' });
      }
      // Keep the underlying Firebase rejection for debugging — the customer
      // never sees it, but the admin can read it in the Balance tab.
      const detail = [error?.code, error?.detail, error?.message]
        .filter(Boolean)
        .map((part) => (typeof part === 'object' ? JSON.stringify(part) : String(part)))
        .join(' · ');
      await dbPatch(`balanceOrders/${sessionKey}`, { status: 'needs_review', reviewReason: `Wallet credit could not be applied${detail ? ` (${detail})` : ''}`, reviewUpdatedAt: Date.now() });
      return sendJson(response, 409, { error: 'Your payment was received but the balance could not be added. Please contact support with your payment ID — do not pay again.' });
    }

    await dbPatch(`balanceOrders/${sessionKey}`, {
      status: 'credited',
      paymentId,
      creditedAt: Date.now(),
      newBalance,
    });

    return sendJson(response, 200, {
      credited: true,
      balance: newBalance,
      creditBalance: Math.round(Number(session.balance) || 0),
    });
  } catch (error) {
    console.error('Balance verification failed:', error?.message);
    return sendJson(response, 500, { error: publicError(error, 'Payment verification failed. Please contact support with your payment ID.') });
  }
}
