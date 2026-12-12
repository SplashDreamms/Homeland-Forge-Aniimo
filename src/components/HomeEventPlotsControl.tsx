import { Caravan, Minus, Plus, Scale, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { TRANSLATIONS, type LanguageCode } from '../i18n/translations';
import {
  ACTIVE_EVENT_ITEM_ICONS,
  EVENT_CROP_YIELD_PER_PLOT,
  MAX_EVENT_PLOTS_PER_CROP,
} from '../optimizer/eventCatalog';
import type { StarWishPriorityMode } from '../optimizer/plannerCache';

interface HomeEventPlotsControlProps {
  language: LanguageCode;
  pinePlots: number;
  gingerPlots: number;
  onChangePinePlots: (next: number) => void;
  onChangeGingerPlots: (next: number) => void;
  starWishPriority: StarWishPriorityMode;
  onChangeStarWishPriority: (next: StarWishPriorityMode) => void;
  variant?: 'overlay' | 'mobile';
}

const PRIORITY_ITEMS: ReadonlyArray<{
  id: StarWishPriorityMode;
  Icon: typeof Caravan;
}> = [
  { id: 'prioritize_motorhome', Icon: Caravan },
  { id: 'balance', Icon: Scale },
  { id: 'prioritize_event', Icon: Sparkles },
];

function clampPlot(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(MAX_EVENT_PLOTS_PER_CROP, Math.round(val)));
}

