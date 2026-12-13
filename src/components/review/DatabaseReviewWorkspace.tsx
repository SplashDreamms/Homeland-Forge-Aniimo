import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Caravan,
  CheckCircle2,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Cog,
  Compass,
  Factory,
  Hourglass,
  LayoutDashboard,
  Lock,
  Menu,
  Package,
  PackageCheck,
  RefreshCw,
  Scale,
  ScrollText,
  X,
  XCircle,
} from 'lucide-react';
import { useDatabase } from '../../db/databaseStore';
import type { EntityType } from '../../db/types';
import { FeedbackNotice } from '../FeedbackNotice';
import { PURCHASED_RECIPES_TRANSLATIONS } from '../../i18n/evolutionTranslations';
import { MACHINE_PLANNER_TRANSLATIONS } from '../../i18n/machinePlannerTranslations';
import { REVIEW_TRANSLATIONS } from '../../i18n/reviewTranslations';
import type { LanguageCode, ObjectiveId } from '../../i18n/translations';
import { adaptCatalogForOptimizer } from '../../optimizer/catalogAdapter';
import { clampEvolutionLevels } from '../../optimizer/evolutionPlanner';
import { MAX_HOME_LEVEL } from '../../optimizer/facilityConfig';
import { buildCustomSetupForLevel, buildMachineStagePlanInput } from '../../optimizer/machinePlanner';
import { MAX_ANIIMO_LEVEL } from '../../optimizer/models';
import { EVENT_MIN_HOME_LEVEL } from '../../optimizer/eventCatalog';
import {
  EVENT_PREFS_EVENT,
  FORCED_ITEM_PREFS_EVENT,
  HOME_CRAFT_PREFS_EVENT,
  MACHINE_SETTINGS_EVENT,
  PURCHASED_RECIPES,
  PURCHASED_RECIPES_EVENT,
  STAR_WISH_STATE_EVENT,
  SYNERGY_STAGE_CACHE_EVENT,
  buildSynergyStageSignature,
  computeCatalogFingerprint,
  getCachedSynergyStagePlan,
  getEventPlotLimits,
  getExcludedSpecialRecipeIds,
  getForcedItemIds,
  getForcedItemIdsSignature,
  getHomeCraftPrefsSignature,
  getPurchasedSignature,
  loadEventPrefs,
  loadForcedItemPrefs,
  loadHomeCraftPrefs,
  loadMachineSettings,
  loadPurchasedRecipes,
  loadSharedLevels,
  loadStarWishState,
  mergeForcedItemIds,
  savePurchasedRecipes,
  saveSharedLevels,
  setCachedSynergyStagePlan,
  type EventPrefs,
  type ForcedItemPrefs,
  type HomeCraftPrefs,
  type PurchasedRecipesMap,
  type SavedMachineSettings,
  type StarWishPlannerState,
} from '../../optimizer/plannerCache';
import { solveHomelandBatch } from '../../optimizer/solverClient';
import { resolveAutoStarWishRequiredItems } from '../../optimizer/starWishPlanner';
import { hasClimateEligibleItemAtLevel, hasSynergyMapContent } from '../../optimizer/synergyMap';
import { CatalogWorkspace } from '../catalog/CatalogWorkspace';
import { LanguageSelector } from '../LanguageSelector';
import { AuditDashboardView, type ReviewSection } from './AuditDashboardView';
import { CreateRecordModal } from './CreateRecordModal';
import { EvolutionPlannerView } from './EvolutionPlannerView';
import { FacilitiesCatalogView } from './FacilitiesCatalogView';
import { ForcedItemsView } from './ForcedItemsView';
import { ItemsCatalogView, type CatalogFilterState } from './ItemsCatalogView';
import { MachinePlannerView } from './MachinePlannerView';
import { PendingRegistryView } from './PendingRegistryView';
import { PurchasedRecipesModal } from './PurchasedRecipesModal';
import { RecipesCatalogView } from './RecipesCatalogView';
import { SidebarPlaqueFrame } from './SidebarPlaqueFrame';
import { SynergyMapView } from './SynergyMapView';

import {
  MOBILE_DRAWER_BG_SRC,
  MOBILE_MAIN_BG_SRC,
  PLANNER_BOOK_BG_SRC,
  REVIEW_BOOK_BG_SRC,
} from '../../utils/backgroundAssets';

export interface MaterialOriginTarget {
  kind: 'evolution' | 'recipes';
  facility?: 'Farmland' | 'Woodland' | 'Mine';
  itemId: string;
  displayName: string;
  nonce: number;
}

interface DatabaseReviewWorkspaceProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  onBackToHome?: () => void;
  onOpenCatalog?: () => void;
  initialSection?: ReviewSection;
  onActiveSectionChange?: (section: ReviewSection) => void;
  initialMotorhomeLevel?: number;
  onSyncMotorhomeLevel?: (level: number) => void;
  objective?: ObjectiveId;
}

