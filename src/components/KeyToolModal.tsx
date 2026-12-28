// Flat bento modal for the user's Menu → Delete Key / Reset Key.
// The reseller pastes a key they generated and presses Send: Delete removes
// the record from stock right away, Reset only sends the admin a reset
// request (stock is never changed by Reset — see src/lib/keyTools.ts).
// The success copy never mentions which bot — or that one — receives it.

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  Loader2,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { performKeyAction, KeyActionError, KeyActionMode } from '../lib/keyTools';

interface KeyToolModalProps {
  /** null = closed; otherwise which key action the menu row opened. */
  mode: KeyActionMode | null;
  onClose: () => void;
  /** Signed-in reseller's account key (users/{key}). */
  userKey: string;
  /** Display name sent along with the request. */
  userName: string;
  /** License keys this account generated — ownership check. */
  ownedKeys: string[];
}

const ERROR_COPY: Record<KeyActionError, { title: string; body: string }> = {
  empty: { title: 'Enter a key', body: 'Paste the license key you want to manage.' },
  not_found: { title: 'Key not found', body: 'That key is not in stock. Check it and try again.' },
  not_owned: {
    title: 'Not your key',
    body: 'You can only delete or reset keys you generated.',
  },
  already_available: {
    title: 'Already unused',
    body: 'This key is already back in stock — nothing to reset.',
  },
  failed: { title: 'Could not send', body: 'Something went wrong. Please try again.' },
};

export const KeyToolModal = ({ mode, onClose, userKey, userName, ownedKeys }: KeyToolModalProps) => {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<
    { kind: 'success' | 'error'; title: string; body: string } | null
  >(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isDelete = mode === 'delete';

  // Fresh state every time the modal opens.
  useEffect(() => {
    if (!mode) return;
    setValue('');
    setStatus(null);
    setBusy(false);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [mode]);

  // Lock body scroll while open (same rule as the Follow Rules modal).
  useEffect(() => {
    if (!mode) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mode]);

  // Escape closes.
  useEffect(() => {
    if (!mode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, onClose]);

  if (!mode || typeof document === 'undefined') return null;

  const handleSend = async () => {
    if (busy) return;
    setStatus(null);
    setBusy(true);
    try {
      const result = await performKeyAction({
        mode,
        key: value,
        userKey,
        username: userName,
        ownedKeys,
      });
      if (result.ok) {
        setStatus({
          kind: 'success',
          title: isDelete ? 'Key deleted' : 'Reset requested',
          body: isDelete
            ? 'Removed from stock — the request has been sent to the admin.'
            : 'Sent to the admin — they will reset this key manually. Stock is unchanged.',
        });
        setValue('');
      } else {
        setStatus({ kind: 'error', ...ERROR_COPY[result.error || 'failed'] });
      }
    } catch {
      setStatus({ kind: 'error', ...ERROR_COPY.failed });
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-2xl overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label={isDelete ? 'Delete Key' : 'Reset Key'}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="relative w-full max-w-lg overflow-hidden rounded-3xl bg-[#0b101c] border border-white/[0.08] shadow-2xl shadow-black/80 animate-fadeIn">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`grid place-items-center w-10 h-10 rounded-xl shrink-0 ${
                isDelete ? 'bg-rose-500/10 text-rose-400' : 'bg-emerald-500/10 text-emerald-400'
              }`}
            >
              {isDelete ? <Trash2 className="w-5 h-5" /> : <RotateCcw className="w-5 h-5" />}
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-white">
                {isDelete ? 'Delete Key' : 'Reset Key'}
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {isDelete ? 'Remove a key from stock' : 'Request an admin reset'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 p-2 rounded-xl bg-white/[0.06] text-slate-400 hover:text-white hover:bg-white/[0.1] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-5 space-y-4">
          <div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-slate-500 mb-1.5">
              License Key
            </div>
            <input
              ref={inputRef}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (status) setStatus(null);
              }}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSend(); }}
              placeholder="GP-XXXX-XXXX-XXXX-XXXX"
              spellCheck={false}
              autoComplete="off"
              aria-label="License key"
              className="w-full px-4 py-3 rounded-xl bg-white/[0.04] border border-white/[0.08] text-white font-mono text-sm tracking-wide placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/60 transition-colors"
            />
            <p className="mt-2 text-[11px] text-slate-500">
              Only keys you generated can be {isDelete ? 'deleted' : 'reset'}.
            </p>
          </div>

          {status && (
            <div
              className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs ${
                status.kind === 'success'
                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/25 bg-rose-500/10 text-rose-300'
              }`}
            >
              {status.kind === 'success' ? (
                <Check className="w-4 h-4 shrink-0 mt-px" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-px" />
              )}
              <div className="min-w-0">
                <div className="font-bold">{status.title}</div>
                <div className="mt-0.5 opacity-80">{status.body}</div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-2 px-5 py-4 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-xl bg-white/[0.06] text-slate-300 hover:text-white font-bold text-xs transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSend}
            disabled={busy || !value.trim()}
            className="flex-[2] py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs transition-colors disabled:bg-white/[0.04] disabled:text-slate-600 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {busy ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Sending…</>
            ) : (
              <><Send className="w-4 h-4" /> Send</>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default KeyToolModal;
