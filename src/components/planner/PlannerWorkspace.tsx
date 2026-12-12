import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  Calculator,
  Database,
  Loader2,
  Package,
  PackageCheck,
  ScrollText,
  SlidersHorizontal,
} from 'lucide-react';
import { useDatabase } from '../../db/databaseStore';
import { MACHINE_PLANNER_TRANSLATIONS } from '../../i18n/machinePlannerTranslations';
import {
  OBJECTIVE_IDS,
  TRANSLATIONS,
  type LanguageCode,
  type ObjectiveId,
} from '../../i18n/translations';
import { PLANNER_TRANSLATIONS } from '../../i18n/plannerTranslations';
import { REVIEW_TRANSLATIONS } from '../../i18n/reviewTranslations';
import { LanguageSelector } from '../LanguageSelector';
import type { ReviewSection } from '../review/AuditDashboardView';
import { PurchasedRecipesModal } from '../review/PurchasedRecipesModal';
import { adaptCatalogForOptimizer } from '../../optimizer/catalogAdapter';
import { DEFAULT_EVENT_DAILY_BUDGET, EVENT_MIN_HOME_LEVEL } from '../../optimizer/eventCatalog';
import {
  LEVEL_UP_COSTS,
  MAX_HOME_LEVEL,
  simpleSetup,
} from '../../optimizer/facilityConfig';
import {
  FOOD_ENERGY_ICON_URL,
  MAX_FOOD_ENERGY_CRAFT_UNITS,
  selectBestFoodEnergyRecipe,
} from '../../optimizer/foodEnergyPlanner';
import { baseItemName, canonicalBaseItemName } from '../../optimizer/models';
import {
  EVENT_PREFS_EVENT,
  FOOD_ENERGY_PREFS_EVENT,
  FORCED_ITEM_PREFS_EVENT,
  HOME_CRAFT_PREFS_EVENT,
  PURCHASED_RECIPES,
  PURCHASED_RECIPES_EVENT,
  getEventPlotLimits,
  getExcludedSpecialRecipeIds,
  loadEventPrefs,
  loadFoodEnergyPrefs,
  loadForcedItemPrefs,
  loadHomeCraftPrefs,
  loadPurchasedRecipes,
  saveEventPrefs,
  saveFoodEnergyPrefs,
  savePurchasedRecipes,
  type EventPrefs,
  type FoodEnergyPrefs,
  type ForcedItemPrefs,
  type HomeCraftPrefs,
  type PurchasedRecipeId,
  type PurchasedRecipesMap,
} from '../../optimizer/plannerCache';
import {
  getAllRecipesInfo,
  type ExactPipelineResult,
  type JsGoalResult,
  type JsPlanInput,
  type PipelineProgressEvent,
  type RankReportItem,
} from '../../optimizer/preparedInput';
import {
  buildImprovementCandidates,
  computeGoalTimeline,
  rankHomelandImprovements,
  rankMeasureOf,
  solveHomelandPlan,
} from '../../optimizer/solverClient';
import { PlannerConfigPanel } from './PlannerConfigPanel';
import { PlannerResultsPanel, type ForcedItemSummaryRow } from './PlannerResultsPanel';
import {
  applyObjectiveToConfig,
  buildJsPlanInput,
  formatItemDisplayName,
  normalizeObjectiveId,
  type PlannerConfigState,
  type RateUnit,
} from './plannerTypes';

interface PlannerWorkspaceProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  onBackToHome: () => void;
  onOpenDatabaseReview: (section?: ReviewSection) => void;
  onOpenCatalog?: () => void;
  onOpenEvolutionPlanning?: (homeLevel: number) => void;
  initialHomeLevel?: number;
  initialObjective?: ObjectiveId;
  initialIncludeEventRecipes?: boolean;
}

const STORAGE_KEY = 'homeland_forge_planner_config_v1';

const COIN_GOAL_PRESETS = [10000, 50000, 100000, 500000] as const;

function createDefaultConfig(
  homeLevel = 6,
  objective: ObjectiveId = 'accumulate_money',
  includeEventRecipes = false,
): PlannerConfigState {
  const clampedLevel = Math.max(1, Math.min(MAX_HOME_LEVEL, homeLevel));
  const preset = simpleSetup(clampedLevel);
  const forcedPrefs = loadForcedItemPrefs();
  const eventPrefs = loadEventPrefs();

  const base: PlannerConfigState = {
    objective,
    forcedItems: forcedPrefs.items,
    dataSourceMode: 'integrated',
    verifiedOnly: false,
    homeLevel: clampedLevel,
    simpleMode: true,
    facilities: preset.facilities,
    modules: preset.modules,
    aniimoMode: 'best',
    aniimoLevels: {},
    customWorkers: {},
    rosterMembers: [
      {
        name: 'Farmer & Gatherer',
        count: 3,
        abilities: { Earth: 2, Grass: 2, Dark: 2, Water: 2 },
        personalities: [],
      },
      {
        name: 'Crafter & Cook',
        count: 3,
        abilities: { Fire: 2, Wind: 2, Artisanship: 2, Lightning: 2, Leisure: 2 },
        personalities: [],
      },
    ],
    rosterResidents: [
      'Tidewhisper Sandcastle',
      'Dewy House',
      'Nimbus Bed',
      'Starfall Hammock',
      'Floral Windmill',
    ],
    rosterEnvironment: {
      'Heat Furnace': 'Fire',
      'Cooling Unit': 'Ice',
      Sunlamp: 'Light',
    },
    rosterPersonalities: {
      Farmland: 'Practical',
      Woodland: 'Energetic',
      Mine: 'Playful',
      Well: 'Faithful',
      'Carousel Mill': 'Tenacious',
      'Crafting Table': 'Judicious',
      'Claw Game Cooker': 'Practical',
      'Jukebox Dryer': 'Nimble',
      'Simmering Pot': 'Tenacious',
      'Phonolfactory Table': 'Instinctive',
      'Bouncy Brew Keg': 'Energetic',
      'Blazing Stove': 'Nimble',
      'Pickling Jar': 'Playful',
      'Joy Wheel Loom': 'Faithful',
      'Woodworking Bench': 'Energetic',
      'Chimney Kiln': 'Practical',
    },
    priorities: [],
    prioritizeByproducts: false,
    levelUpTarget: null,
    levelUpStock: {},
    seasonEnabled:
      (includeEventRecipes || eventPrefs.enabled) && clampedLevel >= EVENT_MIN_HOME_LEVEL,
    seasonCurrencyPerDay: eventPrefs.dailyBudget ?? DEFAULT_EVENT_DAILY_BUDGET,
    seasonPlotLimits: getEventPlotLimits(eventPrefs),
    exclude: getExcludedSpecialRecipeIds(loadPurchasedRecipes()),
    goalTarget: 50000,
    goalCurrent: 0,
    unlockedPlots: 16,
  };

  return applyObjectiveToConfig(base, objective);
}