const REVIEW_BACKGROUND_SRC = REVIEW_BOOK_BG_SRC;
const PLANNER_BACKGROUND_SRC = PLANNER_BOOK_BG_SRC;

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );

  useEffect(() => {
    const mql = window.matchMedia('(min-width: 768px)');
    const onChange = () => setIsDesktop(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

const DEFAULT_FILTERS: CatalogFilterState = {
  search: '',
  statusFilter: 'all',
  categoryFilter: 'all',
  availabilityFilter: 'all',
  onlyNeedsAttention: false,
  optimizerEligibleOnly: false,
  brokenRefsOnly: false,
  facilityFilter: 'all',
  sortBy: 'name',
  viewMode: 'grid',
  page: 1,
  pageSize: 12,
};

const RIBBON_LABELS: Record<
  LanguageCode,
  {
    items: string;
    recipes: string;
    facilities: string;
    verified: string;
    partial: string;
    pending: string;
    incorrect: string;
    conflicts: string;
  }
> = {
  en: {
    items: 'Items',
    recipes: 'Recipes',
    facilities: 'Facilities',
    verified: 'Verified',
    partial: 'Partial',
    pending: 'Pending',
    incorrect: 'Incorrect',
    conflicts: 'Conflicts',
  },
  'pt-BR': {
    items: 'Itens',
    recipes: 'Receitas',
    facilities: 'Instalações',
    verified: 'Verificados',
    partial: 'Parcial',
    pending: 'Pendentes',
    incorrect: 'Incorretos',
    conflicts: 'Conflitos',
  },
};

export function DatabaseReviewWorkspace({
  language,
  onChangeLanguage,
  onBackToHome,
  onOpenCatalog,
  initialSection = 'evolution',
  onActiveSectionChange,
  initialMotorhomeLevel,
  onSyncMotorhomeLevel,
  objective = 'upgrade_motorhome',
}: DatabaseReviewWorkspaceProps) {
  const db = useDatabase();
  const isDesktop = useIsDesktop();
  const t = REVIEW_TRANSLATIONS[language];
  const ribbon = RIBBON_LABELS[language];
  const isProfitMode = objective === 'accumulate_money';
  const maxCurrentHomeLevel = isProfitMode ? MAX_HOME_LEVEL : MAX_HOME_LEVEL - 1;

  const [eventPrefs, setEventPrefs] = useState<EventPrefs>(() => loadEventPrefs());
  const [plannerLevels, setPlannerLevels] = useState<{
    currentLevel: number;
    desiredLevel: number;
  }>(() => {
    const saved = loadSharedLevels();
    if (typeof initialMotorhomeLevel === 'number' && Number.isFinite(initialMotorhomeLevel)) {
      const from = Math.max(1, Math.min(maxCurrentHomeLevel, Math.round(initialMotorhomeLevel)));
      const to = isProfitMode
        ? from + 1
        : saved && saved.currentLevel === from
          ? Math.max(from + 1, Math.min(MAX_HOME_LEVEL, Math.round(saved.desiredLevel)))
          : Math.min(MAX_HOME_LEVEL, from + 1);
      const clamped = clampEvolutionLevels(from, to, objective);
      return { currentLevel: clamped.fromLevel, desiredLevel: clamped.toLevel };
    }
    if (saved) {
      const clamped = clampEvolutionLevels(saved.currentLevel, saved.desiredLevel, objective);
      return { currentLevel: clamped.fromLevel, desiredLevel: clamped.toLevel };
    }
    return { currentLevel: 10, desiredLevel: 11 };
  });

  const initialForcedSubTab: 'items' | 'star_wish' =
    initialSection === 'star_wish' ? 'star_wish' : 'items';
  const rawInitialSection: ReviewSection =
    initialSection === 'star_wish'
      ? 'forced_items'
      : initialSection === 'evolution' ||
          initialSection === 'machines' ||
          initialSection === 'synergy_map' ||
          initialSection === 'forced_items' ||
          initialSection === 'catalog' ||
          initialSection === 'recipes'
        ? initialSection
        : 'evolution';

  const [activeSection, setActiveSection] = useState<ReviewSection>(rawInitialSection);

  useEffect(() => {
    onActiveSectionChange?.(activeSection);
  }, [activeSection, onActiveSectionChange]);
  const [visitedPlanners, setVisitedPlanners] = useState<{
    evolution: boolean;
    machines: boolean;
    synergy_map: boolean;
    forced_items: boolean;
    catalog: boolean;
  }>({
    evolution: rawInitialSection === 'evolution',
    machines: rawInitialSection === 'machines',
    synergy_map: rawInitialSection === 'synergy_map',
    forced_items: rawInitialSection === 'forced_items',
    catalog: rawInitialSection === 'catalog',
  });

  const [currentLevelInput, setCurrentLevelInput] = useState<string>(() =>
    String(plannerLevels.currentLevel),
  );
  const [desiredLevelInput, setDesiredLevelInput] = useState<string>(() =>
    String(plannerLevels.desiredLevel),
  );

  useEffect(() => {
    const clamped = clampEvolutionLevels(
      plannerLevels.currentLevel,
      plannerLevels.desiredLevel,
      objective,
    );
    if (
      clamped.fromLevel !== plannerLevels.currentLevel ||
      clamped.toLevel !== plannerLevels.desiredLevel
    ) {
      setPlannerLevels({ currentLevel: clamped.fromLevel, desiredLevel: clamped.toLevel });
      setCurrentLevelInput(String(clamped.fromLevel));
      setDesiredLevelInput(String(clamped.toLevel));
    }
  }, [objective, plannerLevels.currentLevel, plannerLevels.desiredLevel]);

  function handlePlannerLevelsChange(nextFrom: number, nextTo: number) {
    const clamped = clampEvolutionLevels(nextFrom, nextTo, objective);
    setPlannerLevels({ currentLevel: clamped.fromLevel, desiredLevel: clamped.toLevel });
    setCurrentLevelInput(String(clamped.fromLevel));
    setDesiredLevelInput(String(clamped.toLevel));
    saveSharedLevels(clamped.fromLevel, Math.min(MAX_HOME_LEVEL, clamped.toLevel));
    onSyncMotorhomeLevel?.(clamped.fromLevel);
  }

  function stepPlannerCurrentLevel(delta: number) {
    const parsed = Number.parseInt(currentLevelInput, 10);
    const base = Number.isFinite(parsed)
      ? Math.max(1, Math.min(maxCurrentHomeLevel, parsed))
      : plannerLevels.currentLevel;
    const nextFrom = Math.max(1, Math.min(maxCurrentHomeLevel, base + delta));
    const nextTo = isProfitMode
      ? nextFrom + 1
      : Math.max(nextFrom + 1, Math.min(MAX_HOME_LEVEL, plannerLevels.desiredLevel));
    handlePlannerLevelsChange(nextFrom, nextTo);
  }

  function stepPlannerDesiredLevel(delta: number) {
    const parsed = Number.parseInt(desiredLevelInput, 10);
    const base = Number.isFinite(parsed)
      ? Math.max(plannerLevels.currentLevel + 1, Math.min(MAX_HOME_LEVEL, parsed))
      : plannerLevels.desiredLevel;
    const nextTo = Math.max(
      plannerLevels.currentLevel + 1,
      Math.min(MAX_HOME_LEVEL, base + delta),
    );
    handlePlannerLevelsChange(plannerLevels.currentLevel, nextTo);
  }

  function commitCurrentLevelInput() {
    const parsed = Number.parseInt(currentLevelInput, 10);
    if (!Number.isFinite(parsed)) {
      setCurrentLevelInput(String(plannerLevels.currentLevel));
      return;
    }
    const clampedFrom = Math.max(1, Math.min(maxCurrentHomeLevel, parsed));
    const nextTo = isProfitMode
      ? clampedFrom + 1
      : Math.max(
          clampedFrom + 1,
          Math.min(MAX_HOME_LEVEL, plannerLevels.desiredLevel),
        );
    handlePlannerLevelsChange(clampedFrom, nextTo);
  }

  function commitDesiredLevelInput() {
    const parsed = Number.parseInt(desiredLevelInput, 10);
    if (!Number.isFinite(parsed)) {
      setDesiredLevelInput(String(plannerLevels.desiredLevel));
      return;
    }
    const clampedTo = Math.max(
      plannerLevels.currentLevel + 1,
      Math.min(MAX_HOME_LEVEL, parsed),
    );
    handlePlannerLevelsChange(plannerLevels.currentLevel, clampedTo);
  }

  const [recalcNonces, setRecalcNonces] = useState<{
    evolution: number;
    machines: number;
    synergy_map: number;
    forced_items: number;
  }>({ evolution: 0, machines: 0, synergy_map: 0, forced_items: 0 });
  const [solvingSections, setSolvingSections] = useState<{
    evolution: boolean;
    machines: boolean;
    synergy_map: boolean;
  }>({ evolution: false, machines: false, synergy_map: false });

  const handleEvolutionSolvingChange = useCallback((solving: boolean) => {
    setSolvingSections((prev) => (prev.evolution === solving ? prev : { ...prev, evolution: solving }));
  }, []);
  const handleMachinesSolvingChange = useCallback((solving: boolean) => {
    setSolvingSections((prev) => (prev.machines === solving ? prev : { ...prev, machines: solving }));
  }, []);
  const handleSynergySolvingChange = useCallback((solving: boolean) => {
    setSolvingSections((prev) =>
      prev.synergy_map === solving ? prev : { ...prev, synergy_map: solving },
    );
  }, []);

  const isPlannerSection =
    activeSection === 'evolution' ||
    activeSection === 'machines' ||
    activeSection === 'synergy_map' ||
    activeSection === 'forced_items' ||
    activeSection === 'catalog';

  const isCurrentSectionSolving =
    activeSection === 'evolution'
      ? solvingSections.evolution
      : activeSection === 'machines'
        ? solvingSections.machines
        : activeSection === 'synergy_map'
          ? solvingSections.synergy_map
          : false;

  function handleTriggerRecalculate() {
    if (
      activeSection === 'evolution' ||
      activeSection === 'machines' ||
      activeSection === 'synergy_map' ||
      activeSection === 'forced_items'
    ) {
      setRecalcNonces((prev) => ({ ...prev, [activeSection]: prev[activeSection] + 1 }));
    }
  }

  const [purchasedRecipes, setPurchasedRecipes] = useState<PurchasedRecipesMap>(() =>
    loadPurchasedRecipes(),
  );
  const [purchasedModalOpen, setPurchasedModalOpen] = useState<boolean>(false);
  const [machineSettingsState, setMachineSettingsState] = useState<SavedMachineSettings | null>(() =>
    loadMachineSettings(),
  );
  const [homeCraftPrefs, setHomeCraftPrefs] = useState<HomeCraftPrefs>(() =>
    loadHomeCraftPrefs(),
  );
  const [forcedItemPrefs, setForcedItemPrefs] = useState<ForcedItemPrefs>(() =>
    loadForcedItemPrefs(),
  );
  const [starWishState, setStarWishState] = useState<StarWishPlannerState>(() =>
    loadStarWishState(),
  );
  const [synergyCacheTick, setSynergyCacheTick] = useState<number>(0);
  const synergyCheckGenRef = useRef<number>(0);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<PurchasedRecipesMap>).detail;
      setPurchasedRecipes(detail ? { ...detail } : loadPurchasedRecipes());
    };
    window.addEventListener(PURCHASED_RECIPES_EVENT, handler);
    return () => window.removeEventListener(PURCHASED_RECIPES_EVENT, handler);
  }, []);

  useEffect(() => {
    const onMachine = (ev: Event) => {
      const detail = (ev as CustomEvent<SavedMachineSettings>).detail;
      setMachineSettingsState(detail ?? loadMachineSettings());
    };
    const onHomeCraft = (ev: Event) => {
      const detail = (ev as CustomEvent<HomeCraftPrefs>).detail;
      setHomeCraftPrefs(detail ?? loadHomeCraftPrefs());
    };
    const onForcedItem = (ev: Event) => {
      const detail = (ev as CustomEvent<ForcedItemPrefs>).detail;
      setForcedItemPrefs(detail ?? loadForcedItemPrefs());
    };
    const onEventPrefs = (ev: Event) => {
      const detail = (ev as CustomEvent<EventPrefs>).detail;
      setEventPrefs(detail ?? loadEventPrefs());
    };
    const onStarWish = (ev: Event) => {
      const detail = (ev as CustomEvent<StarWishPlannerState>).detail;
      setStarWishState(detail ?? loadStarWishState());
    };
    const onSynergyCache = () => {
      setSynergyCacheTick((t) => t + 1);
    };
    window.addEventListener(MACHINE_SETTINGS_EVENT, onMachine);
    window.addEventListener(HOME_CRAFT_PREFS_EVENT, onHomeCraft);
    window.addEventListener(FORCED_ITEM_PREFS_EVENT, onForcedItem);
    window.addEventListener(EVENT_PREFS_EVENT, onEventPrefs);
    window.addEventListener(STAR_WISH_STATE_EVENT, onStarWish);
    window.addEventListener(SYNERGY_STAGE_CACHE_EVENT, onSynergyCache);
    return () => {
      window.removeEventListener(MACHINE_SETTINGS_EVENT, onMachine);
      window.removeEventListener(HOME_CRAFT_PREFS_EVENT, onHomeCraft);
      window.removeEventListener(FORCED_ITEM_PREFS_EVENT, onForcedItem);
      window.removeEventListener(EVENT_PREFS_EVENT, onEventPrefs);
      window.removeEventListener(STAR_WISH_STATE_EVENT, onStarWish);
      window.removeEventListener(SYNERGY_STAGE_CACHE_EVENT, onSynergyCache);
    };
  }, []);

  const plannerCatalog = useMemo(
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
    () => computeCatalogFingerprint(plannerCatalog),
    [plannerCatalog],
  );
  const purchasedSignature = useMemo(
    () => getPurchasedSignature(purchasedRecipes),
    [purchasedRecipes],
  );
  const homeCraftSignature = useMemo(
    () => getHomeCraftPrefsSignature(homeCraftPrefs),
    [homeCraftPrefs],
  );
  const excludedRecipes = useMemo(
    () => getExcludedSpecialRecipeIds(purchasedRecipes),
    [purchasedRecipes],
  );

  const synergyAtLevel = plannerLevels.currentLevel;
  const synergyNextLevel = synergyAtLevel + 1;
  const maxAniimoLevel = machineSettingsState?.maxAniimoLevel ?? MAX_ANIIMO_LEVEL;
  const includePersonalityBonus = machineSettingsState?.includePersonalityBonus ?? true;
  const seasonEnabled =
    (eventPrefs.enabled || Boolean(machineSettingsState?.seasonEnabled)) &&
    synergyAtLevel >= EVENT_MIN_HOME_LEVEL;
  const seasonCurrencyPerDay = eventPrefs.dailyBudget;
  const seasonPlotLimits = useMemo(() => getEventPlotLimits(eventPrefs), [eventPrefs]);
  const machineOverrides = useMemo(
    () => machineSettingsState?.machineOverrides ?? {},
    [machineSettingsState],
  );
  const autoStarWishIds = useMemo(() => {
    if (db.loading) return [];
    return resolveAutoStarWishRequiredItems({
      homeLevel: synergyAtLevel,
      desiredHomeLevel: isProfitMode ? synergyAtLevel : plannerLevels.desiredLevel,
      catalog: plannerCatalog,
      dbItems: db.items,
      dbRecipes: db.recipes,
      dbFacilities: db.facilities,
      eventPrefs,
      starWishState,
      machineOverrides,
    });
  }, [
    db.loading,
    synergyAtLevel,
    isProfitMode,
    plannerLevels.desiredLevel,
    plannerCatalog,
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
  const forcedItemSignature = useMemo(
    () => getForcedItemIdsSignature(forcedItemIds),
    [forcedItemIds],
  );

  const synergySetup = useMemo(
    () =>
      buildCustomSetupForLevel(
        synergyAtLevel,
        machineOverrides,
        false,
        homeCraftPrefs,
        forcedItemIds,
      ),
    [synergyAtLevel, machineOverrides, homeCraftPrefs, forcedItemIds],
  );

  const hasClimatePossible = useMemo(
    () =>
      hasClimateEligibleItemAtLevel({
        catalog: plannerCatalog,
        facilitiesInput: synergySetup.facilities,
        seasonEnabled,
        atLevel: synergyAtLevel,
      }),
    [plannerCatalog, synergySetup, seasonEnabled, synergyAtLevel],
  );

  const synergyStageSig = useMemo(
    () =>
      buildSynergyStageSignature({
        atLevel: synergyAtLevel,
        targetNextLevel: synergyNextLevel,
        objective,
        maxAniimoLevel,
        includePersonalityBonus,
        seasonEnabled,
        seasonCurrencyPerDay,
        seasonPlotLimits,
        purchasedSignature,
        homeCraftSignature,
        forcedItemSignature,
        machineOverrides,
        catalogFingerprint,
      }),
    [
      synergyAtLevel,
      synergyNextLevel,
      objective,
      maxAniimoLevel,
      includePersonalityBonus,
      seasonEnabled,
      seasonCurrencyPerDay,
      seasonPlotLimits,
      purchasedSignature,
      homeCraftSignature,
      forcedItemSignature,
      machineOverrides,
      catalogFingerprint,
    ],
  );

  const cachedSynergyStage = useMemo(
    () => getCachedSynergyStagePlan(synergyStageSig),
    [synergyStageSig, synergyCacheTick],
  );

  useEffect(() => {
    if (!isPlannerSection || db.loading || !hasClimatePossible || cachedSynergyStage) {
      return;
    }

    const planInput = buildMachineStagePlanInput({
      atLevel: synergyAtLevel,
      targetNextLevel: synergyNextLevel,
      objective,
      stock: [],
      maxAniimoLevel,
      includePersonalityBonus,
      overrides: machineOverrides,
      seasonEnabled,
      seasonCurrencyPerDay,
      seasonPlotLimits,
      exclude: excludedRecipes,
      skipLayouts: false,
      homeCraftPrefs,
      forcedItemIds,
    });
    if (!planInput) return;

    const gen = ++synergyCheckGenRef.current;
    const timer = window.setTimeout(async () => {
      try {
        const resMap = await solveHomelandBatch(
          [{ key: synergyStageSig, input: planInput }],
          {
            baseItems: plannerCatalog.baseItems,
            seasonItems: plannerCatalog.seasonItems,
            unverifiedList: plannerCatalog.unverifiedList,
          },
          {
            isCancelled: () => synergyCheckGenRef.current !== gen,
            concurrency: 1,
          },
        );
        if (synergyCheckGenRef.current !== gen) return;
        const solved = resMap.get(synergyStageSig);
        if (solved) {
          setCachedSynergyStagePlan(synergyStageSig, {
            fromLevel: synergyAtLevel,
            toLevel: synergyNextLevel,
            plan: solved.plan,
          });
        }
      } catch {
        // Ignore background check cancellation or transient errors
      }
    }, 120);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    isPlannerSection,
    db.loading,
    hasClimatePossible,
    cachedSynergyStage,
    synergyStageSig,
    synergyAtLevel,
    synergyNextLevel,
    objective,
    maxAniimoLevel,
    includePersonalityBonus,
    machineOverrides,
    seasonEnabled,
    seasonCurrencyPerDay,
    seasonPlotLimits,
    excludedRecipes,
    homeCraftPrefs,
    forcedItemIds,
    plannerCatalog,
  ]);

  const synergyLocked = useMemo(() => {
    if (db.loading) return false;
    if (!hasClimatePossible) return true;
    if (!cachedSynergyStage) return false;
    return !hasSynergyMapContent({
      plan: cachedSynergyStage.plan,
      catalog: plannerCatalog,
      facilitiesInput: synergySetup.facilities,
      seasonEnabled,
      atLevel: synergyAtLevel,
      maxAniimoLevel,
      includePersonalityBonus,
    });
  }, [
    db.loading,
    hasClimatePossible,
    cachedSynergyStage,
    plannerCatalog,
    synergySetup,
    seasonEnabled,
    synergyAtLevel,
    maxAniimoLevel,
    includePersonalityBonus,
  ]);

  const minClimateUnlockLevel = useMemo(() => {
    if (hasClimatePossible) return null;
    for (let lvl = synergyAtLevel + 1; lvl <= MAX_HOME_LEVEL; lvl++) {
      const setup = buildCustomSetupForLevel(lvl, machineOverrides, false, homeCraftPrefs, forcedItemIds);
      if (
        hasClimateEligibleItemAtLevel({
          catalog: plannerCatalog,
          facilitiesInput: setup.facilities,
          seasonEnabled,
          atLevel: lvl,
        })
      ) {
        return lvl;
      }
    }
    return null;
  }, [
    hasClimatePossible,
    synergyAtLevel,
    machineOverrides,
    homeCraftPrefs,
    forcedItemIds,
    plannerCatalog,
    seasonEnabled,
  ]);

  const synergyLockedBody = useMemo(() => {
    if (!hasClimatePossible && minClimateUnlockLevel !== null) {
      return t.sidebarPlanner.synergyUnlockAtLevel(minClimateUnlockLevel);
    }
    if (hasClimatePossible) {
      return t.sidebarPlanner.synergyLockedCurrentPlan;
    }
    return t.sidebarPlanner.synergyLockedReason;
  }, [hasClimatePossible, minClimateUnlockLevel, t]);

  const maxStageHomeLevel = isProfitMode
    ? plannerLevels.currentLevel
    : Math.max(plannerLevels.currentLevel, plannerLevels.desiredLevel - 1);
  const unlockedPurchasedRecipes = useMemo(
    () => PURCHASED_RECIPES.filter((r) => maxStageHomeLevel >= r.minHomeLevel),
    [maxStageHomeLevel],
  );
  const unverifiedUnlockedRecipes = useMemo(
    () => unlockedPurchasedRecipes.filter((r) => purchasedRecipes[r.id] === null),
    [unlockedPurchasedRecipes, purchasedRecipes],
  );
  const ownedPurchasedCount = useMemo(
    () => unlockedPurchasedRecipes.filter((r) => purchasedRecipes[r.id] === true).length,
    [unlockedPurchasedRecipes, purchasedRecipes],
  );
  const modalPurchasedRecipes = unlockedPurchasedRecipes;
  const hasPendingPurchased = unverifiedUnlockedRecipes.length > 0;
  const purchasedLocked = unlockedPurchasedRecipes.length === 0;
  const minPurchasedUnlockLevel = useMemo(
    () => Math.min(...PURCHASED_RECIPES.map((r) => r.minHomeLevel)),
    [],
  );
  const purchasedLockedBody = useMemo(
    () => t.sidebarPlanner.purchasedUnlockAtLevel(minPurchasedUnlockLevel),
    [t, minPurchasedUnlockLevel],
  );

  const [lockedTooltip, setLockedTooltip] = useState<{
    id: string;
    title: string;
    body: string;
    unlockLevel: number | null;
    anchorRect: {
      top: number;
      bottom: number;
      left: number;
      right: number;
      width: number;
      height: number;
    };
  } | null>(null);

  const showLockedTooltip = useCallback(
    (el: HTMLElement, id: string, title: string, body: string, unlockLevel: number | null) => {
      const rect = el.getBoundingClientRect();
      setLockedTooltip({
        id,
        title,
        body,
        unlockLevel,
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

  const hideLockedTooltip = useCallback((id?: string) => {
    setLockedTooltip((prev) => {
      if (!prev) return null;
      if (id && prev.id !== id) return prev;
      return null;
    });
  }, []);

  useEffect(() => {
    if (!synergyLocked) hideLockedTooltip('synergy_map');
  }, [synergyLocked, hideLockedTooltip]);

  useEffect(() => {
    if (!purchasedLocked) hideLockedTooltip('purchased_recipes');
  }, [purchasedLocked, hideLockedTooltip]);

  useEffect(() => {
    if (!lockedTooltip) return;
    const clear = () => setLockedTooltip(null);
    window.addEventListener('resize', clear);
    window.addEventListener('scroll', clear, true);
    return () => {
      window.removeEventListener('resize', clear);
      window.removeEventListener('scroll', clear, true);
    };
  }, [lockedTooltip]);

  useEffect(() => {
    if (synergyLocked && activeSection === 'synergy_map') {
      setActiveSection('machines');
    }
  }, [synergyLocked, activeSection]);

  useEffect(() => {
    if (purchasedLocked && purchasedModalOpen) {
      setPurchasedModalOpen(false);
    }
  }, [purchasedLocked, purchasedModalOpen]);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Persistent filter states across tab switches
  const [itemsFilters, setItemsFilters] = useState<CatalogFilterState>(() => ({
    ...DEFAULT_FILTERS,
    pageSize: 24,
  }));
  const [recipesFilters, setRecipesFilters] = useState<CatalogFilterState>(DEFAULT_FILTERS);
  const [facilitiesFilters, setFacilitiesFilters] = useState<CatalogFilterState>(DEFAULT_FILTERS);

  // Persistent open reviewer selections across tab switches
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);

  // Create modal state (including inline callback for missing ingredients)
  const [createModal, setCreateModal] = useState<{
    open: boolean;
    entityType: EntityType;
    suggestedId?: string;
    suggestedName?: string;
  }>({ open: false, entityType: 'item' });
  const createCallbackRef = useRef<((newId: string) => void) | null>(null);
  const [evolutionFocusTarget, setEvolutionFocusTarget] = useState<MaterialOriginTarget | null>(
    null,
  );

  function handleNavigateToMaterialOrigin(target: Omit<MaterialOriginTarget, 'nonce'>) {
    if (target.kind === 'evolution') {
      setEvolutionFocusTarget({ ...target, nonce: Date.now() });
      setVisitedPlanners((prev) => (prev.evolution ? prev : { ...prev, evolution: true }));
      setActiveSection('evolution');
      setMobileNavOpen(false);
      return;
    }

    const recipe = db.recipes.find((r) => r.output_item_id === target.itemId);
    if (recipe) {
      setSelectedRecipeId(recipe.id);
    } else {
      setSelectedRecipeId(null);
      setRecipesFilters((prev) => ({ ...prev, search: target.displayName, page: 1 }));
    }
    setActiveSection('recipes');
    setMobileNavOpen(false);
  }

  function handleNavigateSection(section: ReviewSection, quickFilter?: string) {
    if (section === 'synergy_map' && synergyLocked) {
      return;
    }
    const targetSection: ReviewSection = section === 'star_wish' ? 'forced_items' : section;
    setActiveSection(targetSection);
    if (
      targetSection === 'evolution' ||
      targetSection === 'machines' ||
      targetSection === 'synergy_map' ||
      targetSection === 'forced_items' ||
      targetSection === 'catalog'
    ) {
      setVisitedPlanners((prev) =>
        prev[targetSection] ? prev : { ...prev, [targetSection]: true },
      );
    }
    setMobileNavOpen(false);
    if (section === 'items' && quickFilter === 'needs_attention') {
      setItemsFilters((prev) => ({ ...prev, onlyNeedsAttention: true, page: 1 }));
    } else if (section === 'recipes' && quickFilter === 'broken_refs') {
      setRecipesFilters((prev) => ({ ...prev, brokenRefsOnly: true, page: 1 }));
    }
  }

  function handleJumpToRecord(entityType: EntityType, id: string) {
    if (entityType === 'item') {
      setSelectedItemId(id);
      setActiveSection('items');
    } else if (entityType === 'recipe') {
      setSelectedRecipeId(id);
      setActiveSection('recipes');
    } else if (entityType === 'facility') {
      setSelectedFacilityId(id);
      setActiveSection('facilities');
    } else if (entityType === 'event') {
      setActiveSection('pending');
    }
  }

  function handleRequestCreateMissingItem(
    suggestedId: string,
    suggestedName: string,
    onCreatedItem: (newItemId: string) => void,
  ) {
    createCallbackRef.current = onCreatedItem;
    setCreateModal({
      open: true,
      entityType: 'item',
      suggestedId,
      suggestedName,
    });
  }

  const navItems: Array<{
    id: ReviewSection;
    label: string;
    icon: typeof LayoutDashboard;
    count: number | null;
    slotTop: string;
    slotHeight: string;
    locked?: boolean;
    lockedReason?: string;
    unlockLevel?: number | null;
  }> = [
    {
      id: 'evolution',
      label: isProfitMode ? t.nav.profitRoute : t.nav.evolution,
      icon: Caravan,
      count: null,
      slotTop: '32.4%',
      slotHeight: '4.15%',
    },
    {
      id: 'machines',
      label: t.nav.machines,
      icon: Cog,
      count: null,
      slotTop: '37.0%',
      slotHeight: '4.15%',
    },
    {
      id: 'synergy_map',
      label: t.nav.synergyMap,
      icon: Compass,
      count: null,
      slotTop: '41.6%',
      slotHeight: '4.15%',
      locked: synergyLocked,
      lockedReason: synergyLockedBody,
      unlockLevel: !hasClimatePossible ? minClimateUnlockLevel : null,
    },
    {
      id: 'forced_items',
      label: t.nav.forcedItems,
      icon: PackageCheck,
      count: forcedItemPrefs.items.length > 0 ? forcedItemPrefs.items.length : null,
      slotTop: '46.2%',
      slotHeight: '4.15%',
    },
    {
      id: 'catalog',
      label: t.openDatabaseReview,
      icon: BookOpen,
      count: null,
      slotTop: '50.8%',
      slotHeight: '4.15%',
    },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeSection)?.label || t.databaseReview;
  const pageTitle =
    activeSection === 'dashboard'
      ? t.dashboard.title
      : `${t.databaseReview} — ${activeNavLabel}`;

  const { metrics } = db;

  function renderMainSection() {
    if (db.loading) {
      return (
        <div className="space-y-3 p-2">
          <div className="h-16 animate-pulse rounded-2xl bg-[#122015]/70" />
          <div className="grid gap-3 md:grid-cols-3">
            <div className="h-36 animate-pulse rounded-2xl bg-[#E8C589]/25" />
            <div className="h-36 animate-pulse rounded-2xl bg-[#E8C589]/25" />
            <div className="h-36 animate-pulse rounded-2xl bg-[#E8C589]/25" />
          </div>
        </div>
      );
    }

    return (
      <>
        {activeSection === 'dashboard' && (
          <div className="hf-tab-enter">
            <AuditDashboardView t={t} onNavigateSection={handleNavigateSection} />
          </div>
        )}
        {activeSection === 'items' && (
          <div className="hf-tab-enter">
            <ItemsCatalogView
              t={t}
              language={language}
              filters={itemsFilters}
              onChangeFilters={(patch) =>
                setItemsFilters((prev) => ({ ...prev, ...patch }))
              }
              selectedId={selectedItemId}
              onSelectId={setSelectedItemId}
              onJumpToRecord={handleJumpToRecord}
              onOpenCreateItem={() => {
                createCallbackRef.current = null;
                setCreateModal({ open: true, entityType: 'item' });
              }}
            />
          </div>
        )}
        {activeSection === 'recipes' && (
          <div className="hf-tab-enter">
            <RecipesCatalogView
              t={t}
              language={language}
              filters={recipesFilters}
              onChangeFilters={(patch) =>
                setRecipesFilters((prev) => ({ ...prev, ...patch }))
              }
              selectedId={selectedRecipeId}
              onSelectId={setSelectedRecipeId}
              onJumpToRecord={handleJumpToRecord}
              onOpenCreateRecipe={() => {
                createCallbackRef.current = null;
                setCreateModal({ open: true, entityType: 'recipe' });
              }}
              onRequestCreateMissingItem={handleRequestCreateMissingItem}
            />
          </div>
        )}
        {activeSection === 'facilities' && (
          <div className="hf-tab-enter">
            <FacilitiesCatalogView
              t={t}
              language={language}
              filters={facilitiesFilters}
              onChangeFilters={(patch) =>
                setFacilitiesFilters((prev) => ({ ...prev, ...patch }))
              }
              selectedId={selectedFacilityId}
              onSelectId={setSelectedFacilityId}
              onJumpToRecord={handleJumpToRecord}
              onOpenCreateFacility={() => {
                createCallbackRef.current = null;
                setCreateModal({ open: true, entityType: 'facility' });
              }}
            />
          </div>
        )}
        {activeSection === 'pending' && (
          <div className="hf-tab-enter">
            <PendingRegistryView
              t={t}
              onJumpToRecord={handleJumpToRecord}
              onOpenCreateEvent={() => {
                createCallbackRef.current = null;
                setCreateModal({ open: true, entityType: 'event' });
              }}
            />
          </div>
        )}
        {visitedPlanners.evolution && !isDesktop && (
          <div
            className={activeSection === 'evolution' ? 'block hf-tab-enter' : 'hidden'}
            aria-hidden={activeSection !== 'evolution'}
          >
            <EvolutionPlannerView
              language={language}
              isDesktop={false}
              objective={objective}
              initialCurrentLevel={initialMotorhomeLevel}
              currentLevel={plannerLevels.currentLevel}
              desiredLevel={plannerLevels.desiredLevel}
              isActive={activeSection === 'evolution'}
              focusOrigin={evolutionFocusTarget}
              recalcNonce={recalcNonces.evolution}
              onSolvingChange={handleEvolutionSolvingChange}
            />
          </div>
        )}
        {visitedPlanners.machines && !isDesktop && (
          <div
            className={activeSection === 'machines' ? 'block hf-tab-enter' : 'hidden'}
            aria-hidden={activeSection !== 'machines'}
          >
            <MachinePlannerView
              language={language}
              isDesktop={false}
              objective={objective}
              initialCurrentLevel={initialMotorhomeLevel}
              currentLevel={plannerLevels.currentLevel}
              desiredLevel={plannerLevels.desiredLevel}
              isActive={activeSection === 'machines'}
              onNavigateToMaterialOrigin={handleNavigateToMaterialOrigin}
              recalcNonce={recalcNonces.machines}
              onSolvingChange={handleMachinesSolvingChange}
            />
          </div>
        )}
        {visitedPlanners.synergy_map && !isDesktop && (
          <div
            className={activeSection === 'synergy_map' ? 'block hf-tab-enter' : 'hidden'}
            aria-hidden={activeSection !== 'synergy_map'}
          >
            <SynergyMapView
              language={language}
              isDesktop={false}
              objective={objective}
              initialCurrentLevel={initialMotorhomeLevel}
              currentLevel={plannerLevels.currentLevel}
              desiredLevel={plannerLevels.desiredLevel}
              isActive={activeSection === 'synergy_map'}
              recalcNonce={recalcNonces.synergy_map}
              onSolvingChange={handleSynergySolvingChange}
            />
          </div>
        )}
        {visitedPlanners.forced_items && !isDesktop && (
          <div
            className={activeSection === 'forced_items' ? 'block hf-tab-enter' : 'hidden'}
            aria-hidden={activeSection !== 'forced_items'}
          >
            <ForcedItemsView
              language={language}
              isDesktop={false}
              currentLevel={plannerLevels.currentLevel}
              desiredLevel={plannerLevels.desiredLevel}
              isActive={activeSection === 'forced_items'}
              recalcNonce={recalcNonces.forced_items}
              motorhomePlanSnapshot={cachedSynergyStage?.plan ?? null}
              machineOverrides={machineOverrides}
              initialSubTab={initialForcedSubTab}
            />
          </div>
        )}
        {visitedPlanners.catalog && !isDesktop && (
          <div
            className={activeSection === 'catalog' ? 'block hf-tab-enter' : 'hidden'}
            aria-hidden={activeSection !== 'catalog'}
          >
            <CatalogWorkspace
              language={language}
              onChangeLanguage={onChangeLanguage}
              onBackToHome={onBackToHome}
              embedded={true}
              isDesktop={false}
            />
          </div>
        )}
      </>
    );
  }

  const stageBackgroundSrc =
    activeSection === 'evolution' ||
    activeSection === 'machines' ||
    activeSection === 'synergy_map' ||
    activeSection === 'forced_items' ||
    activeSection === 'catalog'
      ? PLANNER_BACKGROUND_SRC
      : REVIEW_BACKGROUND_SRC;

  return (
    <div className="viewport-shell relative m-0 flex flex-col items-center justify-start bg-[#120C07] p-0 text-[#F0EBDD] md:justify-center">
      {isDesktop ? (
        <>
          {/* Complementary Ambient Backdrop for Ultrawide / Tall Desktop Viewports */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden"
          >
            <img
              src={stageBackgroundSrc}
              alt=""
              loading="eager"
              decoding="sync"
              fetchPriority="high"
              draggable={false}
              className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl brightness-[0.45] saturate-110"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#171208]/45 via-transparent to-[#140D06]/55" />
          </div>

          {/* Desktop & Tablet Open-Book Reconstruction Stage (>= 768px) */}
          <div
            aria-label={`HOMELAND FORGE — ${t.databaseReview}`}
            className="review-book-stage relative z-10 select-none"
          >
        {/* Preserved Single Background Artwork */}
        <img
          src={stageBackgroundSrc}
          alt=""
          loading="eager"
          decoding="sync"
          fetchPriority="high"
          draggable={false}
          className="pointer-events-none absolute inset-0 block h-full w-full"
        />

        {/* Independent Interactive HTML/CSS/React Overlay Layer */}
        <div className="absolute inset-0">
          {/* Clickable HOMELAND FORGE emblem to return Home */}
          {onBackToHome && (
            <button
              type="button"
              onClick={onBackToHome}
              aria-label={t.backToHome}
              title={t.backToHome}
              style={{ left: '1.35%', width: '14.65%', top: '2.2%', height: '13.5%' }}
              className="absolute z-30 cursor-pointer rounded-[0.8cqw] transition-colors hover:bg-[#F5D68E]/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8BE54]"
            />
          )}

          {/* 0. Sidebar Global Controls Above Navbar (Back to Home + PT-BR, Motorhome Level, Recalculate) */}
          {isPlannerSection && (
            <div
              className="absolute z-30 flex flex-col gap-[0.26cqw] px-[0.38cqw]"
              style={{ left: '1.35%', width: '14.65%', top: '17.3%' }}
            >
              {/* Top Row: Back to Home + Language Selector */}
              <div
                className={
                  onBackToHome
                    ? 'grid grid-cols-[1.24fr_0.96fr] items-center gap-[0.24cqw]'
                    : 'block'
                }
              >
                {onBackToHome && (
                  <motion.button
                    type="button"
                    onClick={onBackToHome}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.965 }}
                    transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                    title={t.backToHome}
                    className="group flex w-full cursor-pointer items-center justify-center gap-[0.24cqw] rounded-[0.68cqw] border-[0.11cqw] border-[#C9963B]/75 bg-[#0F2013]/92 px-[0.32cqw] py-[0.28cqw] text-[0.64cqw] font-serif-book font-bold text-[#FFF4DA] shadow-[inset_0_1px_0_rgba(255,232,165,0.16),0_2px_6px_rgba(0,0,0,0.45)] transition-colors hover:border-[#E8BE54] hover:bg-[#19331E] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#E8BE54]"
                  >
                    <ArrowLeft className="h-[0.72cqw] w-[0.72cqw] shrink-0 text-[#E6BC5A] transition-transform duration-150 group-hover:-translate-x-[0.1cqw]" />
                    <span className="truncate whitespace-nowrap">{t.backToHome}</span>
                  </motion.button>
                )}
                <LanguageSelector
                  value={language}
                  onChange={onChangeLanguage}
                  ariaLabel={t.sidebarPlanner.languageLabel}
                  variant="sidebar"
                  dropdownAlign="left"
                />
              </div>

              {/* Motorhome Level Steppers (Current & Target) */}
              <div className="rounded-[0.72cqw] border-[0.11cqw] border-[#C9963B]/75 bg-[#0F2013]/92 px-[0.52cqw] py-[0.28cqw] shadow-[inset_0_1px_0_rgba(255,232,165,0.16),0_2px_6px_rgba(0,0,0,0.45)]">
                <div className="flex items-center justify-center gap-[0.28cqw]">
                  <Caravan className="h-[0.76cqw] w-[0.76cqw] shrink-0 text-[#F2CB68]" />
                  <span className="truncate font-serif-book text-[0.58cqw] font-bold tracking-[0.02em] text-[#F5DB8B]">
                    {t.sidebarPlanner.motorhomeLevel}
                  </span>
                </div>
                <div className={isProfitMode ? 'mt-[0.2cqw] grid grid-cols-1' : 'mt-[0.2cqw] grid grid-cols-2 gap-[0.34cqw]'}>
                  <div className="flex flex-col items-center">
                    <span className="mb-[0.08cqw] font-serif-book text-[0.5cqw] font-semibold uppercase tracking-[0.04em] text-[#D8CEB3]">
                      {t.sidebarPlanner.currentShort}
                    </span>
                    <div
                      className={`flex items-center justify-between overflow-hidden rounded-[0.48cqw] border border-[#C4963D]/70 bg-[#18301D] focus-within:border-[#FFE28A] ${
                        isProfitMode ? 'w-[76%]' : 'w-full'
                      }`}
                    >
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => stepPlannerCurrentLevel(-1)}
                        disabled={plannerLevels.currentLevel <= 1}
                        aria-label={`${t.sidebarPlanner.motorhomeLevel} ${t.sidebarPlanner.currentShort} -`}
                        className="flex cursor-pointer items-center justify-center px-[0.24cqw] py-[0.18cqw] text-[#E9C97B] transition-colors hover:bg-[#264A2D] disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ChevronLeft className="h-[0.68cqw] w-[0.68cqw]" />
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={2}
                        aria-label={`${t.sidebarPlanner.motorhomeLevel} ${t.sidebarPlanner.currentShort}`}
                        value={currentLevelInput}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                          setCurrentLevelInput(digits);
                        }}
                        onBlur={commitCurrentLevelInput}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            commitCurrentLevelInput();
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            setCurrentLevelInput(String(plannerLevels.currentLevel));
                            e.currentTarget.blur();
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            stepPlannerCurrentLevel(1);
                          } else if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            stepPlannerCurrentLevel(-1);
                          }
                        }}
                        className="w-[1.85cqw] min-w-0 select-text bg-transparent text-center font-display-book text-[0.84cqw] font-bold leading-none tabular-nums text-[#FFF5DC] focus:bg-[#234329] focus:outline-none"
                      />
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => stepPlannerCurrentLevel(1)}
                        disabled={plannerLevels.currentLevel >= maxCurrentHomeLevel}
                        aria-label={`${t.sidebarPlanner.motorhomeLevel} ${t.sidebarPlanner.currentShort} +`}
                        className="flex cursor-pointer items-center justify-center px-[0.24cqw] py-[0.18cqw] text-[#E9C97B] transition-colors hover:bg-[#264A2D] disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ChevronRight className="h-[0.68cqw] w-[0.68cqw]" />
                      </button>
                    </div>
                  </div>

                  {!isProfitMode && (
                  <div className="flex flex-col items-center">
                    <span className="mb-[0.08cqw] font-serif-book text-[0.5cqw] font-semibold uppercase tracking-[0.04em] text-[#D8CEB3]">
                      {t.sidebarPlanner.desiredShort}
                    </span>
                    <div className="flex w-full items-center justify-between overflow-hidden rounded-[0.48cqw] border border-[#C4963D]/70 bg-[#18301D] focus-within:border-[#FFE28A]">
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => stepPlannerDesiredLevel(-1)}
                        disabled={plannerLevels.desiredLevel <= plannerLevels.currentLevel + 1}
                        aria-label={`${t.sidebarPlanner.motorhomeLevel} ${t.sidebarPlanner.desiredShort} -`}
                        className="flex cursor-pointer items-center justify-center px-[0.24cqw] py-[0.18cqw] text-[#E9C97B] transition-colors hover:bg-[#264A2D] disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ChevronLeft className="h-[0.68cqw] w-[0.68cqw]" />
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={2}
                        aria-label={`${t.sidebarPlanner.motorhomeLevel} ${t.sidebarPlanner.desiredShort}`}
                        value={desiredLevelInput}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                          setDesiredLevelInput(digits);
                        }}
                        onBlur={commitDesiredLevelInput}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            commitDesiredLevelInput();
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            setDesiredLevelInput(String(plannerLevels.desiredLevel));
                            e.currentTarget.blur();
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            stepPlannerDesiredLevel(1);
                          } else if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            stepPlannerDesiredLevel(-1);
                          }
                        }}
                        className="w-[1.85cqw] min-w-0 select-text bg-transparent text-center font-display-book text-[0.84cqw] font-bold leading-none tabular-nums text-[#FFF5DC] focus:bg-[#234329] focus:outline-none"
                      />
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => stepPlannerDesiredLevel(1)}
                        disabled={plannerLevels.desiredLevel >= MAX_HOME_LEVEL}
                        aria-label={`${t.sidebarPlanner.motorhomeLevel} ${t.sidebarPlanner.desiredShort} +`}
                        className="flex cursor-pointer items-center justify-center px-[0.24cqw] py-[0.18cqw] text-[#E9C97B] transition-colors hover:bg-[#264A2D] disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ChevronRight className="h-[0.68cqw] w-[0.68cqw]" />
                      </button>
                    </div>
                  </div>
                  )}
                </div>
              </div>

              {/* Recalculate Plan Button */}
              <motion.button
                type="button"
                disabled={isCurrentSectionSolving}
                onClick={handleTriggerRecalculate}
                whileHover={{ scale: 1.018, y: -1 }}
                whileTap={{ scale: 0.975 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="hf-btn-sheen inline-flex w-full cursor-pointer items-center justify-center gap-[0.34cqw] rounded-[0.68cqw] border-[0.13cqw] border-[#E8BE54] bg-gradient-to-b from-[#4E7124] via-[#3B5718] to-[#283C0E] px-[0.5cqw] py-[0.3cqw] font-display-book text-[0.71cqw] font-bold tracking-wide text-[#FFF5DC] shadow-[inset_0_1px_0_rgba(255,244,198,0.35),0_2px_6px_rgba(0,0,0,0.55)] transition-all hover:brightness-110 disabled:cursor-wait disabled:opacity-70"
              >
                <RefreshCw
                  className={`h-[0.75cqw] w-[0.75cqw] shrink-0 text-[#F6D778] transition-transform duration-300 ${
                    isCurrentSectionSolving ? 'animate-spin' : ''
                  }`}
                />
                <span className="truncate">
                  {isCurrentSectionSolving
                    ? t.sidebarPlanner.recalculatingBtn
                    : t.sidebarPlanner.recalculateBtn}
                </span>
              </motion.button>
            </div>
          )}

          {/* 1. Sidebar Navigation Buttons (ornate gold-beveled plaques gold-beveled plaques) */}
          <nav aria-label={t.databaseReview}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const locked = Boolean(item.locked);
              const active = !locked && activeSection === item.id;
              return (
                <div
                  key={item.id}
                  style={{
                    left: '1.35%',
                    width: '14.65%',
                    top: item.slotTop,
                    height: item.slotHeight,
                  }}
                  onMouseEnter={(e) => {
                    if (locked && item.lockedReason) {
                      showLockedTooltip(
                        e.currentTarget,
                        item.id,
                        item.label,
                        item.lockedReason,
                        item.unlockLevel ?? null,
                      );
                    }
                  }}
                  onMouseLeave={() => hideLockedTooltip(item.id)}
                  className={`absolute ${locked ? 'cursor-not-allowed' : ''}`}
                >
                  <motion.button
                    type="button"
                    disabled={locked}
                    aria-disabled={locked}
                    onClick={() => handleNavigateSection(item.id)}
                    whileHover={locked ? undefined : { x: 3, scale: 1.016 }}
                    whileTap={locked ? undefined : { scale: 0.975 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className={`group relative flex h-full w-full items-center justify-between pl-[1.48cqw] pr-[1.45cqw] transition-colors duration-150 ${
                      locked
                        ? 'pointer-events-none cursor-not-allowed text-[#8B8776]'
                        : active
                          ? 'cursor-pointer text-[#FFF4DA]'
                          : 'cursor-pointer text-[#E5DBC4] hover:text-[#FFF4DA]'
                    }`}
                  >
                    <SidebarPlaqueFrame active={active} locked={locked} />

                    <span className="relative z-10 flex min-w-0 items-center gap-[0.38cqw]">
                      <Icon
                        className={`h-[0.92cqw] w-[0.92cqw] shrink-0 transition-transform duration-150 ${
                          locked
                            ? 'text-[#736F5E]'
                            : active
                              ? 'text-[#FFE28A] group-hover:scale-110'
                              : 'text-[#D9BD83] group-hover:scale-110 group-hover:text-[#F6DC97]'
                        }`}
                      />
                      <span className="truncate font-serif-book text-[0.71cqw] font-bold drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]">
                        {item.label}
                      </span>
                    </span>
                    {locked ? (
                      <Lock
                        aria-hidden="true"
                        className="relative z-10 ml-[0.22cqw] h-[0.76cqw] w-[0.76cqw] shrink-0 text-[#8B836B]"
                      />
                    ) : (
                      item.count !== null && (
                        <span
                          className={`relative z-10 ml-[0.22cqw] shrink-0 rounded-[0.2cqw] border px-[0.3cqw] py-[0.04cqw] font-mono text-[0.66cqw] font-bold tabular-nums ${
                            active
                              ? 'border-[#F2CE6D]/75 bg-[#20300C]/90 text-[#FFF4DA]'
                              : 'border-[#738361]/45 bg-[#0D190F]/85 text-[#DFD7C2] group-hover:border-[#C5A462]/60'
                          }`}
                        >
                          {item.count}
                        </span>
                      )
                    )}
                  </motion.button>
                </div>
              );
            })}
          </nav>

          {/* 1.5. Purchased Recipes Ornate Brown Plaque Button + Pending Reminder Below Last Nav Button */}
          {isPlannerSection && (
            <>
              <div
                style={{
                  left: '1.35%',
                  width: '14.65%',
                  top: '55.8%',
                  height: '4.15%',
                }}
                onMouseEnter={(e) => {
                  if (purchasedLocked) {
                    showLockedTooltip(
                      e.currentTarget,
                      'purchased_recipes',
                      t.sidebarPlanner.purchasedRecipesTitle,
                      purchasedLockedBody,
                      minPurchasedUnlockLevel,
                    );
                  }
                }}
                onMouseLeave={() => hideLockedTooltip('purchased_recipes')}
                className={`absolute z-20 ${purchasedLocked ? 'cursor-not-allowed' : ''}`}
              >
                <motion.button
                  type="button"
                  disabled={purchasedLocked}
                  aria-disabled={purchasedLocked}
                  onClick={() => {
                    if (!purchasedLocked) setPurchasedModalOpen(true);
                  }}
                  whileHover={purchasedLocked ? undefined : { x: 3, scale: 1.016 }}
                  whileTap={purchasedLocked ? undefined : { scale: 0.975 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className={`group relative flex h-full w-full items-center justify-between pl-[1.48cqw] pr-[1.45cqw] transition-all duration-150 ${
                    purchasedLocked
                      ? 'pointer-events-none cursor-not-allowed text-[#92826B]'
                      : 'cursor-pointer text-[#FFF4DA] hover:brightness-110'
                  }`}
                >
                  <SidebarPlaqueFrame
                    active={!purchasedLocked && hasPendingPurchased}
                    tone="brown"
                    locked={purchasedLocked}
                  />

                  <span className="relative z-10 flex min-w-0 items-center gap-[0.36cqw]">
                    <ScrollText
                      className={`h-[0.88cqw] w-[0.88cqw] shrink-0 transition-transform duration-150 ${
                        purchasedLocked
                          ? 'text-[#7C6D58]'
                          : hasPendingPurchased
                            ? 'text-[#FFE28A] group-hover:scale-110 group-hover:-rotate-6'
                            : 'text-[#E9C474] group-hover:scale-110 group-hover:-rotate-6 group-hover:text-[#FFE28A]'
                      }`}
                    />
                    <span className="truncate font-serif-book text-[0.68cqw] font-bold drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]">
                      {t.sidebarPlanner.purchasedRecipesTitle}
                    </span>
                  </span>

                  {purchasedLocked ? (
                    <Lock
                      aria-hidden="true"
                      className="relative z-10 ml-[0.22cqw] h-[0.76cqw] w-[0.76cqw] shrink-0 text-[#8E7D63]"
                    />
                  ) : hasPendingPurchased ? (
                    <span className="relative z-10 ml-[0.22cqw] inline-flex shrink-0 items-center gap-[0.16cqw] rounded-[0.26cqw] border border-[#FFE082]/85 bg-[#D97706] px-[0.28cqw] py-[0.04cqw] font-mono text-[0.58cqw] font-black tabular-nums text-[#FFFBEB]">
                      <span className="h-[0.32cqw] w-[0.32cqw] animate-ping rounded-full bg-[#FFFBEB]" />
                      <span>! {unverifiedUnlockedRecipes.length}</span>
                    </span>
                  ) : unlockedPurchasedRecipes.length > 0 ? (
                    <span className="relative z-10 ml-[0.22cqw] shrink-0 rounded-[0.24cqw] border border-[#D4A44C]/65 bg-[#241505]/90 px-[0.28cqw] py-[0.04cqw] font-mono text-[0.58cqw] font-bold tabular-nums text-[#F3DB9B]">
                      {ownedPurchasedCount}/{unlockedPurchasedRecipes.length}
                    </span>
                  ) : null}
                </motion.button>
              </div>

              <AnimatePresence>
                {hasPendingPurchased && (
                  <motion.button
                    key="desktop-pending-purchased-reminder"
                    type="button"
                    onClick={() => setPurchasedModalOpen(true)}
                    style={{
                      left: '1.75%',
                      width: '13.85%',
                      top: '60.4%',
                    }}
                    initial={{ opacity: 0, y: -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    whileHover={{ scale: 1.025, y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute z-20 cursor-pointer rounded-[0.55cqw] border border-[#E8B84B]/80 bg-[#3B2408]/94 px-[0.45cqw] py-[0.22cqw] text-center font-serif-book text-[0.53cqw] font-semibold leading-tight text-[#FDE68A] shadow-[0_2px_6px_rgba(0,0,0,0.55)] transition-colors hover:border-[#FFE082] hover:bg-[#4A2E0B]"
                  >
                    {t.sidebarPlanner.purchasedReminderQuestion(unverifiedUnlockedRecipes.length)}
                  </motion.button>
                )}
              </AnimatePresence>
            </>
          )}

          {/* Bottom-Left Feedback / Bug Report Notice */}
          <div
            style={{
              left: '1.35%',
              width: '14.65%',
              bottom: '2.2%',
            }}
            className="absolute z-20"
          >
            <FeedbackNotice language={language} variant="sidebar-desktop" />
          </div>

          {/* 3–5. Right Page Workspace: keep visited planners mounted so switching tabs never recalculates */}
          <h1 className="sr-only">{pageTitle}</h1>
          {visitedPlanners.evolution && (
            <main
              className={activeSection === 'evolution' ? 'absolute z-20 hf-tab-enter' : 'hidden'}
              style={{ left: '17.35%', width: '81.55%', top: '1.65%', height: '96.7%' }}
              aria-hidden={activeSection !== 'evolution'}
            >
              <EvolutionPlannerView
                language={language}
                isDesktop={true}
                objective={objective}
                initialCurrentLevel={initialMotorhomeLevel}
                currentLevel={plannerLevels.currentLevel}
                desiredLevel={plannerLevels.desiredLevel}
                isActive={activeSection === 'evolution'}
                focusOrigin={evolutionFocusTarget}
                recalcNonce={recalcNonces.evolution}
                onSolvingChange={handleEvolutionSolvingChange}
              />
            </main>
          )}
          {visitedPlanners.machines && (
            <main
              className={activeSection === 'machines' ? 'absolute z-20 hf-tab-enter' : 'hidden'}
              style={{ left: '17.35%', width: '81.55%', top: '1.65%', height: '96.7%' }}
              aria-hidden={activeSection !== 'machines'}
            >
              <MachinePlannerView
                language={language}
                isDesktop={true}
                objective={objective}
                initialCurrentLevel={initialMotorhomeLevel}
                currentLevel={plannerLevels.currentLevel}
                desiredLevel={plannerLevels.desiredLevel}
                isActive={activeSection === 'machines'}
                onNavigateToMaterialOrigin={handleNavigateToMaterialOrigin}
                recalcNonce={recalcNonces.machines}
                onSolvingChange={handleMachinesSolvingChange}
              />
            </main>
          )}
          {visitedPlanners.synergy_map && (
            <main
              className={activeSection === 'synergy_map' ? 'absolute z-20 hf-tab-enter' : 'hidden'}
              style={{ left: '17.35%', width: '81.55%', top: '1.65%', height: '96.7%' }}
              aria-hidden={activeSection !== 'synergy_map'}
            >
              <SynergyMapView
                language={language}
                isDesktop={true}
                objective={objective}
                initialCurrentLevel={initialMotorhomeLevel}
                currentLevel={plannerLevels.currentLevel}
                desiredLevel={plannerLevels.desiredLevel}
                isActive={activeSection === 'synergy_map'}
                recalcNonce={recalcNonces.synergy_map}
                onSolvingChange={handleSynergySolvingChange}
              />
            </main>
          )}
          {visitedPlanners.forced_items && (
            <main
              className={activeSection === 'forced_items' ? 'absolute z-20 hf-tab-enter' : 'hidden'}
              style={{ left: '17.35%', width: '81.55%', top: '1.65%', height: '96.7%' }}
              aria-hidden={activeSection !== 'forced_items'}
            >
              <ForcedItemsView
                language={language}
                isDesktop={true}
                currentLevel={plannerLevels.currentLevel}
                desiredLevel={plannerLevels.desiredLevel}
                isActive={activeSection === 'forced_items'}
                recalcNonce={recalcNonces.forced_items}
                motorhomePlanSnapshot={cachedSynergyStage?.plan ?? null}
                machineOverrides={machineOverrides}
                initialSubTab={initialForcedSubTab}
              />
            </main>
          )}
          {visitedPlanners.catalog && (
            <main
              className={activeSection === 'catalog' ? 'absolute z-20 hf-tab-enter' : 'hidden'}
              style={{ left: '17.35%', width: '81.55%', top: '1.65%', height: '96.7%' }}
              aria-hidden={activeSection !== 'catalog'}
            >
              <CatalogWorkspace
                language={language}
                onChangeLanguage={onChangeLanguage}
                onBackToHome={onBackToHome}
                embedded={true}
                isDesktop={true}
              />
            </main>
          )}
          {!isPlannerSection && (
            <>
              <div
                className="absolute flex items-center gap-[0.55cqw]"
                style={{ right: '2.6%', top: '2.5%' }}
              >
                {onBackToHome && (
                  <motion.button
                    type="button"
                    onClick={onBackToHome}
                    whileHover={{ y: -1, scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    transition={{ duration: 0.14 }}
                    className="inline-flex cursor-pointer items-center gap-[0.3cqw] rounded-[0.6cqw] border border-[#8B5D30]/55 bg-[#202D24]/92 px-[0.65cqw] py-[0.26cqw] font-serif-book text-[0.7cqw] font-bold text-[#F5E7C6] shadow-sm transition-colors hover:border-[#D9BD83] hover:bg-[#29382D]"
                  >
                    <ArrowLeft className="h-[0.78cqw] w-[0.78cqw] text-[#D9BD83]" />
                    <span>{t.backToHome}</span>
                  </motion.button>
                )}
                {db.pendingFallbackFile ? (
                  <button
                    type="button"
                    onClick={() => {
                      const f = db.pendingFallbackFile;
                      if (!f) return;
                      const blob = new Blob([f.content], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = f.filename;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="inline-flex cursor-pointer items-center gap-[0.3cqw] rounded-[0.6cqw] border border-[#8E2418]/50 bg-[#F9E3DD] px-[0.55cqw] py-[0.22cqw] font-serif-book text-[0.68cqw] font-semibold text-[#6F1D13] hover:bg-[#F3C8BE]"
                    title={db.saveError || t.common.offlineCache}
                  >
                    <span className="h-[0.42cqw] w-[0.42cqw] rounded-full bg-[#8E2418]" />
                    <span>{`${t.common.offlineCache}: ${db.pendingFallbackFile.filename}`}</span>
                  </button>
                ) : (
                  <span
                    className={`inline-flex items-center gap-[0.3cqw] rounded-[0.6cqw] border px-[0.55cqw] py-[0.22cqw] font-serif-book text-[0.68cqw] font-medium ${
                      db.saveError
                        ? 'border-[#8E2418]/50 bg-[#F9E3DD] text-[#6F1D13]'
                        : 'border-[#8B5D30]/40 bg-[#F4DFC0]/80 text-[#4A2711]'
                    }`}
                    title={
                      db.saving
                        ? t.common.saving
                        : db.saveError
                          ? db.saveError
                          : db.browserMirrorRestoredAt
                            ? `${t.common.saved} (restaurado do IndexedDB)`
                            : db.browserMirrorSynced
                              ? `${t.common.saved} + IndexedDB`
                              : t.common.saved
                    }
                  >
                    <span
                      className={`h-[0.42cqw] w-[0.42cqw] rounded-full ${
                        db.saving ? 'bg-amber-600 animate-pulse' : db.saveError ? 'bg-[#8E2418]' : 'bg-[#3D7A22]'
                      }`}
                    />
                    <span className="max-w-[18cqw] truncate">
                      {db.saving
                        ? t.common.saving
                        : db.saveError
                          ? db.saveError
                          : db.browserMirrorSynced
                            ? `${t.common.saved} + Navegador`
                            : t.common.saved}
                    </span>
                  </span>
                )}
                <LanguageSelector
                  value={language}
                  onChange={onChangeLanguage}
                  ariaLabel="Language"
                  compact
                />
              </div>

              {/* 4. Top Audit Ribbon: Live KPIs & Audit Completion Progress Bar */}
              <section
                aria-label={t.dashboard.overallProgress}
                className="absolute flex items-center justify-between gap-[0.5cqw] px-[1.0cqw]"
                style={{ left: '18.2%', width: '79.6%', top: '13.9%', height: '9.5%' }}
              >
                <div className="flex flex-1 items-center justify-between gap-[0.35cqw]">
                  {/* Primary Entity Totals */}
                  <button
                    type="button"
                    onClick={() => handleNavigateSection('items')}
                    className="hf-tactile flex cursor-pointer items-center gap-[0.42cqw] rounded-[0.6cqw] px-[0.45cqw] py-[0.22cqw] text-left hover:bg-[#9B6B38]/12"
                  >
                    <Package className="h-[1.55cqw] w-[1.55cqw] shrink-0 text-[#6F411B]" />
                    <div>
                      <div className="font-serif-book text-[0.66cqw] leading-none text-[#5F3517]">
                        {ribbon.items}
                      </div>
                      <div className="mt-[0.12cqw] font-display-book text-[1.65cqw] font-bold leading-none tabular-nums text-[#2A1306]">
                        {metrics.items.total}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavigateSection('recipes')}
                    className="hf-tactile flex cursor-pointer items-center gap-[0.42cqw] rounded-[0.6cqw] px-[0.45cqw] py-[0.22cqw] text-left hover:bg-[#9B6B38]/12"
                  >
                    <ChefHat className="h-[1.55cqw] w-[1.55cqw] shrink-0 text-[#6F411B]" />
                    <div>
                      <div className="font-serif-book text-[0.66cqw] leading-none text-[#5F3517]">
                        {ribbon.recipes}
                      </div>
                      <div className="mt-[0.12cqw] font-display-book text-[1.65cqw] font-bold leading-none tabular-nums text-[#2A1306]">
                        {metrics.recipes.total}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavigateSection('facilities')}
                    className="hf-tactile flex cursor-pointer items-center gap-[0.42cqw] rounded-[0.6cqw] px-[0.45cqw] py-[0.22cqw] text-left hover:bg-[#9B6B38]/12"
                  >
                    <Factory className="h-[1.55cqw] w-[1.55cqw] shrink-0 text-[#6F411B]" />
                    <div>
                      <div className="font-serif-book text-[0.66cqw] leading-none text-[#5F3517]">
                        {ribbon.facilities}
                      </div>
                      <div className="mt-[0.12cqw] font-display-book text-[1.65cqw] font-bold leading-none tabular-nums text-[#2A1306]">
                        {metrics.facilities.total}
                      </div>
                    </div>
                  </button>

                  {/* Engraved Vertical Divider */}
                  <div className="h-[3.2cqw] w-px bg-[#8B5D30]/35" />

                  {/* Audit Status Indicators */}
                  <div className="flex items-center gap-[0.38cqw] px-[0.25cqw]">
                    <CheckCircle2 className="h-[1.22cqw] w-[1.22cqw] shrink-0 text-[#2E6B1E]" />
                    <div>
                      <div className="font-serif-book text-[0.64cqw] leading-none text-[#5F3517]">
                        {ribbon.verified}
                      </div>
                      <div className="mt-[0.12cqw] font-display-book text-[1.42cqw] font-bold leading-none tabular-nums text-[#2A1306]">
                        {metrics.overall.verified}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-[0.38cqw] px-[0.25cqw]">
                    <Hourglass className="h-[1.18cqw] w-[1.18cqw] shrink-0 text-[#9B6415]" />
                    <div>
                      <div className="font-serif-book text-[0.64cqw] leading-none text-[#5F3517]">
                        {ribbon.partial}
                      </div>
                      <div className="mt-[0.12cqw] font-display-book text-[1.42cqw] font-bold leading-none tabular-nums text-[#2A1306]">
                        {metrics.overall.partiallyVerified}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleNavigateSection('pending')}
                    className="flex cursor-pointer items-center gap-[0.38cqw] rounded-[0.6cqw] px-[0.35cqw] py-[0.2cqw] text-left transition-colors hover:bg-[#9B6B38]/12"
                  >
                    <AlertTriangle className="h-[1.22cqw] w-[1.22cqw] shrink-0 text-[#B44A18]" />
                    <div>
                      <div className="font-serif-book text-[0.64cqw] leading-none text-[#5F3517]">
                        {ribbon.pending}
                      </div>
                      <div className="mt-[0.12cqw] font-display-book text-[1.42cqw] font-bold leading-none tabular-nums text-[#8F2816]">
                        {metrics.overall.pending}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavigateSection('pending')}
                    className="flex cursor-pointer items-center gap-[0.38cqw] rounded-[0.6cqw] px-[0.35cqw] py-[0.2cqw] text-left transition-colors hover:bg-[#9B6B38]/12"
                  >
                    <XCircle className="h-[1.22cqw] w-[1.22cqw] shrink-0 text-[#A7241A]" />
                    <div>
                      <div className="font-serif-book text-[0.64cqw] leading-none text-[#5F3517]">
                        {ribbon.incorrect}
                      </div>
                      <div className="mt-[0.12cqw] font-display-book text-[1.42cqw] font-bold leading-none tabular-nums text-[#8F1B12]">
                        {metrics.overall.incorrect}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavigateSection('pending')}
                    className="flex cursor-pointer items-center gap-[0.38cqw] rounded-[0.6cqw] px-[0.35cqw] py-[0.2cqw] text-left transition-colors hover:bg-[#9B6B38]/12"
                  >
                    <Scale className="h-[1.18cqw] w-[1.18cqw] shrink-0 text-[#49518D]" />
                    <div>
                      <div className="font-serif-book text-[0.64cqw] leading-none text-[#5F3517]">
                        {ribbon.conflicts}
                      </div>
                      <div className="mt-[0.12cqw] font-display-book text-[1.42cqw] font-bold leading-none tabular-nums text-[#2A1306]">
                        {metrics.overall.conflicts}
                      </div>
                    </div>
                  </button>
                </div>

                {/* Engraved Vertical Divider */}
                <div className="h-[3.2cqw] w-px bg-[#8B5D30]/35" />

                {/* Right Audit Completion Progress Bar */}
                <div className="flex w-[16.2cqw] shrink-0 flex-col justify-center px-[0.3cqw]">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-serif-book text-[0.76cqw] font-semibold text-[#3C1E0B]">
                      {t.dashboard.overallProgress}
                    </span>
                    <span className="font-display-book text-[1.35cqw] font-bold leading-none tabular-nums text-[#2B1306]">
                      {metrics.overall.completionPct}%
                    </span>
                  </div>
                  <div className="mt-[0.38cqw] flex items-center gap-[0.35cqw]">
                    <span className="flex h-[0.92cqw] w-[0.92cqw] shrink-0 items-center justify-center rounded-full border border-[#8E5D2D]/70 bg-[#F2D8AE] font-mono text-[0.62cqw] font-bold text-[#6A3C16]">
                      +
                    </span>
                    <div className="relative h-[0.72cqw] flex-1 overflow-hidden rounded-full border border-[#8E5D2D]/65 bg-[#D4AE79]/65 shadow-[inset_0_1px_2px_rgba(62,32,8,0.28)]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#4E8022] via-[#659B2E] to-[#7CB63E] transition-all duration-300"
                        style={{ width: `${metrics.overall.completionPct}%` }}
                      />
                    </div>
                    <span className="flex h-[0.92cqw] w-[0.92cqw] shrink-0 items-center justify-center rounded-full border border-[#8E5D2D]/70 bg-[#F2D8AE] font-mono text-[0.62cqw] font-bold text-[#6A3C16]">
                      ✦
                    </span>
                  </div>
                </div>
              </section>

              {/* 5. Central Forest-Green Board Workspace */}
              <main
                className="absolute overflow-hidden"
                style={{ left: '18.25%', width: '79.7%', top: '30.55%', height: '62.95%' }}
              >
                <div key={activeSection} className="hf-subtle-reveal h-full w-full px-[1.5cqw] py-[1.0cqw]">
                  {renderMainSection()}
                </div>
              </main>
            </>
          )}
        </div>
          </div>
        </>
      ) : (
        /* Mobile Responsive Shell (< 768px) */
        <div className="flex min-h-screen min-h-svh w-full flex-col overflow-x-hidden bg-[#142117]">
        <AnimatePresence>
          {mobileNavOpen && (
            <motion.div
              key="mobile-nav-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 z-50 flex bg-[#0B120C]/85 backdrop-blur-[2px]"
            >
              <motion.div
                key="mobile-nav-drawer"
                initial={{ x: -304 }}
                animate={{ x: 0 }}
                exit={{ x: -304 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                onClick={(e) => e.stopPropagation()}
                className="forest-scroll relative h-full w-[300px] max-w-[88vw] overflow-y-auto bg-[#132215] shadow-2xl"
              >
                <div className="relative flex min-h-full w-full flex-col">
                  {/* 3-slice native <img> background preserving top crest & bottom lantern/books */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex flex-col select-none"
                  >
                    <div className="relative aspect-[460/495] w-full shrink-0 overflow-hidden">
                      <img
                        src={MOBILE_DRAWER_BG_SRC}
                        alt=""
                        draggable={false}
                        className="absolute inset-x-0 top-0 h-[338.3838%] w-full max-w-none"
                      />
                    </div>
                    <div className="relative min-h-[220px] w-full flex-1 overflow-hidden">
                      <img
                        src={MOBILE_DRAWER_BG_SRC}
                        alt=""
                        draggable={false}
                        className="absolute inset-x-0 top-[-115.1163%] h-[389.5349%] w-full max-w-none"
                      />
                    </div>
                    <div className="relative aspect-[460/750] w-full shrink-0 overflow-hidden">
                      <img
                        src={MOBILE_DRAWER_BG_SRC}
                        alt=""
                        draggable={false}
                        className="absolute inset-x-0 bottom-0 h-[223.3333%] w-full max-w-none"
                      />
                    </div>
                  </div>

                  {/* Close button tucked into top-right leaf corner */}
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(false)}
                    aria-label="Close navigation"
                    className="absolute top-2.5 right-2.5 z-30 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#C9963B]/75 bg-[#0F2013]/88 text-[#ECD192] shadow-[0_2px_8px_rgba(0,0,0,0.6)] backdrop-blur-[2px] transition-colors hover:border-[#F2CE6D] hover:bg-[#19331E] hover:text-[#FFF4DA]"
                  >
                    <X className="h-4.5 w-4.5" />
                  </button>

                  {/* Top Crest Hit Area (Back to Home) */}
                  {onBackToHome && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileNavOpen(false);
                        onBackToHome();
                      }}
                      aria-label={t.backToHome}
                      title={t.backToHome}
                      className="absolute inset-x-4 top-2 z-20 h-[44%] max-h-[156px] cursor-pointer rounded-xl"
                    />
                  )}

                  {/* Foreground Controls & Navigation positioned in clean dark-green middle */}
                  <div className="relative z-10 flex flex-1 flex-col px-5 pt-[58%] pb-4">
                    {/* Language Selector + Motorhome Level + Recalculate inside Navbar */}
                    <div className="space-y-1.5">
                      <LanguageSelector
                        value={language}
                        onChange={onChangeLanguage}
                        ariaLabel={t.sidebarPlanner.languageLabel}
                        variant="sidebar-mobile"
                        dropdownAlign="left"
                      />

                      {isPlannerSection && (
                        <>
                          <div className="rounded-xl border border-[#C9963B]/75 bg-[#0F2013]/92 px-2.5 py-1.5 shadow-[inset_0_1px_0_rgba(255,232,165,0.16),0_2px_6px_rgba(0,0,0,0.45)]">
                            <div className="flex items-center justify-center gap-1.5">
                              <Caravan className="h-3.5 w-3.5 shrink-0 text-[#F2CB68]" />
                              <span className="truncate font-serif-book text-[11px] font-bold tracking-[0.02em] text-[#F5DB8B]">
                                {t.sidebarPlanner.motorhomeLevel}
                              </span>
                            </div>
                            <div className={isProfitMode ? 'mt-1 grid grid-cols-1' : 'mt-1 grid grid-cols-2 gap-2'}>
                              <div className="flex flex-col items-center">
                                <span className="mb-0.5 font-serif-book text-[10px] font-semibold uppercase tracking-[0.04em] text-[#D8CEB3]">
                                  {t.sidebarPlanner.currentShort}
                                </span>
                                <div
                                  className={`flex items-center justify-between overflow-hidden rounded-lg border border-[#C4963D]/70 bg-[#18301D] focus-within:border-[#FFE28A] ${
                                    isProfitMode ? 'w-[74%]' : 'w-full'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => stepPlannerCurrentLevel(-1)}
                                    disabled={plannerLevels.currentLevel <= 1}
                                    aria-label={`${t.sidebarPlanner.motorhomeLevel} ${t.sidebarPlanner.currentShort} -`}
                                    className="flex min-h-[30px] min-w-[26px] cursor-pointer items-center justify-center text-[#E9C97B] transition-colors hover:bg-[#264A2D] disabled:cursor-not-allowed disabled:opacity-35"
                                  >
                                    <ChevronLeft className="h-3.5 w-3.5" />
                                  </button>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    maxLength={2}
                                    aria-label={`${t.sidebarPlanner.motorhomeLevel} ${t.sidebarPlanner.currentShort}`}
                                    value={currentLevelInput}
                                    onFocus={(e) => e.currentTarget.select()}
                                    onChange={(e) => {
                                      const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                                      setCurrentLevelInput(digits);
                                    }}
                                    onBlur={commitCurrentLevelInput}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        commitCurrentLevelInput();
                                        e.currentTarget.blur();
                                      } else if (e.key === 'Escape') {
                                        setCurrentLevelInput(String(plannerLevels.currentLevel));
                                        e.currentTarget.blur();
                                      } else if (e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        stepPlannerCurrentLevel(1);
                                      } else if (e.key === 'ArrowDown') {
                                        e.preventDefault();
                                        stepPlannerCurrentLevel(-1);
                                      }
                                    }}
                                    className="w-7 min-w-0 select-text bg-transparent text-center font-display-book text-sm font-bold leading-none tabular-nums text-[#FFF5DC] focus:bg-[#234329] focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => stepPlannerCurrentLevel(1)}
                                    disabled={plannerLevels.currentLevel >= maxCurrentHomeLevel}
                                    aria-label={`${t.sidebarPlanner.motorhomeLevel} ${t.sidebarPlanner.currentShort} +`}
                                    className="flex min-h-[30px] min-w-[26px] cursor-pointer items-center justify-center text-[#E9C97B] transition-colors hover:bg-[#264A2D] disabled:cursor-not-allowed disabled:opacity-35"
                                  >
                                    <ChevronRight className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>

                              {!isProfitMode && (
                              <div className="flex flex-col items-center">
                                <span className="mb-0.5 font-serif-book text-[10px] font-semibold uppercase tracking-[0.04em] text-[#D8CEB3]">
                                  {t.sidebarPlanner.desiredShort}
                                </span>
                                <div className="flex w-full items-center justify-between overflow-hidden rounded-lg border border-[#C4963D]/70 bg-[#18301D] focus-within:border-[#FFE28A]">
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => stepPlannerDesiredLevel(-1)}
                                    disabled={plannerLevels.desiredLevel <= plannerLevels.currentLevel + 1}
                                    aria-label={`${t.sidebarPlanner.motorhomeLevel} ${t.sidebarPlanner.desiredShort} -`}
                                    className="flex min-h-[30px] min-w-[26px] cursor-pointer items-center justify-center text-[#E9C97B] transition-colors hover:bg-[#264A2D] disabled:cursor-not-allowed disabled:opacity-35"
                                  >
                                    <ChevronLeft className="h-3.5 w-3.5" />
                                  </button>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    maxLength={2}
                                    aria-label={`${t.sidebarPlanner.motorhomeLevel} ${t.sidebarPlanner.desiredShort}`}
                                    value={desiredLevelInput}
                                    onFocus={(e) => e.currentTarget.select()}
                                    onChange={(e) => {
                                      const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                                      setDesiredLevelInput(digits);
                                    }}
                                    onBlur={commitDesiredLevelInput}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        commitDesiredLevelInput();
                                        e.currentTarget.blur();
                                      } else if (e.key === 'Escape') {
                                        setDesiredLevelInput(String(plannerLevels.desiredLevel));
                                        e.currentTarget.blur();
                                      } else if (e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        stepPlannerDesiredLevel(1);
                                      } else if (e.key === 'ArrowDown') {
                                        e.preventDefault();
                                        stepPlannerDesiredLevel(-1);
                                      }
                                    }}
                                    className="w-7 min-w-0 select-text bg-transparent text-center font-display-book text-sm font-bold leading-none tabular-nums text-[#FFF5DC] focus:bg-[#234329] focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => stepPlannerDesiredLevel(1)}
                                    disabled={plannerLevels.desiredLevel >= MAX_HOME_LEVEL}
                                    aria-label={`${t.sidebarPlanner.motorhomeLevel} ${t.sidebarPlanner.desiredShort} +`}
                                    className="flex min-h-[30px] min-w-[26px] cursor-pointer items-center justify-center text-[#E9C97B] transition-colors hover:bg-[#264A2D] disabled:cursor-not-allowed disabled:opacity-35"
                                  >
                                    <ChevronRight className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                              )}
                            </div>
                          </div>

                          <motion.button
                            type="button"
                            disabled={isCurrentSectionSolving}
                            onClick={() => {
                              handleTriggerRecalculate();
                              setMobileNavOpen(false);
                            }}
                            whileHover={{ scale: 1.015, y: -1 }}
                            whileTap={{ scale: 0.975 }}
                            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                            className="hf-btn-sheen inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E8BE54] bg-gradient-to-b from-[#4E7124] via-[#3B5718] to-[#283C0E] px-3 py-1.5 font-display-book text-xs font-bold tracking-wide text-[#FFF5DC] shadow-[inset_0_1px_0_rgba(255,244,198,0.35),0_2px_6px_rgba(0,0,0,0.55)] transition-all hover:brightness-110 disabled:cursor-wait disabled:opacity-70"
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 shrink-0 text-[#F6D778] transition-transform duration-300 ${
                                isCurrentSectionSolving ? 'animate-spin' : ''
                              }`}
                            />
                            <span className="truncate">
                              {isCurrentSectionSolving
                                ? t.sidebarPlanner.recalculatingBtn
                                : t.sidebarPlanner.recalculateBtn}
                            </span>
                          </motion.button>
                        </>
                      )}
                    </div>

                    <nav className="mt-2.5 space-y-1.5">
                      {navItems.map((item) => {
                        const Icon = item.icon;
                        const locked = Boolean(item.locked);
                        const active = !locked && activeSection === item.id;
                        return (
                          <div
                            key={item.id}
                            onMouseEnter={(e) => {
                              if (locked && item.lockedReason) {
                                showLockedTooltip(
                                  e.currentTarget,
                                  item.id,
                                  item.label,
                                  item.lockedReason,
                                  item.unlockLevel ?? null,
                                );
                              }
                            }}
                            onMouseLeave={() => hideLockedTooltip(item.id)}
                            className={locked ? 'cursor-not-allowed' : undefined}
                          >
                            <motion.button
                              type="button"
                              disabled={locked}
                              aria-disabled={locked}
                              title={locked ? item.lockedReason : undefined}
                              onClick={() => handleNavigateSection(item.id)}
                              whileHover={locked ? undefined : { x: 2, scale: 1.01 }}
                              whileTap={locked ? undefined : { scale: 0.975 }}
                              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                              className={`group relative flex min-h-[42px] w-full items-center justify-between px-5.5 py-1.5 transition-colors duration-150 ${
                                locked
                                  ? 'pointer-events-none cursor-not-allowed text-[#8B8776]'
                                  : active
                                    ? 'cursor-pointer text-[#FFF4DA]'
                                    : 'cursor-pointer text-[#E5DBC4] hover:text-[#FFF4DA]'
                              }`}
                            >
                              <SidebarPlaqueFrame active={active} locked={locked} />

                              <span className="relative z-10 flex min-w-0 items-center gap-2">
                                <Icon
                                  className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                                    locked
                                      ? 'text-[#736F5E]'
                                      : active
                                        ? 'text-[#FFE28A] group-hover:scale-110'
                                        : 'text-[#D9BD83] group-hover:scale-110 group-hover:text-[#F6DC97]'
                                  }`}
                                />
                                <span className="truncate font-serif-book text-[12.5px] font-bold drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]">
                                  {item.label}
                                </span>
                              </span>
                              {locked ? (
                                <Lock
                                  aria-hidden="true"
                                  className="relative z-10 ml-1.5 h-3.5 w-3.5 shrink-0 text-[#8B836B]"
                                />
                              ) : (
                                item.count !== null && (
                                  <span
                                    className={`relative z-10 ml-1.5 shrink-0 rounded border px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                                      active
                                        ? 'border-[#F2CE6D]/75 bg-[#20300C]/90 text-[#FFF4DA]'
                                        : 'border-[#738361]/45 bg-[#0D190F]/85 text-[#DFD7C2] group-hover:border-[#C5A462]/60'
                                    }`}
                                  >
                                    {item.count}
                                  </span>
                                )
                              )}
                            </motion.button>
                          </div>
                        );
                      })}
                    </nav>

                    {isPlannerSection && (
                      <div
                        onMouseEnter={(e) => {
                          if (purchasedLocked) {
                            showLockedTooltip(
                              e.currentTarget,
                              'purchased_recipes',
                              t.sidebarPlanner.purchasedRecipesTitle,
                              purchasedLockedBody,
                              minPurchasedUnlockLevel,
                            );
                          }
                        }}
                        onMouseLeave={() => hideLockedTooltip('purchased_recipes')}
                        className={`mt-2 space-y-1.5 ${
                          purchasedLocked ? 'cursor-not-allowed' : ''
                        }`}
                      >
                        <motion.button
                          type="button"
                          disabled={purchasedLocked}
                          aria-disabled={purchasedLocked}
                          title={purchasedLocked ? purchasedLockedBody : undefined}
                          onClick={() => {
                            if (purchasedLocked) return;
                            setMobileNavOpen(false);
                            setPurchasedModalOpen(true);
                          }}
                          whileHover={purchasedLocked ? undefined : { x: 2, scale: 1.01 }}
                          whileTap={purchasedLocked ? undefined : { scale: 0.975 }}
                          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                          className={`group relative flex min-h-[42px] w-full items-center justify-between px-5.5 py-1.5 transition-all duration-150 ${
                            purchasedLocked
                              ? 'pointer-events-none cursor-not-allowed text-[#92826B]'
                              : 'cursor-pointer text-[#FFF4DA] hover:brightness-110'
                          }`}
                        >
                          <SidebarPlaqueFrame
                            active={!purchasedLocked && hasPendingPurchased}
                            tone="brown"
                            locked={purchasedLocked}
                          />

                          <span className="relative z-10 flex min-w-0 items-center gap-2">
                            <ScrollText
                              className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                                purchasedLocked
                                  ? 'text-[#7C6D58]'
                                  : hasPendingPurchased
                                    ? 'text-[#FFE28A] group-hover:scale-110 group-hover:-rotate-6'
                                    : 'text-[#E9C474] group-hover:scale-110 group-hover:-rotate-6 group-hover:text-[#FFE28A]'
                              }`}
                            />
                            <span className="truncate font-serif-book text-[12px] font-bold drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]">
                              {t.sidebarPlanner.purchasedRecipesTitle}
                            </span>
                          </span>

                          {purchasedLocked ? (
                            <Lock
                              aria-hidden="true"
                              className="relative z-10 ml-1.5 h-3.5 w-3.5 shrink-0 text-[#8E7D63]"
                            />
                          ) : hasPendingPurchased ? (
                            <span className="relative z-10 ml-1.5 inline-flex shrink-0 items-center gap-1 rounded border border-[#FFE082]/85 bg-[#D97706] px-1.5 py-0.5 font-mono text-[10px] font-black tabular-nums text-[#FFFBEB]">
                              <span className="h-1.5 w-1.5 animate-ping rounded-full bg-[#FFFBEB]" />
                              <span>! {unverifiedUnlockedRecipes.length}</span>
                            </span>
                          ) : unlockedPurchasedRecipes.length > 0 ? (
                            <span className="relative z-10 ml-1.5 shrink-0 rounded border border-[#D4A44C]/65 bg-[#241505]/90 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#F3DB9B]">
                              {ownedPurchasedCount}/{unlockedPurchasedRecipes.length}
                            </span>
                          ) : null}
                        </motion.button>

                        <AnimatePresence>
                          {hasPendingPurchased && (
                            <motion.button
                              key="mobile-pending-purchased-reminder"
                              type="button"
                              onClick={() => {
                                setMobileNavOpen(false);
                                setPurchasedModalOpen(true);
                              }}
                              initial={{ opacity: 0, y: -4, scale: 0.97 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: -4, scale: 0.97 }}
                              whileTap={{ scale: 0.97 }}
                              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                              className="w-full cursor-pointer rounded-lg border border-[#E8B84B]/80 bg-[#3B2408]/94 px-3 py-1.5 text-center font-serif-book text-[11px] font-semibold leading-snug text-[#FDE68A] shadow-[0_2px_6px_rgba(0,0,0,0.55)] transition-colors hover:border-[#FFE082] hover:bg-[#4A2E0B]"
                            >
                              {t.sidebarPlanner.purchasedReminderQuestion(
                                unverifiedUnlockedRecipes.length,
                              )}
                            </motion.button>
                          )}
                        </AnimatePresence>
                      </div>
                    )}

                    <div className="mt-auto pt-[92%]">
                      <FeedbackNotice language={language} variant="sidebar-mobile" />
                    </div>
                  </div>
                </div>
              </motion.div>
              <div className="flex-1" onClick={() => setMobileNavOpen(false)} />
            </motion.div>
          )}
        </AnimatePresence>

        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-[#D9BD83]/25 bg-[#1B2B1E]/95 px-3 py-2 backdrop-blur-xs">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="relative flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#D9BD83]/35 p-1.5 text-[#F0EBDD]"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
              {hasPendingPurchased && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-[#1B2B1E] bg-[#F59E0B] shadow-[0_0_6px_rgba(245,158,11,0.85)]"
                />
              )}
            </button>
            <div className="min-w-0 truncate font-display-book text-base font-extrabold text-[#ECD192]">
              {activeNavLabel}
            </div>
          </div>

          {onBackToHome && (
            <button
              type="button"
              onClick={onBackToHome}
              aria-label={t.backToHome}
              title={t.backToHome}
              className="mr-3 inline-flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#C9963B]/70 bg-[#0F2013] px-3 py-1.5 font-serif-book text-xs font-bold text-[#FFF4DA] transition-colors hover:border-[#E8BE54] hover:bg-[#19331E]"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#E6BC5A]" />
              <span className="whitespace-nowrap">{t.backToHome}</span>
            </button>
          )}
        </header>

          <main className="relative flex-1 overflow-y-auto bg-[#120C07]">
            <div className="relative flex min-h-full w-full flex-col">
              {/* 3-slice native <img> parchment sheet preserving top & bottom ornate corners and tattered edges */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex flex-col select-none"
              >
                <div className="relative aspect-[941/120] w-full shrink-0 overflow-hidden">
                  <img
                    src={MOBILE_MAIN_BG_SRC}
                    alt=""
                    draggable={false}
                    className="absolute inset-x-0 top-0 h-[1391.6667%] w-full max-w-none"
                  />
                </div>
                <div className="relative min-h-[260px] w-full flex-1 overflow-hidden">
                  <img
                    src={MOBILE_MAIN_BG_SRC}
                    alt=""
                    draggable={false}
                    className="absolute inset-x-0 top-[-8.3045%] h-[115.5709%] w-full max-w-none"
                  />
                </div>
                <div className="relative aspect-[941/105] w-full shrink-0 overflow-hidden">
                  <img
                    src={MOBILE_MAIN_BG_SRC}
                    alt=""
                    draggable={false}
                    className="absolute inset-x-0 bottom-0 h-[1590.4762%] w-full max-w-none"
                  />
                </div>
              </div>

              <motion.div
                key={activeSection}
                initial={{ opacity: 0.01, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-10 min-h-full px-4 pt-6 pb-8"
              >
                {renderMainSection()}
              </motion.div>
            </div>
          </main>
        </div>
      )}

      {/* Global Purchased Special Recipes Modal */}
      <PurchasedRecipesModal
        open={purchasedModalOpen}
        onClose={() => setPurchasedModalOpen(false)}
        value={purchasedRecipes}
        onApply={(next) => {
          savePurchasedRecipes(next);
          setPurchasedRecipes(next);
        }}
        t={PURCHASED_RECIPES_TRANSLATIONS[language]}
        recipes={modalPurchasedRecipes}
        getFacilityLabel={(fac) => MACHINE_PLANNER_TRANSLATIONS[language].facilities[fac] ?? fac}
        currentHomeLevel={plannerLevels.currentLevel}
        currentMaxHomeLevel={maxStageHomeLevel}
        theme="parchment"
      />

      {/* Global Create Record Modal */}
      <CreateRecordModal
        open={createModal.open}
        entityType={createModal.entityType}
        initialSuggestedId={createModal.suggestedId}
        initialSuggestedName={createModal.suggestedName}
        onClose={() => {
          createCallbackRef.current = null;
          setCreateModal((prev) => ({ ...prev, open: false }));
        }}
        onCreated={(type, newId) => {
          if (createCallbackRef.current) {
            createCallbackRef.current(newId);
            createCallbackRef.current = null;
            return;
          }
          handleJumpToRecord(type, newId);
        }}
        t={t}
      />

      {/* Floating Grimoire Unlock-Level Tooltip for Locked Sidebar Controls */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {lockedTooltip &&
              (() => {
                const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
                const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
                const tooltipW = Math.min(285, Math.max(210, vw - 24));
                const canPlaceRight = lockedTooltip.anchorRect.right + tooltipW + 20 <= vw;
                const positionStyle: CSSProperties = canPlaceRight
                  ? {
                      left: lockedTooltip.anchorRect.right + 10,
                      top: Math.max(
                        12,
                        Math.min(
                          vh - 120,
                          lockedTooltip.anchorRect.top + lockedTooltip.anchorRect.height / 2 - 42,
                        ),
                      ),
                      width: tooltipW,
                    }
                  : {
                      left: Math.max(
                        12,
                        Math.min(vw - tooltipW - 12, lockedTooltip.anchorRect.left),
                      ),
                      top:
                        lockedTooltip.anchorRect.bottom + 8 + 110 <= vh
                          ? lockedTooltip.anchorRect.bottom + 8
                          : Math.max(12, lockedTooltip.anchorRect.top - 108),
                      width: tooltipW,
                    };

                return (
                  <motion.div
                    key={`locked-tooltip-${lockedTooltip.id}`}
                    role="tooltip"
                    style={positionStyle}
                    initial={{ opacity: 0, x: canPlaceRight ? -6 : 0, y: canPlaceRight ? 0 : -4, scale: 0.96 }}
                    animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                    exit={{ opacity: 0, x: canPlaceRight ? -4 : 0, y: canPlaceRight ? 0 : -4, scale: 0.96 }}
                    transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                    className="hf-card-parchment pointer-events-none fixed z-[110] overflow-hidden rounded-2xl border-2 text-[#2F1708] shadow-[0_12px_30px_rgba(8,14,7,0.72),inset_0_0_0_1px_rgba(255,248,225,0.75)]"
                  >
                    <div className="hf-frame-forest flex items-center justify-between gap-2 border-b border-[#C9963B]/80 px-3 py-2 text-[#FAF0D6]">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Lock className="h-3.5 w-3.5 shrink-0 text-[#F4D078]" />
                        <span className="truncate font-display-book text-xs font-extrabold tracking-wide text-[#FFF5DC]">
                          {lockedTooltip.title}
                        </span>
                      </div>
                      {lockedTooltip.unlockLevel !== null && (
                        <span className="shrink-0 font-mono text-[11px] font-black tabular-nums text-[#F4D078]">
                          {t.sidebarPlanner.unlockLevelTag(lockedTooltip.unlockLevel)}
                        </span>
                      )}
                    </div>
                    <div className="px-3 py-2.5 font-serif-book text-xs font-semibold leading-relaxed text-[#3E200B]">
                      {lockedTooltip.body}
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
