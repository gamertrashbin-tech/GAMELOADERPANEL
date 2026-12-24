import React, { useEffect, useMemo, useState } from 'react';
import { Package, Clock, Ticket, Send, CheckCircle2, Loader2, MessageSquareText } from 'lucide-react';
import { Duration, Product, StockTicket } from '../types';
import { DarkPicker } from './DarkPicker';
import { makeTicketId, notifyTicketBot, saveStockRequest, subscribeToUserTickets } from '../lib/tickets';

interface StockRequestFormProps {
  products: Product[];
  durations: Duration[];
  /** Plan the surrounding screen already has selected — pre-fills pickers. */
  defaultProductId?: string;
  defaultDurationId?: string;
  userKey: string;
  username: string;
  /** 'card' = full card (Generate page), 'inline' = compact box (store). */
  variant?: 'card' | 'inline';
}

/**
 * "Request Stock" — the user picks the exact product + plan they need and
 * sends a ticket. The confirmation names the ticket id only: which bot (if
 * any) delivers it to the admin is an implementation detail the user UI
 * never mentions. One open ticket per PLAN (product + duration) is
 * enforced so the admin's inbox (and the bot chat) can't be spammed —
 * but a different duration of the same product can still be requested.
 */
export const StockRequestForm: React.FC<StockRequestFormProps> = ({
  products,
  durations,
  defaultProductId = '',
  defaultDurationId = '',
  userKey,
  username,
  variant = 'card',
}) => {
  const [open, setOpen] = useState(false);
  const [productId, setProductId] = useState(defaultProductId);
  const [durationId, setDurationId] = useState(defaultDurationId);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sentTicket, setSentTicket] = useState<StockTicket | null>(null);
  const [tickets, setTickets] = useState<StockTicket[]>([]);

  // Live list of this user's tickets — drives the one-open-ticket-per-product
  // guard and the "already requested" status line.
  useEffect(() => subscribeToUserTickets(userKey, setTickets), [userKey]);

  // Keep the form in step with the surrounding selection (store pickers).
  useEffect(() => {
    setProductId(defaultProductId);
    setDurationId(defaultDurationId);
  }, [defaultProductId, defaultDurationId]);

  const productOptions = useMemo(
    () => products.filter(p => p.enabled !== false).map(p => ({ value: p.id, label: p.name })),
    [products]
  );
  const durationOptions = useMemo(
    () => durations
      .filter(d => d.productId === productId)
      .map(d => ({ value: d.id, label: d.name })),
    [durations, productId]
  );

  const selectedProduct = products.find(p => p.id === productId) || null;
  const selectedDuration = durations.find(d => d.id === durationId) || null;
  // One open ticket per PLAN (product + duration). A different duration of
  // the same product must still be requestable — only an exact repeat is
  // blocked.
  const openForPlan = tickets.find(
    (t) => t.status === 'open' && t.productId === productId && (t.durationId || '') === (durationId || '')
  ) || null;
  const canSend = Boolean(productId && durationId && !sending && !openForPlan);

  const reset = () => {
    setProductId(defaultProductId);
    setDurationId(defaultDurationId);
    setMessage('');
    setError('');
    setSentTicket(null);
    setOpen(false);
  };

  const handleSend = async () => {
    if (!canSend || !selectedProduct) return;
    setSending(true);
    setError('');
    try {
      const ticket: StockTicket = {
        id: makeTicketId(),
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        durationId: selectedDuration?.id,
        durationName: selectedDuration?.name,
        userKey,
        username,
        message: message.trim().slice(0, 500),
        status: 'open',
        createdAt: Date.now(),
      };
      // Saved first (always visible in the panel), bot notified afterwards.
      await saveStockRequest(ticket);
      notifyTicketBot(ticket);
      setSentTicket(ticket);
      setMessage('');
    } catch {
      setError('Could not send your request. Please check your connection and try again.');
    } finally {
      setSending(false);
    }
  };

  const isInline = variant === 'inline';

  /* ---------------------------------------------------------------- receipt */
  if (sentTicket) {
    return (
      <div className={`rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] ${isInline ? 'p-3.5' : 'p-4'}`}>
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-400">Request Sent</p>
            <p className="mt-1 text-sm font-bold text-white">
              {sentTicket.productName}
              {sentTicket.durationName ? <span className="text-slate-500"> · {sentTicket.durationName}</span> : null}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              We'll restock this plan — follow{' '}
              <span className="font-mono font-bold text-slate-300">{sentTicket.id}</span> in My Stock Requests
              for live status.
            </p>
            <button
              type="button"
              onClick={reset}
              className="mt-3 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-white/15 bg-white/[0.06] text-white text-xs font-bold hover:bg-white/[0.1] hover:border-white/25 transition-colors active:scale-[0.99]"
            >
              <Send className="w-3.5 h-3.5" /> Send another request
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------- trigger */
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => { setOpen(true); setError(''); }}
        className={`w-full group flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-white/[0.03] hover:bg-white/[0.06] hover:border-violet-400/50 text-slate-300 hover:text-white font-bold text-xs transition-colors ${isInline ? 'px-4 py-3' : 'px-4 py-3.5'}`}
      >
        <Ticket className="w-4 h-4 text-violet-400 shrink-0" />
        <span>Request Stock</span>
        <span className="text-slate-600 group-hover:text-violet-400">— tell us which plan to restock</span>
      </button>
    );
  }

  /* ------------------------------------------------------------------ form */
  return (
    <div className={`rounded-xl border border-white/[0.08] bg-[#080c15] ${isInline ? 'p-3.5' : 'p-4'}`}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-violet-400">
          <Ticket className="w-3.5 h-3.5" /> Request Stock
        </span>
        <button
          type="button"
          onClick={reset}
          className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 hover:text-white transition-colors"
        >
          Cancel
        </button>
      </div>

      <div className={`grid gap-3 ${isInline ? 'sm:grid-cols-2' : 'sm:grid-cols-2'}`}>
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 mb-1.5">
            <Package className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" /> Product
          </label>
          <DarkPicker
            value={productId}
            placeholder="Select product"
            options={productOptions}
            icon={<Package className="w-4 h-4" />}
            iconAlign="left"
            onChange={(value) => {
              setProductId(value);
              const first = durations.find(d => d.productId === value);
              setDurationId(first ? first.id : '');
            }}
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 mb-1.5">
            <Clock className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" /> Plan
          </label>
          <DarkPicker
            value={durationId}
            placeholder={productId ? 'Select plan' : 'Pick a product first'}
            disabled={!productId || durationOptions.length === 0}
            options={durationOptions}
            icon={<Clock className="w-4 h-4" />}
            iconAlign="left"
            onChange={setDurationId}
          />
        </div>
      </div>

      <div className="mt-3">
        <label className="block text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 mb-1.5">
          <MessageSquareText className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" /> Note (optional)
        </label>
        <textarea
          rows={2}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={500}
          placeholder="e.g. Need the 30 Day plan urgently, restock please!"
          className="w-full bg-[#0b101c] border border-white/10 text-white text-xs rounded-xl px-3.5 py-3 outline-none focus:border-violet-500 resize-none placeholder:text-slate-600"
        />
      </div>

      {openForPlan && (
        <div className="mt-3 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2.5 text-[11px] font-bold text-amber-300">
          Request <span className="font-mono">{openForPlan.id}</span> for this plan is already open — we're on it.
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2.5 text-[11px] font-bold text-rose-300">
          {error}
        </div>
      )}

      <button
        type="button"
        onClick={handleSend}
        disabled={!canSend}
        className="mt-3 w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs transition-colors active:scale-[0.99] disabled:bg-white/[0.04] disabled:text-slate-600 disabled:border disabled:border-white/10 disabled:cursor-not-allowed flex items-center justify-center gap-2"
      >
        {sending ? (
          <><Loader2 className="w-4 h-4 animate-spin" /> Sending…</>
        ) : (
          <><Send className="w-4 h-4" /> Send Request</>
        )}
      </button>
    </div>
  );
};

export default StockRequestForm;
