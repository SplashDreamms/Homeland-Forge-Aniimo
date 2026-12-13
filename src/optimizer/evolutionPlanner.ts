import type { CatalogAdaptResult } from './catalogAdapter';
import { DEFAULT_EVENT_DAILY_BUDGET, EVENT_MIN_HOME_LEVEL } from './eventCatalog';
import {
  FACILITIES,
  LEVEL_UP_CHAINS,
  LEVEL_UP_COSTS,
  MAX_HOME_LEVEL,
  OPTIONAL_LIGHTNING_FACILITIES,
  OPTIONAL_LIGHTNING_RECIPE_IDS,
  simpleSetup,
  type FacilityTierConfig,
} from './facilityConfig';
import { byproductResourceName } from './optimizer';
import { baseItemName } from './models';
import type { JsPlanInput, JsProductionPlan, JsSeasonCropLimits } from './preparedInput';
import { getEmbeddedItems } from './csvLoader';
import { resolveHomeCraftForLevel, type HomeCraftPrefs } from './plannerCache';
import type { ObjectiveId } from '../i18n/translations';

export interface MaterialRequirementEntry {
  id: string;
  quantity: number;
  rawEquivalent: number;
  rawKnown: boolean;
  chain: 'wood' | 'stone';
}

export interface AggregatedEvolutionRequirements {
  fromLevel: number;
  toLevel: number;
  coins: number;
  woodRawTotal: number;
  stoneRawTotal: number;
  woodRawKnown: boolean;
  stoneRawKnown: boolean;
  woodBreakdown: MaterialRequirementEntry[];
  stoneBreakdown: MaterialRequirementEntry[];
  missingLevels: number[];
}

export interface MaterialRequirementStockEntry extends MaterialRequirementEntry {
  grossQuantity: number;
  ownedQuantity: number;
  remainingQuantity: number;
  grossRawEquivalent: number;
  remainingRawEquivalent: number;
}

export interface EvolutionRequirementsWithStock {
  woodRawGrossTotal: number;
  woodRawRemainingTotal: number;
  woodRawOwnedCredit: number;
  stoneRawGrossTotal: number;
  stoneRawRemainingTotal: number;
  stoneRawOwnedCredit: number;
  woodRawKnown: boolean;
  stoneRawKnown: boolean;
  woodItems: MaterialRequirementStockEntry[];
  stoneItems: MaterialRequirementStockEntry[];
}

export interface EvolutionStageInput {
  fromLevel: number;
  toLevel: number;
  planInput: JsPlanInput;
}

export interface EvolutionStageResult {
  fromLevel: number;
  toLevel: number;
  plan: JsProductionPlan;
}

export interface EvolutionDownstreamProduct {
  productId: string;
  isDirectSale: boolean;
  chainIds: string[];
  coinsGenerated: number;
  coinsPerHour: number;
  unitsSold: number;
}

export interface EvolutionChoiceExplanation {
  woodBlocksPerCycle: number;
  woodBlocksTotal: number;
  woodTargets: string[];
  mineralSandPerCycle: number;
  mineralSandTotal: number;
  stoneTargets: string[];
  downstreamProducts: EvolutionDownstreamProduct[];
  totalAttributedCoins: number;
  directForLevelUp: boolean;
  uncoveredNote: { env: string; speedPct: number } | null;
}

export interface EvolutionFarmlandRow {
  itemId: string;
  plots: number;
  yieldPerPlot: number;
  qtyPerCycle: number;
  cycleTimeSeconds: number;
  cycles: number;
  totalNeeded: number;
  reason: string;
  explanation: EvolutionChoiceExplanation;
}

export interface EvolutionWoodlandRow {
  itemId: string;
  plots: number;
  woodPerPlot: number;
  woodPerCycle: number;
  mainYieldPerCycle: number;
  cycleTimeSeconds: number;
  cycles: number;
  totalWood: number;
  mainYieldTotal: number;
  reason: string;
  explanation: EvolutionChoiceExplanation;
}

export interface EvolutionMineRow {
  itemId: string;
  plots: number;
  sandPerPlot: number;
  sandPerCycle: number;
  mainYieldPerCycle: number;
  cycleTimeSeconds: number;
  cycles: number;
  totalSand: number;
  mainYieldTotal: number;
  reason: string;
  explanation: EvolutionChoiceExplanation;
}

export interface EvolutionTopProfitStream {
  itemId: string;
  facility: string;
  coinsPerHour: number;
  unitsPerHour: number;
  sharePct: number;
}

export interface EvolutionPlanSummary {
  totalSeconds: number;
  totalCycles: number;
  uniqueCrops: number;
  uniqueTrees: number;
  uniqueOres: number;
  farmlandRows: EvolutionFarmlandRow[];
  woodlandRows: EvolutionWoodlandRow[];
  mineRows: EvolutionMineRow[];
  activeFarmlandPlots: number;
  activeWoodlandPlots: number;
  activeMinePlots: number;
  totalCoinsPerSecond: number;
  totalCoinsPerHour: number;
  totalCoinsGenerated: number;
  topStreams: EvolutionTopProfitStream[];
  provenOptimal: boolean;
  usedFallbackOrLimit: boolean;
  unreachableLevels: number[];
  stageCount: number;
}

const WOOD_CHAIN = LEVEL_UP_CHAINS[0];
const STONE_CHAIN = LEVEL_UP_CHAINS[1];

/**
 * Computes exact raw conversion multiplier (Wood Blocks / Mineral Sand per 1 unit)
 * from the game's embedded Woodworking Bench & Chimney Kiln recipes.
 */
function buildRawChainMultipliers(): Record<string, number> {
  const embedded = getEmbeddedItems();
  const byName = new Map(embedded.map((i) => [i.name, i]));
  const memo: Record<string, number> = {
    wood_block: 1,
    mineral_sand: 1,
  };

  const resolve = (id: string, depth = 0): number | null => {
    if (memo[id] != null) return memo[id];
    if (depth > 8) return null;
    const item = byName.get(id);
    if (!item?.raw_materials?.length || !item.required_amount?.length) return null;
    let total = 0;
    for (let i = 0; i < item.raw_materials.length; i++) {
      const ing = item.raw_materials[i];
      const qty = item.required_amount[i] ?? 1;
      const childMult = resolve(ing, depth + 1);
      if (childMult == null) return null;
      total += qty * childMult;
    }
    const yieldAmt = item.yield_amount > 0 ? item.yield_amount : 1;
    memo[id] = total / yieldAmt;
    return memo[id];
  };

  for (const id of [...WOOD_CHAIN, ...STONE_CHAIN]) {
    resolve(id);
  }
  return memo;
}

