// Ported faithfully from core-engine
// Provides efficiency computation, continuous LP + 2D coverage heuristic planner,
// goal ETA/production timeline, and bottleneck analysis.

import {
  ENVIRONMENT_BUILDING_SIZES,
  Placement,
  buildingSize,
  solveBuildingPacking,
} from './coverage';
import { LpModelBuilder } from './lpSolver';
import {
  ENVIRONMENT_BUILDINGS,
  ENVIRONMENT_GATED_FACILITIES,
  EnvironmentAssignment,
  FacilityCounts,
  FacilityPlacement,
  GoalResult,
  ModuleLevels,
  PlanProduct,
  PlanStep,
  ProductionEfficiency,
  ProductionItem,
  ProductionPlan,
  QUICK_PREFIX,
  SeedRequirement,
  baseItemName,
  canonicalBaseItemName,
} from './models';

export function byproductResourceName(target: string): string | null {
  switch (target) {
    case 'wood_blocks':
      return 'Wood Blocks';
    case 'mineral_sand':
      return 'Mineral Sand';
    default:
      return null;
  }
}

export function itemLeadTime(
  name: string,
  itemMap: Map<string, ProductionItem>,
  depth = 0,
): number {
  if (depth > 8) return 0;
  const canon = canonicalBaseItemName(name);
  const item =
    itemMap.get(name) ??
    itemMap.get(canon) ??
    itemMap.get(`${QUICK_PREFIX}${canon}`);
  if (!item) return 0;
  if (!item.raw_materials) {
    return item.production_time;
  }
  let maxIngredientLead = 0;
  for (const m of item.raw_materials) {
    const l = itemLeadTime(m, itemMap, depth + 1);
    if (l > maxIngredientLead) maxIngredientLead = l;
  }
  return maxIngredientLead + item.production_time;
}

export function directConsumer(
  root: string,
  target: string,
  itemMap: Map<string, ProductionItem>,
  depth = 0,
): string | null {
  if (depth > 8) return null;
  const rawMats = itemMap.get(root)?.raw_materials;
  if (!rawMats) return null;
  const strippedTarget = target.startsWith('quick_') ? target.slice(6) : null;
  if (rawMats.some((m) => m === target || (strippedTarget !== null && m === strippedTarget))) {
    return root;
  }
  for (const m of rawMats) {
    const found = directConsumer(m, target, itemMap, depth + 1);
    if (found) return found;
  }
  return null;
}

function selectBestRawVariant(
  name: string,
  itemMap: Map<string, ProductionItem>,
  facilityCounts: FacilityCounts,
  moduleLevels: ModuleLevels,
): ProductionItem | undefined {
  const canon = canonicalBaseItemName(name);
  const candidateNames = new Set([name, canon, `${QUICK_PREFIX}${canon}`]);
  const feasible: ProductionItem[] = [];

  for (const candName of candidateNames) {
    const cand = itemMap.get(candName);
    if (!cand || cand.production_time <= 0) continue;
    const canUse =
      !cand.module_requirement ||
      moduleLevels.canUse(cand.module_requirement[0], cand.module_requirement[1]);
    const canProduce = facilityCounts.canProduce(cand.facility, cand.facility_level);
    if (canUse && canProduce) {
      feasible.push(cand);
    }
  }

  if (feasible.length > 0) {
    feasible.sort((a, b) => {
      const capA = facilityCounts.capacityAtLevel(a.facility, a.facility_level);
      const capB = facilityCounts.capacityAtLevel(b.facility, b.facility_level);
      const capRateA = (capA * (a.yield_amount || 1)) / a.production_time;
      const capRateB = (capB * (b.yield_amount || 1)) / b.production_time;
      if (Math.abs(capRateB - capRateA) > 1e-12) return capRateB - capRateA;

      const unitRateA = (a.yield_amount || 1) / a.production_time;
      const unitRateB = (b.yield_amount || 1) / b.production_time;
      if (Math.abs(unitRateB - unitRateA) > 1e-12) return unitRateB - unitRateA;

      const unitCostA = (a.cost ?? 0) / (a.yield_amount || 1);
      const unitCostB = (b.cost ?? 0) / (b.yield_amount || 1);
      if (Math.abs(unitCostA - unitCostB) > 1e-12) return unitCostA - unitCostB;

      return a.production_time - b.production_time;
    });
    return feasible[0];
  }

  return itemMap.get(name) ?? itemMap.get(canon) ?? itemMap.get(`${QUICK_PREFIX}${canon}`);
}

function resolveRawMaterial(
  name: string,
  itemMap: Map<string, ProductionItem>,
  facilityCounts: FacilityCounts,
  moduleLevels: ModuleLevels,
): ProductionItem | undefined {
  return selectBestRawVariant(name, itemMap, facilityCounts, moduleLevels);
}

function accumulateDemand(
  item: ProductionItem,
  ratio: number,
  itemMap: Map<string, ProductionItem>,
  facilityCounts: FacilityCounts,
  moduleLevels: ModuleLevels,
  demand: Map<string, number>,
  depth: number,
): void {
  if (depth > 8) return;
  const key = `${item.facility}\0${item.name}`;
  demand.set(key, (demand.get(key) ?? 0) + ratio * item.production_time);
  if (!item.raw_materials) return;
  const requiredAmounts = item.required_amount ?? [];
  for (let i = 0; i < item.raw_materials.length; i++) {
    const rawMat = item.raw_materials[i];
    const resolved = resolveRawMaterial(rawMat, itemMap, facilityCounts, moduleLevels);
    if (!resolved) continue;
    const reqPerBatch = requiredAmounts[i] ?? 1;
    if (reqPerBatch <= 0) continue;
    const subRatio = (ratio * reqPerBatch) / resolved.yield_amount;
    accumulateDemand(resolved, subRatio, itemMap, facilityCounts, moduleLevels, demand, depth + 1);
  }
}

function computeResourceDemand(
  item: ProductionItem,
  itemMap: Map<string, ProductionItem>,
  facilityCounts: FacilityCounts,
  moduleLevels: ModuleLevels,
): Array<[string, string, number]> {
  const map = new Map<string, number>();
  accumulateDemand(item, 1.0, itemMap, facilityCounts, moduleLevels, map, 0);
  const out: Array<[string, string, number]> = [];
  for (const [key, util] of map) {
    const [facility, itemName] = key.split('\0');
    out.push([facility, itemName, util]);
  }
  return out;
}

function batchRateBound(
  demand: Array<[string, string, number]>,
  facilityCounts: FacilityCounts,
  itemMap: Map<string, ProductionItem>,
): number {
  const itemLevel = (name: string) => itemMap.get(name)?.facility_level ?? 1;
  const thresholdsByFac = new Map<string, Set<number>>();
  for (const [facility, itemName] of demand) {
    let set = thresholdsByFac.get(facility);
    if (!set) {
      set = new Set();
      thresholdsByFac.set(facility, set);
    }
    set.add(itemLevel(itemName));
  }
  const sortedFacs = [...thresholdsByFac.keys()].sort();
  let bound = Infinity;
  for (const facility of sortedFacs) {
    const thresholds = [...(thresholdsByFac.get(facility) ?? [])].sort((a, b) => a - b);
    for (const threshold of thresholds) {
      let util = 0;
      for (const [f, itemName, u] of demand) {
        if (f === facility && itemLevel(itemName) >= threshold) {
          util += u;
        }
      }
      if (util <= 0) continue;
      const cap = facilityCounts.capacityAtLevel(facility, threshold);
      bound = Math.min(bound, cap / util);
    }
  }
  return bound;
}

interface ItemRequirements {
  total_time: number;
  total_energy: number | null;
  total_cost: number;
  raw_names: string[];
  primary_facility: string | null;
  all_facilities: Set<string>;
  intermediate_steps: Array<[string, string, number]>;
  is_valid: boolean;
}

