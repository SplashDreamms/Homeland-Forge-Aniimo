import type { CatalogAdaptResult } from './catalogAdapter';
import { DEFAULT_EVENT_DAILY_BUDGET, EVENT_MIN_HOME_LEVEL } from './eventCatalog';
import { getEmbeddedAniimoRequirements } from './csvLoader';
import {
  buildEvolutionStageInput,
  clampEvolutionLevels,
  type EvolutionStageResult,
} from './evolutionPlanner';
import {
  FACILITIES,
  LEVEL_UP_COSTS,
  MAX_HOME_LEVEL,
  OPTIONAL_LIGHTNING_FACILITIES,
  OPTIONAL_LIGHTNING_RECIPES_BY_FACILITY,
  OPTIONAL_LIGHTNING_RECIPE_IDS,
  personalityLetter,
  simpleSetup,
  type FacilityConfigDef,
  type FacilityTierConfig,
} from './facilityConfig';
import {
  AniimoLevels,
  AniimoRequirements,
  FacilityCounts,
  MAX_ANIIMO_LEVEL,
  ModuleLevels,
  PERSONALITY_BONUS,
  UNCOVERED_SUFFIX,
  Worker,
  baseItemName,
  canonicalBaseItemName,
  defaultLevelFor,
  hasPersonalityBonus,
  noPersonalityEfficiency,
  workEfficiency,
  type ProductionItem,
} from './models';
import { calculateEfficiencies } from './optimizer';
import {
  ANIIPOD_CRAFT_OPTIONS,
  GROWTH_FRUIT_CRAFT_OPTIONS,
  resolveHomeCraftForLevel,
  type HomeCraftPrefs,
} from './plannerCache';
import type {
  JsEnvironmentAssignment,
  JsPlanInput,
  JsSeasonCropLimits,
} from './preparedInput';
import type { ObjectiveId } from '../i18n/translations';

export type MachinePlanViewMode = 'optimized' | 'by_version';

export interface MachineCustomOverride {
  count: number;
  level: number;
}

export type MachineOverrideMap = Record<string, MachineCustomOverride>;

export interface MachinePlanRow {
  rowKey: string;
  itemId: string;
  facility: string;
  machineVersion: number;
  machineVersionRoman: string;
  unitsActive: number;
  unitsOwned: number;
  busyUnits: number;
  cycleTimeSeconds: number;
  yieldAmount: number;
  unitsPerHour: number;
  materials: Array<{ itemId: string; quantity: number }>;
  // Generic Aniimo operator requirement (never specific Aniimo character)
  aniimoAbility: string;
  aniimoMinLevel: number;
  aniimoRecommendedLevel: number;
  hasPersonalityBonus: boolean;
  personalityName: string | null;
  personalityLetter: string | null;
  personalityApplied: boolean;
  // Economics & efficiency
  sellCurrency: string;
  sellValue: number;
  grossCoinsPerHour: number | null;
  seedInputCostPerHour: number | null;
  profitPerHour: number | null;
  sharePct: number | null;
  profitUntilGoal: number | null;
  unitsUntilGoal: number;
  efficiencyPct: number;
  speedMultiplier: number;
  // Context & transparency
  profitKind: 'direct_coin' | 'intermediate' | 'evolution' | 'aniimo_exp' | 'aniipod';
  reason: string;
  isUnverified: boolean;
  isInactive?: boolean;
}

export type ClimateBuildingName = 'Heat Furnace' | 'Cooling Unit' | 'Sunlamp';

export const CLIMATE_BUILDING_ABILITY_MAP: ReadonlyArray<{
  building: ClimateBuildingName;
  ability: 'Fire' | 'Ice' | 'Light';
}> = [
  { building: 'Heat Furnace', ability: 'Fire' },
  { building: 'Cooling Unit', ability: 'Ice' },
  { building: 'Sunlamp', ability: 'Light' },
];

export function countClimateBuildingsInPlan(
  assignments: readonly JsEnvironmentAssignment[] | undefined | null,
): Record<ClimateBuildingName, number> {
  const counts: Record<ClimateBuildingName, number> = {
    'Heat Furnace': 0,
    'Cooling Unit': 0,
    Sunlamp: 0,
  };
  if (!assignments || assignments.length === 0) return counts;

  const addBuilding = (name: string, n: number) => {
    if (name === 'Heat Furnace' || name === 'Cooling Unit' || name === 'Sunlamp') {
      counts[name] += n;
    }
  };

  // Deduplicate paired zone slices (zone 0/1/2) into physical pairs matching synergyMap.ts
  const pairBlocks = new Map<string, { building: string; partner: string; zones: Set<number> }>();
  let idx = 0;

  for (const a of assignments) {
    const unitCount = Math.max(a.layouts?.length ?? 0, a.units ?? 0);
    if (unitCount <= 0) continue;

    if (!a.partner) {
      addBuilding(a.building, unitCount);
      continue;
    }

    const [partnerBld, dx, dy] = a.partner;
    const zone = a.zone ?? 0;
    const prefix = `${a.building}|${partnerBld},${dx},${dy}|`;
    for (let u = 0; u < unitCount; u++) {
      const matchKey = [...pairBlocks.keys()].find(
        (k) => k.startsWith(prefix) && !pairBlocks.get(k)!.zones.has(zone),
      );
      if (matchKey) {
        pairBlocks.get(matchKey)!.zones.add(zone);
      } else {
        const newKey = `${prefix}${idx++}`;
        pairBlocks.set(newKey, {
          building: a.building,
          partner: partnerBld,
          zones: new Set([zone]),
        });
      }
    }
  }

  for (const block of pairBlocks.values()) {
    addBuilding(block.building, 1);
    addBuilding(block.partner, 1);
  }

  return counts;
}

export interface MachinePlanSummary {
  rows: MachinePlanRow[];
  activeMachineUnits: number;
  totalOwnedMachineUnits: number;
  activeMachineTypes: number;
  totalUnlockedMachineTypes: number;
  plannedProductsCount: number;
  totalUnitsPerHour: number;
  totalProfitPerHour: number;
  averageEfficiencyPct: number;
  horizonHours: number;
  totalSeconds: number;
  provenOptimal: boolean;
  usedFallbackOrLimit: boolean;
  climateBuildings: Record<ClimateBuildingName, number>;
}