export const RAW_CHAIN_MULTIPLIERS = buildRawChainMultiPLIERS_safe();

function buildRawChainMultiPLIERS_safe(): Record<string, number> {
  try {
    return buildRawChainMultipliers();
  } catch {
    return {
      wood_block: 1,
      rough_lumber: 8,
      standard_planks: 64,
      laminated_beams: 512,
      densified_timber_component: 2048,
      faux_wood_frame: 8192,
      mineral_sand: 1,
      coarse_sifted_ore: 8,
      sintered_ore_brick: 64,
      refined_ore: 512,
      microcrystalline_ore_plate: 2048,
      ceramoclast_component: 8192,
    };
  }
}

export function clampEvolutionLevels(
  currentLevel: number,
  desiredLevel: number,
  objective: ObjectiveId = 'upgrade_motorhome',
): { fromLevel: number; toLevel: number } {
  if (objective === 'accumulate_money') {
    const fromLevel = Math.max(1, Math.min(MAX_HOME_LEVEL, Math.round(currentLevel)));
    return { fromLevel, toLevel: fromLevel + 1 };
  }
  const fromLevel = Math.max(1, Math.min(MAX_HOME_LEVEL - 1, Math.round(currentLevel)));
  const toLevel = Math.max(fromLevel + 1, Math.min(MAX_HOME_LEVEL, Math.round(desiredLevel)));
  return { fromLevel, toLevel };
}

export function aggregateLevelUpRequirements(
  rawFromLevel: number,
  rawToLevel: number,
): AggregatedEvolutionRequirements {
  const { fromLevel, toLevel } = clampEvolutionLevels(rawFromLevel, rawToLevel);
  let coins = 0;
  let woodRawTotal = 0;
  let stoneRawTotal = 0;
  let woodRawKnown = true;
  let stoneRawKnown = true;
  const woodMap = new Map<string, number>();
  const stoneMap = new Map<string, number>();
  const missingLevels: number[] = [];

  for (let nextLvl = fromLevel + 1; nextLvl <= toLevel; nextLvl++) {
    const def = LEVEL_UP_COSTS[nextLvl];
    if (!def) {
      missingLevels.push(nextLvl);
      continue;
    }
    coins += def.coins;
    for (const [itemId, qty] of def.items) {
      const mult = RAW_CHAIN_MULTIPLIERS[itemId];
      if ((WOOD_CHAIN as readonly string[]).includes(itemId)) {
        woodMap.set(itemId, (woodMap.get(itemId) ?? 0) + qty);
        if (mult == null) {
          woodRawKnown = false;
        } else {
          woodRawTotal += qty * mult;
        }
      } else {
        stoneMap.set(itemId, (stoneMap.get(itemId) ?? 0) + qty);
        if (mult == null) {
          stoneRawKnown = false;
        } else {
          stoneRawTotal += qty * mult;
        }
      }
    }
  }

  const woodBreakdown: MaterialRequirementEntry[] = [...woodMap.entries()].map(
    ([id, quantity]) => {
      const mult = RAW_CHAIN_MULTIPLIERS[id];
      return {
        id,
        quantity,
        rawEquivalent: mult != null ? quantity * mult : 0,
        rawKnown: mult != null,
        chain: 'wood',
      };
    },
  );

  const stoneBreakdown: MaterialRequirementEntry[] = [...stoneMap.entries()].map(
    ([id, quantity]) => {
      const mult = RAW_CHAIN_MULTIPLIERS[id];
      return {
        id,
        quantity,
        rawEquivalent: mult != null ? quantity * mult : 0,
        rawKnown: mult != null,
        chain: 'stone',
      };
    },
  );

  return {
    fromLevel,
    toLevel,
    coins,
    woodRawTotal,
    stoneRawTotal,
    woodRawKnown,
    stoneRawKnown,
    woodBreakdown,
    stoneBreakdown,
    missingLevels,
  };
}

export function applyStockToEvolutionRequirements(
  reqs: AggregatedEvolutionRequirements,
  ownedStock: Record<string, number>,
): EvolutionRequirementsWithStock {
  const mapEntries = (
    list: MaterialRequirementEntry[],
    rawId: 'wood_block' | 'mineral_sand',
    rawTotal: number,
  ) => {
    let coveredRaw = 0;
    const mapped: MaterialRequirementStockEntry[] = list.map((entry) => {
      const owned = Math.max(0, Math.round(ownedStock[entry.id] ?? 0));
      const remaining = Math.max(0, entry.quantity - owned);
      const mult = RAW_CHAIN_MULTIPLIERS[entry.id];
      const usedOwned = Math.min(entry.quantity, owned);
      const remainingRawEquivalent = entry.rawKnown && mult != null ? remaining * mult : 0;
      if (entry.rawKnown && mult != null) {
        coveredRaw += usedOwned * mult;
      }
      return {
        ...entry,
        quantity: remaining,
        rawEquivalent: remainingRawEquivalent,
        grossQuantity: entry.quantity,
        ownedQuantity: owned,
        remainingQuantity: remaining,
        grossRawEquivalent: entry.rawEquivalent,
        remainingRawEquivalent,
      };
    });

    // If user also entered raw base stock directly (when the breakdown only contains crafted tiers)
    const hasRawEntry = list.some((e) => e.id === rawId);
    const extraRawOwned = hasRawEntry ? 0 : Math.max(0, Math.round(ownedStock[rawId] ?? 0));
    const remainingTotal = Math.max(0, rawTotal - coveredRaw - extraRawOwned);

    return {
      mapped,
      remainingTotal,
      ownedCredit: Math.min(rawTotal, coveredRaw + extraRawOwned),
    };
  };

  const woodRes = mapEntries(reqs.woodBreakdown, 'wood_block', reqs.woodRawTotal);
  const stoneRes = mapEntries(reqs.stoneBreakdown, 'mineral_sand', reqs.stoneRawTotal);

  const woodChain = buildFullChainBreakdown('wood', reqs, ownedStock);
  const stoneChain = buildFullChainBreakdown('stone', reqs, ownedStock);

  const woodChainMatchesGross =
    reqs.woodRawKnown && woodChain.length > 0 && woodChain[0].pipelineGrossQuantity === reqs.woodRawTotal;
  const stoneChainMatchesGross =
    reqs.stoneRawKnown && stoneChain.length > 0 && stoneChain[0].pipelineGrossQuantity === reqs.stoneRawTotal;

  const woodRemainingTotal = woodChainMatchesGross
    ? woodChain[0].pipelineRemainingQuantity
    : woodRes.remainingTotal;
  const stoneRemainingTotal = stoneChainMatchesGross
    ? stoneChain[0].pipelineRemainingQuantity
    : stoneRes.remainingTotal;

  return {
    woodRawGrossTotal: reqs.woodRawTotal,
    woodRawRemainingTotal: woodRemainingTotal,
    woodRawOwnedCredit: Math.max(0, reqs.woodRawTotal - woodRemainingTotal),
    stoneRawGrossTotal: reqs.stoneRawTotal,
    stoneRawRemainingTotal: stoneRemainingTotal,
    stoneRawOwnedCredit: Math.max(0, reqs.stoneRawTotal - stoneRemainingTotal),
    woodRawKnown: reqs.woodRawKnown,
    stoneRawKnown: reqs.stoneRawKnown,
    woodItems: woodRes.mapped,
    stoneItems: stoneRes.mapped,
  };
}

