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
  onNavigate: (section: string) => void;
}

const inr = (value: number) => `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;
const formatDate = (ts?: number) => (ts ? new Date(ts).toLocaleString() : '—');

export function BalancePage({ currentUser, balancePackages, orders, websiteLogoUrl, onBalanceChanged, onNavigate }: BalancePageProps) {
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
    <div className="relative py-8 sm:py-12 overflow-hidden">
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-emerald-500/8 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute top-2/3 right-0 w-[500px] h-[500px] bg-amber-500/8 rounded-full blur-[120px] pointer-events-none" />

      <div className="relative max-w-4xl mx-auto px-4 sm:px-6">
        {/* Header */}
        <div className="text-center mb-8">
          <p className="text-[11px] font-black uppercase tracking-[0.25em] text-emerald-400 mb-2">Wallet</p>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">Balance</h1>
          <p className="mt-2 text-sm text-slate-400">Top up your wallet, then generate keys instantly.</p>
        </div>

        {/* Wallet card */}
        <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-emerald-500/15 via-white/[0.03] to-amber-500/10 p-6 sm:p-7 glass-glow shadow-2xl shadow-black/40">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 justify-between">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                <Wallet className="w-7 h-7 text-emerald-400" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Available Balance</p>
                <p className="text-4xl sm:text-5xl font-black text-white leading-none mt-1">
                  {formatBalanceAmount(currentUser.balance)}
                </p>
                <p className="text-xs text-slate-400 mt-1.5">@{currentUser.username}</p>
              </div>
            </div>
            <button
              onClick={handleRefresh}
              className="self-start sm:self-center inline-flex items-center gap-2 px-4 py-2.5 rounded-xl btn-glass text-xs font-bold text-slate-300 hover:text-white"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-6">
            <div className="rounded-2xl bg-black/30 border border-white/10 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Added</p>
              <p className="text-lg font-black text-emerald-400 mt-1">{formatBalanceAmount(added)}</p>
            </div>
            <div className="rounded-2xl bg-black/30 border border-white/10 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Spent</p>
              <p className="text-lg font-black text-amber-400 mt-1">{formatBalanceAmount(spent)}</p>
            </div>
          </div>
        </div>

        {/* Buy balance — INR only */}
        <div className="mt-8 rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:p-6 backdrop-blur-xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center">
              <CreditCard className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">Buy Balance</h2>
              <p className="text-xs text-slate-400">Pay by UPI — balance is added automatically.</p>
            </div>
          </div>

          {enabledPackages.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 p-6 text-center">
              <AlertTriangle className="w-6 h-6 mx-auto text-amber-400 mb-2" />
              <p className="text-sm font-bold text-slate-300">No balance packages available</p>
              <p className="text-xs text-slate-500 mt-1">The admin has not published a package yet — contact support.</p>
            </div>
          ) : (
            <>
              {/* Package list — radio rows (reference UI) */}
              <div className="rounded-2xl border border-white/10 overflow-hidden divide-y divide-white/10">
                {enabledPackages.map((pkg) => {
                  const active = pkg.id === selectedPackageId;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedPackageId(pkg.id)}
                      className={`w-full flex items-center justify-between gap-3 px-4 sm:px-5 py-4 text-left transition-all ${
                        active ? 'bg-emerald-500/12' : 'bg-black/20 hover:bg-black/35'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          active ? 'border-emerald-400' : 'border-slate-500'
                        }`}>
                          {active && <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />}
                        </span>
                        <span className={`text-base sm:text-lg font-black truncate ${active ? 'text-white' : 'text-slate-300'}`}>
                          {inr(pkg.inr)} → Get {formatBalanceAmount(pkg.balance)}
                        </span>
                      </div>
                      <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg border shrink-0 ${
                        active ? 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10' : 'text-slate-500 border-white/10'
                      }`}>
                        {active ? 'Selected' : 'Select'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => selectedPackage && setPayingPkg(selectedPackage)}
                disabled={!selectedPackage}
                className="mt-4 w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-amber-500 text-white font-black text-[15px] shadow-lg shadow-emerald-500/30 hover:shadow-emerald-500/45 hover:brightness-110 active:scale-[0.99] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                <CreditCard className="w-4 h-4" />
                Scan & Pay {selectedPackage ? inr(selectedPackage.inr) : ''}
                <ArrowRight className="w-4 h-4" />
              </button>
              <p className="mt-3 text-[11px] text-center text-slate-500">
                UPI · GPay / PhonePe / Paytm — balance is credited the moment payment is verified.
              </p>
            </>
          )}
        </div>

        {/* History */}
        <div className="mt-8 grid lg:grid-cols-2 gap-6">
          {/* Top-ups */}
          <div className="rounded-3xl border border-white/10 bg-white/[0.03] overflow-hidden backdrop-blur-xl">
            <div className="px-5 py-4 border-b border-white/10 flex items-center gap-2.5">
              <TrendingDown className="w-4 h-4 text-emerald-400 rotate-180" />
              <h3 className="text-sm font-extrabold text-white">Balance Top-ups</h3>
              <span className="ml-auto text-[10px] font-black uppercase tracking-wider text-slate-500">{topups.length} records</span>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-white/5">
              {topups.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500 font-semibold">No top-ups yet.</p>
              ) : topups.map((row) => (
                <div key={row.id} className="flex items-center gap-3 px-5 py-3.5">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    row.status === 'credited' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
                  }`}>
                    {row.status === 'credited' ? <CheckCircle2 className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">+{formatBalanceAmount(row.balance)} balance</p>
                    <p className="text-[10px] text-slate-500 truncate">{inr(row.inr)} · {formatDate(row.createdAt)}</p>
                  </div>
                  <span className={`ml-auto text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded-md border shrink-0 ${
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
          <div className="rounded-3xl border border-white/10 bg-white/[0.03] overflow-hidden backdrop-blur-xl">
            <div className="px-5 py-4 border-b border-white/10 flex items-center gap-2.5">
              <KeyRound className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-extrabold text-white">Keys Generated</h3>
              <button
                onClick={() => onNavigate('generate')}
                className="ml-auto text-[11px] font-black text-emerald-400 hover:text-amber-400 transition-colors"
              >
                Generate more →
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-white/5">
              {myOrders.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500 font-semibold">No keys generated yet.</p>
              ) : myOrders.map((order) => (
                <div key={order.id || order.orderId} className="flex items-center gap-3 px-5 py-3.5">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{order.productName} · {order.durationName}</p>
                    <p className="text-[10px] text-slate-500 font-mono truncate">{order.licenseKey}</p>
                  </div>
                  <span className="ml-auto text-xs font-black text-amber-300 shrink-0">−{formatBalanceAmount(Number(order.debitAmount || order.finalAmount))}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* CTA */}
        <div className="mt-8 text-center">
          <button
            onClick={() => onNavigate('generate')}
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl btn-glass text-sm font-black text-white hover:text-emerald-300 transition-colors"
          >
            <KeyRound className="w-4 h-4 text-amber-400" /> Generate a Key from Balance
          </button>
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
