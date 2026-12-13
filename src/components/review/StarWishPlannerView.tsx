import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Caravan,
  Info,
  Lock,
  Package,
  RotateCcw,
  Scale,
  Sparkles,
  X,
} from 'lucide-react';
import { useDatabase } from '../../db/databaseStore';
import { STAR_WISH_TRANSLATIONS } from '../../i18n/starWishTranslations';
import { TRANSLATIONS, type LanguageCode } from '../../i18n/translations';
import { adaptCatalogForOptimizer } from '../../optimizer/catalogAdapter';
import {
  EVENT_PREFS_EVENT,
  MACHINE_SETTINGS_EVENT,
  STAR_WISH_STATE_EVENT,
  loadEventPrefs,
  loadMachineSettings,
  loadStarWishState,
  saveStarWishState,
  type EventPrefs,
  type SavedMachineSettings,
  type StarWishPlannerState,
  type StarWishPriorityMode,
} from '../../optimizer/plannerCache';
import {
  STAR_WISH_TREES,
  resolveLocalizedItemName,
  resolveStarWishCatalog,
  type ResolvedStarWishCard,
  type StarWishTreeId,
} from '../../optimizer/starWishCatalog';
import {
  buildFacilityCapsFromSetup,
  computeStarWishPlanAnalysis,
  localizeFacilityName,
  type StarWishPlanAnalysis,
  type StarWishTreePlan,
} from '../../optimizer/starWishPlanner';
import type { JsProductionPlan } from '../../optimizer/preparedInput';
import { HighlightText, type HighlightTermGroup } from '../HighlightText';
import { ensureBackgroundDecoded } from '../../utils/backgroundAssets';
import { OrnateFleuronBracket, OrnatePageTitleBlock } from './OrnateTitle';

interface StarWishPlannerViewProps {
  language: LanguageCode;
  isDesktop: boolean;
  currentLevel: number;
  desiredLevel: number;
  isActive: boolean;
  recalcNonce?: number;
  motorhomePlanSnapshot?: JsProductionPlan | null;
  embedded?: boolean;
}

interface ImpactTooltipState {
  plan: StarWishTreePlan;
  anchorRect: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
    height: number;
  };
}

const TREE_ARTWORK: Record<StarWishTreeId, string> = {
  bola_de_pelucia: './assets/aistudio/image_01a08620.webp',
  docinho: './assets/aistudio/image_30c0ba48.webp',
  happot: './assets/aistudio/image_be017825.webp',
};

const TREE_ARTWORK_TRANSPARENT: Partial<Record<StarWishTreeId, boolean>> = {
  bola_de_pelucia: true,
  docinho: true,
  happot: true,
};

const TREE_SMALL_ICON: Partial<Record<StarWishTreeId, string>> = {
  bola_de_pelucia: './assets/aistudio/image_9d8c175f.webp',
  docinho: './assets/aistudio/image_29b640f4.webp',
  happot: './assets/aistudio/image_eef1de67.webp',
};

const TREE_SMALL_ICON_TRANSPARENT: Partial<Record<StarWishTreeId, boolean>> = {
  bola_de_pelucia: true,
  docinho: true,
  happot: true,
};

const PRIORITY_MODES: ReadonlyArray<{
  mode: StarWishPriorityMode;
  Icon: typeof Caravan;
}> = [
  { mode: 'prioritize_motorhome', Icon: Caravan },
  { mode: 'balance', Icon: Scale },
  { mode: 'prioritize_event', Icon: Sparkles },
];

function impactTextClass(score: number): string {
  if (score === 0) return 'text-[#1F5422]';
  if (score <= 25) return 'text-[#2E5A1E]';
  if (score <= 55) return 'text-[#8C4F08]';
  return 'text-[#8F1B1A]';
}

function getBusyMachineNames(plan: StarWishTreePlan, lang: LanguageCode): string[] {
  return plan.machineConflicts
    .filter(
      (m) =>
        m.eventLoadSeconds > 0 &&
        (m.conflictSeverity === 'high' || m.conflictSeverity === 'medium'),
    )
    .sort((a, b) => b.estimatedMotorhomeDelayMinutes - a.estimatedMotorhomeDelayMinutes)
    .map((m) => localizeFacilityName(m.facility, lang));
}

/** Hand-crafted botanical holly leaves, crimson berries & golden star for the page crest. */
function HollyStarCrestIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 42" fill="none" aria-hidden="true" className={className}>
      {/* Left holly leaf */}
      <path
        d="M27 25 C21 18, 12 16, 6 20 C10 23, 10 27, 7 30 C13 31, 20 30, 26 26 Z"
        fill="#2A5E29"
        stroke="#143316"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path d="M25 25.5 L11 23" stroke="#80B866" strokeWidth="0.9" strokeLinecap="round" />
      {/* Right holly leaf */}
      <path
        d="M37 25 C43 18, 52 16, 58 20 C54 23, 54 27, 57 30 C51 31, 44 30, 38 26 Z"
        fill="#2A5E29"
        stroke="#143316"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path d="M39 25.5 L53 23" stroke="#80B866" strokeWidth="0.9" strokeLinecap="round" />
      {/* Golden star */}
      <path
        d="M32 4 L35.2 12.6 L44.4 13.1 L37.2 18.8 L39.6 27.6 L32 22.6 L24.4 27.6 L26.8 18.8 L19.6 13.1 L28.8 12.6 Z"
        fill="#E8B23A"
        stroke="#5E350B"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        d="M32 7.8 L34.1 13.5 L40.1 13.9 L35.4 17.6 L36.9 23.3 L32 20.1 L27.1 23.3 L28.6 17.6 L23.9 13.9 L29.9 13.5 Z"
        fill="#FFE9A3"
        opacity="0.55"
      />
      {/* Three winter crimson berries */}
      <circle cx="28.3" cy="28.4" r="3.1" fill="#A61E1E" stroke="#4D0C0C" strokeWidth="1" />
      <circle cx="35.7" cy="28.4" r="3.1" fill="#A61E1E" stroke="#4D0C0C" strokeWidth="1" />
      <circle cx="32" cy="30.8" r="3.3" fill="#C42525" stroke="#4D0C0C" strokeWidth="1" />
      <circle cx="31.1" cy="29.7" r="0.95" fill="#FDE2C8" opacity="0.85" />
    </svg>
  );
}

/** Delicate evergreen holly sprig ornament for festive velvet headers. */
function HollySprigOrnament({ flip = false, className = '' }: { flip?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 42 22"
      fill="none"
      aria-hidden="true"
      className={`${flip ? '-scale-x-100' : ''} ${className}`}
    >
      <path
        d="M11 12 C18 4, 29 3, 39 7 C33 10, 32 13, 35 16 C27 17, 19 16, 12 13 Z"
        fill="#4A8A40"
        stroke="#132B14"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path d="M13 12.2 L33 9.2" stroke="#AED58C" strokeWidth="0.8" strokeLinecap="round" opacity="0.8" />
      <path
        d="M10 13 C15 16, 22 19, 29 19 C24 16, 21 14, 13 12.5 Z"
        fill="#356D2F"
        stroke="#132B14"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <circle cx="7.4" cy="10.4" r="2.5" fill="#C22624" stroke="#4B0D0D" strokeWidth="0.85" />
      <circle cx="10.8" cy="13.8" r="2.4" fill="#9E1B1A" stroke="#4B0D0D" strokeWidth="0.85" />
      <circle cx="6.2" cy="14.4" r="2.2" fill="#D1302D" stroke="#4B0D0D" strokeWidth="0.85" />
      <circle cx="6.7" cy="9.6" r="0.7" fill="#FFE7CF" opacity="0.85" />
    </svg>
  );
}

