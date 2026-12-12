import type { ReactNode } from 'react';
import { motion } from 'motion/react';

/**
 * Hand-crafted botanical-baroque scrollwork SVG flanking main titles and crests.
 * Designed specifically for the Homeland Forge open-book grimoire aesthetic.
 */
export function OrnateScrollwork({
  flip = false,
  tone = 'bronze',
  className = '',
}: {
  flip?: boolean;
  tone?: 'bronze' | 'gold';
  className?: string;
}) {
  const strokeMain = tone === 'gold' ? '#F3D278' : '#8D5817';
  const strokeHighlight = tone === 'gold' ? '#FFF1BA' : '#C89238';
  const fillAccent = tone === 'gold' ? '#FFE699' : '#B87A24';

  return (
    <svg
      viewBox="0 0 112 28"
      fill="none"
      aria-hidden="true"
      className={`${flip ? '-scale-x-100' : ''} ${className}`}
    >
      {/* Main calligraphic scroll curve */}
      <path
        d="M2 14 C16 14 24 6 38 6 C47 6 52 11 49 16 C46 21 38 20 38 15 C38 11 43 10 46 12"
        stroke={strokeMain}
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M14 14 C28 14 38 22 58 22 C69 22 76 17 73 12 C70 8 63 9 64 13.5 C65 17 70 17 72 15"
        stroke={strokeHighlight}
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      {/* Upper leaf & delicate tendril */}
      <path
        d="M54 12 C62 4 78 3 92 9 C84 13 74 13 67 11"
        stroke={strokeMain}
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M78 14 C89 14 98 14 109 14"
        stroke={strokeHighlight}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Central diamond fleuron & pearl accents */}
      <path
        d="M5 14 L9.5 10.5 L14 14 L9.5 17.5 Z"
        fill={fillAccent}
        stroke={strokeMain}
        strokeWidth="0.9"
      />
      <circle cx="22" cy="14" r="1.6" fill={fillAccent} />
      <path
        d="M95 14 L99 11 L103 14 L99 17 Z"
        fill={fillAccent}
      />
      <circle cx="107.5" cy="14" r="1.35" fill={strokeMain} />
    </svg>
  );
}

/**
 * Compact flanking filigree bracket for Hero H1 titles and section dividers.
 */
export function OrnateFleuronBracket({
  flip = false,
  tone = 'bronze',
  className = '',
}: {
  flip?: boolean;
  tone?: 'bronze' | 'gold';
  className?: string;
}) {
  const strokeColor = tone === 'gold' ? '#F3D278' : '#8C5615';
  const accentColor = tone === 'gold' ? '#FFF1BA' : '#C98F34';

  return (
    <svg
      viewBox="0 0 44 24"
      fill="none"
      aria-hidden="true"
      className={`${flip ? '-scale-x-100' : ''} ${className}`}
    >
      <path
        d="M42 12 C33 12 28 4 19 4 C13 4 10 8 12 12 C14 15.5 19 15 19 11.5"
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M42 12 C33 12 28 20 19 20 C13 20 10 16 12 12"
        stroke={accentColor}
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d="M3 12 L8 8.2 L13 12 L8 15.8 Z"
        fill={accentColor}
        stroke={strokeColor}
        strokeWidth="0.95"
      />
      <circle cx="31" cy="12" r="1.5" fill={accentColor} />
    </svg>
  );
}

/**
 * Unified ornamental header crest + H1 + subtitle block shared across planner views.
 */