const SPECIAL_RECIPE_ID_SET = new Set<string>(PURCHASED_RECIPES.map((r) => r.id));

function syncExcludeWithPurchased(
  currentExclude: string[],
  purchasedMap: PurchasedRecipesMap,
): string[] {
  const nonSpecial = currentExclude.filter((id) => !SPECIAL_RECIPE_ID_SET.has(id));
  const specialExcluded = getExcludedSpecialRecipeIds(purchasedMap);
  return [...nonSpecial, ...specialExcluded];
}

function loadSavedConfig(
  homeLevel: number,
  objective: ObjectiveId,
  includeEvent: boolean,
): PlannerConfigState {
  const safeObjective = normalizeObjectiveId(objective);
  const base = createDefaultConfig(homeLevel, safeObjective, includeEvent);
  const purchasedMap = loadPurchasedRecipes();
  const forcedPrefs = loadForcedItemPrefs();
  const eventPrefs = loadEventPrefs();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlannerConfigState>;
      const sameCustomLevel =
        parsed.simpleMode === false && parsed.homeLevel === base.homeLevel;
      const savedExclude = Array.isArray(parsed.exclude) ? parsed.exclude : base.exclude;
      const normalizedExclude = syncExcludeWithPurchased(savedExclude, purchasedMap);

      const merged: PlannerConfigState = {
        ...base,
        dataSourceMode: parsed.dataSourceMode ?? base.dataSourceMode,
        verifiedOnly: parsed.verifiedOnly ?? base.verifiedOnly,
        aniimoMode: parsed.aniimoMode ?? base.aniimoMode,
        aniimoLevels: parsed.aniimoLevels ?? base.aniimoLevels,
        customWorkers: parsed.customWorkers ?? base.customWorkers,
        rosterMembers: parsed.rosterMembers ?? base.rosterMembers,
        rosterResidents: parsed.rosterResidents ?? base.rosterResidents,
        rosterEnvironment: parsed.rosterEnvironment ?? base.rosterEnvironment,
        rosterPersonalities: parsed.rosterPersonalities ?? base.rosterPersonalities,
        goalTarget: parsed.goalTarget ?? base.goalTarget,
        goalCurrent: parsed.goalCurrent ?? base.goalCurrent,
        unlockedPlots: parsed.unlockedPlots ?? base.unlockedPlots,
        forcedItems: forcedPrefs.items,
        seasonEnabled:
          (includeEvent || eventPrefs.enabled) && base.homeLevel >= EVENT_MIN_HOME_LEVEL,
        seasonCurrencyPerDay: eventPrefs.dailyBudget ?? base.seasonCurrencyPerDay,
        seasonPlotLimits: getEventPlotLimits(eventPrefs),
        levelUpStock: parsed.levelUpStock ?? base.levelUpStock,
        exclude: normalizedExclude,
        ...(sameCustomLevel && parsed.facilities
          ? {
              simpleMode: false,
              facilities: parsed.facilities,
              modules: parsed.modules ?? base.modules,
            }
          : {}),
      };
      return applyObjectiveToConfig(merged, safeObjective);
    }
  } catch {
    // ignore storage errors
  }
  return base;
}