const ROMAN_NUMERALS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'] as const;

export function toRomanVersion(version: number): string {
  const v = Math.max(1, Math.round(version));
  return ROMAN_NUMERALS[v] || String(v);
}

export const WORKER_MACHINES: FacilityConfigDef[] = FACILITIES.filter((f) => f.hasWorker);

export const WORKER_MACHINE_NAMES = new Set(WORKER_MACHINES.map((f) => f.name));

export function getMaxFacilityVersion(facilityName: string): number {
  const def = FACILITIES.find((f) => f.name === facilityName);
  if (!def) return 1;
  if (def.hasLevels === false) return 1;
  const keys = Object.keys(def.unlocks || {}).map(Number).filter(Number.isFinite);
  return keys.length > 0 ? Math.max(...keys) : 1;
}

export function getEnabledOptionalLightningFacilities(
  overrides?: MachineOverrideMap,
  includeAll = false,
  homeCraftPrefs?: HomeCraftPrefs | null,
  atLevel = MAX_HOME_LEVEL,
  forcedItemIds?: string[] | null,
): Set<string> {
  const homeCraftRes = homeCraftPrefs ? resolveHomeCraftForLevel(homeCraftPrefs, atLevel) : null;
  const forcedSet = new Set((forcedItemIds ?? []).map((id) => id.trim()).filter(Boolean));
  const forcedAniipod =
    forcedSet.has('aniipod') || forcedSet.has('aniipod_pro') || forcedSet.has('aniipod_mega');
  const forcedGrowthFruit =
    forcedSet.has('growth_bud') || forcedSet.has('growth_flower') || forcedSet.has('growth_fruit');
  const enabled = new Set<string>();
  for (const name of OPTIONAL_LIGHTNING_FACILITIES) {
    const ov = overrides?.[name];
    if (ov !== undefined) {
      if (ov.count > 0) enabled.add(name);
    } else if (
      includeAll ||
      (name === 'Aniipod Maker' && (Boolean(homeCraftRes?.enableAniipodMaker) || forcedAniipod)) ||
      (name === 'Dance Pad Polisher' &&
        (Boolean(homeCraftRes?.enableDancePadPolisher) || forcedGrowthFruit))
    ) {
      enabled.add(name);
    }
  }
  return enabled;
}

export function getExcludedOptionalLightningRecipeIds(
  overrides?: MachineOverrideMap,
  includeAll = false,
  homeCraftPrefs?: HomeCraftPrefs | null,
  atLevel = MAX_HOME_LEVEL,
  forcedItemIds?: string[] | null,
): string[] {
  const forcedSet = new Set((forcedItemIds ?? []).map((id) => id.trim()).filter(Boolean));
  const enabled = getEnabledOptionalLightningFacilities(
    overrides,
    includeAll,
    homeCraftPrefs,
    atLevel,
    forcedItemIds,
  );
  const homeCraftRes = homeCraftPrefs ? resolveHomeCraftForLevel(homeCraftPrefs, atLevel) : null;
  const excluded: string[] = [];
  for (const [fac, items] of Object.entries(OPTIONAL_LIGHTNING_RECIPES_BY_FACILITY)) {
    if (!enabled.has(fac)) {
      excluded.push(...items);
    } else if (!includeAll && homeCraftRes) {
      if (fac === 'Aniipod Maker' && homeCraftRes.enableAniipodMaker) {
        for (const opt of ANIIPOD_CRAFT_OPTIONS) {
          if (!homeCraftRes.enabledAniipods.includes(opt.id) && !forcedSet.has(opt.id)) {
            excluded.push(opt.id);
          }
        }
      } else if (fac === 'Dance Pad Polisher' && homeCraftRes.enableDancePadPolisher) {
        for (const opt of GROWTH_FRUIT_CRAFT_OPTIONS) {
          if (!homeCraftRes.enabledGrowthFruits.includes(opt.id) && !forcedSet.has(opt.id)) {
            excluded.push(opt.id);
          }
        }
      }
    }
  }
  return forcedSet.size > 0 ? excluded.filter((id) => !forcedSet.has(id)) : excluded;
}

export function buildCustomSetupForLevel(
  atLevel: number,
  overrides: MachineOverrideMap,
  includeLightningMachines = false,
  homeCraftPrefs?: HomeCraftPrefs | null,
  forcedItemIds?: string[] | null,
): {
  facilities: Record<string, FacilityTierConfig[]>;
  modules: Record<string, number>;
} {
  const base = simpleSetup(Math.max(1, Math.min(MAX_HOME_LEVEL, atLevel)));
  const enabledOptional = getEnabledOptionalLightningFacilities(
    overrides,
    includeLightningMachines,
    homeCraftPrefs,
    atLevel,
    forcedItemIds,
  );
  const facilities: Record<string, FacilityTierConfig[]> = {};

  for (const f of FACILITIES) {
    const ov = overrides[f.name];
    if (ov) {
      facilities[f.name] = [
        {
          count: Math.max(0, Math.round(ov.count)),
          level: Math.max(1, Math.min(getMaxFacilityVersion(f.name), Math.round(ov.level))),
        },
      ];
    } else if (OPTIONAL_LIGHTNING_FACILITIES.has(f.name) && !enabledOptional.has(f.name)) {
      const tiers = base.facilities[f.name] ?? [{ count: 0, level: 1 }];
      const maxLevel = Math.max(1, ...tiers.map((t) => t.level ?? 1));
      facilities[f.name] = [{ count: 0, level: maxLevel }];
    } else {
      facilities[f.name] = (base.facilities[f.name] ?? [{ count: 0, level: 1 }]).map((t) => ({
        ...t,
      }));
    }
  }

  return { facilities, modules: base.modules };
}

