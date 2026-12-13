// Ported from core-engine + core-engine
// Provides PreparedInput preparation, the sequential exact MILP pipeline (with strict optimality
// proof tracking), heuristic backup solver, improvement ranking, bottleneck diagnostics, and goal ETA.

import {
  getEmbeddedAniimoRequirements,
  getEmbeddedGrowerSteps,
  getEmbeddedItems,
  getEmbeddedSeasonItems,
  getEmbeddedUnverified,
} from './csvLoader';
import {
  ExactPlan,
  Goal,
  LevelUp,
  LpProblem,
  PACE_UNIT,
  byproducts,
  checkPlan,
  currencyRate,
  levelUpAmount,
  levelUpReady,
  netRates,
  planFromValues,
  producedTargetDetails,
  takesTurns,
  targetItems,
  targetRate,
  targetStreams,
  toProductionPlan,
  writeLp,
  writeStockUpFixedEnvLp,
} from './exact';
import { LEVEL_UP_CHAINS } from './facilityConfig';
import { HighsOptions, solveLpWithHighs } from './lpSolver';
import {
  AniimoLevels,
  AniimoRequirements,
  AniimoSetup,
  BYPRODUCT_ITEMS,
  Crew,
  FacilityCounts,
  GrowerSteps,
  MAX_ANIIMO_LEVEL,
  ModuleLevels,
  PlanStep,
  ProductionItem,
  ProductionPlan,
  SEASON_POINTS,
  UNCOVERED_SUFFIX,
  Worker,
  Workers,
  baseItemName,
  canonicalBaseItemName,
  crewVariants,
  hasPersonalityBonus,
  memberAbilityLevel,
} from './models';
import {
  findProductionPlanWithProgress,
  formatTime,
  productionOver,
  timeToReachGoal,
} from './optimizer';

export interface JsFacilityConfig {
  count: number;
  level: number;
}

export interface JsWorker {
  suitability: number;
  personality_bonus: boolean;
}

export interface JsModuleLevels {
  ecological_module?: number;
  kitchen_module?: number;
  resource_detector?: number;
  crafting_module?: number;
}

export interface JsRosterAniimo {
  name?: string;
  count: number;
  abilities: Record<string, number>;
  personalities?: string[];
}

export interface JsRoster {
  members: JsRosterAniimo[];
  residents?: string[];
  environment?: Record<string, string>;
  personalities?: Record<string, string>;
}

export interface JsSeasonCropLimits {
  pinePlots: number;
  gingerPlots: number;
  cyclesPerDay: number;
}

export interface JsPlanInput {
  currency?: string;
  facilities: Record<string, JsFacilityConfig[]>;
  modules?: JsModuleLevels;
  workers?: Record<string, JsWorker>;
  aniimo?: string | null;
  roster?: JsRoster | null;
  aniimo_levels?: Record<string, number>;
  prioritize_byproducts?: boolean;
  activate_all_machines?: boolean;
  level_up?: LevelUp | null;
  exclude?: string[];
  priorities?: string[];
  required_items?: string[];
  season?: boolean;
  season_currency_per_day?: number | null;
  season_crop_limits?: JsSeasonCropLimits | null;
  skip_layouts?: boolean;
  craft_groups?: string[][];
  turn_roots?: string[];
  allocate_idle_refiners?: boolean;
}

export interface JsAniimo {
  ability: string;
  level: number;
  personality_bonus: boolean;
}

export interface JsAniimoTask {
  ability: string;
  level: number;
  personality_bonus: boolean;
  busy: number;
  jobs: string[];
}

export interface JsPlanStep {
  item_name: string | null;
  facility: string;
  facility_count: number;
  status: string;
  reason: string;
  is_grower: boolean;
  cycle_time: number | null;
  environment: string | null;
  aniimo: JsAniimo | null;
  busy_units: number | null;
  aniimo_tasks: JsAniimoTask[];
  crew: number | null;
}

export interface JsPlanProduct {
  item_name: string;
  facility: string;
  sell_value: number;
  rate_per_second: number;
  units_per_second: number;
  lead_time_seconds: number;
  total_units: number;
  total_value: number;
  points: number;
}

export interface JsFacilityPlacement {
  facility: string;
  x: number;
  y: number;
  size: number;
}

export interface JsFacilityCoverage {
  facility: string;
  count: number;
}

export interface JsEnvironmentAssignment {
  building: string;
  mode: string;
  units: number;
  covered: JsFacilityCoverage[];
  layouts: JsFacilityPlacement[][];
  partner?: [string, number, number] | null;
  zone?: number | null;
  pair_modes?: [string, string] | null;
}

export interface JsUnverified {
  facility: string;
  item_name: string;
}

export interface JsPriority {
  target: string;
  per_second: number;
  items: Array<[string, number]>;
  streams: Array<[number, number]>;
}

export interface JsLevelUpRequirement {
  name: string;
  need: number;
  have: number;
  per_second: number;
  seconds: number | null;
}

export interface JsLevelUpReport {
  seconds: number;
  requirements: JsLevelUpRequirement[];
  leftovers: Array<[string, number]>;
}

export type SolverMode = 'exact_proven' | 'exact_time_limited' | 'heuristic_backup';

export interface SolverStepProof {
  step: string;
  status: 'Optimal' | 'Time limit reached' | 'Heuristic' | 'Skipped';
  proven: boolean;
  objective?: number;
}

export interface BottleneckDiagnostic {
  kind: 'facility_saturated' | 'facility_level_gate' | 'environment_uncovered' | 'crew_capacity' | 'season_budget' | 'module_gate' | 'idle_facility';
  facility?: string;
  item?: string;
  severity: 'high' | 'medium' | 'info';
  title: string;
  detail: string;
  utilization?: number;
}

export interface JsProductionPlan {
  success: boolean;
  error: string | null;
  currency: string;
  rate_per_second: number;
  coin_items: JsPlanStep[];
  income_streams: JsPlanProduct[];
  byproduct_rates: Array<[string, number, number]>;
  environment_assignments: JsEnvironmentAssignment[];
  candidates_evaluated: number;
  trial_solves: number;
  proven_optimal: boolean | null;
  upper_bound: number | null;
  solver_mode?: SolverMode;
  step_proofs?: SolverStepProof[];
  fallback_reason?: string | null;
  level_up_note?: string | null;
  unverified: JsUnverified[];
  level_up: JsLevelUpReport | null;
  priorities: JsPriority[];
  season_points: number | null;
  staffing: Array<[string, number, number]>;
  net_rates?: Array<[string, number]>;
  bottlenecks?: BottleneckDiagnostic[];
}

export interface JsSeedRequirement {
  facility: string;
  item_name: string;
  facility_count: number;
  seeds_per_plot: number;
  total_seeds: number;
}

export interface JsGoalResult {
  success: boolean;
  error: string | null;
  total_time_seconds: number;
  total_time_formatted: string;
  amount_produced: number;
  products: JsPlanProduct[];
  byproducts: Array<[string, number]>;
  seed_requirements: JsSeedRequirement[];
}

export interface RecipeInfo {
  name: string;
  facility: string;
  facility_level: number;
  sell_currency: string;
  sell_value: number;
  production_time: number;
  workload: number | null;
  yield_amount: number;
  cost: number | null;
  raw_materials: string[] | null;
  required_amount: number[] | null;
  module_requirement: [string, number] | null;
  byproduct: [string, number] | null;
  aniimo: [string, number] | null;
  verified: boolean;
  jobs: Array<[string, string, number]>;
  environment: string | null;
  byproduct_item: string | null;
  season: boolean;
  season_seed_cost: number | null;
}

export interface PreparedOverrides {
  baseItems?: ProductionItem[];
  seasonItems?: ProductionItem[];
  unverifiedList?: Array<[string, string]>;
  requirements?: AniimoRequirements;
  growerSteps?: GrowerSteps;
}

export interface PreparedInput {
  input: Required<
    Pick<
      JsPlanInput,
      | 'currency'
      | 'facilities'
      | 'prioritize_byproducts'
      | 'activate_all_machines'
      | 'exclude'
      | 'priorities'
      | 'required_items'
      | 'season'
    >
  > &
    JsPlanInput;
  facilityCounts: FacilityCounts;
  moduleLevels: ModuleLevels;
  items: ProductionItem[];
  setup: AniimoSetup | null;
  crew: Crew | null;
  requirements: AniimoRequirements;
  growerSteps: GrowerSteps;
  unverifiedList: Array<[string, string]>;
}

function workersFromMap(map?: Record<string, JsWorker>): Workers {
  const workers = new Workers();
  if (!map) return workers;
  for (const [facility, w] of Object.entries(map)) {
    workers.set(facility, new Worker(w.suitability ?? 1, Boolean(w.personality_bonus)));
  }
  return workers;
}

function crewFromRoster(roster: JsRoster): Crew {
  return {
    members: roster.members.map((m) => ({
      count: m.count ?? 0,
      abilities: { ...(m.abilities ?? {}) },
      personalities: [...(m.personalities ?? [])],
    })),
    residents: new Set(roster.residents ?? []),
    environment: { ...(roster.environment ?? {}) },
    personalities: { ...(roster.personalities ?? {}) },
  };
}