export interface ChainStageBreakdownEntry {
  id: string;
  prevId: string | null;
  stepNumber: number;
  chain: 'wood' | 'stone';
  rawMultiplier: number;
  ratioFromPrev: number;
  directGrossQuantity: number;
  ownedQuantity: number;
  directRemainingQuantity: number;
  pipelineGrossQuantity: number;
  pipelineRemainingQuantity: number;
  rawEquivalentRemaining: number;
  isActiveInPlan: boolean;
}

export function buildFullChainBreakdown(
  chainKind: 'wood' | 'stone',
  reqs: AggregatedEvolutionRequirements,
  ownedStock: Record<string, number>,
): ChainStageBreakdownEntry[] {
  const chain = chainKind === 'wood' ? WOOD_CHAIN : STONE_CHAIN;
  const breakdownList = chainKind === 'wood' ? reqs.woodBreakdown : reqs.stoneBreakdown;
  const directById = new Map<string, number>();
  for (const item of breakdownList) {
    directById.set(item.id, (directById.get(item.id) ?? 0) + item.quantity);
  }

  const ratios = chain.map((id, idx) => {
    if (idx === 0) return 1;
    const prevMult = RAW_CHAIN_MULTIPLIERS[chain[idx - 1]] ?? 1;
    const curMult = RAW_CHAIN_MULTIPLIERS[id] ?? prevMult;
    return prevMult > 0 ? Math.round(curMult / prevMult) : 1;
  });

  const directGross: number[] = [];
  const ownedArr: number[] = [];
  const directRemaining: number[] = [];

  for (let i = 0; i < chain.length; i++) {
    const id = chain[i];
    const dGross = directById.get(id) ?? 0;
    const own = Math.max(0, Math.round(ownedStock[id] ?? 0));
    directGross.push(dGross);
    ownedArr.push(own);
    directRemaining.push(Math.max(0, dGross - own));
  }

  const pipelineGross = new Array<number>(chain.length).fill(0);
  const pipelineRemaining = new Array<number>(chain.length).fill(0);

  for (let i = chain.length - 1; i >= 0; i--) {
    const higherGross =
      i < chain.length - 1 ? pipelineGross[i + 1] * ratios[i + 1] : 0;
    const higherRemaining =
      i < chain.length - 1 ? pipelineRemaining[i + 1] * ratios[i + 1] : 0;

    pipelineGross[i] = directGross[i] + higherGross;
    pipelineRemaining[i] = Math.max(0, directGross[i] + higherRemaining - ownedArr[i]);
  }

  return chain.map((id, idx) => {
    const rawMultiplier = RAW_CHAIN_MULTIPLIERS[id] ?? 1;
    return {
      id,
      prevId: idx > 0 ? chain[idx - 1] : null,
      stepNumber: idx + 1,
      chain: chainKind,
      rawMultiplier,
      ratioFromPrev: ratios[idx],
      directGrossQuantity: directGross[idx],
      ownedQuantity: ownedArr[idx],
      directRemainingQuantity: directRemaining[idx],
      pipelineGrossQuantity: pipelineGross[idx],
      pipelineRemainingQuantity: pipelineRemaining[idx],
      rawEquivalentRemaining: pipelineRemaining[idx] * rawMultiplier,
      isActiveInPlan: pipelineGross[idx] > 0,
    };
  });
}

export function getDefaultFacilityCountAtLevel(facilityName: string, homeLevel: number): number {
  const setup = simpleSetup(Math.max(1, Math.min(MAX_HOME_LEVEL, homeLevel)));
  return (setup.facilities[facilityName] ?? []).reduce((s, t) => s + (t.count ?? 0), 0);
}

