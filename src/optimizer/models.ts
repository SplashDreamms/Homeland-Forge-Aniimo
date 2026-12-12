// Ported faithfully from core-engine

export const MAX_ANIIMO_LEVEL = 4;

export const ABILITY_DEFAULTS: ReadonlyArray<[string, number]> = [
  ['Perfumery', 3],
];

export const WATERING_ABILITY = 'Water';
export const WATERINGS_PER_CYCLE = 2;
export const WATERING_COUNT = WATERINGS_PER_CYCLE;
export const WATERING_SAVES = 0.125;
export const WATERING_WORKLOAD = 3.0;
export const GATHERING_RATE_PER_LEVEL = 0.5;
export const PERSONALITY_BONUS = 1.2;

export const BYPRODUCT_ITEMS: ReadonlyArray<[string, string]> = [
  ['Wood Blocks', 'wood_block'],
  ['Mineral Sand', 'mineral_sand'],
];

export const SEASON_POINTS = 'season_points';
export const UNCOVERED_SUFFIX = '__uncovered';
export const CREW_SUFFIX = '__by';

export const FACILITIES_WITHOUT_PERSONALITY: readonly string[] = [
  'Dance Pad Polisher',
  'Aniipod Maker',
];

export const ENVIRONMENT_BUILDINGS: ReadonlyArray<[string, readonly string[]]> = [
  ['Heat Furnace', ['Warm', 'Scorching']],
  ['Cooling Unit', ['Cool', 'Freeze']],
  ['Sunlamp', ['Adequate']],
];

export const ENVIRONMENT_GATED_FACILITIES: ReadonlyArray<[string, number]> = [
  ['Farmland', 2.0],
  ['Woodland', 4.0],
  ['Tidewhisper Sandcastle', 5.0],
  ['Starfall Hammock', 5.0],
  ['Floral Windmill', 5.0],
];

export const COVERAGE_RADIUS = 4.5;
export const COVERAGE_STEP = 0.25;

export const GROWTH_SPEED_BONUSES = [0.0, 0.08, 0.17, 0.25, 0.34, 0.42, 0.51, 0.59, 0.68];
export const PROCESSOR_SPEED_BONUSES = [0.0, 0.09, 0.18, 0.27, 0.36, 0.45, 0.54, 0.63, 0.72];

export function defaultLevelFor(ability: string): number {
  const found = ABILITY_DEFAULTS.find(([a]) => a === ability);
  return found ? found[1] : MAX_ANIIMO_LEVEL;
}

export function byproductItem(resource: string): string | undefined {
  return BYPRODUCT_ITEMS.find(([r]) => r === resource)?.[1];
}

export function byproductResourceName(itemName: string): string | undefined {
  return BYPRODUCT_ITEMS.find(([, i]) => i === itemName)?.[0];
}

export const QUICK_PREFIX = 'quick_';

export function baseItemName(name: string): string {
  const idx = name.lastIndexOf(CREW_SUFFIX);
  let base = name;
  if (idx !== -1) {
    const member = name.slice(idx + CREW_SUFFIX.length);
    if (member.length > 0 && /^\d+$/.test(member)) {
      base = name.slice(0, idx);
    }
  }
  return base.endsWith(UNCOVERED_SUFFIX) ? base.slice(0, -UNCOVERED_SUFFIX.length) : base;
}

export function canonicalBaseItemName(name: string): string {
  const base = baseItemName(name);
  return base.startsWith(QUICK_PREFIX) ? base.slice(QUICK_PREFIX.length) : base;
}

export function isUncoveredName(name: string): boolean {
  return name.endsWith(UNCOVERED_SUFFIX);
}

export function facilityFootprint(facility: string): number | undefined {
  return ENVIRONMENT_GATED_FACILITIES.find(([f]) => f === facility)?.[1];
}

export function growthSpeedBonus(level: number): number {
  return GROWTH_SPEED_BONUSES[Math.min(Math.max(0, level), GROWTH_SPEED_BONUSES.length - 1)];
}

