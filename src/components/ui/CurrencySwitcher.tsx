import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Coins } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAppState } from '../../context/AppStateContext';
import {
  getCurrencyDefinition,
  type SupportedCurrencyCode,
} from '../../utils/currency';

const DISPLAY_CURRENCY_ORDER: SupportedCurrencyCode[] = [
  'PKR',
  'USD',
  'INR',
  'EUR',
  'GBP',
  'AED',
  'SAR',
];

interface CurrencySwitcherProps {
  compact?: boolean;
}

export function CurrencySwitcher({ compact = false }: CurrencySwitcherProps) {
  const { displayCurrency, setDisplayCurrency } = useAppState();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeDef = getCurrencyDefinition(displayCurrency);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Switch currency (current: ${activeDef.code})`}
        data-testid="currency-switcher-btn"
        className={`theme-transition inline-flex items-center gap-1 text-xs font-medium rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] text-[var(--text)] hover:bg-[var(--card-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-2 py-2' : 'px-2.5 py-2'
        }`}
      >
        <Coins className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
        <span className="font-mono text-xs font-semibold">{activeDef.code}</span>
        <ChevronDown
          className={`w-3 h-3 text-[var(--text-muted)] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            role="listbox"
            aria-label="Currency options"
            className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-28 p-1 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] z-50"
            style={{ boxShadow: 'var(--shadow-lg)' }}
          >
            <div className="space-y-0.5">
              {DISPLAY_CURRENCY_ORDER.map((code) => {
                const active = code === activeDef.code;
                return (
                  <button
                    key={code}
                    type="button"
                    role="option"
                    aria-selected={active}
                    data-testid={`currency-option-${code}`}
                    onClick={() => {
                      setDisplayCurrency(code);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 text-left rounded-[calc(var(--radius)-4px)] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--primary)] font-bold'
                        : 'text-[var(--text)] hover:bg-[var(--card-hover)] font-medium'
                    }`}
                  >
                    <span className="font-mono text-xs">{code}</span>
                    {active && <Check className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