function calculateItemRequirements(
  itemName: string,
  requiredAmount: number,
  itemMap: Map<string, ProductionItem>,
  facilityCounts: FacilityCounts,
  moduleLevels: ModuleLevels,
  visited: Set<string>,
): ItemRequirements {
  const invalid = (): ItemRequirements => ({
    total_time: 0,
    total_energy: null,
    total_cost: 0,
    raw_names: [],
    primary_facility: null,
    all_facilities: new Set(),
    intermediate_steps: [],
    is_valid: false,
  });

  const canonName = canonicalBaseItemName(itemName);
  if (visited.has(canonName)) return invalid();

  const item = selectBestRawVariant(itemName, itemMap, facilityCounts, moduleLevels);
  if (!item) return invalid();
  const actualName = canonName;
  if (!facilityCounts.canProduce(item.facility, item.facility_level)) return invalid();
  if (item.module_requirement && !moduleLevels.canUse(item.module_requirement[0], item.module_requirement[1])) {
    return invalid();
  }

  visited.add(actualName);
  let result: ItemRequirements;

  if (item.raw_materials) {
    const requiredAmounts = item.required_amount ?? [];
    let maxIngredientTime = 0;
    let totalIngredientEnergy: number | null = null;
    let totalIngredientCost = 0;
    const allRawNames: string[] = [];
    let primaryFacility: string | null = null;
    const allFacilities = new Set<string>([item.facility]);
    const intermediateSteps: Array<[string, string, number]> = [];
    const batchesNeeded = Math.ceil(requiredAmount / item.yield_amount);

    for (let i = 0; i < item.raw_materials.length; i++) {
      const rawMat = item.raw_materials[i];
      const ingPerBatch = requiredAmounts[i] ?? 1;
      const ingReq = calculateItemRequirements(
        rawMat,
        ingPerBatch * batchesNeeded,
        itemMap,
        facilityCounts,
        moduleLevels,
        visited,
      );
      if (!ingReq.is_valid) {
        visited.delete(actualName);
        return invalid();
      }
      if (ingReq.total_time > maxIngredientTime) maxIngredientTime = ingReq.total_time;
      if (ingReq.total_energy !== null) {
        totalIngredientEnergy = (totalIngredientEnergy ?? 0) + ingReq.total_energy;
      }
      totalIngredientCost += ingReq.total_cost;
      allRawNames.push(...ingReq.raw_names);
      if (!primaryFacility) primaryFacility = ingReq.primary_facility;
      for (const f of ingReq.all_facilities) allFacilities.add(f);
      intermediateSteps.push(...ingReq.intermediate_steps);

      const matItem = resolveRawMaterial(rawMat, itemMap, facilityCounts, moduleLevels);
      if (matItem && matItem.raw_materials) {
        intermediateSteps.push([matItem.name, matItem.facility, ingPerBatch]);
      }
    }

    const procCap = facilityCounts.capacityAtLevel(item.facility, item.facility_level);
    const procTime = item.production_time * Math.ceil(batchesNeeded / Math.max(1, procCap));
    let totalEnergy: number | null = null;
    if (totalIngredientEnergy !== null && item.energy != null) {
      totalEnergy = totalIngredientEnergy + item.energy * batchesNeeded;
    } else if (totalIngredientEnergy !== null) {
      totalEnergy = totalIngredientEnergy;
    } else if (item.energy != null) {
      totalEnergy = item.energy * batchesNeeded;
    }

    result = {
      total_time: maxIngredientTime + procTime,
      total_energy: totalEnergy,
      total_cost: totalIngredientCost,
      raw_names: allRawNames,
      primary_facility: primaryFacility,
      all_facilities: allFacilities,
      intermediate_steps: intermediateSteps,
      is_valid: true,
    };
  } else {
    const facCount = facilityCounts.capacityAtLevel(item.facility, item.facility_level);
    const batchesNeeded = Math.ceil(requiredAmount / item.yield_amount);
    const parallelBatches = Math.ceil(batchesNeeded / Math.max(1, facCount));
    result = {
      total_time: item.production_time * parallelBatches,
      total_energy: item.energy ?? null ? item.energy! * batchesNeeded : null,
      total_cost: (item.cost ?? 0) * batchesNeeded,
      raw_names: [actualName],
      primary_facility: item.facility,
      all_facilities: new Set([item.facility]),
      intermediate_steps: [],
      is_valid: true,
    };
  }

  visited.delete(actualName);
  return result;
}

export function calculateEfficiencies(
  items: ProductionItem[],
  targetCurrency: string,
  facilityCounts: FacilityCounts,
  moduleLevels: ModuleLevels,
): ProductionEfficiency[] {
  const itemMap = new Map<string, ProductionItem>();
  for (const it of items) {
    itemMap.set(it.name, it);
  }

  const efficiencies: ProductionEfficiency[] = [];
  const targetByproduct = byproductResourceName(targetCurrency);

  for (const item of items) {
    if (!facilityCounts.canProduce(item.facility, item.facility_level)) continue;
    if (item.module_requirement && !moduleLevels.canUse(item.module_requirement[0], item.module_requirement[1])) {
      continue;
    }
    if (targetByproduct !== null) {
      if (!item.byproduct || item.byproduct[0] !== targetByproduct) continue;
    } else if (item.sell_currency !== targetCurrency) {
      continue;
    }

    let totalTime = 0;
    let steadyStateTime = 0;
    let totalEnergy: number | null = null;
    let rawCost = 0;
    let requiresRaw: string | null = null;
    let rawFacility: string | null = null;
    let allFacilities = new Set<string>();
    let intermediateSteps: Array<[string, string, number]> = [];
    let rawMaterialDetails: Array<[string, number, number]> | null = null;
    let facilityDemand: Array<[string, string, number]> = [];

    if (item.raw_materials) {
      const reqAmounts = item.required_amount ?? [];
      let maxIngredientTime = 0;
      let totalIngredientEnergy: number | null = null;
      let totalIngredientCost = 0;
      const allRawNames: string[] = [];
      const collectedRawDetails: Array<[string, number, number, string]> = [];
      let skip = false;

      allFacilities.add(item.facility);

      for (let i = 0; i < item.raw_materials.length; i++) {
        const rawMat = item.raw_materials[i];
        const required = reqAmounts[i] ?? 1;
        const reqs = calculateItemRequirements(rawMat, required, itemMap, facilityCounts, moduleLevels, new Set());
        if (!reqs.is_valid) {
          skip = true;
          break;
        }
        if (reqs.total_time > maxIngredientTime) maxIngredientTime = reqs.total_time;
        if (reqs.total_energy !== null) {
          totalIngredientEnergy = (totalIngredientEnergy ?? 0) + reqs.total_energy;
        }
        totalIngredientCost += reqs.total_cost;
        allRawNames.push(...reqs.raw_names);
        if (!rawFacility) rawFacility = reqs.primary_facility;
        for (const f of reqs.all_facilities) allFacilities.add(f);
        intermediateSteps.push(...reqs.intermediate_steps);

        const matItem = resolveRawMaterial(rawMat, itemMap, facilityCounts, moduleLevels);
        if (matItem && matItem.raw_materials) {
          intermediateSteps.push([matItem.name, matItem.facility, required]);
        }
      }
      if (skip) continue;

      const procCap = facilityCounts.capacityAtLevel(item.facility, item.facility_level);
      const procTime = item.production_time / Math.max(1, procCap);

      for (let i = 0; i < item.raw_materials.length; i++) {
        const rawMat = item.raw_materials[i];
        const reqPerBatch = reqAmounts[i] ?? 1;
        const raw = resolveRawMaterial(rawMat, itemMap, facilityCounts, moduleLevels);
        if (raw) {
          collectedRawDetails.push([raw.name, reqPerBatch, raw.production_time, raw.facility]);
        }
      }

      facilityDemand = computeResourceDemand(item, itemMap, facilityCounts, moduleLevels);
      const batchesPerSec = batchRateBound(facilityDemand, facilityCounts, itemMap);
      steadyStateTime = batchesPerSec > 0 && Number.isFinite(batchesPerSec) ? 1.0 / batchesPerSec : Infinity;
      totalTime = maxIngredientTime + procTime;

      if (totalIngredientEnergy !== null && item.energy != null) {
        totalEnergy = totalIngredientEnergy + item.energy;
      } else if (totalIngredientEnergy !== null) {
        totalEnergy = totalIngredientEnergy;
      } else if (item.energy != null) {
        totalEnergy = item.energy;
      }

      const uniqueRawNames = [...new Set(allRawNames)];
      requiresRaw = uniqueRawNames.join('+');
      rawCost = totalIngredientCost;

      if (collectedRawDetails.length > 1) {
        const firstFac = collectedRawDetails[0][3];
        if (collectedRawDetails.every(([, , , f]) => f === firstFac)) {
          rawMaterialDetails = collectedRawDetails.map(([n, a, t]) => [n, a, t]);
        }
      }
    } else {
      const facCount = facilityCounts.capacityAtLevel(item.facility, item.facility_level);
      const timePerBatch = item.production_time;
      totalTime = timePerBatch / (item.yield_amount * Math.max(1, facCount));
      steadyStateTime = timePerBatch / Math.max(1, facCount);
      totalEnergy = item.energy ?? null;
      rawCost = item.cost ?? 0;
      allFacilities = new Set([item.facility]);
      facilityDemand = [[item.facility, item.name, item.production_time]];
    }

    const batchValue =
      targetByproduct !== null
        ? (item.byproduct ? item.byproduct[1] : 0)
        : item.sell_value * item.yield_amount - rawCost;

    const profitPerSecond = steadyStateTime > 0 && Number.isFinite(steadyStateTime)
      ? batchValue / steadyStateTime
      : 0;
    const profitPerEnergy = totalEnergy !== null ? (totalEnergy > 0 ? batchValue / totalEnergy : 0) : null;

    efficiencies.push({
      item: { ...item },
      batch_value: batchValue,
      profit_per_second: profitPerSecond,
      profit_per_energy: profitPerEnergy,
      total_time_per_unit: totalTime,
      total_energy_per_unit: totalEnergy,
      requires_raw: requiresRaw,
      raw_cost: rawCost,
      raw_facility: rawFacility,
      all_facilities: allFacilities,
      intermediate_steps: intermediateSteps,
      startup_time: totalTime,
      effective_profit_per_second: profitPerSecond,
      raw_material_details: rawMaterialDetails,
      facility_demand: facilityDemand,
    });
  }

  return efficiencies;
}

