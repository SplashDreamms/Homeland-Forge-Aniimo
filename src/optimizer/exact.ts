// Ported faithfully from core-engine
// Formulates the unified whole-homeland MILP (production rates, integer facility units,
// byproduct balances, RV level-up pace & stock-up, season budgets, 2D environment coverage &
// overlapping zone pairs, and player Aniimo crew staffing) and solves it via HiGHS WASM.

import {
  CoverageOption,
  Offset,
  PairOption,
  Placement,
  Zone,
  buildingSize,
  modeTemperature,
  pairLayoutFor,
  pairOptionsOverOffsets,
  pairSizesOf,
  singleBuildingOptions,
  temperatureMode,
  tidyLayout,
  tidyPairLayout,
} from './coverage';
import { HighsOptions, LpModelBuilder, solveLpWithHighs } from './lpSolver';
import {
  ENVIRONMENT_BUILDINGS,
  ENVIRONMENT_GATED_FACILITIES,
  EnvironmentAssignment,
  FacilityCounts,
  FacilityPlacement,
  ModuleLevels,
  PlanProduct,
  PlanStep,
  ProductionItem,
  ProductionPlan,
  QUICK_PREFIX,
  UNCOVERED_SUFFIX,
  baseItemName,
  byproductItem,
  canonicalBaseItemName,
  facilityFootprint,
  itemEarns,
  uncoveredEfficiency,
} from './models';
import { itemLeadTime } from './optimizer';

const OVERLAP_ZONES = true;
let coverageRelaxedFlag = false;

export function setCoverageRelaxed(on: boolean): void {
  coverageRelaxedFlag = on;
}

export function isCoverageRelaxed(): boolean {
  return coverageRelaxedFlag;
}

export const PACE_UNIT = 86_400.0;
const STOCK_UP_COIN_WEIGHT = 1e-6;
const MAX_PACE = PACE_UNIT;
export const BUILDING_TIE_BREAK = 1e-5;
const EXACT_DEFAULT_TIME_LIMIT = 30;

export interface ExactPair {
  buildings: [string, string];
  modes: [string, string];
  offset: Offset;
  count: number;
  zone_modes: [string | null, string | null, string | null];
  zone_covers: [Array<[string, number]>, Array<[string, number]>, Array<[string, number]>];
}

export interface ExactEnvironment {
  building: string;
  mode: string;
  count: number;
  covers: Array<[string, number]>;
  option: CoverageOption;
}

export interface ExactPlan {
  rate_per_second: number;
  objective: number;
  upper_bound: number;
  proven_optimal: boolean;
  nodes: number;
  recipe_rates: Map<string, number>;
  units: Map<string, number>;
  sold: Map<string, number>;
  environment: ExactEnvironment[];
  pairs: ExactPair[];
  pace: number | null;
  staffing: Array<[string, number, number]>;
}

export interface LevelUp {
  cost: Array<[string, number]>;
  stock?: Array<[string, number]>;
}

export function levelUpAmount(list: ReadonlyArray<[string, number]> | undefined, name: string): number {
  if (!list) return 0;
  let sum = 0;
  for (const [n, a] of list) {
    if (n === name) sum += a;
  }
  return sum;
}

export function levelUpReady(levelUp: LevelUp): boolean {
  return levelUp.cost.every(([name, amount]) => levelUpAmount(levelUp.stock, name) >= amount);
}

export type Goal =
  | { kind: 'Earn'; floors: Array<[string, number]>; levelUp?: LevelUp; pace?: number }
  | {
      kind: 'MostOf';
      resource: string;
      levelUp?: LevelUp;
      pace?: number;
      floors?: Array<[string, number]>;
    }
  | {
      kind: 'BalancedGroup';
      targets: string[];
      levelUp?: LevelUp;
      pace?: number;
      floors?: Array<[string, number]>;
    }
  | { kind: 'LevelUp'; levelUp: LevelUp; floors?: Array<[string, number]> }
  | {
      kind: 'ActiveProcessors';
      levelUp: LevelUp;
      pace: number;
      floors?: Array<[string, number]>;
    }
  | {
      kind: 'EarnWhileLevelingUp';
      levelUp: LevelUp;
      pace: number;
      floors?: Array<[string, number]>;
      minActiveProcessors?: number;
    }
  | {
      kind: 'StockUp';
      levelUp: LevelUp;
      pace: number;
      coins: number;
      floors?: Array<[string, number]>;
      minActiveProcessors?: number;
    };

export function byproducts(items: readonly ProductionItem[]): string[] {
  const names = new Set<string>();
  for (const item of items) {
    if (item.byproduct) {
      names.add(item.byproduct[0]);
    }
  }
  return [...names].sort();
}

export function takesTurns(recipe: ProductionItem): boolean {
  return (
    Boolean(recipe.takes_turns) ||
    recipe.sell_currency === 'none' ||
    recipe.sell_currency === 'aniipods' ||
    recipe.sell_currency === 'aniimo_exp'
  );
}

function resolvePooledItem(
  name: string,
  all: Map<string, ProductionItem>,
): ProductionItem | undefined {
  const exactMatch = all.get(name);
  if (exactMatch) return exactMatch;
  const base = baseItemName(name);
  if (base !== name) {
    const baseMatch = all.get(base);
    if (baseMatch) return baseMatch;
  }
  const canon = canonicalBaseItemName(name);
  return all.get(canon) ?? all.get(`${QUICK_PREFIX}${canon}`);
}

function madeItem(name: string, all: Map<string, ProductionItem>): string {
  const base = baseItemName(name);
  if (base.startsWith(QUICK_PREFIX)) {
    const stripped = base.slice(QUICK_PREFIX.length);
    if (all.has(stripped)) return stripped;
    for (const item of all.values()) {
      if (item.raw_materials?.includes(stripped)) return stripped;
    }
  }
  return base;
}

type VarKind =
  | { kind: 'Rate'; recipe: ProductionItem }
  | { kind: 'Units'; recipe: ProductionItem }
  | { kind: 'Sold'; name: string }
  | { kind: 'Pace' }
  | { kind: 'Extra' }
  | { kind: 'Environment'; building: string; mode: string; types: string[]; option: CoverageOption }
  | {
      kind: 'EnvironmentPair';
      buildings: [string, string];
      modes: [string, string];
      types: string[];
      option: PairOption;
    }
  | { kind: 'Staff'; building: string; member: number };

interface BuiltModel {
  lp: LpModelBuilder;
  earnings: number[];
  kinds: VarKind[];
  tiebreak: Array<[number, number]>;
}

function seasonBudget(rates: Array<[ProductionItem, number]>): { budget: number; spent: Array<[number, number]> } | null {
  let budget: number | null = null;
  const spent: Array<[number, number]> = [];
  for (const [recipe, rate] of rates) {
    const terms = recipe.season;
    if (!terms || terms.seed_cost <= 0) continue;
    if (terms.currency_per_day != null) {
      budget = terms.currency_per_day;
      spent.push([rate, terms.seed_cost]);
    }
  }
  return budget !== null ? { budget, spent } : null;
}

interface SeasonCropLimitGroup<TEntry> {
  maxPlots: number | null;
  minPlots: number | null;
  maxHarvestsPerDay: number | null;
  minHarvestsPerDay: number | null;
  entries: TEntry[];
}

function seasonCropLimits<TEntry>(
  entries: readonly TEntry[],
  getRecipe: (entry: TEntry) => ProductionItem,
): SeasonCropLimitGroup<TEntry>[] {
  const byCrop = new Map<string, SeasonCropLimitGroup<TEntry>>();
  for (const entry of entries) {
    const recipe = getRecipe(entry);
    const terms = recipe.season;
    if (
      !terms ||
      (terms.max_plots == null &&
        terms.min_plots == null &&
        terms.max_harvests_per_day == null &&
        terms.min_harvests_per_day == null)
    ) {
      continue;
    }
    const key = canonicalBaseItemName(recipe.name);
    let group = byCrop.get(key);
    if (!group) {
      group = {
        maxPlots: null,
        minPlots: null,
        maxHarvestsPerDay: null,
        minHarvestsPerDay: null,
        entries: [],
      };
      byCrop.set(key, group);
    }
    if (terms.max_plots != null) {
      group.maxPlots =
        group.maxPlots == null ? terms.max_plots : Math.min(group.maxPlots, terms.max_plots);
    }
    if (terms.min_plots != null) {
      group.minPlots =
        group.minPlots == null ? terms.min_plots : Math.max(group.minPlots, terms.min_plots);
    }
    if (terms.max_harvests_per_day != null) {
      group.maxHarvestsPerDay =
        group.maxHarvestsPerDay == null
          ? terms.max_harvests_per_day
          : Math.min(group.maxHarvestsPerDay, terms.max_harvests_per_day);
    }
    if (terms.min_harvests_per_day != null) {
      group.minHarvestsPerDay =
        group.minHarvestsPerDay == null
          ? terms.min_harvests_per_day
          : Math.max(group.minHarvestsPerDay, terms.min_harvests_per_day);
    }
    group.entries.push(entry);
  }
  return [...byCrop.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, g]) => g);
}

