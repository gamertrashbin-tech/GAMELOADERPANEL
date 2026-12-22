import { dbGet, dbPost, dbPut, dbGetWithEtag, sendJson, randomId, sanitizeKey, getMatchingCoupon } from '../server/commerce.js';

// Picks the first free stock key for a product/duration and marks it used.
// ETag + If-Match guarantees two paid orders never receive the same key.
async function reserveStockKey(session, orderId) {
  const inventory = await dbGet('licenseKeys') || {};
  const candidates = Object.entries(inventory)
    .filter(([, key]) => key && key.productId === session.productId && key.durationId === session.durationId && !key.used && String(key.key || '').trim())
    .sort(([firstId], [secondId]) => firstId.localeCompare(secondId));

  for (const [id] of candidates) {
    const snapshot = await dbGetWithEtag(`licenseKeys/${id}`);
    const key = snapshot.value;
    if (!key || key.used || key.productId !== session.productId || key.durationId !== session.durationId || !String(key.key || '').trim()) continue;
    try {
      await dbPut(`licenseKeys/${id}`, {
        ...key,
        used: true,
        usedAt: Date.now(),
        orderId,
        usedBy: session.userKey,
      }, { 'if-match': snapshot.headers.get('etag') || '*' });
      return String(key.key).trim();
    } catch {
      // Another request claimed this key between the read and write — next one.
    }
  }
  return null;
}

// Atomic wallet debit: balance + a per-request marker are written in ONE
// update, so a double-click or a retried request can never charge twice.
async function debitWallet(user, session, requestId, price) {
  const userPath = `users/${session.userKey}`;
  const markerPath = `generatedKeys/${requestId}`;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const snapshot = await dbGetWithEtag(userPath);
    const record = snapshot.value;
    if (!record) {
      const error = new Error('Account not found. Please sign in again.');
      error.code = 'NO_USER';
      throw error;
    }
    if (record.status === 'blocked') {
      const error = new Error('This account has been blocked by the admin.');
      error.code = 'BLOCKED';
      throw error;
    }
    if (record.generatedKeys && record.generatedKeys[requestId]) {
      const error = new Error('This key was already generated. Check your keys list.');
      error.code = 'DUPLICATE';
      throw error;
    }
    const currentBalance = Math.round(Number(record.balance) || 0);
    if (currentBalance < price) {
      const error = new Error('INSUFFICIENT_BALANCE');
      error.code = 'INSUFFICIENT_BALANCE';
      error.balance = currentBalance;
      throw error;
    }
    try {
      await dbPut(userPath, {
        ...record,
        balance: currentBalance - price,
        generatedKeys: {
          ...(record.generatedKeys || {}),
          [requestId]: { at: Date.now(), price, productId: session.productId, durationId: session.durationId },
        },
      }, { 'if-match': snapshot.headers.get('etag') || '*' });
      return currentBalance - price;
    } catch {
      // Concurrent write (login / admin edit) — re-read and retry.
    }
  }

  const error = new Error('Your wallet is busy right now. Please try again.');
  error.code = 'BUSY';
  throw error;
}

// Puts the money back and clears the request marker when no stock key is
// available, so the user is never charged for a failed generation.
async function refundWallet(session, requestId, price) {
  const userPath = `users/${session.userKey}`;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const snapshot = await dbGetWithEtag(userPath);
    const record = snapshot.value;
    if (!record) return;
    const nextGenerated = { ...(record.generatedKeys || {}) };
    delete nextGenerated[requestId];
    try {
      await dbPut(userPath, {
        ...record,
        balance: Math.round((Number(record.balance) || 0) + price),
        generatedKeys: Object.keys(nextGenerated).length ? nextGenerated : undefined,
      }, { 'if-match': snapshot.headers.get('etag') || '*' });
      return;
    } catch {
      /* retry */
    }
  }
}