export function aniimoSetupFrom(
  name: string | null | undefined,
  levels?: Record<string, number>,
  workers?: Record<string, JsWorker>,
): AniimoSetup | null {
  if (!name) return null;
  const base = name.split(':')[0];
  switch (base) {
    case 'minimum':
      return { kind: 'Minimum' };
    case 'custom':
      return { kind: 'PerFacility', workers: workersFromMap(workers) };
    case 'best':
    case 'best3': {
      const def = base === 'best3' ? 3 : MAX_ANIIMO_LEVEL;
      return { kind: 'Best', levels: new AniimoLevels(def, levels) };
    }
    default:
      return null;
  }
}

export function aniimoTasksFor(
  step: PlanStep,
  setup: AniimoSetup,
  requirements: AniimoRequirements,
  growerSteps: GrowerSteps,
): JsAniimoTask[] {
  if (!step.item_name || step.status !== 'producing') return [];
  const req = requirements.get(step.item_name);
  if (req) {
    const [ability] = req;
    const worker = requirements.workerForAt(step.item_name, step.facility, setup);
    return [
      {
        ability,
        level: worker.suitability,
        personality_bonus: worker.personality_bonus,
        busy: step.busy_units ?? step.facility_count,
        jobs: [],
      },
    ];
  }
  if (!step.cycle_time || step.cycle_time <= 0) return [];
  const harvestsPerSec = (step.busy_units ?? step.facility_count) / step.cycle_time;
  const tasks: JsAniimoTask[] = [];
  for (const job of growerSteps.get(step.item_name)) {
    const lvl = job.min_level;
    const busy = harvestsPerSec * new Worker(lvl, false).secondsFor(job.workload, lvl, true);
    const existing = tasks.find((t) => t.ability === job.ability);
    if (existing) {
      existing.level = Math.max(existing.level, lvl);
      existing.busy += busy;
      if (!existing.jobs.includes(job.step)) existing.jobs.push(job.step);
    } else {
      tasks.push({
        ability: job.ability,
        level: lvl,
        personality_bonus: false,
        busy,
        jobs: [job.step],
      });
    }
  }
  return tasks;
}

export function prepareInput(
  rawInput: JsPlanInput,
  overrides: PreparedOverrides = {},
): PreparedInput {
  const input: PreparedInput['input'] = {
    currency: rawInput.currency || 'coins',
    facilities: rawInput.facilities || {},
    modules: rawInput.modules || {},
    workers: rawInput.workers || {},
    aniimo: rawInput.aniimo ?? null,
    roster: rawInput.roster ?? null,
    aniimo_levels: rawInput.aniimo_levels || {},
    prioritize_byproducts: rawInput.prioritize_byproducts ?? true,
    activate_all_machines: Boolean(rawInput.activate_all_machines),
    level_up: rawInput.level_up ?? null,
    exclude: rawInput.exclude || [],
    priorities: rawInput.priorities || [],
    required_items: [...new Set((rawInput.required_items ?? []).filter(Boolean))],
    season: Boolean(rawInput.season),
    season_currency_per_day: rawInput.season_currency_per_day ?? null,
    season_crop_limits: rawInput.season_crop_limits ?? null,
    skip_layouts: Boolean(rawInput.skip_layouts),
    craft_groups: rawInput.craft_groups || [],
    turn_roots: [...new Set((rawInput.turn_roots ?? []).filter(Boolean))],
    allocate_idle_refiners: Boolean(rawInput.allocate_idle_refiners),
  };

  const facilityCounts = new FacilityCounts();
  for (const [name, tiers] of Object.entries(input.facilities)) {
    facilityCounts.setTiers(
      name,
      tiers.map((t): [number, number] => [t.count ?? 0, t.level ?? 1]),
    );
  }

  const moduleLevels = new ModuleLevels({
    ecological_module: input.modules?.ecological_module ?? 0,
    kitchen_module: input.modules?.kitchen_module ?? 0,
    resource_detector: input.modules?.resource_detector ?? 0,
    crafting_module: input.modules?.crafting_module ?? 0,
  });

  let items = (overrides.baseItems ? overrides.baseItems.map((i) => ({ ...i })) : getEmbeddedItems());
  if (input.season) {
    const seasonItems = overrides.seasonItems
      ? overrides.seasonItems.map((i) => ({ ...i, season: i.season ? { ...i.season } : null }))
      : getEmbeddedSeasonItems();
    const limit =
      input.season_currency_per_day != null ? Math.max(0, input.season_currency_per_day) : null;
    const cropLimits = input.season_crop_limits ?? null;
    for (const sItem of seasonItems) {
      if (!sItem.season) continue;
      sItem.season.currency_per_day = limit;
      if (cropLimits) {
        const base = canonicalBaseItemName(sItem.name);
        const plots =
          base === 'ice_pine'
            ? Math.max(0, Math.round(cropLimits.pinePlots))
            : base === 'little_ginger'
              ? Math.max(0, Math.round(cropLimits.gingerPlots))
              : null;
        if (plots !== null) {
          const cycles = Math.max(0, Math.round(cropLimits.cyclesPerDay));
          sItem.season.max_plots = plots;
          sItem.season.min_plots = plots;
          sItem.season.max_harvests_per_day = plots * cycles;
          sItem.season.min_harvests_per_day = plots * cycles;
        }
      }
    }
    items.push(...seasonItems);
  }

  const requiredSet = new Set(input.required_items.map(canonicalBaseItemName));
  const excludedSet = new Set(
    input.exclude.map(canonicalBaseItemName).filter((id) => !requiredSet.has(id)),
  );
  // Strictly require thermal emitter coverage: never schedule climate-sensitive
  // crops at ambient temperature without an active emitter on the synergy map.
  items = items.filter((item) => !item.name.endsWith(UNCOVERED_SUFFIX));
  if (excludedSet.size > 0) {
    items = items.filter((item) => !excludedSet.has(canonicalBaseItemName(item.name)));
  }

  const requirements = overrides.requirements ?? getEmbeddedAniimoRequirements();
  const growerSteps = overrides.growerSteps ?? getEmbeddedGrowerSteps();
  const unverifiedList = overrides.unverifiedList ?? getEmbeddedUnverified();

  const setup = aniimoSetupFrom(input.aniimo, input.aniimo_levels, input.workers);
  const crew =
    input.aniimo && input.aniimo.startsWith('roster') && input.roster
      ? crewFromRoster(input.roster)
      : null;

  if (crew) {
    items = crewVariants(items, crew, requirements, growerSteps);
    facilityCounts.setCrew(crew);
  } else if (setup) {
    requirements.apply(setup, items);
  } else {
    workersFromMap(input.workers).apply(requirements, items);
  }

  if (input.turn_roots && input.turn_roots.length > 0) {
    const TURN_GROWERS = new Set(['Farmland', 'Woodland', 'Mine']);
    const byBase = new Map<string, ProductionItem[]>();
    for (const it of items) {
      const b = canonicalBaseItemName(it.name);
      const list = byBase.get(b) ?? [];
      list.push(it);
      byBase.set(b, list);
    }
    const turnSet = new Set<string>();
    const queue = input.turn_roots.map((id) => canonicalBaseItemName(id));
    const visited = new Set<string>();
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (visited.has(cur)) continue;
      visited.add(cur);
      const recs = byBase.get(cur) ?? [];
      for (const r of recs) {
        if (!TURN_GROWERS.has(r.facility)) {
          turnSet.add(cur);
        }
        for (const dep of r.raw_materials ?? []) {
          queue.push(canonicalBaseItemName(dep));
        }
      }
    }
    if (turnSet.size > 0) {
      items = items.map((it) =>
        !TURN_GROWERS.has(it.facility) && turnSet.has(canonicalBaseItemName(it.name))
          ? { ...it, takes_turns: true }
          : it,
      );
    }
  }

  return {
    input,
    facilityCounts,
    moduleLevels,
    items,
    setup,
    crew,
    requirements,
    growerSteps,
    unverifiedList,
  };
}

const IDLE_REFINER_SPECS: ReadonlyArray<{
  facility: string;
  rawByproduct: string;
  chain: readonly string[];
}> = [
  {
    facility: 'Woodworking Bench',
    rawByproduct: 'Wood Blocks',
    chain: LEVEL_UP_CHAINS[0].slice(1),
  },
  {
    facility: 'Chimney Kiln',
    rawByproduct: 'Mineral Sand',
    chain: LEVEL_UP_CHAINS[1].slice(1),
  },
];