function buildModel(
  items: readonly ProductionItem[],
  currency: string,
  facilityCounts: FacilityCounts,
  moduleLevels: ModuleLevels,
  goal: Goal,
): BuiltModel {
  const all = new Map<string, ProductionItem>();
  for (const item of items) {
    all.set(item.name, item);
  }
  const recipes = items.filter(
    (item) =>
      facilityCounts.getCount(item.facility) > 0 &&
      facilityCounts.canProduce(item.facility, item.facility_level) &&
      (!item.module_requirement ||
        moduleLevels.canUse(item.module_requirement[0], item.module_requirement[1])) &&
      item.production_time > 0,
  );

  const lp = new LpModelBuilder('Maximize');
  const kinds: VarKind[] = [];
  const tiebreak: Array<[number, number]> = [];

  const addVar = (
    objective: number,
    lo: number,
    hi: number,
    integer: boolean,
    kind: VarKind,
  ): number => {
    const idx = lp.addVar(objective, lo, hi, integer ? 'Integer' : 'Continuous');
    kinds.push(kind);
    return idx;
  };

  const seedCost = (recipe: ProductionItem) => (currency === 'coins' ? (recipe.cost ?? 0) : 0);

  const rateOf: Array<[ProductionItem, number]> = [];
  const unitsOf: Array<[ProductionItem, number]> = [];
  const rateUnitPairs: Array<[ProductionItem, number, number]> = [];
  for (const recipe of recipes) {
    const rate = addVar(-seedCost(recipe), 0, Infinity, false, { kind: 'Rate', recipe });
    const max = facilityCounts.getCount(recipe.facility);
    const units = addVar(0, 0, max, !takesTurns(recipe), { kind: 'Units', recipe });
    lp.addConstraint(
      [
        [rate, recipe.production_time],
        [units, -1],
      ],
      '<=',
      0,
    );
    rateOf.push([recipe, rate]);
    unitsOf.push([recipe, units]);
    rateUnitPairs.push([recipe, rate, units]);
  }

  const sb = seasonBudget(rateOf);
  if (sb) {
    lp.addConstraint(
      sb.spent.map(([v, cost]) => [v, cost * PACE_UNIT]),
      '<=',
      sb.budget,
    );
  }

  // Item balances: made >= used + sold.
  const balance = new Map<string, Array<[number, number]>>();
  const pushBalance = (itemName: string, term: [number, number]) => {
    let list = balance.get(itemName);
    if (!list) {
      list = [];
      balance.set(itemName, list);
    }
    list.push(term);
  };

  for (const [recipe, rate] of rateOf) {
    pushBalance(madeItem(recipe.name, all), [rate, recipe.yield_amount]);
    if (recipe.byproduct) {
      const [resource, amount] = recipe.byproduct;
      const bpItem = byproductItem(resource);
      if (bpItem) {
        pushBalance(bpItem, [rate, amount]);
      }
    }
    if (recipe.raw_materials && recipe.required_amount) {
      const len = Math.min(recipe.raw_materials.length, recipe.required_amount.length);
      for (let i = 0; i < len; i++) {
        pushBalance(recipe.raw_materials[i], [rate, -recipe.required_amount[i]]);
      }
    }
  }

  const floorCurrencies =
    'floors' in goal && goal.floors ? goal.floors.map(([name]) => name) : [];
  const soldOf: Array<[number, ProductionItem]> = [];
  const sortedBalanceKeys = [...balance.keys()].sort();
  for (const itemName of sortedBalanceKeys) {
    const item = resolvePooledItem(itemName, all);
    if (!item) continue;
    const earnsMain = itemEarns(item, currency) > 0;
    const earnsFloor = floorCurrencies.some((c) => itemEarns(item, c) > 0);
    if (earnsMain || earnsFloor) {
      const sold = addVar(itemEarns(item, currency), 0, Infinity, false, {
        kind: 'Sold',
        name: itemName,
      });
      soldOf.push([sold, item]);
      pushBalance(itemName, [sold, -1]);
    }
  }

  const earnings = [...lp.objective];

  let levelUpInfo: { levelUp: LevelUp; minPace: number } | null = null;
  if (goal.kind === 'LevelUp') {
    levelUpInfo = { levelUp: goal.levelUp, minPace: 0 };
  } else if (goal.kind === 'MostOf' || goal.kind === 'BalancedGroup' || goal.kind === 'Earn') {
    if (goal.levelUp && goal.pace != null) {
      levelUpInfo = { levelUp: goal.levelUp, minPace: goal.pace * (1 - 1e-4) };
    }
  } else if (
    goal.kind === 'EarnWhileLevelingUp' ||
    goal.kind === 'StockUp' ||
    goal.kind === 'ActiveProcessors'
  ) {
    levelUpInfo = { levelUp: goal.levelUp, minPace: goal.pace * (1 - 1e-4) };
  }

  if (levelUpInfo) {
    const { levelUp, minPace } = levelUpInfo;
    const pace = addVar(0, Math.min(minPace, MAX_PACE), MAX_PACE, false, { kind: 'Pace' });
    const perPace = (name: string) =>
      (levelUpAmount(levelUp.stock, name) - levelUpAmount(levelUp.cost, name)) / PACE_UNIT;
    const coinTerms: Array<[number, number]> = [];
    for (let v = 0; v < earnings.length; v++) {
      if (earnings[v] !== 0) coinTerms.push([v, earnings[v]]);
    }
    const earned: Array<[number, number]> = [...coinTerms, [pace, perPace(currency)]];
    lp.addConstraint(earned, '>=', 0);

    if (goal.kind === 'StockUp') {
      lp.addConstraint(coinTerms, '>=', goal.coins - 1e-3 * Math.abs(goal.coins));
    }

    for (const [name] of [...levelUp.cost, ...(levelUp.stock ?? [])]) {
      if (name !== currency && !balance.has(name)) {
        balance.set(name, []);
      }
    }
    for (const [name, terms] of balance) {
      const net = perPace(name);
      if (net !== 0) {
        terms.push([pace, net]);
      }
    }

    if (goal.kind === 'LevelUp') {
      lp.objective.fill(0);
      lp.objective[pace] = 1;
    } else if (goal.kind === 'StockUp') {
      for (let i = 0; i < earnings.length; i++) {
        lp.objective[i] = earnings[i] * STOCK_UP_COIN_WEIGHT;
      }
      for (const [name, need] of levelUp.cost) {
        if (need <= 0) continue;
        const terms = balance.get(name);
        if (terms) {
          const extra = addVar(PACE_UNIT / need, 0, Infinity, false, { kind: 'Extra' });
          terms.push([extra, -1]);
        }
      }
    }
  }

  for (const name of [...balance.keys()].sort()) {
    const terms = balance.get(name)!;
    lp.addConstraint(terms, '>=', 0);
  }

  // Owned units per facility, by level
  const byFacility = new Map<string, Array<[number, number]>>();
  for (const [recipe, units] of unitsOf) {
    let list = byFacility.get(recipe.facility);
    if (!list) {
      list = [];
      byFacility.set(recipe.facility, list);
    }
    list.push([recipe.facility_level, units]);
  }
  for (const facility of [...byFacility.keys()].sort()) {
    const entries = byFacility.get(facility)!;
    const levels = [...new Set(entries.map(([l]) => l))].sort((a, b) => a - b);
    for (const level of levels) {
      const terms = entries
        .filter(([l]) => l >= level)
        .map(([, v]): [number, number] => [v, 1]);
      lp.addConstraint(terms, '<=', facilityCounts.capacityAtLevel(facility, level));
    }
  }

  // Growing environments
  const gatedTypes = new Set(ENVIRONMENT_GATED_FACILITIES.map(([f]) => f));
  const needsCover = new Map<string, { facility: string; env: string; plots: number[] }>();
  for (const [recipe, units] of unitsOf) {
    if (recipe.environment && gatedTypes.has(recipe.facility)) {
      const key = `${recipe.facility}\0${recipe.environment}`;
      let entry = needsCover.get(key);
      if (!entry) {
        entry = { facility: recipe.facility, env: recipe.environment, plots: [] };
        needsCover.set(key, entry);
      }
      entry.plots.push(units);
    }
  }

  const coverTerms = new Map<string, Array<[number, number]>>();
  const pushCoverTerm = (facility: string, mode: string, term: [number, number]) => {
    const k = `${facility}\0${mode}`;
    let list = coverTerms.get(k);
    if (!list) {
      list = [];
      coverTerms.set(k, list);
    }
    list.push(term);
  };

  const usage = new Map<string, Array<[number, number]>>();
  const pushUsage = (building: string, term: [number, number]) => {
    let list = usage.get(building);
    if (!list) {
      list = [];
      usage.set(building, list);
    }
    list.push(term);
  };

  const typesFor = (modes: readonly string[]): string[] => {
    const set = new Set<string>();
    for (const { facility, env } of needsCover.values()) {
      if (modes.includes(env)) set.add(facility);
    }
    return [...set].sort((a, b) => {
      const fa = facilityFootprint(a) ?? 0;
      const fb = facilityFootprint(b) ?? 0;
      if (fb !== fa) return fb - fa;
      return a.localeCompare(b);
    });
  };

  for (const [building, modes] of ENVIRONMENT_BUILDINGS) {
    const owned = facilityCounts.getCount(building);
    if (owned === 0) continue;
    for (const mode of modes) {
      const types = typesFor([mode]);
      if (types.length === 0) continue;
      for (const option of singleBuildingOptions(buildingSize(building), types)) {
        const countVar = addVar(0, 0, owned, !coverageRelaxedFlag, {
          kind: 'Environment',
          building,
          mode,
          types: [...types],
          option,
        });
        pushUsage(building, [countVar, 1]);
        for (let t = 0; t < types.length; t++) {
          if (option.counts[t] > 0) {
            pushCoverTerm(types[t], mode, [countVar, option.counts[t]]);
          }
        }
      }
    }
  }

  if (OVERLAP_ZONES) {
    for (let i = 0; i < ENVIRONMENT_BUILDINGS.length; i++) {
      const [first, firstModes] = ENVIRONMENT_BUILDINGS[i];
      for (let j = i; j < ENVIRONMENT_BUILDINGS.length; j++) {
        const [second, secondModes] = ENVIRONMENT_BUILDINGS[j];
        const ownedFirst = facilityCounts.getCount(first);
        const ownedSecond = facilityCounts.getCount(second);
        const most = first === second ? Math.floor(ownedFirst / 2) : Math.min(ownedFirst, ownedSecond);
        if (most === 0) continue;
        for (const modeA of firstModes) {
          for (const modeB of secondModes) {
            const tempA = modeTemperature(modeA);
            const tempB = modeTemperature(modeB);
            if (tempA === null || tempB === null) continue;
            const middle = temperatureMode(tempA + tempB);
            if (!middle) continue;
            let middleNeeded = false;
            for (const { env } of needsCover.values()) {
              if (env === middle) {
                middleNeeded = true;
                break;
              }
            }
            if (modeA === modeB || middle === modeA || middle === modeB || !middleNeeded) {
              continue;
            }
            const types = typesFor([modeA, modeB, middle]);
            if (types.length === 0) continue;
            const zones: Array<[Zone, string]> = [
              [Zone.First, modeA],
              [Zone.Both, middle],
              [Zone.Second, modeB],
            ];
            const zoneNeeds: [boolean[], boolean[], boolean[]] = [
              types.map((fac) => needsCover.has(`${fac}\0${modeA}`)),
              types.map((fac) => needsCover.has(`${fac}\0${middle}`)),
              types.map((fac) => needsCover.has(`${fac}\0${modeB}`)),
            ];
            const rawOptions = pairOptionsOverOffsets(pairSizesOf(first, second), types);
            const filteredOptions: Array<{
              option: (typeof rawOptions)[number];
              flat: number[];
            }> = [];
            for (const rawOpt of rawOptions) {
              const maskedCounts: [number[], number[], number[]] = [
                rawOpt.counts[0].map((v, t) => (zoneNeeds[0][t] ? v : 0)),
                rawOpt.counts[1].map((v, t) => (zoneNeeds[1][t] ? v : 0)),
                rawOpt.counts[2].map((v, t) => (zoneNeeds[2][t] ? v : 0)),
              ];
              // Skip if middle overlap zone covers no needed facility (two single units always dominate)
              if (maskedCounts[Zone.Both].every((v) => v === 0)) continue;
              const flat = [...maskedCounts[0], ...maskedCounts[1], ...maskedCounts[2]];
              if (filteredOptions.some((u) => u.flat.every((x, idx) => x >= flat[idx]))) {
                continue;
              }
              for (let k = filteredOptions.length - 1; k >= 0; k--) {
                if (flat.every((x, idx) => x >= filteredOptions[k].flat[idx])) {
                  filteredOptions.splice(k, 1);
                }
              }
              filteredOptions.push({
                option: { offset: rawOpt.offset, counts: maskedCounts },
                flat,
              });
            }

            for (const { option } of filteredOptions) {
              const countVar = addVar(0, 0, most, !coverageRelaxedFlag, {
                kind: 'EnvironmentPair',
                buildings: [first, second],
                modes: [modeA, modeB],
                types: [...types],
                option,
              });
              pushUsage(first, [countVar, 1]);
              pushUsage(second, [countVar, 1]);
              for (const [zone, mode] of zones) {
                for (let t = 0; t < types.length; t++) {
                  const cov = option.counts[zone][t];
                  if (cov > 0) {
                    pushCoverTerm(types[t], mode, [countVar, cov]);
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  for (const building of [...usage.keys()].sort()) {
    lp.addConstraint(usage.get(building)!, '<=', facilityCounts.getCount(building));
  }
  for (const key of [...needsCover.keys()].sort()) {
    const { plots } = needsCover.get(key)!;
    const terms: Array<[number, number]> = plots.map((v) => [v, 1]);
    for (const [countVar, cov] of coverTerms.get(key) ?? []) {
      terms.push([countVar, -cov]);
    }
    lp.addConstraint(terms, '<=', 0);
  }

  // Seasonal crop plot caps & mandatory reservations (safely bounded by facility capacity,
  // climate coverage, required evolution byproducts, and daily Frostbell budget).
  const cropGroups = seasonCropLimits(rateUnitPairs, ([r]) => r);
  if (cropGroups.length > 0) {
    const maxCoverPerKey = new Map<string, number>();
    const singleCovByBuilding = new Map<string, Map<string, number>>();
    const pairCovByPair = new Map<string, { most: number; byKey: Map<string, number> }>();
    for (const key of coverTerms.keys()) {
      for (const [countVar, cov] of coverTerms.get(key) ?? []) {
        const vk = kinds[countVar];
        if (vk.kind === 'Environment') {
          let bMap = singleCovByBuilding.get(vk.building);
          if (!bMap) {
            bMap = new Map<string, number>();
            singleCovByBuilding.set(vk.building, bMap);
          }
          bMap.set(key, Math.max(bMap.get(key) ?? 0, cov));
        } else if (vk.kind === 'EnvironmentPair') {
          const pKey = `${vk.buildings[0]}\0${vk.buildings[1]}`;
          let pInfo = pairCovByPair.get(pKey);
          if (!pInfo) {
            const ownA = facilityCounts.getCount(vk.buildings[0]);
            const ownB = facilityCounts.getCount(vk.buildings[1]);
            const most =
              vk.buildings[0] === vk.buildings[1] ? Math.floor(ownA / 2) : Math.min(ownA, ownB);
            pInfo = { most, byKey: new Map<string, number>() };
            pairCovByPair.set(pKey, pInfo);
          }
          pInfo.byKey.set(key, Math.max(pInfo.byKey.get(key) ?? 0, cov));
        }
      }
    }
    for (const [bld, bMap] of singleCovByBuilding) {
      const owned = facilityCounts.getCount(bld);
      for (const [ck, maxCov] of bMap) {
        maxCoverPerKey.set(ck, (maxCoverPerKey.get(ck) ?? 0) + owned * maxCov);
      }
    }
    for (const pInfo of pairCovByPair.values()) {
      for (const [ck, maxCov] of pInfo.byKey) {
        maxCoverPerKey.set(ck, (maxCoverPerKey.get(ck) ?? 0) + pInfo.most * maxCov);
      }
    }

    const WOOD_RESERVE_CHAIN = new Set([
      'wood_block',
      'rough_lumber',
      'standard_planks',
      'laminated_beams',
      'densified_timber_component',
      'faux_wood_frame',
    ]);
    const STONE_RESERVE_CHAIN = new Set([
      'mineral_sand',
      'coarse_sifted_ore',
      'sintered_ore_brick',
      'refined_ore',
      'microcrystalline_ore_plate',
      'ceramoclast_component',
    ]);

    const plannedCrops = cropGroups.map((cropLimit) => {
      const reqMinPlots = Math.max(0, Math.round(cropLimit.minPlots ?? 0));
      const reqMinHarvests = Math.max(0, cropLimit.minHarvestsPerDay ?? 0);
      const facilitySet = new Set(cropLimit.entries.map(([r]) => r.facility));
      const maxFacilityCap = Math.max(
        0,
        ...cropLimit.entries.map(([r]) =>
          facilityCounts.capacityAtLevel(r.facility, r.facility_level),
        ),
      );
      const hasUncovered = cropLimit.entries.some(
        ([r]) => !r.environment || !gatedTypes.has(r.facility),
      );
      let maxCoverCap = 0;
      if (!hasUncovered) {
        const covKeys = new Set(
          cropLimit.entries
            .filter(([r]) => Boolean(r.environment))
            .map(([r]) => `${r.facility}\0${r.environment}`),
        );
        for (const ck of covKeys) {
          maxCoverCap += maxCoverPerKey.get(ck) ?? 0;
        }
      }
      let usableCap = hasUncovered ? maxFacilityCap : Math.min(maxFacilityCap, maxCoverCap);

      if (levelUpInfo && usableCap > 0) {
        const { levelUp } = levelUpInfo;
        const needsWoodChain = levelUp.cost.some(
          ([n, q]) => WOOD_RESERVE_CHAIN.has(n) && q > levelUpAmount(levelUp.stock, n),
        );
        const needsStoneChain = levelUp.cost.some(
          ([n, q]) => STONE_RESERVE_CHAIN.has(n) && q > levelUpAmount(levelUp.stock, n),
        );
        for (const fac of facilitySet) {
          const groupHasWoodBp = cropLimit.entries.some(
            ([r]) => r.facility === fac && r.byproduct?.[0] === 'Wood Blocks',
          );
          const groupHasStoneBp = cropLimit.entries.some(
            ([r]) => r.facility === fac && r.byproduct?.[0] === 'Mineral Sand',
          );
          const facHasWoodBp = recipes.some(
            (r) => r.facility === fac && r.byproduct?.[0] === 'Wood Blocks',
          );
          const facHasStoneBp = recipes.some(
            (r) => r.facility === fac && r.byproduct?.[0] === 'Mineral Sand',
          );
          const otherFacHasWoodBp = recipes.some(
            (r) => !facilitySet.has(r.facility) && r.byproduct?.[0] === 'Wood Blocks',
          );
          const otherFacHasStoneBp = recipes.some(
            (r) => !facilitySet.has(r.facility) && r.byproduct?.[0] === 'Mineral Sand',
          );
          if (
            (needsWoodChain && facHasWoodBp && !groupHasWoodBp && !otherFacHasWoodBp) ||
            (needsStoneChain && facHasStoneBp && !groupHasStoneBp && !otherFacHasStoneBp)
          ) {
            usableCap = Math.min(usableCap, Math.max(0, maxFacilityCap - 1));
          }
        }
      }

      let targetPlots = Math.min(reqMinPlots, usableCap);
      let targetHarvests =
        reqMinPlots > 0 && targetPlots < reqMinPlots
          ? (reqMinHarvests * targetPlots) / reqMinPlots
          : reqMinHarvests;
      const maxPossibleDailyPerPlot = Math.max(
        0,
        ...cropLimit.entries.map(([r]) => PACE_UNIT / r.production_time),
      );
      targetHarvests = Math.min(targetHarvests, targetPlots * maxPossibleDailyPerPlot);

      const seedCostPerHarvest = cropLimit.entries[0]?.[0].season?.seed_cost ?? 0;
      return {
        cropLimit,
        targetPlots,
        targetHarvests,
        seedCostPerHarvest,
      };
    });

    if (sb) {
      const totalSeedReq = plannedCrops.reduce(
        (s, p) => s + p.targetHarvests * p.seedCostPerHarvest,
        0,
      );
      if (totalSeedReq > sb.budget + 1e-9) {
        if (sb.budget <= 1e-6) {
          for (const p of plannedCrops) {
            p.targetPlots = 0;
            p.targetHarvests = 0;
          }
        } else {
          const scale = (sb.budget * (1 - 1e-6)) / totalSeedReq;
          for (const p of plannedCrops) {
            p.targetHarvests *= scale;
            p.targetPlots = Math.min(p.targetPlots, Math.ceil(p.targetHarvests - 1e-9));
          }
        }
      }
    }

    for (const p of plannedCrops) {
      const { cropLimit, targetPlots, targetHarvests } = p;
      if (cropLimit.maxPlots != null) {
        const upperPlots = Math.max(cropLimit.maxPlots, targetPlots);
        lp.addConstraint(
          cropLimit.entries.map(([r, rateVar]) => [rateVar, r.production_time]),
          '<=',
          upperPlots,
        );
        lp.addConstraint(
          cropLimit.entries.map(([, , unitsVar]) => [unitsVar, 1]),
          '<=',
          upperPlots,
        );
      }
      if (cropLimit.maxHarvestsPerDay != null) {
        lp.addConstraint(
          cropLimit.entries.map(([, rateVar]) => [rateVar, PACE_UNIT]),
          '<=',
          Math.max(cropLimit.maxHarvestsPerDay, targetHarvests),
        );
      }
      if (targetPlots > 0 && targetHarvests > 0) {
        lp.addConstraint(
          cropLimit.entries.map(([, , unitsVar]) => [unitsVar, 1]),
          '>=',
          targetPlots,
        );
        const cyclesPerPlot = targetHarvests / targetPlots;
        for (const [r, rateVar, unitsVar] of cropLimit.entries) {
          const effCyclesPerPlot = Math.min(cyclesPerPlot, PACE_UNIT / r.production_time);
          if (effCyclesPerPlot > 0) {
            lp.addConstraint(
              [
                [rateVar, PACE_UNIT],
                [unitsVar, -effCyclesPerPlot * (1 - 1e-6)],
              ],
              '>=',
              0,
            );
          }
        }
      }
    }
  }

  // Byproducts and priority floors
  const byproductTerms = (resource: string): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    for (const [recipe, rate] of rateOf) {
      if (recipe.byproduct && recipe.byproduct[0] === resource) {
        out.push([rate, recipe.byproduct[1]]);
      }
    }
    return out;
  };

  const applyFloors = (floors: ReadonlyArray<[string, number]>) => {
    for (const [resource, floor] of floors) {
      if (floor <= 0) continue;
      if (resource.startsWith('produce:')) {
        const targetId = canonicalBaseItemName(resource.slice('produce:'.length));
        const prodTerms: Array<[number, number]> = rateOf
          .filter(([r]) => canonicalBaseItemName(r.name) === targetId)
          .map(([r, v]) => [v, r.yield_amount || 1]);
        if (prodTerms.length > 0) {
          lp.addConstraint(prodTerms, '>=', floor * (1 - 1e-4));
        }
        continue;
      }
      const bp = byproductTerms(resource);
      if (bp.length > 0) {
        lp.addConstraint(bp, '>=', floor * (1 - 1e-4));
        continue;
      }
      const sold: Array<[number, number]> = soldOf
        .filter(([, item]) => itemEarns(item, resource) > 0)
        .map(([v, item]) => [v, itemEarns(item, resource)]);
      if (resource === 'coins') {
        for (const [r, v] of rateOf) {
          const c = r.cost ?? 0;
          if (c > 0) sold.push([v, -c]);
        }
      }
      if (sold.length > 0) {
        lp.addConstraint(sold, '>=', floor * (1 - 1e-4));
      }
    }
  };

  if (goal.kind === 'Earn') {
    applyFloors(goal.floors);
    const bpMain = byproductTerms(currency);
    if (bpMain.length > 0) {
      lp.objective.fill(0);
      for (const [v, amount] of bpMain) {
        lp.objective[v] += amount;
      }
    }
  } else if (goal.kind === 'MostOf') {
    if (goal.floors?.length) {
      applyFloors(goal.floors);
    }
    lp.objective.fill(0);
    for (const [v, amount] of byproductTerms(goal.resource)) {
      lp.objective[v] += amount;
    }
  } else if (goal.kind === 'BalancedGroup') {
    if (goal.floors?.length) {
      applyFloors(goal.floors);
    }
    lp.objective.fill(0);
    const matchedGroups = goal.targets
      .map((targetId) => {
        const canonTarget = canonicalBaseItemName(targetId);
        return rateOf.filter(([r]) => canonicalBaseItemName(r.name) === canonTarget);
      })
      .filter((matching) => matching.length > 0);
    if (matchedGroups.length > 0) {
      const zVar = addVar(1, 0, Infinity, false, { kind: 'Extra' });
      for (const matching of matchedGroups) {
        const shareTerms: Array<[number, number]> = matching.map(([r, v]) => [v, r.production_time]);
        shareTerms.push([zVar, -1]);
        lp.addConstraint(shareTerms, '>=', 0);
        for (const [, v] of matching) {
          lp.objective[v] += 1e-4;
        }
      }
    }
  } else if ('floors' in goal && goal.floors?.length) {
    applyFloors(goal.floors);
  }

  // Optional active coin-processor utilization (maximize or require >= minActiveProcessors)
  const wantsActiveProcessors =
    goal.kind === 'ActiveProcessors' ||
    ((goal.kind === 'EarnWhileLevelingUp' || goal.kind === 'StockUp') &&
      goal.minActiveProcessors != null &&
      goal.minActiveProcessors > 0);
  if (wantsActiveProcessors) {
    if (goal.kind === 'ActiveProcessors') {
      lp.objective.fill(0);
    }
    const coinProcRates = new Map<string, number[]>();
    for (const [recipe, rate] of rateOf) {
      if (
        recipe.raw_materials != null &&
        recipe.raw_materials.length > 0 &&
        recipe.sell_currency === 'coins' &&
        recipe.sell_value > 0
      ) {
        const list = coinProcRates.get(recipe.facility) ?? [];
        list.push(rate);
        coinProcRates.set(recipe.facility, list);
      }
    }
    const minBatchPerSecond = 1 / 3600;
    const sortedFacs = [...coinProcRates.keys()].sort();
    const forceAllActive =
      (goal.kind === 'EarnWhileLevelingUp' || goal.kind === 'StockUp') &&
      goal.minActiveProcessors != null &&
      goal.minActiveProcessors >= sortedFacs.length &&
      sortedFacs.length > 0;

    if (forceAllActive) {
      for (const fac of sortedFacs) {
        const list = coinProcRates.get(fac)!;
        lp.addConstraint(
          list.map((v): [number, number] => [v, 1]),
          '>=',
          minBatchPerSecond,
        );
      }
    } else {
      const activeVars: number[] = [];
      for (const fac of sortedFacs) {
        const list = coinProcRates.get(fac)!;
        const zVar = addVar(
          goal.kind === 'ActiveProcessors' ? 1 : 0,
          0,
          1,
          true,
          { kind: 'Extra' },
        );
        activeVars.push(zVar);
        const terms: Array<[number, number]> = [
          ...list.map((v): [number, number] => [v, 1]),
          [zVar, -minBatchPerSecond],
        ];
        lp.addConstraint(terms, '>=', 0);
      }
      if (
        (goal.kind === 'EarnWhileLevelingUp' || goal.kind === 'StockUp') &&
        goal.minActiveProcessors != null &&
        goal.minActiveProcessors > 0 &&
        activeVars.length > 0
      ) {
        const target = Math.min(goal.minActiveProcessors, activeVars.length);
        lp.addConstraint(
          activeVars.map((v): [number, number] => [v, 1]),
          '>=',
          target,
        );
      }
    }
  }

  // Player's Aniimo crew staffing
  const crew = facilityCounts.crew();
  if (crew) {
    const busy: Array<Array<[number, number]>> = crew.members.map(() => []);
    for (let i = 0; i < rateOf.length; i++) {
      const [recipe, rate] = rateOf[i];
      const [, units] = unitsOf[i];
      const member = recipe.crew;
      if (member == null || member < 0 || member >= busy.length) continue;
      if (crew.residents.has(recipe.facility)) {
        busy[member].push([units, 1]);
      } else {
        busy[member].push([rate, recipe.production_time]);
      }
    }

    const setUp = new Map<string, Map<number, number>>();
    const addSetUp = (building: string, v: number) => {
      let map = setUp.get(building);
      if (!map) {
        map = new Map();
        setUp.set(building, map);
      }
      map.set(v, (map.get(v) ?? 0) + 1);
    };
    for (let v = 0; v < kinds.length; v++) {
      const k = kinds[v];
      if (k.kind === 'Environment') {
        addSetUp(k.building, v);
      } else if (k.kind === 'EnvironmentPair') {
        addSetUp(k.buildings[0], v);
        addSetUp(k.buildings[1], v);
      }
    }

    for (const building of [...setUp.keys()].sort()) {
      const ability = crew.environment[building];
      if (!ability) continue;
      const used = setUp.get(building)!;
      const staffed: Array<[number, number]> = [...used.entries()].map(([v, n]) => [v, -n]);
      for (let member = 0; member < crew.members.length; member++) {
        const aniimo = crew.members[member];
        if (aniimo.count === 0 || (aniimo.abilities[ability] ?? 0) === 0) continue;
        const staffVar = addVar(0, 0, aniimo.count, false, {
          kind: 'Staff',
          building,
          member,
        });
        staffed.push([staffVar, 1]);
        busy[member].push([staffVar, 1]);
      }
      lp.addConstraint(staffed, '>=', 0);
    }

    for (let member = 0; member < busy.length; member++) {
      if (busy[member].length > 0) {
        lp.addConstraint(busy[member], '<=', crew.members[member].count);
      }
    }
  }

  // Tie-break: fewest environment buildings
  for (let v = 0; v < kinds.length; v++) {
    const k = kinds[v];
    let buildings = 0;
    if (k.kind === 'Environment') buildings = 1;
    else if (k.kind === 'EnvironmentPair') buildings = 2;
    else continue;
    lp.objective[v] -= BUILDING_TIE_BREAK * buildings;
    tiebreak.push([v, BUILDING_TIE_BREAK * buildings]);
  }

  return { lp, earnings, kinds, tiebreak };
}

function untiedValue(
  objective: number,
  values: readonly number[],
  tiebreak: ReadonlyArray<[number, number]>,
): number {
  let sum = objective;
  for (const [v, w] of tiebreak) {
    sum += w * (values[v] ?? 0);
  }
  return sum;
}

function planFromBuiltModel(
  model: BuiltModel,
  value: number,
  upperBound: number,
  provenOptimal: boolean,
  nodes: number,
  values: readonly number[],
): ExactPlan {
  const recipe_rates = new Map<string, number>();
  const units = new Map<string, number>();
  const sold = new Map<string, number>();
  const environment: ExactEnvironment[] = [];
  const pairs: ExactPair[] = [];
  let pace: number | null = null;
  const staffing: Array<[string, number, number]> = [];

  for (let i = 0; i < model.kinds.length; i++) {
    const kind = model.kinds[i];
    const v = values[i] ?? 0;
    switch (kind.kind) {
      case 'Pace':
        pace = v;
        break;
      case 'Staff':
        if (v > 1e-9) staffing.push([kind.building, kind.member, v]);
        break;
      case 'Rate':
        if (v > 1e-9) recipe_rates.set(kind.recipe.name, v);
        break;
      case 'Units':
        if (takesTurns(kind.recipe) && v > 1e-9) {
          units.set(kind.recipe.name, Math.max(1, Math.ceil(v - 1e-6)));
        } else if (!takesTurns(kind.recipe) && v > 0.5) {
          units.set(kind.recipe.name, Math.round(v));
        }
        break;
      case 'Sold':
        if (v > 1e-9) sold.set(kind.name, v);
        break;
      case 'EnvironmentPair':
        if (v > 0.5) {
          const tA = modeTemperature(kind.modes[0]);
          const tB = modeTemperature(kind.modes[1]);
          const middle = tA !== null && tB !== null ? temperatureMode(tA + tB) : null;
          const covers = (zone: Zone): Array<[string, number]> =>
            kind.types
              .map((fac, t): [string, number] => [fac, kind.option.counts[zone][t]])
              .filter(([, c]) => c > 0);
          pairs.push({
            buildings: [kind.buildings[0], kind.buildings[1]],
            modes: [kind.modes[0], kind.modes[1]],
            offset: kind.option.offset,
            count: Math.round(v),
            zone_modes: [kind.modes[0], middle, kind.modes[1]],
            zone_covers: [covers(Zone.First), covers(Zone.Both), covers(Zone.Second)],
          });
        }
        break;
      case 'Environment':
        if (v > 0.5) {
          environment.push({
            building: kind.building,
            mode: kind.mode,
            count: Math.round(v),
            covers: kind.types
              .map((fac, t): [string, number] => [fac, kind.option.counts[t]])
              .filter(([, c]) => c > 0),
            option: kind.option,
          });
        }
        break;
      case 'Extra':
        break;
    }
  }

  for (const name of [...units.keys()]) {
    if (!recipe_rates.has(name)) units.delete(name);
  }

  let ratePerSecond = 0;
  for (let i = 0; i < model.earnings.length; i++) {
    ratePerSecond += model.earnings[i] * (values[i] ?? 0);
  }

  return {
    rate_per_second: ratePerSecond,
    objective: untiedValue(value, values, model.tiebreak),
    upper_bound: upperBound,
    proven_optimal: provenOptimal,
    nodes,
    recipe_rates,
    units,
    sold,
    environment,
    pairs,
    pace,
    staffing,
  };
}

export interface LpProblem {
  lp: string;
  variables: number;
  tiebreak: Array<[number, number]>;
  _model?: BuiltModel;
}

export function writeLp(
  items: readonly ProductionItem[],
  currency: string,
  facilityCounts: FacilityCounts,
  moduleLevels: ModuleLevels,
  goal: Goal,
): LpProblem {
  const model = buildModel(items, currency, facilityCounts, moduleLevels, goal);
  return {
    lp: model.lp.toLpString(false),
    variables: model.lp.objective.length,
    tiebreak: model.tiebreak,
    _model: model,
  };
}

export function writeStockUpFixedEnvLp(
  stockProb: LpProblem,
  finalProb: LpProblem,
  finalValues: readonly number[],
): { lp: string; variables: number; tiebreak: Array<[number, number]> } | null {
  const stockModel = stockProb._model;
  const finalModel = finalProb._model;
  if (!stockModel || !finalModel) return null;

  const envKey = (k: VarKind): string | null => {
    if (k.kind === 'Environment') {
      return `E:${k.building}:${k.mode}:${k.types.join(',')}:${k.option.counts.join(',')}`;
    }
    if (k.kind === 'EnvironmentPair') {
      return `P:${k.buildings.join(',')}:${k.modes.join(',')}:${k.option.offset.dx},${k.option.offset.dy}:${k.types.join(',')}:${k.option.counts.map((c) => c.join(',')).join(';')}`;
    }
    if (k.kind === 'Units' && !takesTurns(k.recipe)) {
      return `U:${k.recipe.name}`;
    }
    return null;
  };

  const fixedMap = new Map<string, number>();
  for (let i = 0; i < finalModel.kinds.length; i++) {
    const key = envKey(finalModel.kinds[i]);
    if (key) {
      fixedMap.set(key, Math.round(finalValues[i] ?? 0));
    }
  }

  const savedBounds = stockModel.lp.bounds.map((b): [number, number] => [b[0], b[1]]);
  for (let i = 0; i < stockModel.kinds.length; i++) {
    const key = envKey(stockModel.kinds[i]);
    if (key && fixedMap.has(key)) {
      const [lo, hi] = savedBounds[i];
      const v = Math.max(lo, Math.min(hi, fixedMap.get(key)!));
      stockModel.lp.bounds[i] = [v, v];
    }
  }

  const lp = stockModel.lp.toLpString(false);
  stockModel.lp.bounds = savedBounds;
  return { lp, variables: stockModel.lp.objective.length, tiebreak: stockModel.tiebreak };
}

export function planFromValues(
  items: readonly ProductionItem[],
  currency: string,
  facilityCounts: FacilityCounts,
  moduleLevels: ModuleLevels,
  goal: Goal,
  values: readonly number[],
  provenOptimal: boolean,
  upperBound: number,
  preBuiltModel?: BuiltModel,
): ExactPlan | null {
  const model = preBuiltModel ?? buildModel(items, currency, facilityCounts, moduleLevels, goal);
  if (values.length !== model.lp.objective.length) return null;

  const savedBounds = model.lp.bounds.map((b): [number, number] => [b[0], b[1]]);
  for (let i = 0; i < model.lp.varTypes.length; i++) {
    const kind = model.lp.varTypes[i];
    if (kind === 'Integer' || kind === 'Binary') {
      const [lo, hi] = savedBounds[i];
      const r = Math.max(lo, Math.min(hi, Math.round(values[i] ?? 0)));
      model.lp.bounds[i] = [r, r];
    }
  }

  const relaxedLp = model.lp.toLpString(true);
  model.lp.bounds = savedBounds;
  const res = solveLpWithHighs(relaxedLp, {});
  if (!res || (res.Status !== 'Optimal' && res.Status !== 'Time limit reached')) {
    return null;
  }
  if (!Number.isFinite(res.ObjectiveValue) || !res.Columns) return null;

  const solved = new Array<number>(model.lp.objective.length);
  for (let i = 0; i < solved.length; i++) {
    solved[i] = res.Columns[`x${i}`]?.Primal ?? 0;
  }
  const value = res.ObjectiveValue ?? 0;
  const untiedObj = untiedValue(value, solved, model.tiebreak);
  return planFromBuiltModel(
    model,
    value,
    Math.max(upperBound, untiedObj),
    provenOptimal,
    0,
    solved,
  );
}

export function solveRelaxed(
  items: readonly ProductionItem[],
  currency: string,
  facilityCounts: FacilityCounts,
  moduleLevels: ModuleLevels,
): number | null {
  const model = buildModel(items, currency, facilityCounts, moduleLevels, {
    kind: 'Earn',
    floors: [],
  });
  const res = solveLpWithHighs(model.lp.toLpString(true), {});
  if (!res || res.Status !== 'Optimal' || !Number.isFinite(res.ObjectiveValue) || !res.Columns) {
    return null;
  }
  const values = new Array<number>(model.lp.objective.length);
  for (let i = 0; i < values.length; i++) {
    values[i] = res.Columns[`x${i}`]?.Primal ?? 0;
  }
  return untiedValue(res.ObjectiveValue ?? 0, values, model.tiebreak);
}

export function solveExact(
  items: readonly ProductionItem[],
  currency: string,
  facilityCounts: FacilityCounts,
  moduleLevels: ModuleLevels,
  goal: Goal,
  options: HighsOptions = {},
): ExactPlan | null {
  const model = buildModel(items, currency, facilityCounts, moduleLevels, goal);
  if (model.lp.objective.length === 0) return null;

  const solveOpts: HighsOptions = {
    mip_rel_gap: 0,
    time_limit: EXACT_DEFAULT_TIME_LIMIT,
    ...options,
  };

  const lpText = model.lp.toLpString(false);
  const extractResult = (res: ReturnType<typeof solveLpWithHighs>) => {
    if (!res) return null;
    const proven = res.Status === 'Optimal';
    if (!proven && res.Status !== 'Time limit reached') return null;
    if (!Number.isFinite(res.ObjectiveValue) || !res.Columns) return null;
    const values = new Array<number>(model.lp.objective.length);
    for (let i = 0; i < values.length; i++) {
      values[i] = res.Columns[`x${i}`]?.Primal ?? 0;
    }
    const obj = untiedValue(res.ObjectiveValue ?? 0, values, model.tiebreak);
    return { values, proven, objective: obj };
  };

  const first = extractResult(solveLpWithHighs(lpText, solveOpts));
  if (!first) return null;

  let bound = first.objective;
  if (!first.proven) {
    const relaxedRes = solveLpWithHighs(model.lp.toLpString(true), {});
    if (relaxedRes && Number.isFinite(relaxedRes.ObjectiveValue) && relaxedRes.Columns) {
      const rVals = new Array<number>(model.lp.objective.length);
      for (let i = 0; i < rVals.length; i++) {
        rVals[i] = relaxedRes.Columns[`x${i}`]?.Primal ?? 0;
      }
      bound = Math.max(bound, untiedValue(relaxedRes.ObjectiveValue ?? 0, rVals, model.tiebreak));
    }
  }

  const levelUpForCheck =
    goal.kind === 'EarnWhileLevelingUp' || goal.kind === 'StockUp'
      ? goal.levelUp
      : goal.kind === 'LevelUp'
        ? goal.levelUp
        : undefined;

  let plan = planFromValues(
    items,
    currency,
    facilityCounts,
    moduleLevels,
    goal,
    first.values,
    first.proven,
    bound,
  );
  if (plan) {
    const chk = checkPlan(plan, items, currency, facilityCounts, moduleLevels, levelUpForCheck);
    if (chk.ok) return plan;
  }

  const strict = extractResult(
    solveLpWithHighs(lpText, { ...solveOpts, mip_feasibility_tolerance: 1e-9 }),
  );
  if (!strict) return null;
  plan = planFromValues(
    items,
    currency,
    facilityCounts,
    moduleLevels,
    goal,
    strict.values,
    strict.proven,
    Math.max(bound, strict.objective),
  );
  if (!plan) return null;
  const strictChk = checkPlan(plan, items, currency, facilityCounts, moduleLevels, levelUpForCheck);
  return strictChk.ok ? plan : null;
}

export type CheckPlanResult = { ok: true; earned: number } | { ok: false; error: string };

export function checkPlan(
  plan: ExactPlan,
  items: readonly ProductionItem[],
  currency: string,
  facilityCounts: FacilityCounts,
  moduleLevels: ModuleLevels,
  levelUp?: LevelUp,
): CheckPlanResult {
  const TOLERANCE = 1e-6;
  const all = new Map<string, ProductionItem>();
  for (const i of items) all.set(i.name, i);

  let earned = 0;
  const made = new Map<string, number>();
  const plotsNeeding = new Map<string, number>();
  const unitsAt = new Map<string, Array<[number, number]>>();

  const addMade = (k: string, v: number) => made.set(k, (made.get(k) ?? 0) + v);

  for (const [name, rate] of plan.recipe_rates) {
    const recipe = all.get(name);
    if (!recipe) return { ok: false, error: `unknown recipe ${name}` };
    if (!facilityCounts.canProduce(recipe.facility, recipe.facility_level)) {
      return {
        ok: false,
        error: `${name} needs ${recipe.facility} level ${recipe.facility_level}`,
      };
    }
    if (recipe.module_requirement) {
      const [modName, modLevel] = recipe.module_requirement;
      if (!moduleLevels.canUse(modName, modLevel)) {
        return { ok: false, error: `${name} needs ${modName} ${modLevel}` };
      }
    }
    const units = plan.units.get(name) ?? 0;
    if (rate * recipe.production_time > units + TOLERANCE) {
      return {
        ok: false,
        error: `${name} runs ${rate}/s but has ${units} units at ${recipe.production_time}s each`,
      };
    }
    const inUse = takesTurns(recipe) ? rate * recipe.production_time : units;
    const list = unitsAt.get(recipe.facility) ?? [];
    list.push([recipe.facility_level, inUse]);
    unitsAt.set(recipe.facility, list);

    if (recipe.environment) {
      const pk = `${recipe.facility}\0${recipe.environment}`;
      plotsNeeding.set(pk, (plotsNeeding.get(pk) ?? 0) + units);
    }
    addMade(madeItem(recipe.name, all), rate * recipe.yield_amount);
    if (recipe.byproduct) {
      const [resource, amount] = recipe.byproduct;
      const bpItem = byproductItem(resource);
      if (bpItem) addMade(bpItem, rate * amount);
    }
    if (recipe.raw_materials && recipe.required_amount) {
      const len = Math.min(recipe.raw_materials.length, recipe.required_amount.length);
      for (let i = 0; i < len; i++) {
        addMade(recipe.raw_materials[i], -(rate * recipe.required_amount[i]));
      }
    }
    if (currency === 'coins') {
      earned -= rate * (recipe.cost ?? 0);
    }
  }

  const ratePairs: Array<[ProductionItem, number]> = [];
  for (const [n, r] of plan.recipe_rates) {
    const it = all.get(n);
    if (it) ratePairs.push([it, r]);
  }
  const sb = seasonBudget(ratePairs);
  if (sb) {
    const perDay = sb.spent.reduce((s, [rate, cost]) => s + rate * cost, 0) * PACE_UNIT;
    if (perDay > sb.budget * (1 + TOLERANCE) + TOLERANCE) {
      return {
        ok: false,
        error: `seeds take ${perDay} season currency a day but the budget is ${sb.budget}`,
      };
    }
  }
  for (const cropLimit of seasonCropLimits(ratePairs, ([r]) => r)) {
    if (cropLimit.maxPlots != null) {
      const plotsUsed = cropLimit.entries.reduce((s, [r, rate]) => s + rate * r.production_time, 0);
      if (plotsUsed > cropLimit.maxPlots * (1 + TOLERANCE) + TOLERANCE) {
        return {
          ok: false,
          error: `season crop uses ${plotsUsed} plots at once but cap is ${cropLimit.maxPlots}`,
        };
      }
    }
    if (cropLimit.maxHarvestsPerDay != null) {
      const harvestsPerDay = cropLimit.entries.reduce((s, [, rate]) => s + rate * PACE_UNIT, 0);
      if (harvestsPerDay > cropLimit.maxHarvestsPerDay * (1 + TOLERANCE) + TOLERANCE) {
        return {
          ok: false,
          error: `season crop runs ${harvestsPerDay} plots/day but cap is ${cropLimit.maxHarvestsPerDay}`,
        };
      }
    }
  }

  for (const [name, soldAmt] of plan.sold) {
    const item = resolvePooledItem(name, all);
    if (!item) return { ok: false, error: `unknown item ${name}` };
    addMade(madeItem(name, all), -soldAmt);
    earned += soldAmt * itemEarns(item, currency);
  }

  if (levelUp) {
    if (plan.pace == null) {
      return { ok: false, error: 'the plan has no level-up pace' };
    }
    const pace = plan.pace;
    const perSecond = (name: string) =>
      (pace * (levelUpAmount(levelUp.stock, name) - levelUpAmount(levelUp.cost, name))) /
      PACE_UNIT;
    for (const [name] of [...levelUp.cost, ...(levelUp.stock ?? [])]) {
      if (name !== currency && !made.has(name)) {
        made.set(name, 0);
      }
    }
    for (const [name, left] of made) {
      made.set(name, left + perSecond(name));
    }
    if (earned + perSecond(currency) < -TOLERANCE * Math.max(1, Math.abs(earned))) {
      return {
        ok: false,
        error: `earns ${earned}/s, too little for a level-up every ${PACE_UNIT / pace} s`,
      };
    }
  }

  for (const [item, left] of made) {
    if (left < -TOLERANCE) {
      return {
        ok: false,
        error: `${item} is used or sold faster than it's made (short ${(-left).toFixed(6)}/s)`,
      };
    }
  }

  for (const [facility, entries] of unitsAt) {
    for (const [level] of entries) {
      const needed = entries.filter(([l]) => l >= level).reduce((s, [, u]) => s + u, 0);
      const owned = facilityCounts.capacityAtLevel(facility, level);
      if (needed > owned + TOLERANCE) {
        return {
          ok: false,
          error: `${facility}: ${needed} units at level ${level}+ but ${owned} owned`,
        };
      }
    }
  }

  const buildingsUsed = new Map<string, number>();
  const covered = new Map<string, number>();
  for (const env of plan.environment) {
    buildingsUsed.set(env.building, (buildingsUsed.get(env.building) ?? 0) + env.count);
    for (const [facility, count] of env.covers) {
      const ck = `${facility}\0${env.mode}`;
      covered.set(ck, (covered.get(ck) ?? 0) + count * env.count);
    }
  }
  for (const pair of plan.pairs) {
    buildingsUsed.set(pair.buildings[0], (buildingsUsed.get(pair.buildings[0]) ?? 0) + pair.count);
    buildingsUsed.set(pair.buildings[1], (buildingsUsed.get(pair.buildings[1]) ?? 0) + pair.count);
    const tA = modeTemperature(pair.modes[0]);
    const tB = modeTemperature(pair.modes[1]);
    const middle = tA !== null && tB !== null ? temperatureMode(tA + tB) : null;
    const modes: Array<string | null> = [pair.modes[0], middle, pair.modes[1]];
    for (let zone = 0; zone < 3; zone++) {
      const mode = modes[zone];
      if (!mode) continue;
      if (pair.zone_modes[zone] !== mode) {
        return {
          ok: false,
          error: `pair zone ${zone} says ${pair.zone_modes[zone]}, not ${mode}`,
        };
      }
      for (const [facility, count] of pair.zone_covers[zone]) {
        const ck = `${facility}\0${mode}`;
        covered.set(ck, (covered.get(ck) ?? 0) + count * pair.count);
      }
    }
  }

  for (const [building, used] of buildingsUsed) {
    const owned = facilityCounts.getCount(building);
    if (used > owned) {
      return { ok: false, error: `${used} ${building} set up but ${owned} owned` };
    }
  }

  const crew = facilityCounts.crew();
  if (crew) {
    const busy = new Array<number>(crew.members.length).fill(0);
    for (const [name, rate] of plan.recipe_rates) {
      const recipe = all.get(name);
      if (!recipe) return { ok: false, error: `unknown recipe ${name}` };
      const member = recipe.crew;
      if (member == null) continue;
      if (member < 0 || member >= busy.length) {
        return {
          ok: false,
          error: `${name} is worked by roster member ${member}, who isn't there`,
        };
      }
      busy[member] += crew.residents.has(recipe.facility)
        ? (plan.units.get(name) ?? 0)
        : rate * recipe.production_time;
    }

    const staffed = new Map<string, number>();
    for (const [building, member, share] of plan.staffing) {
      const aniimo = crew.members[member];
      if (!aniimo) {
        return {
          ok: false,
          error: `${building} staffed by roster member ${member}, who isn't there`,
        };
      }
      const ability = crew.environment[building];
      if (!ability) {
        return { ok: false, error: `${building} needs no Aniimo` };
      }
      if ((aniimo.abilities[ability] ?? 0) === 0) {
        return {
          ok: false,
          error: `${building} staffed by roster member ${member}, who has no ${ability}`,
        };
      }
      busy[member] += share;
      staffed.set(building, (staffed.get(building) ?? 0) + share);
    }

    for (const [building, used] of buildingsUsed) {
      const have = staffed.get(building) ?? 0;
      if (used > have + TOLERANCE) {
        return { ok: false, error: `${used} ${building} set up but only ${have} staffed` };
      }
    }

    for (let member = 0; member < busy.length; member++) {
      const used = busy[member];
      const count = crew.members[member].count;
      if (used > count + TOLERANCE) {
        return {
          ok: false,
          error: `roster member ${member} works ${used} days a day but there are ${count} of it`,
        };
      }
    }
  }

  for (const [key, plots] of plotsNeeding) {
    const have = covered.get(key) ?? 0;
    if (plots > have && !coverageRelaxedFlag) {
      const [facility, environment] = key.split('\0');
      return {
        ok: false,
        error: `${plots} ${facility} plots need ${environment} but ${have} are covered`,
      };
    }
  }

  if (Math.abs(earned - plan.rate_per_second) > 1e-6 * Math.max(1, Math.abs(earned))) {
    return {
      ok: false,
      error: `plan says ${plan.rate_per_second} but its sales and costs add up to ${earned}`,
    };
  }

  return { ok: true, earned };
}

export function currencyRate(
  exact: ExactPlan,
  items: readonly ProductionItem[],
  currency: string,
): number {
  const all = new Map<string, ProductionItem>();
  for (const i of items) all.set(i.name, i);
  let sum = 0;
  for (const [name, s] of exact.sold) {
    if (s <= 0) continue;
    const item = resolvePooledItem(name, all);
    if (item) sum += s * itemEarns(item, currency);
  }
  return sum;
}

export function targetItems(
  exact: ExactPlan,
  items: readonly ProductionItem[],
  target: string,
): Array<[string, number]> {
  if (target === 'coins') return [];
  const all = new Map<string, ProductionItem>();
  for (const i of items) all.set(i.name, i);
  const out: Array<[string, number]> = [];
  for (const [name, n] of exact.sold) {
    if (n <= 1e-9) continue;
    const item = resolvePooledItem(name, all);
    if (item && itemEarns(item, target) > 0) {
      out.push([name, n]);
    }
  }
  return out;
}

export function targetStreams(
  exact: ExactPlan,
  items: readonly ProductionItem[],
  target: string,
): Array<[number, number]> {
  if (target === 'coins') return [];
  const all = new Map<string, ProductionItem>();
  for (const i of items) all.set(i.name, i);

  const byproduct: Array<[number, number]> = [];
  for (const [name, rate] of exact.recipe_rates) {
    const item = all.get(name);
    if (item?.byproduct && item.byproduct[0] === target) {
      byproduct.push([rate * item.byproduct[1], itemLeadTime(name, all)]);
    }
  }
  if (byproduct.length > 0) return byproduct;

  const out: Array<[number, number]> = [];
  for (const [name, sold] of exact.sold) {
    const item = resolvePooledItem(name, all);
    if (!item) continue;
    const earns = itemEarns(item, target);
    if (earns > 0 && sold > 0) {
      out.push([sold * earns, itemLeadTime(item.name, all)]);
    }
  }
  return out;
}

export function targetRate(
  exact: ExactPlan,
  items: readonly ProductionItem[],
  target: string,
): number {
  const all = new Map<string, ProductionItem>();
  for (const i of items) all.set(i.name, i);

  let byproduct = 0;
  for (const [name, rate] of exact.recipe_rates) {
    const item = all.get(name);
    if (item?.byproduct && item.byproduct[0] === target) {
      byproduct += rate * item.byproduct[1];
    }
  }
  if (byproduct > 0) return byproduct;

  let seeds = 0;
  if (target === 'coins') {
    for (const [name, rate] of exact.recipe_rates) {
      seeds += rate * (all.get(name)?.cost ?? 0);
    }
  }
  return currencyRate(exact, items, target) - seeds;
}

export function producedTargetDetails(
  exact: ExactPlan,
  items: readonly ProductionItem[],
  itemId: string,
): {
  per_second: number;
  items: Array<[string, number]>;
  streams: Array<[number, number]>;
} {
  const all = new Map<string, ProductionItem>();
  for (const i of items) all.set(i.name, i);

  const canonTarget = canonicalBaseItemName(itemId);
  let perSecond = 0;
  const prodItems: Array<[string, number]> = [];
  const streams: Array<[number, number]> = [];
  for (const [name, rate] of exact.recipe_rates) {
    if (rate <= 1e-9 || canonicalBaseItemName(name) !== canonTarget) continue;
    const item = all.get(name);
    if (!item) continue;
    const outRate = rate * (item.yield_amount || 1);
    perSecond += outRate;
    prodItems.push([name, outRate]);
    streams.push([outRate, itemLeadTime(name, all)]);
  }
  return { per_second: perSecond, items: prodItems, streams };
}

export function netRates(
  exact: ExactPlan,
  items: readonly ProductionItem[],
): Map<string, number> {
  const all = new Map<string, ProductionItem>();
  for (const i of items) all.set(i.name, i);

  const net = new Map<string, number>();
  const addNet = (k: string, v: number) => net.set(k, (net.get(k) ?? 0) + v);

  for (const [name, rate] of exact.recipe_rates) {
    const recipe = all.get(name);
    if (!recipe) continue;
    addNet(madeItem(name, all), rate * recipe.yield_amount);
    if (recipe.byproduct) {
      const bpItem = byproductItem(recipe.byproduct[0]);
      if (bpItem) addNet(bpItem, rate * recipe.byproduct[1]);
    }
    if (recipe.raw_materials && recipe.required_amount) {
      const len = Math.min(recipe.raw_materials.length, recipe.required_amount.length);
      for (let i = 0; i < len; i++) {
        addNet(recipe.raw_materials[i], -(rate * recipe.required_amount[i]));
      }
    }
  }
  for (const [name, sold] of exact.sold) {
    addNet(name, -sold);
  }
  return net;
}

function seedCostsByItem(
  exact: ExactPlan,
  all: Map<string, ProductionItem>,
): { perUnit: Map<string, number>; total: number } {
  const used = new Map<string, number>();
  for (const [name, sold] of exact.sold) {
    used.set(name, (used.get(name) ?? 0) + sold);
  }
  const recipes: Array<[ProductionItem, number]> = [];
  for (const [name, rate] of exact.recipe_rates) {
    const r = all.get(name);
    if (r) recipes.push([r, rate]);
  }
  for (const [recipe, rate] of recipes) {
    if (recipe.raw_materials && recipe.required_amount) {
      const len = Math.min(recipe.raw_materials.length, recipe.required_amount.length);
      for (let i = 0; i < len; i++) {
        const inp = recipe.raw_materials[i];
        used.set(inp, (used.get(inp) ?? 0) + rate * recipe.required_amount[i]);
      }
    }
  }
  const total = recipes.reduce((s, [r, rate]) => s + (r.cost ?? 0) * rate, 0);
  let perUnit = new Map<string, number>();
  for (let pass = 0; pass < 32; pass++) {
    const into = new Map<string, number>();
    for (const [recipe, rate] of recipes) {
      let cost = (recipe.cost ?? 0) * rate;
      if (recipe.raw_materials && recipe.required_amount) {
        const len = Math.min(recipe.raw_materials.length, recipe.required_amount.length);
        for (let i = 0; i < len; i++) {
          cost += rate * recipe.required_amount[i] * (perUnit.get(recipe.raw_materials[i]) ?? 0);
        }
      }
      const mk = madeItem(recipe.name, all);
      into.set(mk, (into.get(mk) ?? 0) + cost);
    }
    const next = new Map<string, number>();
    for (const [item, cost] of into) {
      const u = used.get(item) ?? 0;
      if (u > 1e-12 && cost > 0) {
        next.set(item, cost / u);
      }
    }
    let settled = next.size === perUnit.size;
    if (settled) {
      for (const [item, cost] of next) {
        const prev = perUnit.get(item);
        if (prev === undefined || Math.abs(prev - cost) > 1e-12 * Math.max(1, cost)) {
          settled = false;
          break;
        }
      }
    }
    perUnit = next;
    if (settled) break;
  }
  return { perUnit, total };
}

export function toProductionPlan(
  exact: ExactPlan,
  items: readonly ProductionItem[],
  currency: string,
  facilityCounts: FacilityCounts,
  options?: { skipLayouts?: boolean },
): ProductionPlan {
  const all = new Map<string, ProductionItem>();
  for (const i of items) all.set(i.name, i);
  const isGrower = (facility: string) =>
    !items.some((i) => i.facility === facility && i.raw_materials != null);
  const net = netRates(exact, items);

  const usesOf = (recipe: ProductionItem): string => {
    const made = madeItem(recipe.name, all);
    const usesSet = new Set<string>();
    for (const name of exact.recipe_rates.keys()) {
      const r = all.get(name);
      if (r?.raw_materials?.includes(made)) {
        usesSet.add(baseItemName(r.name));
      }
    }
    const uses = [...usesSet].sort();
    const sells = (exact.sold.get(made) ?? 0) > 1e-9;
    const madeInfo = resolvePooledItem(made, all);
    const sellable = madeInfo != null && madeInfo.sell_currency !== 'none' && madeInfo.sell_value > 0;
    const kept = exact.pace != null && !sells && !sellable && (net.get(made) ?? 0) > 1e-9;

    if (uses.length === 0) {
      return kept
        ? 'For the level-up'
        : madeInfo?.sell_currency === 'aniipods' || madeInfo?.sell_currency === 'aniimo_exp'
          ? 'Crafted as requested'
          : 'Sells directly';
    }
    if (!sells && !kept) {
      return `Used for ${uses.join(', ')}`;
    }
    return kept
      ? `Used for ${uses.join(', ')}; the rest goes to the level-up`
      : `Used for ${uses.join(', ')}; the rest sells directly`;
  };

  const facilityNames = [...new Set(items.map((i) => i.facility))].sort();
  const coin_items: PlanStep[] = [];

  for (const facility of facilityNames) {
    const owned = facilityCounts.getCount(facility);
    if (owned === 0) continue;
    const grower = isGrower(facility);

    const rows: Array<[ProductionItem, number, number]> = [];
    for (const [name, u] of exact.units) {
      const r = all.get(name);
      if (r && r.facility === facility) {
        rows.push([r, u, exact.recipe_rates.get(r.name) ?? 0]);
      }
    }
    rows.sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name));

    if (rows.length === 0) {
      coin_items.push({
        item_name: null,
        facility,
        facility_count: owned,
        status: 'nothing_available',
        reason: 'Nothing it can make helps this plan',
        is_grower: grower,
        cycle_time: null,
        environment: null,
        busy_units: null,
        crew: null,
      });
      continue;
    }

    const shared = rows.filter(([r]) => takesTurns(r)).map(([r]) => r.name);
    const sharedTime = rows
      .filter(([r]) => takesTurns(r))
      .reduce((s, [r, , rate]) => s + rate * r.production_time, 0);
    const nonSharedUnits = rows
      .filter(([r]) => !takesTurns(r))
      .reduce((s, [, u]) => s + u, 0);
    const used = Math.min(owned, nonSharedUnits + Math.max(0, Math.ceil(sharedTime - 1e-6)));

    for (const [recipe, units, rate] of rows) {
      let reason = usesOf(recipe);
      if (takesTurns(recipe)) {
        const others = shared.filter((n) => n !== recipe.name);
        if (others.length > 0) {
          reason = `${reason}; takes turns with ${others.join(', ')}`;
        }
      }
      if (recipe.name.endsWith(UNCOVERED_SUFFIX)) {
        const base = all.get(baseItemName(recipe.name))?.environment ?? null;
        const speed = (base ? (uncoveredEfficiency(base) ?? 1) : 1) * 100;
        const wants = base ?? 'its environment';
        reason = `${reason}; grown without ${wants} at ${speed.toFixed(0)}% speed`;
      }
      const needsBusy =
        !grower ||
        recipe.crew != null ||
        recipe.season?.currency_per_day != null ||
        recipe.season?.max_plots != null ||
        recipe.season?.max_harvests_per_day != null;
      coin_items.push({
        item_name: baseItemName(recipe.name),
        facility,
        facility_count: units,
        status: 'producing',
        reason,
        is_grower: grower,
        cycle_time: recipe.production_time,
        environment: grower ? (recipe.environment ?? null) : null,
        busy_units: needsBusy ? Math.min(units, rate * recipe.production_time) : null,
        crew: recipe.crew ?? null,
      });
    }

    if (owned > used) {
      coin_items.push({
        item_name: null,
        facility,
        facility_count: owned - used,
        status: 'idle',
        reason: 'No further profitable use found',
        is_grower: grower,
        cycle_time: null,
        environment: null,
        busy_units: null,
        crew: null,
      });
    }
  }

  const income_streams: PlanProduct[] = [];
  for (const [name, units] of exact.sold) {
    const item = resolvePooledItem(name, all);
    if (!item || item.sell_currency !== currency) continue;
    income_streams.push({
      item_name: name,
      facility: item.facility,
      sell_value: item.sell_value,
      rate_per_second: units * item.sell_value,
      units_per_second: units,
      lead_time: itemLeadTime(item.name, all),
      total_units: 0,
      total_value: 0,
    });
  }

  if (currency === 'coins') {
    const { perUnit, total } = seedCostsByItem(exact, all);
    let assigned = 0;
    for (const stream of income_streams) {
      const cost = stream.units_per_second * (perUnit.get(stream.item_name) ?? 0);
      stream.rate_per_second -= cost;
      assigned += cost;
    }
    const rest = total - assigned;
    if (rest > 1e-9 && income_streams.length > 0) {
      let biggest = income_streams[0];
      for (const s of income_streams) {
        if (s.rate_per_second > biggest.rate_per_second) biggest = s;
      }
      biggest.rate_per_second -= rest;
    }
  }

  const byproduct_rates: Array<[string, number, number]> = [];
  for (const [name, units] of exact.units) {
    const recipe = all.get(name);
    if (!recipe?.byproduct) continue;
    const [resource, amount] = recipe.byproduct;
    const rate = (units * amount) / recipe.production_time;
    byproduct_rates.push([resource, rate, itemLeadTime(name, all)]);
  }

  const environment_assignments: EnvironmentAssignment[] = [];
  if (!options?.skipLayouts) {
    // Environment layouts trimmed to plots actually used
    const stillNeeded = new Map<string, number>();
    for (const [name, units] of exact.units) {
      const recipe = all.get(name);
      if (recipe?.environment) {
        const k = `${recipe.facility}\0${recipe.environment}`;
        stillNeeded.set(k, (stillNeeded.get(k) ?? 0) + units);
      }
    }

    const toFp = (p: Placement): FacilityPlacement => ({
      facility: p.facility,
      x: p.x,
      y: p.y,
      size: p.size,
    });

    const pairAssignments: EnvironmentAssignment[] = [];
    for (const pair of exact.pairs) {
      const sizes = pairSizesOf(pair.buildings[0], pair.buildings[1]);
      const supports = (building: string, mode: string) =>
        ENVIRONMENT_BUILDINGS.some(([name, modes]) => name === building && modes.includes(mode));

      for (let u = 0; u < pair.count; u++) {
        const used: [Array<[string, number]>, Array<[string, number]>, Array<[string, number]>] = [
          [],
          [],
          [],
        ];
        for (let zone = 0; zone < 3; zone++) {
          const mode = pair.zone_modes[zone];
          if (!mode) continue;
          for (const [facility, cov] of pair.zone_covers[zone]) {
            const k = `${facility}\0${mode}`;
            const left = stillNeeded.get(k) ?? 0;
            const take = Math.min(cov, left);
            stillNeeded.set(k, left - take);
            if (take > 0) used[zone].push([facility, take]);
          }
        }

        const holds = (z: number) => used[z].reduce((s, [, n]) => s + n, 0) > 0;
        const zonesUsed = [0, 1, 2].filter((z) => holds(z));
        if (zonesUsed.length === 0) break;

        const typesSet = new Set<string>();
        for (const zoneArr of used) {
          for (const [f] of zoneArr) typesSet.add(f);
        }
        const types = [...typesSet].sort();
        const counts: [number[], number[], number[]] = [
          types.map((f) => used[0].find(([n]) => n === f)?.[1] ?? 0),
          types.map((f) => used[1].find(([n]) => n === f)?.[1] ?? 0),
          types.map((f) => used[2].find(([n]) => n === f)?.[1] ?? 0),
        ];
        const getPlain = () =>
          pairLayoutFor(sizes, types, pair.offset, counts) ?? [[], [], []];

        let apart: Array<[number, string, string]> | null = null;
        if (zonesUsed.length < 3) {
          const wanted = zonesUsed
            .map((z): [number, string | null] => [z, pair.zone_modes[z]])
            .filter((x): x is [number, string] => x[1] !== null);
          const buildings = [pair.buildings[0], pair.buildings[1]];
          for (const order of [
            [0, 1],
            [1, 0],
          ]) {
            const mapped: Array<[number, string, string]> = [];
            let ok = true;
            for (let i = 0; i < wanted.length; i++) {
              const [zone, mode] = wanted[i];
              const bld = buildings[order[i]];
              if (!supports(bld, mode)) {
                ok = false;
                break;
              }
              mapped.push([zone, bld, mode]);
            }
            if (ok) {
              apart = mapped;
              break;
            }
          }
        }

        if (apart) {
          for (const [zone, building, mode] of apart) {
            const tidy = tidyLayout(buildingSize(building), used[zone]);
            const layout = (tidy ?? getPlain()[zone]).map(toFp);
            pairAssignments.push({
              building,
              mode,
              units: 1,
              covered: used[zone],
              layouts: [layout.map((p) => ({ ...p }))],
              partner: null,
              zone: null,
              pair_modes: null,
            });
          }
          continue;
        }

        const layouts = tidyPairLayout(sizes, types, pair.offset, counts) ?? getPlain();
        for (let zone = 0; zone < 3; zone++) {
          const mode = pair.zone_modes[zone];
          if (!mode || !holds(zone)) continue;
          const layout = layouts[zone].map(toFp);
          pairAssignments.push({
            building: pair.buildings[0],
            mode,
            units: 1,
            covered: used[zone],
            layouts: [layout.map((p) => ({ ...p }))],
            partner: [pair.buildings[1], pair.offset.dx, pair.offset.dy],
            zone,
            pair_modes: [pair.modes[0], pair.modes[1]],
          });
        }
      }
    }

    const singleAssignments: EnvironmentAssignment[] = [];
    for (const env of exact.environment) {
      const layouts: FacilityPlacement[][] = [];
      const covered: Array<[string, number]> = [];
      const center = buildingSize(env.building) / 2.0;
      const nearestFirst = [...env.option.layout].sort((a, b) => {
        const da = (a.x + a.size / 2 - center) ** 2 + (a.y + a.size / 2 - center) ** 2;
        const db = (b.x + b.size / 2 - center) ** 2 + (b.y + b.size / 2 - center) ** 2;
        return da - db;
      });

      for (let u = 0; u < env.count; u++) {
        let layout: FacilityPlacement[] = [];
        for (const placement of nearestFirst) {
          const k = `${placement.facility}\0${env.mode}`;
          const need = stillNeeded.get(k) ?? 0;
          if (need === 0) continue;
          stillNeeded.set(k, need - 1);
          const found = covered.find(([f]) => f === placement.facility);
          if (found) found[1] += 1;
          else covered.push([placement.facility, 1]);
          layout.push(toFp(placement));
        }
        const here: Array<[string, number]> = [];
        for (const p of layout) {
          const found = here.find(([f]) => f === p.facility);
          if (found) found[1] += 1;
          else here.push([p.facility, 1]);
        }
        const tidy = tidyLayout(buildingSize(env.building), here);
        if (tidy) {
          layout = tidy.map(toFp);
        }
        layouts.push(layout);
      }

      if (covered.length > 0) {
        singleAssignments.push({
          building: env.building,
          mode: env.mode,
          units: env.count,
          covered,
          layouts,
          partner: null,
          zone: null,
          pair_modes: null,
        });
      }
    }

    environment_assignments.push(...singleAssignments, ...pairAssignments);
  }

  return {
    currency,
    rate_per_second: exact.rate_per_second,
    income_streams,
    coin_items,
    byproduct_rates,
    environment_assignments,
    candidates_evaluated: exact.recipe_rates.size,
    trial_solves: exact.nodes,
  };
}
