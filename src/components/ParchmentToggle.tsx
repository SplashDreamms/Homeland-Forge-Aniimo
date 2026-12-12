import { Lock } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useId, useState, type ReactNode } from 'react';
import type { EventNoticeParts, LockedNoticeParts } from '../i18n/translations';

interface ParchmentToggleProps {
  label: string;
  helperText: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  lockedNotice?: LockedNoticeParts;
  activeNotice?: EventNoticeParts;
  variant?: 'overlay' | 'mobile';
  children?: ReactNode;
}

function ChristmasTreeIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Top golden star */}
      <path
        d="M12 1.6L13.1 4.1L15.8 4.4L13.7 6.1L14.3 8.8L12 7.3L9.7 8.8L10.3 6.1L8.2 4.4L10.9 4.1L12 1.6Z"
        fill="#E9B83B"
        stroke="#8C5914"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      {/* Upper pine tier */}
      <path
        d="M12 6.6L6.8 12.2H17.2L12 6.6Z"
        fill="#2E6B38"
        stroke="#1C4623"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      {/* Middle pine tier */}
      <path
        d="M12 10.4L5.2 16.2H18.8L12 10.4Z"
        fill="#265B2F"
        stroke="#183D1E"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      {/* Lower pine tier */}
      <path
        d="M12 14.1L4 19.6H20L12 14.1Z"
        fill="#1F4D27"
        stroke="#15351B"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      {/* Wooden trunk */}
      <rect
        x="10.4"
        y="19.5"
        width="3.2"
        height="2.9"
        rx="0.6"
        fill="#7A4822"
        stroke="#4B2910"
        strokeWidth="1"
      />
      {/* Ornaments */}
      <circle cx="10.4" cy="11.2" r="1.05" fill="#D13B2E" />
      <circle cx="13.9" cy="14.2" r="1.05" fill="#F2C64B" />
      <circle cx="9.2" cy="16.9" r="1.05" fill="#F2C64B" />
      <circle cx="15.1" cy="17.6" r="1.05" fill="#D13B2E" />
    </svg>
  );
}

