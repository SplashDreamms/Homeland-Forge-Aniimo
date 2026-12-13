import type { CatalogAdaptResult } from './catalogAdapter';
import {
  DAILY_EVENT_CURRENCY_MAX,
  DEFAULT_EVENT_CYCLES_PER_DAY,
  DEFAULT_EVENT_DAILY_BUDGET,
  DEFAULT_EVENT_GINGER_PLOTS,
  DEFAULT_EVENT_PINE_PLOTS,
  EVENT_FROSTBELL_COST_PER_PLOT,
  MAX_EVENT_CYCLES_PER_DAY,
  MAX_EVENT_PLOTS_PER_CROP,
} from './eventCatalog';
import type { EvolutionStageResult } from './evolutionPlanner';
import type { MachineOverrideMap, MachinePlanViewMode } from './machinePlanner';
import type { JsSeasonCropLimits } from './preparedInput';
import type { ObjectiveId } from '../i18n/translations';

const STORAGE_KEY = 'homeland_forge_planner_cache_v1';
const MAX_MEMORY_PLANS = 8;
const MAX_SYNERGY_MEMORY_PLANS = 30;
const MAX_STORAGE_PLANS = 3;
export const GINSENG_ACCESS_EVENT = 'hf-ginseng-access-changed';
export const PURCHASED_RECIPES_EVENT = 'hf-purchased-recipes-changed';
export const MACHINE_SETTINGS_EVENT = 'hf-machine-settings-changed';
export const SYNERGY_STAGE_CACHE_EVENT = 'hf-synergy-stage-cache-changed';
export const HOME_CRAFT_PREFS_EVENT = 'hf-home-craft-prefs-changed';
export const FORCED_ITEM_PREFS_EVENT = 'hf-forced-item-prefs-changed';
export const EVENT_PREFS_EVENT = 'hf-event-prefs-changed';
export const FOOD_ENERGY_PREFS_EVENT = 'hf-food-energy-prefs-changed';
export const STAR_WISH_STATE_EVENT = 'hf-star-wish-state-changed';

export type StarWishPriorityMode =
  | 'prioritize_motorhome'
  | 'balance'
  | 'prioritize_event';

export type StarWishResourceReserve =
  | 'available'
  | 'reserved_motorhome'
  | 'reserved_event'
  | 'do_not_use';

export interface StarWishRewardEntry {
  id: string;
  titlePt: string;
  titleEn: string;
  titleEs: string;
  requirementType: 'tickets' | 'special';
  targetTickets: number | null;
  specialConditionNote?: string;
  rewardDescription: string;
}

export interface StarWishPlannerState {
  priorityMode: StarWishPriorityMode;
  dailyTicketGoal: number;
  currentTickets: number;
  selectionsUsedToday: number;
  planningHorizonHours: number;
  focusedTreeId: 'auto' | 'bola_de_pelucia' | 'docinho' | 'happot';
  includeProvisionalRecipes: boolean;
  rewards: StarWishRewardEntry[];
  claimedRewardIds: string[];
  ownedInventory: Record<string, number>;
  preProducedCounts: Record<string, number>;
  resourceReserves: Record<string, StarWishResourceReserve>;
  customCardLinks: Record<string, string | null>;
}

export interface FoodEnergyPrefs {
  enabled: boolean;
}

export function createDefaultFoodEnergyPrefs(): FoodEnergyPrefs {
  return { enabled: false };
}

function normalizeFoodEnergyPrefs(raw?: unknown): FoodEnergyPrefs {
  if (!raw || typeof raw !== 'object') return createDefaultFoodEnergyPrefs();
  return { enabled: Boolean((raw as Partial<FoodEnergyPrefs>).enabled) };
}

export interface ForcedItemEntry {
  itemId: string;
  quantity: number;
}

export interface ForcedItemPrefs {
  items: ForcedItemEntry[];
}

export interface EventPrefs {
  enabled: boolean;
  pinePlots: number;
  gingerPlots: number;
  cyclesPerDay: number;
  dailyBudget: number;
}

export const DEFAULT_FORCED_ITEM_QUANTITY = 10;

export function createEmptyForcedItemPrefs(): ForcedItemPrefs {
  return {
    items: [],
  };
}

export function createDefaultEventPrefs(): EventPrefs {
  return {
    enabled: false,
    pinePlots: DEFAULT_EVENT_PINE_PLOTS,
    gingerPlots: DEFAULT_EVENT_GINGER_PLOTS,
    cyclesPerDay: DEFAULT_EVENT_CYCLES_PER_DAY,
    dailyBudget: DEFAULT_EVENT_DAILY_BUDGET,
  };
}

function clampPlotCount(raw: unknown, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(MAX_EVENT_PLOTS_PER_CROP, Math.round(n));
}

function clampCyclesPerDay(raw: unknown, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(MAX_EVENT_CYCLES_PER_DAY, Math.round(n));
}

function clampEventDailyBudget(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return DEFAULT_EVENT_DAILY_BUDGET;
  return Math.min(DAILY_EVENT_CURRENCY_MAX, Math.round(n));
}

export function computeEventDailyCurrency(
  pinePlots: number,
  gingerPlots: number,
  cyclesPerDay: number,
): number {
  return (
    Math.max(0, Math.round(pinePlots) + Math.round(gingerPlots)) *
    Math.max(0, Math.round(cyclesPerDay)) *
    EVENT_FROSTBELL_COST_PER_PLOT
  );
}

export function getEventPlotLimits(prefs: EventPrefs): JsSeasonCropLimits {
  return {
    pinePlots: prefs.pinePlots,
    gingerPlots: prefs.gingerPlots,
    cyclesPerDay: prefs.cyclesPerDay,
  };
}

function normalizeEventPrefs(
  raw?: Partial<EventPrefs> | null,
  legacySeasonEnabled?: boolean,
  legacySeasonBudget?: number | null,
): EventPrefs {
  if (raw && typeof raw === 'object') {
    const pinePlots = clampPlotCount(raw.pinePlots, DEFAULT_EVENT_PINE_PLOTS);
    const gingerPlots = clampPlotCount(raw.gingerPlots, DEFAULT_EVENT_GINGER_PLOTS);
    const cyclesPerDay = clampCyclesPerDay(raw.cyclesPerDay, DEFAULT_EVENT_CYCLES_PER_DAY);
    const hasPlotFields =
      raw.pinePlots !== undefined ||
      raw.gingerPlots !== undefined ||
      raw.cyclesPerDay !== undefined;
    const derivedBudget = computeEventDailyCurrency(pinePlots, gingerPlots, cyclesPerDay);
    return {
      enabled: Boolean(raw.enabled),
      pinePlots,
      gingerPlots,
      cyclesPerDay,
      dailyBudget: hasPlotFields
        ? clampEventDailyBudget(derivedBudget)
        : clampEventDailyBudget(raw.dailyBudget ?? derivedBudget),
    };
  }
  return {
    enabled: Boolean(legacySeasonEnabled),
    pinePlots: DEFAULT_EVENT_PINE_PLOTS,
    gingerPlots: DEFAULT_EVENT_GINGER_PLOTS,
    cyclesPerDay: DEFAULT_EVENT_CYCLES_PER_DAY,
    dailyBudget: clampEventDailyBudget(legacySeasonBudget ?? DEFAULT_EVENT_DAILY_BUDGET),
  };
}