type CoverageWeights = Map<string, number>; // `${facility}\0${mode}` -> weight

function computeCoverageWeights(
  itemMap: Map<string, ProductionItem>,
  effs: ProductionEfficiency[],
): CoverageWeights {
  const weights = new Map<string, number>();
  for (const eff of effs) {
    if (eff.batch_value <= 0) continue;
    for (const [facility, itemName, util] of eff.facility_demand) {
      if (util <= 0) continue;
      if (!ENVIRONMENT_GATED_FACILITIES.some(([f]) => f === facility)) continue;
      const env = itemMap.get(itemName)?.environment;
      if (!env) continue;
      const modeValid = ENVIRONMENT_BUILDINGS.some(([, modes]) => modes.includes(env));
      if (!modeValid) continue;
      const key = `${facility}\0${env}`;
      const perPlot = eff.batch_value / util;
      if (perPlot > (weights.get(key) ?? 0)) {
        weights.set(key, perPlot);
      }
    }
  }
  return weights;
}

interface EnvCoverageResult {
  modeCounts: Map<string, number>; // `${building}\0${mode}` -> count
  placements: Map<string, Array<[Placement, number]>>; // mode -> placements
  layouts: Map<string, Placement[][]>; // mode -> building layouts
}

const packingCache = new Map<string, EnvCoverageResult>();
const allocationCache = new Map<string, Map<string, number>>();