export function PlannerWorkspace({
  language,
  onChangeLanguage,
  onBackToHome,
  onOpenDatabaseReview,
  onOpenCatalog,
  onOpenEvolutionPlanning,
  initialHomeLevel = 6,
  initialObjective = 'accumulate_money',
  initialIncludeEventRecipes = false,
}: PlannerWorkspaceProps) {
  const db = useDatabase();
  const t = PLANNER_TRANSLATIONS[language];
  const homeUi = TRANSLATIONS[language];

  const [config, setConfig] = useState<PlannerConfigState>(() =>
    loadSavedConfig(initialHomeLevel, initialObjective, initialIncludeEventRecipes),
  );
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [rateUnit, setRateUnit] = useState<RateUnit>('hour');
  const [pipelineResult, setPipelineResult] = useState<ExactPipelineResult | null>(null);
  const [lastSolvedInput, setLastSolvedInput] = useState<JsPlanInput | null>(null);
  const [isSolving, setIsSolving] = useState(false);
  const [progress, setProgress] = useState<PipelineProgressEvent | null>(null);
  const [solveError, setSolveError] = useState<string | null>(null);
  const [rankReports, setRankReports] = useState<RankReportItem[]>([]);
  const [isRanking, setIsRanking] = useState(false);
  const [purchasedRecipes, setPurchasedRecipes] = useState<PurchasedRecipesMap>(() =>
    loadPurchasedRecipes(),
  );
  const [homeCraftPrefs, setHomeCraftPrefs] = useState<HomeCraftPrefs>(() =>
    loadHomeCraftPrefs(),
  );
  const [foodEnergyPrefs, setFoodEnergyPrefs] = useState<FoodEnergyPrefs>(() =>
    loadFoodEnergyPrefs(),
  );
  const [recipesModalOpen, setRecipesModalOpen] = useState(false);

  const solveGenRef = useRef(0);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore storage quota
    }
  }, [config]);

  const catalogAudit = useMemo(
    () =>
      adaptCatalogForOptimizer({
        mode: config.dataSourceMode,
        verifiedOnly: config.verifiedOnly,
        items: db.items,
        recipes: db.recipes,
        facilities: db.facilities,
        events: db.events,
        itemMeta: db.itemMeta,
        recipeMeta: db.recipeMeta,
      }),
    [
      config.dataSourceMode,
      config.verifiedOnly,
      db.items,
      db.recipes,
      db.facilities,
      db.events,
      db.itemMeta,
      db.recipeMeta,
    ],
  );

  const overrides = useMemo(
    () => ({
      baseItems: catalogAudit.baseItems,
      seasonItems: catalogAudit.seasonItems,
      unverifiedList: catalogAudit.unverifiedList,
    }),
    [catalogAudit],
  );

  const recipes = useMemo(() => getAllRecipesInfo(overrides), [overrides]);
  const allItems = useMemo(
    () => [...catalogAudit.baseItems, ...catalogAudit.seasonItems],
    [catalogAudit],
  );

  const itemYieldMap = useMemo(() => {
    const map = new Map<string, number>();
    const pool =
      config.seasonEnabled && config.homeLevel >= EVENT_MIN_HOME_LEVEL
        ? allItems
        : catalogAudit.baseItems;
    for (const item of pool) {
      if (item.name.startsWith('quick_') || item.name.endsWith('__uncovered')) continue;
      if (item.production_time <= 0) continue;
      const id = baseItemName(item.name);
      if (!map.has(id)) {
        map.set(id, item.yield_amount || 1);
      }
    }
    return map;
  }, [allItems, catalogAudit.baseItems, config.seasonEnabled]);

  const foodEnergySelection = useMemo(() => {
    if (db.loading || !foodEnergyPrefs.enabled) return null;
    return selectBestFoodEnergyRecipe({
      homeLevel: config.homeLevel,
      seasonEnabled: config.seasonEnabled && config.homeLevel >= EVENT_MIN_HOME_LEVEL,
      seasonPlotLimits: config.seasonPlotLimits ?? null,
      excludedRecipes: config.exclude,
      catalog: catalogAudit,
      dbItems: db.items,
      dbRecipes: db.recipes,
    });
  }, [
    db.loading,
    db.items,
    db.recipes,
    foodEnergyPrefs.enabled,
    config.homeLevel,
    config.seasonEnabled,
    config.seasonPlotLimits,
    config.exclude,
    catalogAudit,
  ]);

  const buildActiveInput = useCallback(
    (
      cfg: PlannerConfigState,
      craftPrefsOverride?: HomeCraftPrefs,
      feOverride?: FoodEnergyPrefs,
    ): JsPlanInput => {
      const effectiveFe = feOverride ?? foodEnergyPrefs;
      const activeFeSelection = effectiveFe.enabled
        ? selectBestFoodEnergyRecipe({
            homeLevel: cfg.homeLevel,
            seasonEnabled: cfg.seasonEnabled && cfg.homeLevel >= EVENT_MIN_HOME_LEVEL,
            seasonPlotLimits: cfg.seasonPlotLimits ?? null,
            excludedRecipes: cfg.exclude,
            catalog: catalogAudit,
            dbItems: db.items,
            dbRecipes: db.recipes,
          })
        : null;

      const base = buildJsPlanInput(cfg, craftPrefsOverride ?? homeCraftPrefs);
      if (cfg.levelUpTarget != null) {
        const def = LEVEL_UP_COSTS[cfg.levelUpTarget];
        if (def) {
          const costMap = new Map<string, number>([['coins', def.coins], ...def.items]);
          if (activeFeSelection) {
            costMap.set(
              activeFeSelection.itemId,
              (costMap.get(activeFeSelection.itemId) ?? 0) + MAX_FOOD_ENERGY_CRAFT_UNITS,
            );
          }
          const cost: Array<[string, number]> = [...costMap.entries()];
          const stock: Array<[string, number]> = cost
            .map(([mat]): [string, number] => [mat, cfg.levelUpStock[mat] ?? 0])
            .filter(([, amt]) => amt > 0);
          base.level_up = { cost, stock };
        }
      } else if (activeFeSelection) {
        const curReq = base.required_items ?? [];
        if (!curReq.includes(activeFeSelection.itemId)) {
          base.required_items = [...curReq, activeFeSelection.itemId];
        }
      }
      if (activeFeSelection) {
        const curTurnRoots = base.turn_roots ?? [];
        if (!curTurnRoots.includes(activeFeSelection.itemId)) {
          base.turn_roots = [...curTurnRoots, activeFeSelection.itemId];
        }
      }
      return base;
    },
    [homeCraftPrefs, foodEnergyPrefs, catalogAudit, db.items, db.recipes],
  );

  const handleSolve = useCallback(
    async (cfgOverride?: PlannerConfigState) => {
      const activeCfg = cfgOverride ?? config;
      const input = buildActiveInput(activeCfg);
      const gen = ++solveGenRef.current;

      setIsSolving(true);
      setSolveError(null);
      setProgress({ phase: 'exact', step: 'init', state: 'start' });
      setRankReports([]);
      setIsRanking(false);

      try {
        const result = await solveHomelandPlan(input, overrides, (ev) => {
          if (gen === solveGenRef.current) setProgress(ev);
        });
        if (gen !== solveGenRef.current) return;
        setPipelineResult(result);
        setLastSolvedInput(input);
      } catch (err) {
        if (gen !== solveGenRef.current) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.includes('Superseded') && !msg.includes('Cancelled')) {
          setSolveError(msg);
        }
      } finally {
        if (gen === solveGenRef.current) {
          setIsSolving(false);
        }
      }
    },
    [config, buildActiveInput, overrides],
  );

  // Run an initial solve automatically on mount / catalog change
  useEffect(() => {
    void handleSolve();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.dataSourceMode, config.verifiedOnly]);

  const updateAndSolve = useCallback(
    (updater: (prev: PlannerConfigState) => PlannerConfigState) => {
      const nextCfg = updater(config);
      setConfig(nextCfg);
      void handleSolve(nextCfg);
    },
    [config, handleSolve],
  );

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<PurchasedRecipesMap>).detail;
      const nextMap = detail ? { ...detail } : loadPurchasedRecipes();
      setPurchasedRecipes(nextMap);
      setConfig((prev) => ({
        ...prev,
        exclude: syncExcludeWithPurchased(prev.exclude, nextMap),
      }));
    };
    const onCraftPrefs = (ev: Event) => {
      const detail = (ev as CustomEvent<HomeCraftPrefs>).detail;
      setHomeCraftPrefs(detail ?? loadHomeCraftPrefs());
    };
    const onForcedItemPrefs = (ev: Event) => {
      const detail = (ev as CustomEvent<ForcedItemPrefs>).detail ?? loadForcedItemPrefs();
      setConfig((prev) => {
        const sameLength = prev.forcedItems.length === detail.items.length;
        const sameAll =
          sameLength &&
          prev.forcedItems.every(
            (e, idx) =>
              e.itemId === detail.items[idx]?.itemId &&
              e.quantity === detail.items[idx]?.quantity,
          );
        if (sameAll) return prev;
        return {
          ...prev,
          forcedItems: detail.items,
        };
      });
    };
    const onEventPrefs = (ev: Event) => {
      const detail = (ev as CustomEvent<EventPrefs>).detail ?? loadEventPrefs();
      const nextPlots = getEventPlotLimits(detail);
      setConfig((prev) => {
        const nextEnabled = detail.enabled && prev.homeLevel >= EVENT_MIN_HOME_LEVEL;
        if (
          prev.seasonEnabled === nextEnabled &&
          prev.seasonCurrencyPerDay === detail.dailyBudget &&
          prev.seasonPlotLimits?.pinePlots === nextPlots.pinePlots &&
          prev.seasonPlotLimits?.gingerPlots === nextPlots.gingerPlots &&
          prev.seasonPlotLimits?.cyclesPerDay === nextPlots.cyclesPerDay
        ) {
          return prev;
        }
        return {
          ...prev,
          seasonEnabled: nextEnabled,
          seasonCurrencyPerDay: detail.dailyBudget,
          seasonPlotLimits: nextPlots,
        };
      });
    };
    const onFoodEnergyPrefs = (ev: Event) => {
      const detail = (ev as CustomEvent<FoodEnergyPrefs>).detail ?? loadFoodEnergyPrefs();
      setFoodEnergyPrefs(detail);
    };
    window.addEventListener(PURCHASED_RECIPES_EVENT, handler);
    window.addEventListener(HOME_CRAFT_PREFS_EVENT, onCraftPrefs);
    window.addEventListener(FORCED_ITEM_PREFS_EVENT, onForcedItemPrefs);
    window.addEventListener(EVENT_PREFS_EVENT, onEventPrefs);
    window.addEventListener(FOOD_ENERGY_PREFS_EVENT, onFoodEnergyPrefs);
    return () => {
      window.removeEventListener(PURCHASED_RECIPES_EVENT, handler);
      window.removeEventListener(HOME_CRAFT_PREFS_EVENT, onCraftPrefs);
      window.removeEventListener(FORCED_ITEM_PREFS_EVENT, onForcedItemPrefs);
      window.removeEventListener(EVENT_PREFS_EVENT, onEventPrefs);
      window.removeEventListener(FOOD_ENERGY_PREFS_EVENT, onFoodEnergyPrefs);
    };
  }, []);

  const maxStageHomeLevel =
    config.levelUpTarget != null
      ? Math.max(config.homeLevel, config.levelUpTarget - 1)
      : config.homeLevel;

  const unlockedPurchasedRecipes = useMemo(() => {
    return PURCHASED_RECIPES.filter((r) => {
      if (maxStageHomeLevel >= r.minHomeLevel) return true;
      const tiers = config.facilities[r.facility] ?? [];
      return tiers.some((tier) => tier.count > 0 && tier.level >= r.facilityLevel);
    });
  }, [maxStageHomeLevel, config.facilities]);

  const unverifiedUnlockedRecipes = useMemo(
    () => unlockedPurchasedRecipes.filter((r) => purchasedRecipes[r.id] === null),
    [unlockedPurchasedRecipes, purchasedRecipes],
  );

  const ownedPurchasedCount = useMemo(
    () =>
      unlockedPurchasedRecipes.filter(
        (r) =>
          purchasedRecipes[r.id] === true &&
          !config.exclude.some((id) => canonicalBaseItemName(id) === canonicalBaseItemName(r.id)),
      ).length,
    [unlockedPurchasedRecipes, purchasedRecipes, config.exclude],
  );

  const handleApplyPurchasedRecipes = useCallback(
    (nextMap: PurchasedRecipesMap) => {
      savePurchasedRecipes(nextMap);
      setPurchasedRecipes(nextMap);
      updateAndSolve((prev) => ({
        ...prev,
        exclude: syncExcludeWithPurchased(prev.exclude, nextMap),
      }));
    },
    [updateAndSolve],
  );

  const handlePanelConfigChange = useCallback(
    (updater: PlannerConfigState | ((prev: PlannerConfigState) => PlannerConfigState)) => {
      setConfig((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        const currentMap = loadPurchasedRecipes();
        let changed = false;
        const updatedMap = { ...currentMap };
        for (const r of PURCHASED_RECIPES) {
          const canonId = canonicalBaseItemName(r.id);
          const wasExcluded = prev.exclude.some((id) => canonicalBaseItemName(id) === canonId);
          const isExcluded = next.exclude.some((id) => canonicalBaseItemName(id) === canonId);
          if (wasExcluded !== isExcluded) {
            updatedMap[r.id as PurchasedRecipeId] = !isExcluded;
            changed = true;
          }
        }
        if (changed) {
          savePurchasedRecipes(updatedMap);
          setPurchasedRecipes(updatedMap);
        }
        if (
          prev.seasonEnabled !== next.seasonEnabled ||
          prev.seasonCurrencyPerDay !== next.seasonCurrencyPerDay
        ) {
          saveEventPrefs({
            enabled: next.seasonEnabled,
            dailyBudget: next.seasonCurrencyPerDay ?? DEFAULT_EVENT_DAILY_BUDGET,
          });
        }
        return next;
      });
    },
    [],
  );

  const goalResult = useMemo<JsGoalResult | null>(() => {
    if (!pipelineResult?.plan?.success) return null;
    return computeGoalTimeline({
      plan: pipelineResult.plan,
      target: config.goalTarget,
      current: config.goalCurrent,
    });
  }, [pipelineResult, config.goalTarget, config.goalCurrent]);

  const forcedItemSummaries = useMemo<ForcedItemSummaryRow[]>(() => {
    const mergedEntries = [...config.forcedItems];
    if (
      foodEnergySelection &&
      !mergedEntries.some((entry) => entry.itemId === foodEnergySelection.itemId)
    ) {
      mergedEntries.push({
        itemId: foodEnergySelection.itemId,
        quantity: MAX_FOOD_ENERGY_CRAFT_UNITS,
      });
    }

    return mergedEntries.map((entry) => {
      const label = formatItemDisplayName(entry.itemId, catalogAudit.displayNames, language);
      const iconUrl = catalogAudit.itemImageUrls[entry.itemId] ?? null;
      if (!pipelineResult?.plan?.success) {
        return {
          itemId: entry.itemId,
          label,
          iconUrl,
          quantity: entry.quantity,
          ratePerSec: 0,
          goalSeconds: null,
          firstBatchSeconds: null,
        };
      }
      const targetKey = `item:${entry.itemId}`;
      const pr = pipelineResult.plan.priorities.find((p) => p.target === targetKey);
      const ratePerSec = pr?.per_second ?? 0;
      const leadTime = pr?.streams?.[0]?.[1] ?? 0;
      const producedName = pr?.items?.[0]?.[0];
      const batchYield =
        (producedName
          ? allItems.find((it) => baseItemName(it.name) === baseItemName(producedName))?.yield_amount
          : undefined) ??
        itemYieldMap.get(entry.itemId) ??
        1;
      const qty = Math.max(0, entry.quantity);

      if (qty <= 0) {
        return {
          itemId: entry.itemId,
          label,
          iconUrl,
          quantity: qty,
          ratePerSec,
          goalSeconds: 0,
          firstBatchSeconds: leadTime > 0 ? leadTime : null,
        };
      }
      if (ratePerSec <= 1e-9) {
        return {
          itemId: entry.itemId,
          label,
          iconUrl,
          quantity: qty,
          ratePerSec,
          goalSeconds: null,
          firstBatchSeconds: null,
        };
      }
      const extraUnits = Math.max(0, qty - batchYield);
      const goalSeconds = leadTime + extraUnits / ratePerSec;
      return {
        itemId: entry.itemId,
        label,
        iconUrl,
        quantity: qty,
        ratePerSec,
        goalSeconds,
        firstBatchSeconds: leadTime > 0 ? leadTime : null,
      };
    });
  }, [
    config.forcedItems,
    foodEnergySelection,
    catalogAudit.displayNames,
    catalogAudit.itemImageUrls,
    language,
    pipelineResult,
    allItems,
    itemYieldMap,
  ]);

  const improvementCandidates = useMemo(() => {
    if (!lastSolvedInput) return [];
    return buildImprovementCandidates({
      base: lastSolvedInput,
      simpleMode: config.simpleMode,
      homeLevel: config.homeLevel,
      displayNames: catalogAudit.displayNames,
    });
  }, [lastSolvedInput, config.simpleMode, config.homeLevel, catalogAudit.displayNames]);

  const rankMeasure = useMemo(() => {
    if (!lastSolvedInput) return 'coins';
    const unavailable = pipelineResult?.plan?.level_up_note === 'unreachable';
    return rankMeasureOf(lastSolvedInput, unavailable);
  }, [lastSolvedInput, pipelineResult]);

  const handleRunImprovements = useCallback(async () => {
    if (!lastSolvedInput || improvementCandidates.length === 0) return;
    const gen = solveGenRef.current;
    setIsRanking(true);
    setRankReports([]);
    try {
      await rankHomelandImprovements(
        {
          measure: rankMeasure,
          base: lastSolvedInput,
          candidates: improvementCandidates.map((c) => c.input),
          baseTop: pipelineResult?.firstMeasure ?? null,
        },
        overrides,
        (report) => {
          if (gen !== solveGenRef.current) return;
          setRankReports((prev) => [...prev, report]);
        },
      );
    } catch {
      // handled cleanly by state
    } finally {
      if (gen === solveGenRef.current) setIsRanking(false);
    }
  }, [lastSolvedInput, improvementCandidates, rankMeasure, pipelineResult, overrides]);

  const handleApplyRvPreset = (lvl: number) => {
    const clamped = Math.max(1, Math.min(MAX_HOME_LEVEL, lvl));
    const preset = simpleSetup(clamped);
    setConfig((prev) => ({
      ...prev,
      homeLevel: clamped,
      simpleMode: true,
      facilities: preset.facilities,
      modules: preset.modules,
    }));
  };

  const handleResetDefaults = () => {
    const fresh = createDefaultConfig(
      initialHomeLevel,
      config.objective,
      initialIncludeEventRecipes,
    );
    setConfig(fresh);
    void handleSolve(fresh);
  };

  const levelUpDef =
    config.levelUpTarget != null ? LEVEL_UP_COSTS[config.levelUpTarget] ?? null : null;

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#121A14] text-[#F0EBDD]">
      {/* Strict 3-Zone Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#829477]/25 bg-[#18221C] px-3 py-2.5 md:gap-4 md:px-5 md:py-3">
        <button
          type="button"
          onClick={onBackToHome}
          className="cursor-pointer font-display-book text-lg font-bold tracking-wide text-[#D9BD83] whitespace-nowrap shrink-0 hover:brightness-110 md:text-xl"
        >
          HOMELAND FORGE
        </button>

        <nav className="flex w-full items-center gap-4 overflow-x-auto text-xs font-medium text-[#B7B9A7] max-md:pb-0.5 md:w-auto md:gap-6">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors hover:text-[#F0EBDD] md:min-h-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t.nav.home}</span>
          </button>
          <span className="font-semibold text-[#D9BD83] whitespace-nowrap shrink-0">
            {t.nav.planner}
          </span>
          <button
            type="button"
            onClick={() => onOpenDatabaseReview()}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors hover:text-[#F0EBDD] md:min-h-0"
          >
            <Database className="h-3.5 w-3.5" />
            <span>{t.nav.databaseReview}</span>
          </button>
          {onOpenCatalog && (
            <button
              type="button"
              onClick={onOpenCatalog}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors hover:text-[#F0EBDD] md:min-h-0"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#D9BD83]" />
              <span>{REVIEW_TRANSLATIONS[language].openDatabaseReview}</span>
            </button>
          )}
        </nav>

        <div className="flex w-full flex-wrap items-center justify-between gap-2 shrink-0 md:w-auto md:flex-nowrap md:gap-2.5">
          <button
            type="button"
            onClick={() => setShowCustomizer((v) => !v)}
            className={`inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded border px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors md:min-h-0 md:flex-initial ${
              showCustomizer
                ? 'border-[#D9BD83] bg-[#243329] text-[#D9BD83]'
                : 'border-[#829477]/35 bg-[#111914] text-[#F0EBDD] hover:border-[#D9BD83]/60'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{showCustomizer ? t.nav.hideSetup : t.nav.customizeSetup}</span>
          </button>
          <button
            type="button"
            disabled={isSolving}
            onClick={() => void handleSolve()}
            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded bg-[#D9BD83] px-4 py-2 text-xs font-bold text-[#18221C] whitespace-nowrap transition-colors hover:bg-[#E4C98F] disabled:opacity-60 md:min-h-0 md:flex-initial"
          >
            {isSolving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Calculator className="h-3.5 w-3.5" />
            )}
            <span>{isSolving ? t.nav.calculating : t.nav.calculatePlan}</span>
          </button>
          <LanguageSelector
            value={language}
            onChange={onChangeLanguage}
            ariaLabel="Language"
            compact
          />
        </div>
      </header>

      {/* Focused Objective Context Strip */}
      <div className="border-b border-[#829477]/20 bg-[#151E18] px-3 py-3 md:px-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          {/* Active Objective Selector + RV Level */}
          <div className="flex w-full items-center gap-3 sm:w-auto">
            <div className="w-full sm:w-auto">
              <div className="text-[11px] font-medium text-[#B7B9A7]">
                {t.objectiveBar.objectiveLabel} ·{' '}
                <span className="font-mono text-[#D9BD83]">
                  {t.objectiveBar.rvLevelBadge}
                  {config.homeLevel}
                </span>
              </div>
              <select
                value={config.objective}
                onChange={(e) => {
                  const nextObj = e.target.value as ObjectiveId;
                  if (nextObj === 'upgrade_motorhome' && onOpenEvolutionPlanning) {
                    onOpenEvolutionPlanning(config.homeLevel);
                    return;
                  }
                  updateAndSolve((prev) => applyObjectiveToConfig(prev, nextObj));
                }}
                className="mt-1 min-h-[44px] w-full rounded border border-[#829477]/35 bg-[#111914] px-3 py-1.5 text-xs font-semibold text-[#F0EBDD] sm:w-auto md:min-h-0"
              >
                {OBJECTIVE_IDS.map((id) => (
                  <option key={id} value={id}>
                    {homeUi.objectives[id]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Inline Objective-Specific Controls */}
          {config.objective === 'accumulate_money' && (
            <div className="flex flex-wrap items-end gap-3 text-xs">
              <div className="w-full sm:w-auto">
                <label className="mb-1 block text-[11px] text-[#B7B9A7]">
                  {t.config.goalTargetLabel}
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    value={config.goalTarget}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        goalTarget: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="min-h-[44px] w-full rounded border border-[#829477]/30 bg-[#111914] px-2.5 py-1.5 font-mono tabular-nums text-[#F0EBDD] sm:w-32 md:min-h-0"
                  />
                  <div className="flex flex-wrap items-center gap-1">
                    {COIN_GOAL_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, goalTarget: preset }))}
                        className={`min-h-[38px] cursor-pointer rounded border px-2.5 py-1 font-mono text-[11px] tabular-nums transition-colors md:min-h-0 md:px-2 ${
                          config.goalTarget === preset
                            ? 'border-[#D9BD83] bg-[#283B2E] text-[#D9BD83]'
                            : 'border-[#829477]/25 bg-[#111914] text-[#B7B9A7] hover:text-[#F0EBDD]'
                        }`}
                      >
                        {preset >= 1000 ? `${preset / 1000}k` : preset}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#B7B9A7]">
                  {t.config.goalCurrentLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  value={config.goalCurrent}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      goalCurrent: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="min-h-[44px] w-32 rounded border border-[#829477]/30 bg-[#111914] px-2.5 py-1.5 font-mono tabular-nums text-[#F0EBDD] sm:w-28 md:min-h-0"
                />
              </div>
            </div>
          )}

          {config.objective === 'upgrade_motorhome' && (
            <div className="flex flex-wrap items-end gap-3 text-xs">
              <div>
                <label className="mb-1 block text-[11px] text-[#B7B9A7]">
                  {t.config.rvLevelUpTitle}
                </label>
                <select
                  value={config.levelUpTarget ?? ''}
                  onChange={(e) => {
                    const target = e.target.value ? Number(e.target.value) : null;
                    updateAndSolve((prev) => ({ ...prev, levelUpTarget: target }));
                  }}
                  className="rounded border border-[#829477]/35 bg-[#111914] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#F0EBDD]"
                >
                  {Object.keys(LEVEL_UP_COSTS).map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {t.config.levelUpTo}
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
              {levelUpDef &&
                ([
                  ['coins', levelUpDef.coins] as [string, number],
                  ...levelUpDef.items,
                ]).map(([mat, need]) => (
                  <div key={mat}>
                    <label className="mb-1 block text-[11px] text-[#B7B9A7]">
                      {formatItemDisplayName(mat, catalogAudit.displayNames, language)} ({need.toLocaleString()})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={config.levelUpStock[mat] ?? 0}
                      onChange={(e) => {
                        const v = Math.max(0, Number(e.target.value) || 0);
                        setConfig((prev) => ({
                          ...prev,
                          levelUpStock: { ...prev.levelUpStock, [mat]: v },
                        }));
                      }}
                      onBlur={() => void handleSolve()}
                      className="w-24 rounded border border-[#829477]/30 bg-[#111914] px-2 py-1.5 font-mono tabular-nums text-[#F0EBDD]"
                    />
                  </div>
                ))}
              {onOpenEvolutionPlanning && (
                <button
                  type="button"
                  onClick={() => onOpenEvolutionPlanning(config.homeLevel)}
                  className="cursor-pointer rounded border border-[#D9BD83]/45 bg-[#223026] px-3 py-1.5 text-[11px] font-semibold text-[#D9BD83] transition-colors hover:bg-[#2B3D30]"
                >
                  {t.objectiveBar.openFullUpgradeView}
                </button>
              )}
            </div>
          )}

          {/* Dedicated Specific Items summary & shortcut (icon + item name + qty only, zero facility names) */}
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.985 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            onClick={() => onOpenDatabaseReview('forced_items')}
            className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-2.5 rounded border border-[#829477]/30 bg-[#111914]/80 px-3 py-2 text-left text-xs transition-colors hover:border-[#D9BD83]/70 hover:bg-[#19241D] sm:w-auto"
          >
            <span className="flex items-center gap-2">
              <PackageCheck className="h-4 w-4 shrink-0 text-[#D9BD83]" />
              <span>
                <span className="block font-semibold text-[#F0EBDD]">
                  {t.objectiveBar.includeForcedItemToggle}
                  {config.forcedItems.length > 0 && (
                    <span className="ml-2 rounded bg-[#283B2E] px-1.5 py-0.5 font-mono text-[10px] text-[#D9BD83]">
                      {t.objectiveBar.forcedItemsCountBadge(config.forcedItems.length)}
                    </span>
                  )}
                </span>
                {config.forcedItems.length === 0 ? (
                  <span className="block text-[10.5px] text-[#829477]">
                    {t.objectiveBar.forcedItemsEmptyHint}
                  </span>
                ) : (
                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                    {config.forcedItems.map((entry) => {
                      const iconUrl = catalogAudit.itemImageUrls[entry.itemId];
                      return (
                        <span
                          key={entry.itemId}
                          className="inline-flex items-center gap-1.5 rounded border border-[#829477]/30 bg-[#18221C] px-2 py-0.5 text-[11px] text-[#F0EBDD]"
                        >
                          {iconUrl ? (
                            <img
                              src={iconUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-4 w-4 shrink-0 rounded object-contain"
                            />
                          ) : (
                            <Package className="h-3.5 w-3.5 shrink-0 text-[#829477]" />
                          )}
                          <span className="truncate max-w-[140px]">
                            {formatItemDisplayName(entry.itemId, catalogAudit.displayNames, language)}
                          </span>
                          <span className="font-mono text-[10px] text-[#D9BD83]">
                            {entry.quantity}x
                          </span>
                        </span>
                      );
                    })}
                  </span>
                )}
              </span>
            </span>
            <span className="shrink-0 rounded border border-[#D9BD83]/45 bg-[#223026] px-2.5 py-1 text-[11px] font-semibold text-[#D9BD83]">
              {t.objectiveBar.openForcedItemsPage}
            </span>
          </motion.button>

          {/* Compact Food Energy 297× Toggle */}
          <div className="flex w-full items-center justify-between gap-2.5 rounded border border-[#829477]/30 bg-[#111914]/80 px-3 py-2 text-xs transition-colors duration-200 sm:w-auto">
            <div className="flex items-center gap-2">
              <motion.span
                animate={{ scale: foodEnergyPrefs.enabled ? 1.1 : 1 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="inline-flex shrink-0 items-center justify-center"
              >
                <img
                  src={FOOD_ENERGY_ICON_URL}
                  alt=""
                  className={`h-4 w-4 object-contain transition-opacity duration-200 ${
                    foodEnergyPrefs.enabled ? 'opacity-100' : 'opacity-65 grayscale-[30%]'
                  }`}
                />
              </motion.span>
              <div>
                <div className="font-semibold text-[#F0EBDD]">
                  {homeUi.foodEnergyTitle}
                </div>
                <AnimatePresence initial={false}>
                  {foodEnergyPrefs.enabled && foodEnergySelection && (
                    <motion.div
                      key="planner-fe-preview"
                      initial={{ opacity: 0, y: -3 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -3 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="text-[10.5px] font-medium text-[#AEE898] tabular-nums"
                    >
                      {homeUi.foodEnergyPreviewText(
                        formatItemDisplayName(
                          foodEnergySelection.itemId,
                          catalogAudit.displayNames,
                          language,
                        ),
                        foodEnergySelection.units,
                        foodEnergySelection.foodEnergyPerUnit.toLocaleString(),
                        foodEnergySelection.totalFoodEnergy.toLocaleString(),
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
            <motion.button
              type="button"
              role="switch"
              aria-checked={foodEnergyPrefs.enabled}
              aria-label={homeUi.foodEnergyTitle}
              whileTap={{ scale: 0.94 }}
              transition={{ duration: 0.12 }}
              onClick={() => {
                const nextEnabled = !foodEnergyPrefs.enabled;
                const nextFe: FoodEnergyPrefs = { enabled: nextEnabled };
                saveFoodEnergyPrefs(nextFe);
                setFoodEnergyPrefs(nextFe);
                const nextInput = buildActiveInput(config, homeCraftPrefs, nextFe);
                setLastSolvedInput(nextInput);
                void solveHomelandPlan(nextInput, overrides).then((res) => {
                  setPipelineResult(res);
                });
              }}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                foodEnergyPrefs.enabled
                  ? 'border-[#548B44] bg-[#2D5F24]'
                  : 'border-[#829477]/45 bg-[#1B2720]'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full bg-[#F6EBD2] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  foodEnergyPrefs.enabled ? 'translate-x-[17px]' : 'translate-x-[2px]'
                }`}
              />
            </motion.button>
          </div>

          {unlockedPurchasedRecipes.length > 0 && (
            <button
              type="button"
              onClick={() => setRecipesModalOpen(true)}
              className={`ml-0 flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-[11px] font-semibold transition-colors sm:ml-auto sm:w-auto md:min-h-0 ${
                unverifiedUnlockedRecipes.length > 0
                  ? 'border-[#D9BD83]/65 bg-[#223026] text-[#F6E2B3] hover:border-[#D9BD83]'
                  : 'border-[#D9BD83]/35 bg-[#111914] text-[#F0EBDD] hover:border-[#D9BD83]'
              }`}
            >
              <ScrollText className="h-3.5 w-3.5 shrink-0 text-[#D9BD83]" />
              <span>
                {t.purchasedPrompt.toolbarLabel(ownedPurchasedCount, unlockedPurchasedRecipes.length)}
              </span>
              {unverifiedUnlockedRecipes.length > 0 && (
                <span className="rounded bg-[#D9BD83] px-1.5 py-0.5 font-mono text-[9.5px] font-bold tabular-nums text-[#141D17]">
                  {t.purchasedPrompt.toolbarNeedsCheck(unverifiedUnlockedRecipes.length)}
                </span>
              )}
            </button>
          )}
        </div>

        {unverifiedUnlockedRecipes.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#D9BD83]/50 bg-[#1F2B22] px-3.5 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-2.5">
              <ScrollText className="h-5 w-5 shrink-0 text-[#D9BD83]" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 font-semibold text-[#F6E2B3]">
                  <span className="rounded border border-[#D9BD83]/45 bg-[#2B382D] px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-[#D9BD83]">
                    {t.purchasedPrompt.badge}
                  </span>
                  <span>{t.purchasedPrompt.promptQuestion(unverifiedUnlockedRecipes.length)}</span>
                </div>
                <p className="text-[11px] text-[#B7B9A7]">{t.purchasedPrompt.promptHint}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setRecipesModalOpen(true)}
                className="cursor-pointer rounded bg-[#D9BD83] px-3 py-1 text-[11px] font-bold text-[#18221C] hover:bg-[#E6CA8E]"
              >
                {t.purchasedPrompt.chooseBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = { ...purchasedRecipes };
                  for (const r of unverifiedUnlockedRecipes) {
                    next[r.id] = false;
                  }
                  handleApplyPurchasedRecipes(next);
                }}
                className="cursor-pointer rounded border border-[#829477]/45 bg-[#111914] px-3 py-1 text-[11px] font-semibold text-[#F0EBDD] hover:border-[#D9BD83]"
              >
                {t.purchasedPrompt.noneBtn}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Workspace: Clean Single-Column Results + On-Demand Customizer Sidebar */}
      <div className="flex flex-1 flex-col lg:flex-row">
        {showCustomizer && (
          <PlannerConfigPanel
            language={language}
            config={config}
            onChange={handlePanelConfigChange}
            onApplyRvPreset={handleApplyRvPreset}
            onResetDefaults={handleResetDefaults}
            onClose={() => setShowCustomizer(false)}
            recipes={recipes}
            displayNames={catalogAudit.displayNames}
            t={t}
          />
        )}
        <PlannerResultsPanel
          language={language}
          objective={config.objective}
          forcedItemSummaries={forcedItemSummaries}
          goalTarget={config.goalTarget}
          goalCurrent={config.goalCurrent}
          plan={pipelineResult?.plan ?? null}
          goalResult={goalResult}
          isSolving={isSolving}
          progress={progress}
          solveError={solveError}
          facilitiesInput={config.facilities}
          items={allItems}
          catalogAudit={catalogAudit}
          rateUnit={rateUnit}
          onChangeRateUnit={setRateUnit}
          unlockedPlots={config.unlockedPlots}
          onChangeUnlockedPlots={(n) => setConfig((prev) => ({ ...prev, unlockedPlots: n }))}
          improvementCandidates={improvementCandidates}
          rankReports={rankReports}
          isRanking={isRanking}
          rankMeasure={rankMeasure}
          onRunImprovements={() => void handleRunImprovements()}
          t={t}
        />
      </div>

      <PurchasedRecipesModal
        open={recipesModalOpen}
        onClose={() => setRecipesModalOpen(false)}
        value={purchasedRecipes}
        onApply={handleApplyPurchasedRecipes}
        t={t.purchasedPrompt}
        recipes={unlockedPurchasedRecipes}
        getFacilityLabel={(fac) => MACHINE_PLANNER_TRANSLATIONS[language].facilities[fac] ?? fac}
        currentHomeLevel={config.homeLevel}
        currentMaxHomeLevel={maxStageHomeLevel}
        theme="forest"
      />
    </div>
  );
}