function ItemThumb({
  iconUrl,
  alt,
  sizeClass = 'h-7 w-7',
}: {
  iconUrl: string | null;
  alt: string;
  sizeClass?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [iconUrl]);

  if (!iconUrl || failed) {
    return (
      <span
        className={`${sizeClass} inline-flex shrink-0 items-center justify-center rounded-md border border-[#9E7030]/45 bg-[#EBD7AC] text-[#6B3E16]`}
      >
        <Package className="h-1/2 w-1/2" aria-hidden="true" />
      </span>
    );
  }

  return (
    <img
      src={iconUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} shrink-0 rounded-md border border-[#A57633]/40 bg-[#FDF5E3] object-contain p-0.5`}
    />
  );
}

function ResilientTreeImage({
  src,
  fallbackSrc,
  alt,
  className,
}: {
  src: string;
  fallbackSrc?: string;
  alt: string;
  className: string;
}) {
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setAttempt(0);
  }, [src, fallbackSrc]);

  const resolvedSrc =
    attempt === 0
      ? src
      : attempt === 1
        ? `${src}${src.includes('?') ? '&' : '?'}v=1`
        : fallbackSrc && attempt === 2
          ? fallbackSrc
          : null;

  if (!resolvedSrc) {
    return (
      <span
        aria-hidden="true"
        className="inline-flex h-full w-full items-center justify-center text-[#8B5A1B]"
      >
        <Sparkles className="h-1/2 w-1/2" />
      </span>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      loading="eager"
      decoding="sync"
      draggable={false}
      onError={() => setAttempt((prev) => prev + 1)}
      className={className}
    />
  );
}

