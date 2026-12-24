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
  Ticket,
} from 'lucide-react';
import { AppUser } from '../lib/auth';
import { Duration, LicenseKey, Order, Price, Product, StockTicket } from '../types';
import { DarkPicker } from './DarkPicker';
import { StockRequestForm } from './StockRequestForm';
import { subscribeToUserTickets } from '../lib/tickets';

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

  // This user's stock requests — shown in "My Stock Requests" below.
  const [tickets, setTickets] = useState<StockTicket[]>([]);
  useEffect(() => subscribeToUserTickets(currentUser.key, setTickets), [currentUser.key]);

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
    <div className="relative py-8 sm:py-14">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        {/* Header */}
        <div className="text-center mb-8">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 mb-2">Instant Delivery</p>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">Generate Key</h1>
          <p className="mt-2 text-sm text-slate-400">Pick a plan — the price is deducted from your balance and a stock key is issued instantly.</p>
        </div>

        {/* Balance strip — flat tile */}
        <div className="border border-white/[0.08] bg-[#0b101c] rounded-2xl px-5 sm:px-6 py-4 flex flex-wrap items-center gap-4 justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
              <Wallet className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Your Balance</p>
              <p className="text-xl font-mono font-semibold text-white leading-tight tabular-nums mt-0.5">{currentUser.balance.toLocaleString('en-IN')}</p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('balance')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold transition-colors"
          >
            <ArrowRight className="w-3.5 h-3.5" /> Buy Balance
          </button>
        </div>

        {/* Generator card */}
        <div className="mt-6 border border-white/[0.08] bg-[#0b101c] rounded-2xl p-5 sm:p-6">
          <div className="grid sm:grid-cols-2 gap-4">
            {/* Product */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 mb-1.5">
                Product
              </label>
              <DarkPicker
                value={productId}
                placeholder="Select product"
                options={sellableProducts.map((product) => ({ value: product.id, label: product.name }))}
                icon={<Package className="w-4 h-4" />}
                iconAlign="left"
                onChange={setProductId}
              />
            </div>

            {/* Duration */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 mb-1.5">
                Duration
              </label>
              <DarkPicker
                value={durationId}
                placeholder={productDurations.length ? 'Select duration' : 'Select a product first'}
                disabled={!productDurations.length}
                options={productDurations.map((duration) => ({ value: duration.id, label: duration.name }))}
                icon={<Clock className="w-4 h-4" />}
                iconAlign="left"
                onChange={setDurationId}
              />
            </div>
          </div>

          {/* Price / stock / balance — gap-px hairline bento strip */}
          <div className="grid grid-cols-3 gap-px mt-5 bg-white/[0.07] border border-white/[0.08] rounded-xl overflow-hidden">
            <div className="bg-[#0b101c] p-3.5 text-center">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-500">Price</p>
              <p className="text-lg font-mono font-semibold text-white tabular-nums mt-1">{keyPrice > 0 ? inr(keyPrice) : '—'}</p>
            </div>
            <div className="bg-[#0b101c] p-3.5 text-center">
              {/* The exact stock count stays admin-only — users only see
                  whether this plan can be fulfilled right now. */}
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-500">Availability</p>
              <p className={`text-base font-black mt-1 ${stockCount > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {!durationId ? '—' : stockCount > 0 ? 'In Stock' : 'Sold Out'}
              </p>
            </div>
            <div className="bg-[#0b101c] p-3.5 text-center">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-500">Balance</p>
              <p className={`text-lg font-mono font-semibold tabular-nums mt-1 ${insufficient && keyPrice > 0 ? 'text-rose-400' : 'text-white'}`}>
                {currentUser.balance.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          {/* Insufficient balance warning */}
          {keyPrice > 0 && insufficient && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              <p className="text-xs font-bold text-rose-300 flex-1 min-w-[200px]">
                Insufficient balance — this key costs {inr(keyPrice)} but your wallet has {currentUser.balance.toLocaleString('en-IN')}. Buy balance to continue.
              </p>
              <button
                onClick={() => onNavigate('balance')}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold transition-colors"
              >
                Buy Balance
              </button>
            </div>
          )}

          {/* Out of stock */}
          {durationId && stockCount === 0 && keyPrice > 0 && !insufficient && (
            <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 px-4 py-3.5">
              <Boxes className="w-4 h-4 shrink-0 text-amber-400" />
              <p className="text-xs font-bold text-amber-300">Out of stock for this duration — choose another plan or check back later.</p>
            </div>
          )}

          {/* Request Stock — only while the selected plan has no keys left.
              The user picks the product + plan and sends a ticket; the
              confirmation never names the bot that delivers it. */}
          {durationId && stockCount === 0 && (
            <div className="mt-4">
              <StockRequestForm
                products={sellableProducts}
                durations={durations}
                defaultProductId={productId}
                defaultDurationId={durationId}
                userKey={currentUser.key}
                username={currentUser.username}
              />
            </div>
          )}

          {/* Generate button — flat solid */}
          <button
            onClick={handleGenerate}
            disabled={!canGenerate}
            className="mt-5 w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-sm transition-colors active:scale-[0.99] disabled:bg-white/[0.04] disabled:text-slate-600 disabled:border disabled:border-white/10 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {generating ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Generating…</>
            ) : (
              <><Sparkles className="w-4 h-4" /> Generate Key{keyPrice > 0 ? ` · ${inr(keyPrice)}` : ''}</>
            )}
          </button>

          {/* Result — advanced flat bento receipt */}
          {result.kind === 'success' && (
            <div className="mt-5 border border-white/[0.08] rounded-2xl overflow-hidden bg-[#0b101c] animate-fadeIn">
              {/* Hairline header */}
              <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-white/[0.06] bg-emerald-500/[0.06]">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-400">Key Issued</p>
                <span className="ml-auto text-[10px] font-bold uppercase tracking-wider text-slate-500 font-mono tabular-nums">
                  Balance purchase
                </span>
              </div>

              <div className="p-5">
                <p className="text-sm font-bold text-white">
                  {result.productName} <span className="text-slate-600">·</span> {result.durationName}
                </p>

                {/* Key hero — dark inset, mono, one-tap copy */}
                <div className="mt-3 rounded-xl bg-[#080c15] border border-white/[0.08] px-4 py-3.5 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                    <KeyRound className="w-4 h-4 text-emerald-400" />
                  </div>
                  <code className="flex-1 min-w-0 font-mono text-sm font-semibold text-white break-all select-all">{result.key}</code>
                  <button
                    onClick={() => copyKey(result.key)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.06] border border-white/10 text-xs font-bold text-slate-300 hover:text-white hover:bg-white/[0.1] transition-colors"
                  >
                    {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>

                {/* Meta — gap-px hairline bento strip, mono numerals */}
                <div className="mt-3 grid grid-cols-3 gap-px bg-white/[0.07] border border-white/[0.08] rounded-xl overflow-hidden">
                  <div className="bg-[#0b101c] px-3 py-3 text-center min-w-0">
                    <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-500">Order ID</p>
                    <p className="mt-1 font-mono text-[11px] font-semibold text-white tabular-nums truncate" title="Use this Order ID in Track Order">
                      {result.orderId}
                    </p>
                  </div>
                  <div className="bg-[#0b101c] px-3 py-3 text-center min-w-0">
                    <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-500">Debited</p>
                    <p className="mt-1 font-mono text-[11px] font-semibold text-amber-300 tabular-nums truncate">{inr(result.price)}</p>
                  </div>
                  <div className="bg-[#0b101c] px-3 py-3 text-center min-w-0">
                    <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-500">Balance Left</p>
                    <p className="mt-1 font-mono text-[11px] font-semibold text-emerald-300 tabular-nums truncate">{result.balance.toLocaleString('en-IN')}</p>
                  </div>
                </div>

                {/* One tap to Track Order with this Order ID */}
                <button
                  type="button"
                  onClick={() => onNavigate('lookup')}
                  className="mt-3 w-full py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors flex items-center justify-center gap-1.5"
                >
                  Track this order <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {result.kind === 'error' && (
            <div className="mt-5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-start gap-2.5 animate-fadeIn">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
              <div className="flex-1">
                <p className="text-xs font-bold text-rose-300 leading-relaxed">{result.message}</p>
                {result.code === 'INSUFFICIENT_BALANCE' && (
                  <button
                    onClick={() => onNavigate('balance')}
                    className="mt-2.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold transition-colors"
                  >
                    Buy Balance
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* My keys — flat bento card */}
        <div className="mt-8 border border-white/[0.08] bg-[#0b101c] rounded-2xl overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-white/[0.06] flex items-center gap-2.5">
            <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
            <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">My Keys</h3>
            <span className="ml-auto text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono tabular-nums">{myOrders.length} keys</span>
          </div>
          <div className="max-h-80 overflow-y-auto no-scrollbar divide-y divide-white/[0.05]">
            {myOrders.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500 font-semibold">No keys yet — generate your first key above.</p>
            ) : myOrders.map((order) => (
              <div key={order.id || order.orderId} className="flex flex-wrap items-center gap-3 px-5 sm:px-6 py-3.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white truncate">{order.productName} · {order.durationName}</p>
                  <p className="text-[10px] text-slate-400 truncate">
                    <span className="font-mono">{order.licenseKey}</span> · {formatDate(order.createdAt)}
                  </p>
                  <p className="text-[10px] text-slate-500 font-mono truncate" title="Order ID — use it in Track Order">{order.orderId}</p>
                </div>
                <span className="text-[10px] font-black font-mono uppercase px-2 py-1 rounded-md border bg-amber-500/10 text-amber-300 border-amber-500/25 shrink-0">
                  {order.source === 'balance' ? `−${Number(order.debitAmount || order.finalAmount)}` : 'paid'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* My stock requests — live status of every restock ticket sent */}
        {tickets.length > 0 && (
          <div className="mt-8 border border-white/[0.08] bg-[#0b101c] rounded-2xl overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-white/[0.06] flex items-center gap-2.5">
              <Ticket className="w-4 h-4 text-violet-400 shrink-0" />
              <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">My Stock Requests</h3>
              <span className="ml-auto text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono tabular-nums">
                {tickets.filter(t => t.status === 'open').length} open / {tickets.length} total
              </span>
            </div>
            <div className="max-h-80 overflow-y-auto no-scrollbar divide-y divide-white/[0.05]">
              {tickets.map((ticket) => (
                <div key={ticket.id} className="px-5 sm:px-6 py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-white">{ticket.id}</span>
                    <span
                      className={`text-[9px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded border ${
                        ticket.status === 'resolved'
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                          : 'bg-amber-500/10 text-amber-300 border-amber-500/25'
                      }`}
                    >
                      {ticket.status === 'resolved' ? 'Resolved' : 'Open'}
                    </span>
                    <span className="ml-auto text-[10px] text-slate-500 font-mono tabular-nums">{formatDate(ticket.createdAt)}</span>
                  </div>
                  <p className="mt-1.5 text-xs font-bold text-white">
                    {ticket.productName}
                    {ticket.durationName ? <span className="text-slate-500"> · {ticket.durationName}</span> : null}
                  </p>
                  {ticket.message && (
                    <p className="mt-1 text-[11px] text-slate-400 break-words whitespace-pre-wrap">{ticket.message}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