function normalizeForcedItemPrefs(raw?: unknown): ForcedItemPrefs {
  if (!raw || typeof raw !== 'object') return createEmptyForcedItemPrefs();
  const obj = raw as {
    items?: Array<Partial<ForcedItemEntry>>;
    enabled?: boolean;
    itemId?: string | null;
    quantity?: number;
  };
  if (Array.isArray(obj.items)) {
    const deduped = new Map<string, number>();
    for (const entry of obj.items) {
      if (!entry || typeof entry !== 'object') continue;
      const id = typeof entry.itemId === 'string' ? entry.itemId.trim() : '';
      if (!id) continue;
      const rawQty = Number(entry.quantity);
      const qty =
        Number.isFinite(rawQty) && rawQty >= 1
          ? Math.round(rawQty)
          : DEFAULT_FORCED_ITEM_QUANTITY;
      deduped.set(id, qty);
    }
    return {
      items: Array.from(deduped.entries()).map(([itemId, quantity]) => ({ itemId, quantity })),
    };
  }

  // Legacy single-item format migration
  const itemId =
    typeof obj.itemId === 'string' && obj.itemId.trim().length > 0 ? obj.itemId.trim() : null;
  const rawQty = Number(obj.quantity);
  const quantity =
    Number.isFinite(rawQty) && rawQty >= 1
      ? Math.round(rawQty)
      : DEFAULT_FORCED_ITEM_QUANTITY;
  if (Boolean(obj.enabled) && itemId !== null) {
    return { items: [{ itemId, quantity }] };
  }
  return createEmptyForcedItemPrefs();
}

export function getForcedItemIds(prefs?: Partial<ForcedItemPrefs> | null): string[] {
  return normalizeForcedItemPrefs(prefs).items.map((entry) => entry.itemId);
}

export function mergeForcedItemIds(
  manualIds: readonly string[],
  autoIds: readonly string[],
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...manualIds, ...autoIds]) {
    const id = typeof raw === 'string' ? raw.trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export type AniipodChoiceId = 'aniipod' | 'aniipod_pro' | 'aniipod_mega';
export type GrowthFruitChoiceId = 'growth_bud' | 'growth_flower' | 'growth_fruit';

export interface HomeCraftOptionDef<T extends string> {
  id: T;
  facility: 'Aniipod Maker' | 'Dance Pad Polisher';
  facilityLevel: number;
  minHomeLevel: number;
  iconUrl: string;
}

export const ANIIPOD_CRAFT_OPTIONS: readonly HomeCraftOptionDef<AniipodChoiceId>[] = [
  {
    id: 'aniipod',
    facility: 'Aniipod Maker',
    facilityLevel: 1,
    minHomeLevel: 3,
    iconUrl: './assets/icons/ic_18be2385c03f61.webp',
  },
  {
    id: 'aniipod_pro',
    facility: 'Aniipod Maker',
    facilityLevel: 2,
    minHomeLevel: 6,
    iconUrl: './assets/icons/ic_548456e8f1736d.webp',
  },
  {
    id: 'aniipod_mega',
    facility: 'Aniipod Maker',
    facilityLevel: 3,
    minHomeLevel: 9,
    iconUrl: './assets/icons/ic_9437377abb5c9e.webp',
  },
] as const;

export const GROWTH_FRUIT_CRAFT_OPTIONS: readonly HomeCraftOptionDef<GrowthFruitChoiceId>[] = [
  {
    id: 'growth_bud',
    facility: 'Dance Pad Polisher',
    facilityLevel: 1,
    minHomeLevel: 2,
    iconUrl: './assets/icons/ic_d41e92ba40e0a2.webp',
  },
  {
    id: 'growth_flower',
    facility: 'Dance Pad Polisher',
    facilityLevel: 2,
    minHomeLevel: 5,
    iconUrl: './assets/icons/ic_6055b23075a692.webp',
  },
  {
    id: 'growth_fruit',
    facility: 'Dance Pad Polisher',
    facilityLevel: 3,
    minHomeLevel: 7,
    iconUrl: './assets/icons/ic_1847eb23a2ea4d.webp',
  },
] as const;

export interface HomeCraftPrefs {
  craftAniipods: boolean;
  aniipods: AniipodChoiceId[];
  craftGrowthFruits: boolean;
  growthFruits: GrowthFruitChoiceId[];
}

export function createEmptyHomeCraftPrefs(): HomeCraftPrefs {
  return {
    craftAniipods: false,
    aniipods: [],
    craftGrowthFruits: false,
    growthFruits: [],
  };
}

const VALID_ANIIPOD_IDS = new Set<string>(ANIIPOD_CRAFT_OPTIONS.map((o) => o.id));
const VALID_GROWTH_IDS = new Set<string>(GROWTH_FRUIT_CRAFT_OPTIONS.map((o) => o.id));

function normalizeHomeCraftPrefs(raw?: Partial<HomeCraftPrefs> | null): HomeCraftPrefs {
  if (!raw || typeof raw !== 'object') return createEmptyHomeCraftPrefs();
  const aniipods = Array.isArray(raw.aniipods)
    ? ([...new Set(raw.aniipods.filter((id): id is AniipodChoiceId => VALID_ANIIPOD_IDS.has(id)))] as AniipodChoiceId[])
    : [];
  const growthFruits = Array.isArray(raw.growthFruits)
    ? ([...new Set(raw.growthFruits.filter((id): id is GrowthFruitChoiceId => VALID_GROWTH_IDS.has(id)))] as GrowthFruitChoiceId[])
    : [];
  return {
    craftAniipods: Boolean(raw.craftAniipods) && aniipods.length > 0,
    aniipods,
    craftGrowthFruits: Boolean(raw.craftGrowthFruits) && growthFruits.length > 0,
    growthFruits,
  };
}

export interface PurchasedRecipeDef {
  id:
    | 'potato_kvass'
    | 'ginseng_porridge'
    | 'lotion'
    | 'rose_shortbread'
    | 'strawberry_candy'
    | 'flowers_in_a_bottle'
    | 'orange_flower_rice_drink'
    | 'honey_coffee_bread';
  facility: string;
  facilityLevel: number;
  minHomeLevel: number;
  catalogPending?: boolean;
}

export const PURCHASED_RECIPES: readonly PurchasedRecipeDef[] = [
  {
    id: 'rose_shortbread',
    facility: 'Claw Game Cooker',
    facilityLevel: 3,
    minHomeLevel: 7,
  },
  {
    id: 'potato_kvass',
    facility: 'Bouncy Brew Keg',
    facilityLevel: 2,
    minHomeLevel: 9,
  },
  {
    id: 'ginseng_porridge',
    facility: 'Simmering Pot',
    facilityLevel: 4,
    minHomeLevel: 12,
  },
  {
    id: 'strawberry_candy',
    facility: 'Blazing Stove',
    facilityLevel: 4,
    minHomeLevel: 16,
  },
  {
    id: 'flowers_in_a_bottle',
    facility: 'Crafting Table',
    facilityLevel: 7,
    minHomeLevel: 18,
  },
  {
    id: 'lotion',
    facility: 'Phonolfactory Table',
    facilityLevel: 6,
    minHomeLevel: 19,
  },
  {
    id: 'orange_flower_rice_drink',
    facility: 'Blazing Stove',
    facilityLevel: 6,
    minHomeLevel: 22,
  },
  {
    id: 'honey_coffee_bread',
    facility: 'Claw Game Cooker',
    facilityLevel: 8,
    minHomeLevel: 24,
  },
] as const;

export type PurchasedRecipeId = PurchasedRecipeDef['id'];
export type PurchasedRecipesMap = Record<PurchasedRecipeId, boolean | null>;
export type PurchasedRecipeVerdict = 'recommended' | 'situational' | 'skip';

export function getPurchasedRecipeVerdict(
  id: PurchasedRecipeId,
  homeLevel: number,
): PurchasedRecipeVerdict {
  const def = PURCHASED_RECIPES.find((r) => r.id === id);
  const evalLevel = def ? Math.max(homeLevel, def.minHomeLevel) : homeLevel;

  switch (id) {
    case 'rose_shortbread':
      return evalLevel <= 7 ? 'situational' : 'skip';
    case 'potato_kvass':
      return 'skip';
    case 'ginseng_porridge':
      return evalLevel <= 15 ? 'recommended' : 'situational';
    case 'strawberry_candy':
      return evalLevel <= 17 ? 'recommended' : 'skip';
    case 'flowers_in_a_bottle':
      return 'skip';
    case 'lotion':
      return evalLevel === 21 ? 'recommended' : 'situational';
    case 'orange_flower_rice_drink':
      return 'recommended';
    case 'honey_coffee_bread':
      return 'situational';
  }
}

function createEmptyPurchasedMap(): PurchasedRecipesMap {
  return {
    potato_kvass: null,
    ginseng_porridge: null,
    lotion: null,
    rose_shortbread: null,
    strawberry_candy: null,
    flowers_in_a_bottle: null,
    orange_flower_rice_drink: null,
    honey_coffee_bread: null,
  };
}

function normalizePurchasedMap(
  rawMap: Partial<Record<string, unknown>> | null | undefined,
  legacyGinseng: boolean | null,
): PurchasedRecipesMap {
  const next = createEmptyPurchasedMap();
  for (const recipe of PURCHASED_RECIPES) {
    const rawVal = rawMap?.[recipe.id];
    if (typeof rawVal === 'boolean') {
      next[recipe.id] = rawVal;
    }
  }
  if (next.ginseng_porridge === null && typeof legacyGinseng === 'boolean') {
    next.ginseng_porridge = legacyGinseng;
  }
  return next;
}

export const DEFAULT_PROFIT_GOAL_COINS = 1_000_000;

export function normalizeProfitGoalCoins(raw?: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1_000) return DEFAULT_PROFIT_GOAL_COINS;
  return Math.min(999_999_999, Math.round(n));
}