export function StarWishPlannerView({
  language,
  isDesktop,
  currentLevel,
  desiredLevel,
  isActive,
  recalcNonce = 0,
  motorhomePlanSnapshot = null,
  embedded = false,
}: StarWishPlannerViewProps) {
  const db = useDatabase();
  const t = STAR_WISH_TRANSLATIONS[language];
  const ui = t.ui;

  const [starWishState, setStarWishState] = useState<StarWishPlannerState>(() =>
    loadStarWishState(),
  );
  const starWishStateRef = useRef<StarWishPlannerState>(starWishState);
  starWishStateRef.current = starWishState;

  const [machineSettings, setMachineSettings] = useState<SavedMachineSettings | null>(() =>
    loadMachineSettings(),
  );
  const [eventPrefs, setEventPrefs] = useState<EventPrefs>(() => loadEventPrefs());
  const [impactTooltip, setImpactTooltip] = useState<ImpactTooltipState | null>(null);

  useEffect(() => {
    const urls = Array.from(
      new Set([
        ...Object.values(TREE_ARTWORK),
        ...Object.values(TREE_SMALL_ICON).filter((u): u is string => Boolean(u)),
      ]),
    );
    for (const url of urls) {
      void ensureBackgroundDecoded(url);
    }
  }, []);

  const openImpactTooltip = useCallback((el: HTMLElement, plan: StarWishTreePlan) => {
    const rect = el.getBoundingClientRect();
    setImpactTooltip({
      plan,
      anchorRect: {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
      },
    });
  }, []);

  const closeImpactTooltip = useCallback((treeId?: StarWishTreeId) => {
    setImpactTooltip((prev) => {
      if (!prev) return null;
      if (treeId && prev.plan.treeId !== treeId) return prev;
      return null;
    });
  }, []);

  useEffect(() => {
    if (!isActive) {
      setImpactTooltip(null);
      return;
    }
    const latest = loadStarWishState();
    starWishStateRef.current = latest;
    setStarWishState(latest);
    setMachineSettings(loadMachineSettings());
    setEventPrefs(loadEventPrefs());
  }, [isActive]);

  useEffect(() => {
    const onStarWish = (ev: Event) => {
      const detail = (ev as CustomEvent<StarWishPlannerState>).detail;
      if (detail) {
        starWishStateRef.current = detail;
        setStarWishState(detail);
      }
    };
    const onMachine = (ev: Event) => {
      const detail = (ev as CustomEvent<SavedMachineSettings>).detail;
      setMachineSettings(detail ?? loadMachineSettings());
    };
    const onEventPrefs = (ev: Event) => {
      const detail = (ev as CustomEvent<EventPrefs>).detail;
      setEventPrefs(detail ?? loadEventPrefs());
    };
    window.addEventListener(STAR_WISH_STATE_EVENT, onStarWish);
    window.addEventListener(MACHINE_SETTINGS_EVENT, onMachine);
    window.addEventListener(EVENT_PREFS_EVENT, onEventPrefs);
    return () => {
      window.removeEventListener(STAR_WISH_STATE_EVENT, onStarWish);
      window.removeEventListener(MACHINE_SETTINGS_EVENT, onMachine);
      window.removeEventListener(EVENT_PREFS_EVENT, onEventPrefs);
    };
  }, []);

  const updateState = (updater: (prev: StarWishPlannerState) => StarWishPlannerState) => {
    const next = updater(starWishStateRef.current);
    starWishStateRef.current = next;
    setStarWishState(next);
    saveStarWishState(next);
  };

  const catalog = useMemo(
    () =>
      adaptCatalogForOptimizer({
        mode: 'integrated',
        verifiedOnly: false,
        items: db.items,
        recipes: db.recipes,
        facilities: db.facilities,
        events: db.events,
        itemMeta: db.itemMeta,
        recipeMeta: db.recipeMeta,
      }),
    [db.items, db.recipes, db.facilities, db.events, db.itemMeta, db.recipeMeta],
  );

  const facilityCaps = useMemo(
    () => buildFacilityCapsFromSetup(currentLevel, machineSettings?.machineOverrides),
    [currentLevel, machineSettings],
  );

  const resolvedCards = useMemo(
    () =>
      resolveStarWishCatalog({
        dbItems: db.items,
        dbRecipes: db.recipes,
        dbFacilities: db.facilities,
        catalog,
        homeLevel: currentLevel,
        facilityCaps,
        customItemLinks: starWishState.customCardLinks,
        includeProvisionalRecipes: starWishState.includeProvisionalRecipes,
      }),
    [
      db.items,
      db.recipes,
      db.facilities,
      catalog,
      currentLevel,
      facilityCaps,
      starWishState.customCardLinks,
      starWishState.includeProvisionalRecipes,
    ],
  );

  const analysis: StarWishPlanAnalysis = useMemo(() => {
    void recalcNonce;
    return computeStarWishPlanAnalysis({
      cards: resolvedCards,
      state: starWishState,
      homeLevel: currentLevel,
      desiredHomeLevel: desiredLevel,
      facilityCaps,
      eventPrefs,
      dbItems: db.items,
      catalogDisplayNames: catalog.displayNames,
      motorhomePlanSnapshot,
    });
  }, [
    recalcNonce,
    resolvedCards,
    starWishState,
    currentLevel,
    desiredLevel,
    facilityCaps,
    eventPrefs,
    db.items,
    catalog.displayNames,
    motorhomePlanSnapshot,
  ]);

  const itemsById = useMemo(
    () => new Map(db.items.map((item) => [item.id, item])),
    [db.items],
  );
  const [hoveredPriorityMode, setHoveredPriorityMode] = useState<StarWishPriorityMode | null>(null);
  const priorityHoverHints = TRANSLATIONS[language].starWishPriorityOptions;

  const getFullCardName = (card: ResolvedStarWishCard): string => {
    if (!card.linkedItemId) return card.displayName[language];
    return resolveLocalizedItemName(card.linkedItemId, itemsById, catalog.displayNames)[language];
  };

  const recommendedPlan: StarWishTreePlan = analysis.treePlans[analysis.recommendedTreeId];
  const activePlan: StarWishTreePlan = analysis.activeTreePlan;
  const isManualTreeSelected = starWishState.focusedTreeId !== 'auto';
  const isDifferentForcedTree =
    isManualTreeSelected && activePlan.treeId !== analysis.recommendedTreeId;

  const activeBusyMachines = useMemo(
    () => getBusyMachineNames(activePlan, language),
    [activePlan, language],
  );
  const recommendedBusyMachines = useMemo(
    () => getBusyMachineNames(recommendedPlan, language),
    [recommendedPlan, language],
  );

  const comparisonPlans = useMemo(() => {
    return STAR_WISH_TREES.map((tree) => analysis.treePlans[tree.id])
      .filter((p) => p.treeId !== activePlan.treeId)
      .sort((a, b) => {
        if (a.treeId === analysis.recommendedTreeId) return -1;
        if (b.treeId === analysis.recommendedTreeId) return 1;
        return b.compositeScore - a.compositeScore;
      });
  }, [analysis.treePlans, analysis.recommendedTreeId, activePlan.treeId]);

  // Preserve strict official in-game board order (1..10)
  const activeTreeCards = useMemo(() => {
    return resolvedCards
      .filter((c) => c.treeId === activePlan.treeId)
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }, [resolvedCards, activePlan.treeId]);

  const activeRecByCardId = useMemo(
    () => new Map(activePlan.cardRecommendations.map((r) => [r.cardId, r])),
    [activePlan.cardRecommendations],
  );

  const handleSelectTreeChoice = (choice: 'auto' | StarWishTreeId) => {
    updateState((prev) => ({
      ...prev,
      focusedTreeId: choice,
    }));
  };

  const handleInspectTree = (treeId: StarWishTreeId) => {
    updateState((prev) => ({
      ...prev,
      focusedTreeId: treeId === analysis.recommendedTreeId ? 'auto' : treeId,
    }));
  };

  const votingFolioTitle =
    language === 'en' ? 'Voting Items' : 'Itens da Votação';

  return (
    <div
      className={
        embedded
          ? isDesktop
            ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
            : 'flex flex-col'
          : isDesktop
            ? 'flex h-full flex-col overflow-hidden px-[1.65cqw] pt-[0.65cqw] pb-[0.95cqw]'
            : 'flex min-h-full flex-col px-3 py-4 pb-10'
      }
    >
      {/* Ornate Grimoire Page Crest with Winter Holly & Golden Star */}
      {!embedded && (
        <OrnatePageTitleBlock
          icon={
            <HollyStarCrestIcon
              className={isDesktop ? 'h-[1.7cqw] w-[2.7cqw]' : 'h-7 w-11'}
            />
          }
          title={ui.compactTitle}
          subtitle={`${ui.holidayTag} · ${ui.compactSubtitle}`}
          isDesktop={isDesktop}
          sizeVariant="medium"
        />
      )}

      {/* Centered Festive Velvet Forest Ribbon: Priority Modes + Force Tree Selector */}
      <div
        className={
          isDesktop
            ? `relative z-20 mx-auto flex shrink-0 justify-center ${embedded ? 'mt-[0.15cqw]' : 'mt-[0.52cqw]'}`
            : `relative z-20 mx-auto flex w-full max-w-5xl justify-center ${embedded ? 'mt-1' : 'mt-3.5'}`
        }
      >
        <div
          className={
            isDesktop
              ? 'hf-frame-forest inline-flex flex-wrap items-center justify-center gap-[0.45cqw] rounded-[0.88cqw] border-[0.13cqw] px-[0.38cqw] py-[0.3cqw]'
              : 'hf-frame-forest flex w-full flex-col items-stretch justify-center gap-2 rounded-2xl border-2 p-2.5 lg:w-auto lg:flex-row lg:items-center'
          }
        >
          {/* 3-Priority Segmented Control */}
          <div
            role="radiogroup"
            aria-label={t.priorityTitle}
            className={
              isDesktop
                ? 'inline-grid grid-cols-3 gap-[0.26cqw] rounded-[0.58cqw] border border-[#C99A44]/45 bg-[#0C1B0E]/88 p-[0.2cqw] shadow-[inset_0_1px_3px_rgba(0,0,0,0.45)]'
                : 'grid w-full grid-cols-1 gap-1.5 rounded-xl border border-[#C99A44]/45 bg-[#0C1B0E]/88 p-1 sm:grid-cols-3 lg:w-auto'
            }
          >
            {PRIORITY_MODES.map(({ mode, Icon }) => {
              const selected = starWishState.priorityMode === mode;
              const modeCopy = priorityHoverHints[mode];
              const isHovered = hoveredPriorityMode === mode;
              return (
                <div key={mode} className="relative">
                  <motion.button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    whileHover={selected ? undefined : { y: -0.5 }}
                    whileTap={{ scale: 0.97 }}
                    transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                    onMouseEnter={() => setHoveredPriorityMode(mode)}
                    onMouseLeave={() =>
                      setHoveredPriorityMode((prev) => (prev === mode ? null : prev))
                    }
                    onFocus={() => setHoveredPriorityMode(mode)}
                    onBlur={() =>
                      setHoveredPriorityMode((prev) => (prev === mode ? null : prev))
                    }
                    onClick={() =>
                      updateState((prev) => ({
                        ...prev,
                        priorityMode: mode,
                      }))
                    }
                    className={`relative flex w-full cursor-pointer items-center justify-center gap-1.5 font-display-book font-bold whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F5CF6B] ${
                      selected
                        ? 'text-[#FFF7DF]'
                        : 'border border-transparent bg-[#152B19]/65 text-[#E5D4AA] hover:border-[#C99A44]/45 hover:bg-[#1E3B23]/85 hover:text-[#FFF5D4]'
                    } ${
                      isDesktop
                        ? 'rounded-[0.44cqw] px-[0.95cqw] py-[0.34cqw] text-[0.69cqw] tracking-[0.025em]'
                        : 'min-h-[42px] rounded-lg px-3 py-2 text-xs'
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="star-wish-priority-pill"
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        aria-hidden="true"
                        className={`hf-btn-sheen pointer-events-none absolute inset-0 border border-[#F5CF6B]/85 bg-gradient-to-b from-[#A32523] via-[#831A19] to-[#5F1010] shadow-[inset_0_1px_0_rgba(255,235,190,0.38),0_2px_6px_rgba(0,0,0,0.45)] ${
                          isDesktop ? 'rounded-[0.44cqw]' : 'rounded-lg'
                        }`}
                      />
                    )}
                    <Icon
                      className={`relative z-10 shrink-0 ${
                        selected ? 'text-[#FFE28A]' : 'text-[#C9AD70]'
                      } ${isDesktop ? 'h-[0.78cqw] w-[0.78cqw]' : 'h-3.5 w-3.5'}`}
                      aria-hidden="true"
                    />
                    <span className="relative z-10">{ui.shortPriorityLabels[mode]}</span>
                  </motion.button>

                  <AnimatePresence>
                    {isHovered && (
                      <motion.div
                        key={`priority-tip-${mode}`}
                        role="tooltip"
                        initial={{ opacity: 0, y: 4, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 3, scale: 0.97 }}
                        transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                        className="hf-card-parchment pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-[210px] -translate-x-1/2 rounded-xl border border-[#B78234] px-2.5 py-2 text-left text-[#2F1708] shadow-[0_10px_22px_rgba(8,14,8,0.52),inset_0_1px_0_rgba(255,250,235,0.85)]"
                      >
                        <div className="flex items-center gap-1.5">
                          <Icon
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 text-[#3E5C29]"
                          />
                          <span className="font-display-book text-[11px] font-bold text-[#2B1406]">
                            {modeCopy.fullLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 font-serif-book text-[10.5px] leading-[1.32] text-[#4C2A10]">
                          {modeCopy.hint}
                        </p>
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-[5px] left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-r border-b border-[#B78234] bg-[#F7E5C0]"
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>

          {/* Force Specific Tree Override Control */}
          <div
            className={
              isDesktop
                ? 'flex items-center gap-[0.38cqw] border-l border-[#C99A44]/40 pl-[0.45cqw]'
                : 'flex items-center justify-between gap-2 border-t border-[#C99A44]/35 pt-2 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-2.5'
            }
          >
            <label
              htmlFor="star-wish-tree-override"
              className={`inline-flex shrink-0 items-center gap-1 font-display-book font-bold uppercase tracking-wider text-[#F2D588] ${
                isDesktop ? 'text-[0.58cqw]' : 'text-[11px]'
              }`}
            >
              {isManualTreeSelected ? (
                <Lock
                  aria-hidden="true"
                  className={isDesktop ? 'h-[0.68cqw] w-[0.68cqw] text-[#FFE082]' : 'h-3 w-3 text-[#FFE082]'}
                />
              ) : (
                <Sparkles
                  aria-hidden="true"
                  className={isDesktop ? 'h-[0.68cqw] w-[0.68cqw] text-[#D8B665]' : 'h-3 w-3 text-[#D8B665]'}
                />
              )}
              <span>{ui.forceTreeLabel}</span>
            </label>

            <select
              id="star-wish-tree-override"
              aria-label={ui.forceTreeLabel}
              value={starWishState.focusedTreeId}
              onChange={(e) =>
                handleSelectTreeChoice(e.target.value as 'auto' | StarWishTreeId)
              }
              className={`cursor-pointer font-serif-book font-bold transition-colors focus:outline-none focus-visible:outline-2 focus-visible:outline-[#F5CF6B] ${
                isManualTreeSelected
                  ? 'border-[#F5CF6B]/85 bg-[#4B270B] text-[#FFE8A8] shadow-[inset_0_1px_0_rgba(255,235,175,0.2)] hover:bg-[#5E310E]'
                  : 'border-[#C99A44]/55 bg-[#0C1B0E] text-[#F4E6C1] hover:border-[#E8BE54] hover:bg-[#17301B]'
              } ${
                isDesktop
                  ? 'rounded-[0.44cqw] border px-[0.58cqw] py-[0.3cqw] text-[0.65cqw]'
                  : 'min-h-[38px] flex-1 rounded-lg border px-2.5 py-1.5 text-xs lg:flex-initial'
              }`}
            >
              <option value="auto">
                {ui.forceTreeAutoOption} · {recommendedPlan.treeName[language]}
              </option>
              {STAR_WISH_TREES.map((tree) => (
                <option key={tree.id} value={tree.id}>
                  {ui.forceThisTreeAction}: {tree.name[language]}
                  {tree.id === analysis.recommendedTreeId
                    ? ` (★ ${ui.systemRecommendedBadge})`
                    : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Two-Page Illuminated Festive Spread */}
      <div
        className={
          isDesktop
            ? 'mx-auto mt-[0.58cqw] grid min-h-0 w-full max-w-[97%] flex-1 grid-cols-12 items-stretch gap-[0.95cqw]'
            : 'mx-auto mt-4 grid w-full max-w-5xl grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch'
        }
      >
        {/* LEFT FOLIO: Dedicated Recommended / Forced Tree Showcase */}
        <section
          aria-label={isDifferentForcedTree ? ui.forcedTreeBanner : ui.bestTreeBanner}
          className={
            isDesktop
              ? 'hf-frame-forest col-span-5 flex min-h-0 flex-col overflow-hidden rounded-[1.05cqw] border-[0.14cqw] p-[0.38cqw]'
              : 'hf-frame-forest flex flex-col overflow-hidden rounded-2xl border-2 p-2 lg:col-span-5'
          }
        >
          {/* Christmas Pine & Crimson Header Strip */}
          <div
            className={
              isDesktop
                ? 'mb-[0.32cqw] flex shrink-0 items-center justify-between gap-2 rounded-[0.68cqw] border border-[#E0B55A]/55 bg-gradient-to-r from-[#13351D] via-[#1C3F23] to-[#6E1A1A] px-[0.65cqw] py-[0.34cqw]'
                : 'mb-2 flex items-center justify-between gap-2 rounded-xl border border-[#E0B55A]/55 bg-gradient-to-r from-[#13351D] via-[#1C3F23] to-[#6E1A1A] px-3 py-2'
            }
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <HollySprigOrnament
                className={isDesktop ? 'h-[0.95cqw] w-[1.8cqw] shrink-0' : 'h-4 w-7 shrink-0'}
              />
              <h2
                className={
                  isDesktop
                    ? 'hf-hero-title-gold truncate text-[0.92cqw] font-extrabold leading-none tracking-[0.04em]'
                    : 'hf-hero-title-gold truncate text-sm font-extrabold tracking-wide sm:text-base'
                }
              >
                {isDifferentForcedTree ? ui.forcedTreeBanner : ui.bestTreeBanner}
              </h2>
            </div>
          </div>

          {/* Warm Illuminated Parchment Folio Body */}
          <div
            onScroll={() => setImpactTooltip(null)}
            className={
              isDesktop
                ? 'parchment-scroll flex min-h-0 flex-1 flex-col justify-start gap-[0.22cqw] overflow-y-auto rounded-[0.72cqw] border border-[#C69641]/70 bg-gradient-to-b from-[#FCF3DD] via-[#F4DFB4] to-[#EAC98C] px-[1.1cqw] py-[0.42cqw] text-[#2B1406] shadow-[inset_0_1px_0_rgba(255,252,240,0.92)]'
                : 'flex flex-col justify-start gap-3.5 rounded-xl border border-[#C69641]/70 bg-gradient-to-b from-[#FCF3DD] via-[#F4DFB4] to-[#EAC98C] px-4 py-4 text-[#2B1406] shadow-[inset_0_1px_0_rgba(255,252,240,0.92)]'
            }
          >
            {/* Hero Active (Recommended or Forced) Tree Portrait + Clear Explanation */}
            <motion.div
              key={activePlan.treeId}
              initial={{ opacity: 0.01, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center text-center"
            >
              {/* Illuminated Tree Artwork with golden halo and crisp contour glow */}
              <div
                className={
                  isDesktop
                    ? 'relative flex h-[19.5cqw] w-full items-center justify-center'
                    : 'relative flex h-80 w-full items-center justify-center sm:h-96'
                }
              >
                <div
                  aria-hidden="true"
                  className={
                    isDesktop
                      ? 'pointer-events-none absolute h-[17.2cqw] w-[17.2cqw] rounded-full border border-[#C9963B]/45 bg-[radial-gradient(circle,rgba(255,252,235,0.92)_0%,rgba(251,225,152,0.52)_52%,rgba(246,204,110,0)_76%)] shadow-[0_0_28px_rgba(255,232,158,0.65)]'
                      : 'pointer-events-none absolute h-72 w-72 rounded-full border border-[#C9963B]/45 bg-[radial-gradient(circle,rgba(255,252,235,0.92)_0%,rgba(251,225,152,0.52)_52%,rgba(246,204,110,0)_76%)] shadow-[0_0_28px_rgba(255,232,158,0.65)] sm:h-84 sm:w-84'
                  }
                />
                <div className="relative z-10 flex h-full w-full items-center justify-center">
                  <ResilientTreeImage
                    src={TREE_ARTWORK[activePlan.treeId]}
                    fallbackSrc={TREE_SMALL_ICON[activePlan.treeId]}
                    alt={activePlan.treeName[language]}
                    className={`h-full w-full max-w-full object-contain ${
                      TREE_ARTWORK_TRANSPARENT[activePlan.treeId]
                        ? 'hf-tree-hero-glow'
                        : 'mix-blend-multiply'
                    }`}
                  />
                </div>
              </div>

              {/* Ornate Tree Name */}
              <div
                className={
                  isDesktop
                    ? 'mt-[0.1cqw] flex items-center justify-center gap-[0.38cqw]'
                    : 'mt-1 flex items-center justify-center gap-1.5'
                }
              >
                <OrnateFleuronBracket
                  tone="bronze"
                  className={isDesktop ? 'h-[0.82cqw] w-[1.5cqw] shrink-0' : 'h-3.5 w-6 shrink-0'}
                />
                <h3
                  className={
                    isDesktop
                      ? 'hf-hero-title-parchment text-balance text-[1.35cqw] font-black leading-tight tracking-[0.03em]'
                      : 'hf-hero-title-parchment text-balance text-2xl font-black leading-tight tracking-wide'
                  }
                >
                  {activePlan.treeName[language]}
                </h3>
                <OrnateFleuronBracket
                  flip
                  tone="bronze"
                  className={isDesktop ? 'h-[0.82cqw] w-[1.5cqw] shrink-0' : 'h-3.5 w-6 shrink-0'}
                />
              </div>

              {/* Forced-Choice Notice + Instant Reset */}
              {isDifferentForcedTree && (
                <div
                  className={
                    isDesktop
                      ? 'mt-[0.25cqw] flex w-full items-center justify-between gap-[0.4cqw] rounded-[0.5cqw] border border-[#9E5B1E]/60 bg-[#FBE5B2]/90 px-[0.55cqw] py-[0.22cqw] text-left shadow-xs'
                      : 'mt-2 flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[#9E5B1E]/60 bg-[#FBE5B2]/90 px-3 py-2 text-left shadow-xs'
                  }
                >
                  <span
                    className={`inline-flex min-w-0 items-center gap-1 font-serif-book font-semibold text-[#5C2D09] ${
                      isDesktop ? 'text-[0.58cqw]' : 'text-[11px]'
                    }`}
                  >
                    <Lock
                      aria-hidden="true"
                      className={isDesktop ? 'h-[0.65cqw] w-[0.65cqw] shrink-0 text-[#8F430C]' : 'h-3 w-3 shrink-0 text-[#8F430C]'}
                    />
                    <span className="truncate">
                      {ui.forcedTreeNotice(recommendedPlan.treeName[language])}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectTreeChoice('auto')}
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#234C22] bg-gradient-to-b from-[#2E622A] to-[#1B3E19] font-serif-book font-bold text-[#FFF6DC] transition-all hover:brightness-110 ${
                      isDesktop
                        ? 'px-[0.45cqw] py-[0.14cqw] text-[0.55cqw]'
                        : 'px-2.5 py-1 text-[11px]'
                    }`}
                  >
                    <RotateCcw
                      aria-hidden="true"
                      className={isDesktop ? 'h-[0.55cqw] w-[0.55cqw]' : 'h-3 w-3'}
                    />
                    <span>{ui.backToBestShort}</span>
                  </button>
                </div>
              )}

              <p
                className={
                  isDesktop
                    ? 'mt-[0.22cqw] max-w-[35ch] font-serif-book text-[0.68cqw] leading-[1.42] text-[#3B200B]'
                    : 'mt-2 max-w-[38ch] font-serif-book text-[13px] leading-relaxed text-[#3B200B]'
                }
              >
                {isDifferentForcedTree
                  ? ui.runnerUpNote({
                      mode: starWishState.priorityMode,
                      bestName: recommendedPlan.treeName[language],
                      ticketDiff:
                        recommendedPlan.estimatedTicketsEarned -
                        activePlan.estimatedTicketsEarned,
                      impactDiff:
                        activePlan.motorhomeImpactScore -
                        recommendedPlan.motorhomeImpactScore,
                      delayDiff:
                        activePlan.estimatedMotorhomeDelayMinutes -
                        recommendedPlan.estimatedMotorhomeDelayMinutes,
                      impactScore: activePlan.motorhomeImpactScore,
                      tickets: activePlan.estimatedTicketsEarned,
                      busyMachines: activeBusyMachines,
                    })
                  : ui.bestTreeReason({
                      mode: starWishState.priorityMode,
                      tickets: activePlan.estimatedTicketsEarned,
                      impactScore: activePlan.motorhomeImpactScore,
                      delayMin: activePlan.estimatedMotorhomeDelayMinutes,
                      busyMachines: activeBusyMachines,
                    })}
              </p>

              {/* Single Hairline-Divided Metric Row */}
              <dl
                className={
                  isDesktop
                    ? 'mt-[0.3cqw] grid w-full grid-cols-2 divide-x divide-[#9E6F2E]/35 border-y border-[#9E6F2E]/40 py-[0.24cqw]'
                    : 'mt-3.5 grid w-full grid-cols-2 divide-x divide-[#9E6F2E]/35 border-y border-[#9E6F2E]/40 py-2.5'
                }
              >
                <div className="px-2">
                  <dt
                    className={
                      isDesktop
                        ? 'font-serif-book text-[0.58cqw] text-[#653E1B]'
                        : 'font-serif-book text-[11px] text-[#653E1B]'
                    }
                  >
                    {ui.dailyTicketsLabel}
                  </dt>
                  <dd
                    className={
                      isDesktop
                        ? 'font-mono text-[1.02cqw] font-extrabold tabular-nums text-[#1B4A1E]'
                        : 'font-mono text-base font-extrabold tabular-nums text-[#1B4A1E]'
                    }
                  >
                    +{activePlan.estimatedTicketsEarned}
                  </dd>
                </div>
                <div className="px-2">
                  <div
                    role="button"
                    tabIndex={0}
                    onMouseEnter={(e) => openImpactTooltip(e.currentTarget, activePlan)}
                    onMouseLeave={() => closeImpactTooltip(activePlan.treeId)}
                    onFocus={(e) => openImpactTooltip(e.currentTarget, activePlan)}
                    onBlur={() => closeImpactTooltip(activePlan.treeId)}
                    onClick={(e) => {
                      if (!isDesktop) {
                        if (impactTooltip?.plan.treeId === activePlan.treeId) {
                          setImpactTooltip(null);
                        } else {
                          openImpactTooltip(e.currentTarget, activePlan);
                        }
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setImpactTooltip(null);
                    }}
                    className="group/impact inline-flex cursor-help flex-col items-center rounded-lg px-2 py-0.5 transition-colors hover:bg-[#E7CC93]/55 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#234E23]"
                  >
                    <dt
                      className={`inline-flex items-center gap-1 font-serif-book text-[#653E1B] underline decoration-[#8F652D]/45 decoration-dotted underline-offset-2 ${
                        isDesktop ? 'text-[0.58cqw]' : 'text-[11px]'
                      }`}
                    >
                      <span>{ui.metricImpact}</span>
                      <Info
                        className={
                          isDesktop
                            ? 'h-[0.62cqw] w-[0.62cqw] text-[#7B4D1E] opacity-75 transition-opacity group-hover/impact:opacity-100'
                            : 'h-3 w-3 text-[#7B4D1E] opacity-75'
                        }
                        aria-hidden="true"
                      />
                    </dt>
                    <dd
                      className={`${impactTextClass(activePlan.motorhomeImpactScore)} ${
                        isDesktop
                          ? 'font-mono text-[0.95cqw] font-extrabold tabular-nums'
                          : 'font-mono text-sm font-extrabold tabular-nums sm:text-base'
                      }`}
                    >
                      {activePlan.motorhomeImpactScore === 0
                        ? ui.noImpactLabel
                        : `${activePlan.motorhomeImpactScore}%`}
                    </dd>
                  </div>
                </div>
              </dl>
            </motion.div>

            {/* Concise Other Two Trees Comparison (Click to Force or Return to Recommended) */}
            <div className={isDesktop ? 'mt-[0.14cqw]' : 'mt-1'}>
              <div
                className={
                  isDesktop
                    ? 'mb-[0.18cqw] flex items-baseline justify-between gap-2'
                    : 'mb-2 flex items-baseline justify-between gap-2'
                }
              >
                <h4
                  className={
                    isDesktop
                      ? 'font-display-book text-[0.66cqw] font-bold tracking-[0.025em] text-[#5B2219]'
                      : 'font-display-book text-xs font-bold tracking-wide text-[#5B2219]'
                  }
                >
                  {isDifferentForcedTree ? ui.compareTreesHeading : ui.otherTreesHeading}
                </h4>
                <span
                  className={
                    isDesktop
                      ? 'font-serif-book text-[0.54cqw] text-[#6E4723]'
                      : 'font-serif-book text-[10.5px] text-[#6E4723]'
                  }
                >
                  {ui.inspectTreeHint}
                </span>
              </div>

              <div className="divide-y divide-[#A77938]/30">
                {comparisonPlans.map((plan) => {
                  const isPlanRecommended = plan.treeId === analysis.recommendedTreeId;
                  const busyMachines = getBusyMachineNames(plan, language);
                  const ticketDiff =
                    recommendedPlan.estimatedTicketsEarned - plan.estimatedTicketsEarned;
                  const delayDiff =
                    plan.estimatedMotorhomeDelayMinutes -
                    recommendedPlan.estimatedMotorhomeDelayMinutes;
                  const note = isPlanRecommended
                    ? ui.bestTreeReason({
                        mode: starWishState.priorityMode,
                        tickets: plan.estimatedTicketsEarned,
                        impactScore: plan.motorhomeImpactScore,
                        delayMin: plan.estimatedMotorhomeDelayMinutes,
                        busyMachines: recommendedBusyMachines,
                      })
                    : ui.runnerUpNote({
                        mode: starWishState.priorityMode,
                        bestName: recommendedPlan.treeName[language],
                        ticketDiff,
                        impactDiff:
                          plan.motorhomeImpactScore - recommendedPlan.motorhomeImpactScore,
                        delayDiff,
                        impactScore: plan.motorhomeImpactScore,
                        tickets: plan.estimatedTicketsEarned,
                        busyMachines,
                      });

                  const absTicketDiff = Math.abs(ticketDiff);
                  const roundedDelayDiff = Math.round(delayDiff);
                  const highlightGroups: HighlightTermGroup[] = [
                    {
                      className: 'font-bold text-[#8F1B1A]',
                      terms: [
                        'Sem entregas viáveis',
                        'pesa bem mais no Motorhome',
                        'Pesa mais no Motorhome',
                        'Causa mais atrito',
                        'mais atrito',
                        'sem trazer mais tickets',
                        'um pouco mais de tempo',
                        'tempo total maior',
                        'demora mais',
                        `${absTicketDiff} tickets a menos`,
                        `${absTicketDiff} ticket a menos`,
                        `~${roundedDelayDiff} min a mais`,
                        'No feasible votes',
                        'disrupts Motorhome noticeably',
                        'Puts more strain on Motorhome',
                        'Creates more machine overlap',
                        'without extra tickets',
                        'slightly slower',
                        'slightly longer queue',
                        'takes longer',
                        `${absTicketDiff} fewer tickets`,
                        `${absTicketDiff} fewer ticket`,
                        `~${roundedDelayDiff}m extra delay`,
                        'Sin entregas viables',
                        'afecta bastante al Motorhome',
                        'Carga más el Motorhome',
                        'Genera más choque',
                        'sin dar más tickets',
                        'algo más lenta',
                        'tarda más',
                        `${absTicketDiff} tickets menos`,
                        `${absTicketDiff} ticket menos`,
                        `~${roundedDelayDiff} min más`,
                      ],
                    },
                    {
                      className: 'font-bold text-[#1B5E20]',
                      terms: [
                        'Impacto parecido',
                        'mesmo equilíbrio',
                        'Empata em tickets',
                        `${absTicketDiff} tickets a mais`,
                        `${absTicketDiff} ticket a mais`,
                        'Similar impact',
                        'similar trade-off',
                        'Ties',
                        `${absTicketDiff} more tickets`,
                        `${absTicketDiff} more ticket`,
                        'Impacto similar',
                        'esfuerzo similar',
                        'Empata en tickets',
                        `${absTicketDiff} tickets más`,
                        `${absTicketDiff} ticket más`,
                      ],
                    },
                    {
                      className: 'font-bold text-[#472006]',
                      terms: [recommendedPlan.treeName[language], ...busyMachines],
                    },
                  ];

                  return (
                    <motion.button
                      key={plan.treeId}
                      type="button"
                      onClick={() => handleInspectTree(plan.treeId)}
                      whileHover={{ x: 2 }}
                      whileTap={{ scale: 0.985 }}
                      transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                      className={`group flex w-full cursor-pointer items-center gap-2.5 rounded-lg text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#234E23] ${
                        isPlanRecommended
                          ? 'bg-[#E1EACB]/75 hover:bg-[#D5E3B8]/85'
                          : 'hover:bg-[#EFE0BC]/80'
                      } ${isDesktop ? 'px-[0.4cqw] py-[0.3cqw]' : 'px-2 py-2.5'}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`relative flex shrink-0 items-center justify-center transition-transform duration-150 group-hover:scale-105 ${
                          isDesktop ? 'h-[3.5cqw] w-[3.5cqw]' : 'h-16 w-16'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0.5 rounded-full bg-[radial-gradient(circle,rgba(255,250,224,0.85)_0%,rgba(247,212,124,0.32)_58%,rgba(247,212,124,0)_80%)]"
                        />
                        <ResilientTreeImage
                          src={TREE_SMALL_ICON[plan.treeId] ?? TREE_ARTWORK[plan.treeId]}
                          fallbackSrc={TREE_ARTWORK[plan.treeId]}
                          alt=""
                          className={`relative z-10 h-full w-full object-contain ${
                            (TREE_SMALL_ICON[plan.treeId]
                              ? TREE_SMALL_ICON_TRANSPARENT[plan.treeId]
                              : TREE_ARTWORK_TRANSPARENT[plan.treeId])
                              ? 'hf-tree-icon-glow'
                              : 'mix-blend-multiply'
                          }`}
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className={`inline-flex min-w-0 items-center gap-1.5 font-display-book font-bold text-[#2C1507] ${
                              isDesktop ? 'text-[0.71cqw]' : 'text-[13px]'
                            }`}
                          >
                            <span className="truncate">{plan.treeName[language]}</span>
                            {isPlanRecommended ? (
                              <span
                                className={`shrink-0 rounded border border-[#234C22]/55 bg-[#234C22] font-serif-book font-bold text-[#FFF5DC] ${
                                  isDesktop ? 'px-[0.28cqw] py-[0.02cqw] text-[0.5cqw]' : 'px-1.5 py-0.5 text-[10px]'
                                }`}
                              >
                                ★ {ui.systemRecommendedBadge}
                              </span>
                            ) : (
                              <span
                                className={`shrink-0 font-serif-book font-semibold text-[#8A4E16] opacity-80 group-hover:underline group-hover:opacity-100 ${
                                  isDesktop ? 'text-[0.52cqw]' : 'text-[10px]'
                                }`}
                              >
                                {ui.forceThisTreeAction}
                              </span>
                            )}
                          </span>
                          <span
                            className={
                              isDesktop
                                ? 'shrink-0 font-mono text-[0.6cqw] font-bold tabular-nums text-[#5A3617]'
                                : 'shrink-0 font-mono text-[11px] font-bold tabular-nums text-[#5A3617]'
                            }
                          >
                            +{plan.estimatedTicketsEarned}{' '}
                            {plan.estimatedTicketsEarned === 1 ? 'ticket' : 'tickets'} ·{' '}
                            <span
                              onMouseEnter={(e) => {
                                e.stopPropagation();
                                openImpactTooltip(e.currentTarget, plan);
                              }}
                              onMouseLeave={() => closeImpactTooltip(plan.treeId)}
                              className={`${impactTextClass(plan.motorhomeImpactScore)} cursor-help underline decoration-current/40 decoration-dotted underline-offset-2`}
                            >
                              {ui.impactShort(plan.motorhomeImpactScore)}
                            </span>
                          </span>
                        </div>
                        <p
                          className={
                            isDesktop
                              ? 'mt-[0.06cqw] font-serif-book text-[0.6cqw] leading-snug text-[#5B3819]'
                              : 'mt-0.5 font-serif-book text-[11.5px] leading-snug text-[#5B3819]'
                          }
                        >
                          <HighlightText
                            text={note}
                            terms={[]}
                            termStyles={highlightGroups}
                          />
                        </p>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT FOLIO: Reorganized Voting Items Ledger (Official Order 1–10) */}
        <section
          aria-label={votingFolioTitle}
          className={
            isDesktop
              ? 'hf-frame-forest col-span-7 flex min-h-0 flex-col overflow-hidden rounded-[1.05cqw] border-[0.14cqw] p-[0.42cqw]'
              : 'hf-frame-forest flex flex-col overflow-hidden rounded-2xl border-2 p-2.5 lg:col-span-7'
          }
        >
          {/* Matching Christmas Pine & Crimson Header Strip */}
          <div
            className={
              isDesktop
                ? 'mb-[0.36cqw] flex shrink-0 items-center justify-between gap-[0.6cqw] rounded-[0.68cqw] border border-[#E0B55A]/55 bg-gradient-to-r from-[#6E1A1A] via-[#1C3F23] to-[#13351D] px-[0.8cqw] py-[0.42cqw]'
                : 'mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#E0B55A]/55 bg-gradient-to-r from-[#6E1A1A] via-[#1C3F23] to-[#13351D] px-3.5 py-2.5'
            }
          >
            <div className="flex min-w-0 items-center gap-2">
              <HollySprigOrnament
                className={isDesktop ? 'h-[1.05cqw] w-[2cqw] shrink-0' : 'h-4 w-7 shrink-0'}
              />
              <h2
                className={
                  isDesktop
                    ? 'hf-hero-title-gold truncate text-[1.04cqw] font-extrabold leading-none tracking-[0.03em]'
                    : 'hf-hero-title-gold truncate text-base font-extrabold tracking-wide sm:text-lg'
                }
              >
                {votingFolioTitle}
              </h2>
            </div>
          </div>

          {/* Warm Illuminated Parchment Ledger */}
          <div
            className={
              isDesktop
                ? 'parchment-scroll flex min-h-0 flex-1 flex-col gap-[0.55cqw] overflow-y-auto rounded-[0.72cqw] border border-[#C69641]/75 bg-gradient-to-b from-[#FCF3DD] via-[#F6E4BC] to-[#ECCD92] p-[0.85cqw] text-[#2B1406] shadow-[inset_0_1px_0_rgba(255,252,240,0.92)]'
                : 'flex flex-col gap-3 rounded-xl border border-[#C69641]/75 bg-gradient-to-b from-[#FCF3DD] via-[#F6E4BC] to-[#ECCD92] p-3.5 text-[#2B1406] shadow-[inset_0_1px_0_rgba(255,252,240,0.92)]'
            }
          >
            {/* Active Tree Bar */}
            <div
              className={
                isDesktop
                  ? 'flex shrink-0 items-center justify-between gap-[0.8cqw] border-b border-[#AE7E39]/40 pb-[0.45cqw]'
                  : 'flex flex-wrap items-center justify-between gap-2 border-b border-[#AE7E39]/40 pb-2.5'
              }
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={
                      isDesktop
                        ? 'font-display-book text-[0.92cqw] font-extrabold leading-tight text-[#2B1406]'
                        : 'font-display-book text-sm font-extrabold leading-tight text-[#2B1406] sm:text-base'
                    }
                  >
                    {activePlan.treeName[language]}
                  </span>
                  {activePlan.treeId === analysis.recommendedTreeId ? (
                    <span
                      className={
                        isDesktop
                          ? 'font-serif-book text-[0.72cqw] font-bold text-[#225820]'
                          : 'font-serif-book text-xs font-bold text-[#225820]'
                      }
                    >
                      · ★ {ui.systemRecommendedBadge}
                    </span>
                  ) : isDifferentForcedTree ? (
                    <span
                      className={
                        isDesktop
                          ? 'inline-flex items-center gap-1 font-serif-book text-[0.72cqw] font-bold text-[#8F430C]'
                          : 'inline-flex items-center gap-1 font-serif-book text-xs font-bold text-[#8F430C]'
                      }
                    >
                      · <Lock aria-hidden="true" className="h-3 w-3" /> {ui.forcedTreeBanner}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {activePlan.selectionsPlanned === 0 && (
              <div
                className={
                  isDesktop
                    ? 'shrink-0 rounded-[0.5cqw] border border-[#9E5B1E]/55 bg-[#FAE5B5]/85 px-[0.75cqw] py-[0.42cqw] font-serif-book text-[0.72cqw] font-semibold text-[#5C2D09]'
                    : 'rounded-lg border border-[#9E5B1E]/55 bg-[#FAE5B5]/85 px-3 py-2 font-serif-book text-xs font-semibold text-[#5C2D09]'
                }
              >
                {ui.noVotesPlanned}
              </div>
            )}

            {/* Official 1–10 Voting Items 2-Column Grid */}
            <motion.div
              key={`${activePlan.treeId}-${starWishState.priorityMode}`}
              initial={{ opacity: 0.01, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className={
                isDesktop
                  ? 'grid min-h-0 flex-1 grid-cols-2 auto-rows-fr gap-[0.52cqw]'
                  : 'grid grid-cols-1 gap-2.5 sm:grid-cols-2'
              }
            >
              {activeTreeCards.map((card) => {
                const rec = activeRecByCardId.get(card.cardId);
                const picks = rec?.selections ?? 0;
                const picked = picks > 0;
                const fromStock =
                  (rec?.coveredByInventory ?? 0) + (rec?.coveredByPreProduced ?? 0);
                const toCraft = rec?.unitsToProduce ?? 0;
                const fullName = getFullCardName(card);
                const isLocked = !card.isUnlockedAtHomeLevel && !card.obtainableExternally;

                return (
                  <article
                    key={card.cardId}
                    className={`flex items-center justify-between transition-colors duration-150 ${
                      isDesktop
                        ? 'gap-[0.55cqw] rounded-[0.62cqw] border px-[0.68cqw] py-[0.44cqw]'
                        : 'min-h-[74px] gap-3 rounded-xl border px-3 py-2.5'
                    } ${
                      picked
                        ? 'border-[#27602C]/75 bg-gradient-to-br from-[#EAF3D8] via-[#DCEAC1] to-[#CFE1AE] text-[#172C13] shadow-[inset_0_1px_0_rgba(255,255,255,0.72)]'
                        : isLocked
                          ? 'border-[#A77D44]/35 bg-[#EFE0BE]/60 text-[#664628] opacity-80'
                          : 'border-[#B48742]/50 bg-[#FCF5E2]/88 text-[#2D1707] hover:border-[#9E6E30]/75 hover:bg-[#FFF9EB]'
                    }`}
                  >
                    {/* Left: Order #, Larger Item Artwork, Name & Per-Vote Details */}
                    <div
                      className={
                        isDesktop
                          ? 'flex min-w-0 flex-1 items-center gap-[0.55cqw]'
                          : 'flex min-w-0 flex-1 items-center gap-2.5'
                      }
                    >
                      <span
                        className={`shrink-0 font-mono font-bold tabular-nums ${
                          picked ? 'text-[#2C5B26]' : 'text-[#7C532B]'
                        } ${isDesktop ? 'w-[1.15cqw] text-center text-[0.74cqw]' : 'w-5 text-center text-xs'}`}
                      >
                        {card.displayOrder}
                      </span>

                      <ItemThumb
                        iconUrl={card.iconUrl}
                        alt={fullName}
                        sizeClass={isDesktop ? 'h-[2.85cqw] w-[2.85cqw]' : 'h-11 w-11'}
                      />

                      <div className="min-w-0 flex-1">
                        <div
                          className={
                            isDesktop
                              ? 'line-clamp-2 font-serif-book text-[0.84cqw] font-bold leading-[1.2]'
                              : 'line-clamp-2 font-serif-book text-[13.5px] font-bold leading-snug'
                          }
                          title={fullName}
                        >
                          {fullName}
                        </div>

                        <div
                          className={`mt-[0.16cqw] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono tabular-nums ${
                            picked ? 'text-[#31552B]' : 'text-[#6A4420]'
                          } ${isDesktop ? 'text-[0.69cqw]' : 'text-[11.5px]'}`}
                        >
                          <span>{card.quantityPerSelection}×</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-[#834B0E]">
                            +{card.ticketsPerSelection}{' '}
                            {card.ticketsPerSelection === 1 ? 'ticket' : 'tickets'}
                          </span>
                        </div>

                        {picked && (fromStock > 0 || toCraft > 0) && (
                          <div
                            className={`mt-[0.12cqw] truncate font-serif-book font-semibold text-[#2E5528] ${
                              isDesktop ? 'text-[0.66cqw]' : 'text-[11px]'
                            }`}
                          >
                            {fromStock > 0 ? t.treesSection.fromStockTag(fromStock) : ''}
                            {fromStock > 0 && toCraft > 0 ? ' · ' : ''}
                            {toCraft > 0 ? t.treesSection.toCraftTag(toCraft) : ''}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right: Planned Selections & Tickets Earned */}
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      {picked ? (
                        <div className="flex flex-col items-end leading-tight">
                          <span
                            className={
                              isDesktop
                                ? 'text-[1.08cqw] font-extrabold text-[#164518]'
                                : 'text-base font-extrabold text-[#164518]'
                            }
                          >
                            {picks}×
                          </span>
                          <span
                            className={
                              isDesktop
                                ? 'text-[0.72cqw] font-bold text-[#225820]'
                                : 'text-xs font-bold text-[#225820]'
                            }
                          >
                            +{rec?.ticketsEarned ?? 0}
                          </span>
                        </div>
                      ) : isLocked ? (
                        <span
                          title={
                            card.missingFacilities[0]
                              ? t.treesSection.lockedMachineTooltip(
                                  localizeFacilityName(
                                    card.missingFacilities[0].facility,
                                    language,
                                  ),
                                  card.missingFacilities[0].requiredLevel,
                                )
                              : t.treesSection.noCraftUnlocked
                          }
                          className={`inline-flex items-center gap-1 font-serif-book font-bold text-[#8B2723] ${
                            isDesktop ? 'text-[0.66cqw]' : 'text-[11px]'
                          }`}
                        >
                          <Lock
                            className={isDesktop ? 'h-[0.72cqw] w-[0.72cqw]' : 'h-3 w-3'}
                            aria-hidden="true"
                          />
                          <span>
                            {language === 'en' ? 'Lv.' : 'Nv.'}
                            {card.requiredMotorhomeLevel}
                          </span>
                        </span>
                      ) : (
                        <span
                          className={
                            isDesktop
                              ? 'text-[0.85cqw] font-semibold text-[#9E7B52]'
                              : 'text-sm font-semibold text-[#9E7B52]'
                          }
                        >
                          —
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </motion.div>
          </div>
        </section>
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {impactTooltip &&
              (() => {
                const { plan, anchorRect } = impactTooltip;
                const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
                const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
                const tooltipW = Math.min(360, Math.max(250, vw - 24));
                const rawLeft = anchorRect.left + anchorRect.width / 2 - tooltipW / 2;
                const clampedLeft = Math.max(12, Math.min(vw - tooltipW - 12, rawLeft));
                const placeAbove = anchorRect.top > vh * 0.52;
                const positionStyle: CSSProperties = placeAbove
                  ? {
                      left: clampedLeft,
                      bottom: vh - anchorRect.top + 8,
                      width: tooltipW,
                    }
                  : {
                      left: clampedLeft,
                      top: anchorRect.bottom + 8,
                      width: tooltipW,
                    };

                const activeMachines = plan.machineConflicts
                  .filter((m) => m.eventLoadSeconds > 0)
                  .sort(
                    (a, b) =>
                      b.estimatedMotorhomeDelayMinutes - a.estimatedMotorhomeDelayMinutes ||
                      b.combinedUtilizationPct - a.combinedUtilizationPct,
                  );
                const visibleMachines = activeMachines.slice(0, 4);
                const extraMachines = Math.max(0, activeMachines.length - visibleMachines.length);
                const sharedCrops = plan.cropSchedule.filter(
                  (c) => c.sharesPlotsWithMotorhome && c.unitsToGrow > 0,
                );
                const delayRounded = Math.round(plan.estimatedMotorhomeDelayMinutes);

                const introText =
                  plan.motorhomeImpactScore === 0
                    ? language === 'pt-BR'
                      ? 'Esta árvore usa apenas capacidade ociosa e cultivos do evento — não disputa instalações nem atrasa a evolução do Motorhome.'
                      : 'This tree relies only on idle capacity and event crops — it does not slow down your Motorhome.'
                    : language === 'pt-BR'
                      ? 'Mede o quanto produzir os itens desta árvore disputa as mesmas instalações e canteiros necessários para evoluir o Motorhome.'
                      : 'Measures how much crafting this tree competes for the same machines and plots needed by your Motorhome upgrade.';

                const machinesHeading =
                  language === 'pt-BR'
                    ? 'Instalações compartilhadas'
                    : 'Shared machines';

                const sharedCropsHeading =
                  language === 'pt-BR'
                    ? 'Canteiros compartilhados'
                    : 'Shared plots';

                const delaySummary =
                  delayRounded > 0
                    ? language === 'pt-BR'
                      ? `Atraso estimado nas filas do Motorhome: ~${delayRounded} min`
                      : `Estimated Motorhome queue delay: ~${delayRounded} min`
                    : language === 'pt-BR'
                      ? 'Sem atraso estimado nas filas do Motorhome.'
                      : 'No estimated delay in Motorhome queues.';

                return (
                  <motion.div
                    key={`impact-${plan.treeId}`}
                    role="tooltip"
                    style={positionStyle}
                    initial={{ opacity: 0, y: placeAbove ? 6 : -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: placeAbove ? 6 : -6, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className={`hf-card-parchment fixed z-[100] overflow-hidden rounded-2xl border-2 text-[#2F1708] shadow-[0_14px_34px_rgba(8,14,7,0.72),inset_0_0_0_1px_rgba(255,248,225,0.75)] ${
                      isDesktop
                        ? 'pointer-events-none'
                        : 'pointer-events-auto max-h-[75svh] overflow-y-auto'
                    }`}
                  >
                    <div className="hf-frame-forest flex items-center justify-between gap-2 border-b border-[#C9963B]/80 px-3.5 py-2 text-[#FAF0D6]">
                      <div className="min-w-0">
                        <div className="truncate font-display-book text-xs font-bold tracking-wide text-[#FFF6DC]">
                          {ui.metricImpact}
                        </div>
                        <div className="truncate font-serif-book text-[11px] text-[#E3CF9E]">
                          {plan.treeName[language]}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`rounded-lg border border-[#D4A750]/65 bg-[#1B331E] px-2 py-0.5 font-mono text-xs font-extrabold ${
                            plan.motorhomeImpactScore === 0
                              ? 'text-[#9FE283]'
                              : plan.motorhomeImpactScore <= 25
                                ? 'text-[#CBE98F]'
                                : plan.motorhomeImpactScore <= 55
                                  ? 'text-[#F6C86E]'
                                  : 'text-[#F59A8E]'
                          }`}
                        >
                          {plan.motorhomeImpactScore === 0
                            ? ui.noImpactLabel
                            : `${plan.motorhomeImpactScore}%`}
                        </span>
                        {!isDesktop && (
                          <button
                            type="button"
                            onClick={() => setImpactTooltip(null)}
                            aria-label="Close"
                            className="flex min-h-[28px] min-w-[28px] cursor-pointer items-center justify-center rounded-lg border border-[#D4A750]/45 bg-[#243E27] text-[#F5D882]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2 px-3.5 py-2.5 text-xs leading-snug">
                      <p className="font-serif-book text-[#3A1E0A]">{introText}</p>

                      {visibleMachines.length > 0 && (
                        <div className="rounded-xl border border-[#A57633]/40 bg-[#FFF7E2]/75 p-2">
                          <div className="mb-1 font-display-book text-[10.5px] font-bold tracking-wide text-[#5B2219]">
                            {machinesHeading}
                          </div>
                          <div className="space-y-1">
                            {visibleMachines.map((m) => {
                              const sevLabel = t.strategySection.severityLabels[m.conflictSeverity];
                              const sevColor =
                                m.conflictSeverity === 'high'
                                  ? 'text-[#8F1B1A]'
                                  : m.conflictSeverity === 'medium'
                                    ? 'text-[#8C4F08]'
                                    : 'text-[#245920]';
                              return (
                                <div
                                  key={m.facility}
                                  className="flex items-center justify-between gap-2 text-[11px]"
                                >
                                  <span className="truncate font-serif-book font-bold text-[#2B1406]">
                                    {localizeFacilityName(m.facility, language)}
                                  </span>
                                  <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[#5D3918]">
                                    RV {Math.round(m.motorhomeUtilizationPct)}% + Ev.{' '}
                                    {Math.round(m.eventUtilizationPct)}% ·{' '}
                                    <strong className={sevColor}>{sevLabel}</strong>
                                  </span>
                                </div>
                              );
                            })}
                            {extraMachines > 0 && (
                              <div className="pt-0.5 font-serif-book text-[10.5px] text-[#6E4723]">
                                +{extraMachines}{' '}
                                {language === 'pt-BR'
                                  ? extraMachines === 1
                                    ? 'outra instalação'
                                    : 'outras instalações'
                                  : extraMachines === 1
                                    ? 'more machine'
                                    : 'more machines'}
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {sharedCrops.length > 0 && (
                        <div className="rounded-xl border border-[#A57633]/40 bg-[#FFF7E2]/75 px-2.5 py-1.5 text-[11px]">
                          <span className="font-display-book text-[10.5px] font-bold text-[#5B2219]">
                            {sharedCropsHeading}:{' '}
                          </span>
                          <span className="font-serif-book font-semibold text-[#3A1E0A]">
                            {sharedCrops.map((c) => c.displayName[language]).join(', ')}
                          </span>
                        </div>
                      )}

                      <div className="border-t border-[#A77938]/35 pt-1.5 font-serif-book text-[11px] font-bold text-[#4A250A]">
                        {delaySummary}
                      </div>
                    </div>
                  </motion.div>
                );
              })()}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}