export function buildMachineStagePlanInput(params: {
  atLevel: number;
  targetNextLevel: number;
  objective?: ObjectiveId;
  stock?: Array<[string, number]>;
  maxAniimoLevel: number;
  includePersonalityBonus: boolean;
  overrides?: MachineOverrideMap;
  seasonEnabled?: boolean;
  seasonCurrencyPerDay?: number | null;
  seasonPlotLimits?: JsSeasonCropLimits | null;
  exclude?: string[];
  skipLayouts?: boolean;
  includeLightningMachines?: boolean;
  homeCraftPrefs?: HomeCraftPrefs | null;
  forcedItemIds?: string[] | null;
}): JsPlanInput | null {
  const {
    atLevel,
    targetNextLevel,
    objective = 'upgrade_motorhome',
    stock = [],
    maxAniimoLevel,
    includePersonalityBonus,
    overrides = {},
    seasonEnabled = false,
    seasonCurrencyPerDay = DEFAULT_EVENT_DAILY_BUDGET,
    seasonPlotLimits = null,
    exclude = [],
    skipLayouts = true,
    includeLightningMachines = false,
    homeCraftPrefs = null,
    forcedItemIds = [],
  } = params;

  const isProfitMode = objective === 'accumulate_money';

  const normalizedForcedIds = [
    ...new Set((forcedItemIds ?? []).map((id) => id.trim()).filter(Boolean)),
  ];
  const forcedSet = new Set(normalizedForcedIds);

  const enabledOptional = getEnabledOptionalLightningFacilities(
    overrides,
    includeLightningMachines,
    homeCraftPrefs,
    atLevel,
    normalizedForcedIds,
  );
  const rawExclude = [
    ...new Set([
      ...exclude,
      ...getExcludedOptionalLightningRecipeIds(
        overrides,
        includeLightningMachines,
        homeCraftPrefs,
        atLevel,
        normalizedForcedIds,
      ),
    ]),
  ];
  const effectiveExclude =
    forcedSet.size > 0 ? rawExclude.filter((id) => !forcedSet.has(id)) : rawExclude;

  const homeCraftRes = homeCraftPrefs ? resolveHomeCraftForLevel(homeCraftPrefs, atLevel) : null;
  const activeCraftGroups: string[][] = [];
  if (homeCraftRes) {
    if (enabledOptional.has('Aniipod Maker') && homeCraftRes.enabledAniipods.length > 0) {
      activeCraftGroups.push(homeCraftRes.enabledAniipods);
    }
    if (enabledOptional.has('Dance Pad Polisher') && homeCraftRes.enabledGrowthFruits.length > 0) {
      activeCraftGroups.push(homeCraftRes.enabledGrowthFruits);
    }
  }

  const stageBase = buildEvolutionStageInput({
    atLevel,
    targetNextLevel,
    objective,
    stock: isProfitMode ? [] : stock,
    seasonEnabled,
    seasonCurrencyPerDay,
    seasonPlotLimits,
    exclude: effectiveExclude,
    skipLayouts,
    includeLightningMachines: enabledOptional.size > 0,
    forcedItemIds: normalizedForcedIds,
  });
  if (!stageBase) return null;

  const setup = buildCustomSetupForLevel(
    atLevel,
    overrides,
    includeLightningMachines,
    homeCraftPrefs,
    normalizedForcedIds,
  );

  const clampedMaxAniimo = Math.max(1, Math.min(MAX_ANIIMO_LEVEL, Math.round(maxAniimoLevel)));
  const aniimoLevels: Record<string, number> = {};
  const workers: Record<string, { suitability: number; personality_bonus: boolean }> = {};

  const abilitySet = new Set<string>();
  for (const f of FACILITIES) {
    if (!f.ability) continue;
    if (OPTIONAL_LIGHTNING_FACILITIES.has(f.name) && !enabledOptional.has(f.name)) {
      continue;
    }
    abilitySet.add(f.ability);
  }
  for (const ability of abilitySet) {
    aniimoLevels[ability] = Math.min(clampedMaxAniimo, defaultLevelFor(ability));
  }

  if (!includePersonalityBonus) {
    // Use per-facility worker profile without personality bonus when user disables personality bonus
    for (const f of WORKER_MACHINES) {
      if (OPTIONAL_LIGHTNING_FACILITIES.has(f.name) && !enabledOptional.has(f.name)) {
        continue;
      }
      const ability = f.ability ?? '';
      const lvl = aniimoLevels[ability] ?? clampedMaxAniimo;
      workers[f.name] = { suitability: lvl, personality_bonus: false };
    }
  }

  const costDef = isProfitMode ? undefined : LEVEL_UP_COSTS[targetNextLevel];
  const cost: Array<[string, number]> = isProfitMode
    ? []
    : costDef
      ? [['coins', costDef.coins], ...costDef.items]
      : stageBase.planInput.level_up?.cost ?? [];

  const effectiveSeasonEnabled = Boolean(seasonEnabled) && atLevel >= EVENT_MIN_HOME_LEVEL;

  return {
    ...stageBase.planInput,
    facilities: setup.facilities,
    modules: setup.modules,
    aniimo: includePersonalityBonus ? 'best' : 'custom',
    aniimo_levels: aniimoLevels,
    workers: includePersonalityBonus ? undefined : workers,
    prioritize_byproducts: !isProfitMode,
    activate_all_machines: !isProfitMode,
    allocate_idle_refiners: isProfitMode,
    level_up: isProfitMode ? null : { cost, stock },
    ...(normalizedForcedIds.length > 0 ? { required_items: normalizedForcedIds } : {}),
    season: effectiveSeasonEnabled,
    season_currency_per_day: effectiveSeasonEnabled
      ? (seasonCurrencyPerDay ?? DEFAULT_EVENT_DAILY_BUDGET)
      : null,
    season_crop_limits: effectiveSeasonEnabled ? seasonPlotLimits : null,
    exclude: effectiveExclude,
    ...(activeCraftGroups.length > 0 ? { craft_groups: activeCraftGroups } : {}),
  };
}