function allocateIdleRefinerSteps(
  prepared: PreparedInput,
  plan: ProductionPlan,
): PlanStep[] {
  if (!prepared.input.allocate_idle_refiners) return plan.coin_items;

  // Sum passive byproduct production rates (units/sec) already generated by the optimal coin plan
  const rawRateByResource = new Map<string, number>();
  for (const [resource, rate] of plan.byproduct_rates) {
    if (rate > 1e-9) {
      rawRateByResource.set(resource, (rawRateByResource.get(resource) ?? 0) + rate);
    }
  }

  const producingFacilities = new Set<string>();
  for (const step of plan.coin_items) {
    if (step.status === 'producing') {
      producingFacilities.add(step.facility);
    }
  }

  const itemByFacAndBase = new Map<string, ProductionItem>();
  for (const it of prepared.items) {
    const key = `${it.facility}\0${canonicalBaseItemName(it.name)}`;
    if (!itemByFacAndBase.has(key)) {
      itemByFacAndBase.set(key, it);
    }
  }

  const replacementByFacility = new Map<string, PlanStep[]>();

  for (const spec of IDLE_REFINER_SPECS) {
    const { facility, rawByproduct, chain } = spec;
    if (producingFacilities.has(facility)) continue;

    const owned = prepared.facilityCounts.getCount(facility);
    if (owned <= 0) continue;

    const rawRatePerSec = rawRateByResource.get(rawByproduct) ?? 0;
    if (rawRatePerSec <= 1e-9) continue;

    // Collect contiguous unlocked chain recipes that the player's facility tiers can craft
    const unlockedRecipes: ProductionItem[] = [];
    for (const itemId of chain) {
      const recipe = itemByFacAndBase.get(`${facility}\0${itemId}`);
      if (!recipe || recipe.production_time <= 0) break;
      if (!prepared.facilityCounts.canProduce(facility, recipe.facility_level)) break;
      unlockedRecipes.push(recipe);
    }
    if (unlockedRecipes.length === 0) continue;

    const K = unlockedRecipes.length;
    const steps: PlanStep[] = [];

    if (owned >= K) {
      // Assign 1 dedicated machine per pipeline stage (Lv.I -> Lv.II -> Lv.III -> Lv.IV...)
      const assignedUnits = unlockedRecipes.map(() => 1);
      let extraUnits = owned - K;

      // If the player has extra machines beyond K, reinforce any bottleneck stage from tier 0 up
      if (extraUnits > 0) {
        let probeInRate = rawRatePerSec;
        for (let k = 0; k < K && extraUnits > 0; k++) {
          const r = unlockedRecipes[k];
          const reqAmt = Math.max(1, r.required_amount?.[0] ?? 1);
          const yieldAmt = r.yield_amount > 0 ? r.yield_amount : 1;
          const neededUnits = Math.ceil((probeInRate / reqAmt) * r.production_time - 1e-9);
          const maxCap = prepared.facilityCounts.capacityAtLevel(facility, r.facility_level);
          const canAdd = Math.max(0, Math.min(extraUnits, maxCap - assignedUnits[k], neededUnits - assignedUnits[k]));
          if (canAdd > 0) {
            assignedUnits[k] += canAdd;
            extraUnits -= canAdd;
          }
          const actualBatches = Math.min(probeInRate / reqAmt, assignedUnits[k] / r.production_time);
          probeInRate = actualBatches * yieldAmt;
        }
      }

      let currentInRate = rawRatePerSec;
      let totalUsedUnits = 0;
      for (let k = 0; k < K; k++) {
        const r = unlockedRecipes[k];
        const reqAmt = Math.max(1, r.required_amount?.[0] ?? 1);
        const yieldAmt = r.yield_amount > 0 ? r.yield_amount : 1;
        const units = assignedUnits[k];
        const maxBatches = units / r.production_time;
        const actualBatches = Math.min(currentInRate / reqAmt, maxBatches);
        const busy = Math.min(units, actualBatches * r.production_time);
        if (busy <= 1e-9) break;

        const nextRecipe = unlockedRecipes[k + 1];
        const reason = nextRecipe
          ? `Used for ${canonicalBaseItemName(nextRecipe.name)}; passive motorhome level-up refining`
          : `Passive motorhome level-up refining from ${rawByproduct}`;

        steps.push({
          item_name: canonicalBaseItemName(r.name),
          facility,
          facility_count: units,
          status: 'producing',
          reason,
          is_grower: false,
          cycle_time: r.production_time,
          environment: null,
          busy_units: busy,
          crew: null,
        });
        totalUsedUnits += units;
        currentInRate = actualBatches * yieldAmt;
      }

      if (owned > totalUsedUnits) {
        steps.push({
          item_name: null,
          facility,
          facility_count: owned - totalUsedUnits,
          status: 'idle',
          reason: 'No further profitable use found',
          is_grower: false,
          cycle_time: null,
          environment: null,
          busy_units: null,
          crew: null,
        });
      }
    } else {
      // owned < K (e.g. Lv 22-25 with 4 machines for 5 chain tiers):
      // Dedicated machine for each of the first (owned - 1) tiers; remaining higher tiers take turns on the last machine.
      const dedicatedCount = Math.max(0, owned - 1);
      let currentInRate = rawRatePerSec;

      for (let k = 0; k < dedicatedCount; k++) {
        const r = unlockedRecipes[k];
        const reqAmt = Math.max(1, r.required_amount?.[0] ?? 1);
        const yieldAmt = r.yield_amount > 0 ? r.yield_amount : 1;
        const actualBatches = Math.min(currentInRate / reqAmt, 1 / r.production_time);
        const busy = Math.min(1, actualBatches * r.production_time);
        if (busy <= 1e-9) {
          currentInRate = 0;
          break;
        }
        const nextRecipe = unlockedRecipes[k + 1];
        steps.push({
          item_name: canonicalBaseItemName(r.name),
          facility,
          facility_count: 1,
          status: 'producing',
          reason: nextRecipe
            ? `Used for ${canonicalBaseItemName(nextRecipe.name)}; passive motorhome level-up refining`
            : `Passive motorhome level-up refining from ${rawByproduct}`,
          is_grower: false,
          cycle_time: r.production_time,
          environment: null,
          busy_units: busy,
          crew: null,
        });
        currentInRate = actualBatches * yieldAmt;
      }

      // Tail stages [dedicatedCount .. K - 1] share the final physical machine
      if (currentInRate > 1e-9) {
        const sharedSpecs: Array<{
          recipe: ProductionItem;
          batchesPerSec: number;
          busy: number;
          nextName: string | null;
        }> = [];
        let tailInRate = currentInRate;
        for (let k = dedicatedCount; k < K; k++) {
          const r = unlockedRecipes[k];
          const reqAmt = Math.max(1, r.required_amount?.[0] ?? 1);
          const yieldAmt = r.yield_amount > 0 ? r.yield_amount : 1;
          const batches = tailInRate / reqAmt;
          const busy = batches * r.production_time;
          if (busy <= 1e-9) break;
          sharedSpecs.push({
            recipe: r,
            batchesPerSec: batches,
            busy,
            nextName: unlockedRecipes[k + 1] ? canonicalBaseItemName(unlockedRecipes[k + 1].name) : null,
          });
          tailInRate = batches * yieldAmt;
        }

        const totalSharedBusy = sharedSpecs.reduce((sum, s) => sum + s.busy, 0);
        const scale = totalSharedBusy > 1 ? 1 / totalSharedBusy : 1;
        const sharedNames = sharedSpecs.map((s) => canonicalBaseItemName(s.recipe.name));

        for (let i = 0; i < sharedSpecs.length; i++) {
          const entry = sharedSpecs[i];
          const name = sharedNames[i];
          const others = sharedNames.filter((n) => n !== name);
          let reason = entry.nextName
            ? `Used for ${entry.nextName}; passive motorhome level-up refining`
            : `Passive motorhome level-up refining from ${rawByproduct}`;
          if (others.length > 0) {
            reason = `${reason}; takes turns with ${others.join(', ')}`;
          }
          steps.push({
            item_name: name,
            facility,
            facility_count: 1,
            status: 'producing',
            reason,
            is_grower: false,
            cycle_time: entry.recipe.production_time,
            environment: null,
            busy_units: Math.min(1, entry.busy * scale),
            crew: null,
          });
        }
      }
    }

    if (steps.length > 0) {
      replacementByFacility.set(facility, steps);
    }
  }

  if (replacementByFacility.size === 0) return plan.coin_items;

  const emitted = new Set<string>();
  const nextSteps: PlanStep[] = [];
  for (const step of plan.coin_items) {
    const repl = replacementByFacility.get(step.facility);
    if (repl) {
      if (!emitted.has(step.facility)) {
        nextSteps.push(...repl);
        emitted.add(step.facility);
      }
    } else {
      nextSteps.push(step);
    }
  }
  for (const [fac, repl] of replacementByFacility) {
    if (!emitted.has(fac)) {
      nextSteps.push(...repl);
    }
  }
  return nextSteps;
}