export interface SavedEvolutionSettings {
  currentLevel: number;
  desiredLevel: number;
  farmlandOverride: number | null;
  woodlandOverride: number | null;
  mineOverride: number | null;
  ownedStock?: Record<string, number>;
  profitGoalCoins?: number;
}

export function normalizeOwnedStock(
  raw?: Record<string, unknown> | null,
): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const entries = Object.entries(raw)
    .map(([k, v]): [string, number] => [k.trim(), Math.round(Number(v))])
    .filter(([k, v]) => k.length > 0 && Number.isFinite(v) && v > 0)
    .sort(([a], [b]) => a.localeCompare(b));
  return Object.fromEntries(entries);
}

export function getOwnedStockSignature(raw?: Record<string, number> | null): string {
  const norm = normalizeOwnedStock(raw);
  const entries = Object.entries(norm);
  if (entries.length === 0) return '0';
  return entries.map(([k, v]) => `${k}=${v}`).join(',');
}

export function ownedStockToArray(raw?: Record<string, number> | null): Array<[string, number]> {
  return Object.entries(normalizeOwnedStock(raw));
}

export interface SavedMachineSettings {
  currentLevel: number;
  desiredLevel: number;
  maxAniimoLevel: number;
  includePersonalityBonus: boolean;
  viewMode: MachinePlanViewMode;
  seasonEnabled: boolean;
  seasonCurrencyPerDay?: number | null;
  machineOverrides: MachineOverrideMap;
  facilityFilter: string;
  versionFilter: string;
  abilityFilter: string;
  personalityFilter: string;
  sortKey?: 'product' | 'machine' | 'production' | 'level' | 'profitGoal';
  sortDir?: 'asc' | 'desc';
}

interface CacheEntry {
  signature: string;
  updatedAt: number;
  stages: EvolutionStageResult[];
}

interface SynergyCacheEntry {
  signature: string;
  updatedAt: number;
  stage: EvolutionStageResult;
}

export type SavedAppView = 'home' | 'database_review' | 'planner';
export type SavedReviewSection =
  | 'evolution'
  | 'machines'
  | 'synergy_map'
  | 'forced_items'
  | 'star_wish'
  | 'catalog'
  | 'recipes';

export interface SavedAppSession {
  view: SavedAppView;
  reviewSection: SavedReviewSection;
  motorhomeLevel: number;
  hasExplicitHomeLevel: boolean;
  objective: 'upgrade_motorhome' | 'accumulate_money';
  language: 'pt-BR' | 'en';
  updatedAt: number;
}

interface PlannerCacheStore {
  version: 1;
  ginsengPorridgeAccess: boolean | null;
  purchasedRecipes: PurchasedRecipesMap;
  homeCraftPrefs?: HomeCraftPrefs;
  forcedItemPrefs?: ForcedItemPrefs;
  eventPrefs?: EventPrefs;
  foodEnergyPrefs?: FoodEnergyPrefs;
  evolutionSettings: SavedEvolutionSettings | null;
  machineSettings: SavedMachineSettings | null;
  evolutionPlans: CacheEntry[];
  machinePlans: CacheEntry[];
  synergyPlans?: SynergyCacheEntry[];
  unlockedPlots?: number | null;
  starWishState?: StarWishPlannerState;
  appSession?: SavedAppSession | null;
}

const DEFAULT_STAR_WISH_REWARDS_CACHE: StarWishRewardEntry[] = [
  {
    id: 'sw_tier_100',
    titlePt: 'Marco 1 — Participação Inicial',
    titleEn: 'Tier 1 — Initial Participation',
    titleEs: 'Nivel 1 — Participación Inicial',
    requirementType: 'tickets',
    targetTickets: 100,
    rewardDescription: '100 Tickets',
  },
  {
    id: 'sw_tier_250',
    titlePt: 'Marco 2 — Meta Equilibrada',
    titleEn: 'Tier 2 — Balanced Target',
    titleEs: 'Nivel 2 — Meta Equilibrada',
    requirementType: 'tickets',
    targetTickets: 250,
    rewardDescription: '250 Tickets',
  },
  {
    id: 'sw_tier_450',
    titlePt: 'Marco 3 — Votação Máxima (10×45)',
    titleEn: 'Tier 3 — Max Daily (10×45)',
    titleEs: 'Nivel 3 — Votación Máxima (10×45)',
    requirementType: 'tickets',
    targetTickets: 450,
    rewardDescription: '450 Tickets',
  },
  {
    id: 'sw_special_all_trees',
    titlePt: 'Recompensa Especial / Extra',
    titleEn: 'Special / Extra Reward',
    titleEs: 'Recompensa Especial / Extra',
    requirementType: 'special',
    targetTickets: null,
    specialConditionNote: 'Requisito não baseado em tickets',
    rewardDescription: 'Objetivo especial configurável',
  },
];

