import { Check, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

export interface FilterSelectOption {
  value: string;
  label: string;
  icon?: ReactNode;
}

interface ParchmentFilterSelectProps {
  value: string;
  options: FilterSelectOption[];
  onChange: (value: string) => void;
  leadingIcon?: ReactNode;
  ariaLabel: string;
  isActive?: boolean;
  className?: string;
}

export function ParchmentFilterSelect({
  value,
  options,
  onChange,
  leadingIcon,
  ariaLabel,
  isActive = false,
  className = '',
}: ParchmentFilterSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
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

  return (
    <div ref={containerRef} className={`relative ${open ? 'z-50' : 'z-10'} ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex h-[34px] w-full cursor-pointer items-center justify-between gap-1.5 rounded-xl border px-2 text-left font-serif-book text-[11.5px] font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C9963B] ${
          isActive
            ? 'border-[#F1C154] bg-gradient-to-b from-[#25492A] via-[#18331B] to-[#102212] text-[#FBF2DC] ring-1 ring-[#F1C154]/65 shadow-[0_4px_12px_rgba(10,20,10,0.34)] hover:brightness-110'
            : 'border-[#B2813A]/75 bg-gradient-to-b from-[#FFF9E8] via-[#F7E4BA] to-[#ECC989] text-[#2B1406] shadow-[inset_0_1px_0_rgba(255,253,245,0.88),0_1px_3px_rgba(48,25,6,0.14)] hover:border-[#214725] hover:from-[#FFFDF5] hover:to-[#F3D8A0]'
        }`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {leadingIcon && (
            <span
              aria-hidden="true"
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                isActive
                  ? 'border-[#D9BD83]/60 bg-[#0E1E10] text-[#F1C154]'
                  : 'border-[#A77632]/55 bg-gradient-to-b from-[#FAF0D6] to-[#E6C585] text-[#6B421D] shadow-[inset_0_1px_0_rgba(255,253,245,0.8)]'
              }`}
            >
              {leadingIcon}
            </span>
          )}
          <span className="truncate whitespace-nowrap">{selectedOption?.label}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            open ? 'rotate-180' : ''
          } ${isActive ? 'text-[#F1C154]' : 'text-[#754719]'}`}
          strokeWidth={2}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -5, scaleY: 0.95 }}
            animate={{ opacity: 1, y: 0, scaleY: 1 }}
            exit={{ opacity: 0, y: -4, scaleY: 0.96 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="hf-frame-forest absolute left-0 right-0 z-50 mt-1.5 min-w-[205px] origin-top rounded-2xl border-2 p-1 shadow-[0_16px_34px_rgba(8,14,7,0.52)]"
          >
            <ul
              id={listId}
              role="listbox"
              aria-label={ariaLabel}
              className="parchment-scroll hf-table-parchment max-h-60 overflow-y-auto rounded-xl border p-1 text-[#2B1406]"
            >
              {options.map((option) => {
                const isSelected = option.value === value;
                return (
                  <li key={option.value} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(option.value);
                        setOpen(false);
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left font-serif-book text-[11.5px] transition-colors duration-100 ${
                        isSelected
                          ? 'border-[#F1C154]/55 bg-gradient-to-b from-[#25492A] to-[#142917] font-bold text-[#FBF2DC] shadow-xs'
                          : 'border-transparent font-medium text-[#2B1406] hover:bg-[#E4BD79]/65'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {option.icon && (
                          <span className="flex shrink-0 items-center justify-center">
                            {option.icon}
                          </span>
                        )}
                        <span className="truncate whitespace-nowrap">{option.label}</span>
                      </span>
                      {isSelected && (
                        <Check
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-[#F1C154]"
                          strokeWidth={2.4}
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