export default async function handler(request, response) {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (request.method === 'OPTIONS') return response.status(204).end();
  if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed.' });

  try {
    const body = request.body || {};
    const userKey = sanitizeKey(body.userKey);
    const productId = String(body.productId || '').trim();
    const durationId = String(body.durationId || '').trim();
    const couponCode = String(body.couponCode || '').trim();
    const requestId = sanitizeKey(body.requestId) || randomId('req_');
    if (!userKey || !productId || !durationId) {
      return sendJson(response, 400, { error: 'Please select a product and duration.' });
    }

    const [products, durations, prices, coupons, userSnapshot] = await Promise.all([
      dbGet('products'),
      dbGet('durations'),
      dbGet('prices'),
      dbGet('coupons'),
      dbGetWithEtag(`users/${userKey}`),
    ]);

    const user = userSnapshot.value;
    if (!user) return sendJson(response, 404, { error: 'Account not found. Please sign in again.' });
    if (user.status === 'blocked') return sendJson(response, 403, { error: 'This account has been blocked by the admin.' });

    const product = products?.[productId];
    const duration = durations?.[durationId];
    if (!product || product.enabled === false) return sendJson(response, 404, { error: 'The selected product is unavailable.' });
    if (!duration || duration.productId !== productId) return sendJson(response, 404, { error: 'The selected duration is unavailable.' });

    const priceRecord = Object.values(prices || {}).find((row) => row?.productId === productId && row?.durationId === durationId);
    const price = Math.round(Number(priceRecord?.price) || 0);
    if (price <= 0) {
      return sendJson(response, 400, { error: 'No price is set for this duration. Please contact support.' });
    }

    // Optional coupon — validated against stock key scope (product + duration).
    let discountAmount = 0;
    let couponRecord = null;
    if (couponCode) {
      try {
        couponRecord = getMatchingCoupon(coupons, couponCode, false, { productId, durationId });
      } catch (error) {
        return sendJson(response, 400, { error: error?.message || 'This coupon is not valid.' });
      }
      if (couponRecord?.minOrderValue && price < Number(couponRecord.minOrderValue)) {
        return sendJson(response, 400, { error: `Coupon requires a minimum order of ₹${couponRecord.minOrderValue}.` });
      }
      const rawDiscount = couponRecord?.type === 'percentage'
        ? Math.round((price * Number(couponRecord.value || 0)) / 100)
        : Number(couponRecord?.value || 0);
      discountAmount = Math.min(price, Math.max(0, rawDiscount));
    }
    const finalAmount = Math.max(0, price - discountAmount);
    if (finalAmount <= 0) {
      return sendJson(response, 400, { error: 'The final amount must be greater than ₹0.' });
    }

    // 1) Debit the wallet first (atomic + idempotent), then 2) claim a stock
    // key; a missing key refunds the wallet immediately.
    let newBalance;
    const session = { userKey, productId, durationId };
    try {
      newBalance = await debitWallet(user, session, requestId, finalAmount);
    } catch (error) {
      if (error?.code === 'INSUFFICIENT_BALANCE') {
        return sendJson(response, 402, {
          error: `Insufficient balance. This key costs ₹${finalAmount} but your wallet has ₹${error.balance}. Buy balance to continue.`,
          code: 'INSUFFICIENT_BALANCE',
          balance: error.balance,
          needed: finalAmount,
        });
      }
      if (error?.code === 'DUPLICATE') {
        return sendJson(response, 409, { error: error.message, code: 'DUPLICATE' });
      }
      throw error;
    }

    // The storefront draws an Order ID and shows it in the store summary
    // before checkout; a valid client reference becomes the real order id so
    // Track Order resolves the same value the customer noted down.
    const requestedOrderId = String(body.orderId || '').trim().toUpperCase();
    const orderId = /^[A-Z0-9][A-Z0-9-]{3,22}$/.test(requestedOrderId)
      ? requestedOrderId
      : `BAL-${Math.floor(100000 + Math.random() * 900000)}`;
    const key = await reserveStockKey(session, orderId);
    if (!key) {
      await refundWallet(session, requestId, finalAmount);
      return sendJson(response, 409, {
        error: 'This product is out of stock right now — your balance was not charged. Please try again later.',
        code: 'OUT_OF_STOCK',
      });
    }

    // Coupon usage only counts once a key has actually been delivered.
    if (couponRecord?.id) {
      try {
        const couponPath = `coupons/${couponRecord.id}`;
        const couponSnapshot = await dbGetWithEtag(couponPath);
        if (couponSnapshot.value) {
          await dbPut(couponPath, {
            ...couponSnapshot.value,
            usageCount: Number(couponSnapshot.value.usageCount || 0) + 1,
          }, { 'if-match': couponSnapshot.headers.get('etag') || '*' });
        }
      } catch {
        /* usage counter is bookkeeping — never fail the delivery over it */
      }
    }

    const order = {
      orderId,
      productId,
      productName: String(product.name || 'Digital Key'),
      durationId,
      durationName: `${duration.name} (${duration.unit})`,
      originalPrice: price,
      discountAmount,
      finalAmount,
      couponCode: couponRecord?.code || null,
      licenseKey: key,
      licenseKeys: [key],
      deliverySource: 'manual-stock',
      source: 'balance',
      userKey,
      debitAmount: finalAmount,
      paymentId: `WALLET-${orderId}`,
      status: 'paid',
      customerEmail: String(user.username || userKey),
      createdAt: Date.now(),
    };
    const storedOrder = await dbPost('orders', order);
    const finalOrder = { ...order, id: storedOrder?.name || '' };
    await dbPost('payments', {
      orderId,
      paymentId: order.paymentId,
      amount: finalAmount,
      gateway: 'balance',
      status: 'success',
      userKey,
      createdAt: Date.now(),
    });

    return sendJson(response, 200, { order: finalOrder, key, balance: newBalance });
  } catch (error) {
    console.error('Balance key generation failed:', error?.message);
    return sendJson(response, 400, { error: 'Could not generate the key. Please try again.' });
  }
}