export function processorSpeedBonus(level: number): number {
  return PROCESSOR_SPEED_BONUSES[Math.min(Math.max(0, level), PROCESSOR_SPEED_BONUSES.length - 1)];
}

export function baseWorkRate(required: number): number {
  return 1.0 + 0.25 * (Math.max(1, required) - 1);
}

function processorSpeed(above: number): number {
  return above === 0 ? 1.0 : 2.0 + above;
}

/**
 * Workload per second efficiency (1.0 = 100%) for Aniimo ability `level` on a recipe
 * needing `required`, at a gathering facility or a processor.
 */
export function workEfficiency(level: number, required: number, gathering: boolean): number {
  const req = Math.max(1, required);
  const lvl = Math.max(req, level);
  const above = lvl - req;
  if (!gathering) {
    return processorSpeed(above);
  }
  return 1.0 + (GATHERING_RATE_PER_LEVEL * above) / baseWorkRate(req);
}

export function hasPersonalityBonus(facility: string): boolean {
  return !FACILITIES_WITHOUT_PERSONALITY.includes(facility);
}

export function noPersonalityEfficiency(level: number, required: number): number {
  const req = Math.max(1, required);
  const clamped = Math.max(req, Math.min(MAX_ANIIMO_LEVEL, Math.max(1, level)));
  return 1.0 + 0.4 * (clamped - req);
}

export function isResidentFacility(facility: string): boolean {
  return [
    'Tidewhisper Sandcastle',
    'Dewy House',
    'Nimbus Bed',
    'Starfall Hammock',
    'Floral Windmill',
  ].includes(facility);
}

export function uncoveredEfficiency(env: string): number | undefined {
  switch (env) {
    case 'Cool':
    case 'Warm':
      return 0.8;
    case 'Freeze':
    case 'Scorching':
      return 0.5;
    default:
      return undefined;
  }
}

export function wateredTime(seconds: number, atFullSpeed: number): number {
  return Math.max(0, seconds - 2.0 * WATERING_SAVES * atFullSpeed);
}

export interface SeasonTerms {
  points: number;
  seed_cost: number;
  currency_per_day?: number | null;
  max_plots?: number | null;
  min_plots?: number | null;
  max_harvests_per_day?: number | null;
  min_harvests_per_day?: number | null;
}

export interface ProductionItem {
  name: string;
  facility: string;
  raw_materials?: string[] | null;
  required_amount?: number[] | null;
  cost?: number | null;
  sell_currency: string;
  sell_value: number;
  production_time: number;
  yield_amount: number;
  energy?: number | null;
  facility_level: number;
  module_requirement?: [string, number] | null;
  workload?: number | null;
  byproduct?: [string, number] | null;
  environment?: string | null;
  season?: SeasonTerms | null;
  crew?: number | null;
  takes_turns?: boolean;
}

export function itemEarns(item: ProductionItem, currency: string): number {
  if (currency === SEASON_POINTS) {
    return item.season ? item.season.points : 0.0;
  }
  if (currency.startsWith('item:')) {
    const targetId = currency.slice(5);
    return canonicalBaseItemName(item.name) === canonicalBaseItemName(targetId) ? 1.0 : 0.0;
  }
  return item.sell_currency === currency ? item.sell_value : 0.0;
}

export class Worker {
  suitability: number;
  personality_bonus: boolean;

  constructor(suitability = 1, personality_bonus = false) {
    this.suitability = suitability;
    this.personality_bonus = personality_bonus;
  }

  speed(required: number, gathering: boolean): number {
    const clamped = Math.min(MAX_ANIIMO_LEVEL, Math.max(1, this.suitability));
    const base = workEfficiency(clamped, required, gathering);
    return this.personality_bonus ? base * PERSONALITY_BONUS : base;
  }

  secondsFor(workload: number, required: number, gathering: boolean): number {
    const base = gathering ? baseWorkRate(required) : 1.0;
    return workload / (this.speed(required, gathering) * base);
  }