export function createDefaultStarWishState(): StarWishPlannerState {
  return {
    priorityMode: 'balance',
    dailyTicketGoal: 250,
    currentTickets: 0,
    selectionsUsedToday: 0,
    planningHorizonHours: 24,
    focusedTreeId: 'auto',
    includeProvisionalRecipes: false,
    rewards: DEFAULT_STAR_WISH_REWARDS_CACHE.map((r) => ({ ...r })),
    claimedRewardIds: [],
    ownedInventory: {},
    preProducedCounts: {},
    resourceReserves: {},
    customCardLinks: {},
  };
}

function normalizeStarWishState(raw?: unknown): StarWishPlannerState {
  const def = createDefaultStarWishState();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Partial<StarWishPlannerState>;

  const priorityMode: StarWishPriorityMode =
    obj.priorityMode === 'prioritize_motorhome' ||
    obj.priorityMode === 'prioritize_event' ||
    obj.priorityMode === 'balance'
      ? obj.priorityMode
      : 'balance';

  const focusedTreeId: StarWishPlannerState['focusedTreeId'] =
    obj.focusedTreeId === 'bola_de_pelucia' ||
    obj.focusedTreeId === 'docinho' ||
    obj.focusedTreeId === 'happot' ||
    obj.focusedTreeId === 'auto'
      ? obj.focusedTreeId
      : 'auto';

  const dailyTicketGoal = Number.isFinite(Number(obj.dailyTicketGoal))
    ? Math.max(0, Math.min(5000, Math.round(Number(obj.dailyTicketGoal))))
    : def.dailyTicketGoal;

  const currentTickets = Number.isFinite(Number(obj.currentTickets))
    ? Math.max(0, Math.min(100000, Math.round(Number(obj.currentTickets))))
    : def.currentTickets;

  const selectionsUsedToday = Number.isFinite(Number(obj.selectionsUsedToday))
    ? Math.max(0, Math.min(10, Math.round(Number(obj.selectionsUsedToday))))
    : def.selectionsUsedToday;

  const planningHorizonHours = Number.isFinite(Number(obj.planningHorizonHours))
    ? Math.max(1, Math.min(168, Math.round(Number(obj.planningHorizonHours))))
    : def.planningHorizonHours;

  const rewards: StarWishRewardEntry[] = Array.isArray(obj.rewards)
    ? obj.rewards
        .filter((r): r is StarWishRewardEntry => Boolean(r && typeof r === 'object' && typeof r.id === 'string'))
        .map((r) => ({
          id: r.id,
          titlePt: typeof r.titlePt === 'string' && r.titlePt.trim() ? r.titlePt : r.id,
          titleEn: typeof r.titleEn === 'string' && r.titleEn.trim() ? r.titleEn : r.id,
          titleEs: typeof r.titleEs === 'string' && r.titleEs.trim() ? r.titleEs : r.id,
          requirementType: r.requirementType === 'special' ? 'special' : 'tickets',
          targetTickets:
            r.requirementType === 'special'
              ? null
              : Number.isFinite(Number(r.targetTickets))
                ? Math.max(0, Math.round(Number(r.targetTickets)))
                : 0,
          specialConditionNote:
            typeof r.specialConditionNote === 'string' ? r.specialConditionNote : undefined,
          rewardDescription:
            typeof r.rewardDescription === 'string' ? r.rewardDescription : '',
        }))
    : def.rewards;

  const claimedRewardIds = Array.isArray(obj.claimedRewardIds)
    ? Array.from(new Set(obj.claimedRewardIds.filter((id): id is string => typeof id === 'string')))
    : [];

  const resourceReserves: Record<string, StarWishResourceReserve> = {};
  if (obj.resourceReserves && typeof obj.resourceReserves === 'object') {
    for (const [k, v] of Object.entries(obj.resourceReserves)) {
      if (
        v === 'available' ||
        v === 'reserved_motorhome' ||
        v === 'reserved_event' ||
        v === 'do_not_use'
      ) {
        resourceReserves[k] = v;
      }
    }
  }

  const customCardLinks: Record<string, string | null> = {};
  if (obj.customCardLinks && typeof obj.customCardLinks === 'object') {
    for (const [k, v] of Object.entries(obj.customCardLinks)) {
      if (v === null || (typeof v === 'string' && v.trim().length > 0)) {
        customCardLinks[k] = v === null ? null : v.trim();
      }
    }
  }

  return {
    priorityMode,
    dailyTicketGoal,
    currentTickets,
    selectionsUsedToday,
    planningHorizonHours,
    focusedTreeId,
    includeProvisionalRecipes: Boolean(obj.includeProvisionalRecipes),
    rewards: rewards.length > 0 ? rewards : def.rewards,
    claimedRewardIds,
    ownedInventory: normalizeOwnedStock(obj.ownedInventory),
    preProducedCounts: normalizeOwnedStock(obj.preProducedCounts),
    resourceReserves,
    customCardLinks,
  };
}

function normalizeAppSession(raw?: unknown): SavedAppSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SavedAppSession>;
  const view: SavedAppView =
    obj.view === 'database_review' || obj.view === 'planner'
      ? 'database_review'
      : 'home';
  const rawSection = obj.reviewSection;
  const reviewSection: SavedReviewSection =
    rawSection === 'star_wish'
      ? 'forced_items'
      : rawSection === 'evolution' ||
          rawSection === 'machines' ||
          rawSection === 'synergy_map' ||
          rawSection === 'forced_items' ||
          rawSection === 'catalog' ||
          rawSection === 'recipes'
        ? rawSection
        : 'evolution';
  const rawLvl = Number(obj.motorhomeLevel);
  const motorhomeLevel = Number.isFinite(rawLvl)
    ? Math.max(1, Math.min(25, Math.round(rawLvl)))
    : 1;
  const objective: SavedAppSession['objective'] =
    obj.objective === 'accumulate_money' ? 'accumulate_money' : 'upgrade_motorhome';
  const language: SavedAppSession['language'] =
    obj.language === 'en' ? 'en' : 'pt-BR';
  return {
    view,
    reviewSection,
    motorhomeLevel,
    hasExplicitHomeLevel: Boolean(obj.hasExplicitHomeLevel),
    objective,
    language,
    updatedAt: Number.isFinite(Number(obj.updatedAt)) ? Number(obj.updatedAt) : Date.now(),
  };
}

let memoryStore: PlannerCacheStore | null = null;

function emptyStore(): PlannerCacheStore {
  return {
    version: 1,
    ginsengPorridgeAccess: null,
    purchasedRecipes: createEmptyPurchasedMap(),
    homeCraftPrefs: createEmptyHomeCraftPrefs(),
    forcedItemPrefs: createEmptyForcedItemPrefs(),
    eventPrefs: createDefaultEventPrefs(),
    foodEnergyPrefs: createDefaultFoodEnergyPrefs(),
    evolutionSettings: null,
    machineSettings: null,
    evolutionPlans: [],
    machinePlans: [],
    synergyPlans: [],
    unlockedPlots: null,
    starWishState: createDefaultStarWishState(),
    appSession: null,
  };
}

