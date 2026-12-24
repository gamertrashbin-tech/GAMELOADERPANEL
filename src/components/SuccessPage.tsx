import React, { useState, useEffect } from 'react';
import {
  Copy,
  Check,
  Eye,
  EyeOff,
  Download,
  ArrowLeft,
  FileText,
  Key,
  ExternalLink
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Order, ApkDownloadLink } from '../types';
import { downloadInvoiceTxt } from '../lib/invoice';

interface SuccessPageProps {
  order: Order;
  apkUrl?: string;
  apkAppName?: string;
  apkVersion?: string;
  apkLinks?: ApkDownloadLink[];
  setupChannelUrl?: string;
  productLogoUrl?: string;
  onReturnHome: () => void;
}

export const SuccessPage: React.FC<SuccessPageProps> = ({
  order,
  apkUrl,
  apkAppName = 'Game Panel',
  apkVersion = 'v2.4.0',
  apkLinks = [],
  setupChannelUrl = '',
  productLogoUrl,
  onReturnHome
}) => {
  const [copied, setCopied] = useState<boolean>(false);
  const [showKey, setShowKey] = useState<boolean>(true);
  const apiKeys = order.licenseKeys?.filter(Boolean) ?? [];
  const deliveredKeys = apiKeys.length ? apiKeys : (order.licenseKey ? [order.licenseKey] : []);
  const isPrebooking = order.orderType === 'prebooking';

  // Lock the background page while the purchase/pre-booking success card is open.
  // Only the inner success-card content area is allowed to scroll.
  useEffect(() => {
    const previousBodyOverflow = document.body.style.overflow;
    const previousBodyTouchAction = document.body.style.touchAction;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    const previousHtmlOverscroll = document.documentElement.style.overscrollBehavior;

    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';
    document.documentElement.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.body.style.touchAction = previousBodyTouchAction;
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.documentElement.style.overscrollBehavior = previousHtmlOverscroll;
    };
  }, []);

  // NOTE: no confetti here on purpose — this card is a calm, printed-receipt
  // moment. The only motion is the check ring drawing itself and the stamp.

  const handleCopyKey = () => {
    if (!deliveredKeys.length) return;
    const text = deliveredKeys.join('\n');
    try {
      navigator.clipboard.writeText(text).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }).catch(() => {
        // Fallback for Telegram WebView / older browsers
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
    } catch {
      // Last resort fallback
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  /* One printed-receipt line: LABEL ······· value. The dotted leader fills the
     gap the way a bill printer draws it, so rows align without a table. */
  const receiptRow = (
    label: string,
    value: React.ReactNode,
    opts: { strong?: boolean; accent?: boolean } = {}
  ) => (
    <div className={`flex items-baseline gap-2.5 ${opts.strong ? 'mt-0.5 border-t border-dashed border-white/15 pt-3' : ''}`}>
      <span className={`shrink-0 text-[10px] font-bold uppercase tracking-[0.16em] ${opts.strong ? 'text-slate-400' : 'text-slate-500'}`}>
        {label}
      </span>
      <span className="flex-1 mb-1 border-b border-dotted border-white/20" aria-hidden="true" />
      <span
        className={`shrink-0 max-w-[58%] truncate text-right font-mono tabular-nums ${
          opts.strong
            ? 'text-sm font-black text-emerald-400'
            : opts.accent
              ? 'text-xs font-bold text-emerald-400'
              : 'text-xs font-bold text-white'
        }`}
      >
        {value}
      </span>
    </div>
  );

  const title = isPrebooking
    ? 'Pre-Booking Confirmed'
    : deliveredKeys.length > 1
      ? 'License Keys Issued'
      : 'License Key Issued';

  const subtitle = isPrebooking
    ? 'Your full payment has been received. Your reservation is secured for the release date below.'
    : 'Payment received. Your license key is live — copy it below and start using it right away.';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 animate-fadeIn">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', damping: 26, stiffness: 240 }}
        className="flex flex-col w-full max-w-md h-[min(760px,calc(100dvh-24px))] sm:h-[min(760px,calc(100dvh-40px))] bg-[#0b101c] border border-white/[0.08] rounded-2xl shadow-2xl shadow-black/70 relative overflow-hidden"
      >
        {/* ------------------------------------------------------------------
            Masthead — printed receipt header: shop name, document type, the
            drawing check ring and a stamp that presses in afterwards.
            ------------------------------------------------------------------ */}
        <div className="relative shrink-0 px-6 sm:px-8 pt-6 pb-6">
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-[0.24em] text-slate-500">
            <span className="text-slate-300">Game Panel</span>
            <span>{isPrebooking ? 'Reservation' : 'Receipt'}</span>
          </div>

          {/* Stamp — presses in after the ring finishes drawing */}
          <div
            aria-hidden="true"
            style={{ transform: 'rotate(-12deg)' }}
            className="animate-stampIn pointer-events-none absolute right-4 sm:right-6 top-14 select-none"
          >
            <div className="rounded-md border-[3px] border-double border-violet-500/60 px-2.5 py-1 text-[12px] font-black uppercase tracking-[0.28em] text-violet-400">
              {isPrebooking ? 'Secured' : 'Paid'}
            </div>
          </div>

          <svg viewBox="0 0 64 64" className="mx-auto mt-5 h-16 w-16" aria-hidden="true">
            <circle cx="32" cy="32" r="27" strokeWidth="3" className="fill-none stroke-emerald-500/20" />
            <circle
              cx="32"
              cy="32"
              r="27"
              strokeWidth="3"
              strokeLinecap="round"
              transform="rotate(-90 32 32)"
              className="animate-drawRing fill-none stroke-emerald-500"
            />
            <path
              d="M20 33 L28.5 41.5 L44 25"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="animate-drawCheck fill-none stroke-emerald-500"
            />
          </svg>

          <div className="mt-4 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-softPulse" />
              {isPrebooking ? 'Reservation Confirmed' : 'Payment Confirmed'}
            </span>

            <h1 className="mt-3 text-2xl font-black leading-tight tracking-tight text-white sm:text-[28px]">
              {title}
            </h1>
            <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400 sm:text-[13px]">
              {subtitle}
            </p>
          </div>
        </div>

        {/* Perforation — dashed tear line with a punched label */}
        <div className="relative shrink-0">
          <div className="border-t border-dashed border-white/20" />
          <span className="absolute left-1/2 -top-2.5 -translate-x-1/2 bg-[#0b101c] px-3 text-[9px] font-black uppercase tracking-[0.3em] text-slate-500">
            {isPrebooking ? 'Reservation Details' : 'Order Details'}
          </span>
        </div>

        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 sm:px-8 pt-6 pb-5 text-left"
          style={{ scrollbarGutter: 'stable' }}
        >
          {/* License key vault — dashed inset, reveal/hide, one-tap copy */}
          {!isPrebooking && deliveredKeys.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="relative bg-[#080c15] p-4 rounded-xl border border-white/[0.08]"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-emerald-400">
                  <Key className="h-3.5 w-3.5" />
                  {deliveredKeys.length > 1 ? `${deliveredKeys.length} License Keys` : 'License Key'}
                </span>
                <button
                  onClick={() => setShowKey(!showKey)}
                  className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 transition-colors hover:text-white"
                >
                  {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showKey ? 'Hide' : 'Reveal'}
                </button>
              </div>

              <div className="rounded-lg border border-dashed border-white/20 bg-[#0b101c] px-3.5 py-3.5">
                <div className="space-y-2 overflow-x-auto">
                  {deliveredKeys.map((key, index) => (
                    <code
                      key={`${key}-${index}`}
                      className={`block font-mono text-sm font-semibold tracking-wide text-emerald-400 whitespace-nowrap overflow-hidden text-ellipsis transition-all duration-300 ${
                        showKey ? 'select-all' : 'blur-md select-none pointer-events-none opacity-60'
                      }`}
                    >
                      {deliveredKeys.length > 1 ? `${index + 1}. ${key}` : key}
                    </code>
                  ))}
                </div>
              </div>

              <motion.button
                whileTap={{ scale: 0.98 }}
                onClick={handleCopyKey}
                className={`mt-3 w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition-colors border ${
                  copied
                    ? 'bg-emerald-500 border-emerald-500 text-white'
                    : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? 'Copied to clipboard' : deliveredKeys.length > 1 ? 'Copy All Keys' : 'Copy Key'}</span>
              </motion.button>

              <AnimatePresence>
                {copied && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.92 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.92 }}
                    className="absolute -top-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-md bg-emerald-500 px-3 py-1 text-[11px] font-bold text-white"
                  >
                    <Check className="h-3 w-3 stroke-[3]" /> Copied
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {/* Order receipt — dotted-leader rows, total stamped at the bottom */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.28 }}
            className="mt-4 bg-[#080c15] p-4 rounded-xl border border-white/[0.08] space-y-2.5"
          >
            {isPrebooking ? (
              <>
                {receiptRow('Booking ID', order.bookingId || order.orderId)}
                {receiptRow('Status', String(order.bookingStatus || 'confirmed').toUpperCase(), { accent: true })}
                {receiptRow(
                  'Release Date',
                  order.releaseDate ? new Date(order.releaseDate).toLocaleString() : 'To be announced'
                )}
                {receiptRow('Amount Paid', `₹${order.finalAmount}`, { strong: true })}
              </>
            ) : (
              <>
                {receiptRow('Order ID', order.orderId)}
                {receiptRow('Payment ID', order.paymentId || '—')}
                {receiptRow('Product', order.productName)}
                {receiptRow('Duration', order.durationName)}
                {order.couponCode && (
                  receiptRow('Coupon', `${order.couponCode} (-₹${order.discountAmount})`, { accent: true })
                )}
                {receiptRow('Amount Paid', `₹${order.finalAmount}`, { strong: true })}
              </>
            )}
            <p className="pt-1 text-center text-[9px] font-bold uppercase tracking-[0.2em] text-slate-600">
              Keep your ID · Track it anytime
            </p>
          </motion.div>

          {order.emailDeliveryStatus && (
            <div
              className={`mt-4 rounded-xl border px-4 py-3 text-left text-xs ${
                order.emailDeliveryStatus === 'sent'
                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
                  : order.emailDeliveryStatus === 'failed'
                    ? 'border-amber-500/25 bg-amber-500/10 text-amber-100'
                    : 'border-cyan-500/25 bg-cyan-500/10 text-cyan-100'
              }`}
            >
              {order.emailDeliveryStatus === 'sent'
                ? `License key email sent to ${order.customerEmail}.`
                : order.emailDeliveryStatus === 'failed'
                  ? 'License email could not be sent. Your key is still available above to copy.'
                  : 'Sending your license key to email…'}
            </div>
          )}

          {/* Product APK Download Links - hidden on pre-booking confirmation; released APKs are available via Track Order */}
          {!isPrebooking && apkLinks.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.36 }}
              className="mt-4 p-4 rounded-xl bg-[#080c15] border border-white/[0.08]"
            >
              <div className="mb-4 flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#0b101c] border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                  <img src={productLogoUrl || '/logo.jpg'} alt={`${order.productName} Logo`} className="w-full h-full object-cover" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Download APK Files</h3>
                  <p className="text-xs text-slate-400 mt-1">Download the APK version you need for your purchased product.</p>
                </div>
              </div>
              <div className="space-y-2">
                {apkLinks.map((link) => (
                  <div key={link.id} className="flex flex-col gap-2.5 rounded-lg bg-[#0b101c] border border-white/[0.06] p-3">
                    <div className="min-w-0">
                      <div className="flex flex-col items-start gap-1">
                        <span className="text-xs font-bold text-white break-words">{link.name}</span>
                        {link.version && <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">{link.version}</span>}
                      </div>
                    </div>
                    <a href={link.url} target="_blank" rel="noreferrer" className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs transition-colors">
                      <Download className="w-4 h-4" /> Download APK
                    </a>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {setupChannelUrl.trim() && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.42 }}
              className="mt-4"
            >
              <a href={setupChannelUrl.trim()} target="_blank" rel="noopener noreferrer" className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/[0.04] border border-white/10 hover:bg-white/[0.08] text-slate-300 hover:text-white font-bold text-xs transition-colors">
                <ExternalLink className="w-4 h-4 text-emerald-400" /> Setup Guide
              </a>
            </motion.div>
          )}
        </div>

        {/* Fixed Action Buttons */}
        <div className="shrink-0 border-t border-white/[0.06] px-6 sm:px-8 py-3.5 bg-[#0b101c]">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.48 }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <button
              onClick={() => downloadInvoiceTxt(order)}
              className="flex-1 flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-white/[0.04] border border-white/10 text-slate-300 hover:text-white hover:bg-white/[0.08] font-bold text-xs transition-colors active:scale-95"
            >
              <FileText className="w-4 h-4 text-emerald-400" />
              <span>Download Invoice TXT</span>
            </button>

            <button
              onClick={onReturnHome}
              className="flex-1 flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs transition-colors active:scale-95"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Buy Another Key</span>
            </button>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
};