  secondsForItem(item: ProductionItem, workload: number, required: number): number {
    if (!hasPersonalityBonus(item.facility)) {
      return workload / (noPersonalityEfficiency(this.suitability, required) * baseWorkRate(required));
    }
    const isGathering = !item.raw_materials || item.raw_materials.length === 0;
    return this.secondsFor(workload, required, isGathering);
  }
}

export class Workers {
  byFacility = new Map<string, Worker>();

  set(facility: string, worker: Worker): this {
    this.byFacility.set(facility, worker);
    return this;
  }

  get(facility: string): Worker {
    return this.byFacility.get(facility) ?? new Worker(1, false);
  }

  apply(requirements: AniimoRequirements, items: ProductionItem[]): void {
    for (const item of items) {
      if (item.workload == null) continue;
      const req = requirements.get(item.name);
      const required = req ? req[1] : 1;
      item.production_time = this.get(item.facility).secondsForItem(item, item.workload, required);
    }
  }
}

export class AniimoLevels {
  defaultLevel: number;
  byAbility = new Map<string, number>();

  constructor(defaultLevel = MAX_ANIIMO_LEVEL, byAbility?: Record<string, number>) {
    this.defaultLevel = defaultLevel;
    if (byAbility) {
      for (const [k, v] of Object.entries(byAbility)) {
        this.byAbility.set(k, v);
      }
    }
  }

  levelFor(ability: string): number {
    const explicit = this.byAbility.get(ability);
    const chosen = explicit !== undefined ? explicit : Math.min(this.defaultLevel, defaultLevelFor(ability));
    return Math.min(MAX_ANIIMO_LEVEL, Math.max(1, chosen));
  }
}

export type AniimoSetup =
  | { kind: 'Minimum' }
  | { kind: 'Best'; levels: AniimoLevels }
  | { kind: 'PerFacility'; workers: Workers };

export class AniimoRequirements {
  map = new Map<string, [string, number]>();

  insert(name: string, ability: string, minLevel: number): this {
    this.map.set(name, [ability, minLevel]);
    return this;
  }

  get(name: string): [string, number] | undefined {
    return this.map.get(name);
  }

  workerFor(item: string, setup: AniimoSetup): Worker {
    return this.workerForAt(item, '', setup);
  }

  workerForAt(name: string, facility: string, setup: AniimoSetup): Worker {
    const entry = this.get(name);
    switch (setup.kind) {
      case 'Best': {
        const ability = entry ? entry[0] : '';
        return new Worker(setup.levels.levelFor(ability), hasPersonalityBonus(facility));
      }
      case 'PerFacility': {
        const worker = setup.workers.get(facility);
        return new Worker(
          Math.min(MAX_ANIIMO_LEVEL, Math.max(1, worker.suitability)),
          worker.personality_bonus && hasPersonalityBonus(facility),
        );
      }
      case 'Minimum':
        return new Worker(entry ? entry[1] : 1, false);
    }
  }

  apply(setup: AniimoSetup, items: ProductionItem[]): void {
    for (const item of items) {
      if (item.workload == null) continue;
      const required = this.get(item.name)?.[1] ?? 1;
      const worker = this.workerForAt(item.name, item.facility, setup);
      item.production_time = worker.secondsForItem(item, item.workload, required);
    }
  }
}

export interface GrowerStep {
  step: string;
  ability: string;
  min_level: number;
  workload: number;
}

export class GrowerSteps {
  byItem = new Map<string, GrowerStep[]>();

  insert(name: string, step: GrowerStep): this {
    const list = this.byItem.get(name) ?? [];
    list.push(step);
    this.byItem.set(name, list);
    return this;
  }

  get(name: string): GrowerStep[] {
    return this.byItem.get(baseItemName(name)) ?? [];
  }