function readStore(): PlannerCacheStore {
  if (memoryStore) return memoryStore;
  if (typeof window === 'undefined' || !window.localStorage) {
    memoryStore = emptyStore();
    return memoryStore;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      memoryStore = emptyStore();
      return memoryStore;
    }
    const parsed = JSON.parse(raw) as Partial<PlannerCacheStore>;
    if (!parsed || parsed.version !== 1) {
      memoryStore = emptyStore();
      return memoryStore;
    }
    const legacyGinseng =
      typeof parsed.ginsengPorridgeAccess === 'boolean' ? parsed.ginsengPorridgeAccess : null;
    memoryStore = {
      version: 1,
      ginsengPorridgeAccess: legacyGinseng,
      purchasedRecipes: normalizePurchasedMap(parsed.purchasedRecipes, legacyGinseng),
      homeCraftPrefs: normalizeHomeCraftPrefs(parsed.homeCraftPrefs),
      forcedItemPrefs: normalizeForcedItemPrefs(parsed.forcedItemPrefs),
      eventPrefs: normalizeEventPrefs(
        parsed.eventPrefs,
        parsed.machineSettings?.seasonEnabled,
        parsed.machineSettings?.seasonCurrencyPerDay,
      ),
      foodEnergyPrefs: normalizeFoodEnergyPrefs(parsed.foodEnergyPrefs),
      evolutionSettings: parsed.evolutionSettings
        ? {
            ...parsed.evolutionSettings,
            ownedStock: normalizeOwnedStock(parsed.evolutionSettings.ownedStock),
            profitGoalCoins: normalizeProfitGoalCoins(parsed.evolutionSettings.profitGoalCoins),
          }
        : null,
      machineSettings: parsed.machineSettings ?? null,
      evolutionPlans: Array.isArray(parsed.evolutionPlans) ? parsed.evolutionPlans : [],
      machinePlans: Array.isArray(parsed.machinePlans) ? parsed.machinePlans : [],
      synergyPlans: Array.isArray(parsed.synergyPlans) ? parsed.synergyPlans : [],
      unlockedPlots: typeof parsed.unlockedPlots === 'number' ? parsed.unlockedPlots : null,
      starWishState: normalizeStarWishState(parsed.starWishState),
      appSession: normalizeAppSession(parsed.appSession),
    };
    return memoryStore;
  } catch {
    memoryStore = emptyStore();
    return memoryStore;
  }
}

function persistStore(store: PlannerCacheStore): void {
  memoryStore = store;
  if (typeof window === 'undefined' || !window.localStorage) return;

  const slimForStorage: PlannerCacheStore = {
    version: 1,
    ginsengPorridgeAccess: store.ginsengPorridgeAccess,
    purchasedRecipes: store.purchasedRecipes,
    homeCraftPrefs: store.homeCraftPrefs,
    forcedItemPrefs: store.forcedItemPrefs,
    eventPrefs: store.eventPrefs,
    foodEnergyPrefs: store.foodEnergyPrefs,
    evolutionSettings: store.evolutionSettings,
    machineSettings: store.machineSettings,
    evolutionPlans: store.evolutionPlans.slice(0, MAX_STORAGE_PLANS),
    machinePlans: store.machinePlans.slice(0, MAX_STORAGE_PLANS),
    synergyPlans: (store.synergyPlans ?? []).slice(0, MAX_STORAGE_PLANS),
    unlockedPlots: store.unlockedPlots ?? null,
    starWishState: store.starWishState ?? createDefaultStarWishState(),
    appSession: store.appSession ?? null,
  };

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(slimForStorage));
  } catch {
    // Quota fallback: save settings + only the latest 1 plan per planner
    try {
      const minimal: PlannerCacheStore = {
        version: 1,
        ginsengPorridgeAccess: store.ginsengPorridgeAccess,
        purchasedRecipes: store.purchasedRecipes,
        homeCraftPrefs: store.homeCraftPrefs,
        forcedItemPrefs: store.forcedItemPrefs,
        eventPrefs: store.eventPrefs,
        foodEnergyPrefs: store.foodEnergyPrefs,
        evolutionSettings: store.evolutionSettings,
        machineSettings: store.machineSettings,
        evolutionPlans: store.evolutionPlans.slice(0, 1),
        machinePlans: store.machinePlans.slice(0, 1),
        synergyPlans: (store.synergyPlans ?? []).slice(0, 1),
        unlockedPlots: store.unlockedPlots ?? null,
        starWishState: store.starWishState ?? createDefaultStarWishState(),
        appSession: store.appSession ?? null,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(minimal));
    } catch {
      // Ignore storage errors; in-memory cache still works seamlessly
    }
  }
}

function fnv1aHash(str: string): string {
  let h1 = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h1 ^= str.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(16);
}

export function computeCatalogFingerprint(catalog: CatalogAdaptResult): string {
  const serializeItem = (it: CatalogAdaptResult['baseItems'][number]) =>
    `${it.name}|${it.facility}|${it.facility_level}|${it.yield_amount}|${it.production_time}|${it.sell_value}|${it.cost ?? 0}|${it.sell_currency}|${it.season ? `${it.season.points}:${it.season.seed_cost}` : 0}|${it.workload ?? ''}|${it.environment ?? ''}|${it.module_requirement ? `${it.module_requirement[0]}:${it.module_requirement[1]}` : ''}|${it.byproduct ? `${it.byproduct[0]}:${it.byproduct[1]}` : ''}|${(it.raw_materials ?? []).join(',')}|${(it.required_amount ?? []).join(',')}`;

  const baseSig = catalog.baseItems.map(serializeItem).join(';');
  const seasonSig = catalog.seasonItems.map(serializeItem).join(';');
  const unverifiedSig = catalog.unverifiedList.map(([a, b]) => `${a}:${b}`).join(';');
  return `${catalog.baseItems.length}:${catalog.seasonItems.length}:${fnv1aHash(baseSig)}:${fnv1aHash(seasonSig)}:${fnv1aHash(unverifiedSig)}`;
}