export function computeOperatorProfile(params: {
  item: ProductionItem;
  facility: string;
  maxAniimoLevel: number;
  includePersonalityBonus: boolean;
  requirements?: AniimoRequirements;
}): {
  ability: string;
  minLevel: number;
  recommendedLevel: number;
  hasPersonality: boolean;
  personalityName: string | null;
  personalityLetter: string | null;
  personalityApplied: boolean;
  speedMultiplier: number;
  efficiencyPct: number;
} {
  const {
    item,
    facility,
    maxAniimoLevel,
    includePersonalityBonus,
    requirements = getEmbeddedAniimoRequirements(),
  } = params;

  const baseName = baseItemName(item.name);
  const req = requirements.get(baseName) ?? requirements.get(item.name);
  const facDef = FACILITIES.find((f) => f.name === facility);

  const ability = req?.[0] ?? facDef?.ability ?? 'Artisanship';
  const minLevel = Math.max(1, req?.[1] ?? 1);
  const cap = Math.min(Math.max(1, Math.round(maxAniimoLevel)), defaultLevelFor(ability));
  const recommendedLevel = Math.max(minLevel, cap);

  const supportsPersonality = hasPersonalityBonus(facility) && Boolean(facDef?.personality);
  const personalityName = supportsPersonality ? facDef?.personality ?? null : null;
  const pLetter = personalityName ? personalityLetter(personalityName) : null;
  const personalityApplied = supportsPersonality && includePersonalityBonus;

  const isGathering = !item.raw_materials || item.raw_materials.length === 0;
  let speedMultiplier = 1.0;

  if (!hasPersonalityBonus(facility)) {
    speedMultiplier = noPersonalityEfficiency(recommendedLevel, minLevel);
  } else {
    const baseEff = workEfficiency(recommendedLevel, minLevel, isGathering);
    speedMultiplier = baseEff * (personalityApplied ? PERSONALITY_BONUS : 1.0);
  }

  const efficiencyPct = Math.max(0, (speedMultiplier - 1.0) * 100);

  return {
    ability,
    minLevel,
    recommendedLevel,
    hasPersonality: supportsPersonality,
    personalityName,
    personalityLetter: pLetter,
    personalityApplied,
    speedMultiplier,
    efficiencyPct,
  };
}

function classifyNonCoinProfitKind(
  item: ProductionItem,
  reason: string,
): MachinePlanRow['profitKind'] {
  if (item.sell_currency === 'aniimo_exp') return 'aniimo_exp';
  if (item.sell_currency === 'aniipods') return 'aniipod';
  if (
    item.facility === 'Woodworking Bench' ||
    item.facility === 'Chimney Kiln' ||
    reason.toLowerCase().includes('level-up')
  ) {
    return 'evolution';
  }
  return 'intermediate';
}

