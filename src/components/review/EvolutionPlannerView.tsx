import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Caravan,
  Compass,
  Info,
  Layers,
  Minus,
  Pickaxe,
  Plus,
  RotateCcw,
  Sprout,
  Target,
  Trees,
  X,
} from 'lucide-react';
import farmlandsPanoramaImg from '../../assets/images/farmlands_panorama_1796478021594.webp';
import minesPanoramaImg from '../../assets/images/mines_panorama_1796487939693.webp';
import woodlandsPanoramaImg from '../../assets/images/woodlands_panorama_1796478022939.webp';
import { useDatabase } from '../../db/databaseStore';

const WOOD_BLOCK_ICON_URL =
  '/assets/icons/ic_e00d4f2225844b.webp';
const MINERAL_SAND_ICON_URL =
  '/assets/icons/ic_efc89095e8259f.webp';
const HOME_COIN_ICON_URL =
  '/assets/icons/ic_14a56687de37e8.webp';
import {
  EVOLUTION_ITEM_PT_NAMES,
  EVOLUTION_TRANSLATIONS,
} from '../../i18n/evolutionTranslations';
import { MACHINE_PLANNER_TRANSLATIONS } from '../../i18n/machinePlannerTranslations';
import { REVIEW_TRANSLATIONS } from '../../i18n/reviewTranslations';
import type { LanguageCode, ObjectiveId } from '../../i18n/translations';
import {
  adaptCatalogForOptimizer,
  DEFAULT_ITEM_IMAGE_URLS,
} from '../../optimizer/catalogAdapter';
import {
  aggregateLevelUpRequirements,
  applyStockToEvolutionRequirements,
  buildEvolutionStageInput,
  buildFullChainBreakdown,
  clampEvolutionLevels,
  getDefaultFacilityCountAtLevel,
  summarizeEvolutionPlans,
  type EvolutionChoiceExplanation,
  type EvolutionStageResult,
} from '../../optimizer/evolutionPlanner';
import { EVENT_MIN_HOME_LEVEL } from '../../optimizer/eventCatalog';
import { MAX_HOME_LEVEL } from '../../optimizer/facilityConfig';
import {
  FOOD_ENERGY_ICON_URL,
  MAX_FOOD_ENERGY_CRAFT_UNITS,
  selectBestFoodEnergyRecipe,
} from '../../optimizer/foodEnergyPlanner';
import type { MachineOverrideMap } from '../../optimizer/machinePlanner';
import { baseItemName } from '../../optimizer/models';
import {
  DEFAULT_PROFIT_GOAL_COINS,
  EVENT_PREFS_EVENT,
  FOOD_ENERGY_PREFS_EVENT,
  FORCED_ITEM_PREFS_EVENT,
  HOME_CRAFT_PREFS_EVENT,
  MACHINE_SETTINGS_EVENT,
  PURCHASED_RECIPES,
  PURCHASED_RECIPES_EVENT,
  STAR_WISH_STATE_EVENT,
  buildEvolutionPlanSignature,
  computeCatalogFingerprint,
  getCachedEvolutionPlan,
  getEventPlotLimits,
  getExcludedSpecialRecipeIds,
  getFoodEnergyKey,
  getForcedItemIds,
  getForcedItemIdsSignature,
  getHomeCraftPrefsSignature,
  getOwnedStockSignature,
  getPurchasedSignature,
  loadEventPrefs,
  loadEvolutionSettings,
  loadFoodEnergyPrefs,
  loadForcedItemPrefs,
  loadHomeCraftPrefs,
  loadMachineSettings,
  loadPurchasedRecipes,
  loadStarWishState,
  mergeForcedItemIds,
  ownedStockToArray,
  saveEvolutionSettings,
  saveFoodEnergyPrefs,
  savePurchasedRecipes,
  setCachedEvolutionPlan,
  type EventPrefs,
  type FoodEnergyPrefs,
  type ForcedItemPrefs,
  type HomeCraftPrefs,
  type PurchasedRecipesMap,
  type SavedMachineSettings,
  type StarWishPlannerState,
} from '../../optimizer/plannerCache';
import { solveSpeculativeStages } from '../../optimizer/preSolvePlanners';
import { resolveAutoStarWishRequiredItems } from '../../optimizer/starWishPlanner';
import type { MaterialOriginTarget } from './DatabaseReviewWorkspace';
import { HighlightText } from '../HighlightText';
import { OrnateFleuronBracket, OrnatePageTitleBlock } from './OrnateTitle';
import { PlannerCalculatingOverlay } from './PlannerCalculatingOverlay';
import { PurchasedRecipesModal } from './PurchasedRecipesModal';

const EVOLUTION_ITEM_ICON_URLS: Record<string, string> = {
  ...DEFAULT_ITEM_IMAGE_URLS,
  wood_block: WOOD_BLOCK_ICON_URL,
  mineral_sand: MINERAL_SAND_ICON_URL,
};

interface EvolutionPlannerViewProps {
  language: LanguageCode;
  objective?: ObjectiveId;
  onBackToHome?: () => void;
  isDesktop: boolean;
  backLabel?: string;
  initialCurrentLevel?: number;
  currentLevel?: number;
  desiredLevel?: number;
  isActive?: boolean;
  focusOrigin?: MaterialOriginTarget | null;
  recalcNonce?: number;
  onSolvingChange?: (solving: boolean) => void;
}

interface HoveredRowTooltipState {
  kind: 'farmland' | 'woodland' | 'mine';
  rowKey: string;
  displayName: string;
  plots: number;
  imgUrl?: string;
  explanation: EvolutionChoiceExplanation;
  anchorRect: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
    height: number;
  };
}

interface HoveredReqCardState {
  kind: 'wood' | 'stone';
  anchorRect: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
    height: number;
  };
}

function HourglassBotanicalIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 110 92" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="hgWood" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#6D4019" />
          <stop offset="50%" stopColor="#A96E34" />
          <stop offset="100%" stopColor="#5C3413" />
        </linearGradient>
        <linearGradient id="hgGold" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F8DE86" />
          <stop offset="55%" stopColor="#C9922A" />
          <stop offset="100%" stopColor="#7C5313" />
        </linearGradient>
        <linearGradient id="hgSand" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FCD86B" />
          <stop offset="100%" stopColor="#D78E1C" />
        </linearGradient>
      </defs>
      {/* Left & Right Leaf Sprigs */}
      <g>
        <path d="M28 74 C16 64 11 50 14 38 C22 47 28 60 32 72 Z" fill="#4E8326" stroke="#284610" strokeWidth="1.5" />
        <path d="M24 76 C9 72 4 62 4 50 C14 55 21 65 26 75 Z" fill="#6AA536" stroke="#284610" strokeWidth="1.5" />
        <path d="M35 76 C26 60 26 42 30 30 C35 42 38 58 38 74 Z" fill="#7CB942" stroke="#284610" strokeWidth="1.4" />
        <path d="M82 74 C94 64 99 50 96 38 C88 47 82 60 78 72 Z" fill="#4E8326" stroke="#284610" strokeWidth="1.5" />
        <path d="M86 76 C101 72 106 62 106 50 C96 55 89 65 84 75 Z" fill="#6AA536" stroke="#284610" strokeWidth="1.5" />
        <path d="M75 76 C84 60 84 42 80 30 C75 42 72 58 72 74 Z" fill="#7CB942" stroke="#284610" strokeWidth="1.4" />
      </g>
      {/* Wooden Frame Pillars */}
      <rect x="36" y="14" width="4" height="62" rx="1.5" fill="url(#hgGold)" stroke="#3F250D" strokeWidth="1.1" />
      <rect x="70" y="14" width="4" height="62" rx="1.5" fill="url(#hgGold)" stroke="#3F250D" strokeWidth="1.1" />
      {/* Glass Bulbs */}
      <path
        d="M42 18 H68 C68 31 58 41 55 45 C58 49 68 59 68 72 H42 C42 59 52 49 55 45 C52 41 42 31 42 18 Z"
        fill="#E5F4F8"
        fillOpacity="0.68"
        stroke="#4B341D"
        strokeWidth="1.6"
      />
      {/* Top & Bottom Sand */}
      <path d="M46 27 H64 C63 34 57 40 55 43 C53 40 47 34 46 27 Z" fill="url(#hgSand)" />
      <path d="M55 46 L55 62" stroke="#F4C144" strokeWidth="1.8" strokeDasharray="2 1.5" />
      <path d="M44 71 C45 62 50 58 55 58 C60 58 65 62 66 71 Z" fill="url(#hgSand)" />
      {/* Glass Highlights */}
      <path d="M45 22 C45 27 48 33 51 37" fill="none" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M45 68 C45 63 48 57 51 53" fill="none" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1.5" strokeLinecap="round" />
      {/* Top & Bottom Caps */}
      <rect x="30" y="8" width="50" height="7" rx="2.5" fill="url(#hgWood)" stroke="#361E0B" strokeWidth="1.5" />
      <rect x="33" y="14" width="44" height="3" rx="1" fill="url(#hgGold)" stroke="#361E0B" strokeWidth="1" />
      <rect x="30" y="75" width="50" height="7" rx="2.5" fill="url(#hgWood)" stroke="#361E0B" strokeWidth="1.5" />
      <rect x="33" y="73" width="44" height="3" rx="1" fill="url(#hgGold)" stroke="#361E0B" strokeWidth="1" />
    </svg>
  );
}

function WoodCraftedBadgeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 68" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="wbPlankTop" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#DEB16E" />
          <stop offset="100%" stopColor="#B87A38" />
        </linearGradient>
        <linearGradient id="wbPlankSide" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#9A5E25" />
          <stop offset="100%" stopColor="#6D3D13" />
        </linearGradient>
      </defs>
      {/* Bottom beam */}
      <polygon points="8,44 52,32 72,40 28,54" fill="url(#wbPlankTop)" stroke="#49270D" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="8,44 28,54 28,62 8,52" fill="#7D491B" stroke="#49270D" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="28,54 72,40 72,48 28,62" fill="url(#wbPlankSide)" stroke="#49270D" strokeWidth="1.6" strokeLinejoin="round" />
      {/* Middle beam */}
      <polygon points="10,30 54,18 70,25 26,38" fill="url(#wbPlankTop)" stroke="#49270D" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="10,30 26,38 26,45 10,37" fill="#8A5220" stroke="#49270D" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="26,38 70,25 70,32 26,45" fill="url(#wbPlankSide)" stroke="#49270D" strokeWidth="1.6" strokeLinejoin="round" />
      {/* Top beam */}
      <polygon points="16,17 50,8 64,14 30,24" fill="#E8BE7D" stroke="#49270D" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="16,17 30,24 30,30 16,23" fill="#9A5F27" stroke="#49270D" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="30,24 64,14 64,20 30,30" fill="url(#wbPlankSide)" stroke="#49270D" strokeWidth="1.6" strokeLinejoin="round" />
      {/* Brass strap */}
      <polygon points="34,22 40,20 40,56 34,58" fill="#DFB24D" fillOpacity="0.88" stroke="#49270D" strokeWidth="1.2" />
    </svg>
  );
}

function StoneCraftedBadgeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 68" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="stTop" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#CED6E0" />
          <stop offset="100%" stopColor="#8E98A6" />
        </linearGradient>
        <linearGradient id="stSide" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#6E7785" />
          <stop offset="100%" stopColor="#4A525E" />
        </linearGradient>
      </defs>
      {/* Back ore brick */}
      <polygon points="22,16 54,10 68,18 36,25" fill="url(#stTop)" stroke="#2F353E" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="22,16 36,25 36,36 22,27" fill="#7B8492" stroke="#2F353E" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="36,25 68,18 68,29 36,36" fill="url(#stSide)" stroke="#2F353E" strokeWidth="1.6" strokeLinejoin="round" />
      {/* Front refined plate / brick */}
      <polygon points="10,32 48,23 66,33 28,43" fill="url(#stTop)" stroke="#2F353E" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="10,32 28,43 28,57 10,46" fill="#7D8796" stroke="#2F353E" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="28,43 66,33 66,47 28,57" fill="url(#stSide)" stroke="#2F353E" strokeWidth="1.6" strokeLinejoin="round" />
      {/* Subtle mineral glint */}
      <polygon points="36,30 41,28 45,31 40,33" fill="#F2D06B" stroke="#6B5015" strokeWidth="0.9" />
    </svg>
  );
}

function formatNumberLocale(value: number, language: LanguageCode): string {
  const locale = language === 'pt-BR' ? 'pt-BR' : 'en-US';
  return Math.round(value).toLocaleString(locale);
}

function formatDurationDisplay(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0 s';
  const totalSec = Math.round(seconds);
  if (totalSec < 60) return `${totalSec} s`;
  if (totalSec < 3600) {
    const mins = Math.floor(totalSec / 60);
    const rem = totalSec % 60;
    return rem > 0 ? `${mins} min ${rem} s` : `${mins} min`;
  }
  if (totalSec < 86400) {
    const hours = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    return mins > 0 ? `${hours} h ${mins} m` : `${hours} h`;
  }
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
}

function formatCompactCoins(value: number, language: LanguageCode): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  const locale = language === 'pt-BR' ? 'pt-BR' : 'en-US';
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toLocaleString(locale, { maximumFractionDigits: 1 })}M`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000).toLocaleString(locale)}k`;
  }
  return Math.round(value).toLocaleString(locale);
}

const PROFIT_GOAL_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: '100K', value: 100_000 },
  { label: '500K', value: 500_000 },
  { label: '1M', value: 1_000_000 },
  { label: '5M', value: 5_000_000 },
];

function formatCycleDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  if (s < 3600) {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return rem > 0 ? `${m}m ${rem}s` : `${m} min`;
  }
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return m > 0 ? `${h}h ${m}m` : `${h} h`;
}