export function buildEvolutionPlanSignature(params: {
  fromLevel: number;
  toLevel: number;
  objective?: ObjectiveId;
  farmlandCountOverride: number | null;
  woodlandCountOverride: number | null;
  mineCountOverride: number | null;
  seasonEnabled?: boolean;
  seasonCurrencyPerDay?: number | null;
  seasonPlotLimits?: JsSeasonCropLimits | null;
  purchasedSignature: string;
  homeCraftSignature?: string;
  forcedItemSignature?: string;
  ownedStockSignature?: string;
  foodEnergyKey?: string;
  catalogFingerprint: string;
}): string {
  const {
    fromLevel,
    toLevel,
    objective = 'upgrade_motorhome',
    farmlandCountOverride,
    woodlandCountOverride,
    mineCountOverride,
    seasonEnabled = false,
    seasonCurrencyPerDay = DEFAULT_EVENT_DAILY_BUDGET,
    seasonPlotLimits = null,
    purchasedSignature,
    homeCraftSignature = '0',
    forcedItemSignature = '0',
    ownedStockSignature = '0',
    foodEnergyKey = '0',
    catalogFingerprint,
  } = params;
  const objSuffix = objective === 'accumulate_money' ? ':obj=money' : '';
  const reqSuffix = forcedItemSignature && forcedItemSignature !== '0' ? `:req=${forcedItemSignature}` : '';
  const stkSuffix = ownedStockSignature && ownedStockSignature !== '0' ? `:stk=${ownedStockSignature}` : '';
  const feSuffix = foodEnergyKey && foodEnergyKey !== '0' ? `:fe=${foodEnergyKey}` : '';
  const plotPart = seasonPlotLimits
    ? `:${seasonPlotLimits.pinePlots}-${seasonPlotLimits.gingerPlots}-${seasonPlotLimits.cyclesPerDay}`
    : '';
  const seasSuffix = seasonEnabled
    ? `:seas=1:${seasonCurrencyPerDay ?? DEFAULT_EVENT_DAILY_BUDGET}${plotPart}`
    : '';
  return `evo:${fromLevel}->${toLevel}:f=${farmlandCountOverride !== null ? farmlandCountOverride : 'auto'}:w=${woodlandCountOverride !== null ? woodlandCountOverride : 'auto'}:m=${mineCountOverride !== null ? mineCountOverride : 'auto'}:pr=${purchasedSignature}:optL=${homeCraftSignature}${objSuffix}${seasSuffix}${reqSuffix}${stkSuffix}${feSuffix}:cov3:${catalogFingerprint}`;
}

export function buildMachineOverridesSignature(overrides: MachineOverrideMap): string {
  const entries = Object.entries(overrides).sort(([a], [b]) => a.localeCompare(b));
  return entries.map(([name, cfg]) => `${name}:${cfg.count}x${cfg.level}`).join(',');
}

export function buildMachinePlanSignature(params: {
  fromLevel: number;
  toLevel: number;
  objective?: ObjectiveId;
  maxAniimoLevel: number;
  includePersonalityBonus: boolean;
  seasonEnabled: boolean;
  seasonCurrencyPerDay?: number | null;
  seasonPlotLimits?: JsSeasonCropLimits | null;
  purchasedSignature: string;
  homeCraftSignature?: string;
  forcedItemSignature?: string;
  machineOverrides: MachineOverrideMap;
  catalogFingerprint: string;
}): string {
  const {
    fromLevel,
    toLevel,
    objective = 'upgrade_motorhome',
    maxAniimoLevel,
    includePersonalityBonus,
    seasonEnabled,
    seasonCurrencyPerDay = DEFAULT_EVENT_DAILY_BUDGET,
    seasonPlotLimits = null,
    purchasedSignature,
    homeCraftSignature = '0',
    forcedItemSignature = '0',
    machineOverrides,
    catalogFingerprint,
  } = params;
  const objSuffix = objective === 'accumulate_money' ? ':obj=money' : '';
  const reqSuffix = forcedItemSignature && forcedItemSignature !== '0' ? `:req=${forcedItemSignature}` : '';
  const plotPart = seasonPlotLimits
    ? `:${seasonPlotLimits.pinePlots}-${seasonPlotLimits.gingerPlots}-${seasonPlotLimits.cyclesPerDay}`
    : '';
  const seasVal = seasonEnabled
    ? `1:${seasonCurrencyPerDay ?? DEFAULT_EVENT_DAILY_BUDGET}${plotPart}`
    : '0';
  return `mach:${fromLevel}->${toLevel}:ani=${maxAniimoLevel}:pers=${includePersonalityBonus ? 1 : 0}:seas=${seasVal}:pr=${purchasedSignature}:ovr=${buildMachineOverridesSignature(machineOverrides)}:optL=${homeCraftSignature}${objSuffix}${reqSuffix}:cov3:${catalogFingerprint}`;
}

export function buildSynergyStageSignature(params: {
  atLevel: number;
  targetNextLevel: number;
  objective?: ObjectiveId;
  maxAniimoLevel: number;
  includePersonalityBonus: boolean;
  seasonEnabled: boolean;
  seasonCurrencyPerDay?: number | null;
  seasonPlotLimits?: JsSeasonCropLimits | null;
  purchasedSignature: string;
  homeCraftSignature?: string;
  forcedItemSignature?: string;
  machineOverrides: MachineOverrideMap;
  catalogFingerprint: string;
}): string {
  const {
    atLevel,
    targetNextLevel,
    objective = 'upgrade_motorhome',
    maxAniimoLevel,
    includePersonalityBonus,
    seasonEnabled,
    seasonCurrencyPerDay = DEFAULT_EVENT_DAILY_BUDGET,
    seasonPlotLimits = null,
    purchasedSignature,
    homeCraftSignature = '0',
    forcedItemSignature = '0',
    machineOverrides,
    catalogFingerprint,
  } = params;
  const objSuffix = objective === 'accumulate_money' ? ':obj=money' : '';
  const reqSuffix = forcedItemSignature && forcedItemSignature !== '0' ? `:req=${forcedItemSignature}` : '';
  const plotPart = seasonPlotLimits
    ? `:${seasonPlotLimits.pinePlots}-${seasonPlotLimits.gingerPlots}-${seasonPlotLimits.cyclesPerDay}`
    : '';
  const seasVal = seasonEnabled
    ? `1:${seasonCurrencyPerDay ?? DEFAULT_EVENT_DAILY_BUDGET}${plotPart}`
    : '0';
  return `syn:${atLevel}->${targetNextLevel}:ani=${maxAniimoLevel}:pers=${includePersonalityBonus ? 1 : 0}:seas=${seasVal}:pr=${purchasedSignature}:ovr=${buildMachineOverridesSignature(machineOverrides)}:optL=${homeCraftSignature}${objSuffix}${reqSuffix}:cov3:${catalogFingerprint}`;
}

export function loadEvolutionSettings(): SavedEvolutionSettings | null {
  const s = readStore().evolutionSettings;
  if (!s) return null;
  return {
    ...s,
    ownedStock: normalizeOwnedStock(s.ownedStock),
    profitGoalCoins: normalizeProfitGoalCoins(s.profitGoalCoins),
  };
}

export function saveEvolutionSettings(settings: SavedEvolutionSettings): void {
  const store = readStore();
  const prevGoal = store.evolutionSettings?.profitGoalCoins;
  const normalized: SavedEvolutionSettings = {
    ...settings,
    ownedStock: normalizeOwnedStock(settings.ownedStock),
    profitGoalCoins: normalizeProfitGoalCoins(settings.profitGoalCoins ?? prevGoal),
  };
  persistStore({
    ...store,
    evolutionSettings: normalized,
  });
}

export function getCachedEvolutionPlan(signature: string): EvolutionStageResult[] | null {
  const store = readStore();
  const hit = store.evolutionPlans.find((entry) => entry.signature === signature);
  return hit ? hit.stages : null;
}

export function setCachedEvolutionPlan(signature: string, stages: EvolutionStageResult[]): void {
  const store = readStore();
  const next = [
    { signature, updatedAt: Date.now(), stages },
    ...store.evolutionPlans.filter((entry) => entry.signature !== signature),
  ].slice(0, MAX_MEMORY_PLANS);
  persistStore({
    ...store,
    evolutionPlans: next,
  });
}

