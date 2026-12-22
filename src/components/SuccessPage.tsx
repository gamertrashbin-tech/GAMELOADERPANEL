import React, { useState, useEffect } from 'react';
import { 
  CheckCircle2, 
  Copy, 
  Check, 
  Eye, 
  EyeOff, 
  Download, 
  ArrowLeft, 
  ShieldCheck, 
  Smartphone, 
  FileText,
  Key,
  ExternalLink,
  Zap
} from 'lucide-react';
import { celebrate, clearCelebration } from '../lib/celebrate';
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

  // Lock the background page while the purchase/pre-booking success card is open.
  // Only the inner success-card content area is allowed to scroll, matching the Trial Success modal.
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

  // Fire celebratory confetti cannons on mount! Colored by the shared site
  // palette (blue → violet) and guaranteed to tear down: the cleanup both
  // cancels pending bursts and resets the canvas so a paused animation
  // (backgrounded tab) can never leave particles frozen on the next screen.
  useEffect(() => {
    celebrate(
      // Main Center Cannon
      { delay: 0, options: { particleCount: 80, spread: 80, origin: { y: 0.55 } } },
      // Delayed side burst left
      { delay: 250, options: { particleCount: 50, angle: 60, spread: 55, origin: { x: 0 } } },
      // Delayed side burst right
      { delay: 400, options: { particleCount: 50, angle: 120, spread: 55, origin: { x: 1 } } }
    );
    return clearCelebration;
  }, []);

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 animate-fadeIn">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', damping: 20, stiffness: 260 }}
        className="flex flex-col w-full h-[min(760px,calc(100dvh-24px))] sm:h-[min(760px,calc(100dvh-40px))] bg-[#0b101c] border border-white/[0.08] rounded-2xl shadow-2xl shadow-black/70 text-center relative overflow-hidden"
      >

        {/* Header zone — flat, hairline bottom border (no glow, no ripples) */}
        <div className="shrink-0 px-6 sm:px-10 pt-6 sm:pt-8 pb-5 border-b border-white/[0.06]">
          <motion.div 
            initial={{ scale: 0, rotate: -45 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', damping: 12, stiffness: 200, delay: 0.15 }}
            className="w-16 h-16 rounded-2xl bg-emerald-500 text-white flex items-center justify-center mx-auto mb-5"
          >
            <CheckCircle2 className="w-9 h-9 stroke-[2.5]" />
          </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
        >
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 text-[10px] font-bold uppercase tracking-[0.14em] mb-3">
            <Zap className="w-3.5 h-3.5" />
            {order.orderType === 'prebooking' ? 'Pre-Booking Confirmed' : 'Payment Confirmed'}
          </span>

          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            {order.orderType === 'prebooking' ? 'Your Pre-Booking Is Confirmed!' : deliveredKeys.length > 1 ? 'License Keys Issued!' : 'License Key Issued!'}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
            {order.orderType === 'prebooking' ? 'Your full payment has been received. Your reservation is secured for the release date below.' : 'Thank you for your purchase. Your digital license key is active and ready below.'}
          </p>
        </motion.div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 sm:px-10 pb-5 text-center" style={{ scrollbarGutter: 'stable' }}>

        {order.orderType === 'prebooking' ? (
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="my-6 bg-[#080c15] border border-white/[0.08] rounded-xl p-5 text-left space-y-3">
            <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-400">Booking ID</span><span className="font-mono font-bold text-white tabular-nums">{order.bookingId || order.orderId}</span></div>
            <div className="flex items-center justify-between border-t border-white/[0.05] pt-3"><span className="text-[11px] text-slate-400">Status</span><span className="text-[11px] font-bold text-emerald-400 uppercase">{order.bookingStatus || 'confirmed'}</span></div>
            <div className="flex items-center justify-between border-t border-white/[0.05] pt-3"><span className="text-[11px] text-slate-400">Release Date</span><span className="text-[11px] font-bold text-white">{order.releaseDate ? new Date(order.releaseDate).toLocaleString() : 'To be announced'}</span></div>
            <p className="text-[11px] text-slate-500 border-t border-white/[0.05] pt-3">Keep your Booking ID safe. Use Track Order to check your pre-booking status anytime.</p>
          </motion.div>
        ) : (
                  <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="my-6 bg-[#080c15] border border-white/[0.08] rounded-xl p-5 relative group"
        >
          <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase tracking-[0.18em] mb-3">
            <span className="flex items-center gap-1.5 text-emerald-400">
              <Key className="w-3.5 h-3.5" /> {deliveredKeys.length > 1 ? `${deliveredKeys.length} License Keys` : 'License Key'}
            </span>
            <button
              onClick={() => setShowKey(!showKey)}
              className="text-slate-400 hover:text-white text-[10px] tracking-[0.14em] flex items-center gap-1 transition-colors"
            >
              {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showKey ? 'Hide' : 'Reveal'}
            </button>
          </div>

          <div className="bg-[#0b101c] rounded-lg p-4 border border-white/[0.06] flex items-center justify-between gap-3 overflow-x-auto relative">
            <div className="min-w-0 flex-1 space-y-2 text-left">
              {deliveredKeys.map((key, index) => <code key={`${key}-${index}`} className={`font-mono text-sm sm:text-base font-semibold text-emerald-400 tracking-wide whitespace-nowrap overflow-hidden text-ellipsis block transition-all duration-300 ${showKey ? 'select-all' : 'blur-md select-none pointer-events-none opacity-60'}`}>{deliveredKeys.length > 1 ? `${index + 1}. ${key}` : key}</code>)}
            </div>

            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={handleCopyKey}
              className={`shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors border ${
                copied
                  ? 'bg-emerald-500 border-emerald-500 text-white'
                  : 'bg-white/[0.06] border-white/10 text-slate-300 hover:text-white hover:bg-white/[0.1]'
              }`}
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied!' : deliveredKeys.length > 1 ? 'Copy All' : 'Copy'}</span>
            </motion.button>
          </div>

          {/* Copy Floating Toast Notification */}
          <AnimatePresence>
            {copied && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.9 }}
                className="absolute -top-3 left-1/2 -translate-x-1/2 bg-emerald-500 text-white text-[11px] font-bold px-3 py-1 rounded-md flex items-center gap-1"
              >
                <Check className="w-3 h-3 stroke-[3]" /> Copied to Clipboard!
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>


        )}

        {order.orderType !== 'prebooking' && order.emailDeliveryStatus && (
          <div className={`mb-5 rounded-xl border px-4 py-3 text-left text-xs ${
            order.emailDeliveryStatus === 'sent'
              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
              : order.emailDeliveryStatus === 'failed'
                ? 'border-amber-500/25 bg-amber-500/10 text-amber-100'
                : 'border-cyan-500/25 bg-cyan-500/10 text-cyan-100'
          }`}>
            {order.emailDeliveryStatus === 'sent'
              ? `License key email sent to ${order.customerEmail}.`
              : order.emailDeliveryStatus === 'failed'
                ? 'License email could not be sent. Your key is still available above to copy.'
                : 'Sending your license key to email…'}
          </div>
        )}

        {/* Order Details — flat hairline rows */}
        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.45 }}
          className="bg-[#080c15] rounded-xl p-5 border border-white/[0.08] text-left text-xs mb-6 divide-y divide-white/[0.05]"
        >
          <div className="flex items-center justify-between gap-4 pb-3">
            <span className="text-[11px] text-slate-400">Order Reference</span>
            <span className="text-white font-mono font-bold tabular-nums truncate" title="Use this Order ID in Track Order">{order.orderId}</span>
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <span className="text-[11px] text-slate-400">Payment ID</span>
            <span className="text-slate-300 font-mono truncate">{order.paymentId}</span>
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <span className="text-[11px] text-slate-400">Product</span>
            <span className="text-white font-semibold truncate">{order.productName}</span>
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <span className="text-[11px] text-slate-400">Duration</span>
            <span className="text-white font-semibold truncate">{order.durationName}</span>
          </div>

          {order.couponCode && (
            <div className="flex items-center justify-between gap-4 py-3">
              <span className="text-[11px] text-slate-400">Coupon</span>
              <span className="text-emerald-400 font-mono font-bold truncate">{order.couponCode} (-₹{order.discountAmount})</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-4 pt-3">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Amount Paid</span>
            <span className="text-emerald-400 font-mono font-black text-sm tabular-nums">₹{order.finalAmount}</span>
          </div>
        </motion.div>

        {/* Product APK Download Links - hidden on pre-booking confirmation; released APKs are available via Track Order */}
        {order.orderType !== 'prebooking' && apkLinks.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.55 }}
            className="mb-6 p-5 rounded-xl bg-[#080c15] border border-white/[0.08] text-left"
          >
            <div className="mb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#0b101c] border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                  <img src={productLogoUrl || '/logo.jpg'} alt={`${order.productName} Logo`} className="w-full h-full object-cover" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Download APK Files</h3>
                  <p className="text-xs text-slate-400 mt-1">Download the APK version you need for your purchased product.</p>
                </div>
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
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="mb-6">
            <a href={setupChannelUrl.trim()} target="_blank" rel="noopener noreferrer" className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs transition-colors">
              <ExternalLink className="w-4 h-4" /> Setup Guide
            </a>
          </motion.div>
        )}

        </div>

        {/* Fixed Action Buttons */}
        <div className="shrink-0 border-t border-white/[0.06] px-6 sm:px-10 py-3">
        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.65 }}
          className="flex flex-col sm:flex-row gap-3"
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