function resolveEvolutionItemName(
  itemId: string,
  language: LanguageCode,
  displayNames: Record<string, string>,
  ptCatalogNames: Record<string, string>,
): string {
  const base = baseItemName(itemId);
  if (language === 'pt-BR') {
    if (ptCatalogNames[itemId]) return ptCatalogNames[itemId];
    if (EVOLUTION_ITEM_PT_NAMES[itemId]) return EVOLUTION_ITEM_PT_NAMES[itemId];
    if (EVOLUTION_ITEM_PT_NAMES[base]) {
      return itemId.startsWith('quick_')
        ? `${EVOLUTION_ITEM_PT_NAMES[base]} (Rápido)`
        : EVOLUTION_ITEM_PT_NAMES[base];
    }
  }
  if (displayNames[itemId]) return displayNames[itemId];
  if (displayNames[base] && itemId.startsWith('quick_')) {
    return `Quick ${displayNames[base]}`;
  }
  return itemId
    .split('_')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

export function EvolutionPlannerView({
  language,
  objective = 'upgrade_motorhome',
  isDesktop,
  initialCurrentLevel,
  currentLevel: currentLevelProp,
  desiredLevel: desiredLevelProp,
  isActive = true,
  focusOrigin = null,
  recalcNonce = 0,
  onSolvingChange,
}: EvolutionPlannerViewProps) {
  const db = useDatabase();
  const t = EVOLUTION_TRANSLATIONS[language];
  const isProfitMode = objective === 'accumulate_money';

  const [initialSaved] = useState(() => loadEvolutionSettings());

  const resolvedInitialFrom = (() => {
    const maxFrom = isProfitMode ? MAX_HOME_LEVEL : MAX_HOME_LEVEL - 1;
    if (typeof initialCurrentLevel === 'number' && Number.isFinite(initialCurrentLevel)) {
      return Math.max(1, Math.min(maxFrom, Math.round(initialCurrentLevel)));
    }
    if (initialSaved && Number.isFinite(initialSaved.currentLevel)) {
      return Math.max(1, Math.min(maxFrom, Math.round(initialSaved.currentLevel)));
    }
    return 10;
  })();

  const resolvedInitialTo = (() => {
    if (isProfitMode) {
      return resolvedInitialFrom + 1;
    }
    if (
      initialSaved &&
      Number.isFinite(initialSaved.desiredLevel) &&
      (typeof initialCurrentLevel !== 'number' || initialSaved.currentLevel === resolvedInitialFrom)
    ) {
      return Math.max(resolvedInitialFrom + 1, Math.min(MAX_HOME_LEVEL, Math.round(initialSaved.desiredLevel)));
    }
    return Math.min(MAX_HOME_LEVEL, resolvedInitialFrom + 1);
  })();

  const keepSavedOverrides =
    Boolean(initialSaved) &&
    (typeof initialCurrentLevel !== 'number' || initialSaved?.currentLevel === resolvedInitialFrom);

  const [localCurrentLevel] = useState<number>(resolvedInitialFrom);
  const [localDesiredLevel] = useState<number>(resolvedInitialTo);
  const currentLevel =
    typeof currentLevelProp === 'number' && Number.isFinite(currentLevelProp)
      ? currentLevelProp
      : localCurrentLevel;
  const desiredLevel =
    typeof desiredLevelProp === 'number' && Number.isFinite(desiredLevelProp)
      ? desiredLevelProp
      : localDesiredLevel;
  const [farmlandOverride, setFarmlandOverride] = useState<number | null>(
    keepSavedOverrides ? (initialSaved?.farmlandOverride ?? null) : null,
  );
  const [woodlandOverride, setWoodlandOverride] = useState<number | null>(
    keepSavedOverrides ? (initialSaved?.woodlandOverride ?? null) : null,
  );
  const [mineOverride, setMineOverride] = useState<number | null>(
    keepSavedOverrides ? (initialSaved?.mineOverride ?? null) : null,
  );
  const [ownedStock, setOwnedStock] = useState<Record<string, number>>(
    () => initialSaved?.ownedStock ?? {},
  );
  const [profitGoalCoins, setProfitGoalCoins] = useState<number>(
    () => initialSaved?.profitGoalCoins ?? DEFAULT_PROFIT_GOAL_COINS,
  );
  const [goalInputText, setGoalInputText] = useState<string>(
    () => String(initialSaved?.profitGoalCoins ?? DEFAULT_PROFIT_GOAL_COINS),
  );

  const [isSolving, setIsSolving] = useState<boolean>(false);
  const [solveProgress, setSolveProgress] = useState<{
    idx: number;
    total: number;
    from: number;
    to: number;
  } | null>(null);
  const [solveError, setSolveError] = useState<string | null>(null);
  const [hoveredRow, setHoveredRow] = useState<HoveredRowTooltipState | null>(null);
  const [openReqCard, setOpenReqCard] = useState<HoveredReqCardState | null>(null);
  const reqCardPopoverRef = useRef<HTMLDivElement | null>(null);
  const woodReqCardRef = useRef<HTMLDivElement | null>(null);
  const stoneReqCardRef = useRef<HTMLDivElement | null>(null);
  const [purchasedRecipes, setPurchasedRecipes] = useState<PurchasedRecipesMap>(() =>
    loadPurchasedRecipes(),
  );
  const [homeCraftPrefs, setHomeCraftPrefs] = useState<HomeCraftPrefs>(() =>
    loadHomeCraftPrefs(),
  );
  const [forcedItemPrefs, setForcedItemPrefs] = useState<ForcedItemPrefs>(() =>
    loadForcedItemPrefs(),
  );
  const [eventPrefs, setEventPrefs] = useState<EventPrefs>(() => loadEventPrefs());
  const [foodEnergyPrefs, setFoodEnergyPrefs] = useState<FoodEnergyPrefs>(() =>
    loadFoodEnergyPrefs(),
  );
  const [starWishState, setStarWishState] = useState<StarWishPlannerState>(() =>
    loadStarWishState(),
  );
  const [machineOverrides, setMachineOverrides] = useState<MachineOverrideMap>(
    () => loadMachineSettings()?.machineOverrides ?? {},
  );

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<PurchasedRecipesMap>).detail;
      setPurchasedRecipes(detail ? { ...detail } : loadPurchasedRecipes());
    };
    const onCraft = (ev: Event) => {
      const detail = (ev as CustomEvent<HomeCraftPrefs>).detail;
      setHomeCraftPrefs(detail ?? loadHomeCraftPrefs());
    };
    const onForced = (ev: Event) => {
      const detail = (ev as CustomEvent<ForcedItemPrefs>).detail;
      setForcedItemPrefs(detail ?? loadForcedItemPrefs());
    };
    const onEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<EventPrefs>).detail;
      setEventPrefs(detail ?? loadEventPrefs());
    };
    const onFoodEnergy = (ev: Event) => {
      const detail = (ev as CustomEvent<FoodEnergyPrefs>).detail;
      setFoodEnergyPrefs(detail ?? loadFoodEnergyPrefs());
    };
    const onStarWish = (ev: Event) => {
      const detail = (ev as CustomEvent<StarWishPlannerState>).detail;
      setStarWishState(detail ?? loadStarWishState());
    };
    const onMachine = (ev: Event) => {
      const detail = (ev as CustomEvent<SavedMachineSettings>).detail;
      setMachineOverrides((detail ?? loadMachineSettings())?.machineOverrides ?? {});
    };
    window.addEventListener(PURCHASED_RECIPES_EVENT, handler);
    window.addEventListener(HOME_CRAFT_PREFS_EVENT, onCraft);
    window.addEventListener(FORCED_ITEM_PREFS_EVENT, onForced);
    window.addEventListener(EVENT_PREFS_EVENT, onEvent);
    window.addEventListener(FOOD_ENERGY_PREFS_EVENT, onFoodEnergy);
    window.addEventListener(STAR_WISH_STATE_EVENT, onStarWish);
    window.addEventListener(MACHINE_SETTINGS_EVENT, onMachine);
    return () => {
      window.removeEventListener(PURCHASED_RECIPES_EVENT, handler);
      window.removeEventListener(HOME_CRAFT_PREFS_EVENT, onCraft);
      window.removeEventListener(FORCED_ITEM_PREFS_EVENT, onForced);
      window.removeEventListener(EVENT_PREFS_EVENT, onEvent);
      window.removeEventListener(FOOD_ENERGY_PREFS_EVENT, onFoodEnergy);
      window.removeEventListener(STAR_WISH_STATE_EVENT, onStarWish);
      window.removeEventListener(MACHINE_SETTINGS_EVENT, onMachine);
    };
  }, []);

  useEffect(() => {
    if (!openReqCard) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (reqCardPopoverRef.current?.contains(target)) return;
      if (woodReqCardRef.current?.contains(target)) return;
      if (stoneReqCardRef.current?.contains(target)) return;
      setOpenReqCard(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenReqCard(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openReqCard]);

  const solveGenRef = useRef(0);
  const woodlandPanelRef = useRef<HTMLDivElement | null>(null);
  const minePanelRef = useRef<HTMLDivElement | null>(null);
  const farmlandPanelRef = useRef<HTMLDivElement | null>(null);
  const [highlightedOrigin, setHighlightedOrigin] = useState<MaterialOriginTarget | null>(null);

  useEffect(() => {
    if (!isActive || !focusOrigin || focusOrigin.kind !== 'evolution') return;
    setHighlightedOrigin(focusOrigin);
    const raf = window.requestAnimationFrame(() => {
      const targetPanel =
        focusOrigin.facility === 'Woodland'
          ? woodlandPanelRef.current
          : focusOrigin.facility === 'Mine'
            ? minePanelRef.current
            : farmlandPanelRef.current;
      targetPanel?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    const timer = window.setTimeout(() => {
      setHighlightedOrigin((prev) => (prev?.nonce === focusOrigin.nonce ? null : prev));
    }, 3800);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [isActive, focusOrigin]);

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

  const catalogFingerprint = useMemo(
    () => (db.loading ? 'loading' : computeCatalogFingerprint(catalog)),
    [db.loading, catalog],
  );

  const ptCatalogNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of db.items) {
      const pt = item.name?.['pt-BR']?.trim();
      if (pt) {
        map[item.id] =
          item.id === 'flower_bread' && pt === 'Pão Floral' ? 'Pão de Flor' : pt;
      }
    }
    return map;
  }, [db.items]);

  const { fromLevel, toLevel } = useMemo(
    () => clampEvolutionLevels(currentLevel, desiredLevel, objective),
    [currentLevel, desiredLevel, objective],
  );

  const defaultFarmlands = useMemo(
    () => getDefaultFacilityCountAtLevel('Farmland', fromLevel),
    [fromLevel],
  );
  const defaultWoodlands = useMemo(
    () => getDefaultFacilityCountAtLevel('Woodland', fromLevel),
    [fromLevel],
  );
  const defaultMines = useMemo(
    () => getDefaultFacilityCountAtLevel('Mine', fromLevel),
    [fromLevel],
  );

  const displayedFarmlands =
    farmlandOverride !== null
      ? Math.max(0, Math.min(defaultFarmlands, farmlandOverride))
      : defaultFarmlands;
  const displayedWoodlands =
    woodlandOverride !== null
      ? Math.max(0, Math.min(defaultWoodlands, woodlandOverride))
      : defaultWoodlands;
  const displayedMines =
    mineOverride !== null
      ? Math.max(0, Math.min(defaultMines, mineOverride))
      : defaultMines;

  const excludedRecipes = useMemo(
    () => getExcludedSpecialRecipeIds(purchasedRecipes),
    [purchasedRecipes],
  );
  const purchasedSig = useMemo(
    () => getPurchasedSignature(purchasedRecipes),
    [purchasedRecipes],
  );
  const homeCraftSig = useMemo(
    () => getHomeCraftPrefsSignature(homeCraftPrefs),
    [homeCraftPrefs],
  );
  const autoStarWishIds = useMemo(() => {
    if (db.loading) return [];
    return resolveAutoStarWishRequiredItems({
      homeLevel: fromLevel,
      desiredHomeLevel: isProfitMode ? fromLevel : toLevel,
      catalog,
      dbItems: db.items,
      dbRecipes: db.recipes,
      dbFacilities: db.facilities,
      eventPrefs,
      starWishState,
      machineOverrides,
    });
  }, [
    db.loading,
    fromLevel,
    isProfitMode,
    toLevel,
    catalog,
    db.items,
    db.recipes,
    db.facilities,
    eventPrefs,
    starWishState,
    machineOverrides,
  ]);
  const forcedItemIds = useMemo(
    () => mergeForcedItemIds(getForcedItemIds(forcedItemPrefs), autoStarWishIds),
    [forcedItemPrefs, autoStarWishIds],
  );
  const forcedItemSig = useMemo(
    () => getForcedItemIdsSignature(forcedItemIds),
    [forcedItemIds],
  );
  const seasonEnabled =
    eventPrefs.enabled &&
    (isProfitMode ? fromLevel >= EVENT_MIN_HOME_LEVEL : toLevel > EVENT_MIN_HOME_LEVEL);
  const seasonCurrencyPerDay = eventPrefs.dailyBudget;
  const seasonPlotLimits = useMemo(() => getEventPlotLimits(eventPrefs), [eventPrefs]);
  const foodEnergySelection = useMemo(() => {
    if (db.loading || !foodEnergyPrefs.enabled) return null;
    return selectBestFoodEnergyRecipe({
      homeLevel: fromLevel,
      seasonEnabled: eventPrefs.enabled && fromLevel >= EVENT_MIN_HOME_LEVEL,
      seasonPlotLimits,
      excludedRecipes,
      catalog,
      dbItems: db.items,
      dbRecipes: db.recipes,
    });
  }, [
    db.loading,
    db.items,
    db.recipes,
    foodEnergyPrefs.enabled,
    fromLevel,
    eventPrefs.enabled,
    seasonPlotLimits,
    excludedRecipes,
    catalog,
  ]);
  const foodEnergyKey = useMemo(
    () => getFoodEnergyKey(foodEnergyPrefs, foodEnergySelection?.itemId ?? null),
    [foodEnergyPrefs, foodEnergySelection],
  );
  const ownedStockSig = useMemo(
    () => (isProfitMode ? '0' : getOwnedStockSignature(ownedStock)),
    [isProfitMode, ownedStock],
  );
  const initialStockList = useMemo(
    () => (isProfitMode ? [] : ownedStockToArray(ownedStock)),
    [isProfitMode, ownedStock],
  );

  const updateOwnedStock = useCallback((itemId: string, rawVal: number) => {
    const qty =
      Number.isFinite(rawVal) && rawVal > 0 ? Math.min(999_999_999, Math.round(rawVal)) : 0;
    setOwnedStock((prev) => {
      const next = { ...prev };
      if (qty > 0) {
        next[itemId] = qty;
      } else {
        delete next[itemId];
      }
      return next;
    });
  }, []);

  const planSignature = useMemo(
    () =>
      buildEvolutionPlanSignature({
        objective,
        fromLevel,
        toLevel,
        farmlandCountOverride: farmlandOverride !== null ? displayedFarmlands : null,
        woodlandCountOverride: woodlandOverride !== null ? displayedWoodlands : null,
        mineCountOverride: mineOverride !== null ? displayedMines : null,
        seasonEnabled,
        seasonCurrencyPerDay,
        seasonPlotLimits,
        purchasedSignature: purchasedSig,
        homeCraftSignature: homeCraftSig,
        forcedItemSignature: forcedItemSig,
        foodEnergyKey,
        ownedStockSignature: ownedStockSig,
        catalogFingerprint,
      }),
    [
      objective,
      fromLevel,
      toLevel,
      farmlandOverride,
      woodlandOverride,
      mineOverride,
      displayedFarmlands,
      displayedWoodlands,
      displayedMines,
      seasonEnabled,
      seasonCurrencyPerDay,
      seasonPlotLimits,
      purchasedSig,
      homeCraftSig,
      forcedItemSig,
      foodEnergyKey,
      ownedStockSig,
      catalogFingerprint,
    ],
  );

  const initialCachedStages = !db.loading ? getCachedEvolutionPlan(planSignature) : null;
  const [stageResults, setStageResults] = useState<EvolutionStageResult[]>(
    () => initialCachedStages ?? [],
  );
  const solvedSignatureRef = useRef<string | null>(initialCachedStages ? planSignature : null);

  useEffect(() => {
    saveEvolutionSettings({
      currentLevel: fromLevel,
      desiredLevel: isProfitMode ? (initialSaved?.desiredLevel ?? Math.min(MAX_HOME_LEVEL, fromLevel + 1)) : toLevel,
      farmlandOverride,
      woodlandOverride,
      mineOverride,
      ownedStock,
      profitGoalCoins,
    });
  }, [
    fromLevel,
    isProfitMode,
    initialSaved?.desiredLevel,
    toLevel,
    farmlandOverride,
    woodlandOverride,
    mineOverride,
    ownedStock,
    profitGoalCoins,
  ]);

  useEffect(() => {
    if (!isActive) {
      setHoveredRow(null);
      setOpenReqCard(null);
    }
  }, [isActive]);

  const requirements = useMemo(
    () => aggregateLevelUpRequirements(fromLevel, toLevel),
    [fromLevel, toLevel],
  );
  const reqsWithStock = useMemo(
    () => applyStockToEvolutionRequirements(requirements, ownedStock),
    [requirements, ownedStock],
  );
  const woodChainStages = useMemo(
    () => buildFullChainBreakdown('wood', requirements, ownedStock),
    [requirements, ownedStock],
  );
  const stoneChainStages = useMemo(
    () => buildFullChainBreakdown('stone', requirements, ownedStock),
    [requirements, ownedStock],
  );

  const runEvolutionCalculation = useCallback(
    async (force = false) => {
      if (db.loading) return;

      if (!force) {
        const cached = getCachedEvolutionPlan(planSignature);
        if (cached) {
          solvedSignatureRef.current = planSignature;
          setSolveError(null);
          setStageResults(cached);
          return;
        }
      }

      const gen = ++solveGenRef.current;
      setIsSolving(true);
      setSolveError(null);
      const totalStages = toLevel - fromLevel;

      try {
        setSolveProgress({ idx: 0, total: totalStages, from: fromLevel, to: fromLevel + 1 });

        const collected = await solveSpeculativeStages({
          fromLevel,
          toLevel,
          initialStock: initialStockList,
          buildInput: (lvl, stock) =>
            buildEvolutionStageInput({
              objective,
              atLevel: lvl,
              targetNextLevel: lvl + 1,
              stock,
              farmlandCountOverride: farmlandOverride !== null ? displayedFarmlands : null,
              woodlandCountOverride: woodlandOverride !== null ? displayedWoodlands : null,
              mineCountOverride: mineOverride !== null ? displayedMines : null,
              seasonEnabled,
              seasonCurrencyPerDay,
              seasonPlotLimits,
              exclude: excludedRecipes,
              homeCraftPrefs,
              forcedItemIds,
              extraRequiredItems:
                lvl === fromLevel && foodEnergySelection
                  ? [[foodEnergySelection.itemId, MAX_FOOD_ENERGY_CRAFT_UNITS]]
                  : null,
            })?.planInput ?? null,
          overrides: {
            baseItems: catalog.baseItems,
            seasonItems: catalog.seasonItems,
            unverifiedList: catalog.unverifiedList,
          },
          onProgress: ({ completed, total, fromLevel: fl, toLevel: tl }) => {
            if (solveGenRef.current !== gen) return;
            setSolveProgress({ idx: completed, total, from: fl, to: tl });
          },
          isCancelled: () => solveGenRef.current !== gen,
        });

        if (solveGenRef.current !== gen) return;
        solvedSignatureRef.current = planSignature;
        setCachedEvolutionPlan(planSignature, collected);
        setStageResults(collected);
      } catch (err) {
        if (solveGenRef.current !== gen) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.toLowerCase().includes('superseded') && !msg.toLowerCase().includes('cancelled')) {
          setSolveError(msg);
        }
      } finally {
        if (solveGenRef.current === gen) {
          setIsSolving(false);
          setSolveProgress(null);
        }
      }
    },
    [
      db.loading,
      planSignature,
      objective,
      fromLevel,
      toLevel,
      initialStockList,
      farmlandOverride,
      woodlandOverride,
      mineOverride,
      displayedFarmlands,
      displayedWoodlands,
      displayedMines,
      seasonEnabled,
      seasonCurrencyPerDay,
      seasonPlotLimits,
      excludedRecipes,
      homeCraftPrefs,
      forcedItemIds,
      foodEnergySelection,
      catalog,
    ],
  );

  useEffect(() => {
    if (!isActive || db.loading) return;
    if (solvedSignatureRef.current === planSignature) return;

    const cached = getCachedEvolutionPlan(planSignature);
    if (cached) {
      solvedSignatureRef.current = planSignature;
      setSolveError(null);
      setStageResults(cached);
      return;
    }

    const timer = window.setTimeout(() => {
      void runEvolutionCalculation(false);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [isActive, db.loading, planSignature, runEvolutionCalculation]);

  useEffect(() => {
    onSolvingChange?.(isSolving);
  }, [isSolving, onSolvingChange]);

  const lastRecalcNonceRef = useRef<number>(recalcNonce);
  useEffect(() => {
    if (recalcNonce > 0 && recalcNonce !== lastRecalcNonceRef.current) {
      lastRecalcNonceRef.current = recalcNonce;
      void runEvolutionCalculation(true);
    }
  }, [recalcNonce, runEvolutionCalculation]);

  const prevFromLevelRef = useRef<number>(fromLevel);
  useEffect(() => {
    if (prevFromLevelRef.current !== fromLevel) {
      prevFromLevelRef.current = fromLevel;
      setFarmlandOverride(null);
      setWoodlandOverride(null);
      setMineOverride(null);
    }
  }, [fromLevel]);

  const rawSummary = useMemo(
    () =>
      summarizeEvolutionPlans({
        stages: stageResults,
        catalog,
        farmlandCountAtStart: displayedFarmlands,
        woodlandCountAtStart: displayedWoodlands,
        mineCountAtStart: displayedMines,
      }),
    [stageResults, catalog, displayedFarmlands, displayedWoodlands, displayedMines],
  );

  const effectiveGoalCoins = Math.max(1000, profitGoalCoins);
  const goalEtaSeconds =
    isProfitMode && rawSummary.totalCoinsPerSecond > 0
      ? Math.max(1, effectiveGoalCoins / rawSummary.totalCoinsPerSecond)
      : isProfitMode
        ? 86400
        : 0;

  const summary = useMemo(
    () =>
      isProfitMode
        ? summarizeEvolutionPlans({
            stages: stageResults,
            catalog,
            farmlandCountAtStart: displayedFarmlands,
            woodlandCountAtStart: displayedWoodlands,
            mineCountAtStart: displayedMines,
            horizonSeconds: goalEtaSeconds,
          })
        : rawSummary,
    [
      isProfitMode,
      rawSummary,
      stageResults,
      catalog,
      displayedFarmlands,
      displayedWoodlands,
      displayedMines,
      goalEtaSeconds,
    ],
  );

  const woodConvertedItems = useMemo(
    () => reqsWithStock.woodItems.filter((b) => b.id !== 'wood_block'),
    [reqsWithStock.woodItems],
  );
  const stoneConvertedItems = useMemo(
    () => reqsWithStock.stoneItems.filter((b) => b.id !== 'mineral_sand'),
    [reqsWithStock.stoneItems],
  );

  const woodBreakdownLabel = reqsWithStock.woodItems
    .map(
      (b) =>
        `${formatNumberLocale(b.remainingQuantity, language)} ${resolveEvolutionItemName(
          b.id,
          language,
          catalog.displayNames,
          ptCatalogNames,
        )}`,
    )
    .join(' · ');

  const stoneBreakdownLabel = reqsWithStock.stoneItems
    .map(
      (b) =>
        `${formatNumberLocale(b.remainingQuantity, language)} ${resolveEvolutionItemName(
          b.id,
          language,
          catalog.displayNames,
          ptCatalogNames,
        )}`,
    )
    .join(' · ');

  const hasWoodConversion = useMemo(
    () => requirements.woodBreakdown.some((b) => b.id !== 'wood_block'),
    [requirements.woodBreakdown],
  );
  const hasStoneConversion = useMemo(
    () => requirements.stoneBreakdown.some((b) => b.id !== 'mineral_sand'),
    [requirements.stoneBreakdown],
  );
  const desktopRequirementsGridClass =
    hasWoodConversion && hasStoneConversion
      ? 'grid grid-cols-[1.24fr_1.24fr_0.74fr_0.78fr] gap-[0.62cqw]'
      : hasWoodConversion
        ? 'grid grid-cols-[1.32fr_0.88fr_0.88fr_0.92fr] gap-[0.68cqw]'
        : hasStoneConversion
          ? 'grid grid-cols-[0.88fr_1.32fr_0.88fr_0.92fr] gap-[0.68cqw]'
          : 'grid grid-cols-4 gap-[0.68cqw]';

  const hasCustomCounts =
    farmlandOverride !== null || woodlandOverride !== null || mineOverride !== null;

  useEffect(() => {
    setHoveredRow(null);
    setOpenReqCard(null);
  }, [stageResults, fromLevel, toLevel]);

  const toggleReqCardModal = useCallback((el: HTMLElement, kind: 'wood' | 'stone') => {
    const rect = el.getBoundingClientRect();
    setOpenReqCard((prev) =>
      prev && prev.kind === kind
        ? null
        : {
            kind,
            anchorRect: {
              top: rect.top,
              bottom: rect.bottom,
              left: rect.left,
              right: rect.right,
              width: rect.width,
              height: rect.height,
            },
          },
    );
  }, []);

  const openRowTooltip = useCallback(
    (
      el: HTMLElement,
      payload: Omit<HoveredRowTooltipState, 'anchorRect'>,
    ) => {
      const rect = el.getBoundingClientRect();
      setHoveredRow({
        ...payload,
        anchorRect: {
          top: rect.top,
          bottom: rect.bottom,
          left: rect.left,
          right: rect.right,
          width: rect.width,
          height: rect.height,
        },
      });
    },
    [],
  );

  const closeRowTooltip = useCallback((kind: 'farmland' | 'woodland' | 'mine', rowKey: string) => {
    setHoveredRow((prev) =>
      prev && prev.kind === kind && prev.rowKey === rowKey ? null : prev,
    );
  }, []);

  const renderPerCycleHeader = (label: string) => {
    const parts = label
      .split('/')
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length < 2) return label;
    return (
      <span className="inline-flex flex-col items-center leading-[1.14]">
        <span>{parts[0]}</span>
        <span>{parts[1]}</span>
      </span>
    );
  };

  const renderModalOwnedControl = (itemId: string, itemLabel: string, ownedQty: number) => (
    <div
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      className="inline-flex w-[7.75rem] shrink-0 items-center justify-between gap-1 rounded-xl border border-[#9E6E30]/45 bg-[#FFFDF7] px-2 py-0.5 shadow-[inset_0_1px_2px_rgba(90,52,22,0.06)] transition-colors focus-within:border-[#366B24] focus-within:ring-1 focus-within:ring-[#366B24]/30"
    >
      <span className="shrink-0 whitespace-nowrap font-serif-book text-[10.5px] font-bold text-[#6A3E1B]">
        {t.cards.ownedLabel}:
      </span>
      <input
        type="number"
        min={0}
        value={ownedQty || ''}
        placeholder="0"
        aria-label={`${itemLabel} — ${t.cards.ownedLabel}`}
        onChange={(e) => updateOwnedStock(itemId, Number(e.target.value) || 0)}
        className="min-w-0 flex-1 rounded bg-transparent px-0.5 text-center font-mono text-[11.5px] font-bold tabular-nums text-[#2A1506] placeholder:text-[#A37F54] focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
        <AnimatePresence initial={false}>
          {ownedQty > 0 && (
            <motion.button
              key={`clear-${itemId}`}
              type="button"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.88 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => updateOwnedStock(itemId, 0)}
              title={t.cards.clearOwnedTooltip}
              aria-label={t.cards.clearOwnedTooltip}
              className="cursor-pointer rounded text-[#8E2A17]/75 hover:text-[#8E2A17]"
            >
              <X className="h-3 w-3" />
            </motion.button>
          )}
        </AnimatePresence>
      </span>
    </div>
  );

  return (
    <div
      className={
        isDesktop
          ? 'relative flex h-full w-full flex-col overflow-hidden text-[#351A09]'
          : 'relative flex w-full flex-col overflow-x-hidden text-[#351A09]'
      }
    >
      {/* 1. Ornate Top Header Arch */}
      <header
        className={
          isDesktop
            ? 'relative shrink-0 px-[1.2cqw] pb-[0.55cqw] pt-[0.55cqw]'
            : 'relative px-3 pb-3 pt-2.5'
        }
      >
        {hasCustomCounts && (
          <div
            className={
              isDesktop
                ? 'absolute right-[1.2cqw] top-[0.55cqw] z-20 flex items-center'
                : 'mb-2 flex items-center justify-end'
            }
          >
            <button
              type="button"
              onClick={() => {
                setFarmlandOverride(null);
                setWoodlandOverride(null);
                setMineOverride(null);
              }}
              className={
                isDesktop
                  ? 'inline-flex cursor-pointer items-center gap-[0.28cqw] rounded-[0.65cqw] border border-[#2C4720]/70 bg-[#1B331E]/90 px-[0.65cqw] py-[0.26cqw] font-serif-book text-[0.66cqw] font-semibold text-[#F6DF9A] shadow-sm hover:bg-[#27472B]'
                  : 'inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#2C4720]/70 bg-[#1B331E]/90 px-2.5 py-1.5 font-serif-book text-[11px] font-semibold text-[#F6DF9A]'
              }
            >
              <RotateCcw className={isDesktop ? 'h-[0.68cqw] w-[0.68cqw]' : 'h-3 w-3'} />
              <span>{t.summary.customCountsReset}</span>
            </button>
          </div>
        )}

        {/* Centered Ornate Arch Title Crest */}
        <OrnatePageTitleBlock
          isDesktop={isDesktop}
          sizeVariant="hero"
          maxWidthDesktop="max-w-[78%]"
          title={isProfitMode ? t.profitMode.headerTitle : t.headerTitle}
          subtitle={isProfitMode ? t.profitMode.headerSubtitle : t.headerSubtitle}
          icon={
            <Caravan
              className={
                isDesktop
                  ? 'relative h-[1.42cqw] w-[1.42cqw] text-[#4B2509]'
                  : 'relative h-5 w-5 text-[#4B2509]'
              }
            />
          }
        />
      </header>

      {/* Main Scrollable/Proportional Body */}
      <div
        className={
          isDesktop
            ? 'flex flex-1 flex-col justify-between gap-[0.58cqw] overflow-hidden px-[0.95cqw] py-[0.52cqw]'
            : 'flex flex-col gap-3 p-3'
        }
      >
        {/* 2. Integrated Gilded Vellum Ledger Ribbon (Objetivo + Comida de Aniimo) */}
        <section
          aria-label={t.objectiveLabel}
          className="shrink-0 w-full"
        >
          {(() => {
            const feActive = foodEnergyPrefs.enabled;
            const feIconUrl = foodEnergySelection
              ? EVOLUTION_ITEM_ICON_URLS[foodEnergySelection.itemId] ??
                catalog.itemImageUrls[foodEnergySelection.itemId]
              : undefined;
            const feRecipeName = foodEnergySelection
              ? resolveEvolutionItemName(
                  foodEnergySelection.itemId,
                  language,
                  catalog.displayNames,
                  ptCatalogNames,
                )
              : null;
            const feIngredientsLabel = foodEnergySelection
              ? foodEnergySelection.ingredients
                  .map(
                    (ing) =>
                      `${formatNumberLocale(ing.totalNeeded, language)}× ${resolveEvolutionItemName(
                        ing.id,
                        language,
                        catalog.displayNames,
                        ptCatalogNames,
                      )}`,
                  )
                  .join(' · ')
              : '';
            const feTooltip =
              feActive && foodEnergySelection
                ? `${t.foodEnergy.bestRecipeLabel}: ${feRecipeName} (${t.foodEnergy.totalLabel(
                    formatNumberLocale(foodEnergySelection.totalFoodEnergy, language),
                    foodEnergySelection.units,
                  )})${feIngredientsLabel ? ` — ${t.foodEnergy.ingredientsPrefix}: ${feIngredientsLabel}` : ''}`
                : t.foodEnergy.toggleHint;

            return (
              <div
                className={
                  isDesktop
                    ? `relative flex w-full items-stretch justify-between overflow-hidden rounded-[0.82cqw] border-[0.12cqw] bg-gradient-to-r from-[#FCF5E3] via-[#F6E4BE] to-[#FAF0D6] shadow-[inset_0_1px_0_rgba(255,253,245,0.95),inset_0_-1px_0_rgba(166,112,38,0.22),0_3px_10px_rgba(48,25,6,0.16)] transition-colors duration-200 ${
                        feActive ? 'border-[#6F8235]' : 'border-[#B47E2E]'
                      }`
                    : `relative flex w-full flex-col overflow-hidden rounded-2xl border bg-gradient-to-b from-[#FCF5E3] via-[#F6E4BE] to-[#FAF0D6] shadow-md transition-colors duration-200 ${
                        feActive ? 'border-[#5D7B2E]' : 'border-[#B47E2E]'
                      }`
                }
              >
                {/* Delicate inner vellum highlight frame */}
                <span
                  aria-hidden="true"
                  className={
                    isDesktop
                      ? 'pointer-events-none absolute inset-[2px] rounded-[0.68cqw] border border-[#FFF9E8]/60'
                      : 'pointer-events-none absolute inset-[2px] rounded-[14px] border border-[#FFF9E8]/60'
                  }
                />

                {/* Left Compartment: Evolution Objective */}
                <div
                  className={
                    isDesktop
                      ? 'relative z-10 flex min-w-0 flex-1 items-center gap-[0.55cqw] px-[0.92cqw] py-[0.34cqw]'
                      : 'relative z-10 flex items-center gap-2.5 px-3.5 py-2.5'
                  }
                >
                  <span
                    className={
                      isDesktop
                        ? 'flex h-[1.52cqw] w-[1.52cqw] shrink-0 items-center justify-center rounded-full border border-[#9B661E]/80 bg-gradient-to-b from-[#FFF9E6] via-[#F2D184] to-[#C89036] text-[#3B1B07] shadow-[inset_0_1px_0_rgba(255,253,245,0.92),0_1px_2px_rgba(45,22,6,0.2)]'
                        : 'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#9B661E]/80 bg-gradient-to-b from-[#FFF9E6] via-[#F2D184] to-[#C89036] text-[#3B1B07] shadow-xs'
                    }
                  >
                    <Target className={isDesktop ? 'h-[0.8cqw] w-[0.8cqw]' : 'h-3.5 w-3.5'} />
                  </span>

                  <div
                    className={
                      isDesktop
                        ? 'flex min-w-0 items-center gap-[0.48cqw]'
                        : 'flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2'
                    }
                    title={
                      isProfitMode
                        ? t.profitMode.objectiveTemplate(fromLevel)
                        : t.objectiveTemplate(fromLevel, toLevel)
                    }
                  >
                    <span
                      className={
                        isDesktop
                          ? 'hf-title-ornate shrink-0 text-[0.65cqw] uppercase tracking-[0.09em] text-[#6B3A0E]'
                          : 'hf-title-ornate shrink-0 text-[11px] uppercase tracking-wider text-[#6B3A0E]'
                      }
                    >
                      {t.objectiveLabel}
                    </span>
                    <span
                      aria-hidden="true"
                      className={
                        isDesktop
                          ? 'h-[0.95cqw] w-px shrink-0 bg-[#A46E24]/35'
                          : 'hidden h-3.5 w-px shrink-0 bg-[#A46E24]/35 sm:block'
                      }
                    />
                    <p
                      className={
                        isDesktop
                          ? 'truncate font-serif-book text-[0.76cqw] font-semibold leading-snug text-[#2E1305]'
                          : 'font-serif-book text-xs font-semibold leading-snug text-[#2E1305] sm:text-[13px]'
                      }
                    >
                      {isProfitMode
                        ? t.profitMode.objectiveTemplate(fromLevel)
                        : t.objectiveTemplate(fromLevel, toLevel)}
                    </p>
                  </div>
                </div>

                {/* Engraved Brass Compartment Divider */}
                <span
                  aria-hidden="true"
                  className={
                    isDesktop
                      ? 'relative z-10 my-[0.3cqw] w-px shrink-0 bg-gradient-to-b from-transparent via-[#A87228]/45 to-transparent'
                      : 'relative z-10 mx-3 h-px bg-gradient-to-r from-transparent via-[#A87228]/35 to-transparent'
                  }
                />

                {/* Right Compartment: Food Energy Toggle & Active Recipe Readout */}
                <div
                  title={feTooltip}
                  className={`relative z-10 flex transition-colors duration-200 ${
                    isDesktop
                      ? 'max-w-[58%] shrink-0 items-center justify-end gap-[0.58cqw] px-[0.92cqw] py-[0.34cqw]'
                      : 'flex-col gap-2 px-3.5 py-2.5'
                  } ${
                    feActive
                      ? 'bg-gradient-to-r from-[#E6F1D6]/65 via-[#DFECCB]/75 to-[#D8E8C2]/65'
                      : 'hover:bg-[#F3DFB2]/35'
                  }`}
                >
                  <div
                    className={
                      isDesktop
                        ? 'flex min-w-0 items-center gap-[0.42cqw]'
                        : 'flex w-full items-center justify-between gap-2.5'
                    }
                  >
                    <div
                      className={
                        isDesktop
                          ? 'flex min-w-0 items-center gap-[0.42cqw]'
                          : 'flex min-w-0 items-center gap-2'
                      }
                    >
                      <motion.span
                        animate={{ scale: feActive ? 1.06 : 1 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className={`flex shrink-0 items-center justify-center rounded-full border transition-colors duration-200 ${
                          isDesktop ? 'h-[1.42cqw] w-[1.42cqw]' : 'h-6 w-6'
                        } ${
                          feActive
                            ? 'border-[#2D5F24]/75 bg-gradient-to-b from-[#F4FAE9] to-[#CFE8B8] text-[#1D4E15] shadow-xs'
                            : 'border-[#9B661E]/45 bg-[#FFF7E2]/85 text-[#7B4B1E]'
                        }`}
                      >
                        <img
                          src={FOOD_ENERGY_ICON_URL}
                          alt=""
                          className={`object-contain transition-opacity duration-200 ${
                            isDesktop ? 'h-[0.96cqw] w-[0.96cqw]' : 'h-4 w-4'
                          } ${feActive ? 'opacity-100' : 'opacity-80'}`}
                        />
                      </motion.span>
                      <span
                        className={
                          isDesktop
                            ? 'whitespace-nowrap font-serif-book text-[0.72cqw] font-bold text-[#351A09]'
                            : 'font-serif-book text-xs font-bold leading-snug text-[#351A09]'
                        }
                      >
                        {t.foodEnergy.toggleQuestion}
                      </span>
                    </div>

                    {!isDesktop && (
                      <motion.button
                        type="button"
                        role="switch"
                        aria-checked={feActive}
                        aria-label={t.foodEnergy.toggleQuestion}
                        whileTap={{ scale: 0.94 }}
                        transition={{ duration: 0.12 }}
                        onClick={() => saveFoodEnergyPrefs({ enabled: !feActive })}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#366B24] focus-visible:ring-offset-1 focus-visible:ring-offset-[#FAF0D6] ${
                          feActive
                            ? 'border-[#214718] bg-gradient-to-b from-[#3E7A2A] to-[#2E5E1E] shadow-[inset_0_1px_2px_rgba(0,0,0,0.28)]'
                            : 'border-[#8D683D]/70 bg-[#C7AA7C] shadow-[inset_0_1px_2px_rgba(0,0,0,0.18)]'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 rounded-full bg-[#FFF9E8] shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                            feActive ? 'translate-x-[21px]' : 'translate-x-[3px]'
                          }`}
                        />
                      </motion.button>
                    )}
                  </div>

                  {/* Integrated Active Recipe Readout (inline editorial typography, no nested pill box) */}
                  <AnimatePresence mode="wait" initial={false}>
                    {feActive && foodEnergySelection && feRecipeName ? (
                      <motion.div
                        key={`fe-recipe-${foodEnergySelection.itemId}-${foodEnergySelection.units}`}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -4 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className={
                          isDesktop
                            ? 'flex min-w-0 items-center gap-[0.38cqw] border-l border-[#2D5F24]/25 pl-[0.55cqw]'
                            : 'flex min-w-0 items-center gap-2 border-t border-[#2D5F24]/20 pt-1.5'
                        }
                      >
                        {feIconUrl && (
                          <img
                            src={feIconUrl}
                            alt={feRecipeName}
                            className={
                              isDesktop
                                ? 'h-[1.28cqw] w-[1.28cqw] shrink-0 object-contain drop-shadow-[0_1px_1px_rgba(20,40,12,0.18)]'
                                : 'h-5 w-5 shrink-0 object-contain'
                            }
                          />
                        )}
                        <span
                          className={
                            isDesktop
                              ? 'max-w-[14.5cqw] truncate font-serif-book text-[0.71cqw] font-bold text-[#1A4212]'
                              : 'truncate font-serif-book text-[11.5px] font-bold text-[#1A4212]'
                          }
                        >
                          {foodEnergySelection.units}× {feRecipeName}
                        </span>
                        <span
                          className={
                            isDesktop
                              ? 'shrink-0 font-mono text-[0.66cqw] font-bold tabular-nums text-[#2A5F1A]'
                              : 'ml-auto shrink-0 font-mono text-[11px] font-bold tabular-nums text-[#2A5F1A]'
                          }
                        >
                          · {formatNumberLocale(foodEnergySelection.totalFoodEnergy, language)}
                        </span>
                      </motion.div>
                    ) : feActive && !foodEnergySelection && !db.loading ? (
                      <motion.span
                        key="fe-empty"
                        initial={{ opacity: 0, x: -4 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -4 }}
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                        className={
                          isDesktop
                            ? 'border-l border-[#9B661E]/30 pl-[0.55cqw] font-serif-book text-[0.66cqw] font-medium text-[#7C4E22]'
                            : 'border-t border-[#9B661E]/25 pt-1.5 font-serif-book text-[11px] font-medium text-[#7C4E22]'
                        }
                      >
                        {t.foodEnergy.noRecipeAvailable}
                      </motion.span>
                    ) : null}
                  </AnimatePresence>

                  {/* Desktop Pinned Switch (stays fixed at far right edge) */}
                  {isDesktop && (
                    <motion.button
                      type="button"
                      role="switch"
                      aria-checked={feActive}
                      aria-label={t.foodEnergy.toggleQuestion}
                      whileTap={{ scale: 0.94 }}
                      transition={{ duration: 0.12 }}
                      onClick={() => saveFoodEnergyPrefs({ enabled: !feActive })}
                      className={`relative inline-flex h-[1.24cqw] w-[2.28cqw] shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#366B24] focus-visible:ring-offset-1 focus-visible:ring-offset-[#FAF0D6] ${
                        feActive
                          ? 'border-[#214718] bg-gradient-to-b from-[#3E7A2A] to-[#2E5E1E] shadow-[inset_0_1px_2px_rgba(0,0,0,0.28)]'
                          : 'border-[#8D683D]/70 bg-[#C7AA7C] shadow-[inset_0_1px_2px_rgba(0,0,0,0.18)]'
                      }`}
                    >
                      <span
                        className={`inline-block h-[0.9cqw] w-[0.9cqw] rounded-full bg-[#FFF9E8] shadow-[0_1px_2px_rgba(32,16,4,0.35)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          feActive ? 'translate-x-[1.14cqw]' : 'translate-x-[0.16cqw]'
                        }`}
                      />
                    </motion.button>
                  )}
                </div>
              </div>
            );
          })()}
        </section>

        {/* 3. Requisitos de Evolução / Resumo de Lucro (4 Illustrated Parchment Cards) */}
        <section
          aria-label={isProfitMode ? t.profitMode.heading : t.requirementsHeading}
          className="shrink-0"
        >
          <div
            className={
              isDesktop
                ? 'mb-[0.38cqw] flex items-center justify-center gap-[0.55cqw]'
                : 'mb-2 flex items-center justify-center gap-2'
            }
          >
            <OrnateFleuronBracket
              tone="bronze"
              className={isDesktop ? 'h-[1.0cqw] w-[1.9cqw]' : 'h-4 w-7'}
            />
            <h2
              className={
                isDesktop
                  ? 'hf-hero-title-parchment text-[1.45cqw] font-black tracking-[0.055em]'
                  : 'hf-hero-title-parchment text-xl font-black tracking-wide sm:text-2xl'
              }
            >
              {isProfitMode ? t.profitMode.heading : t.requirementsHeading}
            </h2>
            <OrnateFleuronBracket
              flip
              tone="bronze"
              className={isDesktop ? 'h-[1.0cqw] w-[1.9cqw]' : 'h-4 w-7'}
            />
          </div>

          {isProfitMode ? (
            <div
              className={
                isDesktop
                  ? 'grid grid-cols-4 items-stretch gap-[0.68cqw]'
                  : 'grid grid-cols-1 items-stretch gap-2.5 sm:grid-cols-2 lg:grid-cols-4'
              }
            >
              {/* Profit Card 1: LUCRO / HORA */}
              <div
                className={
                  isDesktop
                    ? 'group hf-card-parchment hf-card-interactive flex h-full flex-col items-center justify-center rounded-[1.05cqw] border-[0.14cqw] px-[0.62cqw] py-[0.45cqw]'
                    : 'group hf-card-parchment hf-card-interactive flex h-full flex-col items-center justify-center rounded-2xl border-2 p-3'
                }
              >
                <img
                  src={HOME_COIN_ICON_URL}
                  alt={t.profitMode.cards.profitPerHour}
                  referrerPolicy="no-referrer"
                  className={
                    isDesktop
                      ? 'h-[3.15cqw] w-[3.45cqw] object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)] transition-transform duration-200 group-hover:scale-108'
                      : 'h-12 w-12 object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)] transition-transform duration-200 group-hover:scale-108'
                  }
                />
                <div
                  className={
                    isDesktop
                      ? 'hf-title-ornate mt-[0.1cqw] text-center text-[0.76cqw] font-extrabold leading-tight tracking-[0.03em]'
                      : 'hf-title-ornate mt-1 text-center text-xs font-extrabold leading-tight tracking-wide'
                  }
                >
                  {t.profitMode.cards.profitPerHour}
                </div>
                <div
                  className={
                    isDesktop
                      ? 'hf-pill-forest mt-[0.2cqw] flex w-full items-center justify-center rounded-[0.65cqw] border-[0.12cqw] px-[0.35cqw] py-[0.2cqw]'
                      : 'hf-pill-forest mt-1.5 flex w-full items-center justify-center rounded-xl border px-2 py-1'
                  }
                >
                  <span
                    className={
                      isDesktop
                        ? 'whitespace-nowrap font-display-book text-[1.12cqw] font-bold leading-none tabular-nums text-[#FBF2DC]'
                        : 'whitespace-nowrap font-display-book text-lg font-bold leading-none tabular-nums text-[#FBF2DC]'
                    }
                  >
                    {isSolving
                      ? '—'
                      : stageResults.length > 0
                        ? formatNumberLocale(Math.round(summary.totalCoinsPerHour), language)
                        : t.cards.unavailable}
                  </span>
                </div>
              </div>

              {/* Profit Card 2: LUCRO EM 24 HORAS */}
              <div
                className={
                  isDesktop
                    ? 'group hf-card-parchment hf-card-interactive flex h-full flex-col items-center justify-center rounded-[1.05cqw] border-[0.14cqw] px-[0.62cqw] py-[0.45cqw]'
                    : 'group hf-card-parchment hf-card-interactive flex h-full flex-col items-center justify-center rounded-2xl border-2 p-3'
                }
              >
                <img
                  src={HOME_COIN_ICON_URL}
                  alt={t.profitMode.cards.profit24h}
                  referrerPolicy="no-referrer"
                  className={
                    isDesktop
                      ? 'h-[3.15cqw] w-[3.45cqw] object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)] transition-transform duration-200 group-hover:scale-108'
                      : 'h-12 w-12 object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)] transition-transform duration-200 group-hover:scale-108'
                  }
                />
                <div
                  className={
                    isDesktop
                      ? 'hf-title-ornate mt-[0.1cqw] text-center text-[0.76cqw] font-extrabold leading-tight tracking-[0.03em]'
                      : 'hf-title-ornate mt-1 text-center text-xs font-extrabold leading-tight tracking-wide'
                  }
                >
                  {t.profitMode.cards.profit24h}
                </div>
                <div
                  className={
                    isDesktop
                      ? 'hf-pill-forest mt-[0.2cqw] flex w-full items-center justify-center rounded-[0.65cqw] border-[0.12cqw] px-[0.35cqw] py-[0.2cqw]'
                      : 'hf-pill-forest mt-1.5 flex w-full items-center justify-center rounded-xl border px-2 py-1'
                  }
                >
                  <span
                    className={
                      isDesktop
                        ? 'whitespace-nowrap font-display-book text-[1.12cqw] font-bold leading-none tabular-nums text-[#FBF2DC]'
                        : 'whitespace-nowrap font-display-book text-lg font-bold leading-none tabular-nums text-[#FBF2DC]'
                    }
                  >
                    {isSolving
                      ? '—'
                      : stageResults.length > 0
                        ? formatNumberLocale(Math.round(summary.totalCoinsPerHour * 24), language)
                        : t.cards.unavailable}
                  </span>
                </div>
              </div>

              {/* Profit Card 3: MAIOR FONTE DE LUCRO */}
              {(() => {
                const topStream = summary.topStreams[0] ?? null;
                const topIconUrl = topStream
                  ? EVOLUTION_ITEM_ICON_URLS[topStream.itemId] ??
                    catalog.itemImageUrls[topStream.itemId] ??
                    EVOLUTION_ITEM_ICON_URLS[baseItemName(topStream.itemId)] ??
                    catalog.itemImageUrls[baseItemName(topStream.itemId)]
                  : undefined;
                const topName = topStream
                  ? resolveEvolutionItemName(
                      topStream.itemId,
                      language,
                      catalog.displayNames,
                      ptCatalogNames,
                    )
                  : t.profitMode.cards.noProfitStream;
                return (
                  <div
                    className={
                      isDesktop
                        ? 'group hf-card-parchment hf-card-interactive flex h-full flex-col items-center justify-center rounded-[1.05cqw] border-[0.14cqw] px-[0.62cqw] py-[0.45cqw]'
                        : 'group hf-card-parchment hf-card-interactive flex h-full flex-col items-center justify-center rounded-2xl border-2 p-3'
                    }
                  >
                    <img
                      src={topIconUrl ?? HOME_COIN_ICON_URL}
                      alt={topName}
                      referrerPolicy="no-referrer"
                      className={
                        isDesktop
                          ? 'h-[3.15cqw] w-[3.45cqw] object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)] transition-transform duration-200 group-hover:scale-108'
                          : 'h-12 w-12 object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)] transition-transform duration-200 group-hover:scale-108'
                      }
                    />
                    <div
                      title={`${t.profitMode.cards.topSource}: ${isSolving ? '—' : topName}`}
                      className={
                        isDesktop
                          ? 'mt-[0.1cqw] flex max-w-full min-w-0 items-baseline justify-center gap-[0.26cqw] text-center leading-tight'
                          : 'mt-1 flex max-w-full min-w-0 items-baseline justify-center gap-1 text-center leading-tight'
                      }
                    >
                      <span
                        className={
                          isDesktop
                            ? 'hf-title-ornate shrink-0 text-[0.74cqw] font-extrabold tracking-[0.03em]'
                            : 'hf-title-ornate shrink-0 text-xs font-extrabold tracking-wide'
                        }
                      >
                        {t.profitMode.cards.topSource}:
                      </span>
                      <span
                        className={
                          isDesktop
                            ? 'min-w-0 truncate font-serif-book text-[0.72cqw] font-bold text-[#351A09]'
                            : 'min-w-0 truncate font-serif-book text-xs font-bold text-[#351A09]'
                        }
                      >
                        {isSolving ? '—' : topName}
                      </span>
                    </div>
                    <div
                      className={
                        isDesktop
                          ? 'hf-pill-forest mt-[0.2cqw] flex w-full items-center justify-center rounded-[0.65cqw] border-[0.12cqw] px-[0.35cqw] py-[0.2cqw]'
                          : 'hf-pill-forest mt-1.5 flex w-full items-center justify-center rounded-xl border px-2 py-1'
                      }
                    >
                      <span
                        className={
                          isDesktop
                            ? 'whitespace-nowrap font-display-book text-[0.94cqw] font-bold leading-none tabular-nums text-[#FBF2DC]'
                            : 'whitespace-nowrap font-display-book text-base font-bold leading-none tabular-nums text-[#FBF2DC]'
                        }
                      >
                        {isSolving
                          ? '—'
                          : topStream
                            ? t.profitMode.cards.shareFormat(
                                topStream.sharePct,
                                formatCompactCoins(topStream.coinsPerHour, language),
                              )
                            : '—'}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Profit Card 4: TEMPO P/ META DE MOEDAS */}
              <div
                className={
                  isDesktop
                    ? 'group hf-card-parchment hf-card-interactive flex h-full flex-col items-center justify-between rounded-[1.05cqw] border-[0.14cqw] px-[0.62cqw] py-[0.42cqw]'
                    : 'group hf-card-parchment hf-card-interactive flex h-full flex-col items-center justify-between gap-1.5 rounded-2xl border-2 p-3'
                }
              >
                <div className="flex items-center justify-center gap-1.5">
                  <HourglassBotanicalIcon
                    className={isDesktop ? 'h-[1.55cqw] w-[1.85cqw] shrink-0' : 'h-7 w-8 shrink-0'}
                  />
                  <div
                    className={
                      isDesktop
                        ? 'hf-title-ornate text-center text-[0.72cqw] font-extrabold leading-tight tracking-[0.03em]'
                        : 'hf-title-ornate text-center text-xs font-extrabold leading-tight tracking-wide'
                    }
                  >
                    {t.profitMode.cards.goalTime}
                  </div>
                </div>

                <div
                  className={
                    isDesktop
                      ? 'grid w-full grid-cols-4 gap-[0.22cqw]'
                      : 'grid w-full grid-cols-4 gap-1'
                  }
                >
                  {PROFIT_GOAL_PRESETS.map((preset) => {
                    const active = effectiveGoalCoins === preset.value;
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => {
                          setProfitGoalCoins(preset.value);
                          setGoalInputText(String(preset.value));
                        }}
                        className={`cursor-pointer rounded-md border font-mono font-bold tabular-nums transition-colors ${
                          isDesktop ? 'py-[0.12cqw] text-[0.55cqw]' : 'py-1 text-[10.5px]'
                        } ${
                          active
                            ? 'border-[#254A1B] bg-[#1A351E] text-[#FBF2DC]'
                            : 'border-[#9E6E30]/45 bg-[#FFF7E2]/90 text-[#5B3210] hover:border-[#366B24] hover:bg-[#EFE0BC]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div
                  className={
                    isDesktop
                      ? 'flex w-full items-center gap-[0.3cqw] rounded-[0.5cqw] border border-[#9E6E30]/50 bg-[#FFFDF7] px-[0.38cqw] py-[0.14cqw] focus-within:border-[#366B24]'
                      : 'flex w-full items-center gap-1.5 rounded-xl border border-[#9E6E30]/50 bg-[#FFFDF7] px-2.5 py-1 focus-within:border-[#366B24]'
                  }
                >
                  <img
                    src={HOME_COIN_ICON_URL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className={isDesktop ? 'h-[0.95cqw] w-[0.95cqw] shrink-0 object-contain' : 'h-4 w-4 shrink-0 object-contain'}
                  />
                  <span
                    className={
                      isDesktop
                        ? 'shrink-0 font-serif-book text-[0.58cqw] font-bold text-[#6A3E1B]'
                        : 'shrink-0 font-serif-book text-[11px] font-bold text-[#6A3E1B]'
                    }
                  >
                    {t.profitMode.cards.goalInputLabel}:
                  </span>
                  <input
                    type="number"
                    min={1000}
                    step={50000}
                    value={goalInputText}
                    aria-label={t.profitMode.cards.goalInputLabel}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setGoalInputText(raw);
                      const parsed = Number(raw);
                      if (Number.isFinite(parsed) && parsed >= 1000) {
                        setProfitGoalCoins(Math.min(1_000_000_000, Math.round(parsed)));
                      }
                    }}
                    onBlur={() => {
                      const parsed = Number(goalInputText);
                      const clamped =
                        Number.isFinite(parsed) && parsed >= 1000
                          ? Math.min(1_000_000_000, Math.round(parsed))
                          : effectiveGoalCoins;
                      setProfitGoalCoins(clamped);
                      setGoalInputText(String(clamped));
                    }}
                    className={
                      isDesktop
                        ? 'min-w-0 flex-1 bg-transparent text-right font-mono text-[0.68cqw] font-bold tabular-nums text-[#2A1506] focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'
                        : 'min-w-0 flex-1 bg-transparent text-right font-mono text-xs font-bold tabular-nums text-[#2A1506] focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'
                    }
                  />
                </div>

                <div
                  className={
                    isDesktop
                      ? 'hf-pill-forest flex w-full items-center justify-center gap-[0.28cqw] rounded-[0.65cqw] border-[0.12cqw] px-[0.35cqw] py-[0.18cqw]'
                      : 'hf-pill-forest flex w-full items-center justify-center gap-1.5 rounded-xl border px-2 py-1'
                  }
                >
                  <CalendarClock
                    className={
                      isDesktop
                        ? 'h-[0.86cqw] w-[0.86cqw] shrink-0 text-[#F2CD6D]'
                        : 'h-4 w-4 shrink-0 text-[#F2CD6D]'
                    }
                  />
                  <span
                    className={
                      isDesktop
                        ? 'whitespace-nowrap font-display-book text-[1.05cqw] font-bold leading-none tabular-nums text-[#FBF2DC]'
                        : 'whitespace-nowrap font-display-book text-lg font-bold leading-none tabular-nums text-[#FBF2DC]'
                    }
                  >
                    {isSolving
                      ? '—'
                      : stageResults.length > 0 && rawSummary.totalCoinsPerSecond > 0
                        ? formatDurationDisplay(goalEtaSeconds)
                        : t.cards.unavailable}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div
              className={
                isDesktop
                  ? `${desktopRequirementsGridClass} items-stretch`
                  : 'grid grid-cols-1 items-stretch gap-2.5 sm:grid-cols-2 lg:grid-cols-4'
              }
            >
            {/* Card 1: BLOCO DE MADEIRA -> VIGAS LAMINADAS (Click to inspect all 6 stages) */}
            <div
              ref={woodReqCardRef}
              role="button"
              tabIndex={0}
              aria-expanded={openReqCard?.kind === 'wood'}
              aria-label={t.cards.woodBreakdownTitle}
              onClick={(e) => toggleReqCardModal(e.currentTarget, 'wood')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleReqCardModal(e.currentTarget, 'wood');
                }
              }}
              className={
                isDesktop
                  ? `group relative hf-card-parchment hf-card-interactive flex h-full cursor-pointer flex-col items-center justify-center rounded-[1.05cqw] border-[0.14cqw] px-[0.62cqw] py-[0.52cqw] ${
                      openReqCard?.kind === 'wood' ? 'ring-2 ring-[#366B24]/65' : ''
                    }`
                  : `group relative hf-card-parchment hf-card-interactive flex h-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 p-3 ${
                      openReqCard?.kind === 'wood' ? 'ring-2 ring-[#366B24]/65' : ''
                    }`
              }
            >
              <motion.button
                type="button"
                title={t.cards.hoverBreakdownHint}
                aria-label={t.cards.woodBreakdownTitle}
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.92 }}
                transition={{ duration: 0.12 }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (woodReqCardRef.current) {
                    toggleReqCardModal(woodReqCardRef.current, 'wood');
                  }
                }}
                className={
                  isDesktop
                    ? `absolute right-[0.38cqw] top-[0.36cqw] z-10 inline-flex cursor-pointer items-center gap-[0.16cqw] rounded-full border px-[0.34cqw] py-[0.08cqw] font-serif-book text-[0.5cqw] font-bold transition-colors ${
                        openReqCard?.kind === 'wood'
                          ? 'border-[#254A1B] bg-[#366B24] text-[#FFF8E4]'
                          : reqsWithStock.woodRawOwnedCredit > 0
                            ? 'border-[#2E621F]/65 bg-[#E6F2DC] text-[#224F15] hover:border-[#254A1B]'
                            : 'border-[#9E6E30]/35 bg-[#FFF7E2]/80 text-[#6F441A] hover:border-[#366B24] hover:bg-[#EFE0BC]'
                      }`
                    : `absolute right-2 top-2 z-10 inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 font-serif-book text-[10px] font-bold transition-colors ${
                        openReqCard?.kind === 'wood'
                          ? 'border-[#254A1B] bg-[#366B24] text-[#FFF8E4]'
                          : reqsWithStock.woodRawOwnedCredit > 0
                            ? 'border-[#2E621F]/65 bg-[#E6F2DC] text-[#224F15]'
                            : 'border-[#9E6E30]/35 bg-[#FFF7E2]/85 text-[#6F441A]'
                      }`
                }
              >
                <Layers className={isDesktop ? 'h-[0.62cqw] w-[0.62cqw]' : 'h-3 w-3'} />
                <span>1–6</span>
                {reqsWithStock.woodRawOwnedCredit > 0 && (
                  <span
                    className={
                      isDesktop
                        ? 'h-[0.28cqw] w-[0.28cqw] rounded-full bg-[#2E7A1D]'
                        : 'h-1.5 w-1.5 rounded-full bg-[#2E7A1D]'
                    }
                  />
                )}
              </motion.button>

              {hasWoodConversion ? (
                <div
                  className={
                    isDesktop
                      ? 'flex h-full w-full items-center justify-between gap-[0.35cqw]'
                      : 'flex w-full items-center justify-between gap-2'
                  }
                >
                  {/* Left: Raw Wood Blocks */}
                  <div className="flex h-full min-w-0 flex-1 flex-col items-center justify-center">
                    <img
                      src={WOOD_BLOCK_ICON_URL}
                      alt={t.cards.wood}
                      className={
                        isDesktop
                          ? 'h-[3.55cqw] w-[3.85cqw] object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)] transition-transform duration-200 group-hover:scale-105'
                          : 'h-14 w-14 object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)] transition-transform duration-200 group-hover:scale-105'
                      }
                    />
                    <div
                      className={
                        isDesktop
                          ? 'hf-title-ornate mt-[0.1cqw] max-w-full truncate text-center text-[0.74cqw] font-extrabold leading-tight tracking-[0.03em]'
                          : 'hf-title-ornate mt-1 max-w-full truncate text-center text-[11.5px] font-extrabold leading-tight tracking-wide'
                      }
                    >
                      {t.cards.wood}
                    </div>
                    <div
                      className={
                        isDesktop
                          ? 'hf-pill-forest mt-[0.2cqw] flex w-full items-center justify-center rounded-[0.65cqw] border-[0.12cqw] px-[0.35cqw] py-[0.2cqw]'
                          : 'hf-pill-forest mt-1.5 flex w-full items-center justify-center rounded-xl border px-2 py-1'
                      }
                    >
                      <span
                        className={
                          isDesktop
                            ? 'font-display-book text-[1.12cqw] font-bold leading-none tabular-nums text-[#FBF2DC]'
                            : 'font-display-book text-lg font-bold leading-none tabular-nums text-[#FBF2DC]'
                        }
                      >
                        {requirements.woodRawKnown
                          ? formatNumberLocale(reqsWithStock.woodRawRemainingTotal, language)
                          : '—'}
                      </span>
                    </div>
                  </div>

                  {/* Center Conversion Arrow */}
                  <div className="flex shrink-0 flex-col items-center justify-center">
                    <ArrowRight
                      className={
                        isDesktop
                          ? 'h-[1.0cqw] w-[1.0cqw] text-[#8E571B]'
                          : 'h-4 w-4 text-[#8E571B]'
                      }
                    />
                  </div>

                  {/* Right: Crafted Wood Beams / Planks */}
                  {woodConvertedItems.length === 1 ? (
                    (() => {
                      const target = woodConvertedItems[0];
                      const targetName = resolveEvolutionItemName(
                        target.id,
                        language,
                        catalog.displayNames,
                        ptCatalogNames,
                      );
                      const targetIconUrl =
                        EVOLUTION_ITEM_ICON_URLS[target.id] ?? catalog.itemImageUrls[target.id];
                      return (
                        <div className="flex h-full min-w-0 flex-1 flex-col items-center justify-center">
                          {targetIconUrl ? (
                            <img
                              src={targetIconUrl}
                              alt={targetName}
                              className={
                                isDesktop
                                  ? 'h-[3.55cqw] w-[3.85cqw] object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)]'
                                  : 'h-14 w-14 object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)]'
                              }
                            />
                          ) : (
                            <WoodCraftedBadgeIcon
                              className={
                                isDesktop
                                  ? 'h-[3.55cqw] w-[3.85cqw] drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)]'
                                  : 'h-14 w-14 drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)]'
                              }
                            />
                          )}
                          <div
                            className={
                              isDesktop
                                ? 'hf-title-ornate mt-[0.1cqw] max-w-full truncate text-center text-[0.74cqw] font-extrabold uppercase leading-tight tracking-[0.03em]'
                                : 'hf-title-ornate mt-1 max-w-full truncate text-center text-[11px] font-extrabold uppercase leading-tight tracking-wide'
                            }
                            title={targetName}
                          >
                            {targetName}
                          </div>
                          <div
                            className={
                              isDesktop
                                ? 'hf-pill-forest mt-[0.2cqw] flex w-full items-center justify-center rounded-[0.65cqw] border-[0.12cqw] px-[0.35cqw] py-[0.2cqw]'
                                : 'hf-pill-forest mt-1.5 flex w-full items-center justify-center rounded-xl border px-2 py-1'
                            }
                          >
                            <span
                              className={
                                isDesktop
                                  ? 'font-display-book text-[1.12cqw] font-bold leading-none tabular-nums text-[#FBF2DC]'
                                  : 'font-display-book text-lg font-bold leading-none tabular-nums text-[#FBF2DC]'
                              }
                            >
                              {formatNumberLocale(target.remainingQuantity, language)}
                            </span>
                          </div>
                          {target.ownedQuantity > 0 && (
                            <div
                              className={
                                isDesktop
                                  ? 'mt-[0.18cqw] flex w-full items-center justify-center font-serif-book text-[0.54cqw] font-semibold tabular-nums text-[#2A5F1A]'
                                  : 'mt-1 flex w-full items-center justify-center font-serif-book text-[10.5px] font-semibold tabular-nums text-[#2A5F1A]'
                              }
                            >
                              <span className="truncate">
                                −{formatNumberLocale(target.ownedQuantity, language)}{' '}
                                {t.cards.ownedLabel.toLowerCase()}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })()
                  ) : (
                    <div
                      className={
                        isDesktop
                          ? 'parchment-scroll flex max-h-[8.6cqw] min-w-0 flex-[1.28] flex-col justify-center gap-[0.22cqw] overflow-y-auto pr-[0.12cqw]'
                          : 'flex min-w-0 flex-[1.28] flex-col justify-center gap-1.5'
                      }
                    >
                      {woodConvertedItems.map((b) => {
                        const bName = resolveEvolutionItemName(
                          b.id,
                          language,
                          catalog.displayNames,
                          ptCatalogNames,
                        );
                        const bIcon =
                          EVOLUTION_ITEM_ICON_URLS[b.id] ?? catalog.itemImageUrls[b.id];
                        return (
                          <div
                            key={b.id}
                            className={
                              isDesktop
                                ? 'flex items-center justify-between gap-1 rounded-[0.5cqw] border border-[#C49640]/70 bg-[#FAF0D7]/78 px-[0.34cqw] py-[0.18cqw]'
                                : 'flex items-center justify-between gap-1.5 rounded-xl border border-[#C49640]/70 bg-[#FAF0D7]/78 px-2 py-1.5'
                            }
                            title={`${formatNumberLocale(b.remainingQuantity, language)} ${bName}`}
                          >
                            <div className="flex min-w-0 items-center gap-1">
                              {bIcon ? (
                                <img
                                  src={bIcon}
                                  alt={bName}
                                  className={
                                    isDesktop
                                      ? 'h-[1.45cqw] w-[1.45cqw] shrink-0 object-contain'
                                      : 'h-5 w-5 shrink-0 object-contain'
                                  }
                                />
                              ) : (
                                <WoodCraftedBadgeIcon
                                  className={
                                    isDesktop
                                      ? 'h-[1.45cqw] w-[1.45cqw] shrink-0'
                                      : 'h-5 w-5 shrink-0'
                                  }
                                />
                              )}
                              <span
                                className={
                                  isDesktop
                                    ? 'truncate font-serif-book text-[0.58cqw] font-semibold text-[#3B1E0B]'
                                    : 'truncate font-serif-book text-[10.5px] font-semibold text-[#3B1E0B]'
                                }
                              >
                                {bName}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {b.ownedQuantity > 0 && (
                                <span
                                  className={
                                    isDesktop
                                      ? 'font-serif-book text-[0.5cqw] font-bold tabular-nums text-[#2A5F1A]'
                                      : 'font-serif-book text-[9.5px] font-bold tabular-nums text-[#2A5F1A]'
                                  }
                                >
                                  −{formatNumberLocale(b.ownedQuantity, language)}
                                </span>
                              )}
                              <span
                                className={
                                  isDesktop
                                    ? 'shrink-0 rounded-[0.38cqw] bg-[#162C19] px-[0.32cqw] py-[0.05cqw] font-display-book text-[0.75cqw] font-bold tabular-nums text-[#FBF2DC]'
                                    : 'shrink-0 rounded-lg bg-[#162C19] px-1.5 py-0.5 font-display-book text-xs font-bold tabular-nums text-[#FBF2DC]'
                                }
                              >
                                {formatNumberLocale(b.remainingQuantity, language)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <img
                    src={WOOD_BLOCK_ICON_URL}
                    alt={t.cards.wood}
                    className={
                      isDesktop
                        ? 'h-[3.55cqw] w-[3.85cqw] object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)]'
                        : 'h-14 w-16 object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)]'
                    }
                  />
                  <div
                    className={
                      isDesktop
                        ? 'hf-title-ornate mt-[0.1cqw] text-center text-[0.76cqw] font-extrabold leading-tight tracking-[0.03em]'
                        : 'hf-title-ornate mt-1 text-center text-xs font-extrabold leading-tight tracking-wider sm:text-sm'
                    }
                  >
                    {t.cards.wood}
                  </div>
                  <div
                    className={
                      isDesktop
                        ? 'hf-pill-forest mt-[0.2cqw] flex w-[84%] items-center justify-center rounded-[0.65cqw] border-[0.12cqw] px-[0.35cqw] py-[0.2cqw]'
                        : 'hf-pill-forest mt-1.5 flex w-full items-center justify-center rounded-xl border px-2 py-1'
                    }
                  >
                    <span
                      className={
                        isDesktop
                          ? 'font-display-book text-[1.12cqw] font-bold leading-none tabular-nums text-[#FBF2DC]'
                          : 'font-display-book text-lg font-bold leading-none tabular-nums text-[#FBF2DC]'
                      }
                    >
                      {requirements.woodRawKnown
                        ? formatNumberLocale(reqsWithStock.woodRawRemainingTotal, language)
                        : '—'}
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Card 2: AREIA MINERAL -> MINÉRIO REFINADO (Click to inspect all 6 stages) */}
            <div
              ref={stoneReqCardRef}
              role="button"
              tabIndex={0}
              aria-expanded={openReqCard?.kind === 'stone'}
              aria-label={t.cards.stoneBreakdownTitle}
              onClick={(e) => toggleReqCardModal(e.currentTarget, 'stone')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleReqCardModal(e.currentTarget, 'stone');
                }
              }}
              className={
                isDesktop
                  ? `group relative hf-card-parchment hf-card-interactive flex h-full cursor-pointer flex-col items-center justify-center rounded-[1.05cqw] border-[0.14cqw] px-[0.62cqw] py-[0.52cqw] ${
                      openReqCard?.kind === 'stone' ? 'ring-2 ring-[#366B24]/65' : ''
                    }`
                  : `group relative hf-card-parchment hf-card-interactive flex h-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 p-3 ${
                      openReqCard?.kind === 'stone' ? 'ring-2 ring-[#366B24]/65' : ''
                    }`
              }
            >
              <motion.button
                type="button"
                title={t.cards.hoverBreakdownHint}
                aria-label={t.cards.stoneBreakdownTitle}
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.92 }}
                transition={{ duration: 0.12 }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (stoneReqCardRef.current) {
                    toggleReqCardModal(stoneReqCardRef.current, 'stone');
                  }
                }}
                className={
                  isDesktop
                    ? `absolute right-[0.38cqw] top-[0.36cqw] z-10 inline-flex cursor-pointer items-center gap-[0.16cqw] rounded-full border px-[0.34cqw] py-[0.08cqw] font-serif-book text-[0.5cqw] font-bold transition-colors ${
                        openReqCard?.kind === 'stone'
                          ? 'border-[#254A1B] bg-[#366B24] text-[#FFF8E4]'
                          : reqsWithStock.stoneRawOwnedCredit > 0
                            ? 'border-[#2E621F]/65 bg-[#E6F2DC] text-[#224F15] hover:border-[#254A1B]'
                            : 'border-[#9E6E30]/35 bg-[#FFF7E2]/80 text-[#6F441A] hover:border-[#366B24] hover:bg-[#EFE0BC]'
                      }`
                    : `absolute right-2 top-2 z-10 inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 font-serif-book text-[10px] font-bold transition-colors ${
                        openReqCard?.kind === 'stone'
                          ? 'border-[#254A1B] bg-[#366B24] text-[#FFF8E4]'
                          : reqsWithStock.stoneRawOwnedCredit > 0
                            ? 'border-[#2E621F]/65 bg-[#E6F2DC] text-[#224F15]'
                            : 'border-[#9E6E30]/35 bg-[#FFF7E2]/85 text-[#6F441A]'
                      }`
                }
              >
                <Layers className={isDesktop ? 'h-[0.62cqw] w-[0.62cqw]' : 'h-3 w-3'} />
                <span>1–6</span>
                {reqsWithStock.stoneRawOwnedCredit > 0 && (
                  <span
                    className={
                      isDesktop
                        ? 'h-[0.28cqw] w-[0.28cqw] rounded-full bg-[#2E7A1D]'
                        : 'h-1.5 w-1.5 rounded-full bg-[#2E7A1D]'
                    }
                  />
                )}
              </motion.button>

              {hasStoneConversion ? (
                <div
                  className={
                    isDesktop
                      ? 'flex h-full w-full items-center justify-between gap-[0.35cqw]'
                      : 'flex w-full items-center justify-between gap-2'
                  }
                >
                  {/* Left: Raw Mineral Sand */}
                  <div className="flex h-full min-w-0 flex-1 flex-col items-center justify-center">
                    <img
                      src={MINERAL_SAND_ICON_URL}
                      alt={t.cards.stone}
                      className={
                        isDesktop
                          ? 'h-[3.55cqw] w-[3.85cqw] object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)] transition-transform duration-200 group-hover:scale-105'
                          : 'h-14 w-14 object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)] transition-transform duration-200 group-hover:scale-105'
                      }
                    />
                    <div
                      className={
                        isDesktop
                          ? 'hf-title-ornate mt-[0.1cqw] max-w-full truncate text-center text-[0.74cqw] font-extrabold leading-tight tracking-[0.03em]'
                          : 'hf-title-ornate mt-1 max-w-full truncate text-center text-[11.5px] font-extrabold leading-tight tracking-wide'
                      }
                    >
                      {t.cards.stone}
                    </div>
                    <div
                      className={
                        isDesktop
                          ? 'hf-pill-forest mt-[0.2cqw] flex w-full items-center justify-center rounded-[0.65cqw] border-[0.12cqw] px-[0.35cqw] py-[0.2cqw]'
                          : 'hf-pill-forest mt-1.5 flex w-full items-center justify-center rounded-xl border px-2 py-1'
                      }
                    >
                      <span
                        className={
                          isDesktop
                            ? 'font-display-book text-[1.12cqw] font-bold leading-none tabular-nums text-[#FBF2DC]'
                            : 'font-display-book text-lg font-bold leading-none tabular-nums text-[#FBF2DC]'
                        }
                      >
                        {requirements.stoneRawKnown
                          ? formatNumberLocale(reqsWithStock.stoneRawRemainingTotal, language)
                          : '—'}
                      </span>
                    </div>
                    {reqsWithStock.stoneRawRemainingTotal !== reqsWithStock.stoneRawGrossTotal && (
                      <div
                        className={
                          isDesktop
                            ? 'mt-[0.18cqw] flex w-full items-center justify-center font-serif-book text-[0.54cqw] font-semibold tabular-nums text-[#2A5F1A]'
                            : 'mt-1 flex w-full items-center justify-center font-serif-book text-[10.5px] font-semibold tabular-nums text-[#2A5F1A]'
                        }
                      >
                        <span className="truncate">
                          {t.cards.grossLabel}: {formatNumberLocale(reqsWithStock.stoneRawGrossTotal, language)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Center Conversion Arrow */}
                  <div className="flex shrink-0 flex-col items-center justify-center">
                    <ArrowRight
                      className={
                        isDesktop
                          ? 'h-[1.0cqw] w-[1.0cqw] text-[#8E571B]'
                          : 'h-4 w-4 text-[#8E571B]'
                      }
                    />
                  </div>

                  {/* Right: Crafted Ore Items */}
                  {stoneConvertedItems.length === 1 ? (
                    (() => {
                      const target = stoneConvertedItems[0];
                      const targetName = resolveEvolutionItemName(
                        target.id,
                        language,
                        catalog.displayNames,
                        ptCatalogNames,
                      );
                      const targetIconUrl =
                        EVOLUTION_ITEM_ICON_URLS[target.id] ?? catalog.itemImageUrls[target.id];
                      return (
                        <div className="flex h-full min-w-0 flex-1 flex-col items-center justify-center">
                          {targetIconUrl ? (
                            <img
                              src={targetIconUrl}
                              alt={targetName}
                              className={
                                isDesktop
                                  ? 'h-[3.55cqw] w-[3.85cqw] object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)]'
                                  : 'h-14 w-14 object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)]'
                              }
                            />
                          ) : (
                            <StoneCraftedBadgeIcon
                              className={
                                isDesktop
                                  ? 'h-[3.55cqw] w-[3.85cqw] drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)]'
                                  : 'h-14 w-14 drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)]'
                              }
                            />
                          )}
                          <div
                            className={
                              isDesktop
                                ? 'hf-title-ornate mt-[0.1cqw] max-w-full truncate text-center text-[0.74cqw] font-extrabold uppercase leading-tight tracking-[0.03em]'
                                : 'hf-title-ornate mt-1 max-w-full truncate text-center text-[11px] font-extrabold uppercase leading-tight tracking-wide'
                            }
                            title={targetName}
                          >
                            {targetName}
                          </div>
                          <div
                            className={
                              isDesktop
                                ? 'hf-pill-forest mt-[0.2cqw] flex w-full items-center justify-center rounded-[0.65cqw] border-[0.12cqw] px-[0.35cqw] py-[0.2cqw]'
                                : 'hf-pill-forest mt-1.5 flex w-full items-center justify-center rounded-xl border px-2 py-1'
                            }
                          >
                            <span
                              className={
                                isDesktop
                                  ? 'font-display-book text-[1.12cqw] font-bold leading-none tabular-nums text-[#FBF2DC]'
                                  : 'font-display-book text-lg font-bold leading-none tabular-nums text-[#FBF2DC]'
                              }
                            >
                              {formatNumberLocale(target.remainingQuantity, language)}
                            </span>
                          </div>
                          {target.ownedQuantity > 0 && (
                            <div
                              className={
                                isDesktop
                                  ? 'mt-[0.18cqw] flex w-full items-center justify-center font-serif-book text-[0.54cqw] font-semibold tabular-nums text-[#2A5F1A]'
                                  : 'mt-1 flex w-full items-center justify-center font-serif-book text-[10.5px] font-semibold tabular-nums text-[#2A5F1A]'
                              }
                            >
                              <span className="truncate">
                                −{formatNumberLocale(target.ownedQuantity, language)}{' '}
                                {t.cards.ownedLabel.toLowerCase()}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })()
                  ) : (
                    <div
                      className={
                        isDesktop
                          ? 'parchment-scroll flex max-h-[8.6cqw] min-w-0 flex-[1.28] flex-col justify-center gap-[0.22cqw] overflow-y-auto pr-[0.12cqw]'
                          : 'flex min-w-0 flex-[1.28] flex-col justify-center gap-1.5'
                      }
                    >
                      {stoneConvertedItems.map((b) => {
                        const bName = resolveEvolutionItemName(
                          b.id,
                          language,
                          catalog.displayNames,
                          ptCatalogNames,
                        );
                        const bIcon =
                          EVOLUTION_ITEM_ICON_URLS[b.id] ?? catalog.itemImageUrls[b.id];
                        return (
                          <div
                            key={b.id}
                            className={
                              isDesktop
                                ? 'flex items-center justify-between gap-1 rounded-[0.5cqw] border border-[#C49640]/70 bg-[#FAF0D7]/78 px-[0.34cqw] py-[0.18cqw]'
                                : 'flex items-center justify-between gap-1.5 rounded-xl border border-[#C49640]/70 bg-[#FAF0D7]/78 px-2 py-1.5'
                            }
                            title={`${formatNumberLocale(b.remainingQuantity, language)} ${bName}`}
                          >
                            <div className="flex min-w-0 items-center gap-1">
                              {bIcon ? (
                                <img
                                  src={bIcon}
                                  alt={bName}
                                  className={
                                    isDesktop
                                      ? 'h-[1.45cqw] w-[1.45cqw] shrink-0 object-contain'
                                      : 'h-5 w-5 shrink-0 object-contain'
                                  }
                                />
                              ) : (
                                <StoneCraftedBadgeIcon
                                  className={
                                    isDesktop
                                      ? 'h-[1.45cqw] w-[1.45cqw] shrink-0'
                                      : 'h-5 w-5 shrink-0'
                                  }
                                />
                              )}
                              <span
                                className={
                                  isDesktop
                                    ? 'truncate font-serif-book text-[0.58cqw] font-semibold text-[#3B1E0B]'
                                    : 'truncate font-serif-book text-[10.5px] font-semibold text-[#3B1E0B]'
                                }
                              >
                                {bName}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {b.ownedQuantity > 0 && (
                                <span
                                  className={
                                    isDesktop
                                      ? 'font-serif-book text-[0.5cqw] font-bold tabular-nums text-[#2A5F1A]'
                                      : 'font-serif-book text-[9.5px] font-bold tabular-nums text-[#2A5F1A]'
                                  }
                                >
                                  −{formatNumberLocale(b.ownedQuantity, language)}
                                </span>
                              )}
                              <span
                                className={
                                  isDesktop
                                    ? 'shrink-0 rounded-[0.38cqw] bg-[#162C19] px-[0.32cqw] py-[0.05cqw] font-display-book text-[0.75cqw] font-bold tabular-nums text-[#FBF2DC]'
                                    : 'shrink-0 rounded-lg bg-[#162C19] px-1.5 py-0.5 font-display-book text-xs font-bold tabular-nums text-[#FBF2DC]'
                                }
                              >
                                {formatNumberLocale(b.remainingQuantity, language)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <img
                    src={MINERAL_SAND_ICON_URL}
                    alt={t.cards.stone}
                    className={
                      isDesktop
                        ? 'h-[3.55cqw] w-[3.85cqw] object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)]'
                        : 'h-14 w-16 object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)]'
                    }
                  />
                  <div
                    className={
                      isDesktop
                        ? 'hf-title-ornate mt-[0.1cqw] text-center text-[0.76cqw] font-extrabold leading-tight tracking-[0.03em]'
                        : 'hf-title-ornate mt-1 text-center text-xs font-extrabold leading-tight tracking-wider sm:text-sm'
                    }
                  >
                    {t.cards.stone}
                  </div>
                  <div
                    className={
                      isDesktop
                        ? 'hf-pill-forest mt-[0.2cqw] flex w-[84%] items-center justify-center rounded-[0.65cqw] border-[0.12cqw] px-[0.35cqw] py-[0.2cqw]'
                        : 'hf-pill-forest mt-1.5 flex w-full items-center justify-center rounded-xl border px-2 py-1'
                    }
                  >
                    <span
                      className={
                        isDesktop
                          ? 'font-display-book text-[1.12cqw] font-bold leading-none tabular-nums text-[#FBF2DC]'
                          : 'font-display-book text-lg font-bold leading-none tabular-nums text-[#FBF2DC]'
                      }
                    >
                      {requirements.stoneRawKnown
                        ? formatNumberLocale(reqsWithStock.stoneRawRemainingTotal, language)
                        : '—'}
                    </span>
                  </div>
                  {reqsWithStock.stoneRawRemainingTotal !== reqsWithStock.stoneRawGrossTotal && (
                    <div
                      className={
                        isDesktop
                          ? 'mt-[0.18cqw] flex w-full items-center justify-center font-serif-book text-[0.54cqw] font-semibold tabular-nums text-[#2A5F1A]'
                          : 'mt-1 flex w-full items-center justify-center font-serif-book text-[10.5px] font-semibold tabular-nums text-[#2A5F1A]'
                      }
                    >
                      <span className="truncate">
                        {t.cards.grossLabel}: {formatNumberLocale(reqsWithStock.stoneRawGrossTotal, language)}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Card 3: MOEDA DO LAR */}
            <div
              className={
                isDesktop
                  ? 'group hf-card-parchment hf-card-interactive flex h-full flex-col items-center justify-center rounded-[1.05cqw] border-[0.14cqw] px-[0.62cqw] py-[0.52cqw]'
                  : 'group hf-card-parchment hf-card-interactive flex h-full flex-col items-center justify-center rounded-2xl border-2 p-3'
              }
            >
              <img
                src={HOME_COIN_ICON_URL}
                alt={t.cards.coins}
                className={
                  isDesktop
                    ? 'h-[3.55cqw] w-[3.85cqw] object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)] transition-transform duration-200 group-hover:scale-110'
                    : 'h-14 w-14 object-contain drop-shadow-[0_2px_4px_rgba(45,22,6,0.28)] transition-transform duration-200 group-hover:scale-110'
                }
              />
              <div
                className={
                  isDesktop
                    ? 'hf-title-ornate mt-[0.1cqw] text-center text-[0.76cqw] font-extrabold leading-tight tracking-[0.03em]'
                    : 'hf-title-ornate mt-1 text-center text-xs font-extrabold leading-tight tracking-wide'
                }
              >
                {t.cards.coins}
              </div>
              <div
                className={
                  isDesktop
                    ? 'hf-pill-forest mt-[0.2cqw] flex w-full items-center justify-center rounded-[0.65cqw] border-[0.12cqw] px-[0.35cqw] py-[0.2cqw]'
                    : 'hf-pill-forest mt-1.5 flex w-full items-center justify-center rounded-xl border px-2 py-1'
                }
              >
                <span
                  className={
                    isDesktop
                      ? 'font-display-book text-[1.12cqw] font-bold leading-none tabular-nums text-[#FBF2DC]'
                      : 'font-display-book text-lg font-bold leading-none tabular-nums text-[#FBF2DC]'
                  }
                >
                  {formatNumberLocale(requirements.coins, language)}
                </span>
              </div>
            </div>

            {/* Card 4: TEMPO TOTAL */}
            <div
              className={
                isDesktop
                  ? 'group hf-card-parchment hf-card-interactive flex h-full flex-col items-center justify-center rounded-[1.05cqw] border-[0.14cqw] px-[0.62cqw] py-[0.52cqw]'
                  : 'group hf-card-parchment hf-card-interactive flex h-full flex-col items-center justify-center rounded-2xl border-2 p-3'
              }
            >
              <HourglassBotanicalIcon
                className={
                  isDesktop
                    ? 'h-[3.55cqw] w-[3.85cqw] transition-transform duration-200 group-hover:scale-110'
                    : 'h-14 w-14 transition-transform duration-200 group-hover:scale-110'
                }
              />
              <div
                className={
                  isDesktop
                    ? 'hf-title-ornate mt-[0.1cqw] text-center text-[0.76cqw] font-extrabold leading-tight tracking-[0.03em]'
                    : 'hf-title-ornate mt-1 text-center text-xs font-extrabold leading-tight tracking-wide'
                }
              >
                {t.cards.totalTime}
              </div>
              <div
                className={
                  isDesktop
                    ? 'hf-pill-forest mt-[0.2cqw] flex w-full items-center justify-center gap-[0.28cqw] rounded-[0.65cqw] border-[0.12cqw] px-[0.35cqw] py-[0.2cqw]'
                    : 'hf-pill-forest mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-xl border px-2 py-1'
                }
              >
                <CalendarClock
                  className={
                    isDesktop
                      ? 'h-[0.9cqw] w-[0.9cqw] shrink-0 text-[#F2CD6D]'
                      : 'h-4 w-4 shrink-0 text-[#F2CD6D]'
                  }
                />
                <span
                  className={
                    isDesktop
                      ? 'whitespace-nowrap font-display-book text-[1.12cqw] font-bold leading-none tabular-nums text-[#FBF2DC]'
                      : 'whitespace-nowrap font-display-book text-lg font-bold leading-none tabular-nums text-[#FBF2DC]'
                  }
                >
                  {isSolving
                    ? '—'
                    : summary.unreachableLevels.length > 0
                      ? t.cards.unreachable
                      : stageResults.length > 0
                        ? formatDurationDisplay(summary.totalSeconds)
                        : t.cards.unavailable}
                </span>
              </div>
            </div>
            </div>
          )}
        </section>

        {/* 4. Triple Production Columns: Woodlands, Mines & Farmlands */}
        <section
          aria-label="Production Plans"
          className={
            isDesktop
              ? 'grid min-h-0 flex-1 grid-cols-3 gap-[0.55cqw]'
              : 'grid grid-cols-1 gap-3 lg:grid-cols-3'
          }
        >
          {/* Left Panel: Plano de Produção — Woodlands (Bosque) */}
          <div
            ref={woodlandPanelRef}
            className={`hf-frame-forest ${
              isDesktop
                ? 'flex min-h-0 flex-col overflow-hidden rounded-[1.12cqw] border-[0.15cqw] p-[0.45cqw]'
                : 'flex flex-col overflow-hidden rounded-2xl border-2 p-2.5'
            } ${
              highlightedOrigin?.facility === 'Woodland'
                ? 'border-[#FFE17D] ring-2 ring-[#F5CF6B]/85'
                : 'border-[#C9963B]'
            }`}
          >
            {/* Title Bar */}
            <div
              className={
                isDesktop
                  ? 'mb-[0.32cqw] flex items-center justify-between gap-[0.35cqw] px-[0.2cqw]'
                  : 'mb-1.5 flex items-center justify-between gap-2 px-1'
              }
            >
              <div className={isDesktop ? 'flex min-w-0 items-center gap-[0.35cqw]' : 'flex min-w-0 items-center gap-2'}>
                <Trees
                  className={
                    isDesktop ? 'h-[0.98cqw] w-[0.98cqw] shrink-0 text-[#F1C154]' : 'h-4 w-4 shrink-0 text-[#F1C154]'
                  }
                />
                <h3
                  className={
                    isDesktop
                      ? 'hf-hero-title-gold truncate text-[1.15cqw] font-extrabold leading-none tracking-[0.04em]'
                      : 'hf-hero-title-gold text-lg font-extrabold tracking-wide'
                  }
                >
                  {t.woodlands.title}
                </h3>
              </div>
              {highlightedOrigin?.facility === 'Woodland' && (
                <span className="shrink-0 rounded-lg border border-[#F5CF6B]/80 bg-[#3B5317] px-2 py-0.5 font-serif-book text-[10px] font-bold text-[#FFF4DA]">
                  {highlightedOrigin.displayName}
                </span>
              )}
            </div>

            {/* Panoramic Forest Header with Overlaid Count Badge */}
            <div
              className={
                isDesktop
                  ? 'group/panel relative h-[4.1cqw] shrink-0 overflow-hidden rounded-t-[0.8cqw] border border-[#C49640]/75 bg-[#1b331d]'
                  : 'group/panel relative h-24 shrink-0 overflow-hidden rounded-t-xl border border-[#C49640]/75 bg-[#1b331d]'
              }
            >
              <img
                src={woodlandsPanoramaImg}
                alt={t.woodlands.title}
                className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover/panel:scale-[1.045]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#142817]/45 via-transparent to-transparent" />
              <div
                className={
                  isDesktop
                    ? 'absolute right-[0.45cqw] top-[0.42cqw] flex items-center gap-[0.28cqw] rounded-[0.58cqw] border border-[#DFB357] bg-[#122616]/90 px-[0.48cqw] py-[0.2cqw] text-[#FBF2DC] shadow-md backdrop-blur-xs'
                    : 'absolute right-2 top-2 flex items-center gap-1.5 rounded-xl border border-[#DFB357] bg-[#122616]/90 px-2.5 py-1 text-xs text-[#FBF2DC] shadow-md'
                }
              >
                <Trees
                  className={
                    isDesktop ? 'h-[0.76cqw] w-[0.76cqw] shrink-0 text-[#F2CB68]' : 'h-3.5 w-3.5 shrink-0 text-[#F2CB68]'
                  }
                />
                <span
                  className={
                    isDesktop
                      ? 'whitespace-nowrap font-serif-book text-[0.62cqw] font-semibold'
                      : 'whitespace-nowrap font-serif-book text-[11px] font-semibold'
                  }
                >
                  {t.woodlands.availablePrefix}:
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setWoodlandOverride(Math.max(0, displayedWoodlands - 1))}
                    disabled={displayedWoodlands <= 0}
                    aria-label="Decrease Woodlands"
                    className={
                      isDesktop
                        ? 'cursor-pointer rounded-md bg-[#233E26] p-0.5 text-[#F2CB68] transition-all duration-150 hover:bg-[#315435] active:scale-90 disabled:cursor-not-allowed disabled:opacity-35'
                        : 'flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-md bg-[#233E26] text-[#F2CB68] transition-all duration-150 hover:bg-[#315435] active:scale-90 disabled:cursor-not-allowed disabled:opacity-35'
                    }
                  >
                    <Minus className={isDesktop ? 'h-[0.58cqw] w-[0.58cqw]' : 'h-3.5 w-3.5'} />
                  </button>
                  <span
                    className={
                      isDesktop
                        ? 'min-w-[1.05cqw] text-center font-mono text-[0.68cqw] font-bold tabular-nums text-[#FFF4DA]'
                        : 'min-w-[1.2rem] text-center font-mono text-xs font-bold tabular-nums text-[#FFF4DA]'
                    }
                  >
                    {displayedWoodlands}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(defaultWoodlands, displayedWoodlands + 1);
                      setWoodlandOverride(next >= defaultWoodlands ? null : next);
                    }}
                    disabled={displayedWoodlands >= defaultWoodlands}
                    aria-label="Increase Woodlands"
                    className={
                      isDesktop
                        ? 'cursor-pointer rounded-md bg-[#233E26] p-0.5 text-[#F2CB68] transition-all duration-150 hover:bg-[#315435] active:scale-90 disabled:cursor-not-allowed disabled:opacity-35'
                        : 'flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-md bg-[#233E26] text-[#F2CB68] transition-all duration-150 hover:bg-[#315435] active:scale-90 disabled:cursor-not-allowed disabled:opacity-35'
                    }
                  >
                    <Plus className={isDesktop ? 'h-[0.58cqw] w-[0.58cqw]' : 'h-3.5 w-3.5'} />
                  </button>
                </div>
              </div>
            </div>

            {/* Woodlands Parchment Table (Desktop) / Cards (Mobile) */}
            {isDesktop ? (
              <div
                onScroll={() => setHoveredRow(null)}
                className="parchment-scroll hf-table-parchment min-h-0 flex-1 overflow-y-auto rounded-b-[0.8cqw] border-x border-b text-[#2F1708]"
              >
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 z-10 border-b border-[#AA7B3B]/70 bg-[#E6C485] font-serif-book text-[#381B08] shadow-[0_1px_0_rgba(255,248,225,0.5)]">
                  <tr className={isDesktop ? 'text-[0.58cqw]' : 'text-[11px]'}>
                    <th className={isDesktop ? 'px-[0.42cqw] py-[0.3cqw] font-bold' : 'px-2 py-1.5 font-bold'}>
                      {t.woodlands.treeCol}
                    </th>
                    <th className={isDesktop ? 'px-[0.24cqw] py-[0.3cqw] text-center font-bold' : 'px-1.5 py-1.5 text-center font-bold'}>
                      {t.woodlands.plotsCol}
                    </th>
                    <th className={isDesktop ? 'px-[0.26cqw] py-[0.26cqw] text-center font-bold' : 'px-1.5 py-1.5 text-center font-bold'}>
                      {renderPerCycleHeader(
                        isProfitMode
                          ? t.profitMode.woodlandsQtyPerCycleCol
                          : t.woodlands.woodPerCycleCol,
                      )}
                    </th>
                    <th className={isDesktop ? 'px-[0.26cqw] py-[0.3cqw] text-center font-bold' : 'px-1.5 py-1.5 text-center font-bold'}>
                      {t.woodlands.prodTimeCol}
                    </th>
                    <th className={isDesktop ? 'px-[0.26cqw] py-[0.3cqw] text-center font-bold' : 'px-1.5 py-1.5 text-center font-bold'}>
                      {t.woodlands.cyclesCol}
                    </th>
                    <th className={isDesktop ? 'px-[0.42cqw] py-[0.3cqw] text-right font-bold' : 'px-2 py-1.5 text-right font-bold'}>
                      {isProfitMode ? t.profitMode.woodlandsTotalGoalCol : t.woodlands.totalWoodCol}
                    </th>
                  </tr>
                </thead>
                <tbody className={isDesktop ? 'text-[0.65cqw]' : 'text-xs'}>
                  {displayedWoodlands <= 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center font-serif-book text-[#6A3F1A]">
                        {t.woodlands.lockedMsg}
                      </td>
                    </tr>
                  ) : summary.woodlandRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center font-serif-book text-[#6A3F1A]">
                        {isSolving ? '—' : t.woodlands.emptyMsg}
                      </td>
                    </tr>
                  ) : (
                    summary.woodlandRows.map((row) => {
                      const rowKey = `${row.itemId}-${row.cycleTimeSeconds}`;
                      const imgUrl =
                        EVOLUTION_ITEM_ICON_URLS[row.itemId] ??
                        catalog.itemImageUrls[row.itemId] ??
                        EVOLUTION_ITEM_ICON_URLS[baseItemName(row.itemId)] ??
                        catalog.itemImageUrls[baseItemName(row.itemId)];
                      const displayName = resolveEvolutionItemName(
                        row.itemId,
                        language,
                        catalog.displayNames,
                        ptCatalogNames,
                      );
                      const isRowHighlighted =
                        highlightedOrigin?.facility === 'Woodland' &&
                        baseItemName(row.itemId) === highlightedOrigin.itemId;
                      return (
                        <tr
                          key={rowKey}
                          tabIndex={0}
                          onMouseEnter={(e) =>
                            openRowTooltip(e.currentTarget, {
                              kind: 'woodland',
                              rowKey,
                              displayName,
                              plots: row.plots,
                              imgUrl,
                              explanation: row.explanation,
                            })
                          }
                          onMouseLeave={() => closeRowTooltip('woodland', rowKey)}
                          onFocus={(e) =>
                            openRowTooltip(e.currentTarget, {
                              kind: 'woodland',
                              rowKey,
                              displayName,
                              plots: row.plots,
                              imgUrl,
                              explanation: row.explanation,
                            })
                          }
                          onBlur={() => closeRowTooltip('woodland', rowKey)}
                          className={`group cursor-help border-b border-[#B78846]/35 transition-all duration-150 last:border-b-0 focus:outline-none ${
                            isRowHighlighted
                              ? 'hf-row-highlight-pulse bg-[#FFE596]/85 ring-1 ring-inset ring-[#B47A1E]'
                              : 'odd:bg-[#F7E8C7]/60 even:bg-[#EED39E]/45 hover:bg-[#E4BD79]/55 hover:shadow-[inset_3px_0_0_#C9963B] focus:bg-[#E4BD79]/65'
                          }`}
                        >
                          <td className={isDesktop ? 'px-[0.42cqw] py-[0.3cqw]' : 'px-2 py-2'}>
                            <div className={isDesktop ? 'flex items-center gap-[0.38cqw]' : 'flex items-center gap-2'}>
                              {imgUrl ? (
                                <img
                                  src={imgUrl}
                                  alt={displayName}
                                  className={
                                    isDesktop
                                      ? 'h-[2.3cqw] w-[2.3cqw] shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(45,22,6,0.28)] transition-transform duration-150 group-hover:scale-110'
                                      : 'h-9 w-9 shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(45,22,6,0.28)] transition-transform duration-150 group-hover:scale-110'
                                  }
                                />
                              ) : (
                                <Trees
                                  className={
                                    isDesktop
                                      ? 'h-[1.8cqw] w-[1.8cqw] shrink-0 text-[#6F4C16]'
                                      : 'h-7 w-7 shrink-0 text-[#6F4C16]'
                                  }
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 font-serif-book font-bold text-[#2B1406]">
                                  <span className="truncate">{displayName}</span>
                                  <Info
                                    className={
                                      isDesktop
                                        ? 'h-[0.65cqw] w-[0.65cqw] shrink-0 text-[#7B4D1E] opacity-50 transition-opacity group-hover:opacity-100'
                                        : 'h-3 w-3 shrink-0 text-[#7B4D1E] opacity-50 transition-opacity group-hover:opacity-100'
                                    }
                                    aria-hidden="true"
                                  />
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className={isDesktop ? 'px-[0.26cqw] py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]' : 'px-1.5 py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]'}>
                            {row.plots}×
                          </td>
                          <td className={isDesktop ? 'px-[0.26cqw] py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]' : 'px-1.5 py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]'}>
                            {formatNumberLocale(
                              isProfitMode && row.mainYieldPerCycle > 0
                                ? row.mainYieldPerCycle
                                : row.woodPerCycle,
                              language,
                            )}
                          </td>
                          <td className={isDesktop ? 'whitespace-nowrap px-[0.26cqw] py-1 text-center font-serif-book font-semibold tabular-nums text-[#45240D]' : 'whitespace-nowrap px-1.5 py-1 text-center font-serif-book font-semibold tabular-nums text-[#45240D]'}>
                            {formatCycleDuration(row.cycleTimeSeconds)}
                          </td>
                          <td className={isDesktop ? 'px-[0.26cqw] py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]' : 'px-1.5 py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]'}>
                            {formatNumberLocale(row.cycles, language)}
                          </td>
                          <td
                            className={
                              isDesktop
                                ? 'px-[0.42cqw] py-[0.3cqw] text-right font-serif-book font-bold tabular-nums text-[#2B1406]'
                                : 'px-2 py-2 text-right font-serif-book font-bold tabular-nums text-[#2B1406]'
                            }
                          >
                            {formatNumberLocale(
                              isProfitMode && row.mainYieldTotal > 0
                                ? row.mainYieldTotal
                                : row.totalWood,
                              language,
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              </div>
            ) : (
              <div
                onScroll={() => setHoveredRow(null)}
                className="parchment-scroll hf-table-parchment max-h-72 divide-y divide-[#B78846]/35 overflow-y-auto rounded-b-xl border-x border-b text-[#2F1708]"
              >
                {displayedWoodlands <= 0 ? (
                  <div className="px-4 py-6 text-center font-serif-book text-xs text-[#6A3F1A]">
                    {t.woodlands.lockedMsg}
                  </div>
                ) : summary.woodlandRows.length === 0 ? (
                  <div className="px-4 py-6 text-center font-serif-book text-xs text-[#6A3F1A]">
                    {isSolving ? '—' : t.woodlands.emptyMsg}
                  </div>
                ) : (
                  summary.woodlandRows.map((row) => {
                    const rowKey = `${row.itemId}-${row.cycleTimeSeconds}`;
                    const imgUrl =
                      EVOLUTION_ITEM_ICON_URLS[row.itemId] ??
                      catalog.itemImageUrls[row.itemId] ??
                      EVOLUTION_ITEM_ICON_URLS[baseItemName(row.itemId)] ??
                      catalog.itemImageUrls[baseItemName(row.itemId)];
                    const displayName = resolveEvolutionItemName(
                      row.itemId,
                      language,
                      catalog.displayNames,
                      ptCatalogNames,
                    );
                    const isRowHighlighted =
                      highlightedOrigin?.facility === 'Woodland' &&
                      baseItemName(row.itemId) === highlightedOrigin.itemId;
                    const isTooltipActive =
                      hoveredRow?.kind === 'woodland' && hoveredRow.rowKey === rowKey;
                    return (
                      <button
                        key={rowKey}
                        type="button"
                        onClick={(e) => {
                          if (isTooltipActive) {
                            closeRowTooltip('woodland', rowKey);
                          } else {
                            openRowTooltip(e.currentTarget, {
                              kind: 'woodland',
                              rowKey,
                              displayName,
                              plots: row.plots,
                              imgUrl,
                              explanation: row.explanation,
                            });
                          }
                        }}
                        className={`flex w-full cursor-pointer flex-col gap-1.5 px-2.5 py-2.5 text-left transition-colors ${
                          isRowHighlighted
                            ? 'hf-row-highlight-pulse bg-[#FFE596]/85 ring-1 ring-inset ring-[#B47A1E]'
                            : isTooltipActive
                              ? 'bg-[#E4BD79]/65'
                              : 'odd:bg-[#F7E8C7]/60 even:bg-[#EED39E]/45 active:bg-[#E4BD79]/55'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            {imgUrl ? (
                              <img
                                src={imgUrl}
                                alt={displayName}
                                className="h-9 w-9 shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(45,22,6,0.28)]"
                              />
                            ) : (
                              <Trees className="h-7 w-7 shrink-0 text-[#6F4C16]" />
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1 font-serif-book text-xs font-bold text-[#2B1406]">
                                <span className="truncate">{displayName}</span>
                                <Info className="h-3.5 w-3.5 shrink-0 text-[#7B4D1E] opacity-70" aria-hidden="true" />
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="text-[9px] font-semibold uppercase tracking-wide text-[#6B421D]">
                              {isProfitMode ? t.profitMode.woodlandsTotalGoalCol : t.woodlands.totalWoodCol}
                            </div>
                            <div className="font-serif-book text-sm font-bold tabular-nums text-[#2B1406]">
                              {formatNumberLocale(
                                isProfitMode && row.mainYieldTotal > 0
                                  ? row.mainYieldTotal
                                  : row.totalWood,
                                language,
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-[#E6C485]/45 px-2 py-1 text-center text-[11px]">
                          <div>
                            <div className="text-[9px] text-[#6B421D]">{t.woodlands.plotsCol}</div>
                            <div className="font-serif-book font-bold tabular-nums text-[#2B1406]">
                              {row.plots}×
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] text-[#6B421D]">
                              {renderPerCycleHeader(
                                isProfitMode
                                  ? t.profitMode.woodlandsQtyPerCycleCol
                                  : t.woodlands.woodPerCycleCol,
                              )}
                            </div>
                            <div className="font-serif-book font-bold tabular-nums text-[#2B1406]">
                              {formatNumberLocale(
                                isProfitMode && row.mainYieldPerCycle > 0
                                  ? row.mainYieldPerCycle
                                  : row.woodPerCycle,
                                language,
                              )}
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] text-[#6B421D]">{t.woodlands.prodTimeCol}</div>
                            <div className="font-serif-book font-semibold tabular-nums text-[#45240D]">
                              {formatCycleDuration(row.cycleTimeSeconds)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] text-[#6B421D]">{t.woodlands.cyclesCol}</div>
                            <div className="font-serif-book font-bold tabular-nums text-[#2B1406]">
                              {formatNumberLocale(row.cycles, language)}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Middle Panel: Plano de Produção — Mines (Minas) */}
          <div
            ref={minePanelRef}
            className={`hf-frame-forest ${
              isDesktop
                ? 'flex min-h-0 flex-col overflow-hidden rounded-[1.12cqw] border-[0.15cqw] p-[0.45cqw]'
                : 'flex flex-col overflow-hidden rounded-2xl border-2 p-2.5'
            } ${
              highlightedOrigin?.facility === 'Mine'
                ? 'border-[#FFE17D] ring-2 ring-[#F5CF6B]/85'
                : 'border-[#C9963B]'
            }`}
          >
            {/* Title Bar */}
            <div
              className={
                isDesktop
                  ? 'mb-[0.32cqw] flex items-center justify-between gap-[0.35cqw] px-[0.2cqw]'
                  : 'mb-1.5 flex items-center justify-between gap-2 px-1'
              }
            >
              <div className={isDesktop ? 'flex min-w-0 items-center gap-[0.35cqw]' : 'flex min-w-0 items-center gap-2'}>
                <Pickaxe
                  className={
                    isDesktop ? 'h-[0.98cqw] w-[0.98cqw] shrink-0 text-[#E7BE65]' : 'h-4 w-4 shrink-0 text-[#E7BE65]'
                  }
                />
                <h3
                  className={
                    isDesktop
                      ? 'hf-hero-title-gold truncate text-[1.15cqw] font-extrabold leading-none tracking-[0.04em]'
                      : 'hf-hero-title-gold text-lg font-extrabold tracking-wide'
                  }
                >
                  {t.mines.title}
                </h3>
              </div>
              {highlightedOrigin?.facility === 'Mine' && (
                <span className="shrink-0 rounded-lg border border-[#F5CF6B]/80 bg-[#3B5317] px-2 py-0.5 font-serif-book text-[10px] font-bold text-[#FFF4DA]">
                  {highlightedOrigin.displayName}
                </span>
              )}
            </div>

            {/* Panoramic Mines Header with Overlaid Count Badge */}
            <div
              className={
                isDesktop
                  ? 'group/panel relative h-[4.1cqw] shrink-0 overflow-hidden rounded-t-[0.8cqw] border border-[#C49640]/75 bg-[#2a2216]'
                  : 'group/panel relative h-24 shrink-0 overflow-hidden rounded-t-xl border border-[#C49640]/75 bg-[#2a2216]'
              }
            >
              <img
                src={minesPanoramaImg}
                alt={t.mines.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover/panel:scale-[1.045]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#142817]/45 via-transparent to-transparent" />
              <div
                className={
                  isDesktop
                    ? 'absolute right-[0.45cqw] top-[0.42cqw] flex items-center gap-[0.28cqw] rounded-[0.58cqw] border border-[#DFB357] bg-[#122616]/90 px-[0.48cqw] py-[0.2cqw] text-[#FBF2DC] shadow-md backdrop-blur-xs'
                    : 'absolute right-2 top-2 flex items-center gap-1.5 rounded-xl border border-[#DFB357] bg-[#122616]/90 px-2.5 py-1 text-xs text-[#FBF2DC] shadow-md'
                }
              >
                <Pickaxe
                  className={
                    isDesktop ? 'h-[0.76cqw] w-[0.76cqw] shrink-0 text-[#F2CB68]' : 'h-3.5 w-3.5 shrink-0 text-[#F2CB68]'
                  }
                />
                <span
                  className={
                    isDesktop
                      ? 'whitespace-nowrap font-serif-book text-[0.62cqw] font-semibold'
                      : 'whitespace-nowrap font-serif-book text-[11px] font-semibold'
                  }
                >
                  {t.mines.availablePrefix}:
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setMineOverride(Math.max(0, displayedMines - 1))}
                    disabled={displayedMines <= 0}
                    aria-label="Decrease Mines"
                    className={
                      isDesktop
                        ? 'cursor-pointer rounded-md bg-[#233E26] p-0.5 text-[#F2CB68] transition-all duration-150 hover:bg-[#315435] active:scale-90 disabled:cursor-not-allowed disabled:opacity-35'
                        : 'flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-md bg-[#233E26] text-[#F2CB68] transition-all duration-150 hover:bg-[#315435] active:scale-90 disabled:cursor-not-allowed disabled:opacity-35'
                    }
                  >
                    <Minus className={isDesktop ? 'h-[0.58cqw] w-[0.58cqw]' : 'h-3.5 w-3.5'} />
                  </button>
                  <span
                    className={
                      isDesktop
                        ? 'min-w-[1.05cqw] text-center font-mono text-[0.68cqw] font-bold tabular-nums text-[#FFF4DA]'
                        : 'min-w-[1.2rem] text-center font-mono text-xs font-bold tabular-nums text-[#FFF4DA]'
                    }
                  >
                    {displayedMines}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(defaultMines, displayedMines + 1);
                      setMineOverride(next >= defaultMines ? null : next);
                    }}
                    disabled={displayedMines >= defaultMines}
                    aria-label="Increase Mines"
                    className={
                      isDesktop
                        ? 'cursor-pointer rounded-md bg-[#233E26] p-0.5 text-[#F2CB68] transition-all duration-150 hover:bg-[#315435] active:scale-90 disabled:cursor-not-allowed disabled:opacity-35'
                        : 'flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-md bg-[#233E26] text-[#F2CB68] transition-all duration-150 hover:bg-[#315435] active:scale-90 disabled:cursor-not-allowed disabled:opacity-35'
                    }
                  >
                    <Plus className={isDesktop ? 'h-[0.58cqw] w-[0.58cqw]' : 'h-3.5 w-3.5'} />
                  </button>
                </div>
              </div>
            </div>

            {/* Mines Parchment Table (Desktop) / Cards (Mobile) */}
            {isDesktop ? (
              <div
                onScroll={() => setHoveredRow(null)}
                className="parchment-scroll hf-table-parchment min-h-0 flex-1 overflow-y-auto rounded-b-[0.8cqw] border-x border-b text-[#2F1708]"
              >
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 z-10 border-b border-[#AA7B3B]/70 bg-[#E6C485] font-serif-book text-[#381B08] shadow-[0_1px_0_rgba(255,248,225,0.5)]">
                  <tr className={isDesktop ? 'text-[0.58cqw]' : 'text-[11px]'}>
                    <th className={isDesktop ? 'px-[0.42cqw] py-[0.3cqw] font-bold' : 'px-2 py-1.5 font-bold'}>
                      {t.mines.oreCol}
                    </th>
                    <th className={isDesktop ? 'px-[0.24cqw] py-[0.3cqw] text-center font-bold' : 'px-1.5 py-1.5 text-center font-bold'}>
                      {t.mines.plotsCol}
                    </th>
                    <th className={isDesktop ? 'px-[0.26cqw] py-[0.26cqw] text-center font-bold' : 'px-1.5 py-1.5 text-center font-bold'}>
                      {renderPerCycleHeader(
                        isProfitMode
                          ? t.profitMode.minesQtyPerCycleCol
                          : t.mines.sandPerCycleCol,
                      )}
                    </th>
                    <th className={isDesktop ? 'px-[0.26cqw] py-[0.3cqw] text-center font-bold' : 'px-1.5 py-1.5 text-center font-bold'}>
                      {t.mines.prodTimeCol}
                    </th>
                    <th className={isDesktop ? 'px-[0.26cqw] py-[0.3cqw] text-center font-bold' : 'px-1.5 py-1.5 text-center font-bold'}>
                      {t.mines.cyclesCol}
                    </th>
                    <th className={isDesktop ? 'px-[0.42cqw] py-[0.3cqw] text-right font-bold' : 'px-2 py-1.5 text-right font-bold'}>
                      {isProfitMode ? t.profitMode.minesTotalGoalCol : t.mines.totalSandCol}
                    </th>
                  </tr>
                </thead>
                <tbody className={isDesktop ? 'text-[0.65cqw]' : 'text-xs'}>
                  {displayedMines <= 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center font-serif-book text-[#6A3F1A]">
                        {t.mines.lockedMsg}
                      </td>
                    </tr>
                  ) : summary.mineRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center font-serif-book text-[#6A3F1A]">
                        {isSolving ? '—' : t.mines.emptyMsg}
                      </td>
                    </tr>
                  ) : (
                    summary.mineRows.map((row) => {
                      const rowKey = `${row.itemId}-${row.cycleTimeSeconds}`;
                      const imgUrl =
                        EVOLUTION_ITEM_ICON_URLS[row.itemId] ??
                        catalog.itemImageUrls[row.itemId] ??
                        EVOLUTION_ITEM_ICON_URLS[baseItemName(row.itemId)] ??
                        catalog.itemImageUrls[baseItemName(row.itemId)];
                      const displayName = resolveEvolutionItemName(
                        row.itemId,
                        language,
                        catalog.displayNames,
                        ptCatalogNames,
                      );
                      const isRowHighlighted =
                        highlightedOrigin?.facility === 'Mine' &&
                        baseItemName(row.itemId) === highlightedOrigin.itemId;
                      return (
                        <tr
                          key={rowKey}
                          tabIndex={0}
                          onMouseEnter={(e) =>
                            openRowTooltip(e.currentTarget, {
                              kind: 'mine',
                              rowKey,
                              displayName,
                              plots: row.plots,
                              imgUrl,
                              explanation: row.explanation,
                            })
                          }
                          onMouseLeave={() => closeRowTooltip('mine', rowKey)}
                          onFocus={(e) =>
                            openRowTooltip(e.currentTarget, {
                              kind: 'mine',
                              rowKey,
                              displayName,
                              plots: row.plots,
                              imgUrl,
                              explanation: row.explanation,
                            })
                          }
                          onBlur={() => closeRowTooltip('mine', rowKey)}
                          className={`group cursor-help border-b border-[#B78846]/35 transition-all duration-150 last:border-b-0 focus:outline-none ${
                            isRowHighlighted
                              ? 'hf-row-highlight-pulse bg-[#FFE596]/85 ring-1 ring-inset ring-[#B47A1E]'
                              : 'odd:bg-[#F7E8C7]/60 even:bg-[#EED39E]/45 hover:bg-[#E4BD79]/55 hover:shadow-[inset_3px_0_0_#C9963B] focus:bg-[#E4BD79]/65'
                          }`}
                        >
                          <td className={isDesktop ? 'px-[0.42cqw] py-[0.3cqw]' : 'px-2 py-2'}>
                            <div className={isDesktop ? 'flex items-center gap-[0.38cqw]' : 'flex items-center gap-2'}>
                              {imgUrl ? (
                                <img
                                  src={imgUrl}
                                  alt={displayName}
                                  className={
                                    isDesktop
                                      ? 'h-[2.3cqw] w-[2.3cqw] shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(45,22,6,0.28)] transition-transform duration-150 group-hover:scale-110'
                                      : 'h-9 w-9 shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(45,22,6,0.28)] transition-transform duration-150 group-hover:scale-110'
                                  }
                                />
                              ) : (
                                <Pickaxe
                                  className={
                                    isDesktop
                                      ? 'h-[1.8cqw] w-[1.8cqw] shrink-0 text-[#6F4C16]'
                                      : 'h-7 w-7 shrink-0 text-[#6F4C16]'
                                  }
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 font-serif-book font-bold text-[#2B1406]">
                                  <span className="truncate">{displayName}</span>
                                  <Info
                                    className={
                                      isDesktop
                                        ? 'h-[0.65cqw] w-[0.65cqw] shrink-0 text-[#7B4D1E] opacity-50 transition-opacity group-hover:opacity-100'
                                        : 'h-3 w-3 shrink-0 text-[#7B4D1E] opacity-50 transition-opacity group-hover:opacity-100'
                                    }
                                    aria-hidden="true"
                                  />
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className={isDesktop ? 'px-[0.26cqw] py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]' : 'px-1.5 py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]'}>
                            {row.plots}×
                          </td>
                          <td className={isDesktop ? 'px-[0.26cqw] py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]' : 'px-1.5 py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]'}>
                            {formatNumberLocale(
                              isProfitMode && row.mainYieldPerCycle > 0
                                ? row.mainYieldPerCycle
                                : row.sandPerCycle,
                              language,
                            )}
                          </td>
                          <td className={isDesktop ? 'whitespace-nowrap px-[0.26cqw] py-1 text-center font-serif-book font-semibold tabular-nums text-[#45240D]' : 'whitespace-nowrap px-1.5 py-1 text-center font-serif-book font-semibold tabular-nums text-[#45240D]'}>
                            {formatCycleDuration(row.cycleTimeSeconds)}
                          </td>
                          <td className={isDesktop ? 'px-[0.26cqw] py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]' : 'px-1.5 py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]'}>
                            {formatNumberLocale(row.cycles, language)}
                          </td>
                          <td
                            className={
                              isDesktop
                                ? 'px-[0.42cqw] py-[0.3cqw] text-right font-serif-book font-bold tabular-nums text-[#2B1406]'
                                : 'px-2 py-2 text-right font-serif-book font-bold tabular-nums text-[#2B1406]'
                            }
                          >
                            {formatNumberLocale(
                              isProfitMode && row.mainYieldTotal > 0
                                ? row.mainYieldTotal
                                : row.totalSand,
                              language,
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              </div>
            ) : (
              <div
                onScroll={() => setHoveredRow(null)}
                className="parchment-scroll hf-table-parchment max-h-72 divide-y divide-[#B78846]/35 overflow-y-auto rounded-b-xl border-x border-b text-[#2F1708]"
              >
                {displayedMines <= 0 ? (
                  <div className="px-4 py-6 text-center font-serif-book text-xs text-[#6A3F1A]">
                    {t.mines.lockedMsg}
                  </div>
                ) : summary.mineRows.length === 0 ? (
                  <div className="px-4 py-6 text-center font-serif-book text-xs text-[#6A3F1A]">
                    {isSolving ? '—' : t.mines.emptyMsg}
                  </div>
                ) : (
                  summary.mineRows.map((row) => {
                    const rowKey = `${row.itemId}-${row.cycleTimeSeconds}`;
                    const imgUrl =
                      EVOLUTION_ITEM_ICON_URLS[row.itemId] ??
                      catalog.itemImageUrls[row.itemId] ??
                      EVOLUTION_ITEM_ICON_URLS[baseItemName(row.itemId)] ??
                      catalog.itemImageUrls[baseItemName(row.itemId)];
                    const displayName = resolveEvolutionItemName(
                      row.itemId,
                      language,
                      catalog.displayNames,
                      ptCatalogNames,
                    );
                    const isRowHighlighted =
                      highlightedOrigin?.facility === 'Mine' &&
                      baseItemName(row.itemId) === highlightedOrigin.itemId;
                    const isTooltipActive =
                      hoveredRow?.kind === 'mine' && hoveredRow.rowKey === rowKey;
                    return (
                      <button
                        key={rowKey}
                        type="button"
                        onClick={(e) => {
                          if (isTooltipActive) {
                            closeRowTooltip('mine', rowKey);
                          } else {
                            openRowTooltip(e.currentTarget, {
                              kind: 'mine',
                              rowKey,
                              displayName,
                              plots: row.plots,
                              imgUrl,
                              explanation: row.explanation,
                            });
                          }
                        }}
                        className={`flex w-full cursor-pointer flex-col gap-1.5 px-2.5 py-2.5 text-left transition-colors ${
                          isRowHighlighted
                            ? 'hf-row-highlight-pulse bg-[#FFE596]/85 ring-1 ring-inset ring-[#B47A1E]'
                            : isTooltipActive
                              ? 'bg-[#E4BD79]/65'
                              : 'odd:bg-[#F7E8C7]/60 even:bg-[#EED39E]/45 active:bg-[#E4BD79]/55'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            {imgUrl ? (
                              <img
                                src={imgUrl}
                                alt={displayName}
                                className="h-9 w-9 shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(45,22,6,0.28)]"
                              />
                            ) : (
                              <Pickaxe className="h-7 w-7 shrink-0 text-[#6F4C16]" />
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1 font-serif-book text-xs font-bold text-[#2B1406]">
                                <span className="truncate">{displayName}</span>
                                <Info className="h-3.5 w-3.5 shrink-0 text-[#7B4D1E] opacity-70" aria-hidden="true" />
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="text-[9px] font-semibold uppercase tracking-wide text-[#6B421D]">
                              {isProfitMode ? t.profitMode.minesTotalGoalCol : t.mines.totalSandCol}
                            </div>
                            <div className="font-serif-book text-sm font-bold tabular-nums text-[#2B1406]">
                              {formatNumberLocale(
                                isProfitMode && row.mainYieldTotal > 0
                                  ? row.mainYieldTotal
                                  : row.totalSand,
                                language,
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-[#E6C485]/45 px-2 py-1 text-center text-[11px]">
                          <div>
                            <div className="text-[9px] text-[#6B421D]">{t.mines.plotsCol}</div>
                            <div className="font-serif-book font-bold tabular-nums text-[#2B1406]">
                              {row.plots}×
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] text-[#6B421D]">
                              {renderPerCycleHeader(
                                isProfitMode
                                  ? t.profitMode.minesQtyPerCycleCol
                                  : t.mines.sandPerCycleCol,
                              )}
                            </div>
                            <div className="font-serif-book font-bold tabular-nums text-[#2B1406]">
                              {formatNumberLocale(
                                isProfitMode && row.mainYieldPerCycle > 0
                                  ? row.mainYieldPerCycle
                                  : row.sandPerCycle,
                                language,
                              )}
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] text-[#6B421D]">{t.mines.prodTimeCol}</div>
                            <div className="font-serif-book font-semibold tabular-nums text-[#45240D]">
                              {formatCycleDuration(row.cycleTimeSeconds)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] text-[#6B421D]">{t.mines.cyclesCol}</div>
                            <div className="font-serif-book font-bold tabular-nums text-[#2B1406]">
                              {formatNumberLocale(row.cycles, language)}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Right Panel: Plano de Produção — Farmlands (Fazenda) */}
          <div
            ref={farmlandPanelRef}
            className={`hf-frame-forest ${
              isDesktop
                ? 'flex min-h-0 flex-col overflow-hidden rounded-[1.12cqw] border-[0.15cqw] p-[0.45cqw]'
                : 'flex flex-col overflow-hidden rounded-2xl border-2 p-2.5'
            } ${
              highlightedOrigin?.facility === 'Farmland'
                ? 'border-[#FFE17D] ring-2 ring-[#F5CF6B]/85'
                : 'border-[#C9963B]'
            }`}
          >
            {/* Title Bar */}
            <div
              className={
                isDesktop
                  ? 'mb-[0.32cqw] flex items-center justify-between gap-[0.35cqw] px-[0.2cqw]'
                  : 'mb-1.5 flex items-center justify-between gap-2 px-1'
              }
            >
              <div className={isDesktop ? 'flex min-w-0 items-center gap-[0.35cqw]' : 'flex min-w-0 items-center gap-2'}>
                <Sprout
                  className={
                    isDesktop ? 'h-[0.98cqw] w-[0.98cqw] shrink-0 text-[#8CE258]' : 'h-4 w-4 shrink-0 text-[#8CE258]'
                  }
                />
                <h3
                  className={
                    isDesktop
                      ? 'hf-hero-title-gold truncate text-[1.15cqw] font-extrabold leading-none tracking-[0.04em]'
                      : 'hf-hero-title-gold text-lg font-extrabold tracking-wide'
                  }
                >
                  {t.farmlands.title}
                </h3>
              </div>
              {highlightedOrigin?.facility === 'Farmland' && (
                <span className="shrink-0 rounded-lg border border-[#F5CF6B]/80 bg-[#3B5317] px-2 py-0.5 font-serif-book text-[10px] font-bold text-[#FFF4DA]">
                  {highlightedOrigin.displayName}
                </span>
              )}
            </div>

            {/* Panoramic Farm Header with Overlaid Count Badge */}
            <div
              className={
                isDesktop
                  ? 'group/panel relative h-[4.1cqw] shrink-0 overflow-hidden rounded-t-[0.8cqw] border border-[#C49640]/75 bg-[#203318]'
                  : 'group/panel relative h-24 shrink-0 overflow-hidden rounded-t-xl border border-[#C49640]/75 bg-[#203318]'
              }
            >
              <img
                src={farmlandsPanoramaImg}
                alt={t.farmlands.title}
                className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover/panel:scale-[1.045]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#142817]/45 via-transparent to-transparent" />
              <div
                className={
                  isDesktop
                    ? 'absolute right-[0.45cqw] top-[0.42cqw] flex items-center gap-[0.28cqw] rounded-[0.58cqw] border border-[#DFB357] bg-[#122616]/90 px-[0.48cqw] py-[0.2cqw] text-[#FBF2DC] shadow-md backdrop-blur-xs'
                    : 'absolute right-2 top-2 flex items-center gap-1.5 rounded-xl border border-[#DFB357] bg-[#122616]/90 px-2.5 py-1 text-xs text-[#FBF2DC] shadow-md'
                }
              >
                <Compass
                  className={
                    isDesktop ? 'h-[0.76cqw] w-[0.76cqw] shrink-0 text-[#F2CB68]' : 'h-3.5 w-3.5 shrink-0 text-[#F2CB68]'
                  }
                />
                <span
                  className={
                    isDesktop
                      ? 'whitespace-nowrap font-serif-book text-[0.62cqw] font-semibold'
                      : 'whitespace-nowrap font-serif-book text-[11px] font-semibold'
                  }
                >
                  {t.farmlands.availablePrefix}:
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setFarmlandOverride(Math.max(0, displayedFarmlands - 1))}
                    disabled={displayedFarmlands <= 0}
                    aria-label="Decrease Farmlands"
                    className={
                      isDesktop
                        ? 'cursor-pointer rounded-md bg-[#233E26] p-0.5 text-[#F2CB68] transition-all duration-150 hover:bg-[#315435] active:scale-90 disabled:cursor-not-allowed disabled:opacity-35'
                        : 'flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-md bg-[#233E26] text-[#F2CB68] transition-all duration-150 hover:bg-[#315435] active:scale-90 disabled:cursor-not-allowed disabled:opacity-35'
                    }
                  >
                    <Minus className={isDesktop ? 'h-[0.58cqw] w-[0.58cqw]' : 'h-3.5 w-3.5'} />
                  </button>
                  <span
                    className={
                      isDesktop
                        ? 'min-w-[1.05cqw] text-center font-mono text-[0.68cqw] font-bold tabular-nums text-[#FFF4DA]'
                        : 'min-w-[1.2rem] text-center font-mono text-xs font-bold tabular-nums text-[#FFF4DA]'
                    }
                  >
                    {displayedFarmlands}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(defaultFarmlands, displayedFarmlands + 1);
                      setFarmlandOverride(next >= defaultFarmlands ? null : next);
                    }}
                    disabled={displayedFarmlands >= defaultFarmlands}
                    aria-label="Increase Farmlands"
                    className={
                      isDesktop
                        ? 'cursor-pointer rounded-md bg-[#233E26] p-0.5 text-[#F2CB68] transition-all duration-150 hover:bg-[#315435] active:scale-90 disabled:cursor-not-allowed disabled:opacity-35'
                        : 'flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-md bg-[#233E26] text-[#F2CB68] transition-all duration-150 hover:bg-[#315435] active:scale-90 disabled:cursor-not-allowed disabled:opacity-35'
                    }
                  >
                    <Plus className={isDesktop ? 'h-[0.58cqw] w-[0.58cqw]' : 'h-3.5 w-3.5'} />
                  </button>
                </div>
              </div>
            </div>

            {/* Farmlands Parchment Table (Desktop) / Cards (Mobile) */}
            {isDesktop ? (
              <div
                onScroll={() => setHoveredRow(null)}
                className="parchment-scroll hf-table-parchment min-h-0 flex-1 overflow-y-auto rounded-b-[0.8cqw] border-x border-b text-[#2F1708]"
              >
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 z-10 border-b border-[#AA7B3B]/70 bg-[#E6C485] font-serif-book text-[#381B08] shadow-[0_1px_0_rgba(255,248,225,0.5)]">
                  <tr className={isDesktop ? 'text-[0.58cqw]' : 'text-[11px]'}>
                    <th className={isDesktop ? 'px-[0.42cqw] py-[0.3cqw] font-bold' : 'px-2 py-1.5 font-bold'}>
                      {t.farmlands.cropCol}
                    </th>
                    <th className={isDesktop ? 'px-[0.24cqw] py-[0.3cqw] text-center font-bold' : 'px-1.5 py-1.5 text-center font-bold'}>
                      {t.farmlands.plotsCol}
                    </th>
                    <th className={isDesktop ? 'px-[0.26cqw] py-[0.26cqw] text-center font-bold' : 'px-1.5 py-1.5 text-center font-bold'}>
                      {renderPerCycleHeader(t.farmlands.qtyPerCycleCol)}
                    </th>
                    <th className={isDesktop ? 'px-[0.26cqw] py-[0.3cqw] text-center font-bold' : 'px-1.5 py-1.5 text-center font-bold'}>
                      {t.farmlands.growTimeCol}
                    </th>
                    <th className={isDesktop ? 'px-[0.26cqw] py-[0.3cqw] text-center font-bold' : 'px-1.5 py-1.5 text-center font-bold'}>
                      {t.farmlands.cyclesCol}
                    </th>
                    <th className={isDesktop ? 'px-[0.42cqw] py-[0.3cqw] text-right font-bold' : 'px-2 py-1.5 text-right font-bold'}>
                      {isProfitMode ? t.profitMode.farmlandsGoalCol : t.farmlands.totalNeededCol}
                    </th>
                  </tr>
                </thead>
                <tbody className={isDesktop ? 'text-[0.65cqw]' : 'text-xs'}>
                  {displayedFarmlands <= 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center font-serif-book text-[#6A3F1A]">
                        {t.farmlands.lockedMsg}
                      </td>
                    </tr>
                  ) : summary.farmlandRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center font-serif-book text-[#6A3F1A]">
                        {isSolving ? '—' : t.farmlands.emptyMsg}
                      </td>
                    </tr>
                  ) : (
                    summary.farmlandRows.map((row) => {
                      const rowKey = `${row.itemId}-${row.cycleTimeSeconds}`;
                      const imgUrl =
                        EVOLUTION_ITEM_ICON_URLS[row.itemId] ??
                        catalog.itemImageUrls[row.itemId] ??
                        EVOLUTION_ITEM_ICON_URLS[baseItemName(row.itemId)] ??
                        catalog.itemImageUrls[baseItemName(row.itemId)];
                      const displayName = resolveEvolutionItemName(
                        row.itemId,
                        language,
                        catalog.displayNames,
                        ptCatalogNames,
                      );
                      const isRowHighlighted =
                        highlightedOrigin?.facility === 'Farmland' &&
                        baseItemName(row.itemId) === highlightedOrigin.itemId;
                      return (
                        <tr
                          key={rowKey}
                          tabIndex={0}
                          onMouseEnter={(e) =>
                            openRowTooltip(e.currentTarget, {
                              kind: 'farmland',
                              rowKey,
                              displayName,
                              plots: row.plots,
                              imgUrl,
                              explanation: row.explanation,
                            })
                          }
                          onMouseLeave={() => closeRowTooltip('farmland', rowKey)}
                          onFocus={(e) =>
                            openRowTooltip(e.currentTarget, {
                              kind: 'farmland',
                              rowKey,
                              displayName,
                              plots: row.plots,
                              imgUrl,
                              explanation: row.explanation,
                            })
                          }
                          onBlur={() => closeRowTooltip('farmland', rowKey)}
                          className={`group cursor-help border-b border-[#B78846]/35 transition-all duration-150 last:border-b-0 focus:outline-none ${
                            isRowHighlighted
                              ? 'hf-row-highlight-pulse bg-[#FFE596]/85 ring-1 ring-inset ring-[#B47A1E]'
                              : 'odd:bg-[#F7E8C7]/60 even:bg-[#EED39E]/45 hover:bg-[#E4BD79]/55 hover:shadow-[inset_3px_0_0_#C9963B] focus:bg-[#E4BD79]/65'
                          }`}
                        >
                          <td className={isDesktop ? 'px-[0.42cqw] py-[0.3cqw]' : 'px-2 py-2'}>
                            <div className={isDesktop ? 'flex items-center gap-[0.38cqw]' : 'flex items-center gap-2'}>
                              {imgUrl ? (
                                <img
                                  src={imgUrl}
                                  alt={displayName}
                                  className={
                                    isDesktop
                                      ? 'h-[2.3cqw] w-[2.3cqw] shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(45,22,6,0.28)] transition-transform duration-150 group-hover:scale-110'
                                      : 'h-9 w-9 shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(45,22,6,0.28)] transition-transform duration-150 group-hover:scale-110'
                                  }
                                />
                              ) : (
                                <Sprout
                                  className={
                                    isDesktop
                                      ? 'h-[1.8cqw] w-[1.8cqw] shrink-0 text-[#497B20]'
                                      : 'h-7 w-7 shrink-0 text-[#497B20]'
                                  }
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 font-serif-book font-bold text-[#2B1406]">
                                  <span className="truncate">{displayName}</span>
                                  <Info
                                    className={
                                      isDesktop
                                        ? 'h-[0.65cqw] w-[0.65cqw] shrink-0 text-[#7B4D1E] opacity-50 transition-opacity group-hover:opacity-100'
                                        : 'h-3 w-3 shrink-0 text-[#7B4D1E] opacity-50 transition-opacity group-hover:opacity-100'
                                    }
                                    aria-hidden="true"
                                  />
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className={isDesktop ? 'px-[0.26cqw] py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]' : 'px-1.5 py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]'}>
                            {row.plots}×
                          </td>
                          <td className={isDesktop ? 'px-[0.26cqw] py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]' : 'px-1.5 py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]'}>
                            {formatNumberLocale(row.qtyPerCycle, language)}
                          </td>
                          <td className={isDesktop ? 'whitespace-nowrap px-[0.26cqw] py-1 text-center font-serif-book font-semibold tabular-nums text-[#45240D]' : 'whitespace-nowrap px-1.5 py-1 text-center font-serif-book font-semibold tabular-nums text-[#45240D]'}>
                            {formatCycleDuration(row.cycleTimeSeconds)}
                          </td>
                          <td className={isDesktop ? 'px-[0.26cqw] py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]' : 'px-1.5 py-1 text-center font-serif-book font-bold tabular-nums text-[#2B1406]'}>
                            {formatNumberLocale(row.cycles, language)}
                          </td>
                          <td
                            className={
                              isDesktop
                                ? 'px-[0.42cqw] py-[0.3cqw] text-right font-serif-book font-bold tabular-nums text-[#2B1406]'
                                : 'px-2 py-2 text-right font-serif-book font-bold tabular-nums text-[#2B1406]'
                            }
                          >
                            {formatNumberLocale(row.totalNeeded, language)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              </div>
            ) : (
              <div
                onScroll={() => setHoveredRow(null)}
                className="parchment-scroll hf-table-parchment max-h-72 divide-y divide-[#B78846]/35 overflow-y-auto rounded-b-xl border-x border-b text-[#2F1708]"
              >
                {displayedFarmlands <= 0 ? (
                  <div className="px-4 py-6 text-center font-serif-book text-xs text-[#6A3F1A]">
                    {t.farmlands.lockedMsg}
                  </div>
                ) : summary.farmlandRows.length === 0 ? (
                  <div className="px-4 py-6 text-center font-serif-book text-xs text-[#6A3F1A]">
                    {isSolving ? '—' : t.farmlands.emptyMsg}
                  </div>
                ) : (
                  summary.farmlandRows.map((row) => {
                    const rowKey = `${row.itemId}-${row.cycleTimeSeconds}`;
                    const imgUrl =
                      EVOLUTION_ITEM_ICON_URLS[row.itemId] ??
                      catalog.itemImageUrls[row.itemId] ??
                      EVOLUTION_ITEM_ICON_URLS[baseItemName(row.itemId)] ??
                      catalog.itemImageUrls[baseItemName(row.itemId)];
                    const displayName = resolveEvolutionItemName(
                      row.itemId,
                      language,
                      catalog.displayNames,
                      ptCatalogNames,
                    );
                    const isRowHighlighted =
                      highlightedOrigin?.facility === 'Farmland' &&
                      baseItemName(row.itemId) === highlightedOrigin.itemId;
                    const isTooltipActive =
                      hoveredRow?.kind === 'farmland' && hoveredRow.rowKey === rowKey;
                    return (
                      <button
                        key={rowKey}
                        type="button"
                        onClick={(e) => {
                          if (isTooltipActive) {
                            closeRowTooltip('farmland', rowKey);
                          } else {
                            openRowTooltip(e.currentTarget, {
                              kind: 'farmland',
                              rowKey,
                              displayName,
                              plots: row.plots,
                              imgUrl,
                              explanation: row.explanation,
                            });
                          }
                        }}
                        className={`flex w-full cursor-pointer flex-col gap-1.5 px-2.5 py-2.5 text-left transition-colors ${
                          isRowHighlighted
                            ? 'hf-row-highlight-pulse bg-[#FFE596]/85 ring-1 ring-inset ring-[#B47A1E]'
                            : isTooltipActive
                              ? 'bg-[#E4BD79]/65'
                              : 'odd:bg-[#F7E8C7]/60 even:bg-[#EED39E]/45 active:bg-[#E4BD79]/55'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            {imgUrl ? (
                              <img
                                src={imgUrl}
                                alt={displayName}
                                className="h-9 w-9 shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(45,22,6,0.28)]"
                              />
                            ) : (
                              <Sprout className="h-7 w-7 shrink-0 text-[#497B20]" />
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1 font-serif-book text-xs font-bold text-[#2B1406]">
                                <span className="truncate">{displayName}</span>
                                <Info className="h-3.5 w-3.5 shrink-0 text-[#7B4D1E] opacity-70" aria-hidden="true" />
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="text-[9px] font-semibold uppercase tracking-wide text-[#6B421D]">
                              {isProfitMode ? t.profitMode.farmlandsGoalCol : t.farmlands.totalNeededCol}
                            </div>
                            <div className="font-serif-book text-sm font-bold tabular-nums text-[#2B1406]">
                              {formatNumberLocale(row.totalNeeded, language)}
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-[#E6C485]/45 px-2 py-1 text-center text-[11px]">
                          <div>
                            <div className="text-[9px] text-[#6B421D]">{t.farmlands.plotsCol}</div>
                            <div className="font-serif-book font-bold tabular-nums text-[#2B1406]">
                              {row.plots}×
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] text-[#6B421D]">
                              {renderPerCycleHeader(t.farmlands.qtyPerCycleCol)}
                            </div>
                            <div className="font-serif-book font-bold tabular-nums text-[#2B1406]">
                              {formatNumberLocale(row.qtyPerCycle, language)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] text-[#6B421D]">{t.farmlands.growTimeCol}</div>
                            <div className="font-serif-book font-semibold tabular-nums text-[#45240D]">
                              {formatCycleDuration(row.cycleTimeSeconds)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] text-[#6B421D]">{t.farmlands.cyclesCol}</div>
                            <div className="font-serif-book font-bold tabular-nums text-[#2B1406]">
                              {formatNumberLocale(row.cycles, language)}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </section>

        {solveError && (
          <div className="hf-alert-parchment flex shrink-0 items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-semibold text-[#8A1F14]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="truncate">{solveError}</span>
          </div>
        )}
      </div>

      {/* Floating Parchment/Forest Explanation Popover on Row Hover */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {hoveredRow &&
              (() => {
                const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
                const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
                const tooltipW = Math.min(370, Math.max(250, vw - 24));
                const rawLeft = hoveredRow.anchorRect.left + hoveredRow.anchorRect.width * 0.12;
                const clampedLeft = Math.max(12, Math.min(vw - tooltipW - 12, rawLeft));
                const placeAbove = hoveredRow.anchorRect.top > vh * 0.54;
                const positionStyle: CSSProperties = placeAbove
                  ? {
                      left: clampedLeft,
                      bottom: vh - hoveredRow.anchorRect.top + 8,
                      width: tooltipW,
                    }
                  : {
                      left: clampedLeft,
                      top: hoveredRow.anchorRect.bottom + 8,
                      width: tooltipW,
                    };

                const { explanation } = hoveredRow;
                const woodTargetsText =
                  explanation.woodTargets.length > 0
                    ? explanation.woodTargets
                        .map((id) =>
                          resolveEvolutionItemName(id, language, catalog.displayNames, ptCatalogNames),
                        )
                        .join(', ')
                    : null;
                const stoneTargetsText =
                  explanation.stoneTargets.length > 0
                    ? explanation.stoneTargets
                        .map((id) =>
                          resolveEvolutionItemName(id, language, catalog.displayNames, ptCatalogNames),
                        )
                        .join(', ')
                    : null;
                const visibleProducts = explanation.downstreamProducts.slice(0, 4);
                const remainingProductsCount = Math.max(
                  0,
                  explanation.downstreamProducts.length - visibleProducts.length,
                );

                return (
                  <motion.div
                    key={`${hoveredRow.kind}-${hoveredRow.rowKey}`}
                    role="tooltip"
                    style={positionStyle}
                    initial={{ opacity: 0, y: placeAbove ? 6 : -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: placeAbove ? 6 : -6, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className={`hf-card-parchment fixed z-[100] overflow-hidden rounded-3xl border-2 text-[#2F1708] shadow-[0_14px_34px_rgba(8,14,7,0.72),inset_0_0_0_1px_rgba(255,248,225,0.75)] ${
                      isDesktop ? 'pointer-events-none' : 'pointer-events-auto max-h-[75svh] overflow-y-auto'
                    }`}
                  >
                {/* Forest Green Header */}
                <div className="hf-frame-forest flex items-center justify-between gap-2 border-b border-[#C9963B]/80 px-3.5 py-2.5 text-[#FAF0D6]">
                  <div className="flex min-w-0 items-center gap-2">
                    {hoveredRow.imgUrl ? (
                      <img
                        src={hoveredRow.imgUrl}
                        alt=""
                        className="h-7 w-7 shrink-0 rounded-lg border border-[#D4A750]/70 bg-[#FAF0D6] object-contain p-0.5"
                      />
                    ) : hoveredRow.kind === 'farmland' ? (
                      <Sprout className="h-5 w-5 shrink-0 text-[#8CE258]" />
                    ) : hoveredRow.kind === 'mine' ? (
                      <Pickaxe className="h-5 w-5 shrink-0 text-[#E7BE65]" />
                    ) : (
                      <Trees className="h-5 w-5 shrink-0 text-[#F1C154]" />
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-serif-book text-sm font-bold leading-tight text-[#FFF6DC]">
                        {hoveredRow.displayName}
                      </div>
                      <div className="font-serif-book text-[11px] leading-tight text-[#E3CF9E]">
                        {t.tooltip.whyChosenTitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="shrink-0 rounded-lg border border-[#D4A750]/65 bg-[#243E27] px-2.5 py-0.5 font-mono text-xs font-bold text-[#F5D882]">
                      {hoveredRow.plots}× plots
                    </span>
                    {!isDesktop && (
                      <button
                        type="button"
                        onClick={() => setHoveredRow(null)}
                        aria-label="Close"
                        className="flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-lg border border-[#D4A750]/45 bg-[#243E27] text-[#F5D882]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Explanation Body */}
                <div className="space-y-2 px-3.5 py-3 text-xs">
                  {explanation.woodBlocksTotal > 0 && (
                    <div className="rounded-2xl border border-[#9E7033]/45 bg-[#FFF6DF]/75 p-2.5 shadow-xs">
                      <div className="mb-1 flex items-center gap-1.5">
                        <img
                          src={WOOD_BLOCK_ICON_URL}
                          alt=""
                          className="h-5 w-5 shrink-0 object-contain"
                        />
                        <span className="rounded-lg bg-[#1E3922] px-2 py-0.5 font-display-book text-[10px] font-bold tracking-wide uppercase text-[#F6DF9A]">
                          {t.tooltip.woodBlocksBadge}
                        </span>
                      </div>
                      <p className="font-serif-book text-[12px] font-medium leading-snug text-[#351A09]">
                        <HighlightText
                          text={t.tooltip.woodBlocksDesc(
                            formatNumberLocale(explanation.woodBlocksPerCycle, language),
                            formatNumberLocale(explanation.woodBlocksTotal, language),
                            woodTargetsText,
                          )}
                          terms={[
                            'Blocos de Madeira',
                            'Wood Blocks',
                            ...(explanation.woodTargets.map((id) =>
                              resolveEvolutionItemName(id, language, catalog.displayNames, ptCatalogNames),
                            )),
                          ]}
                          strongClassName="font-bold text-[#220E03]"
                        />
                      </p>
                    </div>
                  )}

                  {explanation.mineralSandTotal > 0 && (
                    <div className="rounded-2xl border border-[#9E7033]/45 bg-[#FFF6DF]/75 p-2.5 shadow-xs">
                      <div className="mb-1 flex items-center gap-1.5">
                        <img
                          src={MINERAL_SAND_ICON_URL}
                          alt=""
                          className="h-5 w-5 shrink-0 object-contain"
                        />
                        <span className="rounded-lg bg-[#1E3922] px-2 py-0.5 font-display-book text-[10px] font-bold tracking-wide uppercase text-[#F6DF9A]">
                          {t.tooltip.mineralSandBadge}
                        </span>
                      </div>
                      <p className="font-serif-book text-[12px] font-medium leading-snug text-[#351A09]">
                        <HighlightText
                          text={t.tooltip.mineralSandDesc(
                            formatNumberLocale(explanation.mineralSandPerCycle, language),
                            formatNumberLocale(explanation.mineralSandTotal, language),
                            stoneTargetsText,
                          )}
                          terms={[
                            'Areias Minerais',
                            'Mineral Sand',
                            ...(explanation.stoneTargets.map((id) =>
                              resolveEvolutionItemName(id, language, catalog.displayNames, ptCatalogNames),
                            )),
                          ]}
                          strongClassName="font-bold text-[#220E03]"
                        />
                      </p>
                    </div>
                  )}

                  {visibleProducts.length > 0 && (
                    <div className="rounded-2xl border border-[#9E7033]/45 bg-[#FFF6DF]/75 p-2.5 shadow-xs">
                      <div className="mb-1.5 flex items-center gap-1.5">
                        <img
                          src={HOME_COIN_ICON_URL}
                          alt=""
                          className="h-5 w-5 shrink-0 object-contain"
                        />
                        <span className="rounded-lg bg-[#1E3922] px-2 py-0.5 font-display-book text-[10px] font-bold tracking-wide uppercase text-[#F6DF9A]">
                          {t.tooltip.finalProductsBadge}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {visibleProducts.map((prod) => {
                          const prodImg =
                            EVOLUTION_ITEM_ICON_URLS[prod.productId] ??
                            catalog.itemImageUrls[prod.productId] ??
                            EVOLUTION_ITEM_ICON_URLS[baseItemName(prod.productId)] ??
                            catalog.itemImageUrls[baseItemName(prod.productId)];
                          const prodName = resolveEvolutionItemName(
                            prod.productId,
                            language,
                            catalog.displayNames,
                            ptCatalogNames,
                          );
                          const chainLabel = prod.isDirectSale
                            ? prodName
                            : prod.chainIds
                                .map((id) =>
                                  resolveEvolutionItemName(
                                    id,
                                    language,
                                    catalog.displayNames,
                                    ptCatalogNames,
                                  ),
                                )
                                .join(' > ');

                          return (
                            <div
                              key={prod.productId}
                              className="flex flex-col gap-1 rounded-xl border border-[#B78846]/35 bg-[#F8E9C8]/80 px-2.5 py-1.5"
                            >
                              <div className="flex items-center gap-1.5">
                                {prodImg && (
                                  <img
                                    src={prodImg}
                                    alt=""
                                    className="h-5 w-5 shrink-0 rounded-md border border-[#9E7033]/35 bg-[#FFF9EA] object-contain p-0.5"
                                  />
                                )}
                                <span className="font-serif-book text-[11.5px] font-bold leading-snug text-[#2B1406]">
                                  {chainLabel}
                                </span>
                              </div>

                              <div
                                className={`flex items-center gap-2 ${
                                  prod.isDirectSale ? 'justify-between' : 'justify-end'
                                }`}
                              >
                                {prod.isDirectSale && (
                                  <span className="font-serif-book text-[10.5px] font-medium text-[#5A3416]">
                                    {t.tooltip.directSaleLabel}
                                  </span>
                                )}
                                <span className="hf-pill-forest inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-0.5 font-serif-book text-[11px] font-bold tabular-nums text-[#FBF2DC]">
                                  <img
                                    src={HOME_COIN_ICON_URL}
                                    alt=""
                                    className="h-3.5 w-3.5 shrink-0 object-contain"
                                  />
                                  <span>
                                    {t.tooltip.coinsGenerated(
                                      formatNumberLocale(prod.coinsGenerated, language),
                                    )}
                                  </span>
                                  {prod.coinsPerHour >= 1 && (
                                    <span className="font-mono text-[10px] font-normal text-[#DFC88E]">
                                      ({t.tooltip.coinsPerHour(formatNumberLocale(prod.coinsPerHour, language))})
                                    </span>
                                  )}
                                </span>
                              </div>
                            </div>
                          );
                        })}

                        {remainingProductsCount > 0 && (
                          <div className="text-right font-serif-book text-[10.5px] italic text-[#5A3416]">
                            {t.tooltip.moreProducts(remainingProductsCount)}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {explanation.directForLevelUp &&
                    explanation.woodBlocksTotal === 0 &&
                    explanation.mineralSandTotal === 0 &&
                    visibleProducts.length === 0 && (
                      <div className="rounded-2xl border border-[#9E7033]/45 bg-[#FFF6DF]/75 p-2.5 font-serif-book text-[12px] font-medium text-[#351A09]">
                        <HighlightText
                          text={t.tooltip.forUpgradeLabel}
                          terms={[
                            'Reservado diretamente',
                            'Reserved directly',
                            'requisitos da evolução',
                            'upgrade requirements',
                          ]}
                          strongClassName="font-bold text-[#220E03]"
                        />
                      </div>
                    )}

                  {explanation.uncoveredNote && (
                    <div className="flex items-center gap-1.5 rounded-xl border border-amber-700/35 bg-amber-100/75 px-2.5 py-1.5 font-serif-book text-[11px] font-medium text-amber-950">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                      <span>
                        <HighlightText
                          text={t.tooltip.environmentNote(
                            explanation.uncoveredNote.env,
                            explanation.uncoveredNote.speedPct,
                          )}
                          terms={[
                            `sem ${explanation.uncoveredNote.env}`,
                            `without ${explanation.uncoveredNote.env}`,
                            `${explanation.uncoveredNote.speedPct}%`,
                          ]}
                          strongClassName="font-bold text-[#381C02]"
                        />
                      </span>
                    </div>
                  )}
                </div>
                  </motion.div>
                );
              })()}
          </AnimatePresence>,
          document.body,
        )}

      {/* Click-Opened All-Stages (1–6) Wood / Stone Breakdown Popover */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {openReqCard &&
              (() => {
                const isWood = openReqCard.kind === 'wood';
                const chainEntries = isWood ? woodChainStages : stoneChainStages;
                const rawUnitName = isWood ? t.cards.woodBlocksUnit : t.cards.mineralSandUnit;
                const grossTotal = isWood
                  ? reqsWithStock.woodRawGrossTotal
                  : reqsWithStock.stoneRawGrossTotal;
                const remainingTotal = isWood
                  ? reqsWithStock.woodRawRemainingTotal
                  : reqsWithStock.stoneRawRemainingTotal;
                const coveredTotal = Math.max(0, grossTotal - remainingTotal);
                const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
                const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
                const tooltipW = Math.min(548, Math.max(300, vw - 24));
                const rawLeft = openReqCard.anchorRect.left + openReqCard.anchorRect.width * 0.04;
                const clampedLeft = Math.max(12, Math.min(vw - tooltipW - 12, rawLeft));
                const placeAbove = openReqCard.anchorRect.top > vh * 0.6;
                const positionStyle: CSSProperties = placeAbove
                  ? {
                      left: clampedLeft,
                      bottom: vh - openReqCard.anchorRect.top + 8,
                      width: tooltipW,
                    }
                  : {
                      left: clampedLeft,
                      top: openReqCard.anchorRect.bottom + 8,
                      width: tooltipW,
                    };

                return (
                  <motion.div
                    ref={reqCardPopoverRef}
                    key={`req-card-${openReqCard.kind}`}
                    role="dialog"
                    aria-label={isWood ? t.cards.woodBreakdownTitle : t.cards.stoneBreakdownTitle}
                    style={positionStyle}
                    initial={{ opacity: 0, y: placeAbove ? 6 : -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: placeAbove ? 6 : -6, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="hf-card-parchment pointer-events-auto fixed z-[105] max-h-[82svh] overflow-y-auto rounded-3xl border-2 text-[#2F1708] shadow-[0_18px_42px_rgba(8,14,7,0.75),inset_0_0_0_1px_rgba(255,248,225,0.75)]"
                  >
                    <div className="hf-frame-forest sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[#C9963B]/80 px-3.5 py-2.5 text-[#FAF0D6]">
                      <div className="flex min-w-0 items-center gap-2">
                        <img
                          src={isWood ? WOOD_BLOCK_ICON_URL : MINERAL_SAND_ICON_URL}
                          alt=""
                          className="h-7 w-7 shrink-0 rounded-lg border border-[#D4A750]/70 bg-[#FAF0D6] object-contain p-0.5"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-serif-book text-sm font-bold leading-tight text-[#FFF6DC]">
                            {isWood ? t.cards.woodBreakdownTitle : t.cards.stoneBreakdownTitle}
                          </div>
                          <div className="font-serif-book text-[11px] leading-tight text-[#E3CF9E]">
                            {`${t.currentLevelLabel} ${fromLevel} → ${toLevel}`}
                          </div>
                        </div>
                      </div>
                      <motion.button
                        type="button"
                        onClick={() => setOpenReqCard(null)}
                        aria-label="Close"
                        whileHover={{ scale: 1.08, rotate: 90 }}
                        whileTap={{ scale: 0.92 }}
                        transition={{ duration: 0.15 }}
                        className="flex min-h-[30px] min-w-[30px] cursor-pointer items-center justify-center rounded-lg border border-[#D4A750]/45 bg-[#243E27] text-[#F5D882] transition-colors hover:bg-[#315435]"
                      >
                        <X className="h-4 w-4" />
                      </motion.button>
                    </div>

                    <div className="space-y-1.5 px-3.5 py-3 text-xs">
                      {chainEntries.map((entry, stageIdx) => {
                        const itemName = resolveEvolutionItemName(
                          entry.id,
                          language,
                          catalog.displayNames,
                          ptCatalogNames,
                        );
                        const prevName = entry.prevId
                          ? resolveEvolutionItemName(
                              entry.prevId,
                              language,
                              catalog.displayNames,
                              ptCatalogNames,
                            )
                          : null;
                        const itemImg =
                          EVOLUTION_ITEM_ICON_URLS[entry.id] ?? catalog.itemImageUrls[entry.id];
                        const isDirect = entry.directGrossQuantity > 0;
                        const isComplete =
                          entry.isActiveInPlan && entry.pipelineRemainingQuantity <= 0;
                        const showOwnedInput = entry.isActiveInPlan || entry.ownedQuantity > 0;

                        return (
                          <motion.div
                            key={entry.id}
                            initial={{ opacity: 0, x: -6 }}
                            animate={{ opacity: entry.isActiveInPlan ? 1 : 0.65, x: 0 }}
                            transition={{
                              duration: 0.16,
                              delay: stageIdx * 0.025,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-2.5 py-1.5 shadow-xs transition-colors duration-200 sm:flex-nowrap ${
                              !entry.isActiveInPlan
                                ? 'border-[#9E7033]/25 bg-[#F2E4C5]/55'
                                : isDirect
                                  ? 'border-[#336624]/55 bg-[#FFF9E9]'
                                  : 'border-[#9E7033]/45 bg-[#FFF6DF]/85'
                            }`}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <span
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border font-mono text-[10.5px] font-bold tabular-nums ${
                                  entry.isActiveInPlan
                                    ? 'border-[#9E6E30]/55 bg-[#EED5A3] text-[#351A09]'
                                    : 'border-[#9E6E30]/30 bg-[#E6D4AE]/60 text-[#7A5934]'
                                }`}
                              >
                                {entry.stepNumber}
                              </span>
                              {itemImg && (
                                <img
                                  src={itemImg}
                                  alt=""
                                  className="h-7 w-7 shrink-0 rounded-lg border border-[#9E7033]/35 bg-[#FFFDF8] object-contain p-0.5"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1">
                                  <span className="truncate font-serif-book text-[12px] font-bold text-[#2B1406]">
                                    {itemName}
                                  </span>
                                  <span
                                    className={`rounded px-1.5 py-0.5 font-serif-book text-[9.5px] font-bold leading-none ${
                                      isDirect
                                        ? 'bg-[#254A1B] text-[#FFF4DA]'
                                        : entry.isActiveInPlan
                                          ? 'bg-[#E5C993] text-[#49280B]'
                                          : 'bg-[#DFCEAD] text-[#6E5130]'
                                    }`}
                                  >
                                    {isDirect
                                      ? t.cards.directUpgradeTag
                                      : entry.isActiveInPlan
                                        ? t.cards.intermediateTag
                                        : t.cards.inactiveStageTag}
                                  </span>
                                </div>
                                <div className="font-serif-book text-[10.5px] text-[#66411E]">
                                  {prevName
                                    ? t.cards.conversionRatioFromPrev(entry.ratioFromPrev, prevName)
                                    : t.cards.rawBaseTag}
                                </div>
                              </div>
                            </div>

                            <div className="ml-auto flex shrink-0 items-center justify-end gap-1.5">
                              {showOwnedInput &&
                                renderModalOwnedControl(entry.id, itemName, entry.ownedQuantity)}
                              <span
                                className={`w-[5.25rem] shrink-0 whitespace-nowrap rounded-xl border px-2 py-0.5 text-center font-display-book text-[11px] font-bold tabular-nums transition-colors duration-200 ${
                                  !entry.isActiveInPlan
                                    ? 'border-[#9E7033]/30 bg-[#EAE0C9] text-[#7A5B37]'
                                    : isComplete
                                      ? 'border-[#336624]/50 bg-[#E3F2D7] text-[#224F15]'
                                      : 'border-[#C9963B]/75 bg-[#162C19] text-[#FBF2DC]'
                                }`}
                              >
                                {!entry.isActiveInPlan
                                  ? '0'
                                  : isComplete
                                    ? t.cards.coveredComplete
                                    : formatNumberLocale(entry.pipelineRemainingQuantity, language)}
                              </span>
                            </div>
                          </motion.div>
                        );
                      })}

                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                        className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#8D5B2C]/35 bg-[#F2DBAC]/80 px-2.5 py-1.5 font-serif-book text-[11.5px] text-[#351A09]"
                      >
                        <span>
                          {t.cards.grossLabel}:{' '}
                          <strong className="font-bold tabular-nums">
                            {formatNumberLocale(grossTotal, language)} {rawUnitName}
                          </strong>
                          {coveredTotal > 0 && (
                            <span className="ml-1.5 font-semibold text-[#2A5F1A]">
                              (−{formatNumberLocale(coveredTotal, language)})
                            </span>
                          )}
                        </span>
                        <span className="font-bold tabular-nums text-[#1A351E]">
                          {t.cards.remainingLabel}: {formatNumberLocale(remainingTotal, language)}{' '}
                          {rawUnitName}
                        </span>
                      </motion.div>
                    </div>
                  </motion.div>
                );
              })()}
          </AnimatePresence>,
          document.body,
        )}

      <AnimatePresence>
        {isSolving && (
          <PlannerCalculatingOverlay
            key="evolution-calc-overlay"
            variant="parchment-overlay"
            language={language}
            subtitle={isProfitMode ? t.profitMode.calculatingStage(fromLevel) : undefined}
            contextChips={isProfitMode ? [t.profitMode.stageLabel(fromLevel)] : undefined}
            progressRatio={
              solveProgress && solveProgress.total > 0
                ? solveProgress.idx / solveProgress.total
                : null
            }
          />
        )}
      </AnimatePresence>
    </div>
  );
}