export function planToJs(
  prepared: PreparedInput,
  plan: ProductionPlan,
  proof: [boolean, number] | null = null,
): JsProductionPlan {
  const effectiveSteps = allocateIdleRefinerSteps(prepared, plan);
  const unverifiedMap = new Set(prepared.unverifiedList.map(([n, f]) => `${f}\0${n}`));
  const seenUnv = new Set<string>();
  const unverified: JsUnverified[] = [];
  for (const step of effectiveSteps) {
    if (step.status !== 'producing' || !step.item_name) continue;
    const key = `${step.facility}\0${step.item_name}`;
    if (unverifiedMap.has(key) && !seenUnv.has(key)) {
      seenUnv.add(key);
      unverified.push({ facility: step.facility, item_name: step.item_name });
    }
  }
  unverified.sort((a, b) => a.facility.localeCompare(b.facility) || a.item_name.localeCompare(b.item_name));

  const coin_items: JsPlanStep[] = effectiveSteps.map((step) => {
    let aniimo: JsAniimo | null = null;
    if (prepared.crew && step.crew != null && step.item_name) {
      const member = prepared.crew.members[step.crew];
      const req = prepared.requirements.get(step.item_name);
      if (member && req) {
        const [ability] = req;
        const bonus =
          hasPersonalityBonus(step.facility) &&
          prepared.crew.personalities[step.facility] !== undefined &&
          member.personalities.includes(prepared.crew.personalities[step.facility]);
        aniimo = {
          ability,
          level: memberAbilityLevel(member, ability),
          personality_bonus: bonus,
        };
      }
    } else if (prepared.setup && step.item_name && step.status === 'producing') {
      const req = prepared.requirements.get(step.item_name);
      if (req) {
        const [ability] = req;
        const worker = prepared.requirements.workerForAt(step.item_name, step.facility, prepared.setup);
        aniimo = {
          ability,
          level: worker.suitability,
          personality_bonus: worker.personality_bonus,
        };
      }
    }

    const aniimo_tasks = prepared.setup
      ? aniimoTasksFor(step, prepared.setup, prepared.requirements, prepared.growerSteps)
      : [];

    return {
      item_name: step.item_name,
      facility: step.facility,
      facility_count: step.facility_count,
      status: step.status,
      reason: step.reason,
      is_grower: step.is_grower,
      cycle_time: step.cycle_time,
      environment: step.environment,
      aniimo,
      busy_units: step.busy_units,
      aniimo_tasks,
      crew: step.crew,
    };
  });

  const income_streams: JsPlanProduct[] = plan.income_streams.map((s) => {
    const it = prepared.items.find((i) => i.name === s.item_name);
    const points = it?.season?.points ?? 0;
    return {
      item_name: s.item_name,
      facility: s.facility,
      sell_value: s.sell_value,
      rate_per_second: s.rate_per_second,
      units_per_second: s.units_per_second,
      lead_time_seconds: s.lead_time,
      total_units: s.total_units,
      total_value: s.total_value,
      points,
    };
  });

  const season_points = prepared.input.season
    ? income_streams.reduce((sum, s) => sum + s.units_per_second * s.points, 0)
    : null;

  return {
    success: true,
    error: null,
    currency: plan.currency,
    rate_per_second: plan.rate_per_second,
    coin_items,
    income_streams,
    byproduct_rates: plan.byproduct_rates,
    environment_assignments: plan.environment_assignments.map((a) => ({
      building: a.building,
      mode: a.mode,
      units: a.units,
      covered: a.covered.map(([facility, count]) => ({ facility, count })),
      layouts: a.layouts.map((l) => l.map((p) => ({ ...p }))),
      partner: a.partner ?? null,
      zone: a.zone ?? null,
      pair_modes: a.pair_modes ?? null,
    })),
    candidates_evaluated: plan.candidates_evaluated,
    trial_solves: plan.trial_solves,
    proven_optimal: proof ? proof[0] : null,
    upper_bound: proof ? proof[1] : null,
    unverified,
    level_up: null,
    priorities: [],
    season_points,
    staffing: [],
  };
}

export function emptyProductionPlan(success: boolean, error: string | null): JsProductionPlan {
  return {
    success,
    error,
    currency: 'coins',
    rate_per_second: 0,
    coin_items: [],
    income_streams: [],
    byproduct_rates: [],
    environment_assignments: [],
    candidates_evaluated: 0,
    trial_solves: 0,
    proven_optimal: null,
    upper_bound: null,
    solver_mode: 'heuristic_backup',
    step_proofs: [],
    fallback_reason: null,
    level_up_note: null,
    unverified: [],
    level_up: null,
    priorities: [],
    season_points: null,
    staffing: [],
  };
}

export function levelUpReport(
  exact: ExactPlan,
  items: readonly ProductionItem[],
  levelUp: LevelUp,
  currency: string,
): JsLevelUpReport | null {
  if (exact.pace == null || exact.pace <= 0) return null;
  const pace = exact.pace;
  const net = netRates(exact, items);
  const requirements: JsLevelUpRequirement[] = levelUp.cost.map(([name, need]) => {
    const have = levelUpAmount(levelUp.stock, name);
    const perSecond =
      name === currency ? exact.rate_per_second : Math.max(0, net.get(name) ?? 0);
    const short = Math.max(0, need - have);
    const seconds = short <= 0 ? 0 : perSecond > 0 ? short / perSecond : null;
    return { name, need, have, per_second: perSecond, seconds };
  });

  const seconds = PACE_UNIT / pace;
  const isLevelUpItem = (name: string) =>
    name !== currency &&
    (BYPRODUCT_ITEMS.some(([, item]) => item === name) ||
      items.some(
        (i) =>
          i.name === name &&
          (i.sell_currency === 'none' ||
            i.sell_currency === 'aniipods' ||
            i.sell_currency === 'aniimo_exp'),
      ) ||
      levelUp.cost.some(([n]) => n === name));

  const names = new Set<string>([...net.keys(), ...(levelUp.stock ?? []).map(([n]) => n)]);
  const leftovers: Array<[string, number]> = [];
  for (const name of [...names].sort()) {
    if (!isLevelUpItem(name)) continue;
    const have = levelUpAmount(levelUp.stock, name);
    const used = levelUpAmount(levelUp.cost, name);
    const left = have - used + (net.get(name) ?? 0) * seconds;
    if (left >= 1) leftovers.push([name, left]);
  }

  return { seconds, requirements, leftovers };
}

// =========================================================================
// Exact MILP Pipeline (mirrors core-engine + wasm.rs)
// =========================================================================

const EXACT_TIME_LIMIT = 30;
const SOLVE_OPTIONS: HighsOptions = { mip_rel_gap: 0, time_limit: EXACT_TIME_LIMIT };
const STRICT_OPTIONS: HighsOptions = {
  ...SOLVE_OPTIONS,
  mip_feasibility_tolerance: 1e-9,
};

function solveOptsFor(lpProb: LpProblem): HighsOptions {
  if (lpProb.variables >= 500) {
    return { mip_rel_gap: 1e-6, time_limit: 15 };
  }
  return SOLVE_OPTIONS;
}

export interface PipelineStage {
  floors: Array<[string, number]>;
  pace?: number | null;
  coins?: number | null;
  minActiveProcessors?: number | null;
}

export function stageGoal(input: JsPlanInput, stage: PipelineStage): Goal {
  if (input.level_up && stage.pace != null && stage.coins != null) {
    return {
      kind: 'StockUp',
      levelUp: input.level_up,
      pace: stage.pace,
      coins: stage.coins,
      floors: stage.floors.length > 0 ? stage.floors : undefined,
      minActiveProcessors: stage.minActiveProcessors ?? undefined,
    };
  }
  if (input.level_up && stage.pace != null) {
    return {
      kind: 'EarnWhileLevelingUp',
      levelUp: input.level_up,
      pace: stage.pace,
      floors: stage.floors.length > 0 ? stage.floors : undefined,
      minActiveProcessors: stage.minActiveProcessors ?? undefined,
    };
  }
  return { kind: 'Earn', floors: stage.floors };
}

function columnValues(variables: number, columns?: Record<string, { Primal?: number }>): number[] {
  const out = new Array<number>(variables);
  for (let i = 0; i < variables; i++) {
    out[i] = columns?.[`x${i}`]?.Primal ?? 0;
  }
  return out;
}

function tiebreakOf(tiebreak: ReadonlyArray<[number, number]>, values: readonly number[]): number {
  let sum = 0;
  for (const [v, w] of tiebreak) {
    sum += w * (values[v] ?? 0);
  }
  return sum;
}

export function solveLpProblemWithHighs(
  problem: LpProblem,
  options: HighsOptions = SOLVE_OPTIONS,
): { values: number[]; proven: boolean; status: string; objective: number } | null {
  if (!problem.lp || problem.variables === 0) return null;
  const res = solveLpWithHighs(problem.lp, options);
  if (!res) return null;
  const proven = res.Status === 'Optimal';
  if (!proven && res.Status !== 'Time limit reached') return null;
  if (!Number.isFinite(res.ObjectiveValue) || !res.Columns) return null;
  const values = columnValues(problem.variables, res.Columns);
  const objective = (res.ObjectiveValue ?? 0) + tiebreakOf(problem.tiebreak, values);
  return { values, proven, status: res.Status, objective };
}

export interface PipelineProgressEvent {
  phase: 'exact' | 'backup';
  step?: string;
  state?: 'start' | 'done';
  proven?: boolean;
  trialCount?: number;
}

export interface FirstMeasure {
  measure: string;
  objective: number;
  proven: boolean;
}

export interface ExactPipelineResult {
  plan: JsProductionPlan;
  firstMeasure: FirstMeasure | null;
}

