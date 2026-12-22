import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  QrCode,
  Smartphone,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import { BalancePackage } from '../types';

interface ScanPayModalProps {
  open: boolean;
  /** RTDB key of the account the balance is credited to. */
  userKey: string;
  username: string;
  pkg: BalancePackage;
  /**
   * Set for a signup: the account has NOT been created yet. The server writes
   * it to users/ only after the gateway confirms this payment.
   */
  register?: { userKey: string; username: string; password: string; passHash: string };
  /** Shown round in the header badge instead of the scanner icon. */
  websiteLogoUrl?: string;
  onClose: () => void;
  onSuccess: (result: { balance: number; creditBalance: number }) => void;
}

type PayPhase = 'starting' | 'waiting' | 'verifying' | 'success' | 'error' | 'expired';

const ORDER_WINDOW_MS = 10 * 60 * 1000;

const inr = (value: number) => `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;

/** 3000 → "3K", 60000 → "60K", 450 → "450" (same style as the reference UI). */
export const formatBalanceAmount = (value: number): string => {
  const amount = Math.round(Number(value) || 0);
  if (amount >= 1000) {
    const thousands = amount / 1000;
    return `${Number.isInteger(thousands) ? thousands : thousands.toFixed(1)}K`;
  }
  return String(amount);
};

/**
 * Scan & Pay — UPI QR payment for a balance package.
 * The package price comes from the admin-managed balancePackages node and the
 * server credits the wallet after the gateway confirms the payment.
 */
export function ScanPayModal({ open, userKey, username, pkg, register, websiteLogoUrl, onClose, onSuccess }: ScanPayModalProps) {
  const [phase, setPhase] = useState<PayPhase>('starting');
  const [statusText, setStatusText] = useState('Preparing payment…');
  const [errorMessage, setErrorMessage] = useState('');
  const [qrUrl, setQrUrl] = useState('');
  const [famOrderId, setFamOrderId] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(Math.round(ORDER_WINDOW_MS / 1000));
  // Falls back to the scanner icon if the admin's logo URL is broken.
  const [failedLogo, setFailedLogo] = useState('');

  const logoSrc = (websiteLogoUrl || '/logo.jpg').trim();

  const pollRef = useRef<number | null>(null);
  const expiryRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);
  const aliveRef = useRef(true);

  const stopTimers = () => {
    if (pollRef.current !== null) { window.clearTimeout(pollRef.current); pollRef.current = null; }
    if (expiryRef.current !== null) { window.clearTimeout(expiryRef.current); expiryRef.current = null; }
    if (tickRef.current !== null) { window.clearInterval(tickRef.current); tickRef.current = null; }
  };

  useEffect(() => () => { aliveRef.current = false; stopTimers(); }, []);

  // Start a fresh payment session each time the modal opens.
  useEffect(() => {
    if (!open) return;
    aliveRef.current = true;
    setPhase('starting');
    setErrorMessage('');
    setQrUrl('');
    setFailedLogo('');
    setFamOrderId('');
    setStatusText('Preparing payment…');
    setSecondsLeft(Math.round(ORDER_WINDOW_MS / 1000));

    let cancelled = false;

    const start = async () => {
      try {
        const response = await fetch('/api/create-balance-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(register
            ? { userKey, packageId: pkg.id, register }
            : { userKey, packageId: pkg.id }),
        });
        const payload = await response.json().catch(() => ({}));
        if (cancelled || !aliveRef.current) return;
        if (!response.ok || !payload?.famOrderId) {
          setPhase('error');
          setErrorMessage(payload?.error || 'Unable to start payment. Please try again.');
          return;
        }
        setFamOrderId(payload.famOrderId);
        setQrUrl(payload.qrUrl || '');
        setPhase('waiting');
        setStatusText('Waiting for your UPI payment…');
        poll(payload.famOrderId);
      } catch {
        if (cancelled || !aliveRef.current) return;
        setPhase('error');
        setErrorMessage('Network error. Please check your connection and try again.');
      }
    };

    const poll = (orderId: string) => {
      const step = async () => {
        if (cancelled || !aliveRef.current) return;
        try {
          const response = await fetch('/api/verify-balance-order', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ famOrderId: orderId }),
          });
          const payload = await response.json().catch(() => ({}));
          if (cancelled || !aliveRef.current) return;

          if (response.ok && payload?.credited) {
            stopTimers();
            setPhase('success');
            setStatusText('Balance added to your wallet!');
            window.setTimeout(() => {
              if (!aliveRef.current) return;
              onSuccess({ balance: Number(payload.balance) || 0, creditBalance: Number(payload.creditBalance) || pkg.balance });
            }, 1400);
            return;
          }
          if (response.status === 202) {
            setPhase('waiting');
            setStatusText('Waiting for your UPI payment…');
          } else if (response.status === 409 || response.status === 502 || response.status === 503) {
            stopTimers();
            setPhase('error');
            setErrorMessage(payload?.error || 'Payment needs review. Please contact support.');
            return;
          } else {
            setPhase('verifying');
            setStatusText('Verifying payment…');
          }
        } catch {
          if (cancelled || !aliveRef.current) return;
          setStatusText('Checking payment status…');
        }
        pollRef.current = window.setTimeout(step, 5000);
      };
      pollRef.current = window.setTimeout(step, 3500);
    };

    void start();

    expiryRef.current = window.setTimeout(() => {
      if (cancelled || !aliveRef.current) return;
      stopTimers();
      setPhase('expired');
      setStatusText('');
    }, ORDER_WINDOW_MS);

    tickRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => {
      cancelled = true;
      stopTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pkg.id, userKey]);

  if (!open) return null;

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 animate-fadeIn">
      {/* The card is capped at the viewport height and scrolls internally, so a
          short screen can never clip the top or bottom of the payment panel. */}
      <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#0b101c] shadow-2xl shadow-black/70 p-6 sm:p-7 text-center flex flex-col max-h-[calc(100dvh-2rem)]">
        <button
          onClick={onClose}
          disabled={phase === 'success'}
          className="absolute top-4 right-4 z-10 p-2 rounded-lg bg-white/[0.04] border border-white/10 text-slate-400 hover:text-white transition-colors disabled:opacity-40"
          aria-label="Close payment"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="overflow-y-auto overscroll-contain no-scrollbar">
        
        {/* Header badge — the website logo in a round frame (scanner icon
            only as a fallback when the logo cannot load). Flat, no glow. */}
        <div className="mx-auto mb-4 w-16 h-16 rounded-full overflow-hidden bg-[#080c15] border border-white/10 flex items-center justify-center shrink-0">
          {phase === 'success' ? (
            <CheckCircle2 className="w-8 h-8 text-emerald-400" />
          ) : failedLogo === logoSrc ? (
            <QrCode className="w-8 h-8 text-emerald-400" />
          ) : (
            <img
              key={logoSrc}
              src={logoSrc}
              alt=""
              onError={() => setFailedLogo(logoSrc)}
              className="w-full h-full object-cover"
            />
          )}
        </div>

        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
          {phase === 'success' ? 'Payment Confirmed' : 'UPI Payment'}
        </p>
        <h3 className="mt-1.5 text-2xl font-black text-white tracking-tight">
          {phase === 'success' ? 'Balance Added!' : 'Scan & Pay'}
        </h3>
        <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
          {phase === 'success'
            ? `${formatBalanceAmount(pkg.balance)} balance credited to ${username}`
            : 'Pay the exact amount, then this screen confirms automatically'}
        </p>

        {/* Order summary — flat bordered block, centered, mono numerals */}
        <div className="mt-5 rounded-xl border border-white/[0.08] bg-[#080c15] px-4 py-4 text-center">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
            Balance Package
          </p>
          <div className="mt-2.5 flex items-center justify-center gap-3">
            <span className="text-[26px] font-mono font-semibold text-white tabular-nums leading-none">{inr(pkg.inr)}</span>
            <ArrowRight className="w-5 h-5 text-emerald-400 shrink-0" strokeWidth={3} />
            <span className="text-[26px] font-mono font-semibold text-emerald-400 tabular-nums leading-none">
              {formatBalanceAmount(pkg.balance)}
            </span>
          </div>
          <p className="mt-2.5 text-[11px] text-slate-400">balance credited to your wallet</p>
        </div>

        {/* QR */}
        {(phase === 'waiting' || phase === 'verifying' || phase === 'starting') && (
          <div className="mt-4">
            {qrUrl ? (
              <>
                <div className="mx-auto w-fit p-3 rounded-xl bg-white border border-white/10">
                  <img
                    src={`/api/qr-image?url=${encodeURIComponent(qrUrl)}`}
                    alt="UPI Payment QR"
                    className="w-36 h-36 sm:w-44 sm:h-44 object-contain"
                  />
                </div>
                <div className="mt-3 flex items-center justify-center gap-2 text-emerald-400 text-xs font-bold">
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Scan with GPay / PhonePe / Paytm</span>
                </div>
                {/* The UPI ID is never shown — same-phone users screenshot this
                    page and scan the image from their UPI app's gallery. */}
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Take a screenshot of this page and pay from any UPI app
                </p>
              </>
            ) : (
              <div className="mx-auto w-36 h-36 sm:w-44 sm:h-44 rounded-2xl bg-white/5 border border-white/10 flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-6 h-6 text-emerald-400 animate-spin" />
                <p className="text-[11px] text-slate-500">Preparing QR…</p>
              </div>
            )}
          </div>
        )}

        {/* Success panel */}
        {phase === 'success' && (
          <div className="mt-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-5 flex flex-col items-center gap-2 animate-fadeIn">
            <CheckCircle2 className="w-9 h-9 text-emerald-400" />
            <p className="text-sm font-bold text-white">
              +{formatBalanceAmount(pkg.balance)} balance added
            </p>
            <p className="text-[11px] text-slate-400">
              {register ? 'Now login with your username and password' : 'Taking you to your account…'}
            </p>
          </div>
        )}

        {/* Error / expired */}
        {(phase === 'error' || phase === 'expired') && (
          <div className="mt-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 px-4 py-4 flex items-start gap-2.5 text-left animate-fadeIn">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
            <p className="text-xs font-semibold text-rose-300 leading-relaxed">
              {phase === 'expired'
                ? 'Payment window expired. Close this screen and start a new payment.'
                : errorMessage}
            </p>
          </div>
        )}

        {/* Status line + countdown */}
        <div className="mt-4 flex items-center justify-center gap-2 text-xs">
          {phase === 'waiting' || phase === 'verifying' || phase === 'starting' ? (
            <>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-slate-400">{statusText}</span>
              <span className="inline-flex items-center gap-1 text-slate-500 font-mono">
                <Clock className="w-3 h-3" /> {mm}:{ss}
              </span>
            </>
          ) : phase === 'error' || phase === 'expired' ? null : (
            <span className="text-slate-500">{statusText}</span>
          )}
        </div>

        <button
          onClick={onClose}
          disabled={phase === 'success'}
          className="mt-4 w-full py-3 rounded-xl bg-white/[0.04] border border-white/10 text-slate-400 hover:text-white hover:bg-white/[0.08] text-xs font-bold transition-colors disabled:opacity-50"
        >
          {phase === 'success' ? 'Please wait…' : 'Close'}
        </button>

        <p className="mt-3 text-[10px] text-slate-600 leading-relaxed">
          Do not close this screen until payment completes — your balance is added automatically once verified.
        </p>
        </div>
      </div>
    </div>
  );
}