export function HomeEventPlotsControl({
  language,
  pinePlots,
  gingerPlots,
  onChangePinePlots,
  onChangeGingerPlots,
  starWishPriority,
  onChangeStarWishPriority,
  variant = 'overlay',
}: HomeEventPlotsControlProps) {
  const t = TRANSLATIONS[language];
  const isOverlay = variant === 'overlay';
  const priorityLabelId = useId();
  const priorityTooltipId = useId();
  const btnRefs = useRef<Partial<Record<StarWishPriorityMode, HTMLButtonElement | null>>>({});
  const [hoveredMode, setHoveredMode] = useState<StarWishPriorityMode | null>(null);
  const [tooltipRect, setTooltipRect] = useState<{
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
  } | null>(null);
  const activePriorityCopy = t.starWishPriorityOptions[starWishPriority];

  const syncTooltipRect = useCallback((mode: StarWishPriorityMode | null) => {
    if (!mode) return;
    const el = btnRefs.current[mode];
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setTooltipRect({
      top: rect.top,
      bottom: rect.bottom,
      left: rect.left,
      right: rect.right,
      width: rect.width,
    });
  }, []);

  useEffect(() => {
    if (!hoveredMode) return;
    syncTooltipRect(hoveredMode);
    const onScrollOrResize = () => syncTooltipRect(hoveredMode);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [hoveredMode, syncTooltipRect]);

  const rows = [
    {
      key: 'pine',
      name: t.eventPinePlotsName,
      meta: t.eventPinePlotMeta,
      icon: ACTIVE_EVENT_ITEM_ICONS.ice_pine,
      value: pinePlots,
      onChange: onChangePinePlots,
    },
    {
      key: 'ginger',
      name: t.eventGingerPlotsName,
      meta: t.eventGingerPlotMeta,
      icon: ACTIVE_EVENT_ITEM_ICONS.little_ginger,
      value: gingerPlots,
      onChange: onChangeGingerPlots,
    },
  ];

  const hoveredItem = hoveredMode
    ? PRIORITY_ITEMS.find((p) => p.id === hoveredMode) ?? null
    : null;
  const hoveredCopy = hoveredMode ? t.starWishPriorityOptions[hoveredMode] : null;

  return (
    <div
      className={`rounded-xl border border-[#8D5B2C]/35 bg-[#F9E3BA]/55 text-[#3B2110] shadow-[inset_0_1px_0_rgba(255,244,218,0.45)] ${
        isOverlay
          ? 'mt-[0.38em] px-[0.54em] py-[0.36em]'
          : 'mt-2.5 px-3 py-2.5'
      }`}
    >
      <div
        className={`flex items-baseline justify-between gap-2 ${
          isOverlay ? 'mb-[0.22em]' : 'mb-2'
        }`}
      >
        <span
          className={`font-display-book font-bold tracking-[0.03em] text-[#3B2110] ${
            isOverlay ? 'text-[clamp(10px,0.92cqw,14px)] leading-tight' : 'text-[13.5px]'
          }`}
        >
          {t.eventPlotsLabel}
        </span>
      </div>

      <div className={isOverlay ? 'flex flex-col gap-[0.26em]' : 'flex flex-col gap-2'}>
        {rows.map((row) => {
          const batchYield = row.value * EVENT_CROP_YIELD_PER_PLOT;
          const canDecrement = row.value > 0;
          const canIncrement = row.value < MAX_EVENT_PLOTS_PER_CROP;
          return (
            <div
              key={row.key}
              className={`flex items-center justify-between gap-[0.36em] rounded-lg border border-[#8D5B2C]/28 bg-[#FFF5DF]/70 transition-colors duration-150 hover:border-[#8D5B2C]/55 hover:bg-[#FFF9EB]/95 ${
                isOverlay ? 'px-[0.42em] py-[0.22em]' : 'px-2.5 py-2'
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-[0.36em]">
                <div
                  className={`flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#8D5B2C]/35 bg-[#FCF5E4] ${
                    isOverlay ? 'h-[1.5cqw] w-[1.5cqw] min-h-[18px] min-w-[18px] p-[0.12cqw]' : 'h-8 w-8 p-0.5'
                  }`}
                >
                  <img
                    src={row.icon}
                    alt={row.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div
                    className={`truncate font-serif-book font-bold text-[#32190A] ${
                      isOverlay ? 'text-[clamp(9.5px,0.84cqw,13px)] leading-tight' : 'text-[13px] leading-tight'
                    }`}
                  >
                    {row.name}
                  </div>
                  <div
                    className={`truncate font-serif-book text-[#6A4220] tabular-nums ${
                      isOverlay ? 'text-[clamp(8px,0.68cqw,10.5px)] leading-tight' : 'text-[11.5px] leading-tight'
                    }`}
                  >
                    {row.meta} ·{' '}
                    <motion.strong
                      key={batchYield}
                      initial={{ scale: 0.86, opacity: 0.7 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="inline-block font-bold text-[#3D220D]"
                    >
                      {batchYield}×
                    </motion.strong>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-[0.16em]">
                <motion.button
                  type="button"
                  aria-label={`- ${row.name}`}
                  disabled={!canDecrement}
                  whileHover={canDecrement ? { scale: 1.07 } : undefined}
                  whileTap={canDecrement ? { scale: 0.88 } : undefined}
                  transition={{ duration: 0.12 }}
                  onClick={() => row.onChange(clampPlot(row.value - 1))}
                  className={`flex cursor-pointer items-center justify-center rounded border border-[#7D4F27]/45 bg-[#F6DFB5] text-[#3B2110] transition-colors hover:bg-[#EDD09B] disabled:cursor-not-allowed disabled:opacity-40 ${
                    isOverlay ? 'h-[1.28cqw] w-[1.28cqw] min-h-[17px] min-w-[17px]' : 'h-7 w-7'
                  }`}
                >
                  <Minus className={isOverlay ? 'h-[0.68cqw] w-[0.68cqw] min-h-[9px] min-w-[9px]' : 'h-3.5 w-3.5'} />
                </motion.button>
                <input
                  type="number"
                  min={0}
                  max={MAX_EVENT_PLOTS_PER_CROP}
                  aria-label={row.name}
                  value={row.value}
                  onChange={(e) => row.onChange(clampPlot(Number(e.target.value)))}
                  className={`rounded border border-[#7D4F27]/50 bg-[#FFFDF8] text-center font-mono font-bold tabular-nums text-[#2B1707] transition-colors focus:border-[#3E5C29] focus:outline-none ${
                    isOverlay
                      ? 'h-[1.28cqw] w-[2cqw] min-h-[17px] min-w-[24px] text-[clamp(9.5px,0.82cqw,12.5px)]'
                      : 'h-7 w-10 text-xs'
                  }`}
                />
                <motion.button
                  type="button"
                  aria-label={`+ ${row.name}`}
                  disabled={!canIncrement}
                  whileHover={canIncrement ? { scale: 1.07 } : undefined}
                  whileTap={canIncrement ? { scale: 0.88 } : undefined}
                  transition={{ duration: 0.12 }}
                  onClick={() => row.onChange(clampPlot(row.value + 1))}
                  className={`flex cursor-pointer items-center justify-center rounded border border-[#7D4F27]/45 bg-[#F6DFB5] text-[#3B2110] transition-colors hover:bg-[#EDD09B] disabled:cursor-not-allowed disabled:opacity-40 ${
                    isOverlay ? 'h-[1.28cqw] w-[1.28cqw] min-h-[17px] min-w-[17px]' : 'h-7 w-7'
                  }`}
                >
                  <Plus className={isOverlay ? 'h-[0.68cqw] w-[0.68cqw] min-h-[9px] min-w-[9px]' : 'h-3.5 w-3.5'} />
                </motion.button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Star Wish Priority Choice — Per-Button Hover Tooltip */}
      <div
        className={`border-t border-[#8D5B2C]/28 ${
          isOverlay ? 'mt-[0.34em] pt-[0.3em]' : 'mt-3 pt-2.5'
        }`}
      >
        <div
          className={`flex items-center gap-1.5 ${
            isOverlay ? 'mb-[0.22em]' : 'mb-2'
          }`}
        >
          <span
            id={priorityLabelId}
            className={`font-display-book font-bold tracking-[0.03em] text-[#3B2110] ${
              isOverlay ? 'text-[clamp(9.5px,0.84cqw,13px)] leading-tight' : 'text-[13.5px]'
            }`}
          >
            {t.starWishPriorityQuestion}
          </span>
        </div>

        <div
          role="radiogroup"
          aria-labelledby={priorityLabelId}
          className={`grid grid-cols-3 ${isOverlay ? 'gap-[0.24cqw]' : 'gap-2'}`}
        >
          {PRIORITY_ITEMS.map(({ id, Icon }) => {
            const copy = t.starWishPriorityOptions[id];
            const selected = starWishPriority === id;
            const isHovered = hoveredMode === id;
            return (
              <motion.button
                key={id}
                ref={(el) => {
                  btnRefs.current[id] = el;
                }}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={copy.fullLabel}
                aria-describedby={isHovered ? priorityTooltipId : undefined}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.96 }}
                transition={{ duration: 0.13, ease: [0.16, 1, 0.3, 1] }}
                onMouseEnter={() => {
                  setHoveredMode(id);
                  syncTooltipRect(id);
                }}
                onMouseLeave={() => {
                  setHoveredMode((prev) => (prev === id ? null : prev));
                }}
                onFocus={() => {
                  setHoveredMode(id);
                  syncTooltipRect(id);
                }}
                onBlur={() => {
                  setHoveredMode((prev) => (prev === id ? null : prev));
                }}
                onClick={() => onChangeStarWishPriority(id)}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border text-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#6B3E19] ${
                  selected
                    ? 'border-[#3E5C29] bg-[#E8F0D2]/95 text-[#223611] shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_1px_3px_rgba(42,60,18,0.18)]'
                    : 'border-[#7D4F27]/35 bg-[#FDF1D6]/70 text-[#3F2310] hover:border-[#6A3F1B]/60 hover:bg-[#FFF6E3]'
                } ${isOverlay ? 'gap-[0.12cqw] px-[0.16cqw] py-[0.24cqw]' : 'min-h-[48px] gap-1 px-1.5 py-2'}`}
              >
                <Icon
                  aria-hidden="true"
                  strokeWidth={2}
                  className={`${
                    selected ? 'text-[#2D4B19]' : 'text-[#744821]'
                  } ${isOverlay ? 'h-[0.88cqw] w-[0.88cqw] min-h-[11px] min-w-[11px]' : 'h-3.5 w-3.5'}`}
                />
                <span
                  className={`w-full truncate font-serif-book font-bold leading-tight ${
                    isOverlay ? 'text-[clamp(8.2px,0.68cqw,10.8px)]' : 'text-[11.5px]'
                  }`}
                >
                  {copy.label}
                </span>
              </motion.button>
            );
          })}
        </div>

        {/* Per-Button Floating Micro-Tooltip */}
        {typeof document !== 'undefined' &&
          createPortal(
            <AnimatePresence>
              {hoveredMode &&
                hoveredItem &&
                hoveredCopy &&
                tooltipRect &&
                (() => {
                  const vw = window.innerWidth;
                  const tooltipW = Math.min(204, vw - 24);
                  const anchorCenter = tooltipRect.left + tooltipRect.width / 2;
                  const clampedLeft = Math.max(
                    12,
                    Math.min(vw - tooltipW - 12, anchorCenter - tooltipW / 2),
                  );
                  const arrowLeft = Math.max(
                    14,
                    Math.min(tooltipW - 14, anchorCenter - clampedLeft),
                  );
                  const placeAbove = tooltipRect.top > 92;
                  const posStyle: CSSProperties = placeAbove
                    ? {
                        left: clampedLeft,
                        bottom: window.innerHeight - tooltipRect.top + 8,
                        width: tooltipW,
                      }
                    : {
                        left: clampedLeft,
                        top: tooltipRect.bottom + 8,
                        width: tooltipW,
                      };
                  const HoveredIcon = hoveredItem.Icon;

                  return (
                    <motion.div
                      key={hoveredMode}
                      id={priorityTooltipId}
                      role="tooltip"
                      style={posStyle}
                      initial={{ opacity: 0, y: placeAbove ? 4 : -4, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: placeAbove ? 3 : -3, scale: 0.97 }}
                      transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
                      className="hf-card-parchment pointer-events-none fixed z-[120] rounded-xl border border-[#B78234] px-2.5 py-2 text-left text-[#2F1708] shadow-[0_10px_22px_rgba(12,18,12,0.48),inset_0_1px_0_rgba(255,250,235,0.85)]"
                    >
                      <div className="flex items-center gap-1.5">
                        <HoveredIcon
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-[#3E5C29]"
                        />
                        <span className="font-display-book text-[11px] font-bold text-[#2B1406]">
                          {hoveredCopy.fullLabel}
                        </span>
                      </div>
                      <p className="mt-1 font-serif-book text-[10.5px] leading-[1.35] text-[#4C2A10]">
                        {hoveredCopy.hint}
                      </p>
                      <span
                        aria-hidden="true"
                        style={{ left: arrowLeft }}
                        className={`absolute h-2 w-2 -translate-x-1/2 rotate-45 border-[#B78234] bg-[#F7E5C0] ${
                          placeAbove
                            ? '-bottom-[5px] border-r border-b'
                            : '-top-[5px] border-t border-l'
                        }`}
                      />
                    </motion.div>
                  );
                })()}
            </AnimatePresence>,
            document.body,
          )}

        <motion.p
          key={starWishPriority}
          initial={{ opacity: 0, y: -2 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className={`font-serif-book leading-tight text-[#5E3818] ${
            isOverlay ? 'mt-[0.22em] text-[clamp(7.8px,0.65cqw,10.2px)]' : 'mt-1.5 text-[11.5px]'
          }`}
        >
          {activePriorityCopy.hint}
        </motion.p>
      </div>
    </div>
  );
}