export function computeBottlenecks(
  jsPlan: JsProductionPlan,
  prepared: PreparedInput,
): BottleneckDiagnostic[] {
  const diags: BottleneckDiagnostic[] = [];
  const { facilityCounts, moduleLevels, items } = prepared;

  // 1. Saturated or partially level-blocked facilities
  const busyByFacility = new Map<string, number>();
  const producingByFacility = new Map<string, JsPlanStep[]>();
  const idleByFacility = new Map<string, number>();
  const unavailByFacility = new Map<string, boolean>();

  for (const step of jsPlan.coin_items) {
    if (step.status === 'producing') {
      const used = step.busy_units ?? step.facility_count;
      busyByFacility.set(step.facility, (busyByFacility.get(step.facility) ?? 0) + used);
      const list = producingByFacility.get(step.facility) ?? [];
      list.push(step);
      producingByFacility.set(step.facility, list);
    } else if (step.status === 'idle') {
      idleByFacility.set(step.facility, (idleByFacility.get(step.facility) ?? 0) + step.facility_count);
    } else if (step.status === 'nothing_available') {
      unavailByFacility.set(step.facility, true);
    }
  }

  for (const [facility, used] of busyByFacility) {
    const owned = facilityCounts.getCount(facility);
    if (owned <= 0) continue;
    const util = used / owned;
    const steps = producingByFacility.get(facility) ?? [];
    // Uncovered crop plots running at reduced speed
    for (const s of steps) {
      if (s.reason.includes('grown without')) {
        diags.push({
          kind: 'environment_uncovered',
          facility,
          item: s.item_name ?? undefined,
          severity: 'high',
          title: `${s.item_name || facility} without full climate coverage`,
          detail: s.reason,
        });
      }
    }
    if (util >= 0.999) {
      diags.push({
        kind: 'facility_saturated',
        facility,
        severity: 'high',
        title: `${facility} at 100% capacity (${used.toFixed(1)}/${owned})`,
        detail: `All ${owned} owned ${facility} unit(s) are occupied; adding or upgrading more increases throughput.`,
        utilization: 1,
      });
    }
    const maxTier = facilityCounts.getLevel(facility);
    const higherLocked = items.filter(
      (it) =>
        it.facility === facility &&
        it.facility_level > maxTier &&
        !it.name.endsWith(UNCOVERED_SUFFIX) &&
        !it.name.startsWith('quick_'),
    );
    if (higherLocked.length > 0 && util >= 0.9) {
      const nextLvl = Math.min(...higherLocked.map((i) => i.facility_level));
      diags.push({
        kind: 'facility_level_gate',
        facility,
        severity: 'medium',
        title: `${facility} Lv.${nextLvl} recipes locked (max owned Lv.${maxTier})`,
        detail: `${higherLocked.length} recipe(s) require upgrading ${facility} to Lv.${nextLvl}+.`,
      });
    }
  }

  // 2. Idle facilities
  for (const [facility, idleCount] of idleByFacility) {
    diags.push({
      kind: 'idle_facility',
      facility,
      severity: 'info',
      title: `${idleCount} idle ${facility} unit(s)`,
      detail: 'Left idle because inputs, Aniimo staffing, environment coverage, or higher-value chains were saturated elsewhere.',
    });
  }

  // 3. Season daily budget check
  if (prepared.input.season && prepared.input.season_currency_per_day != null) {
    const seasonSpentPerDay = jsPlan.coin_items
      .filter((s) => s.status === 'producing' && s.item_name && s.cycle_time && s.cycle_time > 0)
      .reduce((sum, s) => {
        const canonName = canonicalBaseItemName(s.item_name!);
        const it = items.find((x) => canonicalBaseItemName(x.name) === canonName && x.facility === s.facility && x.season);
        if (!it?.season || it.season.seed_cost <= 0) return sum;
        const rate = (s.busy_units ?? s.facility_count) / s.cycle_time!;
        return sum + rate * PACE_UNIT * it.season.seed_cost;
      }, 0);
    const budget = prepared.input.season_currency_per_day;
    if (budget > 0 && seasonSpentPerDay >= budget * 0.99) {
      diags.push({
        kind: 'season_budget',
        severity: 'high',
        title: 'Season daily currency budget saturated',
        detail: `Spending ${Math.round(seasonSpentPerDay)} / ${Math.round(budget)} daily season currency on seeds.`,
        utilization: Math.min(1, seasonSpentPerDay / budget),
      });
    }
  }

  // 4. Roster Aniimo capacity bottlenecks
  if (prepared.crew) {
    const busy = new Array<number>(prepared.crew.members.length).fill(0);
    for (const s of jsPlan.coin_items) {
      if (s.crew != null && s.crew >= 0 && s.crew < busy.length) {
        busy[s.crew] += s.busy_units ?? s.facility_count;
      }
    }
    for (const [, member, share] of jsPlan.staffing) {
      if (member >= 0 && member < busy.length) busy[member] += share;
    }
    for (let i = 0; i < prepared.crew.members.length; i++) {
      const cap = prepared.crew.members[i].count;
      if (cap > 0 && busy[i] / cap >= 0.98) {
        diags.push({
          kind: 'crew_capacity',
          severity: 'medium',
          title: `Roster Aniimo #${i + 1} at ${((busy[i] / cap) * 100).toFixed(0)}% capacity`,
          detail: `Working ${busy[i].toFixed(2)} of ${cap} available Aniimo-days.`,
          utilization: Math.min(1, busy[i] / cap),
        });
      }
    }
  }

  // 5. Locked module quick variants
  const blockedModules = new Set<string>();
  for (const it of items) {
    if (it.module_requirement && !moduleLevels.canUse(it.module_requirement[0], it.module_requirement[1])) {
      if (facilityCounts.canProduce(it.facility, it.facility_level)) {
        blockedModules.add(`${it.module_requirement[0]}:${it.module_requirement[1]}`);
      }
    }
  }
  for (const modTag of [...blockedModules].slice(0, 4)) {
    const [mName, mLvl] = modTag.split(':');
    diags.push({
      kind: 'module_gate',
      severity: 'info',
      title: `Module gate: ${mName} Lv.${mLvl}`,
      detail: `Upgrading ${mName} to Lv.${mLvl} unlocks additional recipes or faster quick variants.`,
    });
  }

  return diags;
}