  withWatering(): GrowerSteps {
    const out = new GrowerSteps();
    for (const [k, list] of this.byItem) {
      const jobs = list.map((s) => ({ ...s }));
      const sowingIdx = jobs.findIndex((j) => j.step === 'Sowing');
      const at = sowingIdx >= 0 ? sowingIdx + 1 : Math.min(jobs.length, 1);
      for (let offset = 0; offset < WATERINGS_PER_CYCLE; offset++) {
        jobs.splice(at + offset, 0, {
          step: 'Watering',
          ability: WATERING_ABILITY,
          min_level: 1,
          workload: WATERING_WORKLOAD,
        });
      }
      out.byItem.set(k, jobs);
    }
    return out;
  }
}

export interface RosterAniimo {
  count: number;
  abilities: Record<string, number>;
  personalities: string[];
}

export interface Crew {
  members: RosterAniimo[];
  residents: Set<string>;
  environment: Record<string, string>;
  personalities: Record<string, string>;
}

export function memberAbilityLevel(aniimo: RosterAniimo, ability: string): number {
  return aniimo.abilities[ability] ?? 0;
}

export function crewWorker(
  crew: Crew,
  memberIdx: number,
  item: ProductionItem,
  requirements: AniimoRequirements,
): Worker | null {
  const aniimo = crew.members[memberIdx];
  if (!aniimo) return null;
  const req = requirements.get(baseItemName(item.name));
  if (!req) return null;
  const [ability] = req;
  const reward = crew.personalities[item.facility];
  const bonus =
    hasPersonalityBonus(item.facility) &&
    reward !== undefined &&
    aniimo.personalities.includes(reward);
  return new Worker(memberAbilityLevel(aniimo, ability), bonus);
}

export function crewVariants(
  items: ProductionItem[],
  crew: Crew,
  requirements: AniimoRequirements,
  growerSteps: GrowerSteps,
): ProductionItem[] {
  const can = (ability: string, level: number): boolean =>
    crew.members.some((m) => m.count > 0 && memberAbilityLevel(m, ability) >= level);
  const waters = can(WATERING_ABILITY, 1);

  // Each crop's own watered grow time, which watering is measured against.
  const watered = new Map<string, number>();
  for (const i of items) {
    if (i.workload == null && !i.name.endsWith(UNCOVERED_SUFFIX)) {
      watered.set(i.name, i.production_time);
    }
  }

  const out: ProductionItem[] = [];
  for (const item of items) {
    const req = requirements.get(baseItemName(item.name));
    if (item.workload != null && req) {
      const [ability, required] = req;
      let fastest = Infinity;
      for (let member = 0; member < crew.members.length; member++) {
        const aniimo = crew.members[member];
        if (aniimo.count === 0 || memberAbilityLevel(aniimo, ability) < required) {
          continue;
        }
        const variant: ProductionItem = {
          ...item,
          name: `${item.name}${CREW_SUFFIX}${member}`,
          crew: member,
        };
        const worker = crewWorker(crew, member, variant, requirements);
        if (worker) {
          variant.production_time = worker.secondsForItem(variant, item.workload, required);
          if (variant.production_time < fastest) fastest = variant.production_time;
          out.push(variant);
        }
      }
      // Kept for its price and timing only; facility_level set out of reach.
      out.push({
        ...item,
        facility_level: Number.MAX_SAFE_INTEGER,
        production_time: Number.isFinite(fastest) ? fastest : item.production_time,
      });
    } else if (item.workload == null && item.production_time > 0 && (!item.raw_materials || item.raw_materials.length === 0)) {
      const jobs = growerSteps.get(baseItemName(item.name));
      const allDoable = jobs
        .filter((job) => job.step !== 'Watering')
        .every((job) => can(job.ability, job.min_level));
      if (!allDoable) {
        continue;
      }
      const next = { ...item };
      if (!waters) {
        const own = watered.get(baseItemName(item.name)) ?? next.production_time;
        next.production_time += (2.0 * WATERING_SAVES * own) / (1.0 - 2.0 * WATERING_SAVES);
      }
      out.push(next);
    } else {
      out.push({ ...item });
    }
  }
  return out;
}