export function summarizeMachinePlan(params: {
  stages: EvolutionStageResult[];
  catalog: CatalogAdaptResult;
  currentLevel: number;
  desiredLevel: number;
  objective?: ObjectiveId;
  horizonSeconds?: number;
  maxAniimoLevel: number;
  includePersonalityBonus: boolean;
  overrides?: MachineOverrideMap;
  homeCraftPrefs?: HomeCraftPrefs | null;
  forcedItemIds?: string[] | null;
}): MachinePlanSummary {
  const {
    stages,
    catalog,
    currentLevel,
    desiredLevel,
    objective = 'upgrade_motorhome',
    horizonSeconds: horizonSecondsParam,
    maxAniimoLevel,
    includePersonalityBonus,
    overrides = {},
    homeCraftPrefs = null,
    forcedItemIds = null,
  } = params;

  const isProfitMode = objective === 'accumulate_money';
  const { fromLevel } = clampEvolutionLevels(currentLevel, desiredLevel, objective);
  const explicitHorizon =
    horizonSecondsParam != null && Number.isFinite(horizonSecondsParam) && horizonSecondsParam > 0
      ? horizonSecondsParam
      : null;
  const enabledOptional = getEnabledOptionalLightningFacilities(
    overrides,
    false,
    homeCraftPrefs,
    fromLevel,
    forcedItemIds,
  );
  const excludedOptionalRecipes = new Set<string>(
    getExcludedOptionalLightningRecipeIds(
      overrides,
      false,
      homeCraftPrefs,
      fromLevel,
      forcedItemIds,
    ),
  );
  const allItems = [...catalog.baseItems, ...catalog.seasonItems].filter(
    (it) => !it.name.endsWith(UNCOVERED_SUFFIX),
  );
  const requirements = getEmbeddedAniimoRequirements();
  const unverifiedSet = new Set(catalog.unverifiedList.map(([n, f]) => `${f}\0${n}`));

  const itemByFacAndName = new Map<string, ProductionItem>();
  for (const it of allItems) {
    itemByFacAndName.set(`${it.facility}\0${it.name}`, it);
    const b = baseItemName(it.name);
    if (!itemByFacAndName.has(`${it.facility}\0${b}`)) {
      itemByFacAndName.set(`${it.facility}\0${b}`, it);
    }
  }

  let totalSeconds = 0;
  let provenOptimal = stages.length > 0;
  let usedFallbackOrLimit = false;

  interface RowAgg {
    item: ProductionItem;
    facility: string;
    machineVersion: number;
    maxUnitsActive: number;
    maxBusyUnits: number;
    weightedBusyUnits: number;
    weightedCycleSum: number;
    totalUnitsProduced: number;
    totalProfit: number;
    totalGrossCoins: number;
    hasCoinStream: boolean;
    activeSeconds: number;
    reasons: Set<string>;
  }

  const rowMap = new Map<string, RowAgg>();

  for (const stage of stages) {
    const { plan } = stage;
    if (plan.proven_optimal === false) provenOptimal = false;
    if (plan.solver_mode && plan.solver_mode !== 'exact_proven') usedFallbackOrLimit = true;

    const fallbackStageSec = explicitHorizon ?? 3600;
    const explicitStageSec = explicitHorizon ?? plan.level_up?.seconds;
    const stageSeconds = Math.max(1, explicitStageSec ?? fallbackStageSec);
    totalSeconds += explicitStageSec ?? (isProfitMode ? fallbackStageSec : 0);

    // Index sold income streams for this stage
    const streamByFacItem = new Map<
      string,
      { ratePerSecond: number; unitsPerSecond: number; sellValue: number }
    >();
    for (const s of plan.income_streams) {
      const k = `${s.facility}\0${baseItemName(s.item_name)}`;
      const prev = streamByFacItem.get(k);
      if (prev) {
        prev.ratePerSecond += s.rate_per_second;
        prev.unitsPerSecond += s.units_per_second;
      } else {
        streamByFacItem.set(k, {
          ratePerSecond: s.rate_per_second,
          unitsPerSecond: s.units_per_second,
          sellValue: s.sell_value,
        });
      }
    }

    for (const step of plan.coin_items) {
      if (step.status !== 'producing' || !step.item_name) continue;
      if (!WORKER_MACHINE_NAMES.has(step.facility)) continue;
      if (OPTIONAL_LIGHTNING_FACILITIES.has(step.facility) && !enabledOptional.has(step.facility)) {
        continue;
      }

      const baseId = baseItemName(step.item_name);
      if (excludedOptionalRecipes.has(baseId)) continue;
      const itemDef =
        itemByFacAndName.get(`${step.facility}\0${step.item_name}`) ??
        itemByFacAndName.get(`${step.facility}\0${baseId}`);
      if (!itemDef) continue;

      const machineVersion = Math.max(1, itemDef.facility_level || 1);
      const cycleTime = step.cycle_time ?? itemDef.production_time ?? 1;
      const busyUnits = Math.max(0, step.busy_units ?? step.facility_count ?? 1);
      const batchesPerSecond = cycleTime > 0 ? busyUnits / cycleTime : 0;
      const unitsPerSecond = batchesPerSecond * (itemDef.yield_amount || 1);

      const stream = streamByFacItem.get(`${step.facility}\0${baseId}`);
      const stageProfit = stream ? Math.max(0, stream.ratePerSecond * stageSeconds) : 0;
      const stageGross = stream
        ? Math.max(0, stream.unitsPerSecond * stream.sellValue * stageSeconds)
        : 0;

      const key = `${step.facility}\0${machineVersion}\0${baseId}`;
      const existing = rowMap.get(key);
      if (existing) {
        existing.maxUnitsActive = Math.max(existing.maxUnitsActive, step.facility_count);
        existing.maxBusyUnits = Math.max(existing.maxBusyUnits, busyUnits);
        existing.weightedBusyUnits += busyUnits * stageSeconds;
        existing.weightedCycleSum += cycleTime * stageSeconds;
        existing.totalUnitsProduced += unitsPerSecond * stageSeconds;
        existing.totalProfit += stageProfit;
        existing.totalGrossCoins += stageGross;
        if (stream) existing.hasCoinStream = true;
        existing.activeSeconds += stageSeconds;
        if (step.reason) existing.reasons.add(step.reason);
      } else {
        rowMap.set(key, {
          item: itemDef,
          facility: step.facility,
          machineVersion,
          maxUnitsActive: step.facility_count,
          maxBusyUnits: busyUnits,
          weightedBusyUnits: busyUnits * stageSeconds,
          weightedCycleSum: cycleTime * stageSeconds,
          totalUnitsProduced: unitsPerSecond * stageSeconds,
          totalProfit: stageProfit,
          totalGrossCoins: stageGross,
          hasCoinStream: Boolean(stream),
          activeSeconds: stageSeconds,
          reasons: new Set(step.reason ? [step.reason] : []),
        });
      }
    }
  }

  const horizonSeconds = totalSeconds > 0 ? totalSeconds : (explicitHorizon ?? 3600);
  const setupAtStart = buildCustomSetupForLevel(
    fromLevel,
    overrides,
    false,
    homeCraftPrefs,
    forcedItemIds,
  );
  const setupAtGoal = buildCustomSetupForLevel(
    isProfitMode ? fromLevel : desiredLevel,
    overrides,
    false,
    homeCraftPrefs,
    forcedItemIds,
  );

  const rawRows: MachinePlanRow[] = [];
  let totalProfitPerHour = 0;

  for (const agg of rowMap.values()) {
    const avgCycle =
      agg.activeSeconds > 0 ? agg.weightedCycleSum / agg.activeSeconds : agg.item.production_time;
    const avgBusy =
      agg.activeSeconds > 0 ? agg.weightedBusyUnits / agg.activeSeconds : agg.maxBusyUnits;
    const unitsPerHour =
      totalSeconds > 0
        ? (agg.totalUnitsProduced / horizonSeconds) * 3600
        : avgCycle > 0
          ? (avgBusy / avgCycle) * (agg.item.yield_amount || 1) * 3600
          : 0;

    const profitPerHour = agg.hasCoinStream ? (agg.totalProfit / horizonSeconds) * 3600 : null;
    const grossCoinsPerHour = agg.hasCoinStream
      ? (agg.totalGrossCoins / horizonSeconds) * 3600
      : null;
    const seedInputCostPerHour =
      grossCoinsPerHour !== null && profitPerHour !== null
        ? Math.max(0, grossCoinsPerHour - profitPerHour)
        : null;

    if (profitPerHour !== null) {
      totalProfitPerHour += profitPerHour;
    }

    const op = computeOperatorProfile({
      item: agg.item,
      facility: agg.facility,
      maxAniimoLevel,
      includePersonalityBonus,
      requirements,
    });

    const unitsOwned = (setupAtGoal.facilities[agg.facility] ?? []).reduce(
      (s, t) => s + (t.count ?? 0),
      0,
    );
    const reasonStr = [...agg.reasons].join('; ');
    const profitKind: MachinePlanRow['profitKind'] = agg.hasCoinStream
      ? 'direct_coin'
      : classifyNonCoinProfitKind(agg.item, reasonStr);

    rawRows.push({
      rowKey: `${agg.facility}__v${agg.machineVersion}__${baseItemName(agg.item.name)}`,
      itemId: baseItemName(agg.item.name),
      facility: agg.facility,
      machineVersion: agg.machineVersion,
      machineVersionRoman: toRomanVersion(agg.machineVersion),
      unitsActive: agg.maxUnitsActive,
      unitsOwned: Math.max(agg.maxUnitsActive, unitsOwned),
      busyUnits: avgBusy,
      cycleTimeSeconds: avgCycle,
      yieldAmount: agg.item.yield_amount || 1,
      unitsPerHour,
      materials: (agg.item.raw_materials ?? []).map((matId, idx) => ({
        itemId: baseItemName(matId),
        quantity: agg.item.required_amount?.[idx] ?? 1,
      })),
      aniimoAbility: op.ability,
      aniimoMinLevel: op.minLevel,
      aniimoRecommendedLevel: op.recommendedLevel,
      hasPersonalityBonus: op.hasPersonality,
      personalityName: op.personalityName,
      personalityLetter: op.personalityLetter,
      personalityApplied: op.personalityApplied,
      sellCurrency: agg.item.sell_currency,
      sellValue: agg.item.sell_value,
      grossCoinsPerHour,
      seedInputCostPerHour,
      profitPerHour,
      sharePct: null,
      profitUntilGoal: agg.hasCoinStream ? agg.totalProfit : null,
      unitsUntilGoal: agg.totalUnitsProduced,
      efficiencyPct: op.efficiencyPct,
      speedMultiplier: op.speedMultiplier,
      profitKind,
      reason: reasonStr,
      isUnverified: unverifiedSet.has(`${agg.facility}\0${baseItemName(agg.item.name)}`),
    });
  }

  for (const row of rawRows) {
    row.sharePct =
      row.profitPerHour !== null && totalProfitPerHour > 0
        ? (row.profitPerHour / totalProfitPerHour) * 100
        : null;
  }

  rawRows.sort(
    (a, b) =>
      (b.profitPerHour ?? -1) - (a.profitPerHour ?? -1) || b.unitsPerHour - a.unitsPerHour,
  );

  // Active machines count: count active units from primary stage (or max across plan capped by owned)
  const primaryStage = stages[0]?.plan;
  let activeMachineUnits = 0;
  const activeTypes = new Set<string>();
  if (primaryStage) {
    const busyByType = new Map<string, number>();
    for (const s of primaryStage.coin_items) {
      if (s.status !== 'producing' || !WORKER_MACHINE_NAMES.has(s.facility)) continue;
      if (OPTIONAL_LIGHTNING_FACILITIES.has(s.facility) && !enabledOptional.has(s.facility)) {
        continue;
      }
      if (s.item_name && excludedOptionalRecipes.has(baseItemName(s.item_name))) continue;
      activeTypes.add(s.facility);
      busyByType.set(s.facility, (busyByType.get(s.facility) ?? 0) + (s.facility_count ?? 1));
    }
    for (const [fac, cnt] of busyByType) {
      const owned = (setupAtStart.facilities[fac] ?? []).reduce((sum, t) => sum + (t.count ?? 0), 0);
      activeMachineUnits += owned > 0 ? Math.min(cnt, owned) : cnt;
    }
  } else {
    for (const r of rawRows) activeTypes.add(r.facility);
    activeMachineUnits = rawRows.length;
  }

  let totalOwnedMachineUnits = 0;
  let totalUnlockedMachineTypes = 0;
  for (const f of WORKER_MACHINES) {
    if (OPTIONAL_LIGHTNING_FACILITIES.has(f.name) && !enabledOptional.has(f.name)) {
      continue;
    }
    const cnt = (setupAtStart.facilities[f.name] ?? []).reduce((sum, t) => sum + (t.count ?? 0), 0);
    if (cnt > 0) {
      totalOwnedMachineUnits += cnt;
      totalUnlockedMachineTypes += 1;
    }
  }

  const totalUnitsPerHour = rawRows.reduce((s, r) => s + r.unitsPerHour, 0);
  const averageEfficiencyPct =
    rawRows.length > 0
      ? rawRows.reduce((s, r) => s + r.efficiencyPct, 0) / rawRows.length
      : 0;
  const plannedProductsCount = new Set(rawRows.map((r) => r.itemId)).size;

  // Include unlocked facilities that could not be activated in this optimized plan
  if (stages.length > 0) {
    const producingFacilities = new Set(rawRows.map((r) => r.facility));
    const inactiveReasonByFac = new Map<string, string>();
    if (primaryStage) {
      for (const s of primaryStage.coin_items) {
        if (s.status !== 'producing' && s.reason && !inactiveReasonByFac.has(s.facility)) {
          inactiveReasonByFac.set(s.facility, s.reason);
        }
      }
    }

    const inactiveRows: MachinePlanRow[] = [];
    for (const f of WORKER_MACHINES) {
      if (OPTIONAL_LIGHTNING_FACILITIES.has(f.name) && !enabledOptional.has(f.name)) {
        continue;
      }
      if (producingFacilities.has(f.name)) continue;

      const startTiers = setupAtStart.facilities[f.name] ?? [];
      const ownedAtStart = startTiers.reduce((sum, t) => sum + (t.count ?? 0), 0);
      if (ownedAtStart <= 0) continue;

      const goalTiers = setupAtGoal.facilities[f.name] ?? [];
      const ownedAtGoal = goalTiers.reduce((sum, t) => sum + (t.count ?? 0), 0);
      const maxOwnedVersion = Math.max(
        1,
        ...startTiers.filter((t) => (t.count ?? 0) > 0).map((t) => t.level ?? 1),
      );
      const ability = f.ability ?? 'Artisanship';
      const recommendedLevel = Math.min(
        Math.max(1, Math.round(maxAniimoLevel)),
        defaultLevelFor(ability),
      );
      const supportsPersonality = hasPersonalityBonus(f.name) && Boolean(f.personality);
      const personalityName = supportsPersonality ? f.personality ?? null : null;
      const pLetter = personalityName ? personalityLetter(personalityName) : null;

      inactiveRows.push({
        rowKey: `${f.name}__v${maxOwnedVersion}__inactive`,
        itemId: '',
        facility: f.name,
        machineVersion: maxOwnedVersion,
        machineVersionRoman: toRomanVersion(maxOwnedVersion),
        unitsActive: 0,
        unitsOwned: Math.max(ownedAtStart, ownedAtGoal),
        busyUnits: 0,
        cycleTimeSeconds: 0,
        yieldAmount: 0,
        unitsPerHour: 0,
        materials: [],
        aniimoAbility: ability,
        aniimoMinLevel: 1,
        aniimoRecommendedLevel: recommendedLevel,
        hasPersonalityBonus: supportsPersonality,
        personalityName,
        personalityLetter: pLetter,
        personalityApplied: supportsPersonality && includePersonalityBonus,
        sellCurrency: 'coins',
        sellValue: 0,
        grossCoinsPerHour: null,
        seedInputCostPerHour: null,
        profitPerHour: null,
        sharePct: null,
        profitUntilGoal: null,
        unitsUntilGoal: 0,
        efficiencyPct: 0,
        speedMultiplier: 1,
        profitKind: 'intermediate',
        reason: inactiveReasonByFac.get(f.name) ?? '',
        isUnverified: false,
        isInactive: true,
      });
    }

    inactiveRows.sort((a, b) => a.facility.localeCompare(b.facility));
    rawRows.push(...inactiveRows);
  }

  const climateBuildings: Record<ClimateBuildingName, number> = {
    'Heat Furnace': 0,
    'Cooling Unit': 0,
    Sunlamp: 0,
  };
  for (const stage of stages) {
    const stageCounts = countClimateBuildingsInPlan(stage.plan.environment_assignments);
    for (const { building } of CLIMATE_BUILDING_ABILITY_MAP) {
      if (stageCounts[building] > climateBuildings[building]) {
        climateBuildings[building] = stageCounts[building];
      }
    }
  }

  return {
    rows: rawRows,
    activeMachineUnits,
    totalOwnedMachineUnits: Math.max(activeMachineUnits, totalOwnedMachineUnits),
    activeMachineTypes: activeTypes.size,
    totalUnlockedMachineTypes: Math.max(activeTypes.size, totalUnlockedMachineTypes),
    plannedProductsCount,
    totalUnitsPerHour,
    totalProfitPerHour,
    averageEfficiencyPct,
    horizonHours: horizonSeconds / 3600,
    totalSeconds,
    provenOptimal,
    usedFallbackOrLimit,
    climateBuildings,
  };
}