export function buildEvolutionStageInput(params: {
  atLevel: number;
  targetNextLevel: number;
  objective?: ObjectiveId;
  stock?: Array<[string, number]>;
  farmlandCountOverride?: number | null;
  woodlandCountOverride?: number | null;
  mineCountOverride?: number | null;
  seasonEnabled?: boolean;
  seasonCurrencyPerDay?: number | null;
  seasonPlotLimits?: JsSeasonCropLimits | null;
  exclude?: string[];
  skipLayouts?: boolean;
  includeLightningMachines?: boolean;
  homeCraftPrefs?: HomeCraftPrefs | null;
  forcedItemIds?: string[] | null;
  extraRequiredItems?: Array<[string, number]> | null;
}): EvolutionStageInput | null {
  const {
    atLevel,
    targetNextLevel,
    objective = 'upgrade_motorhome',
    stock = [],
    farmlandCountOverride = null,
    woodlandCountOverride = null,
    mineCountOverride = null,
    seasonEnabled = false,
    seasonCurrencyPerDay = DEFAULT_EVENT_DAILY_BUDGET,
    seasonPlotLimits = null,
    exclude = [],
    skipLayouts = true,
    includeLightningMachines = false,
    homeCraftPrefs = null,
    forcedItemIds = [],
    extraRequiredItems = null,
  } = params;

  const isProfitMode = objective === 'accumulate_money';
  if (isProfitMode && (atLevel < 1 || atLevel > MAX_HOME_LEVEL)) return null;
  const costDef = isProfitMode ? undefined : LEVEL_UP_COSTS[targetNextLevel];
  if (!isProfitMode && !costDef) return null;

  const normalizedForcedIds = [
    ...new Set((forcedItemIds ?? []).map((id) => id.trim()).filter(Boolean)),
  ];
  const forcedSet = new Set(normalizedForcedIds);

  const forcedAniipod =
    forcedSet.has('aniipod') || forcedSet.has('aniipod_pro') || forcedSet.has('aniipod_mega');
  const forcedGrowthFruit =
    forcedSet.has('growth_bud') || forcedSet.has('growth_flower') || forcedSet.has('growth_fruit');

  const homeCraftRes = homeCraftPrefs ? resolveHomeCraftForLevel(homeCraftPrefs, atLevel) : null;
  const setup = simpleSetup(atLevel);
  const facilities: Record<string, FacilityTierConfig[]> = {};
  for (const f of FACILITIES) {
    const tiers = (setup.facilities[f.name] ?? [{ count: 0, level: 1 }]).map((t) => ({ ...t }));
    const facilityAllowedByHome =
      (f.name === 'Aniipod Maker' && (Boolean(homeCraftRes?.enableAniipodMaker) || forcedAniipod)) ||
      (f.name === 'Dance Pad Polisher' &&
        (Boolean(homeCraftRes?.enableDancePadPolisher) || forcedGrowthFruit));
    if (!includeLightningMachines && OPTIONAL_LIGHTNING_FACILITIES.has(f.name) && !facilityAllowedByHome) {
      const maxLevel = Math.max(1, ...tiers.map((t) => t.level ?? 1));
      facilities[f.name] = [{ count: 0, level: maxLevel }];
    } else if (f.name === 'Farmland' && farmlandCountOverride != null) {
      const level = tiers[0]?.level ?? 1;
      facilities[f.name] = [{ count: Math.max(0, Math.round(farmlandCountOverride)), level }];
    } else if (f.name === 'Woodland' && woodlandCountOverride != null) {
      const level = tiers[0]?.level ?? 1;
      facilities[f.name] = [{ count: Math.max(0, Math.round(woodlandCountOverride)), level }];
    } else if (f.name === 'Mine' && mineCountOverride != null) {
      const level = tiers[0]?.level ?? 1;
      facilities[f.name] = [{ count: Math.max(0, Math.round(mineCountOverride)), level }];
    } else {
      facilities[f.name] = tiers;
    }
  }

  const rawExcluded = includeLightningMachines
    ? exclude
    : homeCraftRes
      ? [...new Set([...exclude, ...homeCraftRes.excludedLightningRecipes])]
      : [...new Set([...exclude, ...OPTIONAL_LIGHTNING_RECIPE_IDS])];

  const effectiveExclude =
    forcedSet.size > 0 ? rawExcluded.filter((id) => !forcedSet.has(id)) : rawExcluded;

  const craftGroups =
    !includeLightningMachines && homeCraftRes && homeCraftRes.craftGroups.length > 0
      ? homeCraftRes.craftGroups
      : undefined;

  const effectiveSeasonEnabled = Boolean(seasonEnabled) && atLevel >= EVENT_MIN_HOME_LEVEL;
  const costMap = new Map<string, number>();
  const addCost = (id: string, qty: number) => {
    if (!Number.isFinite(qty) || qty <= 0) return;
    costMap.set(id, (costMap.get(id) ?? 0) + Math.round(qty));
  };
  if (costDef) {
    addCost('coins', costDef.coins);
    for (const [id, qty] of costDef.items) {
      addCost(id, qty);
    }
  }
  for (const [id, qty] of extraRequiredItems ?? []) {
    if (id && id !== 'coins') addCost(id, qty);
  }
  const cost: Array<[string, number]> = [...costMap.entries()];

  const turnRoots = (extraRequiredItems ?? [])
    .map(([id]) => id)
    .filter((id) => Boolean(id) && id !== 'coins');

  return {
    fromLevel: atLevel,
    toLevel: targetNextLevel,
    planInput: {
      currency: 'coins',
      facilities,
      modules: setup.modules,
      aniimo: 'best',
      prioritize_byproducts: !isProfitMode,
      activate_all_machines: !isProfitMode,
      allocate_idle_refiners: isProfitMode,
      level_up:
        isProfitMode && cost.length === 0
          ? null
          : { cost, stock: isProfitMode ? [] : stock },
      priorities: [],
      ...(normalizedForcedIds.length > 0 ? { required_items: normalizedForcedIds } : {}),
      season: effectiveSeasonEnabled,
      season_currency_per_day: effectiveSeasonEnabled
        ? (seasonCurrencyPerDay ?? DEFAULT_EVENT_DAILY_BUDGET)
        : null,
      season_crop_limits: effectiveSeasonEnabled ? seasonPlotLimits : null,
      exclude: effectiveExclude,
      skip_layouts: skipLayouts,
      ...(craftGroups ? { craft_groups: craftGroups } : {}),
      ...(turnRoots.length > 0 ? { turn_roots: turnRoots } : {}),
    },
  };
}

export function nextStageCarryoverStock(plan: JsProductionPlan): Array<[string, number]> {
  if (!plan.level_up?.leftovers?.length) return [];
  return plan.level_up.leftovers
    .filter(([, amt]) => Number.isFinite(amt) && amt >= 1)
    .map(([name, amt]) => [name, Math.floor(amt)]);
}

