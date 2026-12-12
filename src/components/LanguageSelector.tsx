import { Check, ChevronDown, Globe } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { LANGUAGE_OPTIONS, type LanguageCode } from '../i18n/translations';

interface LanguageSelectorProps {
  value: LanguageCode;
  onChange: (lang: LanguageCode) => void;
  ariaLabel: string;
  compact?: boolean;
  variant?: 'default' | 'compact' | 'sidebar' | 'sidebar-mobile' | 'parchment-compact';
  dropdownAlign?: 'left' | 'right';
}

export function LanguageSelector({
  value,
  onChange,
  ariaLabel,
  compact = false,
  variant,
  dropdownAlign = 'right',
}: LanguageSelectorProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const resolvedVariant = variant ?? (compact ? 'compact' : 'default');

  const currentOption =
    LANGUAGE_OPTIONS.find((option) => option.code === value) ?? LANGUAGE_OPTIONS[0];

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const isParchmentCompact = resolvedVariant === 'parchment-compact';
  const isSidebarVariant =
    resolvedVariant === 'sidebar' || resolvedVariant === 'sidebar-mobile';

  const buttonSizeClass =
    resolvedVariant === 'sidebar'
      ? 'w-full justify-between rounded-[0.68cqw] border-[0.11cqw] border-[#C9963B]/75 bg-[#0F2013]/92 px-[0.44cqw] py-[0.28cqw] text-[0.7cqw] text-[#FFF4DA] shadow-[inset_0_1px_0_rgba(255,232,165,0.16),0_2px_6px_rgba(0,0,0,0.45)] hover:border-[#E8BE54] hover:bg-[#162C1B]'
      : resolvedVariant === 'sidebar-mobile'
        ? 'min-h-[38px] w-full justify-between rounded-xl border border-[#C9963B]/75 bg-[#0F2013]/92 px-3 py-1.5 text-xs text-[#FFF4DA] shadow-[inset_0_1px_0_rgba(255,232,165,0.16),0_2px_6px_rgba(0,0,0,0.45)] hover:border-[#E8BE54] hover:bg-[#162C1B]'
        : isParchmentCompact
          ? 'min-h-[42px] rounded-xl border border-[#7D4F27]/45 bg-[#F9E3BA]/60 px-3 py-1.5 text-[13.5px] text-[#351D0E] shadow-[inset_0_1px_0_rgba(255,244,218,0.6)] hover:border-[#6A3F1B]/70 hover:bg-[#FAE7C4]/85 focus-visible:outline-[#6B3E19]'
          : resolvedVariant === 'compact'
            ? 'min-h-[40px] rounded-xl border border-[#9E7843]/50 bg-[#1F140C]/85 px-3.5 py-1.5 text-[14px] text-[#F4E4C3] shadow-[0_3px_12px_rgba(10,6,3,0.45)] backdrop-blur-[2px] hover:border-[#C79E5E]/75 hover:bg-[#2A1B10]/95'
            : 'rounded-xl border border-[#9E7843]/50 bg-[#1F140C]/85 px-[0.8em] py-[0.42em] text-[clamp(12px,1.18cqw,17px)] text-[#F4E4C3] shadow-[0_3px_12px_rgba(10,6,3,0.45)] backdrop-blur-[2px] hover:border-[#C79E5E]/75 hover:bg-[#2A1B10]/95';

  const alignClass =
    dropdownAlign === 'left' ? 'origin-top-left left-0' : 'origin-top-right right-0';

  return (
    <div
      ref={containerRef}
      className={`relative z-40 ${isSidebarVariant ? 'block w-full' : 'inline-block'}`}
    >
      <motion.button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        whileTap={{ scale: 0.965 }}
        transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
        onClick={() => setOpen((prev) => !prev)}
        className={`group flex cursor-pointer items-center ${
          resolvedVariant === 'sidebar' ? 'gap-[0.28em]' : 'gap-[0.45em]'
        } transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D6B06D] ${buttonSizeClass}`}
      >
        <span
          className={`flex min-w-0 items-center ${
            resolvedVariant === 'sidebar' ? 'gap-[0.34em]' : 'gap-[0.45em]'
          }`}
        >
          <Globe
            aria-hidden="true"
            className={`h-[1.08em] w-[1.08em] shrink-0 transition-transform duration-200 group-hover:scale-105 ${
              isParchmentCompact ? 'text-[#693E1B]' : 'text-[#E6BC5A]'
            }`}
            strokeWidth={1.8}
          />
          <span className="font-serif-book font-bold tracking-[0.03em] whitespace-nowrap">
            {resolvedVariant === 'sidebar-mobile' ? currentOption.label : currentOption.shortLabel}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-[0.95em] w-[0.95em] shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isParchmentCompact ? 'text-[#693E1B]/85' : 'text-[#E6BC5A]/85'
          } ${open ? 'rotate-180' : ''}`}
          strokeWidth={1.8}
        />
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            aria-label={ariaLabel}
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`${alignClass} absolute mt-1.5 min-w-[12.25rem] overflow-hidden rounded-2xl border border-[#7C4D25]/60 bg-[#F7DCAD] py-1 text-[#3A2010] shadow-[0_10px_28px_rgba(18,10,4,0.55)] ${
              resolvedVariant === 'compact' ||
              resolvedVariant === 'sidebar-mobile' ||
              isParchmentCompact
                ? 'text-[15px]'
                : 'text-[clamp(12px,1.05cqw,16px)]'
            }`}
          >
            {LANGUAGE_OPTIONS.map((option) => {
              const isSelected = option.code === value;
              return (
                <li key={option.code} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(option.code);
                      setOpen(false);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left font-serif-book transition-[background-color,transform] duration-150 active:scale-[0.985] focus-visible:bg-[#E7C286] focus-visible:outline-none ${
                      isSelected
                        ? 'bg-[#E5BC7C]/75 font-semibold text-[#2E1709]'
                        : 'text-[#422513] hover:bg-[#EED09D]'
                    }`}
                  >
                    <span className="whitespace-nowrap">{option.label}</span>
                    {isSelected && (
                      <Check
                        aria-hidden="true"
                        className="h-3.5 w-3.5 shrink-0 text-[#5B3314]"
                        strokeWidth={2.2}
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