/**
 * Analyzes each unlocked machine AND each of its unlocked versions (I, II, III...)
 * separately, picking the highest-profit/output recipe unlocked at each version tier
 * using real documented worker efficiency & steady-state supply chain costs.
 */
export function buildVersionBreakdownRows(params: {
  catalog: CatalogAdaptResult;
  atLevel: number;
  horizonHours: number;
  maxAniimoLevel: number;
  includePersonalityBonus: boolean;
  overrides?: MachineOverrideMap;
  seasonEnabled?: boolean;
  exclude?: string[];
  homeCraftPrefs?: HomeCraftPrefs | null;
}): MachinePlanSummary {
  const {
    catalog,
    atLevel,
    horizonHours,
    maxAniimoLevel,
    includePersonalityBonus,
    overrides = {},
    seasonEnabled = false,
    exclude = [],
    homeCraftPrefs = null,
  } = params;

  const enabledOptional = getEnabledOptionalLightningFacilities(
    overrides,
    false,
    homeCraftPrefs,
    atLevel,
  );
  const requirements = getEmbeddedAniimoRequirements();
  const unverifiedSet = new Set(catalog.unverifiedList.map(([n, f]) => `${f}\0${n}`));
  const excludedSet = new Set(
    [
      ...exclude,
      ...getExcludedOptionalLightningRecipeIds(overrides, false, homeCraftPrefs, atLevel),
    ].map(canonicalBaseItemName),
  );
  const setup = buildCustomSetupForLevel(atLevel, overrides, false, homeCraftPrefs);
  const moduleLevels = new ModuleLevels(setup.modules);

  const items: ProductionItem[] = [
    ...catalog.baseItems,
    ...(seasonEnabled ? catalog.seasonItems : []),
  ]
    .filter((it) => !it.name.endsWith(UNCOVERED_SUFFIX) && !excludedSet.has(canonicalBaseItemName(it.name)))
    .map((it) => ({ ...it }));

  const clampedMax = Math.max(1, Math.min(MAX_ANIIMO_LEVEL, Math.round(maxAniimoLevel)));
  const levelsObj: Record<string, number> = {};
  for (const f of WORKER_MACHINES) {
    if (OPTIONAL_LIGHTNING_FACILITIES.has(f.name) && !enabledOptional.has(f.name)) {
      continue;
    }
    if (f.ability) levelsObj[f.ability] = Math.min(clampedMax, defaultLevelFor(f.ability));
  }

  // Apply chosen Aniimo worker speeds to every item
  if (includePersonalityBonus) {
    requirements.apply({ kind: 'Best', levels: new AniimoLevels(clampedMax, levelsObj) }, items);
  } else {
    for (const it of items) {
      if (it.workload == null) continue;
      const req = requirements.get(it.name);
      const minLvl = req ? req[1] : 1;
      const ability = req?.[0] ?? '';
      const recLvl = Math.max(minLvl, Math.min(clampedMax, defaultLevelFor(ability)));
      it.production_time = new Worker(recLvl, false).secondsForItem(it, it.workload, minLvl);
    }
  }

  // Full capacity for raw material chain lookup
  const fullCounts = FacilityCounts.fromPairs(
    FACILITIES.map((f) => {
      const tiers = setup.facilities[f.name] ?? [{ count: 0, level: 1 }];
      const count = Math.max(1, tiers.reduce((s, t) => s + t.count, 0));
      const level = Math.max(1, ...tiers.map((t) => t.level));
      return [f.name, count, level] as [string, number, number];
    }),
  );

  const coinEffs = calculateEfficiencies(items, 'coins', fullCounts, moduleLevels);
  const effByFacAndName = new Map(coinEffs.map((e) => [`${e.item.facility}\0${e.item.name}`, e]));

  const rows: MachinePlanRow[] = [];
  let totalProfitPerHour = 0;
  let activeMachineUnits = 0;
  let totalOwnedMachineUnits = 0;
  const activeTypes = new Set<string>();

  for (const f of WORKER_MACHINES) {
    if (OPTIONAL_LIGHTNING_FACILITIES.has(f.name) && !enabledOptional.has(f.name)) {
      continue;
    }
    const ownedTiers = setup.facilities[f.name] ?? [{ count: 0, level: 1 }];
    const ownedCount = ownedTiers.reduce((s, t) => s + (t.count ?? 0), 0);
    const maxOwnedVersion = Math.max(0, ...ownedTiers.filter((t) => t.count > 0).map((t) => t.level));
    if (ownedCount <= 0) continue;

    totalOwnedMachineUnits += ownedCount;
    activeTypes.add(f.name);
    activeMachineUnits += ownedCount;

    const versionsToInspect = new Set<number>();
    const unlockedItemsForFac = items.filter(
      (it) => it.facility === f.name && it.facility_level <= maxOwnedVersion,
    );
    for (const it of unlockedItemsForFac) {
      versionsToInspect.add(Math.max(1, it.facility_level || 1));
    }

    for (const version of [...versionsToInspect].sort((a, b) => a - b)) {
      const candidates = unlockedItemsForFac.filter(
        (it) => Math.max(1, it.facility_level || 1) === version,
      );
      if (candidates.length === 0) continue;

      // Pick best recipe unlocked at this exact version by profit/hour per machine unit,
      // falling back to sell_value / production_time or yield_amount / production_time
      let bestItem: ProductionItem = candidates[0];
      let bestScore = -1;

      for (const cand of candidates) {
        const eff = effByFacAndName.get(`${cand.facility}\0${cand.name}`);
        const cycle = Math.max(1, cand.production_time);
        const capAtVer = Math.max(1, fullCounts.capacityAtLevel(cand.facility, cand.facility_level));
        const unitProfitPerHour =
          cand.sell_currency === 'coins' && eff
            ? (eff.profit_per_second * 3600) / capAtVer
            : cand.sell_currency === 'coins'
              ? ((cand.sell_value * cand.yield_amount - (cand.cost ?? 0)) / cycle) * 3600
              : (cand.yield_amount / cycle) * 100;

        if (unitProfitPerHour > bestScore) {
          bestScore = unitProfitPerHour;
          bestItem = cand;
        }
      }

      const cycle = Math.max(1, bestItem.production_time);
      const unitsPerHour = (ownedCount / cycle) * (bestItem.yield_amount || 1) * 3600;
      const eff = effByFacAndName.get(`${bestItem.facility}\0${bestItem.name}`);
      const isCoin = bestItem.sell_currency === 'coins' && bestItem.sell_value > 0;
      const profitPerHour = isCoin
        ? Math.max(
            0,
            eff
              ? ((bestItem.sell_value * bestItem.yield_amount - eff.raw_cost) / cycle) *
                  ownedCount *
                  3600
              : ((bestItem.sell_value * bestItem.yield_amount - (bestItem.cost ?? 0)) / cycle) *
                  ownedCount *
                  3600,
          )
        : null;
      const grossCoinsPerHour = isCoin
        ? ((bestItem.sell_value * bestItem.yield_amount) / cycle) * ownedCount * 3600
        : null;
      const seedInputCostPerHour =
        grossCoinsPerHour !== null && profitPerHour !== null
          ? Math.max(0, grossCoinsPerHour - profitPerHour)
          : null;

      if (profitPerHour !== null) {
        totalProfitPerHour += profitPerHour;
      }

      const op = computeOperatorProfile({
        item: bestItem,
        facility: f.name,
        maxAniimoLevel,
        includePersonalityBonus,
        requirements,
      });

      const baseId = baseItemName(bestItem.name);
      rows.push({
        rowKey: `ver_${f.name}__v${version}__${baseId}`,
        itemId: baseId,
        facility: f.name,
        machineVersion: version,
        machineVersionRoman: toRomanVersion(version),
        unitsActive: ownedCount,
        unitsOwned: ownedCount,
        busyUnits: ownedCount,
        cycleTimeSeconds: cycle,
        yieldAmount: bestItem.yield_amount || 1,
        unitsPerHour,
        materials: (bestItem.raw_materials ?? []).map((matId, idx) => ({
          itemId: baseItemName(matId),
          quantity: bestItem.required_amount?.[idx] ?? 1,
        })),
        aniimoAbility: op.ability,
        aniimoMinLevel: op.minLevel,
        aniimoRecommendedLevel: op.recommendedLevel,
        hasPersonalityBonus: op.hasPersonality,
        personalityName: op.personalityName,
        personalityLetter: op.personalityLetter,
        personalityApplied: op.personalityApplied,
        sellCurrency: bestItem.sell_currency,
        sellValue: bestItem.sell_value,
        grossCoinsPerHour,
        seedInputCostPerHour,
        profitPerHour,
        sharePct: null,
        profitUntilGoal: profitPerHour !== null ? profitPerHour * horizonHours : null,
        unitsUntilGoal: unitsPerHour * horizonHours,
        efficiencyPct: op.efficiencyPct,
        speedMultiplier: op.speedMultiplier,
        profitKind: isCoin ? 'direct_coin' : classifyNonCoinProfitKind(bestItem, ''),
        reason: `Best unlocked at Level ${version}`,
        isUnverified: unverifiedSet.has(`${f.name}\0${baseId}`),
      });
    }
  }

  for (const row of rows) {
    row.sharePct =
      row.profitPerHour !== null && totalProfitPerHour > 0
        ? (row.profitPerHour / totalProfitPerHour) * 100
        : null;
  }

  rows.sort(
    (a, b) =>
      (b.profitPerHour ?? -1) - (a.profitPerHour ?? -1) ||
      a.facility.localeCompare(b.facility) ||
      a.machineVersion - b.machineVersion,
  );

  const totalUnitsPerHour = rows.reduce((s, r) => s + r.unitsPerHour, 0);
  const averageEfficiencyPct =
    rows.length > 0 ? rows.reduce((s, r) => s + r.efficiencyPct, 0) / rows.length : 0;

  return {
    rows,
    activeMachineUnits,
    totalOwnedMachineUnits,
    activeMachineTypes: activeTypes.size,
    totalUnlockedMachineTypes: activeTypes.size,
    plannedProductsCount: new Set(rows.map((r) => r.itemId)).size,
    totalUnitsPerHour,
    totalProfitPerHour,
    averageEfficiencyPct,
    horizonHours,
    totalSeconds: horizonHours * 3600,
    provenOptimal: true,
    usedFallbackOrLimit: false,
    climateBuildings: {
      'Heat Furnace': 0,
      'Cooling Unit': 0,
      Sunlamp: 0,
    },
  };
}
