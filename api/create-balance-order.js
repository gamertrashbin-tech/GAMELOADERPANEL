import { dbGet, dbPut, sendJson, createFamOrder, getFamGatewayApiKey, sanitizeKey } from '../server/commerce.js';

// Starts a Scan & Pay balance top-up for a registered reseller account.
// The package price (₹) comes from the admin-managed balancePackages node —
// the client never sends an amount, so a package cannot be underpaid.
export default async function handler(request, response) {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (request.method === 'OPTIONS') return response.status(204).end();
  if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed.' });

  try {
    const body = request.body || {};
    const userKey = sanitizeKey(body.userKey);
    const packageId = sanitizeKey(body.packageId);
    // Optional: a signup that has not been written yet. The account is only
    // created after the gateway confirms payment (see verify-balance-order).
    const register = body.register && typeof body.register === 'object' ? body.register : null;
    if (!userKey || !packageId) {
      return sendJson(response, 400, { error: 'Missing account or balance package.' });
    }

    const balancePackage = await dbGet(`balancePackages/${packageId}`);
    const user = register ? null : await dbGet(`users/${userKey}`);

    if (register) {
      const regUsername = String(register.username || '').trim();
      const regPassHash = String(register.passHash || '').trim();
      if (!regUsername || !regPassHash) {
        return sendJson(response, 400, { error: 'Registration details are incomplete. Please try again.' });
      }
      // Reject an already-taken username BEFORE the user pays anything.
      const clash = await dbGet(`users/${userKey}`);
      if (clash) {
        return sendJson(response, 409, { error: 'This username is already taken. Please sign in instead.' });
      }
    } else {
      if (!user) return sendJson(response, 404, { error: 'Account not found. Please sign in again.' });
      if (user.status === 'blocked') {
        return sendJson(response, 403, { error: 'This account has been blocked by the admin.' });
      }
    }

    if (!balancePackage || balancePackage.enabled === false) {
      return sendJson(response, 404, { error: 'This balance package is unavailable right now.' });
    }

    const amountInr = Math.round(Number(balancePackage.inr) || 0);
    const creditBalance = Math.round(Number(balancePackage.balance) || 0);
    if (amountInr <= 0 || creditBalance <= 0) {
      return sendJson(response, 400, { error: 'This balance package is not configured correctly. Please contact support.' });
    }

    const famApiKey = await getFamGatewayApiKey();
    if (!famApiKey) {
      return sendJson(response, 503, { error: 'Online payment is currently unavailable. Please contact the store owner to add balance.' });
    }

    const username = register
      ? String(register.username || '').trim()
      : String(user.username || userKey);
    const famOrder = await createFamOrder(famApiKey, amountInr, username);
    const sessionKey = sanitizeKey(famOrder.order_id);

    await dbPut(`balanceOrders/${sessionKey}`, {
      id: sessionKey,
      userKey,
      username,
      packageId,
      inr: amountInr,
      balance: creditBalance,
      gateway: 'famgateway',
      famOrderId: famOrder.order_id,
      upiIntent: famOrder.upi_intent || '',
      upiId: famOrder.upi_id || '',
      qrUrl: famOrder.qr_url || '',
      status: 'created',
      // Signup orders carry the account payload; it is written to users/ only
      // after the gateway confirms the payment.
      ...(register
        ? { register: {
            username: String(register.username || '').trim(),
            password: String(register.password || ''),
            passHash: String(register.passHash || '').trim(),
          } }
        : {}),
      createdAt: Date.now(),
    });

    return sendJson(response, 200, {
      famOrderId: famOrder.order_id,
      displayAmount: amountInr,
      creditBalance,
      qrUrl: famOrder.qr_url || '',
      upiIntent: famOrder.upi_intent || '',
      upiId: famOrder.upi_id || '',
      expiresAt: famOrder.expires_at_ist || '',
    });
  } catch (error) {
    console.error('Create balance order failed:', error?.message);
    return sendJson(response, 400, { error: 'Unable to start balance payment. Please try again or contact support.' });
  }
}