export function ParchmentToggle({
  label,
  helperText,
  checked,
  onChange,
  disabled = false,
  lockedNotice,
  activeNotice,
  variant = 'overlay',
  children,
}: ParchmentToggleProps) {
  const titleId = useId();
  const helperId = useId();
  const tooltipId = useId();
  const [noticeHovered, setNoticeHovered] = useState(false);
  const isOverlay = variant === 'overlay';
  const showHoverNotice = Boolean(activeNotice) && noticeHovered;

  return (
    <div>
      <div
        id={titleId}
        className={`font-display-book font-bold tracking-[0.04em] text-[#3B2110] ${
          isOverlay
            ? 'mb-[0.35em] text-[clamp(12px,1.38cqw,21px)]'
            : 'mb-2 text-[17px]'
        }`}
      >
        {label}
      </div>

      <div
        className="relative"
        onMouseEnter={() => {
          if (activeNotice) setNoticeHovered(true);
        }}
        onMouseLeave={() => setNoticeHovered(false)}
        onFocusCapture={() => {
          if (activeNotice) setNoticeHovered(true);
        }}
        onBlurCapture={() => setNoticeHovered(false)}
      >
        <motion.button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-disabled={disabled}
          disabled={disabled}
          aria-labelledby={titleId}
          aria-describedby={activeNotice && noticeHovered ? `${helperId} ${tooltipId}` : helperId}
          whileTap={disabled ? undefined : { scale: 0.985 }}
          transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
          onClick={() => {
            if (!disabled) onChange(!checked);
          }}
          className={`group flex w-full items-center justify-between gap-3 rounded-xl border text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B3E19] ${
            disabled
              ? 'cursor-not-allowed border-[#7D4F27]/25 bg-[#F2D3A0]/35 opacity-75'
              : 'cursor-pointer border-[#7D4F27]/35 bg-[#F9E3BA]/40 hover:border-[#6A3F1B]/60 hover:bg-[#FAE7C4]/65'
          } ${
            isOverlay
              ? 'px-[0.72em] py-[0.45em] text-[clamp(12px,1.22cqw,18px)]'
              : 'min-h-[46px] px-3.5 py-2.5 text-[16px]'
          }`}
        >
          <span
            id={helperId}
            className={`font-serif-book leading-snug ${
              disabled ? 'text-[#6A4528]' : 'text-[#4B2C17]'
            }`}
          >
            {helperText}
          </span>

          {disabled ? (
            <span
              aria-hidden="true"
              className="inline-flex shrink-0 items-center justify-center rounded-full border border-[#7D4F27]/35 bg-[#DFBD88]/70 p-[0.26em] text-[#6E4523]"
            >
              <Lock
                className={isOverlay ? 'h-[0.95em] w-[0.95em]' : 'h-4 w-4'}
                strokeWidth={2}
              />
            </span>
          ) : (
            <span
              aria-hidden="true"
              className={`relative inline-flex shrink-0 items-center rounded-full border transition-colors duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                checked
                  ? 'border-[#334B22] bg-[#3E5C29]'
                  : 'border-[#7D4F27]/50 bg-[#D7B27C]/75'
              } ${
                isOverlay
                  ? 'h-[1.3em] w-[2.35em] p-[0.14em]'
                  : 'h-6 w-11 p-0.5'
              }`}
            >
              <span
                className={`block rounded-full shadow-[0_1px_2px_rgba(24,12,4,0.45)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  checked
                    ? 'bg-[#F5E5C0] translate-x-[1.02em]'
                    : 'bg-[#5A3519] translate-x-0'
                } ${
                  isOverlay ? 'h-[0.95em] w-[0.95em]' : 'h-[18px] w-[18px]'
                } ${!isOverlay && checked ? '!translate-x-5' : ''}`}
              />
            </span>
          )}
        </motion.button>

        {/* Hover/focus event date tooltip */}
        <AnimatePresence>
          {showHoverNotice && activeNotice && (
            <motion.div
              id={tooltipId}
              role="tooltip"
              initial={{ opacity: 0, y: 4, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 3, scale: 0.97 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className={`pointer-events-none absolute left-0 right-0 bottom-full z-40 mb-1.5 flex items-start gap-[0.48em] rounded-xl border border-[#C9963B]/80 bg-[#142718]/96 font-serif-book text-[#F8EDCF] shadow-[0_10px_24px_rgba(8,14,7,0.55)] backdrop-blur-xs ${
                isOverlay
                  ? 'px-[0.72em] py-[0.48em] text-[clamp(10.5px,0.94cqw,14px)] leading-[1.38]'
                  : 'px-3 py-2 text-xs leading-snug'
              }`}
            >
              <span className="mt-[0.12em] inline-flex shrink-0">
                <ChristmasTreeIcon
                  className={isOverlay ? 'h-[1.3em] w-[1.3em]' : 'h-4 w-4'}
                />
              </span>
              <span>
                {activeNotice.prefix}
                <strong className="font-bold text-[#FFE394]">
                  {activeNotice.eventName}
                </strong>
                {activeNotice.middle}
                <strong className="font-bold text-[#FFE394]">
                  {activeNotice.dateRange}
                </strong>
                {activeNotice.suffix}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {disabled && lockedNotice ? (
          <motion.div
            key="locked-notice"
            initial={{ opacity: 0, y: -5, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={`origin-top flex items-start gap-[0.48em] rounded-xl border border-[#8D5B2C]/30 bg-[#EED09B]/45 font-serif-book text-[#5A3519] ${
              isOverlay
                ? 'mt-[0.55em] px-[0.72em] py-[0.48em] text-[clamp(11px,1.02cqw,16px)] leading-[1.4]'
                : 'mt-2.5 px-3.5 py-2.5 text-[14.5px] leading-relaxed'
            }`}
          >
            <Lock
              aria-hidden="true"
              className={`shrink-0 text-[#764821] ${
                isOverlay
                  ? 'mt-[0.18em] h-[1.05em] w-[1.05em]'
                  : 'mt-0.5 h-4 w-4'
              }`}
              strokeWidth={1.9}
            />
            <span>
              {lockedNotice.prefix}
              <strong className="font-bold text-[#3B1F0E]">
                {lockedNotice.levelRequirement}
              </strong>
              {lockedNotice.suffix}
            </span>
          </motion.div>
        ) : !disabled && checked && children ? (
          <motion.div
            key="active-notice"
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="origin-top"
          >
            {children}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