export function addUncoveredVariants(items: ProductionItem[]): void {
  const extra: ProductionItem[] = [];
  for (const item of items) {
    if (!item.environment) continue;
    if (item.workload != null || item.production_time <= 0) continue;
    const eff = uncoveredEfficiency(item.environment);
    if (eff === undefined) continue;
    extra.push({
      ...item,
      name: `${item.name}${UNCOVERED_SUFFIX}`,
      production_time: item.production_time / eff,
      environment: null,
    });
  }
  items.push(...extra);
}

export function applyWatering(items: ProductionItem[]): void {
  const fullSpeed = new Map<string, number>();
  for (const item of items) {
    if (!item.name.endsWith(UNCOVERED_SUFFIX)) {
      fullSpeed.set(item.name, item.production_time);
    }
  }
  for (const item of items) {
    if (item.workload != null || item.production_time <= 0) continue;
    const atFullSpeed = fullSpeed.get(baseItemName(item.name)) ?? item.production_time;
    item.production_time = wateredTime(item.production_time, atFullSpeed);
  }
}

export class FacilityCounts {
  private facilities = new Map<string, Array<[number, number]>>();
  private defaultTier: [number, number] = [1, 1];
  private crewData: Crew | null = null;

  static fromPairs(pairs: ReadonlyArray<[string, number, number]>): FacilityCounts {
    const fc = new FacilityCounts();
    for (const [name, count, level] of pairs) {
      fc.set(name, count, level);
    }
    return fc;
  }

  static only(pairs: ReadonlyArray<[string, number, number]>): FacilityCounts {
    const fc = new FacilityCounts();
    fc.defaultTier = [0, 1];
    for (const [name, count, level] of pairs) {
      fc.set(name, count, level);
    }
    return fc;
  }

  static showAllLevels(): FacilityCounts {
    const fc = new FacilityCounts();
    fc.defaultTier = [1, 99];
    return fc;
  }

  setCrew(crew: Crew): this {
    this.crewData = crew;
    return this;
  }

  crew(): Crew | null {
    return this.crewData;
  }

  clone(): FacilityCounts {
    const copy = new FacilityCounts();
    copy.defaultTier = [...this.defaultTier];
    copy.crewData = this.crewData;
    for (const [fac, tiers] of this.facilities) {
      copy.setTiers(fac, tiers);
    }
    return copy;
  }

  set(facility: string, count: number, level: number): this {
    this.facilities.set(facility, [[count, level]]);
    return this;
  }

  addTier(facility: string, count: number, level: number): this {
    const list = this.facilities.get(facility) ?? [];
    list.push([count, level]);
    this.facilities.set(facility, list);
    return this;
  }

  setTiers(facility: string, list: Array<[number, number]>): this {
    this.facilities.set(
      facility,
      list.map(([c, l]) => [c, l]),
    );
    return this;
  }

  tiers(facility: string): Array<[number, number]> {
    return this.facilities.get(facility) ?? [this.defaultTier];
  }

  getCount(facility: string): number {
    return this.tiers(facility).reduce((sum, [c]) => sum + c, 0);
  }

  getLevel(facility: string): number {
    const list = this.tiers(facility);
    if (list.length === 0) return this.defaultTier[1];
    return Math.max(...list.map(([, l]) => l));
  }

  capacityAtLevel(facility: string, minLevel: number): number {
    return this.tiers(facility)
      .filter(([, l]) => l >= minLevel)
      .reduce((sum, [c]) => sum + c, 0);
  }

  canProduce(facility: string, minLevel: number): boolean {
    return this.capacityAtLevel(facility, minLevel) > 0;
  }
}

export class ModuleLevels {
  ecological_module: number;
  kitchen_module: number;
  resource_detector: number;
  crafting_module: number;