export function runExactPipeline(
  rawInput: JsPlanInput,
  overrides: PreparedOverrides = {},
  onProgress?: (ev: PipelineProgressEvent) => void,
): ExactPipelineResult {
  const prepared = prepareInput(rawInput, overrides);
  const { input, facilityCounts, moduleLevels, items } = prepared;
  const currency = input.currency || 'coins';

  const stage: PipelineStage = { floors: [] };
  const stepProofs: SolverStepProof[] = [];
  let allProven = true;
  let firstMeasure: FirstMeasure | null = null;
  let fallbackReason: string | null = null;

  const tryBackup = (reason: string): ExactPipelineResult => {
    onProgress?.({ phase: 'backup', step: 'backup', state: 'start' });
    let lastTrial = 0;
    const heuristic = findProductionPlanWithProgress(
      items,
      currency,
      facilityCounts,
      moduleLevels,
      input.prioritize_byproducts,
      (count) => {
        lastTrial = count;
        onProgress?.({ phase: 'backup', step: 'backup', trialCount: count });
      },
    );
    if (!heuristic) {
      return {
        plan: {
          ...emptyProductionPlan(
            false,
            'Could not find a profitable production path. Try increasing facility counts or checking unlocked recipes.',
          ),
          fallback_reason: reason,
          step_proofs: stepProofs,
        },
        firstMeasure,
      };
    }
    const js = planToJs(prepared, heuristic, null);
    js.proven_optimal = false;
    js.upper_bound = null;
    js.solver_mode = 'heuristic_backup';
    js.fallback_reason = reason;
    js.trial_solves = lastTrial;
    js.step_proofs = [
      ...stepProofs,
      { step: 'heuristic_backup', status: 'Heuristic', proven: false, objective: js.rate_per_second },
    ];
    js.bottlenecks = computeBottlenecks(js, prepared);
    return { plan: js, firstMeasure };
  };

  // 0. Compute optional forced required_items floors using an adaptive feasibility ladder
  const requiredCandidates: Array<{ targetId: string; bestUnitRate: number }> = [];
  for (const targetId of input.required_items) {
    const canonTarget = canonicalBaseItemName(targetId);
    const matching = items.filter(
      (r) =>
        canonicalBaseItemName(r.name) === canonTarget &&
        facilityCounts.getCount(r.facility) > 0 &&
        facilityCounts.canProduce(r.facility, r.facility_level) &&
        (!r.module_requirement ||
          moduleLevels.canUse(r.module_requirement[0], r.module_requirement[1])) &&
        r.production_time > 0,
    );
    if (matching.length === 0) continue;
    const bestUnitRate = Math.max(...matching.map((r) => (r.yield_amount || 1) / r.production_time));
    requiredCandidates.push({ targetId, bestUnitRate });
  }

  const REQ_FLOOR_MULTS = [0.25, 0.1, 0.05, 0.01, 0.002] as const;
  const buildRequiredFloors = (mult: number): Array<[string, number]> =>
    requiredCandidates.map(({ targetId, bestUnitRate }) => [
      `produce:${targetId}`,
      bestUnitRate * mult,
    ]);

  const probeEarnRequiredFloors = (): Array<[string, number]> => {
    for (const mult of REQ_FLOOR_MULTS) {
      const candidate = buildRequiredFloors(mult);
      const testProb = writeLp(items, currency, facilityCounts, moduleLevels, {
        kind: 'Earn',
        floors: candidate,
      });
      if (!testProb.lp || testProb.variables === 0) continue;
      const sol = solveLpProblemWithHighs(testProb, SOLVE_OPTIONS);
      if (sol) return candidate;
    }
    return [];
  };

  // For non-level-up goals, lock required_items before byproducts so byproduct maximization respects them
  const appliedNonLevelUpReqFloors =
    !input.level_up && requiredCandidates.length > 0 ? probeEarnRequiredFloors() : [];
  if (appliedNonLevelUpReqFloors.length > 0) {
    for (const f of appliedNonLevelUpReqFloors) {
      stage.floors.push(f);
    }
  }

  // 1. Optional prioritize_byproducts when no explicit priorities/level_up
  if (input.prioritize_byproducts && currency === 'coins' && !input.level_up) {
    for (const resource of byproducts(items)) {
      const lpProb = writeLp(items, currency, facilityCounts, moduleLevels, {
        kind: 'MostOf',
        resource,
        floors: stage.floors.length > 0 ? stage.floors : undefined,
      });
      const most = solveLpProblemWithHighs(lpProb, SOLVE_OPTIONS);
      if (!most) {
        if (appliedNonLevelUpReqFloors.length > 0) continue;
        return tryBackup(`no plan found for the most ${resource}`);
      }
      allProven = allProven && most.proven;
      stepProofs.push({
        step: `byproduct:${resource}`,
        status: most.proven ? 'Optimal' : 'Time limit reached',
        proven: most.proven,
        objective: most.objective,
      });
      stage.floors.push([resource, most.objective]);
    }
  }

  // 2. Sequential priorities (each preserves the floors of previous priorities)
  for (const target of input.priorities) {
    onProgress?.({ phase: 'exact', step: `priority:${target}`, state: 'start' });
    const alone = stage.floors.length === 0;
    const lpProb = writeLp(items, target, facilityCounts, moduleLevels, {
      kind: 'Earn',
      floors: stage.floors,
    });
    if (!lpProb.lp || lpProb.variables === 0) {
      onProgress?.({ phase: 'exact', step: `priority:${target}`, state: 'done', proven: false });
      return tryBackup(`priority "${target}" has no active recipes under current facilities`);
    }
    const most = solveLpProblemWithHighs(lpProb, SOLVE_OPTIONS);
    onProgress?.({ phase: 'exact', step: `priority:${target}`, state: 'done', proven: most?.proven });
    if (!most) {
      return tryBackup(`no plan found for the most ${target}`);
    }
    if (alone) {
      firstMeasure = { measure: target, objective: most.objective, proven: most.proven };
    }
    allProven = allProven && most.proven;
    stepProofs.push({
      step: `priority:${target}`,
      status: most.proven ? 'Optimal' : 'Time limit reached',
      proven: most.proven,
      objective: most.objective,
    });
    stage.floors.push([target, Math.max(0, most.objective)]);
  }

  const applyCraftGroups = (withLevelUpPace: boolean) => {
    const groups = input.craft_groups ?? [];
    for (const group of groups) {
      const requested = [...new Set(group.filter(Boolean))];
      if (requested.length === 0) continue;
      const activeTargets = requested.filter((targetId) => {
        const canonTarget = canonicalBaseItemName(targetId);
        return items.some(
          (r) =>
            canonicalBaseItemName(r.name) === canonTarget &&
            facilityCounts.getCount(r.facility) > 0 &&
            facilityCounts.canProduce(r.facility, r.facility_level) &&
            (!r.module_requirement ||
              moduleLevels.canUse(r.module_requirement[0], r.module_requirement[1])) &&
            r.production_time > 0,
        );
      });
      if (activeTargets.length === 0) continue;

      const cgProb = writeLp(items, currency, facilityCounts, moduleLevels, {
        kind: 'BalancedGroup',
        targets: activeTargets,
        ...(withLevelUpPace && input.level_up && stage.pace != null
          ? { levelUp: input.level_up, pace: stage.pace }
          : {}),
        floors: stage.floors.length > 0 ? stage.floors : undefined,
      });
      if (!cgProb.lp || cgProb.variables === 0) continue;

      const solvedGroup = solveLpProblemWithHighs(cgProb, solveOptsFor(cgProb));
      if (!solvedGroup) continue;

      allProven = allProven && solvedGroup.proven;
      const targetSet = new Set(activeTargets.map(canonicalBaseItemName));
      const producedByTarget = new Map<string, number>();
      const kinds = cgProb._model?.kinds;
      if (kinds) {
        for (let i = 0; i < kinds.length; i++) {
          const k = kinds[i];
          if (k.kind !== 'Rate') continue;
          const bName = canonicalBaseItemName(k.recipe.name);
          if (!targetSet.has(bName)) continue;
          const rateVal = solvedGroup.values[i] ?? 0;
          if (rateVal > 1e-12) {
            producedByTarget.set(
              bName,
              (producedByTarget.get(bName) ?? 0) + rateVal * (k.recipe.yield_amount || 1),
            );
          }
        }
      }

      for (const targetId of activeTargets) {
        const rate = producedByTarget.get(canonicalBaseItemName(targetId)) ?? 0;
        if (rate > 1e-9) {
          stage.floors.push([`item:${targetId}`, rate * 0.999]);
        }
      }
      stepProofs.push({
        step: `craft_group:${activeTargets.join(',')}`,
        status: solvedGroup.proven ? 'Optimal' : 'Time limit reached',
        proven: solvedGroup.proven,
        objective: solvedGroup.objective,
      });
    }
  };

  // 2b. Craft groups (Aniipods / Growth Fruits) when planning without level_up
  if (!input.level_up) {
    applyCraftGroups(false);
  }

  // 3. RV Level-up pace (trying feasibility ladder for required_items, then unconstrained)
  let levelUpNote: string | null = null;
  if (input.level_up && currency === 'coins' && !levelUpReady(input.level_up)) {
    const attemptLevelUp = (reqFloors: Array<[string, number]>) => {
      const floors = [...stage.floors, ...reqFloors];
      const luProb = writeLp(items, currency, facilityCounts, moduleLevels, {
        kind: 'LevelUp',
        levelUp: input.level_up!,
        floors: floors.length > 0 ? floors : undefined,
      });
      if (!luProb.lp || luProb.variables === 0) return null;
      return solveLpProblemWithHighs(luProb, SOLVE_OPTIONS);
    };

    onProgress?.({ phase: 'exact', step: 'level_up', state: 'start' });
    let appliedReqFloors: Array<[string, number]> = [];
    let fastest: ReturnType<typeof solveLpProblemWithHighs> = null;
    if (requiredCandidates.length > 0) {
      for (const mult of REQ_FLOOR_MULTS) {
        const candidate = buildRequiredFloors(mult);
        const sol = attemptLevelUp(candidate);
        if (sol && sol.objective > 1e-9) {
          fastest = sol;
          appliedReqFloors = candidate;
          break;
        }
      }
      if (!fastest) {
        fastest = attemptLevelUp([]);
      }
    } else {
      fastest = attemptLevelUp([]);
    }

    onProgress?.({ phase: 'exact', step: 'level_up', state: 'done', proven: fastest?.proven });
    if (!fastest) {
      return tryBackup('no plan found for the level-up');
    }
    if (appliedReqFloors.length > 0) {
      for (const f of appliedReqFloors) {
        stage.floors.push(f);
      }
    }
    if (stage.floors.length === 0) {
      firstMeasure = { measure: 'level_up', objective: fastest.objective, proven: fastest.proven };
    }
    stepProofs.push({
      step: 'level_up',
      status: fastest.proven ? 'Optimal' : 'Time limit reached',
      proven: fastest.proven,
      objective: fastest.objective,
    });
    if (fastest.objective > 1e-9) {
      allProven = allProven && fastest.proven;
      stage.pace = fastest.objective;
    } else {
      levelUpNote = 'unreachable';
    }
  } else if (input.level_up && requiredCandidates.length > 0) {
    for (const f of probeEarnRequiredFloors()) {
      stage.floors.push(f);
    }
  }

  // 3a. Craft groups alongside optimal level-up pace (before byproducts lock Mine/Farmland surplus)
  if (input.level_up) {
    applyCraftGroups(stage.pace != null);
  }

  // 3b. Maximize Wood Blocks & Mineral Sand alongside optimal level-up pace when prioritized
  if (input.level_up && stage.pace != null && input.prioritize_byproducts && currency === 'coins') {
    const bpOrder = [...byproducts(items)].sort((a, b) => {
      if (a === 'Wood Blocks') return -1;
      if (b === 'Wood Blocks') return 1;
      return a.localeCompare(b);
    });
    for (const resource of bpOrder) {
      const bpProb = writeLp(items, currency, facilityCounts, moduleLevels, {
        kind: 'MostOf',
        resource,
        levelUp: input.level_up,
        pace: stage.pace,
        floors: stage.floors.length > 0 ? stage.floors : undefined,
      });
      if (!bpProb.lp || bpProb.variables === 0) continue;
      const most = solveLpProblemWithHighs(bpProb, solveOptsFor(bpProb));
      if (most && most.objective > 1e-9) {
        allProven = allProven && most.proven;
        stepProofs.push({
          step: `level_up_byproduct:${resource}`,
          status: most.proven ? 'Optimal' : 'Time limit reached',
          proven: most.proven,
          objective: most.objective,
        });
        stage.floors.push([resource, most.objective]);
      }
    }
  }

  // 3c & 4. Optionally keep all reachable coin-producing processing machines active, then solve main objective
  let mainGoal: Goal | null = null;
  let finalProb: LpProblem | null = null;
  let solved: ReturnType<typeof solveLpProblemWithHighs> = null;
  let didOptimisticAllActive = false;

  if (input.level_up && stage.pace != null && input.activate_all_machines && currency === 'coins') {
    const coinProcFacs = new Set<string>();
    for (const r of items) {
      if (
        facilityCounts.getCount(r.facility) > 0 &&
        facilityCounts.canProduce(r.facility, r.facility_level) &&
        (!r.module_requirement ||
          moduleLevels.canUse(r.module_requirement[0], r.module_requirement[1])) &&
        r.production_time > 0 &&
        r.raw_materials != null &&
        r.raw_materials.length > 0 &&
        r.sell_currency === 'coins' &&
        r.sell_value > 0
      ) {
        coinProcFacs.add(r.facility);
      }
    }
    if (coinProcFacs.size > 0) {
      const optimisticStage: PipelineStage = {
        ...stage,
        minActiveProcessors: coinProcFacs.size,
      };
      const optimisticGoal = stageGoal(input, optimisticStage);
      const optimisticProb = writeLp(items, currency, facilityCounts, moduleLevels, optimisticGoal);
      if (optimisticProb.lp && optimisticProb.variables > 0) {
        onProgress?.({ phase: 'exact', step: 'final', state: 'start' });
        const optimisticSol = solveLpProblemWithHighs(optimisticProb, solveOptsFor(optimisticProb));
        if (optimisticSol) {
          didOptimisticAllActive = true;
          stage.minActiveProcessors = coinProcFacs.size;
          mainGoal = optimisticGoal;
          finalProb = optimisticProb;
          solved = optimisticSol;
          stepProofs.push({
            step: 'active_processors',
            status: 'Optimal',
            proven: true,
            objective: coinProcFacs.size,
          });
        }
      }
    }
  }

  if (!didOptimisticAllActive) {
    if (input.level_up && stage.pace != null && input.activate_all_machines && currency === 'coins') {
      const actProb = writeLp(items, currency, facilityCounts, moduleLevels, {
        kind: 'ActiveProcessors',
        levelUp: input.level_up,
        pace: stage.pace,
        floors: stage.floors.length > 0 ? stage.floors : undefined,
      });
      if (actProb.lp && actProb.variables > 0) {
        const actSol = solveLpProblemWithHighs(actProb, { mip_rel_gap: 1e-4, time_limit: 10 });
        if (actSol && actSol.objective >= 1 - 1e-6) {
          const count = Math.max(1, Math.round(actSol.objective));
          allProven = allProven && actSol.proven;
          stepProofs.push({
            step: 'active_processors',
            status: actSol.proven ? 'Optimal' : 'Time limit reached',
            proven: actSol.proven,
            objective: count,
          });
          stage.minActiveProcessors = count;
        }
      }
    }

    mainGoal = stageGoal(input, stage);
    finalProb = writeLp(items, currency, facilityCounts, moduleLevels, mainGoal);
    if (!finalProb.lp || finalProb.variables === 0) {
      return tryBackup('no eligible recipes exist for this homeland configuration');
    }
    onProgress?.({ phase: 'exact', step: 'final', state: 'start' });
    solved = solveLpProblemWithHighs(finalProb, solveOptsFor(finalProb));
  }

  const alone = stage.floors.length === 0 && stage.pace == null;
  if (!solved || !mainGoal || !finalProb) {
    onProgress?.({ phase: 'exact', step: 'final', state: 'done', proven: false });
    return tryBackup('the MILP solver found no feasible plan within limits');
  }
  if (alone) {
    firstMeasure = { measure: 'coins', objective: solved.objective, proven: solved.proven };
  }
  let proven = solved.proven && allProven;
  let bound = solved.objective;

  if (!proven) {
    const relaxedLp = finalProb.lp.replace(/\nGeneral\n[\s\S]*\nEnd/, '\nEnd');
    const relRes = solveLpWithHighs(relaxedLp, {});
    if (relRes && Number.isFinite(relRes.ObjectiveValue) && relRes.Columns) {
      const rVals = columnValues(finalProb.variables, relRes.Columns);
      bound = Math.max(bound, (relRes.ObjectiveValue ?? 0) + tiebreakOf(finalProb.tiebreak, rVals));
    }
  }
  stepProofs.push({
    step: 'final',
    status: solved.proven ? 'Optimal' : 'Time limit reached',
    proven: solved.proven,
    objective: solved.objective,
  });
  onProgress?.({ phase: 'exact', step: 'final', state: 'done', proven: solved.proven });

  const buildCheckedJsPlan = (
    goalToBuild: Goal,
    values: readonly number[],
    isProven: boolean,
    upperBound: number,
    preBuiltModel?: LpProblem['_model'],
  ): JsProductionPlan | null => {
    const luCheck =
      goalToBuild.kind === 'EarnWhileLevelingUp' || goalToBuild.kind === 'StockUp'
        ? goalToBuild.levelUp
        : undefined;
    const exact = planFromValues(
      items,
      currency,
      facilityCounts,
      moduleLevels,
      goalToBuild,
      values,
      isProven,
      upperBound,
      preBuiltModel,
    );
    if (!exact) return null;
    if (exact.rate_per_second <= 0 && !luCheck && input.priorities.length === 0 && input.required_items.length === 0 && !input.season) {
      return null;
    }
    const chk = checkPlan(exact, items, currency, facilityCounts, moduleLevels, luCheck);
    if (!chk.ok) {
      fallbackReason = `Exact plan failed check: ${chk.error}`;
      return null;
    }
    const report = luCheck ? levelUpReport(exact, items, luCheck, currency) : null;
    const prodPlan = toProductionPlan(exact, items, currency, facilityCounts, {
      skipLayouts: Boolean(input.skip_layouts),
    });
    const js = planToJs(prepared, prodPlan, [exact.proven_optimal, exact.upper_bound]);
    js.level_up = report;
    js.staffing = exact.staffing;
    js.level_up_note = levelUpNote;
    if (input.season) {
      js.season_points = targetRate(exact, items, SEASON_POINTS);
    }
    const prioEntries = input.priorities.map((target) => ({
      target,
      per_second: targetRate(exact, items, target),
      items: targetItems(exact, items, target),
      streams: targetStreams(exact, items, target),
    }));
    const existingTargets = new Set(prioEntries.map((p) => p.target));
    for (const reqId of input.required_items) {
      const target = `item:${reqId}`;
      if (existingTargets.has(target)) continue;
      const soldRate = targetRate(exact, items, target);
      const prod = producedTargetDetails(exact, items, reqId);
      prioEntries.push({
        target,
        per_second: prod.per_second > soldRate ? prod.per_second : soldRate,
        items: prod.items.length > 0 ? prod.items : targetItems(exact, items, target),
        streams: prod.streams.length > 0 ? prod.streams : targetStreams(exact, items, target),
      });
      existingTargets.add(target);
    }
    js.priorities = prioEntries;
    js.net_rates = [...netRates(exact, items).entries()].sort((a, b) => a[0].localeCompare(b[0]));
    js.solver_mode = exact.proven_optimal ? 'exact_proven' : 'exact_time_limited';
    js.step_proofs = [...stepProofs];
    js.bottlenecks = computeBottlenecks(js, prepared);
    return js;
  };

  // 5. Optional Level-up StockUp pass (spends spare Bench/Kiln time on extra level-up mats)
  if (stage.pace != null) {
    const stockStage: PipelineStage = { ...stage, coins: solved.objective };
    const stockGoal = stageGoal(input, stockStage);
    const stockProb = writeLp(items, currency, facilityCounts, moduleLevels, stockGoal);
    onProgress?.({ phase: 'exact', step: 'stock_up', state: 'start' });

    const stockRelaxedLp = stockProb.lp.replace(/\nGeneral\n[\s\S]*\nEnd/, '\nEnd');
    const stockRelRes = solveLpWithHighs(stockRelaxedLp, {});
    const stockRelObj =
      stockRelRes && Number.isFinite(stockRelRes.ObjectiveValue) && stockRelRes.Columns
        ? (stockRelRes.ObjectiveValue ?? 0) +
          tiebreakOf(stockProb.tiebreak, columnValues(stockProb.variables, stockRelRes.Columns))
        : Infinity;

    let stocked: ReturnType<typeof solveLpProblemWithHighs> = null;
    const fixedEnvProb = writeStockUpFixedEnvLp(stockProb, finalProb, solved.values);
    if (fixedEnvProb) {
      const fixedSol = solveLpProblemWithHighs(fixedEnvProb, { mip_rel_gap: 0, time_limit: 5 });
      if (
        fixedSol &&
        fixedSol.objective >= stockRelObj - Math.max(1e-3, 1e-4 * Math.abs(stockRelObj))
      ) {
        stocked = fixedSol;
      } else {
        const fullSol = solveLpProblemWithHighs(stockProb, { mip_rel_gap: 1e-4, time_limit: 8 });
        stocked =
          fullSol && (!fixedSol || fullSol.objective > fixedSol.objective) ? fullSol : fixedSol;
      }
    } else {
      stocked = solveLpProblemWithHighs(stockProb, solveOptsFor(stockProb));
    }

    onProgress?.({ phase: 'exact', step: 'stock_up', state: 'done', proven: stocked?.proven });
    if (stocked) {
      onProgress?.({ phase: 'exact', step: 'check', state: 'start' });
      const stockJs = buildCheckedJsPlan(
        stockGoal,
        stocked.values,
        proven && stocked.proven,
        bound,
        stockProb._model,
      );
      if (stockJs) {
        stockJs.step_proofs = [
          ...stepProofs,
          {
            step: 'stock_up',
            status: stocked.proven ? 'Optimal' : 'Time limit reached',
            proven: stocked.proven,
            objective: stocked.objective,
          },
        ];
        onProgress?.({ phase: 'exact', step: 'check', state: 'done', proven: stockJs.proven_optimal ?? false });
        return { plan: stockJs, firstMeasure };
      }
    }
  }

  // 6. Standard check + strict feasibility tolerance retry if primal tolerance failed
  onProgress?.({ phase: 'exact', step: 'check', state: 'start' });
  let finalJs = buildCheckedJsPlan(mainGoal, solved.values, proven, bound, finalProb._model);
  if (!finalJs) {
    const strict = solveLpProblemWithHighs(finalProb, STRICT_OPTIONS);
    if (strict) {
      finalJs = buildCheckedJsPlan(
        mainGoal,
        strict.values,
        strict.proven && allProven,
        Math.max(bound, strict.objective),
        finalProb._model,
      );
    }
  }
  if (!finalJs) {
    onProgress?.({ phase: 'exact', step: 'check', state: 'done', proven: false });
    return tryBackup(fallbackReason || 'the exact plan failed verification');
  }

  onProgress?.({ phase: 'exact', step: 'check', state: 'done', proven: finalJs.proven_optimal ?? false });
  return { plan: finalJs, firstMeasure };
}

