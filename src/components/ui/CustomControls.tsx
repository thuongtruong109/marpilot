'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  sub?: string;
}

interface CustomSelectProps<T extends string = string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel?: string;
  icon?: React.ReactNode;
  variant?: 'light' | 'dark' | 'subtle';
  size?: 'xs' | 'sm';
  className?: string;
  align?: 'left' | 'right';
}

export function CustomSelect<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  icon,
  variant = 'light',
  size = 'xs',
  className = '',
  align = 'left',
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [placeRight, setPlaceRight] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const typing = useRef({ text: '', at: 0 });
  const rootRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((o) => o.value === value) || options[0];

  useEffect(() => {
    if (!open) return;
    const rect = rootRef.current?.getBoundingClientRect();
    setPlaceRight(
      !!rect && rect.left + Math.max(rect.width, 180) > window.innerWidth - 16
    );
    optionRefs.current[activeIndex]?.focus();
    optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);
  function close(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }
  function keyboard(event: React.KeyboardEvent) {
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      const selectedIndex = Math.max(
        0,
        options.findIndex((option) => option.value === value)
      );
      setOpen(true);
      setActiveIndex((index) =>
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? options.length - 1
            : !open
              ? selectedIndex
              : (index +
                  (event.key === 'ArrowDown' ? 1 : -1) +
                  options.length) %
                options.length
      );
    } else if (open && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      const option = options[activeIndex];
      if (option) onChange(option.value);
      close();
    } else if (open && event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (open && event.key === 'Tab') close(false);
    else if (
      open &&
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      event.preventDefault();
      event.stopPropagation();
      const now = Date.now();
      typing.current = {
        text:
          now - typing.current.at < 600
            ? typing.current.text + event.key
            : event.key,
        at: now,
      };
      const term = typing.current.text.toLocaleLowerCase('vi');
      const index = options.findIndex((option) =>
        option.label.toLocaleLowerCase('vi').startsWith(term)
      );
      if (index >= 0) setActiveIndex(index);
    }
  }
  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc, true);
    };
  }, [open]);

  const triggerStyles =
    variant === 'dark'
      ? 'bg-white/10 hover:bg-white/15 border-white/15 text-white'
      : variant === 'subtle'
        ? 'bg-slate-100/90 hover:bg-slate-200/70 border-slate-200/90 text-slate-900'
        : 'bg-white hover:bg-slate-50 border-slate-200/90 text-slate-800 shadow-2xs';

  const padStyles =
    size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-2.5 py-1.5 text-xs';

  return (
    <div
      ref={rootRef}
      onKeyDown={keyboard}
      className={`relative inline-block ${className}`}
    >
      <button
        type="button"
        ref={triggerRef}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => {
          setActiveIndex(
            Math.max(
              0,
              options.findIndex((option) => option.value === value)
            )
          );
          setOpen((previous) => !previous);
        }}
        className={`control-trigger w-full inline-flex items-center justify-between gap-2 rounded-xl border font-semibold transition cursor-pointer select-none ${triggerStyles} ${padStyles}`}
      >
        <span className="inline-flex items-center gap-1.5 truncate">
          {icon}
          <span className="truncate">{selected?.label}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          } ${variant === 'dark' ? 'text-slate-300' : 'text-slate-500'}`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className={`absolute z-50 mt-1.5 min-w-[180px] max-h-64 overflow-y-auto rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-xl p-1 shadow-xl shadow-slate-900/10 ${
              align === 'right' || placeRight ? 'right-0' : 'left-0'
            }`}
          >
            {options.map((opt, index) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  ref={(element) => {
                    optionRefs.current[index] = element;
                  }}
                  tabIndex={index === activeIndex ? 0 : -1}
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(opt.value);
                    close();
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs transition cursor-pointer ${
                    isSelected
                      ? 'bg-teal-50 text-teal-900 font-semibold'
                      : 'text-slate-700 hover:bg-slate-100/80 font-medium'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate">{opt.label}</div>
                    {opt.sub && (
                      <div className="text-[10px] text-slate-400 truncate">
                        {opt.sub}
                      </div>
                    )}
                  </div>
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  )}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface SegmentedOption<T extends string = string> {
  value: T;
  label: React.ReactNode;
}

interface SegmentedControlProps<T extends string = string> {
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  layoutId?: string;
  size?: 'xs' | 'sm';
  className?: string;
}

export function SegmentedControl<T extends string = string>({
  value,
  options,
  onChange,
  layoutId,
  size = 'xs',
  className = '',
}: SegmentedControlProps<T>) {
  const autoId = useId();
  const pillId = layoutId || `seg-${autoId}`;

  return (
    <div
      className={`inline-flex flex-wrap items-center bg-slate-100/90 border border-slate-200/80 rounded-xl p-0.5 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`relative z-0 font-semibold rounded-lg transition-colors cursor-pointer select-none whitespace-nowrap ${
              size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-2.5 py-1 text-xs'
            } ${active ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {active && (
              <motion.span
                layoutId={pillId}
                transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                className="absolute inset-0 -z-10 rounded-lg bg-white shadow-xs border border-slate-200/70"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {opt.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface CustomSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  displayValue: string;
  onChange: (val: number) => void;
  accent?: 'teal' | 'indigo' | 'amber' | 'rose';
  hint?: string;
}

export function CustomSlider({
  label,
  value,
  min,
  max,
  step = 1,
  displayValue,
  onChange,
  accent = 'teal',
  hint,
}: CustomSliderProps) {
  const pct =
    max > min
      ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100))
      : 0;

  const accentColors = {
    teal: {
      bar: 'from-teal-500 to-emerald-500',
      pill: 'bg-teal-50 text-teal-800 border-teal-200/80',
      ring: 'border-teal-600',
    },
    indigo: {
      bar: 'from-indigo-500 to-violet-500',
      pill: 'bg-indigo-50 text-indigo-800 border-indigo-200/80',
      ring: 'border-indigo-600',
    },
    amber: {
      bar: 'from-amber-500 to-orange-500',
      pill: 'bg-amber-50 text-amber-800 border-amber-200/80',
      ring: 'border-amber-600',
    },
    rose: {
      bar: 'from-rose-500 to-pink-500',
      pill: 'bg-rose-50 text-rose-800 border-rose-200/80',
      ring: 'border-rose-600',
    },
  }[accent];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-700">{label}</span>
        <span
          className={`px-2 py-0.5 rounded-md border text-[11px] font-bold mono ${accentColors.pill}`}
        >
          {displayValue}
        </span>
      </div>
      <div className="relative h-5 flex items-center group">
        <div className="w-full h-2 rounded-full bg-slate-200/80 overflow-hidden">
          <div
            className={`h-full rounded-full bg-gradient-to-r ${accentColors.bar} transition-[width] duration-75`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div
          className={`pointer-events-none absolute w-4 h-4 rounded-full bg-white border-2 ${accentColors.ring} shadow-md transition-transform duration-150 group-hover:scale-110`}
          style={{ left: `calc(${pct}% - 8px)` }}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          aria-label={label}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </div>
      {hint && <div className="text-[10px] text-slate-400">{hint}</div>}
    </div>
  );
}

interface CustomSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
}

export function CustomSwitch({
  checked,
  onChange,
  label,
  description,
}: CustomSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2.5 text-left cursor-pointer group select-none"
    >
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-200 ${
          checked
            ? 'bg-teal-600 border-teal-600'
            : 'bg-slate-200 border-slate-300/80 group-hover:bg-slate-300/80'
        }`}
      >
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 500, damping: 32 }}
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm ${
            checked ? 'translate-x-4.5' : 'translate-x-0.5'
          }`}
        />
      </span>
      {(label || description) && (
        <span>
          {label && (
            <span className="block text-xs font-semibold text-slate-800">
              {label}
            </span>
          )}
          {description && (
            <span className="block text-[11px] text-slate-500">
              {description}
            </span>
          )}
        </span>
      )}
    </button>
  );
}

interface CustomCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: React.ReactNode;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function CustomCheckbox({
  checked,
  onChange,
  label,
  ariaLabel,
  disabled = false,
  className = '',
}: CustomCheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`inline-flex items-start gap-2.5 text-left cursor-pointer select-none disabled:opacity-50 ${className}`}
    >
      <span
        className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-all duration-150 ${
          checked
            ? 'bg-teal-600 border-teal-600 text-white shadow-2xs'
            : 'bg-white border-slate-300 hover:border-teal-500'
        }`}
      >
        <AnimatePresence initial={false}>
          {checked && (
            <motion.svg
              key="chk"
              viewBox="0 0 14 14"
              className="w-3 h-3"
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              transition={{ duration: 0.14 }}
            >
              <path
                d="M2.5 7.5L5.5 10.5L11.5 3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </motion.svg>
          )}
        </AnimatePresence>
      </span>
      {label && (
        <span className="text-xs sm:text-sm leading-snug">{label}</span>
      )}
    </button>
  );
}
