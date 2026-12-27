import React, { useEffect, useState } from 'react';
import { Ticket, Send, CheckCircle2, Loader2 } from 'lucide-react';
import { Duration, Product, StockTicket } from '../types';
import { makeTicketId, notifyTicketBot, saveStockRequest, subscribeToUserTickets } from '../lib/tickets';

interface StockRequestFormProps {
  products: Product[];
  durations: Duration[];
  /** Plan the surrounding screen already has selected — the ticket is sent
   *  for exactly this plan on the first click (no second selection step). */
  defaultProductId?: string;
  defaultDurationId?: string;
  userKey: string;
  username: string;
  /** 'card' = full card (Generate page), 'inline' = compact box (store). */
  variant?: 'card' | 'inline';
}

/**
 * "Request Stock" — the surrounding screen already knows the exact plan the
 * user is looking at (the button only renders for a sold-out selection), so
 * one click sends the ticket for THAT plan straight away: no product/plan
 * pickers, no extra step. The confirmation names the ticket id only: which
 * bot (if any) delivers it to the admin is an implementation detail the user
 * UI never mentions. One open ticket per PLAN (product + duration) is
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
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sentTicket, setSentTicket] = useState<StockTicket | null>(null);
  const [tickets, setTickets] = useState<StockTicket[]>([]);

  // Live list of this user's tickets — drives the one-open-ticket-per-plan
  // guard and the "already requested" status line.
  useEffect(() => subscribeToUserTickets(userKey, setTickets), [userKey]);

  const selectedProduct = products.find((p) => p.id === defaultProductId) || null;
  const selectedDuration = durations.find((d) => d.id === defaultDurationId) || null;
  // One open ticket per PLAN (product + duration). A different duration of
  // the same product must still be requestable — only an exact repeat is
  // blocked.
  const openForPlan = tickets.find(
    (t) =>
      t.status === 'open' &&
      t.productId === defaultProductId &&
      (t.durationId || '') === (defaultDurationId || '')
  ) || null;

  const reset = () => {
    setSentTicket(null);
    setError('');
  };

  /** One click = the ticket for the already-selected plan goes out. */
  const handleSend = async () => {
    if (sending || openForPlan) return;
    if (!selectedProduct || !selectedDuration) {
      setError('Select a product and plan first.');
      return;
    }
    setSending(true);
    setError('');
    try {
      const ticket: StockTicket = {
        id: makeTicketId(),
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        durationId: selectedDuration.id,
        durationName: selectedDuration.name,
        userKey,
        username,
        message: '',
        status: 'open',
        createdAt: Date.now(),
      };
      // Saved first (always visible in the panel), bot notified afterwards.
      await saveStockRequest(ticket);
      notifyTicketBot(ticket);
      setSentTicket(ticket);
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

  /* ------------------------------------------------- trigger (one click) */
  return (
    <div>
      <button
        type="button"
        onClick={handleSend}
        disabled={sending || Boolean(openForPlan)}
        className={`w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs transition-colors active:scale-[0.99] disabled:bg-white/[0.04] disabled:text-slate-600 disabled:border disabled:border-white/10 disabled:cursor-not-allowed ${isInline ? 'px-4 py-3' : 'px-4 py-3.5'}`}
      >
        {sending ? (
          <>
            <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
            <span>Sending…</span>
          </>
        ) : (
          <>
            <Ticket className="w-4 h-4 shrink-0" />
            <span>Request Stock</span>
          </>
        )}
      </button>

      {openForPlan && (
        <div className="mt-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2.5 text-[11px] font-bold text-amber-300">
          Request <span className="font-mono">{openForPlan.id}</span> for this plan is already open — we're on it.
        </div>
      )}

      {error && (
        <div className="mt-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2.5 text-[11px] font-bold text-rose-300">
          {error}
        </div>
      )}
    </div>
  );
};

export default StockRequestForm;