export function loadMachineSettings(): SavedMachineSettings | null {
  return readStore().machineSettings;
}

export function saveMachineSettings(settings: SavedMachineSettings): void {
  const store = readStore();
  persistStore({
    ...store,
    machineSettings: settings,
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<SavedMachineSettings>(MACHINE_SETTINGS_EVENT, { detail: settings }),
    );
  }
}

export function getCachedMachinePlan(signature: string): EvolutionStageResult[] | null {
  const store = readStore();
  const hit = store.machinePlans.find((entry) => entry.signature === signature);
  return hit ? hit.stages : null;
}

export function setCachedMachinePlan(signature: string, stages: EvolutionStageResult[]): void {
  const store = readStore();
  const next = [
    { signature, updatedAt: Date.now(), stages },
    ...store.machinePlans.filter((entry) => entry.signature !== signature),
  ].slice(0, MAX_MEMORY_PLANS);
  persistStore({
    ...store,
    machinePlans: next,
  });
}

export function getCachedSynergyStagePlan(signature: string): EvolutionStageResult | null {
  const store = readStore();
  const hit = (store.synergyPlans ?? []).find((entry) => entry.signature === signature);
  return hit ? hit.stage : null;
}

export function setCachedSynergyStagePlan(signature: string, stage: EvolutionStageResult): void {
  const store = readStore();
  const next = [
    { signature, updatedAt: Date.now(), stage },
    ...(store.synergyPlans ?? []).filter((entry) => entry.signature !== signature),
  ].slice(0, MAX_SYNERGY_MEMORY_PLANS);
  persistStore({
    ...store,
    synergyPlans: next,
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<{ signature: string }>(SYNERGY_STAGE_CACHE_EVENT, {
        detail: { signature },
      }),
    );
  }
}

export function loadUnlockedPlotsSetting(): number | null {
  return readStore().unlockedPlots ?? null;
}

export function saveUnlockedPlotsSetting(plots: number): void {
  const store = readStore();
  persistStore({
    ...store,
    unlockedPlots: Math.max(1, Math.min(16, Math.round(plots))),
  });
}

export function loadSharedLevels(): { currentLevel: number; desiredLevel: number } | null {
  const store = readStore();
  if (store.evolutionSettings) {
    return {
      currentLevel: store.evolutionSettings.currentLevel,
      desiredLevel: store.evolutionSettings.desiredLevel,
    };
  }
  if (store.machineSettings) {
    return {
      currentLevel: store.machineSettings.currentLevel,
      desiredLevel: store.machineSettings.desiredLevel,
    };
  }
  return null;
}

export function saveSharedLevels(currentLevel: number, desiredLevel: number): void {
  const store = readStore();
  persistStore({
    ...store,
    evolutionSettings: store.evolutionSettings
      ? { ...store.evolutionSettings, currentLevel, desiredLevel }
      : {
          currentLevel,
          desiredLevel,
          farmlandOverride: null,
          woodlandOverride: null,
          mineOverride: null,
        },
    machineSettings: store.machineSettings
      ? { ...store.machineSettings, currentLevel, desiredLevel }
      : null,
  });
}

export function loadPurchasedRecipes(): PurchasedRecipesMap {
  return { ...readStore().purchasedRecipes };
}

export function savePurchasedRecipes(nextMap: PurchasedRecipesMap): void {
  const store = readStore();
  const normalized = normalizePurchasedMap(nextMap, nextMap.ginseng_porridge);
  persistStore({
    ...store,
    ginsengPorridgeAccess: normalized.ginseng_porridge,
    purchasedRecipes: normalized,
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<PurchasedRecipesMap>(PURCHASED_RECIPES_EVENT, { detail: normalized }),
    );
    if (typeof normalized.ginseng_porridge === 'boolean') {
      window.dispatchEvent(
        new CustomEvent<boolean>(GINSENG_ACCESS_EVENT, { detail: normalized.ginseng_porridge }),
      );
    }
  }
}

export function savePurchasedRecipe(id: PurchasedRecipeId, hasAccess: boolean): void {
  const current = loadPurchasedRecipes();
  savePurchasedRecipes({
    ...current,
    [id]: hasAccess,
  });
}

export function getExcludedSpecialRecipeIds(map: PurchasedRecipesMap): PurchasedRecipeId[] {
  return PURCHASED_RECIPES.filter((r) => map[r.id] !== true).map((r) => r.id);
}

export function getPurchasedSignature(map: PurchasedRecipesMap): string {
  return PURCHASED_RECIPES.map((r) => (map[r.id] === true ? '1' : '0')).join('');
}

export function loadGinsengAccess(): boolean | null {
  return loadPurchasedRecipes().ginseng_porridge;
}

export function saveGinsengAccess(hasAccess: boolean): void {
  savePurchasedRecipe('ginseng_porridge', hasAccess);
}

export function loadHomeCraftPrefs(): HomeCraftPrefs {
  const prefs = readStore().homeCraftPrefs ?? createEmptyHomeCraftPrefs();
  return {
    craftAniipods: prefs.craftAniipods,
    aniipods: [...prefs.aniipods],
    craftGrowthFruits: prefs.craftGrowthFruits,
    growthFruits: [...prefs.growthFruits],
  };
}

export function saveHomeCraftPrefs(next: HomeCraftPrefs): void {
  const store = readStore();
  const normalized = normalizeHomeCraftPrefs(next);
  persistStore({
    ...store,
    homeCraftPrefs: normalized,
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<HomeCraftPrefs>(HOME_CRAFT_PREFS_EVENT, { detail: normalized }),
    );
  }
}

export function getHomeCraftPrefsSignature(prefs: HomeCraftPrefs): string {
  const ap = prefs.craftAniipods && prefs.aniipods.length > 0 ? [...prefs.aniipods].sort().join(',') : '0';
  const gf =
    prefs.craftGrowthFruits && prefs.growthFruits.length > 0
      ? [...prefs.growthFruits].sort().join(',')
      : '0';
  return `ap=${ap}|gf=${gf}`;
}

export function loadForcedItemPrefs(): ForcedItemPrefs {
  const prefs = readStore().forcedItemPrefs ?? createEmptyForcedItemPrefs();
  return normalizeForcedItemPrefs(prefs);
}

export function saveForcedItemPrefs(next: ForcedItemPrefs): void {
  const store = readStore();
  const normalized = normalizeForcedItemPrefs(next);
  persistStore({
    ...store,
    forcedItemPrefs: normalized,
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<ForcedItemPrefs>(FORCED_ITEM_PREFS_EVENT, { detail: normalized }),
    );
  }
}

export function getForcedItemIdsSignature(ids: readonly string[] | null | undefined): string {
  const sorted = Array.from(
    new Set(
      (ids ?? [])
        .map((id) => (typeof id === 'string' ? id.trim() : ''))
        .filter((id) => id.length > 0),
    ),
  ).sort();
  if (sorted.length === 0) return '0';
  return sorted.join(',');
}

export function getForcedItemPrefsSignature(prefs: ForcedItemPrefs | null | undefined): string {
  return getForcedItemIdsSignature(getForcedItemIds(prefs));
}

