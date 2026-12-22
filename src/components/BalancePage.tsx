import React, { useEffect, useMemo, useState } from 'react';
import {
  Wallet,
  CreditCard,
  CheckCircle2,
  Clock,
  ArrowRight,
  KeyRound,
  TrendingDown,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { AppUser } from '../lib/auth';
import { BalanceOrder, BalancePackage, Order } from '../types';
import { subscribeToPath } from '../lib/firebase';
import { ScanPayModal, formatBalanceAmount } from './ScanPayModal';

interface BalancePageProps {
  currentUser: AppUser;
  balancePackages: BalancePackage[];
  orders: Order[];
  /** Round logo shown in the Scan & Pay header badge. */
  websiteLogoUrl?: string;
  /** Called after a successful top-up so the session balance stays fresh. */
  onBalanceChanged: (balance: number) => void;
}

const inr = (value: number) => `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;
const formatDate = (ts?: number) => (ts ? new Date(ts).toLocaleString() : '—');

export function BalancePage({ currentUser, balancePackages, orders, websiteLogoUrl, onBalanceChanged }: BalancePageProps) {
  const [topups, setTopups] = useState<BalanceOrder[]>([]);
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [payingPkg, setPayingPkg] = useState<BalancePackage | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Live top-up history for this account.
  useEffect(() => {
    const unsubscribe = subscribeToPath<Record<string, BalanceOrder>>('balanceOrders', (data) => {
      if (!data) { setTopups([]); return; }
      const list = Object.entries(data)
        .map(([id, value]) => ({ ...value, id }))
        .filter((row) => row.userKey === currentUser.key)
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setTopups(list);
    });
    return unsubscribe;
  }, [currentUser.key]);

  const enabledPackages = useMemo(
    () => balancePackages.filter((pkg) => pkg.enabled !== false && Number(pkg.inr) > 0),
    [balancePackages]
  );

  const myOrders = useMemo(
    () => orders
      .filter((order) => order.userKey === currentUser.key && order.source === 'balance')
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [orders, currentUser.key]
  );

  // Stats are scoped to THIS account's lifetime: deleted-and-re-registered
  // accounts leave their old top-ups/orders behind, and those must not be
  // counted against the wallet that is on screen right now. A top-up's
  // `createdAt` is when the payment session opened — often BEFORE the account
  // existed — so the credit time (creditedAt) is what decides ownership.
  const since = Number(currentUser.createdAt) || 0;
  const spent = myOrders
    .filter((order) => (Number(order.createdAt) || 0) >= since)
    .reduce((sum, order) => sum + Number(order.debitAmount || order.finalAmount || 0), 0);
  const added = topups
    .filter((row) => {
      if (row.status !== 'credited') return false;
      const creditedAt = Math.max(Number(row.creditedAt) || 0, Number(row.createdAt) || 0);
      return creditedAt >= since;
    })
    .reduce((sum, row) => sum + Number(row.balance || 0), 0);

  // Keep the pre-selected package valid when the admin edits the list.
  useEffect(() => {
    if (!enabledPackages.length) { setSelectedPackageId(''); return; }
    if (!enabledPackages.some((pkg) => pkg.id === selectedPackageId)) {
      setSelectedPackageId(enabledPackages[0].id);
    }
  }, [enabledPackages, selectedPackageId]);

  const selectedPackage = enabledPackages.find((pkg) => pkg.id === selectedPackageId) || null;

  const handleRefresh = async () => {
    setRefreshing(true);
    // The user subscription in App.tsx pushes the fresh balance; this just
    // gives immediate visual feedback on slower connections.
    window.setTimeout(() => setRefreshing(false), 600);
  };

  return (
    <div className="relative py-8 sm:py-14">
      <h1 className="sr-only">Balance</h1>
      <div className="max-w-6xl mx-auto px-4 sm:px-6">

        {/* ── Bento header — wallet tile + lifetime stats tile ── */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-px bg-white/[0.07] border border-white/[0.08] rounded-2xl overflow-hidden">
          {/* Wallet tile */}
          <div className="md:col-span-7 bg-[#0b101c] px-6 sm:px-8 py-7 flex flex-col justify-between gap-6">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Available Balance</p>
                <p className="mt-3 text-4xl sm:text-5xl font-mono font-semibold text-white tabular-nums tracking-tight leading-none">
                  {formatBalanceAmount(currentUser.balance)}
                </p>
              </div>
              <button
                onClick={handleRefresh}
                className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/[0.04] border border-white/10 text-xs font-bold text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors"
                title="Refresh balance"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>
            <div className="flex items-center gap-2.5 border-t border-white/[0.06] pt-4 text-[11px] text-slate-400 leading-relaxed">
              <Wallet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Balance is deducted instantly when you generate a key in the Store.</span>
            </div>
          </div>

          {/* Stats tile */}
          <div className="md:col-span-5 bg-[#0b101c] px-6 sm:px-8 py-7 flex flex-col justify-center">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.06]">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Total Added</p>
              <p className="text-2xl font-mono font-semibold text-emerald-400 tabular-nums">{formatBalanceAmount(added)}</p>
            </div>
            <div className="flex items-center justify-between gap-4 pt-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Total Spent</p>
              <p className="text-2xl font-mono font-semibold text-amber-400 tabular-nums">{formatBalanceAmount(spent)}</p>
            </div>
          </div>
        </div>

        {/* ── Buy balance — INR only, flat bento panel ── */}
        <div className="mt-8 border border-white/[0.08] rounded-2xl overflow-hidden bg-[#0b101c]">
          {/* Hairline header */}
          <div className="flex items-center gap-3 px-6 sm:px-8 py-5 border-b border-white/[0.06]">
            <CreditCard className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Buy Balance</p>
              <p className="text-xs text-slate-400 mt-1">Pay by UPI — balance is added automatically.</p>
            </div>
          </div>

          {enabledPackages.length === 0 ? (
            <div className="m-6 border border-dashed border-white/10 rounded-xl p-6 text-center">
              <AlertTriangle className="w-5 h-5 mx-auto text-amber-400 mb-2" />
              <p className="text-sm font-bold text-slate-300">No balance packages available</p>
              <p className="text-xs text-slate-500 mt-1">The admin has not published a package yet — contact support.</p>
            </div>
          ) : (
            <>
              {/* Package list — flat radio rows with mono numerals */}
              <div className="divide-y divide-white/[0.06]">
                {enabledPackages.map((pkg) => {
                  const active = pkg.id === selectedPackageId;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedPackageId(pkg.id)}
                      className={`w-full flex items-center justify-between gap-3 px-6 sm:px-8 py-4 text-left transition-colors ${
                        active ? 'bg-emerald-500/[0.07]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          active ? 'border-emerald-400' : 'border-slate-600'
                        }`}>
                          {active && <span className="w-2 h-2 rounded-full bg-emerald-400" />}
                        </span>
                        <span className={`text-base sm:text-lg font-mono font-semibold tabular-nums truncate ${
                          active ? 'text-white' : 'text-slate-400'
                        }`}>
                          {inr(pkg.inr)} <span className="text-slate-600">→</span> Get {formatBalanceAmount(pkg.balance)}
                        </span>
                      </div>
                      <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-md border shrink-0 ${
                        active ? 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10' : 'text-slate-500 border-white/10'
                      }`}>
                        {active ? 'Selected' : 'Select'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Flat action row */}
              <div className="px-6 sm:px-8 py-5 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => selectedPackage && setPayingPkg(selectedPackage)}
                  disabled={!selectedPackage}
                  className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-sm transition-colors active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  <CreditCard className="w-4 h-4" />
                  Scan & Pay {selectedPackage ? inr(selectedPackage.inr) : ''}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <p className="mt-3 text-[11px] text-center text-slate-500">
                  UPI · GPay / PhonePe / Paytm — balance is credited the moment payment is verified.
                </p>
              </div>
            </>
          )}
        </div>

        {/* ── History — two independent flat cards (clear gap, never merged) ── */}
        <div className="mt-8 grid lg:grid-cols-2 gap-4 sm:gap-6">
          {/* Top-ups */}
          <div className="min-w-0 border border-white/[0.08] rounded-2xl overflow-hidden bg-[#0b101c] flex flex-col">
            <div className="px-5 sm:px-6 py-4 border-b border-white/[0.06] flex items-center gap-2.5">
              <TrendingDown className="w-4 h-4 text-emerald-400 rotate-180 shrink-0" />
              <h3 className="min-w-0 truncate text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Balance Top-ups</h3>
              <span className="ml-auto shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono tabular-nums whitespace-nowrap">{topups.length} records</span>
            </div>
            <div className="max-h-72 overflow-y-auto no-scrollbar divide-y divide-white/[0.05]">
              {topups.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500 font-semibold">No top-ups yet.</p>
              ) : topups.map((row) => (
                <div key={row.id} className="flex items-center gap-3 px-5 sm:px-6 py-3.5">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    row.status === 'credited' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
                  }`}>
                    {row.status === 'credited' ? <CheckCircle2 className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate">+{formatBalanceAmount(row.balance)} balance</p>
                    <p className="text-[10px] text-slate-400 font-mono truncate">{inr(row.inr)} · {formatDate(row.createdAt)}</p>
                  </div>
                  <span className={`ml-auto shrink-0 text-[10px] font-black uppercase tracking-wider px-2 py-1 rounded-md border whitespace-nowrap ${
                    row.status === 'credited'
                      ? 'text-emerald-300 border-emerald-500/25 bg-emerald-500/10'
                      : row.status === 'needs_review' || row.status === 'failed'
                        ? 'text-rose-300 border-rose-500/25 bg-rose-500/10'
                        : 'text-amber-300 border-amber-500/25 bg-amber-500/10'
                  }`}>
                    {row.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Keys bought with balance */}
          <div className="min-w-0 border border-white/[0.08] rounded-2xl overflow-hidden bg-[#0b101c] flex flex-col">
            <div className="px-5 sm:px-6 py-4 border-b border-white/[0.06] flex items-center gap-2.5">
              <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
              <h3 className="min-w-0 truncate text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Keys Generated</h3>
              <span className="ml-auto shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono tabular-nums whitespace-nowrap">{myOrders.length} keys</span>
            </div>
            <div className="max-h-72 overflow-y-auto no-scrollbar divide-y divide-white/[0.05]">
              {myOrders.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500 font-semibold">No keys generated yet.</p>
              ) : myOrders.map((order) => (
                <div key={order.id || order.orderId} className="flex items-center gap-3 px-5 sm:px-6 py-3.5">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate">{order.productName} · {order.durationName}</p>
                    <p className="text-[10px] text-slate-400 font-mono truncate">{order.licenseKey}</p>
                    <p className="text-[10px] text-slate-500 font-mono truncate" title="Order ID — use it in Track Order">{order.orderId}</p>
                  </div>
                  <span className="ml-auto shrink-0 text-xs font-black font-mono tabular-nums text-amber-300 whitespace-nowrap">−{formatBalanceAmount(Number(order.debitAmount || order.finalAmount))}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Scan & Pay modal */}
      {payingPkg && (
        <ScanPayModal
          open={true}
          userKey={currentUser.key}
          username={currentUser.username}
          pkg={payingPkg}
          websiteLogoUrl={websiteLogoUrl}
          onClose={() => setPayingPkg(null)}
          onSuccess={(result) => {
            setPayingPkg(null);
            onBalanceChanged(result.balance);
          }}
        />
      )}
    </div>
  );
}