export function OrnatePageTitleBlock({
  icon,
  title,
  subtitle,
  isDesktop,
  sizeVariant = 'hero',
  maxWidthDesktop = 'max-w-[76%]',
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  isDesktop: boolean;
  sizeVariant?: 'hero' | 'medium' | 'wide';
  maxWidthDesktop?: string;
}) {
  const titleSizeDesktop =
    sizeVariant === 'wide'
      ? 'text-[1.96cqw]'
      : sizeVariant === 'medium'
        ? 'text-[2.22cqw]'
        : 'text-[2.45cqw]';
  const titleSizeMobile =
    sizeVariant === 'wide'
      ? 'text-2xl sm:text-[1.72rem]'
      : sizeVariant === 'medium'
        ? 'text-2xl sm:text-3xl'
        : 'text-[1.7rem] sm:text-3xl';
  const tone: 'bronze' | 'gold' = 'bronze';

  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className={
        isDesktop
          ? `relative z-10 mx-auto mt-[0.15cqw] flex ${maxWidthDesktop} flex-col items-center text-center`
          : 'relative z-10 mx-auto mt-0.5 flex max-w-3xl flex-col items-center text-center'
      }
    >
      {/* Top Ornamental Medallion Crest flanked by detailed Baroque Scrollwork */}
      <div
        className={
          isDesktop
            ? 'mb-[0.18cqw] flex items-center justify-center gap-[0.45cqw]'
            : 'mb-1.5 flex items-center justify-center gap-2'
        }
      >
        <OrnateScrollwork
          flip
          tone={tone}
          className={
            isDesktop
              ? 'h-[1.35cqw] w-[5.2cqw] transition-transform duration-300 hover:scale-x-[-1.05] hover:scale-y-105'
              : 'hidden h-5 w-18 sm:block'
          }
        />
        <motion.div
          whileHover={{ scale: 1.07 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className={
            isDesktop
              ? 'relative flex h-[2.35cqw] w-[3.75cqw] items-center justify-center rounded-full border-[0.18cqw] border-[#9B661E] bg-gradient-to-b from-[#FFF9E6] via-[#F4D68F] to-[#CE983E] shadow-[inset_0_1px_0_rgba(255,253,245,0.95),0_3px_8px_rgba(45,22,6,0.36)] transition-shadow duration-200 hover:shadow-[inset_0_1px_0_rgba(255,253,245,0.95),0_0_14px_rgba(232,190,84,0.55)]'
              : 'relative flex h-9 w-14 items-center justify-center rounded-full border-2 border-[#9B661E] bg-gradient-to-b from-[#FFF9E6] via-[#F4D68F] to-[#CE983E] shadow-[inset_0_1px_0_rgba(255,253,245,0.95),0_3px_8px_rgba(45,22,6,0.3)]'
          }
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[2px] rounded-full border border-[#FFF5D4]/80"
          />
          {icon}
        </motion.div>
        <OrnateScrollwork
          tone={tone}
          className={
            isDesktop
              ? 'h-[1.35cqw] w-[5.2cqw] transition-transform duration-300 hover:scale-105'
              : 'hidden h-5 w-18 sm:block'
          }
        />
      </div>

      {/* Main Hero H1 flanked by Gilded Fleuron Brackets */}
      <div
        className={
          isDesktop
            ? 'flex max-w-full items-center justify-center gap-[0.55cqw]'
            : 'flex max-w-full items-center justify-center gap-2'
        }
      >
        <OrnateFleuronBracket
          tone={tone}
          className={isDesktop ? 'h-[1.25cqw] w-[2.3cqw] shrink-0' : 'hidden h-4 w-8 shrink-0 sm:block'}
        />
        <h1
          className={
            isDesktop
              ? `hf-hero-title-parchment ${titleSizeDesktop} font-black tracking-[0.06em] leading-[1.08]`
              : `hf-hero-title-parchment ${titleSizeMobile} font-black tracking-[0.055em] leading-tight`
          }
        >
          {title}
        </h1>
        <OrnateFleuronBracket
          flip
          tone={tone}
          className={isDesktop ? 'h-[1.25cqw] w-[2.3cqw] shrink-0' : 'hidden h-4 w-8 shrink-0 sm:block'}
        />
      </div>

      {/* Subtitle with Engraved Tapered Bronze Rules */}
      <div
        className={
          isDesktop
            ? 'mt-[0.22cqw] flex items-center justify-center gap-[0.55cqw]'
            : 'mt-1.5 flex items-center justify-center gap-2'
        }
      >
        <span
          aria-hidden="true"
          className={
            isDesktop
              ? 'h-[1.5px] w-[3.4cqw] rounded-full bg-gradient-to-r from-transparent via-[#A46E24]/70 to-[#C89238]'
              : 'hidden h-[1.5px] w-7 rounded-full bg-gradient-to-r from-transparent via-[#A46E24]/70 to-[#C89238] sm:block'
          }
        />
        <span
          aria-hidden="true"
          className={
            isDesktop
              ? 'h-[0.28cqw] w-[0.28cqw] rotate-45 bg-[#B87D28]'
              : 'hidden h-1.5 w-1.5 rotate-45 bg-[#B87D28] sm:block'
          }
        />
        <p
          className={
            isDesktop
              ? 'font-serif-book text-[0.76cqw] font-semibold leading-snug text-[#4B2912]'
              : 'font-serif-book text-xs font-semibold leading-snug text-[#4B2912] sm:text-[13px]'
          }
        >
          {subtitle}
        </p>
        <span
          aria-hidden="true"
          className={
            isDesktop
              ? 'h-[0.28cqw] w-[0.28cqw] rotate-45 bg-[#B87D28]'
              : 'hidden h-1.5 w-1.5 rotate-45 bg-[#B87D28] sm:block'
          }
        />
        <span
          aria-hidden="true"
          className={
            isDesktop
              ? 'h-[1.5px] w-[3.4cqw] rounded-full bg-gradient-to-l from-transparent via-[#A46E24]/70 to-[#C89238]'
              : 'hidden h-[1.5px] w-7 rounded-full bg-gradient-to-l from-transparent via-[#A46E24]/70 to-[#C89238] sm:block'
          }
        />
      </div>
    </motion.div>
  );
}