export function loadEventPrefs(): EventPrefs {
  const store = readStore();
  return normalizeEventPrefs(
    store.eventPrefs,
    store.machineSettings?.seasonEnabled,
    store.machineSettings?.seasonCurrencyPerDay,
  );
}

export function saveEventPrefs(next: Partial<EventPrefs>): void {
  const store = readStore();
  const prev = loadEventPrefs();
  const pinePlots = next.pinePlots ?? prev.pinePlots;
  const gingerPlots = next.gingerPlots ?? prev.gingerPlots;
  const cyclesPerDay = next.cyclesPerDay ?? prev.cyclesPerDay;
  const hasPlotUpdate =
    next.pinePlots !== undefined ||
    next.gingerPlots !== undefined ||
    next.cyclesPerDay !== undefined;
  const derivedBudget = computeEventDailyCurrency(pinePlots, gingerPlots, cyclesPerDay);
  const normalized = normalizeEventPrefs({
    enabled: next.enabled ?? prev.enabled,
    pinePlots,
    gingerPlots,
    cyclesPerDay,
    dailyBudget: hasPlotUpdate ? derivedBudget : (next.dailyBudget ?? prev.dailyBudget),
  });
  if (!hasPlotUpdate && next.dailyBudget !== undefined) {
    normalized.dailyBudget = clampEventDailyBudget(next.dailyBudget);
  }
  const nextMachineSettings = store.machineSettings
    ? {
        ...store.machineSettings,
        seasonEnabled: normalized.enabled,
        seasonCurrencyPerDay: normalized.dailyBudget,
      }
    : null;
  persistStore({
    ...store,
    eventPrefs: normalized,
    machineSettings: nextMachineSettings,
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<EventPrefs>(EVENT_PREFS_EVENT, { detail: normalized }),
    );
    if (nextMachineSettings) {
      window.dispatchEvent(
        new CustomEvent<SavedMachineSettings>(MACHINE_SETTINGS_EVENT, {
          detail: nextMachineSettings,
        }),
      );
    }
  }
}

export function getEventPrefsSignature(prefs: Partial<EventPrefs> | null | undefined): string {
  const normalized = normalizeEventPrefs(prefs);
  return normalized.enabled
    ? `1:${normalized.dailyBudget}:${normalized.pinePlots}-${normalized.gingerPlots}-${normalized.cyclesPerDay}`
    : '0';
}

export function loadFoodEnergyPrefs(): FoodEnergyPrefs {
  const store = readStore();
  return normalizeFoodEnergyPrefs(store.foodEnergyPrefs);
}

export function saveFoodEnergyPrefs(next: Partial<FoodEnergyPrefs>): void {
  const store = readStore();
  const prev = loadFoodEnergyPrefs();
  const normalized = normalizeFoodEnergyPrefs({
    enabled: next.enabled ?? prev.enabled,
  });
  persistStore({
    ...store,
    foodEnergyPrefs: normalized,
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<FoodEnergyPrefs>(FOOD_ENERGY_PREFS_EVENT, { detail: normalized }),
    );
  }
}

export function getFoodEnergyKey(
  prefs: FoodEnergyPrefs | null | undefined,
  bestRecipeId?: string | null,
  units = 297,
): string {
  if (!prefs?.enabled || !bestRecipeId) return '0';
  return `${bestRecipeId}:${units}:t1`;
}

export interface ActiveLightningCraftResolution {
  enabledAniipods: AniipodChoiceId[];
  enabledGrowthFruits: GrowthFruitChoiceId[];
  enableAniipodMaker: boolean;
  enableDancePadPolisher: boolean;
  excludedLightningRecipes: string[];
  craftGroups: string[][];
}

export function resolveHomeCraftForLevel(
  prefs: HomeCraftPrefs,
  homeLevel: number,
): ActiveLightningCraftResolution {
  const unlockedAniipods = ANIIPOD_CRAFT_OPTIONS.filter(
    (opt) => homeLevel >= opt.minHomeLevel && prefs.aniipods.includes(opt.id),
  ).map((opt) => opt.id);
  const unlockedGrowthFruits = GROWTH_FRUIT_CRAFT_OPTIONS.filter(
    (opt) => homeLevel >= opt.minHomeLevel && prefs.growthFruits.includes(opt.id),
  ).map((opt) => opt.id);

  const enabledAniipods = prefs.craftAniipods ? unlockedAniipods : [];
  const enabledGrowthFruits = prefs.craftGrowthFruits ? unlockedGrowthFruits : [];

  const enableAniipodMaker = enabledAniipods.length > 0;
  const enableDancePadPolisher = enabledGrowthFruits.length > 0;

  const excludedLightningRecipes: string[] = [];
  for (const opt of ANIIPOD_CRAFT_OPTIONS) {
    if (!enabledAniipods.includes(opt.id)) {
      excludedLightningRecipes.push(opt.id);
    }
  }
  for (const opt of GROWTH_FRUIT_CRAFT_OPTIONS) {
    if (!enabledGrowthFruits.includes(opt.id)) {
      excludedLightningRecipes.push(opt.id);
    }
  }

  const craftGroups: string[][] = [];
  if (enabledAniipods.length > 0) craftGroups.push(enabledAniipods);
  if (enabledGrowthFruits.length > 0) craftGroups.push(enabledGrowthFruits);

  return {
    enabledAniipods,
    enabledGrowthFruits,
    enableAniipodMaker,
    enableDancePadPolisher,
    excludedLightningRecipes,
    craftGroups,
  };
}

export function loadStarWishState(): StarWishPlannerState {
  const store = readStore();
  return normalizeStarWishState(store.starWishState);
}

export function saveStarWishState(
  nextOrPatch:
    | StarWishPlannerState
    | Partial<StarWishPlannerState>
    | ((prev: StarWishPlannerState) => StarWishPlannerState),
): StarWishPlannerState {
  const store = readStore();
  const prev = normalizeStarWishState(store.starWishState);
  const candidate =
    typeof nextOrPatch === 'function'
      ? nextOrPatch(prev)
      : { ...prev, ...nextOrPatch };
  const normalized = normalizeStarWishState(candidate);
  persistStore({
    ...store,
    starWishState: normalized,
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<StarWishPlannerState>(STAR_WISH_STATE_EVENT, { detail: normalized }),
    );
  }
  return normalized;
}

export function loadAppSession(): SavedAppSession | null {
  const store = readStore();
  return normalizeAppSession(store.appSession);
}

export function saveAppSession(patch: Partial<Omit<SavedAppSession, 'updatedAt'>>): SavedAppSession {
  const store = readStore();
  const prev = normalizeAppSession(store.appSession) ?? {
    view: 'home',
    reviewSection: 'evolution',
    motorhomeLevel: store.evolutionSettings?.currentLevel ?? 1,
    hasExplicitHomeLevel: Boolean(store.evolutionSettings),
    objective: 'upgrade_motorhome',
    language: 'pt-BR',
    updatedAt: Date.now(),
  };
  const next = normalizeAppSession({
    ...prev,
    ...patch,
    updatedAt: Date.now(),
  })!;
  persistStore({
    ...store,
    appSession: next,
  });
  return next;
}