export function runTimeToReach(input: {
  plan: JsProductionPlan;
  target?: number;
  current?: number;
  seconds?: number | null;
}): JsGoalResult {
  if (!input.plan?.success) {
    return {
      success: false,
      error: 'No valid production plan to compute a goal from.',
      total_time_seconds: 0,
      total_time_formatted: '0s',
      amount_produced: 0,
      products: [],
      byproducts: [],
      seed_requirements: [],
    };
  }

  const prodPlan: ProductionPlan = {
    currency: input.plan.currency,
    rate_per_second: input.plan.rate_per_second,
    income_streams: input.plan.income_streams.map((p) => ({
      item_name: p.item_name,
      facility: p.facility,
      sell_value: p.sell_value,
      rate_per_second: p.rate_per_second,
      units_per_second: p.units_per_second,
      lead_time: p.lead_time_seconds,
      total_units: p.total_units,
      total_value: p.total_value,
    })),
    coin_items: input.plan.coin_items.map((s) => ({
      item_name: s.item_name,
      facility: s.facility,
      facility_count: s.facility_count,
      status: s.status as PlanStep['status'],
      reason: s.reason,
      is_grower: s.is_grower,
      cycle_time: s.cycle_time,
      environment: s.environment,
      busy_units: s.busy_units,
      crew: s.crew,
    })),
    byproduct_rates: input.plan.byproduct_rates,
    environment_assignments: input.plan.environment_assignments.map((a) => ({
      building: a.building,
      mode: a.mode,
      units: a.units,
      covered: a.covered.map((c): [string, number] => [c.facility, c.count]),
      layouts: a.layouts.map((l) => l.map((p) => ({ ...p }))),
      partner: a.partner ?? null,
      zone: a.zone ?? null,
      pair_modes: a.pair_modes ?? null,
    })),
    candidates_evaluated: input.plan.candidates_evaluated,
    trial_solves: input.plan.trial_solves,
  };

  const goal =
    input.seconds != null
      ? productionOver(prodPlan, Math.max(0, input.seconds))
      : timeToReachGoal(prodPlan, input.target ?? 0, input.current ?? 0);

  if (!goal) {
    return {
      success: false,
      error: 'This goal would take an unreasonably long time to reach.',
      total_time_seconds: 0,
      total_time_formatted: '0s',
      amount_produced: 0,
      products: [],
      byproducts: [],
      seed_requirements: [],
    };
  }

  return {
    success: true,
    error: null,
    total_time_seconds: goal.total_time,
    total_time_formatted: formatTime(goal.total_time),
    amount_produced: goal.amount_produced,
    products: goal.products.map((p) => ({
      item_name: p.item_name,
      facility: p.facility,
      sell_value: p.sell_value,
      rate_per_second: p.rate_per_second,
      units_per_second: p.units_per_second,
      lead_time_seconds: p.lead_time,
      total_units: p.total_units,
      total_value: p.total_value,
      points: 0,
    })),
    byproducts: goal.byproducts,
    seed_requirements: goal.seed_requirements.map((s) => ({
      facility: s.facility,
      item_name: s.item_name,
      facility_count: s.facility_count,
      seeds_per_plot: s.seeds_per_plot,
      total_seeds: s.total_seeds,
    })),
  };
}

