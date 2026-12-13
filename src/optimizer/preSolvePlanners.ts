import type { CatalogAdaptResult } from './catalogAdapter';
import {
  buildEvolutionStageInput,
  clampEvolutionLevels,
  getDefaultFacilityCountAtLevel,
  nextStageCarryoverStock,
  type EvolutionStageResult,
} from './evolutionPlanner';
import { MAX_HOME_LEVEL } from './facilityConfig';
import { EVENT_MIN_HOME_LEVEL } from './eventCatalog';
import {
  MAX_FOOD_ENERGY_CRAFT_UNITS,
  selectBestFoodEnergyRecipe,
} from './foodEnergyPlanner';
import type { FacilityRecord, ItemRecord, RecipeRecord } from '../db/types';
import type { ObjectiveId } from '../i18n/translations';
import { buildMachineStagePlanInput } from './machinePlanner';
import { MAX_ANIIMO_LEVEL } from './models';
import {
  buildEvolutionPlanSignature,
  buildMachinePlanSignature,
  buildSynergyStageSignature,
  computeCatalogFingerprint,
  getCachedEvolutionPlan,
  getCachedMachinePlan,
  getCachedSynergyStagePlan,
  getEventPlotLimits,
  getExcludedSpecialRecipeIds,
  getFoodEnergyKey,
  getForcedItemIds,
  getForcedItemIdsSignature,
  getForcedItemPrefsSignature,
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
  loadSharedLevels,
  loadStarWishState,
  mergeForcedItemIds,
  ownedStockToArray,
  saveSharedLevels,
  setCachedEvolutionPlan,
  setCachedMachinePlan,
  setCachedSynergyStagePlan,
} from './plannerCache';
import {
  solveHomelandBatch,
  type BatchSolverTask,
} from './solverClient';
import { resolveAutoStarWishRequiredItems } from './starWishPlanner';
import type { ExactPipelineResult, JsPlanInput, PreparedOverrides } from './preparedInput';

export interface PreSolveProgress {
  milestoneIdx: number;
  ratio: number;
}

export function canonicalStageKey(stageInput: JsPlanInput): string {
  const normLevels =
    stageInput.aniimo === 'best' && stageInput.aniimo_levels
      ? Object.fromEntries(
          Object.entries(stageInput.aniimo_levels)
            .filter(([ability, lvl]) => {
              const def = ability === 'Perfumery' ? 3 : MAX_ANIIMO_LEVEL;
              return lvl !== def;
            })
            .sort(([a], [b]) => a.localeCompare(b)),
        )
      : stageInput.aniimo_levels;
  return JSON.stringify({
    ...stageInput,
    season: Boolean(stageInput.season),
    aniimo_levels: normLevels && Object.keys(normLevels).length > 0 ? normLevels : undefined,
  });
}

/**
 * Solves a level sequence speculatively in parallel across the worker pool
 * (highest/heaviest levels first) assuming zero carryover stock, then walks
 * stages in order and only re-solves downstream stages if non-empty carryover
 * stock occurs. Preserves 100% mathematical equivalence with sequential solves.
 */
