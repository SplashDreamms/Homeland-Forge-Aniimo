import { Check, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useId, useRef, useState } from 'react';

export interface SelectOption<T extends string | number> {
  value: T;
  label: string;
}

interface ParchmentSelectProps<T extends string | number> {
  label: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  variant?: 'overlay' | 'mobile';
  tabular?: boolean;
}

export function ParchmentSelect<T extends string | number>({
  label,
  value,
  options,
  onChange,
  variant = 'overlay',
  tabular = false,
}: ParchmentSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const labelId = useId();
  const listId = useId();

  const selectedOption = options.find((opt) => opt.value === value) ?? options[0];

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

  const isOverlay = variant === 'overlay';

  return (
    <div ref={containerRef} className={`relative ${open ? 'z-30' : 'z-10'}`}>
      <div
        id={labelId}
        className={`font-display-book font-bold tracking-[0.04em] text-[#3B2110] ${
          isOverlay
            ? 'mb-[0.35em] whitespace-nowrap text-[clamp(11px,1.32cqw,21px)] leading-tight'
            : 'mb-2 text-[17px]'
        }`}
      >
        {label}
      </div>

      <motion.button
        type="button"
        aria-labelledby={labelId}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        whileTap={{ scale: 0.982 }}
        transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#7D4F27]/45 bg-[#F9E3BA]/55 text-left font-serif-book text-[#351D0E] shadow-[inset_0_1px_0_rgba(255,244,218,0.6)] transition-colors duration-200 hover:border-[#6A3F1B]/70 hover:bg-[#FAE7C4]/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B3E19] ${
          tabular ? 'tabular-nums' : ''
        } ${
          isOverlay
            ? 'px-[0.75em] py-[0.46em] text-[clamp(12px,1.25cqw,18px)]'
            : 'min-h-[46px] px-3.5 py-2.5 text-[16px]'
        }`}
      >
        <span className="truncate">{selectedOption?.label}</span>
        <ChevronDown
          aria-hidden="true"
          className={`shrink-0 text-[#693E1B] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            open ? 'rotate-180' : ''
          } ${isOverlay ? 'h-[1em] w-[1em]' : 'h-4 w-4'}`}
          strokeWidth={1.8}
        />
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.ul
            id={listId}
            role="listbox"
            aria-labelledby={labelId}
            initial={{ opacity: 0, y: -6, scaleY: 0.94 }}
            animate={{ opacity: 1, y: 0, scaleY: 1 }}
            exit={{ opacity: 0, y: -4, scaleY: 0.96 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`parchment-scroll origin-top absolute left-0 right-0 z-50 mt-1 overflow-y-auto rounded-2xl border border-[#754822]/60 bg-[#F7DBAB] py-1 text-[#351D0E] shadow-[0_10px_24px_rgba(32,16,5,0.34)] ${
              tabular ? 'tabular-nums' : ''
            } ${
              isOverlay
                ? 'max-h-[14em] text-[clamp(12px,1.18cqw,17px)]'
                : 'max-h-60 text-[16px]'
            }`}
          >
            {options.map((option) => {
              const isSelected = option.value === value;
              return (
                <li key={String(option.value)} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(option.value);
                      setOpen(false);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 text-left font-serif-book transition-[background-color,transform] duration-150 active:scale-[0.985] focus-visible:bg-[#E7C284] focus-visible:outline-none ${
                      isOverlay ? 'px-[0.75em] py-[0.42em]' : 'min-h-[42px] px-3.5 py-2'
                    } ${
                      isSelected
                        ? 'bg-[#E3B875]/75 font-semibold text-[#2A1407]'
                        : 'text-[#3D2211] hover:bg-[#EECF9A]'
                    }`}
                  >
                    <span className="truncate">{option.label}</span>
                    {isSelected && (
                      <Check
                        aria-hidden="true"
                        className={`shrink-0 text-[#5B3314] ${
                          isOverlay ? 'h-[0.95em] w-[0.95em]' : 'h-4 w-4'
                        }`}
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
