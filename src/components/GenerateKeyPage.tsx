import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyRound,
  Package,
  Clock,
  Wallet,
  Copy,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Boxes,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { AppUser } from '../lib/auth';
import { Duration, LicenseKey, Order, Price, Product } from '../types';

interface GenerateKeyPageProps {
  products: Product[];
  durations: Duration[];
  prices: Price[];
  licenseKeys: LicenseKey[];
  orders: Order[];
  currentUser: AppUser;
  onBalanceChanged: (balance: number) => void;
  onNavigate: (section: string) => void;
}

type ResultState =
  | { kind: 'idle' }
  | { kind: 'success'; key: string; orderId: string; productName: string; durationName: string; price: number; balance: number }
  | { kind: 'error'; message: string; code?: string; balance?: number; needed?: number };

const formatDate = (ts?: number) => (ts ? new Date(ts).toLocaleString() : '—');
const inr = (value: number) => `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;

export function GenerateKeyPage({
  products,
  durations,
  prices,
  licenseKeys,
  orders,
  currentUser,
  onBalanceChanged,
  onNavigate,
}: GenerateKeyPageProps) {
  const [productId, setProductId] = useState('');
  const [durationId, setDurationId] = useState('');
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<ResultState>({ kind: 'idle' });
  const [copied, setCopied] = useState(false);

  // Products that have at least one duration + price and stock available.
  const sellableProducts = useMemo(() => products.filter((product) => {
    if (product.enabled === false) return false;
    return durations.some((duration) =>
      duration.productId === product.id &&
      prices.some((price) => price.productId === product.id && price.durationId === duration.id && Number(price.price) > 0)
    );
  }), [products, durations, prices]);

  const productDurations = useMemo(
    () => durations.filter((duration) => duration.productId === productId),
    [durations, productId]
  );

  const selectedProduct = sellableProducts.find((product) => product.id === productId) || null;
  const selectedDuration = productDurations.find((duration) => duration.id === durationId) || null;
  const selectedPrice = prices.find((price) => price.productId === productId && price.durationId === durationId) || null;
  const keyPrice = Math.round(Number(selectedPrice?.price) || 0);

  const stockCount = useMemo(() => licenseKeys.filter((key) =>
    key.productId === productId && key.durationId === durationId && !key.used && String(key.key || '').trim()
  ).length, [licenseKeys, productId, durationId]);

  // Reset the duration when the product changes.
  useEffect(() => {
    const first = durations.find((duration) => duration.productId === productId);
    setDurationId(first ? first.id : '');
    setResult({ kind: 'idle' });
  }, [productId, durations]);

  useEffect(() => {
    setResult({ kind: 'idle' });
  }, [durationId]);

  // Default to the first sellable product.
  useEffect(() => {
    if (!productId && sellableProducts.length) setProductId(sellableProducts[0].id);
  }, [sellableProducts, productId]);

  const myOrders = useMemo(
    () => orders
      .filter((order) => order.userKey === currentUser.key)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [orders, currentUser.key]
  );

  const insufficient = keyPrice > currentUser.balance;
  const canGenerate = Boolean(productId && durationId && keyPrice > 0 && stockCount > 0 && !generating);

  const handleGenerate = async () => {
    if (!canGenerate) return;
    setGenerating(true);
    setResult({ kind: 'idle' });
    try {
      const requestId = (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
        ? crypto.randomUUID()
        : `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

      const response = await fetch('/api/generate-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userKey: currentUser.key,
          productId,
          durationId,
          requestId,
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (response.ok && payload?.order) {
        const order = payload.order as Order;
        setResult({
          kind: 'success',
          key: String(payload.key || order.licenseKey || ''),
          orderId: String(order.orderId || ''),
          productName: String(order.productName || selectedProduct?.name || 'Key'),
          durationName: String(order.durationName || selectedDuration?.name || ''),
          price: Number(order.debitAmount || order.finalAmount || keyPrice),
          balance: Number(payload.balance ?? currentUser.balance),
        });
        onBalanceChanged(Number(payload.balance ?? currentUser.balance));
        setCopied(false);
        return;
      }

      setResult({
        kind: 'error',
        message: String(payload?.error || 'Could not generate the key. Please try again.'),
        code: String(payload?.code || ''),
        balance: typeof payload?.balance === 'number' ? payload.balance : undefined,
        needed: typeof payload?.needed === 'number' ? payload.needed : undefined,
      });
      if (typeof payload?.balance === 'number') onBalanceChanged(payload.balance);
    } catch {
      setResult({ kind: 'error', message: 'Network error. Please check your connection and try again.' });
    } finally {
      setGenerating(false);
    }
  };

  const copyKey = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div className="relative py-8 sm:py-12 overflow-hidden">
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-amber-500/8 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-[460px] h-[460px] bg-emerald-500/7 rounded-full blur-[130px] pointer-events-none" />

      <div className="relative max-w-4xl mx-auto px-4 sm:px-6">
        {/* Header */}
        <div className="text-center mb-8">
          <p className="text-[11px] font-black uppercase tracking-[0.25em] text-amber-400 mb-2">Instant Delivery</p>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">Generate Key</h1>
          <p className="mt-2 text-sm text-slate-400">Pick a plan — the price is deducted from your balance and a stock key is issued instantly.</p>
        </div>

        {/* Balance strip */}
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-5 py-4 flex flex-wrap items-center gap-4 justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center">
              <Wallet className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Your Balance</p>
              <p className="text-xl font-black text-white leading-tight">{currentUser.balance.toLocaleString('en-IN')}</p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('balance')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl btn-glass text-xs font-black text-white hover:text-emerald-300 transition-colors"
          >
            <ArrowRight className="w-3.5 h-3.5" /> Buy Balance
          </button>
        </div>

        {/* Generator card */}
        <div className="mt-6 rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:p-6 backdrop-blur-xl">
          <div className="grid sm:grid-cols-2 gap-4">
            {/* Product */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                <Package className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" /> Product
              </label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full bg-black/40 border border-white/10 text-white text-sm rounded-xl px-4 py-3.5 outline-none focus:border-emerald-500/60"
              >
                <option value="">Select product</option>
                {sellableProducts.map((product) => (
                  <option key={product.id} value={product.id}>{product.name}</option>
                ))}
              </select>
            </div>

            {/* Duration */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                <Clock className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" /> Duration
              </label>
              <select
                value={durationId}
                onChange={(e) => setDurationId(e.target.value)}
                disabled={!productDurations.length}
                className="w-full bg-black/40 border border-white/10 text-white text-sm rounded-xl px-4 py-3.5 outline-none focus:border-emerald-500/60 disabled:opacity-50"
              >
                <option value="">{productDurations.length ? 'Select duration' : 'Select a product first'}</option>
                {productDurations.map((duration) => (
                  <option key={duration.id} value={duration.id}>{duration.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Price / stock / balance */}
          <div className="grid grid-cols-3 gap-3 mt-5">
            <div className="rounded-2xl bg-black/30 border border-white/10 p-3.5 text-center">
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Price</p>
              <p className="text-lg font-black text-white mt-1">{keyPrice > 0 ? inr(keyPrice) : '—'}</p>
            </div>
            <div className="rounded-2xl bg-black/30 border border-white/10 p-3.5 text-center">
              {/* The exact stock count stays admin-only — users only see
                  whether this plan can be fulfilled right now. */}
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Availability</p>
              <p className={`text-base font-black mt-1 ${stockCount > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {!durationId ? '—' : stockCount > 0 ? 'In Stock' : 'Sold Out'}
              </p>
            </div>
            <div className="rounded-2xl bg-black/30 border border-white/10 p-3.5 text-center">
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Balance</p>
              <p className={`text-lg font-black mt-1 ${insufficient && keyPrice > 0 ? 'text-rose-400' : 'text-white'}`}>
                {currentUser.balance.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          {/* Insufficient balance warning */}
          {keyPrice > 0 && insufficient && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 px-4 py-3.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              <p className="text-xs font-bold text-rose-300 flex-1 min-w-[200px]">
                Insufficient balance — this key costs {inr(keyPrice)} but your wallet has {currentUser.balance.toLocaleString('en-IN')}. Buy balance to continue.
              </p>
              <button
                onClick={() => onNavigate('balance')}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-amber-500 text-white text-xs font-black shadow-lg shadow-emerald-500/25 hover:brightness-110 transition-all"
              >
                Buy Balance
              </button>
            </div>
          )}

          {/* Out of stock */}
          {durationId && stockCount === 0 && keyPrice > 0 && !insufficient && (
            <div className="mt-4 flex items-center gap-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 px-4 py-3.5">
              <Boxes className="w-4 h-4 shrink-0 text-amber-400" />
              <p className="text-xs font-bold text-amber-300">Out of stock for this duration — choose another plan or check back later.</p>
            </div>
          )}

          {/* Generate button */}
          <button
            onClick={handleGenerate}
            disabled={!canGenerate}
            className="mt-5 w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-amber-500 text-white font-black text-[15px] shadow-lg shadow-emerald-500/30 hover:shadow-emerald-500/45 hover:brightness-110 active:scale-[0.99] transition-all disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {generating ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Generating…</>
            ) : (
              <><Sparkles className="w-4 h-4" /> Generate Key{keyPrice > 0 ? ` · ${inr(keyPrice)}` : ''}</>
            )}
          </button>

          {/* Result */}
          {result.kind === 'success' && (
            <div className="mt-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 animate-fadeIn">
              <div className="flex items-center gap-2.5 mb-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <p className="text-sm font-black text-white">Key generated — {result.productName} · {result.durationName}</p>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-black/40 border border-white/10 px-4 py-3">
                <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
                <code className="flex-1 font-mono text-sm text-white break-all select-all">{result.key}</code>
                <button
                  onClick={() => copyKey(result.key)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 text-xs font-black text-white hover:bg-white/20 transition-all"
                >
                  {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-400 font-semibold">
                <span>Order ID: <span className="text-slate-200 font-mono">{result.orderId}</span></span>
                <span>Debited: <span className="text-amber-300 font-black">{inr(result.price)}</span></span>
                <span>Balance left: <span className="text-emerald-300 font-black">{result.balance.toLocaleString('en-IN')}</span></span>
              </div>
            </div>
          )}

          {result.kind === 'error' && (
            <div className="mt-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-start gap-2.5 animate-fadeIn">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
              <div className="flex-1">
                <p className="text-xs font-bold text-rose-300 leading-relaxed">{result.message}</p>
                {result.code === 'INSUFFICIENT_BALANCE' && (
                  <button
                    onClick={() => onNavigate('balance')}
                    className="mt-2.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-amber-500 text-white text-xs font-black shadow-lg shadow-emerald-500/25 hover:brightness-110 transition-all"
                  >
                    Buy Balance
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* My keys */}
        <div className="mt-8 rounded-3xl border border-white/10 bg-white/[0.03] overflow-hidden backdrop-blur-xl">
          <div className="px-5 py-4 border-b border-white/10 flex items-center gap-2.5">
            <KeyRound className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-extrabold text-white">My Keys</h3>
            <span className="ml-auto text-[10px] font-black uppercase tracking-wider text-slate-500">{myOrders.length} keys</span>
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-white/5">
            {myOrders.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500 font-semibold">No keys yet — generate your first key above.</p>
            ) : myOrders.map((order) => (
              <div key={order.id || order.orderId} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white truncate">{order.productName} · {order.durationName}</p>
                  <p className="text-[10px] text-slate-500 truncate">
                    <span className="font-mono">{order.licenseKey}</span> · {formatDate(order.createdAt)}
                  </p>
                </div>
                <span className="text-[10px] font-black uppercase px-2 py-1 rounded-md border bg-amber-500/10 text-amber-300 border-amber-500/25 shrink-0">
                  {order.source === 'balance' ? `−${Number(order.debitAmount || order.finalAmount)}` : 'paid'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