export function summarizeEvolutionPlans(params: {
  stages: EvolutionStageResult[];
  catalog: CatalogAdaptResult;
  farmlandCountAtStart: number;
  woodlandCountAtStart: number;
  mineCountAtStart?: number;
  horizonSeconds?: number;
}): EvolutionPlanSummary {
  const {
    stages,
    catalog,
    farmlandCountAtStart,
    woodlandCountAtStart,
    mineCountAtStart = 0,
    horizonSeconds,
  } = params;
  const allCatalogItems = [...catalog.baseItems, ...catalog.seasonItems];
  const catalogBaseNames = new Set(allCatalogItems.map((i) => baseItemName(i.name)));
  const resolveProducedItem = (name: string): string => {
    const base = baseItemName(name);
    if (base.startsWith('quick_')) {
      const stripped = base.slice(6);
      if (catalogBaseNames.has(stripped)) return stripped;
    }
    return base;
  };
  const embeddedByName = new Map(
    allCatalogItems.map((i) => [`${i.facility}\0${i.name}`, i]),
  );

  const explicitHorizon =
    horizonSeconds != null && Number.isFinite(horizonSeconds) && horizonSeconds > 0
      ? horizonSeconds
      : null;

  let totalSeconds = 0;
  let totalCoinsGenerated = 0;
  let weightedRateNum = 0;
  let weightedRateDenom = 0;
  let fallbackRateSum = 0;
  let provenOptimal = stages.length > 0;
  let usedFallbackOrLimit = false;
  const unreachableLevels: number[] = [];

  type TopStreamAgg = {
    itemId: string;
    facility: string;
    weightedCoinsPerHour: number;
    weightSeconds: number;
    fallbackCoinsPerHour: number;
    weightedUnitsPerHour: number;
    fallbackUnitsPerHour: number;
  };
  const topStreamMap = new Map<string, TopStreamAgg>();

  type DownstreamAgg = {
    productId: string;
    isDirectSale: boolean;
    chainIds: string[];
    coinsGenerated: number;
    weightedRateSum: number;
    weightSeconds: number;
    fallbackCoinsPerHour: number;
    unitsSold: number;
  };

  type FarmlandAgg = {
    itemId: string;
    yieldPerPlot: number;
    woodPerPlot: number;
    maxPlots: number;
    cycleTimeSeconds: number;
    totalCycles: number;
    totalNeeded: number;
    totalWood: number;
    reasons: Set<string>;
    woodTargets: Set<string>;
    stoneTargets: Set<string>;
    downstream: Map<string, DownstreamAgg>;
    directForLevelUp: boolean;
    uncoveredNote: { env: string; speedPct: number } | null;
  };

  type WoodlandAgg = {
    itemId: string;
    woodPerPlot: number;
    mainYieldPerPlot: number;
    maxPlots: number;
    cycleTimeSeconds: number;
    totalCycles: number;
    totalWood: number;
    mainYieldTotal: number;
    reasons: Set<string>;
    woodTargets: Set<string>;
    stoneTargets: Set<string>;
    downstream: Map<string, DownstreamAgg>;
    directForLevelUp: boolean;
    uncoveredNote: { env: string; speedPct: number } | null;
  };

  type MineAgg = {
    itemId: string;
    sandPerPlot: number;
    mainYieldPerPlot: number;
    maxPlots: number;
    cycleTimeSeconds: number;
    totalCycles: number;
    totalSand: number;
    mainYieldTotal: number;
    reasons: Set<string>;
    woodTargets: Set<string>;
    stoneTargets: Set<string>;
    downstream: Map<string, DownstreamAgg>;
    directForLevelUp: boolean;
    uncoveredNote: { env: string; speedPct: number } | null;
  };

  const farmMap = new Map<string, FarmlandAgg>();
  const woodMap = new Map<string, WoodlandAgg>();
  const mineMap = new Map<string, MineAgg>();

  const lastStage = stages[stages.length - 1];
  let activeFarmlandPlots = 0;
  let activeWoodlandPlots = 0;
  let activeMinePlots = 0;

  const mergeDownstream = (
    target: Map<string, DownstreamAgg>,
    itemBase: string,
    consumersOfInput: Map<string, Set<string>>,
    streamByItem: Map<string, { ratePerSecond: number; unitsPerSecond: number }>,
    stageSeconds: number,
  ) => {
    const queue: Array<{ node: string; chain: string[] }> = [{ node: itemBase, chain: [itemBase] }];
    const visited = new Set<string>([itemBase]);

    while (queue.length > 0) {
      const current = queue.shift()!;
      const stream = streamByItem.get(current.node);
      if (stream) {
        const stageCoins = Math.max(0, stream.ratePerSecond * stageSeconds);
        const stageUnits = Math.max(0, stream.unitsPerSecond * stageSeconds);
        const coinsPerHour = Math.max(0, stream.ratePerSecond * 3600);
        const isDirectSale = current.node === itemBase;
        const existing = target.get(current.node);
        if (existing) {
          existing.coinsGenerated += stageCoins;
          existing.unitsSold += stageUnits;
          existing.weightedRateSum += coinsPerHour * Math.max(0, stageSeconds);
          existing.weightSeconds += Math.max(0, stageSeconds);
          existing.fallbackCoinsPerHour = Math.max(existing.fallbackCoinsPerHour, coinsPerHour);
          if (current.chain.length > existing.chainIds.length) {
            existing.chainIds = current.chain;
          }
          existing.isDirectSale = existing.isDirectSale && isDirectSale;
        } else {
          target.set(current.node, {
            productId: current.node,
            isDirectSale,
            chainIds: current.chain,
            coinsGenerated: stageCoins,
            weightedRateSum: coinsPerHour * Math.max(0, stageSeconds),
            weightSeconds: Math.max(0, stageSeconds),
            fallbackCoinsPerHour: coinsPerHour,
            unitsSold: stageUnits,
          });
        }
      }

      const consumers = consumersOfInput.get(current.node);
      if (consumers) {
        for (const nextNode of consumers) {
          if (!visited.has(nextNode)) {
            visited.add(nextNode);
            queue.push({ node: nextNode, chain: [...current.chain, nextNode] });
          }
        }
      }
    }
  };

  const finalizeExplanation = (
    agg: {
      woodTargets: Set<string>;
      stoneTargets: Set<string>;
      downstream: Map<string, DownstreamAgg>;
      directForLevelUp: boolean;
      uncoveredNote: { env: string; speedPct: number } | null;
    },
    woodBlocksPerCycle: number,
    woodBlocksTotal: number,
    mineralSandPerCycle = 0,
    mineralSandTotal = 0,
  ): EvolutionChoiceExplanation => {
    const downstreamProducts: EvolutionDownstreamProduct[] = [...agg.downstream.values()]
      .map((d) => ({
        productId: d.productId,
        isDirectSale: d.isDirectSale,
        chainIds: d.chainIds,
        coinsGenerated: d.coinsGenerated,
        coinsPerHour:
          d.weightSeconds > 0 ? d.weightedRateSum / d.weightSeconds : d.fallbackCoinsPerHour,
        unitsSold: d.unitsSold,
      }))
      .sort((a, b) => b.coinsGenerated - a.coinsGenerated || b.coinsPerHour - a.coinsPerHour);

    const totalAttributedCoins = downstreamProducts.reduce(
      (sum, item) => sum + item.coinsGenerated,
      0,
    );

    return {
      woodBlocksPerCycle,
      woodBlocksTotal,
      woodTargets: [...agg.woodTargets],
      mineralSandPerCycle,
      mineralSandTotal,
      stoneTargets: [...agg.stoneTargets],
      downstreamProducts,
      totalAttributedCoins,
      directForLevelUp: agg.directForLevelUp,
      uncoveredNote: agg.uncoveredNote,
    };
  };

  for (let sIdx = 0; sIdx < stages.length; sIdx++) {
    const stage = stages[sIdx];
    const { plan } = stage;

    if (!plan.success || plan.level_up_note === 'unreachable') {
      unreachableLevels.push(stage.toLevel);
    }
    if (plan.proven_optimal === false) {
      provenOptimal = false;
    }
    if (plan.solver_mode && plan.solver_mode !== 'exact_proven') {
      usedFallbackOrLimit = true;
    }

    const stageSeconds = explicitHorizon ?? (plan.level_up?.seconds ?? 0);
    totalSeconds += stageSeconds;
    const stageRate = Math.max(0, plan.rate_per_second ?? 0);
    fallbackRateSum += stageRate;
    if (stageSeconds > 0) {
      totalCoinsGenerated += stageRate * stageSeconds;
      weightedRateNum += stageRate * stageSeconds;
      weightedRateDenom += stageSeconds;
    }

    const isPrimaryStage = sIdx === 0;

    // Build active crafting DAG and active sold coin streams for this stage
    const consumersOfInput = new Map<string, Set<string>>();
    for (const activeStep of plan.coin_items) {
      if (activeStep.status !== 'producing' || !activeStep.item_name) continue;
      const stepBase = resolveProducedItem(activeStep.item_name);
      const stepExactBase = baseItemName(activeStep.item_name);
      const stepDef =
        embeddedByName.get(`${activeStep.facility}\0${activeStep.item_name}`) ??
        embeddedByName.get(`${activeStep.facility}\0${stepExactBase}`) ??
        embeddedByName.get(`${activeStep.facility}\0${stepBase}`) ??
        allCatalogItems.find(
          (i) => i.facility === activeStep.facility && resolveProducedItem(i.name) === stepBase,
        );
      if (stepDef?.raw_materials?.length) {
        for (const rawMat of stepDef.raw_materials) {
          const rawBase = resolveProducedItem(rawMat);
          let set = consumersOfInput.get(rawBase);
          if (!set) {
            set = new Set<string>();
            consumersOfInput.set(rawBase, set);
          }
          set.add(stepBase);
        }
      }
    }

    const streamByItem = new Map<string, { ratePerSecond: number; unitsPerSecond: number }>();
    for (const stream of plan.income_streams) {
      const base = resolveProducedItem(stream.item_name);
      const prev = streamByItem.get(base);
      if (prev) {
        prev.ratePerSecond += stream.rate_per_second;
        prev.unitsPerSecond += stream.units_per_second;
      } else {
        streamByItem.set(base, {
          ratePerSecond: stream.rate_per_second,
          unitsPerSecond: stream.units_per_second,
        });
      }

      if (stream.rate_per_second > 0) {
        const streamKey = `${base}\0${stream.facility}`;
        const existingTop = topStreamMap.get(streamKey);
        const coinsPerHour = stream.rate_per_second * 3600;
        const unitsPerHour = stream.units_per_second * 3600;
        const weightSec = stageSeconds > 0 ? stageSeconds : 0;
        if (existingTop) {
          existingTop.weightedCoinsPerHour += coinsPerHour * weightSec;
          existingTop.weightSeconds += weightSec;
          existingTop.fallbackCoinsPerHour = Math.max(existingTop.fallbackCoinsPerHour, coinsPerHour);
          existingTop.weightedUnitsPerHour += unitsPerHour * weightSec;
          existingTop.fallbackUnitsPerHour = Math.max(existingTop.fallbackUnitsPerHour, unitsPerHour);
        } else {
          topStreamMap.set(streamKey, {
            itemId: base,
            facility: stream.facility,
            weightedCoinsPerHour: coinsPerHour * weightSec,
            weightSeconds: weightSec,
            fallbackCoinsPerHour: coinsPerHour,
            weightedUnitsPerHour: unitsPerHour * weightSec,
            fallbackUnitsPerHour: unitsPerHour,
          });
        }
      }
    }

    const stageWoodTargets = (plan.level_up?.requirements ?? [])
      .filter((r) => (WOOD_CHAIN as readonly string[]).includes(r.name))
      .map((r) => r.name);
    const stageStoneTargets = (plan.level_up?.requirements ?? [])
      .filter((r) => (STONE_CHAIN as readonly string[]).includes(r.name))
      .map((r) => r.name);

    for (const step of plan.coin_items) {
      if (step.status !== 'producing' || !step.item_name) continue;
      const activeEquiv = step.busy_units ?? step.facility_count;
      const physicalPlots = Math.max(step.facility_count, activeEquiv);
      const isLimitedOrReserved =
        step.busy_units != null && step.facility_count > step.busy_units + 0.05;
      const plots = isLimitedOrReserved ? step.facility_count : activeEquiv;
      const cycleTime = step.cycle_time ?? 0;
      const itemExactBase = baseItemName(step.item_name);
      const itemBase = resolveProducedItem(step.item_name);
      const def =
        embeddedByName.get(`${step.facility}\0${step.item_name}`) ??
        embeddedByName.get(`${step.facility}\0${itemExactBase}`) ??
        embeddedByName.get(`${step.facility}\0${itemBase}`) ??
        allCatalogItems.find(
          (i) => i.facility === step.facility && resolveProducedItem(i.name) === itemBase,
        );

      const byp = def?.byproduct;
      const woodPerPlot =
        byp && (byp[0] === 'Wood Blocks' || byproductResourceName('wood_blocks') === byp[0])
          ? byp[1]
          : 0;
      const sandPerPlot =
        byp && (byp[0] === 'Mineral Sand' || byproductResourceName('mineral_sand') === byp[0])
          ? byp[1]
          : 0;
      const reasonLower = (step.reason ?? '').toLowerCase();
      const mentionsLevelUp = reasonLower.includes('level-up');
      const uncoveredMatch = step.reason?.match(/grown without (.+?) at (\d+)% speed/i);
      const uncoveredNote = uncoveredMatch
        ? { env: uncoveredMatch[1], speedPct: Number(uncoveredMatch[2]) }
        : null;

      if (step.facility === 'Farmland') {
        if (isPrimaryStage) activeFarmlandPlots += plots;
        const yieldPerPlot = def?.yield_amount ?? 1;
        const cycles =
          cycleTime > 0 && stageSeconds > 0
            ? isLimitedOrReserved && physicalPlots > 0
              ? Math.max(1, Math.ceil((stageSeconds * activeEquiv) / (cycleTime * physicalPlots)))
              : Math.max(1, Math.ceil(stageSeconds / cycleTime))
            : 1;
        const totalForStage =
          isLimitedOrReserved && cycleTime > 0 && stageSeconds > 0
            ? Math.round((activeEquiv / cycleTime) * stageSeconds * yieldPerPlot)
            : Math.round(cycles * plots * yieldPerPlot);
        const totalWoodForStage =
          isLimitedOrReserved && cycleTime > 0 && stageSeconds > 0
            ? Math.round((activeEquiv / cycleTime) * stageSeconds * woodPerPlot)
            : Math.round(cycles * plots * woodPerPlot);
        const key = `${step.item_name}\0${Math.round(cycleTime)}`;
        let entry = farmMap.get(key);
        if (entry) {
          entry.maxPlots = Math.max(entry.maxPlots, plots);
          entry.totalCycles += cycles;
          entry.totalNeeded += totalForStage;
          entry.totalWood += totalWoodForStage;
          if (step.reason) entry.reasons.add(step.reason);
          if (mentionsLevelUp) entry.directForLevelUp = true;
          if (!entry.uncoveredNote && uncoveredNote) entry.uncoveredNote = uncoveredNote;
        } else {
          entry = {
            itemId: step.item_name,
            yieldPerPlot,
            woodPerPlot,
            maxPlots: plots,
            cycleTimeSeconds: cycleTime,
            totalCycles: cycles,
            totalNeeded: totalForStage,
            totalWood: totalWoodForStage,
            reasons: new Set(step.reason ? [step.reason] : []),
            woodTargets: new Set(),
            stoneTargets: new Set(),
            downstream: new Map(),
            directForLevelUp: mentionsLevelUp,
            uncoveredNote,
          };
          farmMap.set(key, entry);
        }
        if (woodPerPlot > 0) {
          for (const wt of stageWoodTargets) entry.woodTargets.add(wt);
        }
        mergeDownstream(entry.downstream, itemBase, consumersOfInput, streamByItem, stageSeconds);
      } else if (step.facility === 'Woodland') {
        if (isPrimaryStage) activeWoodlandPlots += plots;
        const mainYieldPerPlot = def?.yield_amount ?? 0;
        const cycles =
          cycleTime > 0 && stageSeconds > 0
            ? isLimitedOrReserved && physicalPlots > 0
              ? Math.max(1, Math.ceil((stageSeconds * activeEquiv) / (cycleTime * physicalPlots)))
              : Math.max(1, Math.ceil(stageSeconds / cycleTime))
            : 1;
        const totalWoodForStage =
          isLimitedOrReserved && cycleTime > 0 && stageSeconds > 0
            ? Math.round((activeEquiv / cycleTime) * stageSeconds * woodPerPlot)
            : Math.round(cycles * plots * woodPerPlot);
        const mainYieldForStage =
          isLimitedOrReserved && cycleTime > 0 && stageSeconds > 0
            ? Math.round((activeEquiv / cycleTime) * stageSeconds * mainYieldPerPlot)
            : Math.round(cycles * plots * mainYieldPerPlot);
        const key = `${step.item_name}\0${Math.round(cycleTime)}`;
        let entry = woodMap.get(key);
        if (entry) {
          entry.maxPlots = Math.max(entry.maxPlots, plots);
          entry.totalCycles += cycles;
          entry.totalWood += totalWoodForStage;
          entry.mainYieldTotal += mainYieldForStage;
          if (step.reason) entry.reasons.add(step.reason);
          if (mentionsLevelUp) entry.directForLevelUp = true;
          if (!entry.uncoveredNote && uncoveredNote) entry.uncoveredNote = uncoveredNote;
        } else {
          entry = {
            itemId: step.item_name,
            woodPerPlot,
            mainYieldPerPlot,
            maxPlots: plots,
            cycleTimeSeconds: cycleTime,
            totalCycles: cycles,
            totalWood: totalWoodForStage,
            mainYieldTotal: mainYieldForStage,
            reasons: new Set(step.reason ? [step.reason] : []),
            woodTargets: new Set(),
            stoneTargets: new Set(),
            downstream: new Map(),
            directForLevelUp: mentionsLevelUp,
            uncoveredNote,
          };
          woodMap.set(key, entry);
        }
        if (woodPerPlot > 0) {
          for (const wt of stageWoodTargets) entry.woodTargets.add(wt);
        }
        mergeDownstream(entry.downstream, itemBase, consumersOfInput, streamByItem, stageSeconds);
      } else if (step.facility === 'Mine') {
        if (isPrimaryStage) activeMinePlots += plots;
        const mainYieldPerPlot = def?.yield_amount ?? 0;
        const sandPerCycle = plots * sandPerPlot;
        const cycles =
          cycleTime > 0 && stageSeconds > 0
            ? Math.max(1, Math.ceil(stageSeconds / cycleTime))
            : 1;
        const totalSandForStage = Math.round(cycles * sandPerCycle);
        const mainYieldForStage = Math.round(cycles * plots * mainYieldPerPlot);
        const key = `${step.item_name}\0${Math.round(cycleTime)}`;
        let entry = mineMap.get(key);
        if (entry) {
          entry.maxPlots = Math.max(entry.maxPlots, plots);
          entry.totalCycles += cycles;
          entry.totalSand += totalSandForStage;
          entry.mainYieldTotal += mainYieldForStage;
          if (step.reason) entry.reasons.add(step.reason);
          if (mentionsLevelUp) entry.directForLevelUp = true;
          if (!entry.uncoveredNote && uncoveredNote) entry.uncoveredNote = uncoveredNote;
        } else {
          entry = {
            itemId: step.item_name,
            sandPerPlot,
            mainYieldPerPlot,
            maxPlots: plots,
            cycleTimeSeconds: cycleTime,
            totalCycles: cycles,
            totalSand: totalSandForStage,
            mainYieldTotal: mainYieldForStage,
            reasons: new Set(step.reason ? [step.reason] : []),
            woodTargets: new Set(),
            stoneTargets: new Set(),
            downstream: new Map(),
            directForLevelUp: mentionsLevelUp,
            uncoveredNote,
          };
          mineMap.set(key, entry);
        }
        if (sandPerPlot > 0) {
          for (const st of stageStoneTargets) entry.stoneTargets.add(st);
        }
        mergeDownstream(entry.downstream, itemBase, consumersOfInput, streamByItem, stageSeconds);
      }
    }
  }

  // Fallback check if lastStage active plots is requested instead of first stage
  void lastStage;
  void farmlandCountAtStart;
  void woodlandCountAtStart;
  void mineCountAtStart;

  const farmlandRows: EvolutionFarmlandRow[] = [...farmMap.values()]
    .map((r) => ({
      itemId: r.itemId,
      plots: r.maxPlots,
      yieldPerPlot: r.yieldPerPlot,
      qtyPerCycle: Math.round(r.maxPlots * r.yieldPerPlot),
      cycleTimeSeconds: r.cycleTimeSeconds,
      cycles: r.totalCycles,
      totalNeeded: r.totalNeeded,
      reason: [...r.reasons].join('; '),
      explanation: finalizeExplanation(r, Math.round(r.maxPlots * r.woodPerPlot), r.totalWood),
    }))
    .sort((a, b) => b.totalNeeded - a.totalNeeded);

  const woodlandRows: EvolutionWoodlandRow[] = [...woodMap.values()]
    .map((r) => {
      const woodPerCycle = Math.round(r.maxPlots * r.woodPerPlot);
      return {
        itemId: r.itemId,
        plots: r.maxPlots,
        woodPerPlot: r.woodPerPlot,
        woodPerCycle,
        mainYieldPerCycle: Math.round(r.maxPlots * r.mainYieldPerPlot),
        cycleTimeSeconds: r.cycleTimeSeconds,
        cycles: r.totalCycles,
        totalWood: r.totalWood,
        mainYieldTotal: r.mainYieldTotal,
        reason: [...r.reasons].join('; '),
        explanation: finalizeExplanation(r, woodPerCycle, r.totalWood),
      };
    })
    .sort((a, b) =>
      explicitHorizon
        ? b.mainYieldTotal - a.mainYieldTotal || b.totalWood - a.totalWood
        : b.totalWood - a.totalWood || b.mainYieldTotal - a.mainYieldTotal,
    );

  const mineRows: EvolutionMineRow[] = [...mineMap.values()]
    .map((r) => {
      const sandPerCycle = Math.round(r.maxPlots * r.sandPerPlot);
      return {
        itemId: r.itemId,
        plots: r.maxPlots,
        sandPerPlot: r.sandPerPlot,
        sandPerCycle,
        mainYieldPerCycle: Math.round(r.maxPlots * r.mainYieldPerPlot),
        cycleTimeSeconds: r.cycleTimeSeconds,
        cycles: r.totalCycles,
        totalSand: r.totalSand,
        mainYieldTotal: r.mainYieldTotal,
        reason: [...r.reasons].join('; '),
        explanation: finalizeExplanation(r, 0, 0, sandPerCycle, r.totalSand),
      };
    })
    .sort((a, b) =>
      explicitHorizon
        ? b.mainYieldTotal - a.mainYieldTotal || b.totalSand - a.totalSand
        : b.totalSand - a.totalSand || b.mainYieldTotal - a.mainYieldTotal,
    );

  const totalCycles =
    farmlandRows.reduce((s, r) => s + r.cycles, 0) +
    woodlandRows.reduce((s, r) => s + r.cycles, 0) +
    mineRows.reduce((s, r) => s + r.cycles, 0);

  const totalCoinsPerSecond =
    weightedRateDenom > 0
      ? weightedRateNum / weightedRateDenom
      : stages.length > 0
        ? fallbackRateSum / stages.length
        : 0;
  const totalCoinsPerHour = totalCoinsPerSecond * 3600;
  const effectiveGenerated =
    totalCoinsGenerated > 0
      ? totalCoinsGenerated
      : totalSeconds > 0
        ? totalCoinsPerSecond * totalSeconds
        : 0;

  const rawTopStreams = [...topStreamMap.values()]
    .map((s) => {
      const coinsPerHour =
        s.weightSeconds > 0 ? s.weightedCoinsPerHour / s.weightSeconds : s.fallbackCoinsPerHour;
      const unitsPerHour =
        s.weightSeconds > 0 ? s.weightedUnitsPerHour / s.weightSeconds : s.fallbackUnitsPerHour;
      return {
        itemId: s.itemId,
        facility: s.facility,
        coinsPerHour,
        unitsPerHour,
      };
    })
    .sort((a, b) => b.coinsPerHour - a.coinsPerHour);
  const topStreamDenominator =
    totalCoinsPerHour > 0
      ? totalCoinsPerHour
      : rawTopStreams.reduce((sum, s) => sum + s.coinsPerHour, 0);
  const topStreams: EvolutionTopProfitStream[] = rawTopStreams.map((s) => ({
    ...s,
    sharePct: topStreamDenominator > 0 ? (s.coinsPerHour / topStreamDenominator) * 100 : 0,
  }));

  return {
    totalSeconds,
    totalCycles,
    uniqueCrops: new Set(farmlandRows.map((r) => r.itemId)).size,
    uniqueTrees: new Set(woodlandRows.map((r) => r.itemId)).size,
    uniqueOres: new Set(mineRows.map((r) => r.itemId)).size,
    farmlandRows,
    woodlandRows,
    mineRows,
    activeFarmlandPlots,
    activeWoodlandPlots,
    activeMinePlots,
    totalCoinsPerSecond,
    totalCoinsPerHour,
    totalCoinsGenerated: effectiveGenerated,
    topStreams,
    provenOptimal,
    usedFallbackOrLimit,
    unreachableLevels,
    stageCount: stages.length,
  };
}