function solveEnvironmentCoverage(
  weights: CoverageWeights,
  facilityCounts: FacilityCounts,
): EnvCoverageResult {
  const sortedWeights = [...weights.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const ownedKey = [
    ...ENVIRONMENT_BUILDING_SIZES.map(([b]) => facilityCounts.getCount(b)),
    ...ENVIRONMENT_GATED_FACILITIES.map(([f]) => facilityCounts.getCount(f)),
  ];
  const cacheKey = JSON.stringify([sortedWeights, ownedKey]);
  const hit = packingCache.get(cacheKey);
  if (hit) return hit;

  const modeCounts = new Map<string, number>();
  const placements = new Map<string, Array<[Placement, number]>>();
  const layouts = new Map<string, Placement[][]>();

  const facilityOwned: Array<[string, number]> = ENVIRONMENT_GATED_FACILITIES.map(([f]) => [
    f,
    facilityCounts.getCount(f),
  ]);

  for (const [building, modes] of ENVIRONMENT_BUILDINGS) {
    const owned = facilityCounts.getCount(building);
    if (owned === 0) continue;
    const weighted: Array<[string, string, number]> = [];
    for (const [key, w] of weights) {
      const [facType, mode] = key.split('\0');
      if (modes.includes(mode)) {
        weighted.push([facType, mode, w]);
      }
    }
    weighted.sort((a, b) => {
      if (b[2] !== a[2]) return b[2] - a[2];
      if (a[0] !== b[0]) return a[0].localeCompare(b[0]);
      return a[1].localeCompare(b[1]);
    });
    if (weighted.length === 0) continue;

    const solved = solveBuildingPacking(building, modes, weighted, owned, facilityOwned);
    for (const [[b, m], c] of solved.modeCounts) {
      modeCounts.set(`${b}\0${m}`, c);
    }
    for (const [m, pl] of solved.placements) {
      const prev = placements.get(m) ?? [];
      prev.push(...pl);
      placements.set(m, prev);
    }
    for (const [m, lo] of solved.layouts) {
      const prev = layouts.get(m) ?? [];
      prev.push(...lo);
      layouts.set(m, prev);
    }
  }

  const res = { modeCounts, placements, layouts };
  packingCache.set(cacheKey, res);
  return res;
}

function solveFacilityAllocation(
  itemMap: Map<string, ProductionItem>,
  effs: ProductionEfficiency[],
  facilityCounts: FacilityCounts,
  coverageBounds: Map<string, number>,
  byproductFloors: Array<[string, number]>,
): Map<string, number> {
  const cropLimitKey = [...itemMap.values()]
    .filter((it) => it.season && (it.season.max_plots != null || it.season.max_harvests_per_day != null))
    .map((it) => `${it.name}:${it.season?.max_plots ?? ''}:${it.season?.max_harvests_per_day ?? ''}`)
    .sort();
  const key = JSON.stringify({
    effs: effs.map((e) => [e.item.name, e.batch_value]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    cov: [...coverageBounds.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    fl: byproductFloors,
    cl: cropLimitKey,
  });
  const hit = allocationCache.get(key);
  if (hit) return new Map(hit);

  const builder = new LpModelBuilder('Maximize');
  const itemVars: Array<{ eff: ProductionEfficiency; varIdx: number }> = [];

  for (const eff of effs) {
    if (facilityCounts.getCount(eff.item.facility) === 0) continue;
    if (eff.batch_value <= 0) continue;
    const varIdx = builder.addVar(eff.batch_value, 0, Infinity, 'Continuous');
    itemVars.push({ eff, varIdx });
  }

  if (itemVars.length === 0) {
    return new Map();
  }

  const itemLevel = (name: string) => itemMap.get(name)?.facility_level ?? 1;
  const thresholdsByFac = new Map<string, Set<number>>();
  for (const { eff } of itemVars) {
    for (const [facility, itemName] of eff.facility_demand) {
      let set = thresholdsByFac.get(facility);
      if (!set) {
        set = new Set();
        thresholdsByFac.set(facility, set);
      }
      set.add(itemLevel(itemName));
    }
  }

  for (const facility of [...thresholdsByFac.keys()].sort()) {
    const thresholds = [...(thresholdsByFac.get(facility) ?? [])].sort((a, b) => a - b);
    for (const threshold of thresholds) {
      const capacity = facilityCounts.capacityAtLevel(facility, threshold);
      const terms: Array<[number, number]> = [];
      for (const { eff, varIdx } of itemVars) {
        let totalUtil = 0;
        for (const [f, itemName, u] of eff.facility_demand) {
          if (f === facility && itemLevel(itemName) >= threshold) {
            totalUtil += u;
          }
        }
        if (totalUtil > 0) terms.push([varIdx, totalUtil]);
      }
      if (terms.length > 0) {
        builder.addConstraint(terms, '<=', capacity);
      }
    }
  }

  for (const [facilityType] of ENVIRONMENT_GATED_FACILITIES) {
    const envsNeeded = new Set<string>();
    for (const { eff } of itemVars) {
      for (const [facility, itemName] of eff.facility_demand) {
        if (facility !== facilityType) continue;
        const env = itemMap.get(itemName)?.environment;
        if (env) envsNeeded.add(env);
      }
    }
    for (const env of [...envsNeeded].sort()) {
      const terms: Array<[number, number]> = [];
      for (const { eff, varIdx } of itemVars) {
        let totalUtil = 0;
        for (const [facility, itemName, u] of eff.facility_demand) {
          if (facility === facilityType && itemMap.get(itemName)?.environment === env) {
            totalUtil += u;
          }
        }
        if (totalUtil > 0) terms.push([varIdx, totalUtil]);
      }
      if (terms.length > 0) {
        const bound = coverageBounds.get(`${facilityType}\0${env}`) ?? 0;
        builder.addConstraint(terms, '<=', bound);
      }
    }
  }

  for (const [resource, floor] of byproductFloors) {
    if (floor <= 0) continue;
    const terms: Array<[number, number]> = [];
    for (const { eff, varIdx } of itemVars) {
      let coeff = 0;
      for (const [, itemName, util] of eff.facility_demand) {
        const it = itemMap.get(itemName);
        if (!it?.byproduct) continue;
        const [res, amt] = it.byproduct;
        if (res === resource && it.production_time > 0) {
          coeff += (util / it.production_time) * amt;
        }
      }
      if (coeff > 0) terms.push([varIdx, coeff]);
    }
    if (terms.length > 0) {
      builder.addConstraint(terms, '>=', floor * (1.0 - 1e-6));
    }
  }

  let seasonBudget: number | null = null;
  const seasonSpent: Array<[number, number]> = [];
  for (const { eff, varIdx } of itemVars) {
    let perDay = 0;
    for (const [, itemName, util] of eff.facility_demand) {
      const it = itemMap.get(itemName);
      if (!it?.season || it.season.seed_cost <= 0 || it.production_time <= 0) continue;
      if (it.season.currency_per_day != null) {
        seasonBudget = it.season.currency_per_day;
        perDay += (util / it.production_time) * 86_400 * it.season.seed_cost;
      }
    }
    if (perDay > 0) seasonSpent.push([varIdx, perDay]);
  }
  if (seasonBudget !== null && seasonSpent.length > 0) {
    builder.addConstraint(seasonSpent, '<=', seasonBudget);
  }

  const cropPlotTerms = new Map<string, { maxPlots: number | null; maxHarvestsPerDay: number | null; plotTerms: Array<[number, number]>; dayTerms: Array<[number, number]> }>();
  for (const { eff, varIdx } of itemVars) {
    const plotByCrop = new Map<string, number>();
    const dayByCrop = new Map<string, number>();
    for (const [, itemName, util] of eff.facility_demand) {
      const it = itemMap.get(itemName);
      if (!it?.season || it.production_time <= 0) continue;
      if (it.season.max_plots == null && it.season.max_harvests_per_day == null) continue;
      const cropKey = canonicalBaseItemName(it.name);
      let entry = cropPlotTerms.get(cropKey);
      if (!entry) {
        entry = { maxPlots: null, maxHarvestsPerDay: null, plotTerms: [], dayTerms: [] };
        cropPlotTerms.set(cropKey, entry);
      }
      if (it.season.max_plots != null) {
        entry.maxPlots = entry.maxPlots == null ? it.season.max_plots : Math.min(entry.maxPlots, it.season.max_plots);
      }
      if (it.season.max_harvests_per_day != null) {
        entry.maxHarvestsPerDay =
          entry.maxHarvestsPerDay == null
            ? it.season.max_harvests_per_day
            : Math.min(entry.maxHarvestsPerDay, it.season.max_harvests_per_day);
      }
      plotByCrop.set(cropKey, (plotByCrop.get(cropKey) ?? 0) + util);
      dayByCrop.set(cropKey, (dayByCrop.get(cropKey) ?? 0) + (util / it.production_time) * 86_400);
    }
    for (const [cropKey, p] of plotByCrop) {
      if (p > 0) cropPlotTerms.get(cropKey)?.plotTerms.push([varIdx, p]);
    }
    for (const [cropKey, d] of dayByCrop) {
      if (d > 0) cropPlotTerms.get(cropKey)?.dayTerms.push([varIdx, d]);
    }
  }
  for (const [, group] of [...cropPlotTerms.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (group.maxPlots != null && group.plotTerms.length > 0) {
      builder.addConstraint(group.plotTerms, '<=', group.maxPlots);
    }
    if (group.maxHarvestsPerDay != null && group.dayTerms.length > 0) {
      builder.addConstraint(group.dayTerms, '<=', group.maxHarvestsPerDay);
    }
  }

  const sol = builder.solve();
  if (!sol) {
    if (byproductFloors.length === 0) return new Map();
    return solveFacilityAllocation(itemMap, effs, facilityCounts, coverageBounds, []);
  }

  const out = new Map<string, number>();
  for (const { eff, varIdx } of itemVars) {
    const rate = sol.values[varIdx] ?? 0;
    if (rate > 1e-9) {
      out.set(eff.item.name, rate);
    }
  }
  allocationCache.set(key, new Map(out));
  return out;
}

function apportionCounts(fractions: number[], total: number, roundUp: boolean): number[] {
  const ideal = fractions.map((f) => f * total);
  const counts = ideal.map((v) => Math.floor(v));
  const sum = ideal.reduce((a, b) => a + b, 0);
  const target = roundUp ? Math.min(total, Math.ceil(sum)) : Math.round(sum);
  const base = counts.reduce((a, b) => a + b, 0);
  const remaining = Math.max(0, target - base);

  const order = ideal.map((_, i) => i).sort((a, b) => (ideal[b] - counts[b]) - (ideal[a] - counts[a]));
  for (let k = 0; k < remaining && k < order.length; k++) {
    counts[order[k]] += 1;
  }
  return counts;
}

function isGrowerFacility(items: ProductionItem[], name: string): boolean {
  return !items.some((it) => it.facility === name && it.raw_materials != null);
}

interface GrowerAssignment {
  units: Map<string, number>; // `${facility}\0${item}` -> count
  byChain: Map<string, number>; // `${facility}\0${chain}\0${item}` -> assigned
}

function buildEnvironmentAssignment(
  itemMap: Map<string, ProductionItem>,
  allocation: Map<string, number>,
  effByName: Map<string, ProductionEfficiency>,
  placements: Map<string, Array<[Placement, number]>>,
): Map<string, number> {
  const coverage = new Map<string, number>();
  for (const [mode, placed] of placements) {
    for (const [p, count] of placed) {
      const key = `${p.facility}\0${mode}`;
      coverage.set(key, (coverage.get(key) ?? 0) + count);
    }
  }

  const poolShares = new Map<string, Array<[string, string, number]>>();
  for (const [name, rate] of allocation) {
    const eff = effByName.get(name);
    if (!eff) continue;
    for (const [facility, itemName, util] of eff.facility_demand) {
      const env = itemMap.get(itemName)?.environment;
      if (!env) continue;
      const key = `${facility}\0${env}`;
      const poolTotal = coverage.get(key) ?? 0;
      if (poolTotal === 0) continue;
      const fraction = (util * rate) / poolTotal;
      if (fraction <= 0) continue;
      const list = poolShares.get(key) ?? [];
      list.push([name, itemName, fraction]);
      poolShares.set(key, list);
    }
  }

  const envAssignment = new Map<string, number>();
  for (const [poolKey, shares] of poolShares) {
    shares.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
    const fractions = shares.map(([, , f]) => f);
    const total = coverage.get(poolKey) ?? 0;
    const demandSum = fractions.reduce((a, b) => a + b, 0);
    const normalizer = Math.max(demandSum, 1.0);
    const counts = apportionCounts(fractions.map((f) => f / normalizer), total, false);
    const [facilityType] = poolKey.split('\0');
    shares.forEach(([chainName, itemName], idx) => {
      envAssignment.set(`${facilityType}\0${chainName}\0${itemName}`, counts[idx]);
    });
  }
  return envAssignment;
}

function buildGrowerAssignment(
  items: ProductionItem[],
  allocation: Map<string, number>,
  effByName: Map<string, ProductionEfficiency>,
  facilityCounts: FacilityCounts,
  envAssignment: Map<string, number>,
): GrowerAssignment {
  const growerShares = new Map<string, Array<[string, string, number]>>();
  for (const [name, rate] of allocation) {
    const eff = effByName.get(name);
    if (!eff) continue;
    for (const [facility, itemName, util] of eff.facility_demand) {
      if (!isGrowerFacility(items, facility)) continue;
      const cap = facilityCounts.getCount(facility);
      if (cap <= 0) continue;
      let fraction = (util * rate) / cap;
      const envCount = envAssignment.get(`${facility}\0${name}\0${itemName}`);
      if (envCount !== undefined) {
        fraction = Math.min(fraction, envCount / cap);
      }
      if (fraction <= 0) continue;
      const list = growerShares.get(facility) ?? [];
      list.push([name, itemName, fraction]);
      growerShares.set(facility, list);
    }
  }

  const units = new Map<string, number>();
  const byChain = new Map<string, number>();

  for (const [facility, shares] of growerShares) {
    const itemShareTotals = new Map<string, number>();
    for (const [, itemName, fraction] of shares) {
      itemShareTotals.set(itemName, (itemShareTotals.get(itemName) ?? 0) + fraction);
    }
    const sortedEntries = [...itemShareTotals.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    const cap = facilityCounts.getCount(facility);
    const counts = apportionCounts(sortedEntries.map(([, f]) => f), cap, false);
    const itemUnits = new Map<string, [number, number]>();
    sortedEntries.forEach(([itemName, fraction], idx) => {
      const c = counts[idx];
      itemUnits.set(itemName, [c, fraction * cap]);
      if (c > 0) units.set(`${facility}\0${itemName}`, c);
    });
    for (const [chainName, itemName, fraction] of shares) {
      const [c, demand] = itemUnits.get(itemName) ?? [0, 0];
      const wanted = fraction * cap;
      const scale = demand > 0 ? Math.min(c / demand, 1.0) : 0;
      byChain.set(`${facility}\0${chainName}\0${itemName}`, wanted * scale);
    }
  }

  return { units, byChain };
}

function finalRateFor(
  items: ProductionItem[],
  itemMap: Map<string, ProductionItem>,
  eff: ProductionEfficiency,
  continuousRate: number,
  growerAssignment: GrowerAssignment,
  envAssignment: Map<string, number>,
): number {
  let bound = continuousRate;
  for (const [facility, itemName, util] of eff.facility_demand) {
    if (!isGrowerFacility(items, facility) || util <= 0) continue;
    const assigned = growerAssignment.byChain.get(`${facility}\0${eff.item.name}\0${itemName}`) ?? 0;
    bound = Math.min(bound, assigned / util);
    const needsEnv = itemMap.get(itemName)?.environment != null;
    if (needsEnv) {
      const envAssigned = envAssignment.get(`${facility}\0${eff.item.name}\0${itemName}`) ?? 0;
      bound = Math.min(bound, envAssigned / util);
    }
  }
  return bound;
}

function totalFinalValue(
  items: ProductionItem[],
  itemMap: Map<string, ProductionItem>,
  allocation: Map<string, number>,
  effByName: Map<string, ProductionEfficiency>,
  growerAssignment: GrowerAssignment,
  envAssignment: Map<string, number>,
): number {
  let sum = 0;
  for (const [name, rate] of allocation) {
    const eff = effByName.get(name);
    if (!eff) continue;
    const fr = finalRateFor(items, itemMap, eff, rate, growerAssignment, envAssignment);
    if (fr > 0) sum += eff.batch_value * fr;
  }
  return sum;
}

function wholeUnits(units: number): number {
  return units <= 1e-9 ? 0 : Math.ceil(units - 1e-9);
}

type ProcessorUsageEntry = [ProductionEfficiency, string, number, number];

function buildProcessorUsage(
  items: ProductionItem[],
  itemMap: Map<string, ProductionItem>,
  allocation: Map<string, number>,
  effByName: Map<string, ProductionEfficiency>,
  facilityCounts: FacilityCounts,
  growerAssignment: GrowerAssignment,
  envAssignment: Map<string, number>,
): Map<string, ProcessorUsageEntry[]> {
  const usage = new Map<string, ProcessorUsageEntry[]>();
  for (const [name, continuousRate] of allocation) {
    const eff = effByName.get(name);
    if (!eff) continue;
    const rate = finalRateFor(items, itemMap, eff, continuousRate, growerAssignment, envAssignment);
    if (rate <= 0) continue;
    const ratePerSec = eff.batch_value * rate;
    for (const [facility, itemName, util] of eff.facility_demand) {
      if (isGrowerFacility(items, facility)) continue;
      if (facilityCounts.getCount(facility) <= 0) continue;
      const unitsNeeded = util * rate;
      if (unitsNeeded < 0.001) continue;
      const list = usage.get(facility) ?? [];
      list.push([eff, itemName, unitsNeeded, ratePerSec]);
      usage.set(facility, list);
    }
  }
  return usage;
}

function processorUsageFromRates(
  items: ProductionItem[],
  rates: Map<string, number>,
  effByName: Map<string, ProductionEfficiency>,
  facilityCounts: FacilityCounts,
): Map<string, ProcessorUsageEntry[]> {
  const usage = new Map<string, ProcessorUsageEntry[]>();
  for (const [name, rate] of rates) {
    const eff = effByName.get(name);
    if (!eff) continue;
    const ratePerSec = eff.batch_value * rate;
    for (const [facility, itemName, util] of eff.facility_demand) {
      if (isGrowerFacility(items, facility) || facilityCounts.getCount(facility) === 0) continue;
      const unitsNeeded = util * rate;
      if (unitsNeeded < 1e-6) continue;
      const list = usage.get(facility) ?? [];
      list.push([eff, itemName, unitsNeeded, ratePerSec]);
      usage.set(facility, list);
    }
  }
  return usage;
}

function dedicatedProcessorUnits(
  usage: Map<string, ProcessorUsageEntry[]>,
  facilityCounts: FacilityCounts,
): Map<string, number> {
  const units = new Map<string, number>();
  for (const [facility, list] of usage) {
    const sorted = [...list].sort((a, b) => b[3] - a[3] || a[1].localeCompare(b[1]));
    let remaining = facilityCounts.getCount(facility);
    for (const [, itemName, unitsNeeded] of sorted) {
      const give = Math.min(wholeUnits(unitsNeeded), remaining);
      remaining -= give;
      if (give > 0) {
        const key = `${facility}\0${itemName}`;
        units.set(key, (units.get(key) ?? 0) + give);
      }
    }
  }
  return units;
}

function poolGrowerUnits(
  items: ProductionItem[],
  effs: ProductionEfficiency[],
  facilityCounts: FacilityCounts,
  itemMap: Map<string, ProductionItem>,
  growerAssignment: GrowerAssignment,
  envAssignment: Map<string, number>,
): Map<string, number> {
  const units = new Map(growerAssignment.units);
  const covered = new Map<string, number>();
  for (const [key, count] of envAssignment) {
    const [fac, , itemName] = key.split('\0');
    const ck = `${fac}\0${itemName}`;
    covered.set(ck, (covered.get(ck) ?? 0) + count);
  }
  for (const [key, count] of units) {
    const [, itemName] = key.split('\0');
    if (itemMap.get(itemName)?.environment != null) {
      units.set(key, Math.min(count, covered.get(key) ?? 0));
    }
  }

  const facilities = [...new Set(items.map((i) => i.facility))].sort();
  for (const facility of facilities) {
    const owned = facilityCounts.getCount(facility);
    if (owned === 0 || !isGrowerFacility(items, facility)) continue;
    let used = 0;
    for (const [k, c] of units) {
      if (k.startsWith(`${facility}\0`)) used += c;
    }
    const idle = owned - used;
    if (idle <= 0) continue;

    let best: { eff: ProductionEfficiency; value: number } | null = null;
    for (const eff of effs) {
      if (eff.facility_demand.length !== 1) continue;
      const [f, itemName, util] = eff.facility_demand[0];
      const sellsItself = f === facility && itemName === eff.item.name && eff.item.facility === facility;
      const usable =
        eff.item.environment == null &&
        eff.item.raw_materials == null &&
        facilityCounts.capacityAtLevel(facility, eff.item.facility_level) >= owned;
      if (sellsItself && usable && util > 0 && eff.batch_value > 0) {
        const val = eff.batch_value / util;
        if (!best || val > best.value || (val === best.value && eff.item.name < best.eff.item.name)) {
          best = { eff, value: val };
        }
      }
    }
    if (best) {
      const k = `${facility}\0${best.eff.item.name}`;
      units.set(k, (units.get(k) ?? 0) + idle);
    }
  }

  for (const [k, c] of units) {
    if (c <= 0) units.delete(k);
  }
  return units;
}

function fillWholeUnits(
  items: ProductionItem[],
  itemMap: Map<string, ProductionItem>,
  effs: ProductionEfficiency[],
  facilityCounts: FacilityCounts,
  growerUnits: Map<string, number>,
  processorUnits: Map<string, number>,
): Map<string, number> {
  const itemLevel = (name: string) => itemMap.get(name)?.facility_level ?? 1;
  const spare = new Map<string, number>();
  for (const item of items) {
    if (spare.has(item.facility) || isGrowerFacility(items, item.facility)) continue;
    let claimed = 0;
    for (const [k, c] of processorUnits) {
      if (k.startsWith(`${item.facility}\0`)) claimed += c;
    }
    spare.set(item.facility, Math.max(0, facilityCounts.getCount(item.facility) - claimed));
  }

  const isNewHost = (fac: string, itemName: string) =>
    !isGrowerFacility(items, fac) && !processorUnits.has(`${fac}\0${itemName}`);

  const solveOnce = (
    banned: Set<string>,
    allowNew: boolean,
  ): Array<[ProductionEfficiency, number]> | null => {
    const builder = new LpModelBuilder('Maximize');
    const vars: Array<[ProductionEfficiency, number]> = [];
    const capped = new Map<string, Array<[number, number]>>();
    const newHosts = new Map<string, Array<[number, number]>>();

    for (const eff of effs) {
      if (
        eff.batch_value <= 0 ||
        banned.has(eff.item.name) ||
        facilityCounts.getCount(eff.item.facility) === 0
      ) {
        continue;
      }
      let ok = true;
      for (const [fac, itemName, util] of eff.facility_demand) {
        if (util <= 0) continue;
        const servable = isGrowerFacility(items, fac)
          ? growerUnits.has(`${fac}\0${itemName}`)
          : isNewHost(fac, itemName)
            ? allowNew &&
              (spare.get(fac) ?? 0) > 0 &&
              facilityCounts.capacityAtLevel(fac, itemLevel(itemName)) >= facilityCounts.getCount(fac)
            : true;
        if (!servable) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      const v = builder.addVar(eff.batch_value, 0, Infinity, 'Continuous');
      vars.push([eff, v]);
      for (const [fac, itemName, util] of eff.facility_demand) {
        if (util <= 0) continue;
        if (isNewHost(fac, itemName)) {
          const list = newHosts.get(fac) ?? [];
          list.push([v, util]);
          newHosts.set(fac, list);
        } else {
          const ck = `${fac}\0${itemName}`;
          const list = capped.get(ck) ?? [];
          list.push([v, util]);
          capped.set(ck, list);
        }
      }
    }

    if (vars.length === 0) return [];
    for (const [ck, terms] of capped) {
      const cap = growerUnits.get(ck) ?? processorUnits.get(ck) ?? 0;
      builder.addConstraint(terms, '<=', cap);
    }
    for (const [fac, terms] of newHosts) {
      builder.addConstraint(terms, '<=', spare.get(fac) ?? 0);
    }
    const sol = builder.solve();
    if (!sol) return null;
    return vars
      .map(([eff, v]): [ProductionEfficiency, number] => [eff, sol.values[v] ?? 0])
      .filter(([, r]) => r > 1e-9);
  };

  const toMap = (rates: Array<[ProductionEfficiency, number]>) => {
    const m = new Map<string, number>();
    for (const [eff, r] of rates) m.set(eff.item.name, r);
    return m;
  };

  const banned = new Set<string>();
  for (let pass = 0; pass < 32; pass++) {
    const rates = solveOnce(banned, true);
    if (!rates) break;
    const newUnits = new Map<string, number>();
    for (const [eff, rate] of rates) {
      for (const [fac, itemName, util] of eff.facility_demand) {
        if (util > 0 && isNewHost(fac, itemName)) {
          const k = `${fac}\0${itemName}`;
          newUnits.set(k, (newUnits.get(k) ?? 0) + util * rate);
        }
      }
    }
    const needed = new Map<string, number>();
    for (const [k, u] of newUnits) {
      const [fac] = k.split('\0');
      needed.set(fac, (needed.get(fac) ?? 0) + wholeUnits(u));
    }
    const crowded = [...needed.entries()]
      .filter(([fac, n]) => n > (spare.get(fac) ?? 0))
      .map(([fac]) => fac);
    if (crowded.length === 0) return toMap(rates);

    let victim: [ProductionEfficiency, number] | null = null;
    for (const entry of rates) {
      const [eff] = entry;
      if (!eff.facility_demand.some(([f, i, u]) => u > 0 && crowded.includes(f) && isNewHost(f, i))) {
        continue;
      }
      if (
        !victim ||
        eff.batch_value * entry[1] < victim[0].batch_value * victim[1] ||
        (eff.batch_value * entry[1] === victim[0].batch_value * victim[1] && eff.item.name < victim[0].item.name)
      ) {
        victim = entry;
      }
    }
    if (!victim) break;
    banned.add(victim[0].item.name);
  }
  const fallback = solveOnce(new Set(), false);
  return fallback ? toMap(fallback) : new Map();
}

function solveEnvAndAllocation(
  items: ProductionItem[],
  itemMap: Map<string, ProductionItem>,
  effs: ProductionEfficiency[],
  facilityCounts: FacilityCounts,
  byproductFloors: Array<[string, number]>,
  state: { trialCount: number },
  onProgress?: (count: number) => void,
): {
  coverage: EnvCoverageResult;
  coverageBounds: Map<string, number>;
  candidates: ProductionEfficiency[];
} | null {
  let coverageWeights = computeCoverageWeights(itemMap, effs);
  let refinedOnce = false;

  while (true) {
    const coverage = solveEnvironmentCoverage(coverageWeights, facilityCounts);
    const coverageBounds = new Map<string, number>();
    for (const [mode, placed] of coverage.placements) {
      for (const [p, count] of placed) {
        const k = `${p.facility}\0${mode}`;
        coverageBounds.set(k, (coverageBounds.get(k) ?? 0) + count);
      }
    }

    const excluded = new Set<string>();
    const MAX_MARGINAL_EXCLUSIONS = 20;
    let marginalExclusions = 0;
    let settledCandidates: ProductionEfficiency[] = [];

    while (true) {
      const trial = effs.filter((e) => !excluded.has(e.item.name));
      const trialAlloc = solveFacilityAllocation(itemMap, trial, facilityCounts, coverageBounds, byproductFloors);
      state.trialCount += 1;
      onProgress?.(state.trialCount);
      if (trialAlloc.size === 0) return null;

      const trialEffByName = new Map(trial.map((e) => [e.item.name, e]));
      const trialEnv = buildEnvironmentAssignment(itemMap, trialAlloc, trialEffByName, coverage.placements);
      const trialGrowers = buildGrowerAssignment(items, trialAlloc, trialEffByName, facilityCounts, trialEnv);

      const stranded: string[] = [];
      for (const [name, rate] of trialAlloc) {
        const eff = trialEffByName.get(name)!;
        if (finalRateFor(items, itemMap, eff, rate, trialGrowers, trialEnv) <= 0) {
          stranded.push(name);
        }
      }

      const procUsage = buildProcessorUsage(
        items,
        itemMap,
        trialAlloc,
        trialEffByName,
        facilityCounts,
        trialGrowers,
        trialEnv,
      );
      const contentionLosers: string[] = [];
      for (const [facility, contributors] of procUsage) {
        const owned = facilityCounts.getCount(facility);
        const hopsPerChain = new Map<string, [number, number]>();
        for (const [eff, , , ratePerSec] of contributors) {
          const prev = hopsPerChain.get(eff.item.name) ?? [0, ratePerSec];
          prev[0] += 1;
          hopsPerChain.set(eff.item.name, prev);
        }
        const sorted = [...hopsPerChain.entries()]
          .map(([name, [hops, r]]): [string, number, number] => [name, hops, r])
          .sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0]));
        let remaining = owned;
        for (const [chainName, hops] of sorted) {
          if (hops <= remaining) {
            remaining -= hops;
          } else {
            contentionLosers.push(chainName);
          }
        }
      }

      if (stranded.length > 0 || contentionLosers.length > 0) {
        for (const s of stranded) excluded.add(s);
        for (const c of contentionLosers) excluded.add(c);
        continue;
      }

      if (marginalExclusions >= MAX_MARGINAL_EXCLUSIONS) {
        settledCandidates = trial;
        break;
      }

      const currentTotal = totalFinalValue(items, itemMap, trialAlloc, trialEffByName, trialGrowers, trialEnv);
      const itemsPerFacility = new Map<string, Set<string>>();
      for (const [key, count] of trialGrowers.byChain) {
        if (count <= 1e-9) continue;
        const [fac, , itemName] = key.split('\0');
        const set = itemsPerFacility.get(fac) ?? new Set();
        set.add(itemName);
        itemsPerFacility.set(fac, set);
      }
      const contestedFacs = new Set(
        [...itemsPerFacility.entries()].filter(([, s]) => s.size > 1).map(([f]) => f),
      );
      const sharingSet = new Set<string>();
      for (const [key, count] of trialGrowers.byChain) {
        if (count <= 1e-9) continue;
        const [fac, chainName] = key.split('\0');
        if (contestedFacs.has(fac)) sharingSet.add(chainName);
      }
      const sharingCandidates = [...sharingSet].sort();

      let improved = false;
      for (const candidate of sharingCandidates) {
        const testExcluded = new Set(excluded);
        testExcluded.add(candidate);
        const testTrial = effs.filter((e) => !testExcluded.has(e.item.name));
        const testAlloc = solveFacilityAllocation(itemMap, testTrial, facilityCounts, coverageBounds, byproductFloors);
        if (testAlloc.size === 0) continue;
        const testEffByName = new Map(testTrial.map((e) => [e.item.name, e]));
        const testEnv = buildEnvironmentAssignment(itemMap, testAlloc, testEffByName, coverage.placements);
        const testGrowers = buildGrowerAssignment(items, testAlloc, testEffByName, facilityCounts, testEnv);
        const testTotal = totalFinalValue(items, itemMap, testAlloc, testEffByName, testGrowers, testEnv);
        if (testTotal > currentTotal + 1e-9) {
          excluded.add(candidate);
          marginalExclusions += 1;
          improved = true;
          break;
        }
      }
      if (improved) continue;

      settledCandidates = trial;
      break;
    }

    if (refinedOnce) {
      return { coverage, coverageBounds, candidates: settledCandidates };
    }

    const passAlloc = solveFacilityAllocation(
      itemMap,
      settledCandidates,
      facilityCounts,
      coverageBounds,
      byproductFloors,
    );
    const passEffByName = new Map(settledCandidates.map((e) => [e.item.name, e]));
    const passEnv = buildEnvironmentAssignment(itemMap, passAlloc, passEffByName, coverage.placements);
    const passGrowers = buildGrowerAssignment(items, passAlloc, passEffByName, facilityCounts, passEnv);
    const producing = settledCandidates.filter((eff) => {
      const r = passAlloc.get(eff.item.name) ?? 0;
      return finalRateFor(items, itemMap, eff, r, passGrowers, passEnv) > 0;
    });

    const refinedWeights = computeCoverageWeights(itemMap, producing);
    refinedOnce = true;

    const sameWeights =
      refinedWeights.size === coverageWeights.size &&
      [...refinedWeights.entries()].every(([k, v]) => coverageWeights.get(k) === v);
    if (sameWeights) {
      return { coverage, coverageBounds, candidates: settledCandidates };
    }
    coverageWeights = refinedWeights;
  }
}

export function findProductionPlan(
  items: ProductionItem[],
  currency: string,
  facilityCounts: FacilityCounts,
  moduleLevels: ModuleLevels,
  prioritizeByproducts: boolean,
): ProductionPlan | null {
  return findProductionPlanWithProgress(items, currency, facilityCounts, moduleLevels, prioritizeByproducts);
}

export function findProductionPlanWithProgress(
  items: ProductionItem[],
  currency: string,
  facilityCounts: FacilityCounts,
  moduleLevels: ModuleLevels,
  prioritizeByproducts: boolean,
  onProgress?: (count: number) => void,
): ProductionPlan | null {
  packingCache.clear();
  allocationCache.clear();

  const itemMap = new Map<string, ProductionItem>();
  for (const it of items) itemMap.set(it.name, it);

  const effs = calculateEfficiencies(items, currency, facilityCounts, moduleLevels);

  const byproductFloors: Array<[string, number]> = [];
  if (prioritizeByproducts && byproductResourceName(currency) === null) {
    const weights = computeCoverageWeights(itemMap, effs);
    const cov = solveEnvironmentCoverage(weights, facilityCounts);
    const covBounds = new Map<string, number>();
    for (const [mode, placed] of cov.placements) {
      for (const [p, c] of placed) {
        const k = `${p.facility}\0${mode}`;
        covBounds.set(k, (covBounds.get(k) ?? 0) + c);
      }
    }
    for (const [target, resource] of [
      ['wood_blocks', 'Wood Blocks'],
      ['mineral_sand', 'Mineral Sand'],
    ] as const) {
      const bEffs = calculateEfficiencies(items, target, facilityCounts, moduleLevels);
      const bAlloc = solveFacilityAllocation(itemMap, bEffs, facilityCounts, covBounds, []);
      const maxRate = bEffs.reduce((sum, e) => sum + e.batch_value * (bAlloc.get(e.item.name) ?? 0), 0);
      byproductFloors.push([resource, maxRate]);
    }
  }

  const state = { trialCount: 0 };
  const initial = solveEnvAndAllocation(items, itemMap, effs, facilityCounts, byproductFloors, state, onProgress);
  if (!initial) return null;

  let { coverage, coverageBounds, candidates } = initial;

  const totalEnvBuildings = ENVIRONMENT_BUILDINGS.reduce(
    (sum, [b]) => sum + facilityCounts.getCount(b),
    0,
  );
  const envExcluded = new Set<string>();

  if (totalEnvBuildings <= 12) {
    for (let round = 0; round < 3; round++) {
      const allocation = solveFacilityAllocation(itemMap, candidates, facilityCounts, coverageBounds, byproductFloors);
      state.trialCount += 1;
      onProgress?.(state.trialCount);
      const effByName = new Map(candidates.map((e) => [e.item.name, e]));
      const envAssign = buildEnvironmentAssignment(itemMap, allocation, effByName, coverage.placements);
      const growerAssign = buildGrowerAssignment(items, allocation, effByName, facilityCounts, envAssign);
      const currentTotal = totalFinalValue(items, itemMap, allocation, effByName, growerAssign, envAssign);

      const envModes = new Map<string, Set<string>>();
      for (const eff of effs) {
        for (const [fac, itemName] of eff.facility_demand) {
          if (!ENVIRONMENT_GATED_FACILITIES.some(([f]) => f === fac)) continue;
          const env = itemMap.get(itemName)?.environment;
          if (!env) continue;
          const set = envModes.get(eff.item.name) ?? new Set();
          set.add(env);
          envModes.set(eff.item.name, set);
        }
      }
      const modeCounts = new Map<string, Set<string>>();
      for (const [chain, modes] of envModes) {
        for (const m of modes) {
          const set = modeCounts.get(m) ?? new Set();
          set.add(chain);
          modeCounts.set(m, set);
        }
      }
      const contestedModes = [...modeCounts.entries()].filter(([, s]) => s.size > 1).map(([m]) => m);

      const trialCandidateSet = new Set<string>();
      for (const mode of contestedModes) {
        const touches = candidates.filter(
          (eff) => !envExcluded.has(eff.item.name) && (envModes.get(eff.item.name)?.has(mode) ?? false),
        );
        const producing = touches.filter((eff) => {
          const r = allocation.get(eff.item.name) ?? 0;
          return finalRateFor(items, itemMap, eff, r, growerAssign, envAssign) > 0;
        });
        if (producing.length > 0) {
          for (const e of producing) trialCandidateSet.add(e.item.name);
        } else if (touches.length > 0) {
          touches.sort((a, b) => a.item.name.localeCompare(b.item.name));
          trialCandidateSet.add(touches[0].item.name);
        }
      }

      const procChains = new Map<string, Set<string>>();
      for (const eff of effs) {
        for (const [fac, , util] of eff.facility_demand) {
          if (util <= 0 || isGrowerFacility(items, fac)) continue;
          const set = procChains.get(fac) ?? new Set();
          set.add(eff.item.name);
          procChains.set(fac, set);
        }
      }
      for (const [fac, chains] of procChains) {
        if (chains.size <= 1) continue;
        for (const eff of candidates) {
          if (
            !envExcluded.has(eff.item.name) &&
            eff.facility_demand.some(([f, , u]) => f === fac && u > 0) &&
            (allocation.get(eff.item.name) ?? 0) > 0
          ) {
            trialCandidateSet.add(eff.item.name);
          }
        }
      }

      const trialCandidates = [...trialCandidateSet].sort();
      let bestExcl: {
        total: number;
        names: string[];
        coverage: EnvCoverageResult;
        coverageBounds: Map<string, number>;
        candidates: ProductionEfficiency[];
      } | null = null;

      const trySet = (names: string[]) => {
        const testExcl = new Set(envExcluded);
        for (const n of names) testExcl.add(n);
        const testEffs = effs.filter((e) => !testExcl.has(e.item.name));
        const res = solveEnvAndAllocation(items, itemMap, testEffs, facilityCounts, byproductFloors, state, onProgress);
        if (!res) return;
        const tAlloc = solveFacilityAllocation(itemMap, res.candidates, facilityCounts, res.coverageBounds, byproductFloors);
        state.trialCount += 1;
        onProgress?.(state.trialCount);
        const tEffByName = new Map(res.candidates.map((e) => [e.item.name, e]));
        const tEnv = buildEnvironmentAssignment(itemMap, tAlloc, tEffByName, res.coverage.placements);
        const tGrow = buildGrowerAssignment(items, tAlloc, tEffByName, facilityCounts, tEnv);
        const tTotal = totalFinalValue(items, itemMap, tAlloc, tEffByName, tGrow, tEnv);
        if (tTotal > currentTotal + 1e-9 && (!bestExcl || tTotal > bestExcl.total)) {
          bestExcl = { total: tTotal, names, ...res };
        }
      };

      for (const name of trialCandidates) {
        trySet([name]);
      }

      let pairCount = trialCandidates.length;
      while (pairCount > 1 && (pairCount * (pairCount - 1)) / 2 > 200) {
        pairCount -= 1;
      }
      for (let i = 0; i < pairCount; i++) {
        for (let j = i + 1; j < pairCount; j++) {
          trySet([trialCandidates[i], trialCandidates[j]]);
        }
      }

      if (!bestExcl) break;
      const chosen = bestExcl as {
        total: number;
        names: string[];
        coverage: EnvCoverageResult;
        coverageBounds: Map<string, number>;
        candidates: ProductionEfficiency[];
      };
      for (const n of chosen.names) envExcluded.add(n);
      coverage = chosen.coverage;
      coverageBounds = chosen.coverageBounds;
      candidates = chosen.candidates;
    }
  }

  const allocation = solveFacilityAllocation(itemMap, candidates, facilityCounts, coverageBounds, byproductFloors);
  state.trialCount += 1;
  onProgress?.(state.trialCount);

  const effByName = new Map(candidates.map((e) => [e.item.name, e]));
  const envAssignment = buildEnvironmentAssignment(itemMap, allocation, effByName, coverage.placements);
  const growerAssignment = buildGrowerAssignment(items, allocation, effByName, facilityCounts, envAssignment);
  const procUnits = dedicatedProcessorUnits(
    buildProcessorUsage(items, itemMap, allocation, effByName, facilityCounts, growerAssignment, envAssignment),
    facilityCounts,
  );
  const growerUnits = poolGrowerUnits(items, effs, facilityCounts, itemMap, growerAssignment, envAssignment);
  const finalRates = fillWholeUnits(items, itemMap, effs, facilityCounts, growerUnits, procUnits);
  state.trialCount += 1;
  onProgress?.(state.trialCount);

  const fillByName = new Map(effs.map((e) => [e.item.name, e]));
  const isByproductTarget = byproductResourceName(currency) !== null;

  const incomeStreams: PlanProduct[] = [];
  for (const [name, rate] of finalRates) {
    const eff = fillByName.get(name);
    if (!eff) continue;
    const sellValue = isByproductTarget ? eff.batch_value / eff.item.yield_amount : eff.item.sell_value;
    incomeStreams.push({
      item_name: eff.item.name,
      facility: eff.item.facility,
      sell_value: sellValue,
      rate_per_second: eff.batch_value * rate,
      units_per_second: rate * eff.item.yield_amount,
      lead_time: itemLeadTime(eff.item.name, itemMap, 0),
      total_units: 0,
      total_value: 0,
    });
  }
  incomeStreams.sort((a, b) => a.item_name.localeCompare(b.item_name));

  const facilityUsage = processorUsageFromRates(items, finalRates, fillByName, facilityCounts);
  const ratePerSecond = incomeStreams.reduce((sum, p) => sum + p.rate_per_second, 0);

  const facilityNames = [...new Set(items.map((i) => i.facility))]
    .filter((n) => facilityCounts.getCount(n) > 0)
    .sort();

  const byproductRates: Array<[string, number, number]> = [];
  if (!isByproductTarget) {
    for (const [key, count] of growerUnits) {
      const [fac, itemName] = key.split('\0');
      const item = itemMap.get(itemName);
      if (!item?.byproduct || count === 0 || facilityCounts.getCount(fac) === 0) continue;
      const [resource, amount] = item.byproduct;
      const rate = (count * amount) / item.production_time;
      if (rate > 0) {
        byproductRates.push([resource, rate, itemLeadTime(item.name, itemMap, 0)]);
      }
    }
  }

  const finalRateKeys = [...finalRates.keys()].sort();
  const usesOf = (facility: string, itemName: string): string | null => {
    let sells = false;
    const uses: string[] = [];
    for (const chain of finalRateKeys) {
      const eff = fillByName.get(chain);
      if (!eff) continue;
      if (!eff.facility_demand.some(([f, i, u]) => f === facility && i === itemName && u > 0)) continue;
      if (chain === itemName && eff.item.facility === facility) {
        sells = true;
      } else {
        const consumer = directConsumer(chain, itemName, itemMap, 0) ?? chain;
        if (!uses.includes(consumer)) uses.push(consumer);
      }
    }
    if (uses.length === 0 && sells) return 'Sells directly';
    if (uses.length === 0 && !sells) return null;
    if (!sells) return `Used for ${uses.join(', ')}`;
    return `Used for ${uses.join(', ')}; the rest sells directly`;
  };

  const coinItems: PlanStep[] = [];
  for (const name of facilityNames) {
    if (isGrowerFacility(items, name)) {
      const totalOwned = facilityCounts.getCount(name);
      const assigned: Array<[string, number]> = [];
      for (const [k, c] of growerUnits) {
        const [f, itemName] = k.split('\0');
        if (f === name && c > 0) assigned.push([itemName, c]);
      }
      assigned.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

      if (assigned.length === 0) {
        coinItems.push({
          item_name: null,
          facility: name,
          facility_count: totalOwned,
          status: 'nothing_available',
          reason: 'Nothing it can make helps this plan',
          is_grower: true,
          cycle_time: null,
          environment: null,
          busy_units: null,
          crew: null,
        });
        continue;
      }

      let idle = Math.max(0, totalOwned - assigned.reduce((s, [, c]) => s + c, 0));
      for (const [itemName, count] of assigned) {
        const reason = usesOf(name, itemName);
        if (!reason) {
          idle += count;
          continue;
        }
        const item = itemMap.get(itemName);
        coinItems.push({
          item_name: baseItemName(itemName),
          facility: name,
          facility_count: count,
          status: 'producing',
          reason,
          is_grower: true,
          cycle_time: item?.production_time ?? null,
          environment: item?.environment ?? null,
          busy_units: null,
          crew: null,
        });
      }
      if (idle > 0) {
        coinItems.push({
          item_name: null,
          facility: name,
          facility_count: idle,
          status: 'idle',
          reason: 'No further profitable use found',
          is_grower: true,
          cycle_time: null,
          environment: null,
          busy_units: null,
          crew: null,
        });
      }
    } else {
      const hostedMap = new Map<string, [number, number]>();
      for (const [, itemName, unitsNeeded, rate] of facilityUsage.get(name) ?? []) {
        const prev = hostedMap.get(itemName) ?? [0, 0];
        prev[0] += unitsNeeded;
        prev[1] += rate;
        hostedMap.set(itemName, prev);
      }
      const hosted = [...hostedMap.entries()]
        .map(([iName, [u, r]]): [string, number, number] => [iName, u, r])
        .sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0]));

      if (hosted.length === 0) {
        coinItems.push({
          item_name: null,
          facility: name,
          facility_count: facilityCounts.getCount(name),
          status: 'nothing_available',
          reason: 'Nothing it can make helps this plan',
          is_grower: false,
          cycle_time: null,
          environment: null,
          busy_units: null,
          crew: null,
        });
        continue;
      }

      let remaining = facilityCounts.getCount(name);
      for (const [itemName, unitsNeeded] of hosted) {
        const count = Math.min(wholeUnits(unitsNeeded), remaining);
        remaining -= count;
        coinItems.push({
          item_name: baseItemName(itemName),
          facility: name,
          facility_count: count,
          status: 'producing',
          reason: usesOf(name, itemName) ?? 'Sells directly',
          is_grower: false,
          cycle_time: itemMap.get(itemName)?.production_time ?? null,
          environment: null,
          busy_units: Math.min(unitsNeeded, count),
          crew: null,
        });
      }
      if (remaining > 0) {
        coinItems.push({
          item_name: null,
          facility: name,
          facility_count: remaining,
          status: 'idle',
          reason: 'No further profitable use found',
          is_grower: false,
          cycle_time: null,
          environment: null,
          busy_units: null,
          crew: null,
        });
      }
    }
  }

  const environmentAssignments: EnvironmentAssignment[] = [];
  for (const [k, units] of coverage.modeCounts) {
    if (units <= 0) continue;
    const [building, mode] = k.split('\0');
    const placed = coverage.placements.get(mode) ?? [];
    const coveredMap = new Map<string, number>();
    for (const [p, count] of placed) {
      coveredMap.set(p.facility, (coveredMap.get(p.facility) ?? 0) + count);
    }
    const buildingLayouts: FacilityPlacement[][] = (coverage.layouts.get(mode) ?? []).map((bl) =>
      bl.map((p) => ({ facility: p.facility, x: p.x, y: p.y, size: p.size })),
    );
    environmentAssignments.push({
      building,
      mode,
      units,
      covered: [...coveredMap.entries()],
      layouts: buildingLayouts,
      partner: null,
      zone: null,
      pair_modes: null,
    });
  }

  return {
    currency,
    rate_per_second: ratePerSecond,
    income_streams: incomeStreams,
    coin_items: coinItems,
    byproduct_rates: byproductRates,
    environment_assignments: environmentAssignments,
    candidates_evaluated: effs.length,
    trial_solves: state.trialCount,
  };
}