export async function solveSpeculativeStages(params: {
  fromLevel: number;
  toLevel: number;
  buildInput: (lvl: number, stock: Array<[string, number]>) => JsPlanInput | null;
  overrides: PreparedOverrides;
  initialStock?: Array<[string, number]>;
  memo?: Map<string, ExactPipelineResult>;
  onProgress?: (info: {
    completed: number;
    total: number;
    fromLevel: number;
    toLevel: number;
  }) => void;
  isCancelled?: () => boolean;
}): Promise<EvolutionStageResult[]> {
  const {
    fromLevel,
    toLevel,
    buildInput,
    overrides,
    initialStock = [],
    memo = new Map<string, ExactPipelineResult>(),
    onProgress,
    isCancelled,
  } = params;

  const levels: number[] = [];
  for (let lvl = fromLevel; lvl < toLevel; lvl++) {
    levels.push(lvl);
  }
  const total = levels.length;
  if (total === 0) return [];

  const specInputs = new Map<number, JsPlanInput>();
  const tasks: Array<BatchSolverTask<{ fromLevel: number }>> = [];
  let alreadyDone = 0;

  // Schedule descending (LPT: heavy high levels first so tail latency stays tiny)
  for (let i = levels.length - 1; i >= 0; i--) {
    const lvl = levels[i];
    const startStock = lvl === fromLevel ? initialStock : [];
    const inp = buildInput(lvl, startStock);
    if (!inp) continue;
    specInputs.set(lvl, inp);
    const key = canonicalStageKey(inp);
    if (memo.has(key)) {
      alreadyDone++;
    } else {
      tasks.push({ key, input: inp, meta: { fromLevel: lvl } });
    }
  }

  if (tasks.length > 0) {
    const batchResults = await solveHomelandBatch(tasks, overrides, {
      isCancelled,
      onTaskDone: ({ task, completed }) => {
        const lvl = task.meta?.fromLevel ?? fromLevel;
        onProgress?.({
          completed: Math.min(total, alreadyDone + completed),
          total,
          fromLevel: lvl,
          toLevel: lvl + 1,
        });
      },
    });
    for (const [key, res] of batchResults) {
      memo.set(key, res);
    }
  }

  if (isCancelled?.()) return [];

  // Reconcile sequentially in case initial stock or a prior stage produced carryover stock
  const collected: EvolutionStageResult[] = [];
  let carryover: Array<[string, number]> = initialStock;
  for (const lvl of levels) {
    if (isCancelled?.()) return [];
    const isInitialLevel = lvl === fromLevel;
    const reuseSpec = isInitialLevel
      ? true
      : carryover.length === 0;
    const actualInput = reuseSpec ? (specInputs.get(lvl) ?? null) : buildInput(lvl, carryover);
    if (!actualInput) continue;
    const key = canonicalStageKey(actualInput);
    let res = memo.get(key);
    if (!res) {
      const single = await solveHomelandBatch(
        [{ key, input: actualInput, meta: { fromLevel: lvl } }],
        overrides,
        { isCancelled, concurrency: 1 },
      );
      res = single.get(key);
      if (!res || isCancelled?.()) return [];
      memo.set(key, res);
    }
    collected.push({
      fromLevel: lvl,
      toLevel: lvl + 1,
      plan: res.plan,
    });
    carryover = nextStageCarryoverStock(res.plan);
  }

  return collected;
}

/**
 * Solves and caches BOTH Evolution Planning and Machines & Aniimos Planning
 * in a single parallel batch pass during the initial launch screen so switching
 * tabs never triggers a second loading screen.
 */
let activeBgWarmSig: string | null = null;