  constructor(opts: Partial<ModuleLevels> = {}) {
    this.ecological_module = opts.ecological_module ?? 0;
    this.kitchen_module = opts.kitchen_module ?? 0;
    this.resource_detector = opts.resource_detector ?? 0;
    this.crafting_module = opts.crafting_module ?? 0;
  }

  get(name: string): number {
    switch (name) {
      case 'ecological_module':
        return this.ecological_module;
      case 'kitchen_module':
        return this.kitchen_module;
      case 'resource_detector':
        return this.resource_detector;
      case 'crafting_module':
        return this.crafting_module;
      default:
        return 0;
    }
  }

  canUse(moduleName: string, level: number): boolean {
    return this.get(moduleName) >= level;
  }

  bonusFor(facility: string): number {
    switch (facility) {
      case 'Farmland':
      case 'Woodland':
        return growthSpeedBonus(this.ecological_module);
      case 'Mine':
      case 'Well':
      case 'Tidewhisper Sandcastle':
      case 'Dewy House':
      case 'Nimbus Bed':
      case 'Starfall Hammock':
      case 'Floral Windmill':
        return growthSpeedBonus(this.resource_detector);
      case 'Claw Game Cooker':
      case 'Simmering Pot':
      case 'Bouncy Brew Keg':
      case 'Blazing Stove':
      case 'Pickling Jar':
        return processorSpeedBonus(this.kitchen_module);
      case 'Carousel Mill':
      case 'Jukebox Dryer':
      case 'Crafting Table':
      case 'Phonolfactory Table':
      case 'Joy Wheel Loom':
      case 'Woodworking Bench':
      case 'Chimney Kiln':
      case 'Dance Pad Polisher':
      case 'Aniipod Maker':
        return processorSpeedBonus(this.crafting_module);
      default:
        return 0;
    }
  }
}

export interface ProductionEfficiency {
  item: ProductionItem;
  batch_value: number;
  profit_per_second: number;
  profit_per_energy: number | null;
  total_time_per_unit: number;
  total_energy_per_unit: number | null;
  requires_raw: string | null;
  raw_cost: number;
  raw_facility: string | null;
  all_facilities: Set<string>;
  intermediate_steps: Array<[string, string, number]>;
  startup_time: number;
  effective_profit_per_second: number;
  raw_material_details: Array<[string, number, number]> | null;
  facility_demand: Array<[string, string, number]>;
}

export type PlanStepStatus = 'producing' | 'nothing_available' | 'not_needed' | 'idle';

export interface PlanStep {
  item_name: string | null;
  facility: string;
  facility_count: number;
  status: PlanStepStatus;
  reason: string;
  is_grower: boolean;
  cycle_time: number | null;
  environment: string | null;
  busy_units: number | null;
  crew: number | null;
}

export interface PlanProduct {
  item_name: string;
  facility: string;
  sell_value: number;
  rate_per_second: number;
  units_per_second: number;
  lead_time: number;
  total_units: number;
  total_value: number;
}

export interface FacilityPlacement {
  facility: string;
  x: number;
  y: number;
  size: number;
}

export interface EnvironmentAssignment {
  building: string;
  mode: string;
  units: number;
  covered: Array<[string, number]>;
  layouts: FacilityPlacement[][];
  partner?: [string, number, number] | null;
  zone?: number | null;
  pair_modes?: [string, string] | null;
}

export interface ProductionPlan {
  currency: string;
  rate_per_second: number;
  income_streams: PlanProduct[];
  coin_items: PlanStep[];
  byproduct_rates: Array<[string, number, number]>;
  environment_assignments: EnvironmentAssignment[];
  candidates_evaluated: number;
  trial_solves: number;
}

export interface SeedRequirement {
  facility: string;
  item_name: string;
  facility_count: number;
  seeds_per_plot: number;
  total_seeds: number;
}

export interface GoalResult {
  total_time: number;
  amount_produced: number;
  products: PlanProduct[];
  byproducts: Array<[string, number]>;
  seed_requirements: SeedRequirement[];
}
