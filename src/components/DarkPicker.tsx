import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';

export interface PickerOption {
  value: string;
  label: string;
}

interface DarkPickerProps {
  value: string;
  placeholder: string;
  options: PickerOption[];
  icon: React.ReactNode;
  disabled?: boolean;
  /** Where the icon sits: 'right' (store pickers, next to the chevron) or
   *  'left' (form fields that put it where the native <select> had it). */
  iconAlign?: 'left' | 'right';
  /** Open the list upward so it stays inside a card near the bottom of the
   *  form instead of spilling past the card's bottom edge. */
  dropUp?: boolean;
  onChange: (value: string) => void;
}

// This picker deliberately avoids the browser's native <select> UI. Android
// WebView / mobile browsers render that control with the phone's own colors
// (a gray system popup), which can differ from the website even when the
// same CSS is used. The list below is our own flat bento surface instead.
export const DarkPicker: React.FC<DarkPickerProps> = ({
  value,
  placeholder,
  options,
  icon,
  disabled = false,
  iconAlign = 'right',
  dropUp = false,
  onChange
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const selectedOption = options.find(option => option.value === value);
  const iconOnLeft = iconAlign === 'left';

  useEffect(() => {
    if (!isOpen) return;

    const closePicker = (event: PointerEvent) => {
      if (!pickerRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const closeWithEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('pointerdown', closePicker);
    document.addEventListener('keydown', closeWithEscape);
    return () => {
      document.removeEventListener('pointerdown', closePicker);
      document.removeEventListener('keydown', closeWithEscape);
    };
  }, [isOpen]);

  return (
    <div ref={pickerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(open => !open)}
        className={`relative w-full flex items-center justify-between gap-3 border border-white/10 hover:border-white/25 focus:border-emerald-500 text-left font-medium rounded-xl py-3.5 focus:outline-none transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
          iconOnLeft
            ? 'bg-[#080c15] pl-12 pr-4 text-[15px]'
            : 'bg-white/[0.02] px-4 text-sm'
        }`}
      >
        {iconOnLeft && (
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none">{icon}</span>
        )}
        <span className={`truncate ${selectedOption ? 'text-white' : 'text-slate-500'}`}>
          {selectedOption?.label ?? placeholder}
        </span>
        <span className="flex items-center gap-2.5 shrink-0 text-slate-500">
          {!iconOnLeft && icon}
          <ArrowRight className={`w-4 h-4 transition-transform ${isOpen ? '-rotate-90 text-emerald-400' : 'rotate-90 text-slate-500'}`} />
        </span>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            role="listbox"
            className={`absolute left-0 right-0 z-50 max-h-64 overflow-y-auto rounded-xl border border-white/10 bg-[#0b101c] shadow-2xl shadow-black/60 ${dropUp ? 'bottom-full mb-2' : 'top-full mt-2'}`}
          >
            {options.length > 0 ? options.map(option => {
              const isSelected = option.value === value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(option.value);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors ${iconOnLeft ? 'text-[15px]' : 'text-sm'} ${isSelected ? 'bg-emerald-500/10 text-emerald-300 border-l-2 border-l-emerald-400' : 'text-slate-300 hover:bg-white/[0.04]'}`}
                >
                  <span className="truncate">{option.label}</span>
                  {isSelected && <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />}
                </button>
              );
            }) : (
              <p className="px-4 py-3.5 text-sm text-slate-500">No options available</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default DarkPicker;