export async function preSolveEvolutionAndMachines(params: {
  motorhomeLevel: number;
  objective?: ObjectiveId;
  catalog: CatalogAdaptResult;
  dbItems?: ItemRecord[];
  dbRecipes?: RecipeRecord[];
  dbFacilities?: FacilityRecord[];
  onProgress?: (progress: PreSolveProgress) => void;
  isCancelled?: () => boolean;
}): Promise<{ fromLevel: number; toLevel: number }> {
  const {
    motorhomeLevel,
    objective = 'upgrade_motorhome',
    catalog,
    dbItems,
    dbRecipes,
    dbFacilities,
    onProgress,
    isCancelled,
  } = params;
  const isProfitMode = objective === 'accumulate_money';
  const catalogFingerprint = computeCatalogFingerprint(catalog);

  const savedShared = loadSharedLevels();
  const maxFrom = isProfitMode ? MAX_HOME_LEVEL : MAX_HOME_LEVEL - 1;
  const rawFrom = Math.max(1, Math.min(maxFrom, Math.round(motorhomeLevel)));
  const rawTo = isProfitMode
    ? rawFrom + 1
    : savedShared && savedShared.currentLevel === rawFrom
      ? Math.max(rawFrom + 1, Math.min(MAX_HOME_LEVEL, Math.round(savedShared.desiredLevel)))
      : Math.min(MAX_HOME_LEVEL, rawFrom + 1);
  const { fromLevel, toLevel } = clampEvolutionLevels(rawFrom, rawTo, objective);
  const savedDesiredToKeep =
    isProfitMode && savedShared && savedShared.currentLevel === fromLevel
      ? Math.max(fromLevel, Math.min(MAX_HOME_LEVEL, Math.round(savedShared.desiredLevel)))
      : Math.min(MAX_HOME_LEVEL, toLevel);
  saveSharedLevels(fromLevel, savedDesiredToKeep);

  const purchasedRecipes = loadPurchasedRecipes();
  const excludedRecipes = getExcludedSpecialRecipeIds(purchasedRecipes);
  const purchasedSig = getPurchasedSignature(purchasedRecipes);
  const homeCraftPrefs = loadHomeCraftPrefs();
  const homeCraftSig = getHomeCraftPrefsSignature(homeCraftPrefs);
  const forcedItemPrefs = loadForcedItemPrefs();
  const eventPrefs = loadEventPrefs();
  const starWishState = loadStarWishState();

  const evoSaved = loadEvolutionSettings();
  const keepEvoOverrides = Boolean(evoSaved) && evoSaved?.currentLevel === fromLevel;
  const rawFarmland = keepEvoOverrides ? (evoSaved?.farmlandOverride ?? null) : null;
  const rawWoodland = keepEvoOverrides ? (evoSaved?.woodlandOverride ?? null) : null;
  const rawMine = keepEvoOverrides ? (evoSaved?.mineOverride ?? null) : null;

  const defaultFarmlands = getDefaultFacilityCountAtLevel('Farmland', fromLevel);
  const defaultWoodlands = getDefaultFacilityCountAtLevel('Woodland', fromLevel);
  const defaultMines = getDefaultFacilityCountAtLevel('Mine', fromLevel);

  const farmlandCountOverride =
    rawFarmland !== null ? Math.max(0, Math.min(defaultFarmlands, rawFarmland)) : null;
  const woodlandCountOverride =
    rawWoodland !== null ? Math.max(0, Math.min(defaultWoodlands, rawWoodland)) : null;
  const mineCountOverride =
    rawMine !== null ? Math.max(0, Math.min(defaultMines, rawMine)) : null;

  const machSaved = loadMachineSettings();
  const maxAniimoLevel = machSaved?.maxAniimoLevel ?? MAX_ANIIMO_LEVEL;
  const includePersonalityBonus = machSaved?.includePersonalityBonus ?? true;
  const seasonEnabled =
    eventPrefs.enabled &&
    (isProfitMode ? fromLevel >= EVENT_MIN_HOME_LEVEL : toLevel > EVENT_MIN_HOME_LEVEL);
  const seasonCurrencyPerDay = eventPrefs.dailyBudget;
  const seasonPlotLimits = getEventPlotLimits(eventPrefs);
  const machineOverrides = machSaved?.machineOverrides ?? {};

  const autoStarWishIds =
    dbItems && dbRecipes
      ? resolveAutoStarWishRequiredItems({
          homeLevel: fromLevel,
          desiredHomeLevel: isProfitMode ? fromLevel : toLevel,
          catalog,
          dbItems,
          dbRecipes,
          dbFacilities,
          eventPrefs,
          starWishState,
          machineOverrides,
        })
      : [];
  const forcedItemIds = mergeForcedItemIds(getForcedItemIds(forcedItemPrefs), autoStarWishIds);
  const forcedItemSig =
    forcedItemIds.length > 0
      ? getForcedItemIdsSignature(forcedItemIds)
      : getForcedItemPrefsSignature(forcedItemPrefs);

  const evoOwnedStock = isProfitMode ? {} : (evoSaved?.ownedStock ?? {});
  const ownedStockSig = isProfitMode ? '0' : getOwnedStockSignature(evoOwnedStock);
  const initialEvoStock = isProfitMode ? [] : ownedStockToArray(evoOwnedStock);

  const foodEnergyPrefs = loadFoodEnergyPrefs();
  const foodEnergySelection = foodEnergyPrefs.enabled
    ? selectBestFoodEnergyRecipe({
        homeLevel: fromLevel,
        seasonEnabled: eventPrefs.enabled,
        seasonPlotLimits,
        excludedRecipes,
        catalog,
        dbItems,
        dbRecipes,
      })
    : null;
  const foodEnergyKey = getFoodEnergyKey(
    foodEnergyPrefs,
    foodEnergySelection?.itemId,
    MAX_FOOD_ENERGY_CRAFT_UNITS,
  );

  const evoSig = buildEvolutionPlanSignature({
    fromLevel,
    toLevel,
    objective,
    farmlandCountOverride,
    woodlandCountOverride,
    mineCountOverride,
    seasonEnabled,
    seasonCurrencyPerDay,
    seasonPlotLimits,
    purchasedSignature: purchasedSig,
    homeCraftSignature: homeCraftSig,
    forcedItemSignature: forcedItemSig,
    ownedStockSignature: ownedStockSig,
    foodEnergyKey,
    catalogFingerprint,
  });

  const machSig = buildMachinePlanSignature({
    fromLevel,
    toLevel,
    objective,
    maxAniimoLevel,
    includePersonalityBonus,
    seasonEnabled,
    seasonCurrencyPerDay,
    seasonPlotLimits,
    purchasedSignature: purchasedSig,
    homeCraftSignature: homeCraftSig,
    forcedItemSignature: forcedItemSig,
    machineOverrides,
    catalogFingerprint,
  });

  const solverCatalog: PreparedOverrides = {
    baseItems: catalog.baseItems,
    seasonItems: catalog.seasonItems,
    unverifiedList: catalog.unverifiedList,
  };

  const synSigFor = (lvl: number) =>
    buildSynergyStageSignature({
      atLevel: lvl,
      targetNextLevel: lvl + 1,
      objective,
      maxAniimoLevel,
      includePersonalityBonus,
      seasonEnabled,
      seasonCurrencyPerDay,
      seasonPlotLimits,
      purchasedSignature: purchasedSig,
      homeCraftSignature: homeCraftSig,
      forcedItemSignature: forcedItemSig,
      machineOverrides,
      catalogFingerprint,
    });

  const needEvo = !getCachedEvolutionPlan(evoSig);
  const needMach = !getCachedMachinePlan(machSig);
  let needSyn = false;
  for (let lvl = fromLevel; lvl < toLevel; lvl++) {
    if (!getCachedSynergyStagePlan(synSigFor(lvl))) {
      needSyn = true;
      break;
    }
  }

  if (!needEvo && !needMach && !needSyn) {
    onProgress?.({ milestoneIdx: 2, ratio: 1 });
    return { fromLevel, toLevel };
  }

  const buildEvoAt = (lvl: number, stock: Array<[string, number]>) =>
    buildEvolutionStageInput({
      atLevel: lvl,
      targetNextLevel: lvl + 1,
      objective,
      stock,
      farmlandCountOverride,
      woodlandCountOverride,
      mineCountOverride,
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
    })?.planInput ?? null;

  const buildMachAt = (lvl: number, stock: Array<[string, number]>) =>
    buildMachineStagePlanInput({
      atLevel: lvl,
      targetNextLevel: lvl + 1,
      objective,
      stock,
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

  const scheduleBackgroundMachAndSynergy = (initialCache?: Map<string, ExactPipelineResult>) => {
    if (!needMach && !needSyn) return;
    const bgKey = `${machSig}::${fromLevel}-${toLevel}`;
    if (activeBgWarmSig === bgKey) return;
    activeBgWarmSig = bgKey;

    void (async () => {
      try {
        const bgTasks: Array<BatchSolverTask<{ fromLevel: number }>> = [];
        const bgSeen = new Set<string>();
        const cache = new Map<string, ExactPipelineResult>(initialCache ?? []);

        for (let lvl = toLevel - 1; lvl >= fromLevel; lvl--) {
          const machInp = buildMachAt(lvl, []);
          if (!machInp) continue;
          const key = canonicalStageKey(machInp);
          if (cache.has(key) || bgSeen.has(key)) continue;
          bgSeen.add(key);
          bgTasks.push({ key, input: machInp, meta: { fromLevel: lvl } });
        }

        if (bgTasks.length > 0) {
          const solved = await solveHomelandBatch(bgTasks, solverCatalog, {
            concurrency: 2,
          });
          for (const [k, v] of solved) {
            cache.set(k, v);
          }
        }

        if (needMach) {
          const machCollected = await solveSpeculativeStages({
            fromLevel,
            toLevel,
            buildInput: buildMachAt,
            overrides: solverCatalog,
            memo: cache,
          });
          if (machCollected.length > 0) {
            setCachedMachinePlan(machSig, machCollected);
          }
        }

        for (let lvl = fromLevel; lvl < toLevel; lvl++) {
          const synInp = buildMachAt(lvl, []);
          if (!synInp) continue;
          const res = cache.get(canonicalStageKey(synInp));
          if (res) {
            setCachedSynergyStagePlan(synSigFor(lvl), {
              fromLevel: lvl,
              toLevel: lvl + 1,
              plan: res.plan,
            });
          }
        }
      } catch {
        // Background warmup is opportunistic; views will solve on demand if needed
      } finally {
        if (activeBgWarmSig === bgKey) {
          activeBgWarmSig = null;
        }
      }
    })();
  };

  // Prioritize the landing Evolution tab synchronously so the user enters the book immediately
  if (!needEvo) {
    onProgress?.({ milestoneIdx: 2, ratio: 1 });
    scheduleBackgroundMachAndSynergy();
    return { fromLevel, toLevel };
  }

  const evoTasks: Array<BatchSolverTask<{ fromLevel: number }>> = [];
  const seenKeys = new Set<string>();
  for (let lvl = toLevel - 1; lvl >= fromLevel; lvl--) {
    const evoInp = buildEvoAt(lvl, lvl === fromLevel ? initialEvoStock : []);
    if (evoInp) {
      const key = canonicalStageKey(evoInp);
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        evoTasks.push({ key, input: evoInp, meta: { fromLevel: lvl } });
      }
    }
  }

  onProgress?.({ milestoneIdx: 1, ratio: 0.28 });

  const evoStageCache = await solveHomelandBatch(evoTasks, solverCatalog, {
    isCancelled,
    onTaskDone: ({ completed, total }) => {
      const frac = total > 0 ? completed / total : 1;
      onProgress?.({ milestoneIdx: 1, ratio: 0.28 + frac * 0.62 });
    },
  });

  if (isCancelled?.()) return { fromLevel, toLevel };

  const evoCollected = await solveSpeculativeStages({
    fromLevel,
    toLevel,
    buildInput: buildEvoAt,
    overrides: solverCatalog,
    initialStock: initialEvoStock,
    memo: evoStageCache,
    isCancelled,
  });

  if (!isCancelled?.()) {
    setCachedEvolutionPlan(evoSig, evoCollected);
    onProgress?.({ milestoneIdx: 2, ratio: 1 });
    scheduleBackgroundMachAndSynergy(evoStageCache);
  }

  return { fromLevel, toLevel };
}