export function productionOver(plan: ProductionPlan, totalTime: number): GoalResult {
  const amountProduced = plan.income_streams.reduce(
    (sum, p) => sum + p.rate_per_second * Math.max(0, totalTime - p.lead_time),
    0,
  );

  const products = plan.income_streams
    .map((p) => {
      const activeTime = Math.max(0, totalTime - p.lead_time);
      return {
        ...p,
        total_value: p.rate_per_second * activeTime,
        total_units: p.units_per_second * activeTime,
      };
    })
    .filter((p) => p.total_value > 0)
    .sort((a, b) => b.total_value - a.total_value);

  const bypTotals = new Map<string, number>();
  for (const [resource, rate, lead] of plan.byproduct_rates) {
    const active = Math.max(0, totalTime - lead);
    bypTotals.set(resource, (bypTotals.get(resource) ?? 0) + rate * active);
  }
  const byproducts: Array<[string, number]> = [...bypTotals.entries()]
    .filter(([, amt]) => amt > 0)
    .sort((a, b) => a[0].localeCompare(b[0]));

  const seedRequirements: SeedRequirement[] = [];
  for (const s of plan.coin_items) {
    if ((s.facility !== 'Farmland' && s.facility !== 'Woodland') || s.status !== 'producing') {
      continue;
    }
    const cycleTime = s.cycle_time;
    if (!cycleTime || cycleTime <= 0) continue;
    const plots = s.busy_units ?? s.facility_count;
    const seedsPerPlot = Math.ceil((totalTime * plots) / Math.max(1, s.facility_count) / cycleTime);
    if (seedsPerPlot <= 0) continue;
    seedRequirements.push({
      facility: s.facility,
      item_name: s.item_name ?? '',
      facility_count: s.facility_count,
      seeds_per_plot: seedsPerPlot,
      total_seeds: seedsPerPlot * s.facility_count,
    });
  }
  seedRequirements.sort((a, b) => b.total_seeds - a.total_seeds);

  return {
    total_time: totalTime,
    amount_produced: amountProduced,
    products,
    byproducts,
    seed_requirements: seedRequirements,
  };
}

export function timeToReachGoal(
  plan: ProductionPlan,
  target: number,
  current: number,
): GoalResult | null {
  const delta = Math.max(0, target - current);
  if (delta <= 0) {
    return {
      total_time: 0,
      amount_produced: 0,
      products: [],
      byproducts: [],
      seed_requirements: [],
    };
  }

  const amountAt = (t: number) =>
    plan.income_streams.reduce(
      (sum, p) => sum + p.rate_per_second * Math.max(0, t - p.lead_time),
      0,
    );

  let hi = 3600.0;
  while (amountAt(hi) < delta) {
    hi *= 2.0;
    if (hi > 1e10) return null;
  }
  let lo = 0.0;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2.0;
    if (amountAt(mid) >= delta) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return productionOver(plan, hi);
}

export function formatTime(seconds: number): string {
  const totalSecs = Math.floor(Math.max(0, seconds));
  const hours = Math.floor(totalSecs / 3600);
  const minutes = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (hours > 0) return `${hours}h ${minutes}m ${secs}s`;
  if (minutes > 0) return `${minutes}m ${secs}s`;
  return `${secs}s`;
}

// Unused import suppression if Environment building size helper referenced
void buildingSize;