export interface RankCandidateInput {
  input: JsPlanInput;
}

export interface RankReportItem {
  index: number;
  top: number | null;
  coins?: { base: number; value: number } | null;
  proven?: boolean;
}

const RANK_MIN_GAIN = 1e-3;

export function runRankImprovements(
  payload: {
    measure: string;
    base: JsPlanInput;
    candidates: JsPlanInput[];
    baseTop?: FirstMeasure | null;
  },
  overrides: PreparedOverrides = {},
  onReport?: (report: RankReportItem) => void,
): RankReportItem[] {
  const { measure, base, candidates, baseTop: given } = payload;
  const results: RankReportItem[] = [];

  const emit = (r: RankReportItem) => {
    results.push(r);
    onReport?.(r);
  };

  const topOf = (inp: JsPlanInput) => {
    const p = prepareInput(inp, overrides);
    let lpProb: LpProblem;
    if (measure === 'level_up') {
      if (!p.input.level_up || levelUpReady(p.input.level_up)) return null;
      lpProb = writeLp(p.items, p.input.currency || 'coins', p.facilityCounts, p.moduleLevels, {
        kind: 'LevelUp',
        levelUp: p.input.level_up,
      });
    } else {
      lpProb = writeLp(p.items, measure, p.facilityCounts, p.moduleLevels, {
        kind: 'Earn',
        floors: [],
      });
    }
    if (!lpProb.lp || lpProb.variables === 0) return null;
    return solveLpProblemWithHighs(lpProb, SOLVE_OPTIONS);
  };

  const coinsAt = (inp: JsPlanInput, top: number) => {
    if (measure === 'coins') return null;
    const p = prepareInput(inp, overrides);
    let lpProb: LpProblem;
    if (measure === 'level_up') {
      if (!p.input.level_up) return null;
      lpProb = writeLp(p.items, 'coins', p.facilityCounts, p.moduleLevels, {
        kind: 'EarnWhileLevelingUp',
        levelUp: p.input.level_up,
        pace: top,
      });
    } else {
      lpProb = writeLp(p.items, 'coins', p.facilityCounts, p.moduleLevels, {
        kind: 'Earn',
        floors: [[measure, Math.max(0, top)]],
      });
    }
    if (!lpProb.lp || lpProb.variables === 0) return null;
    return solveLpProblemWithHighs(lpProb, SOLVE_OPTIONS);
  };

  const baseTop =
    given && given.measure === measure
      ? { objective: given.objective, proven: given.proven }
      : topOf(base);

  if (!baseTop) {
    emit({ index: -1, top: null });
    return results;
  }

  let baseCoins: ReturnType<typeof coinsAt> | undefined;
  emit({ index: -1, top: baseTop.objective, proven: baseTop.proven });

  for (let index = 0; index < candidates.length; index++) {
    const top = topOf(candidates[index]);
    if (!top) {
      emit({ index, top: null });
      continue;
    }
    let coins: { base: number; value: number } | null = null;
    let proven = top.proven;
    if (measure !== 'coins' && top.objective <= baseTop.objective * (1 + RANK_MIN_GAIN)) {
      if (baseCoins === undefined) baseCoins = coinsAt(base, baseTop.objective);
      const candidateCoins = coinsAt(candidates[index], top.objective);
      if (baseCoins && candidateCoins) {
        coins = { base: baseCoins.objective, value: candidateCoins.objective };
        proven = proven && baseCoins.proven && candidateCoins.proven;
      }
    }
    emit({ index, top: top.objective, coins, proven });
  }

  return results;
}

export function getAllRecipesInfo(overrides: PreparedOverrides = {}): RecipeInfo[] {
  const items = [
    ...(overrides.baseItems ?? getEmbeddedItems()),
    ...(overrides.seasonItems ?? getEmbeddedSeasonItems()),
  ];
  const requirements = overrides.requirements ?? getEmbeddedAniimoRequirements();
  const unverified = overrides.unverifiedList ?? getEmbeddedUnverified();
  const growerSteps = overrides.growerSteps ?? getEmbeddedGrowerSteps();

  return items
    .filter((item) => !item.name.endsWith(UNCOVERED_SUFFIX))
    .map((item) => {
      const req = requirements.get(item.name);
      return {
        name: item.name,
        facility: item.facility,
        facility_level: item.facility_level,
        sell_currency: item.sell_currency,
        sell_value: item.sell_value,
        production_time: item.production_time,
        workload: item.workload ?? null,
        yield_amount: item.yield_amount,
        cost: item.cost ?? null,
        raw_materials: item.raw_materials ?? null,
        required_amount: item.required_amount ?? null,
        module_requirement: item.module_requirement ?? null,
        byproduct: item.byproduct ?? null,
        aniimo: req ? [req[0], req[1]] : null,
        verified: !unverified.some(([n, f]) => n === item.name && f === item.facility),
        jobs: growerSteps.get(item.name).map((s): [string, string, number] => [
          s.step,
          s.ability,
          s.min_level,
        ]),
        environment: item.environment ?? null,
        byproduct_item: item.byproduct
          ? (BYPRODUCT_ITEMS.find(([r]) => r === item.byproduct![0])?.[1] ?? null)
          : null,
        season: item.season != null,
        season_seed_cost:
          item.season && item.season.seed_cost > 0 ? item.season.seed_cost : null,
      };
    });
}
