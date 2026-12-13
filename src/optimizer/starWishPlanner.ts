import type { FacilityRecord, ItemRecord, RecipeRecord } from '../db/types';
import type { LanguageCode } from '../i18n/translations';
import type { CatalogAdaptResult } from './catalogAdapter';
import {
  EVENT_FROSTBELL_COST_PER_PLOT,
  EVENT_MIN_HOME_LEVEL,
} from './eventCatalog';
import { aggregateLevelUpRequirements } from './evolutionPlanner';
import { FACILITIES, simpleSetup } from './facilityConfig';
import { getActiveHighs, LpModelBuilder, solveLpWithHighs } from './lpSolver';
import type { MachineOverrideMap } from './machinePlanner';
import { baseItemName } from './models';
import type { JsProductionPlan } from './preparedInput';
import type {
  EventPrefs,
  StarWishPlannerState,
  StarWishPriorityMode,
  StarWishResourceReserve,
} from './plannerCache';
import {
  resolveLocalizedItemName,
  resolveStarWishCatalog,
  STAR_WISH_DAILY_SELECTION_LIMIT,
  STAR_WISH_TREES,
  type LocalizedLabel,
  type ResolvedStarWishCard,
  type StarWishIngredientNode,
  type StarWishTreeId,
} from './starWishCatalog';

export interface StarWishCardRecommendation {
  cardId: string;
  displayOrder: number;
  linkedItemId: string | null;
  selections: number;
  unitsDelivered: number;
  ticketsEarned: number;
  coveredByInventory: number;
  coveredByPreProduced: number;
  unitsToProduce: number;
  blockedReason: string | null;
}

export interface StarWishConsolidatedResource {
  itemId: string;
  displayName: LocalizedLabel;
  kind: 'raw' | 'intermediate' | 'final';
  facility: string | null;
  isEventCrop: boolean;
  reserveStatus: StarWishResourceReserve;
  grossNeeded: number;
  totalOwnedInInventory: number;
  preProduced: number;
  protectedForMotorhomeOrBlocked: number;
  usableStock: number;
  usedFromStock: number;
  toProduce: number;
  surplusStock: number;
  motorhomeRequiredQty: number;
  estimatedCraftSeconds: number | null;
}

export interface StarWishProductionStep {
  stepOrder: number;
  itemId: string;
  displayName: LocalizedLabel;
  stage: 'crop' | 'intermediate' | 'final';
  facility: string | null;
  facilityLevelRequired: number;
  quantityToProduce: number;
  batches: number;
  cycleSeconds: number | null;
  totalMachineSeconds: number | null;
  parallelUnitsAvailable: number;
  wallClockMinutes: number | null;
  usedByCards: string[];
  recommendedTiming: 'pre_craft' | 'immediate_idle' | 'parallel_with_rv' | 'after_rv_window';
  sharedWithMotorhome: boolean;
}

export interface StarWishMachineConflict {
  facility: string;
  ownedCount: number;
  ownedMaxLevel: number;
  motorhomeUtilizationPct: number;
  eventLoadSeconds: number;
  eventUtilizationPct: number;
  combinedUtilizationPct: number;
  conflictSeverity: 'none' | 'low' | 'medium' | 'high' | 'unavailable';
  estimatedMotorhomeDelayMinutes: number;
  alternativeHint: LocalizedLabel | null;
}

export interface StarWishCropScheduleRow {
  itemId: string;
  displayName: LocalizedLabel;
  facility: 'Woodland' | 'Farmland';
  isEventCrop: boolean;
  totalUnitsNeeded: number;
  coveredByStock: number;
  unitsToGrow: number;
  yieldPerPlot: number;
  batchesNeeded: number;
  plotsAllocated: number;
  plotsTotalAtHomeLevel: number;
  cyclesNeeded: number;
  growthMinutesPerBatch: number;
  totalGrowMinutes: number;
  frostbellCost: number;
  sharesPlotsWithMotorhome: boolean;
}

export interface StarWishUnreachableDiagnostics {
  targetRemainingTickets: number;
  maxAchievableTickets: number;
  missingTickets: number;
  limitingMachines: string[];
  limitingMaterials: Array<{ itemId: string; displayName: LocalizedLabel; shortfall: number }>;
  unconfirmedCardsBlocking: string[];
  suggestions: LocalizedLabel[];
}

export interface StarWishTreePlan {
  treeId: StarWishTreeId;
  treeName: LocalizedLabel;
  selectionsAvailable: number;
  selectionsPlanned: number;
  estimatedTicketsEarned: number;
  projectedTotalTickets: number;
  remainingGoalTickets: number;
  goalReachable: boolean;
  totalProductionWallMinutes: number;
  totalMachineSeconds: number;
  motorhomeImpactScore: number;
  estimatedMotorhomeDelayMinutes: number;
  sacrificesRequired: LocalizedLabel[];
  cardRecommendations: StarWishCardRecommendation[];
  consolidatedResources: StarWishConsolidatedResource[];
  productionOrder: StarWishProductionStep[];
  machineConflicts: StarWishMachineConflict[];
  cropSchedule: StarWishCropScheduleRow[];
  unreachableDiagnostics: StarWishUnreachableDiagnostics | null;
  usedHighsSolver: boolean;
  compositeScore: number;
}

export interface StarWishModeSummary {
  mode: StarWishPriorityMode;
  recommendedTreeId: StarWishTreeId;
  treeName: LocalizedLabel;
  selectionsPlanned: number;
  estimatedTicketsEarned: number;
  projectedTotalTickets: number;
  goalReachable: boolean;
  totalProductionWallMinutes: number;
  motorhomeImpactScore: number;
  estimatedMotorhomeDelayMinutes: number;
  topItemsSummary: string[];
}

export interface StarWishPlanAnalysis {
  priorityMode: StarWishPriorityMode;
  activeTreeId: StarWishTreeId;
  recommendedTreeId: StarWishTreeId;
  activeTreePlan: StarWishTreePlan;
  treePlans: Record<StarWishTreeId, StarWishTreePlan>;
  modeComparisons: Record<StarWishPriorityMode, StarWishModeSummary>;
  explanation: LocalizedLabel;
  rewardProgress: Array<{
    id: string;
    requirementType: 'tickets' | 'special';
    targetTickets: number | null;
    claimed: boolean;
    reachedNow: boolean;
    reachedWithPlan: boolean;
  }>;
}

export interface ComputeStarWishAnalysisInput {
  cards: ResolvedStarWishCard[];
  state: StarWishPlannerState;
  homeLevel: number;
  desiredHomeLevel: number;
  facilityCaps: Record<string, Array<{ count: number; level: number }>>;
  eventPrefs: EventPrefs;
  dbItems: ItemRecord[];
  catalogDisplayNames: Record<string, string>;
  motorhomePlanSnapshot?: JsProductionPlan | null;
}

const FACILITY_PT_NAMES: Record<string, string> = {
  Farmland: 'Fazenda',
  Woodland: 'Bosque',
  Mine: 'Mina',
  Well: 'Poço',
  'Tidewhisper Sandcastle': 'Castelo de Areia',
  'Dewy House': 'Casa Orvalhada',
  'Nimbus Bed': 'Cama Nimbo',
  'Starfall Hammock': 'Rede Quedestrela',
  'Floral Windmill': 'Moinho de Vento Floral',
  'Carousel Mill': 'Moinho de Carrol',
  'Crafting Table': 'Mesa de Criação',
  'Jukebox Dryer': 'Secadora Jukebox',
  'Claw Game Cooker': 'Máquina de Garra Gurmê',
  'Simmering Pot': 'Panela de Cozimento',
  'Phonolfactory Table': 'Mesa Fonolfatória',
  'Bouncy Brew Keg': 'Saltibarril',
  'Woodworking Bench': 'Banca de Marcenaria',
  'Chimney Kiln': 'Forno com Chaminé',
  'Joy Wheel Loom': 'Tear Roda-Gigante',
  'Blazing Stove': 'Fogão de Brasa',
  'Pickling Jar': 'Pote de Conserva',
};

export function localizeFacilityName(facility: string, lang: LanguageCode): string {
  if (lang === 'pt-BR') return FACILITY_PT_NAMES[facility] ?? facility;
  return facility;
}

function getFacilityOwnedStats(
  facility: string,
  facilityCaps: Record<string, Array<{ count: number; level: number }>>,
): { count: number; maxLevel: number } {
  const tiers = (facilityCaps[facility] ?? []).filter((t) => t.count > 0);
  const count = tiers.reduce((s, t) => s + t.count, 0);
  const maxLevel = tiers.reduce((m, t) => Math.max(m, t.level), 0);
  return { count, maxLevel };
}

interface MotorhomeBaselineProfile {
  facilityUtilPct: Map<string, number>;
  requiredItemsQty: Map<string, number>;
  evolutionCoinsNeeded: number;
}

const STAR_WISH_SELF_MANAGED_ITEM_IDS = new Set<string>([
  'ice_pine',
  'little_ginger',
  'pine_needle_dye',
  'ginger_dye',
  'gingerbread_base',
  'gingerbread_man_stocking',
  'ginger_yellow_scarf',
  'pine_needle_coaster',
  'pine_needle_ginger_candy',
  'pine_needle_ginger_tea',
  'gingerbread_man',
  'pine_needle_gingerbread_house',
  'pine_needle_wreath',
  'cedarwood_incense',
]);

function buildMotorhomeBaselineProfile(params: {
  homeLevel: number;
  desiredHomeLevel: number;
  facilityCaps: Record<string, Array<{ count: number; level: number }>>;
  motorhomePlanSnapshot?: JsProductionPlan | null;
}): MotorhomeBaselineProfile {
  const { homeLevel, desiredHomeLevel, facilityCaps, motorhomePlanSnapshot } = params;
  const facilityUtilPct = new Map<string, number>();
  const requiredItemsQty = new Map<string, number>();

  const evReqs = aggregateLevelUpRequirements(homeLevel, desiredHomeLevel);
  for (const w of evReqs.woodBreakdown) {
    requiredItemsQty.set(w.id, (requiredItemsQty.get(w.id) ?? 0) + w.quantity);
  }
  for (const s of evReqs.stoneBreakdown) {
    requiredItemsQty.set(s.id, (requiredItemsQty.get(s.id) ?? 0) + s.quantity);
  }
  if (evReqs.woodRawTotal > 0) {
    requiredItemsQty.set('wood_block', evReqs.woodRawTotal);
  }
  if (evReqs.stoneRawTotal > 0) {
    requiredItemsQty.set('mineral_sand', evReqs.stoneRawTotal);
  }

  if (
    motorhomePlanSnapshot &&
    Array.isArray(motorhomePlanSnapshot.coin_items) &&
    motorhomePlanSnapshot.coin_items.length > 0
  ) {
    const busyByFac = new Map<string, number>();
    for (const step of motorhomePlanSnapshot.coin_items) {
      const base = step.item_name ? baseItemName(step.item_name) : '';
      if (base && STAR_WISH_SELF_MANAGED_ITEM_IDS.has(base)) {
        continue;
      }
      const busy =
        typeof step.busy_units === 'number'
          ? step.busy_units
          : step.status !== 'idle' && step.facility_count > 0
            ? step.facility_count
            : 0;
      busyByFac.set(step.facility, (busyByFac.get(step.facility) ?? 0) + busy);
      if (base && base !== 'wood_block' && base !== 'mineral_sand') {
        requiredItemsQty.set(base, Math.max(requiredItemsQty.get(base) ?? 0, 1));
      }
    }
    for (const stream of motorhomePlanSnapshot.income_streams ?? []) {
      const base = baseItemName(stream.item_name);
      if (
        base &&
        !STAR_WISH_SELF_MANAGED_ITEM_IDS.has(base) &&
        stream.total_units > 0 &&
        base !== 'wood_block' &&
        base !== 'mineral_sand'
      ) {
        requiredItemsQty.set(base, Math.max(requiredItemsQty.get(base) ?? 0, Math.ceil(stream.total_units)));
      }
    }
    for (const f of FACILITIES) {
      const { count } = getFacilityOwnedStats(f.name, facilityCaps);
      if (count <= 0) continue;
      const busy = busyByFac.get(f.name) ?? 0;
      const util = Math.min(100, Math.max(0, (busy / count) * 100));
      facilityUtilPct.set(f.name, util);
    }
  } else {
    // Grounded fallback profile derived directly from Motorhome upgrade chains & coin-crafting facilities
    for (const f of FACILITIES) {
      const { count } = getFacilityOwnedStats(f.name, facilityCaps);
      if (count <= 0) {
        facilityUtilPct.set(f.name, 0);
        continue;
      }
      if (f.name === 'Woodworking Bench' || f.name === 'Chimney Kiln' || f.name === 'Mine') {
        facilityUtilPct.set(f.name, evReqs.woodRawTotal + evReqs.stoneRawTotal > 0 ? 85 : 25);
      } else if (f.name === 'Woodland' || f.name === 'Farmland') {
        facilityUtilPct.set(f.name, 75);
      } else if (
        f.name === 'Blazing Stove' ||
        f.name === 'Claw Game Cooker' ||
        f.name === 'Carousel Mill' ||
        f.name === 'Simmering Pot' ||
        f.name === 'Bouncy Brew Keg' ||
        f.name === 'Joy Wheel Loom' ||
        f.name === 'Crafting Table' ||
        f.name === 'Phonolfactory Table'
      ) {
        // Coin-earning machines actively contribute to Motorhome upgrade coins
        facilityUtilPct.set(f.name, evReqs.coins > 0 ? 55 : 20);
      } else if (f.name === 'Jukebox Dryer' || f.name === 'Well' || f.name === 'Dewy House' || f.name === 'Nimbus Bed') {
        facilityUtilPct.set(f.name, 40);
      } else {
        facilityUtilPct.set(f.name, 15);
      }
    }
  }

  return {
    facilityUtilPct,
    requiredItemsQty,
    evolutionCoinsNeeded: evReqs.coins,
  };
}

function getUsableInventoryForEvent(
  itemId: string,
  state: StarWishPlannerState,
  motorhomeReqQty: number,
  priorityMode: StarWishPriorityMode,
): {
  totalOwned: number;
  preProduced: number;
  protectedQty: number;
  usableQty: number;
  reserveStatus: StarWishResourceReserve;
} {
  const totalOwned = Math.max(0, Math.round(state.ownedInventory[itemId] ?? 0));
  const preProduced = Math.max(0, Math.round(state.preProducedCounts[itemId] ?? 0));
  const reserveStatus: StarWishResourceReserve = state.resourceReserves[itemId] ?? 'available';

  if (reserveStatus === 'do_not_use' || reserveStatus === 'reserved_motorhome') {
    return {
      totalOwned,
      preProduced,
      protectedQty: totalOwned + preProduced,
      usableQty: 0,
      reserveStatus,
    };
  }

  if (reserveStatus === 'reserved_event') {
    return {
      totalOwned,
      preProduced,
      protectedQty: 0,
      usableQty: totalOwned + preProduced,
      reserveStatus,
    };
  }

  // Status is 'available': in prioritize_motorhome, hold back items explicitly required by Motorhome
  if (priorityMode === 'prioritize_motorhome' && motorhomeReqQty > 0) {
    const reservedForRv = Math.min(totalOwned, Math.ceil(motorhomeReqQty));
    return {
      totalOwned,
      preProduced,
      protectedQty: reservedForRv,
      usableQty: Math.max(0, totalOwned - reservedForRv) + preProduced,
      reserveStatus,
    };
  }

  return {
    totalOwned,
    preProduced,
    protectedQty: 0,
    usableQty: totalOwned + preProduced,
    reserveStatus,
  };
}

interface CardPerUnitFootprint {
  card: ResolvedStarWishCard;
  craftable: boolean;
  blockedReason: string | null;
  maxSelectionsByStockOnly: number;
  machineSecondsPerUnit: Map<string, number>;
  cropBatchesPerUnit: Map<string, number>;
  rawPerUnit: Map<string, number>;
  intermediatePerUnit: Map<string, number>;
  totalCraftSecondsPerUnit: number;
}

function analyzeCardFootprint(
  card: ResolvedStarWishCard,
  state: StarWishPlannerState,
  homeLevel: number,
  facilityCaps: Record<string, Array<{ count: number; level: number }>>,
  motorhomeProfile: MotorhomeBaselineProfile,
  priorityMode: StarWishPriorityMode,
): CardPerUnitFootprint {
  const machineSecondsPerUnit = new Map<string, number>();
  const cropBatchesPerUnit = new Map<string, number>();
  const rawPerUnit = new Map<string, number>();
  const intermediatePerUnit = new Map<string, number>();

  const itemId = card.linkedItemId;
  const stockCheckKey = itemId ?? card.cardId;
  const stockInfo = getUsableInventoryForEvent(
    stockCheckKey,
    state,
    motorhomeProfile.requiredItemsQty.get(stockCheckKey) ?? 0,
    priorityMode,
  );
  const maxSelectionsByStockOnly = Math.floor(stockInfo.usableQty / card.quantityPerSelection);

  if (!itemId) {
    return {
      card,
      craftable: false,
      blockedReason: 'unconfirmed_catalog',
      maxSelectionsByStockOnly,
      machineSecondsPerUnit,
      cropBatchesPerUnit,
      rawPerUnit,
      intermediatePerUnit,
      totalCraftSecondsPerUnit: 0,
    };
  }

  if (
    stockInfo.reserveStatus === 'do_not_use' ||
    stockInfo.reserveStatus === 'reserved_motorhome'
  ) {
    return {
      card,
      craftable: false,
      blockedReason:
        stockInfo.reserveStatus === 'do_not_use' ? 'reserve_do_not_use' : 'reserve_motorhome',
      maxSelectionsByStockOnly: 0,
      machineSecondsPerUnit,
      cropBatchesPerUnit,
      rawPerUnit,
      intermediatePerUnit,
      totalCraftSecondsPerUnit: 0,
    };
  }

  if (!card.recipeKnown) {
    return {
      card,
      craftable: false,
      blockedReason: card.missingRecipeReason ?? 'unconfirmed_recipe',
      maxSelectionsByStockOnly,
      machineSecondsPerUnit,
      cropBatchesPerUnit,
      rawPerUnit,
      intermediatePerUnit,
      totalCraftSecondsPerUnit: 0,
    };
  }

  if (!card.isUnlockedAtHomeLevel) {
    return {
      card,
      craftable: false,
      blockedReason: 'facility_locked',
      maxSelectionsByStockOnly,
      machineSecondsPerUnit,
      cropBatchesPerUnit,
      rawPerUnit,
      intermediatePerUnit,
      totalCraftSecondsPerUnit: 0,
    };
  }

  if (
    (itemId === 'ice_pine' || itemId === 'little_ginger') &&
    homeLevel < EVENT_MIN_HOME_LEVEL
  ) {
    // Still check actual Woodland/Farmland availability — note if homeLevel < 10
  }

  let totalCraftSeconds = 0;
  let blockedByReserve: string | null = null;

  const walkNode = (node: StarWishIngredientNode, isRoot: boolean) => {
    if (!isRoot) {
      const nodeRes = state.resourceReserves[node.itemId] ?? 'available';
      if (nodeRes === 'do_not_use') {
        blockedByReserve = 'ingredient_do_not_use';
      } else if (
        nodeRes === 'reserved_motorhome' &&
        (state.ownedInventory[node.itemId] ?? 0) === 0
      ) {
        // Explicit Motorhome reserve blocks spending that resource unless user crafts surplus
      }
    }

    if (node.isRaw) {
      rawPerUnit.set(node.itemId, (rawPerUnit.get(node.itemId) ?? 0) + node.totalQuantity);
      if (node.facility === 'Woodland' || node.facility === 'Farmland') {
        const batches = node.totalQuantity / Math.max(1, node.yieldPerCycle);
        cropBatchesPerUnit.set(
          node.itemId,
          (cropBatchesPerUnit.get(node.itemId) ?? 0) + batches,
        );
      } else if (node.facility && node.cycleTimeSeconds && node.cycleTimeSeconds > 0) {
        const batches = node.totalQuantity / Math.max(1, node.yieldPerCycle);
        const sec = batches * node.cycleTimeSeconds;
        machineSecondsPerUnit.set(
          node.facility,
          (machineSecondsPerUnit.get(node.facility) ?? 0) + sec,
        );
        totalCraftSeconds += sec;
      }
    } else {
      if (!isRoot) {
        intermediatePerUnit.set(
          node.itemId,
          (intermediatePerUnit.get(node.itemId) ?? 0) + node.totalQuantity,
        );
      }
      if (node.facility && node.cycleTimeSeconds && node.cycleTimeSeconds > 0) {
        const batches = node.totalQuantity / Math.max(1, node.yieldPerCycle);
        const sec = batches * node.cycleTimeSeconds;
        machineSecondsPerUnit.set(
          node.facility,
          (machineSecondsPerUnit.get(node.facility) ?? 0) + sec,
        );
        totalCraftSeconds += sec;
      }
    }
    for (const child of node.children) {
      walkNode(child, false);
    }
  };

  if (card.dependencyTree) {
    walkNode(card.dependencyTree, true);
  }

  if (blockedByReserve) {
    return {
      card,
      craftable: false,
      blockedReason: blockedByReserve,
      maxSelectionsByStockOnly,
      machineSecondsPerUnit,
      cropBatchesPerUnit,
      rawPerUnit,
      intermediatePerUnit,
      totalCraftSecondsPerUnit: totalCraftSeconds,
    };
  }

  return {
    card,
    craftable: true,
    blockedReason: null,
    maxSelectionsByStockOnly,
    machineSecondsPerUnit,
    cropBatchesPerUnit,
    rawPerUnit,
    intermediatePerUnit,
    totalCraftSecondsPerUnit: totalCraftSeconds,
  };
}

function getFacilityCapacityBudgetSeconds(params: {
  facility: string;
  facilityCaps: Record<string, Array<{ count: number; level: number }>>;
  horizonHours: number;
  motorhomeUtilPct: number;
  priorityMode: StarWishPriorityMode;
}): number {
  const { facility, facilityCaps, horizonHours, motorhomeUtilPct, priorityMode } = params;
  const { count } = getFacilityOwnedStats(facility, facilityCaps);
  if (count <= 0) return 0;
  const totalSec = count * horizonHours * 3600;
  const busyFrac = Math.min(0.95, Math.max(0, motorhomeUtilPct / 100));

  if (priorityMode === 'prioritize_motorhome') {
    // Only use genuinely idle machine headroom
    const idleFrac = Math.max(0, 1 - busyFrac);
    return totalSec * idleFrac;
  }
  if (priorityMode === 'balance') {
    // Dynamically reserve primary Motorhome share while allowing idle + moderate shared buffer
    const sharedFrac = Math.max(0.25, 1 - busyFrac * 0.65);
    return totalSec * Math.min(1, sharedFrac);
  }
  // prioritize_event: full facility horizon available
  return totalSec;
}

function optimizeTreePortfolio(params: {
  treeId: StarWishTreeId;
  treeName: LocalizedLabel;
  cards: ResolvedStarWishCard[];
  state: StarWishPlannerState;
  homeLevel: number;
  desiredHomeLevel: number;
  facilityCaps: Record<string, Array<{ count: number; level: number }>>;
  eventPrefs: EventPrefs;
  dbItems: ItemRecord[];
  catalogDisplayNames: Record<string, string>;
  motorhomeProfile: MotorhomeBaselineProfile;
  priorityMode: StarWishPriorityMode;
}): StarWishTreePlan {
  const {
    treeId,
    treeName,
    cards,
    state,
    homeLevel,
    facilityCaps,
    eventPrefs,
    dbItems,
    catalogDisplayNames,
    motorhomeProfile,
    priorityMode,
  } = params;

  const itemsById = new Map(dbItems.map((i) => [i.id, i]));
  const treeCards = cards
    .filter((c) => c.treeId === treeId)
    .sort((a, b) => a.displayOrder - b.displayOrder);

  const selectionsAvailable = Math.max(
    0,
    STAR_WISH_DAILY_SELECTION_LIMIT - Math.max(0, Math.round(state.selectionsUsedToday)),
  );
  const targetRemainingTickets = Math.max(0, state.dailyTicketGoal - state.currentTickets);

  const footprints = treeCards.map((c) =>
    analyzeCardFootprint(c, state, homeLevel, facilityCaps, motorhomeProfile, priorityMode),
  );

  // Machine budgets
  const horizonHours = Math.max(1, state.planningHorizonHours || 24);
  const involvedFacilities = new Set<string>();
  for (const fp of footprints) {
    for (const fac of fp.machineSecondsPerUnit.keys()) involvedFacilities.add(fac);
  }

  const machineBudgetSeconds = new Map<string, number>();
  for (const fac of involvedFacilities) {
    machineBudgetSeconds.set(
      fac,
      getFacilityCapacityBudgetSeconds({
        facility: fac,
        facilityCaps,
        horizonHours,
        motorhomeUtilPct: motorhomeProfile.facilityUtilPct.get(fac) ?? 0,
        priorityMode,
      }),
    );
  }

  // Woodland & Farmland crop plot budgets
  const woodlandTotalPlots = Math.max(1, getFacilityOwnedStats('Woodland', facilityCaps).count);
  const farmlandTotalPlots = Math.max(1, getFacilityOwnedStats('Farmland', facilityCaps).count);
  const maxEventCyclesInHorizon = Math.max(1, Math.floor((horizonHours * 60) / 40));
  const pinePlotsCap =
    priorityMode === 'prioritize_motorhome'
      ? Math.min(woodlandTotalPlots, Math.max(0, eventPrefs.pinePlots))
      : priorityMode === 'balance'
        ? Math.min(woodlandTotalPlots, Math.max(eventPrefs.pinePlots, Math.ceil(woodlandTotalPlots * 0.45)))
        : woodlandTotalPlots;
  const gingerPlotsCap =
    priorityMode === 'prioritize_motorhome'
      ? Math.min(farmlandTotalPlots, Math.max(0, eventPrefs.gingerPlots))
      : priorityMode === 'balance'
        ? Math.min(farmlandTotalPlots, Math.max(eventPrefs.gingerPlots, Math.ceil(farmlandTotalPlots * 0.45)))
        : farmlandTotalPlots;

  const effectiveCyclesPerDay =
    priorityMode === 'prioritize_event'
      ? Math.max(eventPrefs.cyclesPerDay, Math.min(maxEventCyclesInHorizon, 12))
      : eventPrefs.cyclesPerDay * Math.max(1, horizonHours / 24);

  const cropPlotBudgetBatches = new Map<string, number>();
  cropPlotBudgetBatches.set('ice_pine', Math.max(0, Math.floor(pinePlotsCap * effectiveCyclesPerDay)));
  cropPlotBudgetBatches.set(
    'little_ginger',
    Math.max(0, Math.floor(gingerPlotsCap * effectiveCyclesPerDay)),
  );
  // Standard Farmland / Woodland crops share remaining plots
  const otherWoodlandPlots =
    priorityMode === 'prioritize_motorhome'
      ? Math.max(0, Math.floor((woodlandTotalPlots - pinePlotsCap) * 0.35))
      : Math.max(1, woodlandTotalPlots - Math.floor(pinePlotsCap * 0.5));
  const otherFarmlandPlots =
    priorityMode === 'prioritize_motorhome'
      ? Math.max(0, Math.floor((farmlandTotalPlots - gingerPlotsCap) * 0.45))
      : Math.max(1, farmlandTotalPlots - Math.floor(gingerPlotsCap * 0.5));
  const stdCycles = Math.max(1, Math.floor((horizonHours * 60) / 35));
  cropPlotBudgetBatches.set('cotton', otherFarmlandPlots * stdCycles);
  cropPlotBudgetBatches.set('rose', otherFarmlandPlots * stdCycles);
  cropPlotBudgetBatches.set('wheat', otherFarmlandPlots * stdCycles);
  cropPlotBudgetBatches.set('sugarcane', otherFarmlandPlots * stdCycles);
  cropPlotBudgetBatches.set('chestnut', otherWoodlandPlots * stdCycles);
  cropPlotBudgetBatches.set('walnut', otherWoodlandPlots * stdCycles);

  // Per-item usable stock (also deduct Motorhome reserved stock if needed)
  const stockPool = new Map<string, number>();
  const touchKey = (k: string) => {
    if (stockPool.has(k)) return;
    const info = getUsableInventoryForEvent(
      k,
      state,
      motorhomeProfile.requiredItemsQty.get(k) ?? 0,
      priorityMode,
    );
    stockPool.set(k, info.usableQty);
  };
  for (const fp of footprints) {
    touchKey(fp.card.linkedItemId ?? fp.card.cardId);
    for (const r of fp.rawPerUnit.keys()) touchKey(r);
    for (const im of fp.intermediatePerUnit.keys()) touchKey(im);
  }

  // Build exact integer selection model (via HiGHS when available, plus fast branch-and-bound fallback)
  let chosenSelections: number[] = new Array(footprints.length).fill(0);
  let usedHighsSolver = false;

  const solveWithMilp = (): number[] | null => {
    const highs = getActiveHighs();
    if (!highs || selectionsAvailable <= 0) return null;

    try {
      const lp = new LpModelBuilder('Maximize');
      const selVars: number[] = [];
      const craftUnitVars: number[] = [];
      const rawVars = new Map<string, number>();

      // Weight adjustments by priority mode
      const conflictWeight =
        priorityMode === 'prioritize_motorhome'
          ? 0.015
          : priorityMode === 'balance'
            ? 0.0025
            : 0.00015;

      // Variables per card: selections k_i in Z+, produced units p_i in Z+
      for (let i = 0; i < footprints.length; i++) {
        const fp = footprints[i];
        const maxSel = fp.craftable
          ? selectionsAvailable
          : Math.min(selectionsAvailable, fp.maxSelectionsByStockOnly);

        // Compute conflict penalty per produced unit
        let secConflictPerUnit = 0;
        for (const [fac, sec] of fp.machineSecondsPerUnit) {
          const rvUtil = (motorhomeProfile.facilityUtilPct.get(fac) ?? 0) / 100;
          secConflictPerUnit += sec * (0.2 + rvUtil * 1.8);
        }

        const kVar = lp.addIntegerVar(fp.card.ticketsPerSelection, 0, maxSel);
        const pVar = lp.addIntegerVar(
          -conflictWeight * (secConflictPerUnit / 60),
          0,
          fp.craftable ? maxSel * fp.card.quantityPerSelection : 0,
        );
        selVars.push(kVar);
        craftUnitVars.push(pVar);
      }

      // Total selection cap <= selectionsAvailable
      lp.addConstraint(
        selVars.map((v) => [v, 1]),
        '<=',
        selectionsAvailable,
      );

      // In prioritize_motorhome & balance (when goal > 0), soft target ceiling unless prioritize_event
      if (priorityMode !== 'prioritize_event' && targetRemainingTickets > 0) {
        const slackOver = lp.addVar(
          priorityMode === 'prioritize_motorhome' ? -0.85 : -0.15,
          0,
          5000,
          'Continuous',
        );
        const ticketTerms: Array<[number, number]> = selVars.map((v, idx) => [
          v,
          footprints[idx].card.ticketsPerSelection,
        ]);
        ticketTerms.push([slackOver, -1]);
        lp.addConstraint(ticketTerms, '<=', targetRemainingTickets);
      }

      // Group cards sharing the same linked item (e.g., 10x Meia and 3x Meia share Meia stock)
      const byLinkedItem = new Map<string, number[]>();
      for (let i = 0; i < footprints.length; i++) {
        const key = footprints[i].card.linkedItemId ?? footprints[i].card.cardId;
        const arr = byLinkedItem.get(key) ?? [];
        arr.push(i);
        byLinkedItem.set(key, arr);
      }
      for (const [itemKey, indices] of byLinkedItem) {
        const terms: Array<[number, number]> = [];
        for (const idx of indices) {
          terms.push([selVars[idx], footprints[idx].card.quantityPerSelection]);
          terms.push([craftUnitVars[idx], -1]);
        }
        lp.addConstraint(terms, '<=', stockPool.get(itemKey) ?? 0);
      }

      // Machine capacity constraints across all crafted units
      for (const fac of involvedFacilities) {
        const budget = machineBudgetSeconds.get(fac) ?? 0;
        const terms: Array<[number, number]> = [];
        for (let i = 0; i < footprints.length; i++) {
          const sec = footprints[i].machineSecondsPerUnit.get(fac) ?? 0;
          if (sec > 0) terms.push([craftUnitVars[i], sec]);
        }
        if (terms.length > 0) {
          lp.addConstraint(terms, '<=', budget);
        }
      }

      // Raw crop plot capacity constraints (after accounting for raw stock on hand)
      const allCropIds = new Set<string>();
      for (const fp of footprints) {
        for (const cId of fp.cropBatchesPerUnit.keys()) allCropIds.add(cId);
      }
      for (const cropId of allCropIds) {
        const rawVar = lp.addVar(0, 0, 1e6, 'Continuous');
        rawVars.set(cropId, rawVar);
        const reqTerms: Array<[number, number]> = [[rawVar, -1]];
        for (let i = 0; i < footprints.length; i++) {
          const q = footprints[i].rawPerUnit.get(cropId) ?? 0;
          if (q > 0) reqTerms.push([craftUnitVars[i], q]);
        }
        lp.addConstraint(reqTerms, '<=', stockPool.get(cropId) ?? 0);

        const yieldAmt =
          cropId === 'ice_pine' || cropId === 'little_ginger' || cropId === 'rose'
            ? 8
            : cropId === 'cotton' || cropId === 'chestnut'
              ? 7
              : cropId === 'walnut'
                ? 6
                : 8;
        const maxBatches = cropPlotBudgetBatches.get(cropId) ?? 0;
        lp.addConstraint([[rawVar, 1 / yieldAmt]], '<=', maxBatches);
      }

      const res = solveLpWithHighs(lp.toLpString(), { time_limit: 2 }, highs);
      if (
        res &&
        (res.Status === 'Optimal' || res.Status === 'Time limit reached') &&
        res.Columns
      ) {
        const out = selVars.map((vIdx) => {
          const col = res.Columns?.[`x${vIdx}`];
          return col && typeof col.Primal === 'number' ? Math.max(0, Math.round(col.Primal)) : 0;
        });
        usedHighsSolver = true;
        return out;
      }
    } catch {
      return null;
    }
    return null;
  };

  const milpResult = solveWithMilp();
  if (milpResult) {
    chosenSelections = milpResult;
  } else if (selectionsAvailable > 0) {
    // Fast exact branch-and-bound / DP fallback with full constraint checking
    const cardChoices = footprints.map((fp, idx) => {
      const stockKey = fp.card.linkedItemId ?? fp.card.cardId;
      const stockQty = stockPool.get(stockKey) ?? 0;
      const maxStockSel = Math.floor(stockQty / fp.card.quantityPerSelection);
      let maxCapSel = fp.craftable ? selectionsAvailable : maxStockSel;
      if (fp.craftable) {
        for (const [fac, secPerUnit] of fp.machineSecondsPerUnit) {
          if (secPerUnit <= 0) continue;
          const budget = machineBudgetSeconds.get(fac) ?? 0;
          const maxUnits = Math.floor(budget / secPerUnit) + stockQty;
          maxCapSel = Math.min(maxCapSel, Math.floor(maxUnits / fp.card.quantityPerSelection));
        }
        for (const [cropId, batchesPerUnit] of fp.cropBatchesPerUnit) {
          if (batchesPerUnit <= 0) continue;
          const batchBudget = cropPlotBudgetBatches.get(cropId) ?? 0;
          const rawStock = stockPool.get(cropId) ?? 0;
          const rawQtyPerUnit = fp.rawPerUnit.get(cropId) ?? 1;
          const yieldAmt = rawQtyPerUnit / batchesPerUnit;
          const maxUnits = Math.floor((batchBudget * yieldAmt + rawStock) / rawQtyPerUnit);
          maxCapSel = Math.min(maxCapSel, Math.floor(maxUnits / fp.card.quantityPerSelection));
        }
      }
      return {
        idx,
        fp,
        maxSel: Math.max(0, Math.min(selectionsAvailable, maxCapSel)),
      };
    });

    const feasibleCheck = (counts: number[]): { ok: boolean; score: number; tickets: number } => {
      let totalSel = 0;
      let tickets = 0;
      const neededByItem = new Map<string, number>();

      for (let i = 0; i < counts.length; i++) {
        const k = counts[i];
        if (k <= 0) continue;
        totalSel += k;
        if (totalSel > selectionsAvailable) return { ok: false, score: -1, tickets: 0 };
        const fp = footprints[i];
        tickets += k * fp.card.ticketsPerSelection;
        const itemKey = fp.card.linkedItemId ?? fp.card.cardId;
        neededByItem.set(
          itemKey,
          (neededByItem.get(itemKey) ?? 0) + k * fp.card.quantityPerSelection,
        );
      }

      const facLoad = new Map<string, number>();
      const cropLoad = new Map<string, number>();
      let rvPenalty = 0;

      for (const [itemKey, qty] of neededByItem) {
        const fromStock = Math.min(qty, stockPool.get(itemKey) ?? 0);
        const toCraft = qty - fromStock;
        if (toCraft <= 0) continue;
        const fp = footprints.find((f) => (f.card.linkedItemId ?? f.card.cardId) === itemKey);
        if (!fp || !fp.craftable) return { ok: false, score: -1, tickets: 0 };

        for (const [fac, sec] of fp.machineSecondsPerUnit) {
          const next = (facLoad.get(fac) ?? 0) + toCraft * sec;
          if (next > (machineBudgetSeconds.get(fac) ?? 0) + 1e-6) {
            return { ok: false, score: -1, tickets: 0 };
          }
          facLoad.set(fac, next);
          const rvUtil = (motorhomeProfile.facilityUtilPct.get(fac) ?? 0) / 100;
          rvPenalty += (toCraft * sec * (0.2 + rvUtil * 1.8)) / 60;
        }
        for (const [cropId, batches] of fp.cropBatchesPerUnit) {
          const rawNeed = toCraft * (fp.rawPerUnit.get(cropId) ?? 0);
          const netRaw = Math.max(0, rawNeed - (stockPool.get(cropId) ?? 0));
          const yieldAmt = (fp.rawPerUnit.get(cropId) ?? 0) / Math.max(1e-6, batches);
          const nextBatches = (cropLoad.get(cropId) ?? 0) + netRaw / Math.max(1, yieldAmt);
          if (nextBatches > (cropPlotBudgetBatches.get(cropId) ?? 0) + 1e-6) {
            return { ok: false, score: -1, tickets: 0 };
          }
          cropLoad.set(cropId, nextBatches);
        }
      }

      const conflictWeight =
        priorityMode === 'prioritize_motorhome'
          ? 0.015
          : priorityMode === 'balance'
            ? 0.0025
            : 0.00015;
      const overshootPenalty =
        priorityMode !== 'prioritize_event' && targetRemainingTickets > 0 && tickets > targetRemainingTickets
          ? (tickets - targetRemainingTickets) * (priorityMode === 'prioritize_motorhome' ? 0.85 : 0.15)
          : 0;

      return {
        ok: true,
        score: tickets - overshootPenalty - conflictWeight * rvPenalty,
        tickets,
      };
    };

    // Order candidates by descending tickets/selection so branch-and-bound prunes aggressively
    const activeIndices = cardChoices
      .filter((c) => c.maxSel > 0)
      .sort((a, b) => b.fp.card.ticketsPerSelection - a.fp.card.ticketsPerSelection);

    let bestScore = -1;
    let bestCounts = new Array(footprints.length).fill(0);
    const working = new Array(footprints.length).fill(0);
    let nodesVisited = 0;

    const dfs = (pos: number, remSel: number, currTickets: number) => {
      if (nodesVisited++ > 12000) return;
      if (pos >= activeIndices.length || remSel === 0) {
        const chk = feasibleCheck(working);
        if (chk.ok && chk.score > bestScore) {
          bestScore = chk.score;
          bestCounts = [...working];
        }
        return;
      }

      const cand = activeIndices[pos];
      // Admissible upper bound pruning (allow equal-ticket portfolios with lower conflict)
      const maxPossibleTickets = currTickets + remSel * cand.fp.card.ticketsPerSelection;
      if (maxPossibleTickets < bestScore - 1e-6) return;

      const limit = Math.min(remSel, cand.maxSel);
      for (let k = limit; k >= 0; k--) {
        working[cand.idx] = k;
        dfs(pos + 1, remSel - k, currTickets + k * cand.fp.card.ticketsPerSelection);
      }
      working[cand.idx] = 0;
    };

    dfs(0, selectionsAvailable, 0);
    chosenSelections = bestCounts;
  }

  // Reconstruct concrete resource allocation, production order, machine conflicts, and crop schedule
  const totalNeededByOutput = new Map<string, number>();
  for (let i = 0; i < footprints.length; i++) {
    const k = chosenSelections[i];
    if (k <= 0) continue;
    const key = footprints[i].card.linkedItemId ?? footprints[i].card.cardId;
    totalNeededByOutput.set(
      key,
      (totalNeededByOutput.get(key) ?? 0) + k * footprints[i].card.quantityPerSelection,
    );
  }

  // Allocate stock + pre-produced per card & build recommendations
  const remainingStockCopy = new Map<string, number>();
  const remainingPreProdCopy = new Map<string, number>();
  for (const fp of footprints) {
    const key = fp.card.linkedItemId ?? fp.card.cardId;
    if (!remainingStockCopy.has(key)) {
      const info = getUsableInventoryForEvent(
        key,
        state,
        motorhomeProfile.requiredItemsQty.get(key) ?? 0,
        priorityMode,
      );
      const pre = info.reserveStatus === 'do_not_use' || info.reserveStatus === 'reserved_motorhome'
        ? 0
        : info.preProduced;
      const invOnly = Math.max(0, info.usableQty - pre);
      remainingPreProdCopy.set(key, pre);
      remainingStockCopy.set(key, invOnly);
    }
  }

  const cardRecommendations: StarWishCardRecommendation[] = [];
  let selectionsPlanned = 0;
  let estimatedTicketsEarned = 0;

  for (let i = 0; i < footprints.length; i++) {
    const fp = footprints[i];
    const k = chosenSelections[i];
    const key = fp.card.linkedItemId ?? fp.card.cardId;
    const delivered = k * fp.card.quantityPerSelection;
    const tickets = k * fp.card.ticketsPerSelection;
    selectionsPlanned += k;
    estimatedTicketsEarned += tickets;

    let rem = delivered;
    const preAvail = remainingPreProdCopy.get(key) ?? 0;
    const usedPre = Math.min(rem, preAvail);
    remainingPreProdCopy.set(key, preAvail - usedPre);
    rem -= usedPre;

    const invAvail = remainingStockCopy.get(key) ?? 0;
    const usedInv = Math.min(rem, invAvail);
    remainingStockCopy.set(key, invAvail - usedInv);
    rem -= usedInv;

    cardRecommendations.push({
      cardId: fp.card.cardId,
      displayOrder: fp.card.displayOrder,
      linkedItemId: fp.card.linkedItemId,
      selections: k,
      unitsDelivered: delivered,
      ticketsEarned: tickets,
      coveredByInventory: usedInv,
      coveredByPreProduced: usedPre,
      unitsToProduce: rem,
      blockedReason: fp.blockedReason,
    });
  }

  // Propagate multi-stage ingredient needs ONLY for unitsToProduce (net of final-item stock!)
  // Also deduct intermediate stock before expanding raw needs!
  const finalToProduceByItem = new Map<string, { qty: number; cardIds: string[] }>();
  for (const rec of cardRecommendations) {
    if (rec.unitsToProduce <= 0 || !rec.linkedItemId) continue;
    const cur = finalToProduceByItem.get(rec.linkedItemId) ?? { qty: 0, cardIds: [] };
    cur.qty += rec.unitsToProduce;
    if (!cur.cardIds.includes(rec.cardId)) cur.cardIds.push(rec.cardId);
    finalToProduceByItem.set(rec.linkedItemId, cur);
  }

  const grossDemandByItem = new Map<
    string,
    {
      kind: 'raw' | 'intermediate' | 'final';
      grossNeeded: number;
      usedByCards: Set<string>;
      facility: string | null;
      facilityLevelRequired: number;
      cycleTimeSeconds: number | null;
      yieldPerCycle: number;
      isEventCrop: boolean;
    }
  >();

  const registerNodeDemand = (
    node: StarWishIngredientNode,
    unitsToCraft: number,
    isFinalCardNode: boolean,
    cardId: string,
  ) => {
    const kind: 'raw' | 'intermediate' | 'final' = node.isRaw
      ? 'raw'
      : isFinalCardNode
        ? 'final'
        : 'intermediate';
    const existing = grossDemandByItem.get(node.itemId);
    if (existing) {
      existing.grossNeeded += unitsToCraft;
      existing.usedByCards.add(cardId);
    } else {
      grossDemandByItem.set(node.itemId, {
        kind,
        grossNeeded: unitsToCraft,
        usedByCards: new Set([cardId]),
        facility: node.facility,
        facilityLevelRequired: node.facilityLevelRequired,
        cycleTimeSeconds: node.cycleTimeSeconds,
        yieldPerCycle: node.yieldPerCycle,
        isEventCrop: node.isEventCrop,
      });
    }
  };

  // Top-down recursive expansion deducting stock at each intermediate level
  const netCraftByItem = new Map<string, number>();
  const usedFromStockByItem = new Map<string, number>();

  const expandProductionNeed = (
    node: StarWishIngredientNode,
    grossNeedForNode: number,
    isFinalCardNode: boolean,
    cardId: string,
  ) => {
    registerNodeDemand(node, grossNeedForNode, isFinalCardNode, cardId);
    if (grossNeedForNode <= 0) return;

    let netToMake = grossNeedForNode;
    if (!isFinalCardNode) {
      if (!remainingStockCopy.has(node.itemId)) {
        const info = getUsableInventoryForEvent(
          node.itemId,
          state,
          motorhomeProfile.requiredItemsQty.get(node.itemId) ?? 0,
          priorityMode,
        );
        const pre = info.reserveStatus === 'do_not_use' || info.reserveStatus === 'reserved_motorhome'
          ? 0
          : info.preProduced;
        remainingPreProdCopy.set(node.itemId, pre);
        remainingStockCopy.set(node.itemId, Math.max(0, info.usableQty - pre));
      }
      const preAvail = remainingPreProdCopy.get(node.itemId) ?? 0;
      const uPre = Math.min(netToMake, preAvail);
      remainingPreProdCopy.set(node.itemId, preAvail - uPre);
      netToMake -= uPre;

      const invAvail = remainingStockCopy.get(node.itemId) ?? 0;
      const uInv = Math.min(netToMake, invAvail);
      remainingStockCopy.set(node.itemId, invAvail - uInv);
      netToMake -= uInv;

      usedFromStockByItem.set(
        node.itemId,
        (usedFromStockByItem.get(node.itemId) ?? 0) + uPre + uInv,
      );
    } else {
      // Already accounted in cardRecommendations
      const rec = cardRecommendations.filter((r) => r.linkedItemId === node.itemId);
      const stockSum = rec.reduce(
        (s, r) => s + r.coveredByInventory + r.coveredByPreProduced,
        0,
      );
      usedFromStockByItem.set(node.itemId, stockSum);
    }

    if (netToMake <= 0) return;
    netCraftByItem.set(node.itemId, (netCraftByItem.get(node.itemId) ?? 0) + netToMake);

    if (!node.isRaw && node.children.length > 0) {
      const batches = netToMake / Math.max(1, node.yieldPerCycle);
      for (const child of node.children) {
        const childQtyPerParentBatch = child.totalQuantity / Math.max(1e-9, node.totalQuantity);
        expandProductionNeed(
          child,
          batches * node.yieldPerCycle * childQtyPerParentBatch,
          false,
          cardId,
        );
      }
    }
  };

  for (const rec of cardRecommendations) {
    if (rec.unitsDelivered <= 0 || !rec.linkedItemId) continue;
    const fp = footprints.find((f) => f.card.cardId === rec.cardId);
    if (!fp?.card.dependencyTree) continue;
    if (rec.unitsToProduce > 0) {
      expandProductionNeed(fp.card.dependencyTree, rec.unitsToProduce, true, rec.cardId);
    } else {
      // Still register stock usage for final item visibility
      registerNodeDemand(fp.card.dependencyTree, rec.unitsDelivered, true, rec.cardId);
      usedFromStockByItem.set(
        rec.linkedItemId,
        (usedFromStockByItem.get(rec.linkedItemId) ?? 0) +
          rec.coveredByInventory +
          rec.coveredByPreProduced,
      );
    }
  }

  // Build consolidated resources list (also include any user-tracked reserve/inventory items in this tree)
  const relevantItemIds = new Set<string>(grossDemandByItem.keys());
  for (const fp of footprints) {
    if (fp.card.linkedItemId) relevantItemIds.add(fp.card.linkedItemId);
    for (const r of fp.rawPerUnit.keys()) relevantItemIds.add(r);
    for (const im of fp.intermediatePerUnit.keys()) relevantItemIds.add(im);
  }

  const consolidatedResources: StarWishConsolidatedResource[] = [];
  for (const itemId of relevantItemIds) {
    const demand = grossDemandByItem.get(itemId);
    const rvReq = motorhomeProfile.requiredItemsQty.get(itemId) ?? 0;
    const invInfo = getUsableInventoryForEvent(itemId, state, rvReq, priorityMode);
    const grossNeeded = Math.ceil(demand?.grossNeeded ?? 0);
    const usedFromStock = Math.round(usedFromStockByItem.get(itemId) ?? 0);
    const toProduce = Math.ceil(netCraftByItem.get(itemId) ?? 0);
    const surplusStock = Math.max(0, invInfo.usableQty - usedFromStock);

    if (grossNeeded === 0 && invInfo.totalOwned === 0 && invInfo.preProduced === 0 && invInfo.reserveStatus === 'available') {
      continue;
    }

    const cycleSec = demand?.cycleTimeSeconds ?? null;
    const yieldAmt = demand?.yieldPerCycle ?? 1;
    const estCraftSeconds =
      cycleSec != null && toProduce > 0
        ? Math.ceil(toProduce / Math.max(1, yieldAmt)) * cycleSec
        : null;

    consolidatedResources.push({
      itemId,
      displayName: resolveLocalizedItemName(itemId, itemsById, catalogDisplayNames),
      kind: demand?.kind ?? 'raw',
      facility: demand?.facility ?? null,
      isEventCrop: demand?.isEventCrop ?? (itemId === 'ice_pine' || itemId === 'little_ginger'),
      reserveStatus: invInfo.reserveStatus,
      grossNeeded: grossNeeded || usedFromStock,
      totalOwnedInInventory: invInfo.totalOwned,
      preProduced: invInfo.preProduced,
      protectedForMotorhomeOrBlocked: invInfo.protectedQty,
      usableStock: invInfo.usableQty,
      usedFromStock,
      toProduce,
      surplusStock,
      motorhomeRequiredQty: rvReq,
      estimatedCraftSeconds: estCraftSeconds,
    });
  }

  const kindOrder: Record<StarWishConsolidatedResource['kind'], number> = {
    raw: 0,
    intermediate: 1,
    final: 2,
  };
  consolidatedResources.sort(
    (a, b) => kindOrder[a.kind] - kindOrder[b.kind] || b.toProduce - a.toProduce,
  );

  // Build ordered production steps (Crops -> Intermediates -> Finals)
  const productionOrder: StarWishProductionStep[] = [];
  const facilityEventLoadSec = new Map<string, number>();
  let totalMachineSeconds = 0;
  let stepCounter = 1;

  const sortedToCraft = Array.from(netCraftByItem.entries())
    .map(([itemId, qty]) => ({
      itemId,
      qty: Math.ceil(qty),
      meta: grossDemandByItem.get(itemId)!,
    }))
    .filter((x) => x.qty > 0 && x.meta)
    .sort((a, b) => {
      const stageRank = (k: 'raw' | 'intermediate' | 'final') =>
        k === 'raw' ? 0 : k === 'intermediate' ? 1 : 2;
      return stageRank(a.meta.kind) - stageRank(b.meta.kind) || b.qty - a.qty;
    });

  for (const entry of sortedToCraft) {
    const { itemId, qty, meta } = entry;
    const fac = meta.facility;
    const owned = fac ? getFacilityOwnedStats(fac, facilityCaps).count : 1;
    const parallelUnits = Math.max(1, owned);
    const batches = Math.ceil(qty / Math.max(1, meta.yieldPerCycle));
    const secTotal =
      meta.cycleTimeSeconds != null ? batches * meta.cycleTimeSeconds : null;

    if (fac && secTotal != null && meta.kind !== 'raw') {
      facilityEventLoadSec.set(fac, (facilityEventLoadSec.get(fac) ?? 0) + secTotal);
      totalMachineSeconds += secTotal;
    } else if (
      fac &&
      secTotal != null &&
      fac !== 'Woodland' &&
      fac !== 'Farmland'
    ) {
      facilityEventLoadSec.set(fac, (facilityEventLoadSec.get(fac) ?? 0) + secTotal);
      totalMachineSeconds += secTotal;
    }

    const wallMinutes =
      secTotal != null
        ? meta.facility === 'Woodland' || meta.facility === 'Farmland'
          ? (Math.ceil(batches / parallelUnits) * (meta.cycleTimeSeconds ?? 0)) / 60
          : secTotal / parallelUnits / 60
        : null;

    const rvUtil = fac ? motorhomeProfile.facilityUtilPct.get(fac) ?? 0 : 0;
    const sharedWithMotorhome = rvUtil >= 35;
    const recommendedTiming: StarWishProductionStep['recommendedTiming'] =
      priorityMode === 'prioritize_event' && meta.kind === 'intermediate'
        ? 'pre_craft'
        : !sharedWithMotorhome
          ? 'immediate_idle'
          : priorityMode === 'prioritize_motorhome'
            ? 'after_rv_window'
            : 'parallel_with_rv';

    productionOrder.push({
      stepOrder: stepCounter++,
      itemId,
      displayName: resolveLocalizedItemName(itemId, itemsById, catalogDisplayNames),
      stage: meta.kind === 'raw' ? 'crop' : meta.kind,
      facility: fac,
      facilityLevelRequired: meta.facilityLevelRequired,
      quantityToProduce: qty,
      batches,
      cycleSeconds: meta.cycleTimeSeconds,
      totalMachineSeconds: secTotal,
      parallelUnitsAvailable: parallelUnits,
      wallClockMinutes: wallMinutes != null ? Math.round(wallMinutes * 10) / 10 : null,
      usedByCards: Array.from(meta.usedByCards),
      recommendedTiming,
      sharedWithMotorhome,
    });
  }

  // Machine conflict analysis across all machines touched by this tree (plus shared RV machines)
  const machineConflicts: StarWishMachineConflict[] = [];
  const machinesInTree = new Set<string>();
  for (const fp of footprints) {
    for (const m of fp.card.machinesInChain) {
      if (m !== 'Woodland' && m !== 'Farmland') machinesInTree.add(m);
    }
  }
  for (const fac of facilityEventLoadSec.keys()) {
    machinesInTree.add(fac);
  }

  let maxMachineWallMin = 0;
  let totalRvDelayMin = 0;
  let impactWeightedSum = 0;

  for (const fac of Array.from(machinesInTree).sort()) {
    const { count, maxLevel } = getFacilityOwnedStats(fac, facilityCaps);
    const rvPct = Math.round(motorhomeProfile.facilityUtilPct.get(fac) ?? 0);
    const eventSec = facilityEventLoadSec.get(fac) ?? 0;
    const capSec = Math.max(1, count * horizonHours * 3600);
    const eventPct = count > 0 ? Math.round((eventSec / capSec) * 1000) / 10 : 0;
    const combinedPct = count > 0 ? Math.round((rvPct + eventPct) * 10) / 10 : 0;

    if (count > 0 && eventSec > 0) {
      maxMachineWallMin = Math.max(maxMachineWallMin, eventSec / count / 60);
    }

    let conflictSeverity: StarWishMachineConflict['conflictSeverity'] = 'none';
    if (count === 0) {
      conflictSeverity = 'unavailable';
    } else if (eventSec > 0) {
      if (combinedPct > 105) conflictSeverity = 'high';
      else if (combinedPct > 80 || rvPct >= 50) conflictSeverity = 'medium';
      else conflictSeverity = 'low';
    }

    const overflowPct = Math.max(0, combinedPct - 100);
    const delayMin =
      count > 0 && eventSec > 0
        ? Math.round(((overflowPct / 100) * horizonHours * 60 + (rvPct >= 40 ? (eventSec / count / 60) * (rvPct / 100) * 0.45 : 0)) * 10) / 10
        : 0;

    if (eventSec > 0) {
      totalRvDelayMin += delayMin;
      impactWeightedSum += (eventPct * (0.35 + rvPct / 100));
    }

    const alternativeHint: LocalizedLabel | null =
      conflictSeverity === 'high' || conflictSeverity === 'medium'
        ? {
            'pt-BR': `Alternativa: priorizar itens sem ${localizeFacilityName(fac, 'pt-BR')} (ex.: outras árvores ou estoque pré-produzido).`,
            en: `Alternative: favor recipes not using ${localizeFacilityName(fac, 'en')} (or rely on pre-crafted stock).`,
          }
        : null;

    machineConflicts.push({
      facility: fac,
      ownedCount: count,
      ownedMaxLevel: maxLevel,
      motorhomeUtilizationPct: rvPct,
      eventLoadSeconds: eventSec,
      eventUtilizationPct: eventPct,
      combinedUtilizationPct: combinedPct,
      conflictSeverity,
      estimatedMotorhomeDelayMinutes: delayMin,
      alternativeHint,
    });
  }

  // Crop schedule (Woodland & Farmland)
  const cropSchedule: StarWishCropScheduleRow[] = [];
  let maxCropWallMin = 0;

  for (const res of consolidatedResources) {
    if (
      res.kind !== 'raw' ||
      (res.facility !== 'Woodland' && res.facility !== 'Farmland')
    ) {
      continue;
    }
    const meta = grossDemandByItem.get(res.itemId);
    const yieldPerPlot = Math.max(1, meta?.yieldPerCycle ?? (res.itemId === 'chestnut' || res.itemId === 'cotton' ? 7 : res.itemId === 'walnut' ? 6 : 8));
    const growthMin = Math.round(((meta?.cycleTimeSeconds ?? 2400) / 60) * 10) / 10;
    const unitsToGrow = Math.max(0, res.toProduce);
    const batchesNeeded = Math.ceil(unitsToGrow / yieldPerPlot);
    const totalPlots =
      res.facility === 'Woodland' ? woodlandTotalPlots : farmlandTotalPlots;
    const allocatedPlots =
      res.itemId === 'ice_pine'
        ? Math.max(1, pinePlotsCap)
        : res.itemId === 'little_ginger'
          ? Math.max(1, gingerPlotsCap)
          : Math.max(1, Math.min(totalPlots, Math.ceil(totalPlots * 0.4)));
    const cyclesNeeded = unitsToGrow > 0 ? Math.ceil(batchesNeeded / allocatedPlots) : 0;
    const totalGrowMinutes = Math.round(cyclesNeeded * growthMin * 10) / 10;
    maxCropWallMin = Math.max(maxCropWallMin, totalGrowMinutes);

    cropSchedule.push({
      itemId: res.itemId,
      displayName: res.displayName,
      facility: res.facility,
      isEventCrop: res.isEventCrop,
      totalUnitsNeeded: res.grossNeeded,
      coveredByStock: res.usedFromStock,
      unitsToGrow,
      yieldPerPlot,
      batchesNeeded,
      plotsAllocated: unitsToGrow > 0 ? allocatedPlots : 0,
      plotsTotalAtHomeLevel: totalPlots,
      cyclesNeeded,
      growthMinutesPerBatch: growthMin,
      totalGrowMinutes,
      frostbellCost: res.isEventCrop ? batchesNeeded * EVENT_FROSTBELL_COST_PER_PLOT : 0,
      sharesPlotsWithMotorhome: !res.isEventCrop || allocatedPlots > (res.itemId === 'ice_pine' ? eventPrefs.pinePlots : eventPrefs.gingerPlots),
    });
  }

  const totalProductionWallMinutes = Math.round(Math.max(maxMachineWallMin, maxCropWallMin) * 10) / 10;
  const estimatedMotorhomeDelayMinutes = Math.round(totalRvDelayMin * 10) / 10;
  const motorhomeImpactScore = Math.min(
    100,
    Math.round(
      impactWeightedSum * 0.7 +
        cropSchedule.filter((c) => c.sharesPlotsWithMotorhome && c.unitsToGrow > 0).length * 10,
    ),
  );

  // Sacrifices notice if prioritizing Motorhome left tickets short or used shared machines
  const sacrificesRequired: LocalizedLabel[] = [];
  if (priorityMode === 'prioritize_motorhome' && estimatedTicketsEarned < targetRemainingTickets) {
    sacrificesRequired.push({
      'pt-BR': `Preservar o Motorhome limita esta árvore a ${estimatedTicketsEarned}/${targetRemainingTickets} tickets restantes; atingir a meta exigiria dividir instalações compartilhadas.`,
      en: `Preserving the Motorhome caps this tree at ${estimatedTicketsEarned}/${targetRemainingTickets} remaining tickets; reaching the goal requires sharing busy machines.`,
    });
  }
  if (estimatedMotorhomeDelayMinutes > 5) {
    sacrificesRequired.push({
      'pt-BR': `Impacto estimado de ~${Math.round(estimatedMotorhomeDelayMinutes)} min nas filas compartilhadas do Motorhome.`,
      en: `Estimated ~${Math.round(estimatedMotorhomeDelayMinutes)} min delay across shared Motorhome machine queues.`,
    });
  }

  const projectedTotalTickets = state.currentTickets + estimatedTicketsEarned;
  const goalReachable =
    targetRemainingTickets === 0 || estimatedTicketsEarned >= targetRemainingTickets;

  // Unreachable diagnostics when target is not met
  let unreachableDiagnostics: StarWishUnreachableDiagnostics | null = null;
  if (!goalReachable) {
    const missingTickets = Math.max(0, targetRemainingTickets - estimatedTicketsEarned);
    const limitingMachines = machineConflicts
      .filter((m) => m.conflictSeverity === 'unavailable' || m.conflictSeverity === 'high' || m.combinedUtilizationPct >= 85)
      .map((m) => m.facility);
    const unconfirmedCardsBlocking = footprints
      .filter(
        (fp) =>
          !fp.craftable &&
          !fp.card.obtainableExternally &&
          (fp.blockedReason === 'unconfirmed_catalog' ||
            fp.blockedReason === 'pending_live_verification' ||
            fp.blockedReason === 'unconfirmed_recipe'),
      )
      .map((fp) => fp.card.displayName['pt-BR']);

    const limitingMaterials: StarWishUnreachableDiagnostics['limitingMaterials'] = [];
    for (const cs of cropSchedule) {
      if (cs.totalGrowMinutes >= horizonHours * 60 * 0.85) {
        limitingMaterials.push({
          itemId: cs.itemId,
          displayName: cs.displayName,
          shortfall: Math.max(1, Math.round(cs.unitsToGrow * 0.25)),
        });
      }
    }

    const suggestions: LocalizedLabel[] = [];
    if (priorityMode === 'prioritize_motorhome') {
      suggestions.push({
        'pt-BR': 'Mudar para "Equilibrar" ou "Priorizar Evento" libera instalações compartilhadas para alcançar mais tickets.',
        en: 'Switching to "Balance" or "Prioritize Event" unlocks shared machines to earn more tickets.',
      });
    }
    if (horizonHours < 24) {
      suggestions.push({
        'pt-BR': `Aumentar a janela de planejamento de ${horizonHours}h para 24h permite mais ciclos de colheita e fabricação.`,
        en: `Expanding the planning horizon from ${horizonHours}h to 24h allows more harvest and craft cycles.`,
      });
    }
    if (selectionsAvailable * 45 < targetRemainingTickets) {
      suggestions.push({
        'pt-BR': `Com apenas ${selectionsAvailable} seleções restantes hoje (máximo teórico ${selectionsAvailable * 45} tickets), esta meta diária excede o limite de votos de hoje.`,
        en: `With ${selectionsAvailable} selections left today (theoretical max ${selectionsAvailable * 45} tickets), the daily target exceeds today's vote limit.`,
      });
    }

    unreachableDiagnostics = {
      targetRemainingTickets,
      maxAchievableTickets: estimatedTicketsEarned,
      missingTickets,
      limitingMachines,
      limitingMaterials,
      unconfirmedCardsBlocking,
      suggestions,
    };
  }

  // Composite ranking score used dynamically to pick recommended tree for current priorityMode
  const goalBonus = goalReachable ? 250 : 0;
  const speedBonus = totalProductionWallMinutes > 0 ? Math.max(0, 60 - totalProductionWallMinutes / 30) : 60;
  let compositeScore = estimatedTicketsEarned + goalBonus;
  if (priorityMode === 'prioritize_motorhome') {
    // Prefer the viable tree with the lowest disruption and delay to Motorhome crafting
    const viabilityFloor = estimatedTicketsEarned > 0 ? 180 : 0;
    compositeScore =
      viabilityFloor +
      estimatedTicketsEarned * 0.85 +
      goalBonus * 0.5 -
      motorhomeImpactScore * 4.5 -
      estimatedMotorhomeDelayMinutes * 0.8 +
      speedBonus * 0.4;
  } else if (priorityMode === 'balance') {
    // Middle ground weighting tickets and Motorhome impact evenly
    compositeScore =
      estimatedTicketsEarned * 1.35 +
      goalBonus * 0.9 -
      motorhomeImpactScore * 1.9 -
      estimatedMotorhomeDelayMinutes * 0.3 +
      speedBonus * 0.35;
  } else {
    // prioritize_event: pick the tree yielding the highest event tickets regardless of Motorhome impact
    compositeScore =
      estimatedTicketsEarned * 3.0 +
      goalBonus * 1.2 +
      speedBonus * 0.15;
  }

  return {
    treeId,
    treeName,
    selectionsAvailable,
    selectionsPlanned,
    estimatedTicketsEarned,
    projectedTotalTickets,
    remainingGoalTickets: targetRemainingTickets,
    goalReachable,
    totalProductionWallMinutes,
    totalMachineSeconds,
    motorhomeImpactScore,
    estimatedMotorhomeDelayMinutes,
    sacrificesRequired,
    cardRecommendations,
    consolidatedResources,
    productionOrder,
    machineConflicts,
    cropSchedule,
    unreachableDiagnostics,
    usedHighsSolver,
    compositeScore,
  };
}

function solveAllTreesForMode(
  input: ComputeStarWishAnalysisInput,
  mode: StarWishPriorityMode,
  motorhomeProfile: MotorhomeBaselineProfile,
): {
  treePlans: Record<StarWishTreeId, StarWishTreePlan>;
  recommendedTreeId: StarWishTreeId;
} {
  const planList = STAR_WISH_TREES.map((tree) =>
    optimizeTreePortfolio({
      treeId: tree.id,
      treeName: tree.name,
      cards: input.cards,
      state: input.state,
      homeLevel: input.homeLevel,
      desiredHomeLevel: input.desiredHomeLevel,
      facilityCaps: input.facilityCaps,
      eventPrefs: input.eventPrefs,
      dbItems: input.dbItems,
      catalogDisplayNames: input.catalogDisplayNames,
      motorhomeProfile,
      priorityMode: mode,
    }),
  );

  const treePlans: Record<StarWishTreeId, StarWishTreePlan> = {
    bola_de_pelucia: planList.find((p) => p.treeId === 'bola_de_pelucia')!,
    docinho: planList.find((p) => p.treeId === 'docinho')!,
    happot: planList.find((p) => p.treeId === 'happot')!,
  };

  const sorted = [...planList].sort((a, b) => b.compositeScore - a.compositeScore);
  return {
    treePlans,
    recommendedTreeId: sorted[0].treeId,
  };
}

function buildDynamicExplanation(params: {
  mode: StarWishPriorityMode;
  activePlan: StarWishTreePlan;
  allPlans: Record<StarWishTreeId, StarWishTreePlan>;
  cards: ResolvedStarWishCard[];
}): LocalizedLabel {
  const { mode, activePlan, allPlans, cards } = params;
  const topCards = activePlan.cardRecommendations
    .filter((r) => r.selections > 0)
    .sort((a, b) => b.ticketsEarned - a.ticketsEarned)
    .slice(0, 3);

  const labelCard = (rec: StarWishCardRecommendation, lang: LanguageCode) => {
    const c = cards.find((x) => x.cardId === rec.cardId);
    const name = c?.displayName[lang] ?? rec.cardId;
    return `${rec.selections}× ${name} (${rec.ticketsEarned} ${rec.ticketsEarned === 1 ? 'ticket' : 'tickets'})`;
  };

  const conflicts = activePlan.machineConflicts.filter(
    (m) => m.eventLoadSeconds > 0 && (m.conflictSeverity === 'medium' || m.conflictSeverity === 'high'),
  );
  const idleMachines = activePlan.machineConflicts.filter(
    (m) => m.eventLoadSeconds > 0 && m.conflictSeverity === 'low',
  );

  const runnerUp = STAR_WISH_TREES.map((t) => allPlans[t.id])
    .filter((p) => p.treeId !== activePlan.treeId)
    .sort((a, b) => b.compositeScore - a.compositeScore)[0];

  const fmtList = (lang: LanguageCode) =>
    topCards.length > 0
      ? topCards.map((c) => labelCard(c, lang)).join(', ')
      : lang === 'pt-BR'
        ? 'nenhuma seleção viável na janela atual'
        : 'no feasible selections in the current window';

  const ptModeNote =
    mode === 'prioritize_motorhome'
      ? `No modo Priorizar Motorhome, priorizamos a árvore que menos interfere na sua produção principal, reservando materiais e instalações críticas do Motorhome.`
      : mode === 'prioritize_event'
        ? `No modo Priorizar Evento, escolhemos a árvore com o maior retorno de tickets no evento, mesmo ocupando instalações disputadas com o Motorhome.`
        : `No modo Equilíbrio, buscamos o meio-termo entre tickets e impacto no Motorhome, dividindo instalações e cultivos dinamicamente sem divisão fixa.`;

  const enModeNote =
    mode === 'prioritize_motorhome'
      ? `In Prioritize Motorhome mode, we choose the tree that disrupts main crafting the least, holding back upgrade materials and busy Motorhome queues.`
      : mode === 'prioritize_event'
        ? `In Prioritize Event mode, we choose the tree delivering the highest event tickets, even if it claims priority on Motorhome machines.`
        : `In Balance mode, we aim for a calculated middle ground between tickets and Motorhome impact without a fixed percentage split.`;

  const ptConflictNote =
    conflicts.length > 0
      ? ` Conflito detectado em ${conflicts.map((c) => localizeFacilityName(c.facility, 'pt-BR')).join(', ')} (~${Math.round(activePlan.estimatedMotorhomeDelayMinutes)} min de impacto).`
      : idleMachines.length > 0
        ? ` Instalações usadas (${idleMachines.map((c) => localizeFacilityName(c.facility, 'pt-BR')).join(', ')}) operam dentro da folga sem atrasar o Motorhome.`
        : '';

  const enConflictNote =
    conflicts.length > 0
      ? ` Conflict detected on ${conflicts.map((c) => localizeFacilityName(c.facility, 'en')).join(', ')} (~${Math.round(activePlan.estimatedMotorhomeDelayMinutes)} min impact).`
      : idleMachines.length > 0
        ? ` Used machines (${idleMachines.map((c) => localizeFacilityName(c.facility, 'en')).join(', ')}) fit within idle headroom.`
        : '';

  const ptMargin = runnerUp
    ? ` A árvore ${activePlan.treeName['pt-BR']} supera ${runnerUp.treeName['pt-BR']} (${activePlan.estimatedTicketsEarned} vs ${runnerUp.estimatedTicketsEarned} tickets; impacto ${activePlan.motorhomeImpactScore}% vs ${runnerUp.motorhomeImpactScore}%).`
    : '';
  const enMargin = runnerUp
    ? ` ${activePlan.treeName.en} outperforms ${runnerUp.treeName.en} (${activePlan.estimatedTicketsEarned} vs ${runnerUp.estimatedTicketsEarned} tickets; impact ${activePlan.motorhomeImpactScore}% vs ${runnerUp.motorhomeImpactScore}%).`
    : '';

  return {
    'pt-BR': `${ptModeNote} Recomendado para ${activePlan.treeName['pt-BR']}: ${fmtList('pt-BR')}.${ptConflictNote}${ptMargin}`,
    en: `${enModeNote} Recommended for ${activePlan.treeName.en}: ${fmtList('en')}.${enConflictNote}${enMargin}`,
  };
}

export function computeStarWishPlanAnalysis(
  input: ComputeStarWishAnalysisInput,
): StarWishPlanAnalysis {
  const motorhomeProfile = buildMotorhomeBaselineProfile({
    homeLevel: input.homeLevel,
    desiredHomeLevel: input.desiredHomeLevel,
    facilityCaps: input.facilityCaps,
    motorhomePlanSnapshot: input.motorhomePlanSnapshot,
  });

  const modes: StarWishPriorityMode[] = [
    'prioritize_motorhome',
    'balance',
    'prioritize_event',
  ];

  const byMode = {} as Record<
    StarWishPriorityMode,
    { treePlans: Record<StarWishTreeId, StarWishTreePlan>; recommendedTreeId: StarWishTreeId }
  >;

  for (const mode of modes) {
    byMode[mode] = solveAllTreesForMode(input, mode, motorhomeProfile);
  }

  const activeModeSolved = byMode[input.state.priorityMode];
  const recommendedTreeId = activeModeSolved.recommendedTreeId;
  const activeTreeId: StarWishTreeId =
    input.state.focusedTreeId === 'auto'
      ? recommendedTreeId
      : input.state.focusedTreeId;
  const activeTreePlan = activeModeSolved.treePlans[activeTreeId];

  const modeComparisons = {} as Record<StarWishPriorityMode, StarWishModeSummary>;
  for (const mode of modes) {
    const solved = byMode[mode];
    const targetTree =
      input.state.focusedTreeId === 'auto'
        ? solved.recommendedTreeId
        : input.state.focusedTreeId;
    const plan = solved.treePlans[targetTree];
    const topItemsSummary = plan.cardRecommendations
      .filter((r) => r.selections > 0)
      .sort((a, b) => b.ticketsEarned - a.ticketsEarned)
      .slice(0, 3)
      .map((r) => {
        const c = input.cards.find((x) => x.cardId === r.cardId);
        return `${r.selections}× ${c?.displayName['pt-BR'] ?? r.cardId}`;
      });

    modeComparisons[mode] = {
      mode,
      recommendedTreeId: solved.recommendedTreeId,
      treeName: plan.treeName,
      selectionsPlanned: plan.selectionsPlanned,
      estimatedTicketsEarned: plan.estimatedTicketsEarned,
      projectedTotalTickets: plan.projectedTotalTickets,
      goalReachable: plan.goalReachable,
      totalProductionWallMinutes: plan.totalProductionWallMinutes,
      motorhomeImpactScore: plan.motorhomeImpactScore,
      estimatedMotorhomeDelayMinutes: plan.estimatedMotorhomeDelayMinutes,
      topItemsSummary,
    };
  }

  const rewardProgress = input.state.rewards.map((rew) => {
    const claimed = input.state.claimedRewardIds.includes(rew.id);
    const reachedNow =
      rew.requirementType === 'tickets' && rew.targetTickets != null
        ? input.state.currentTickets >= rew.targetTickets
        : claimed;
    const reachedWithPlan =
      rew.requirementType === 'tickets' && rew.targetTickets != null
        ? activeTreePlan.projectedTotalTickets >= rew.targetTickets
        : claimed;
    return {
      id: rew.id,
      requirementType: rew.requirementType,
      targetTickets: rew.targetTickets,
      claimed,
      reachedNow,
      reachedWithPlan,
    };
  });

  const explanation = buildDynamicExplanation({
    mode: input.state.priorityMode,
    activePlan: activeTreePlan,
    allPlans: activeModeSolved.treePlans,
    cards: input.cards,
  });

  return {
    priorityMode: input.state.priorityMode,
    activeTreeId,
    recommendedTreeId,
    activeTreePlan,
    treePlans: activeModeSolved.treePlans,
    modeComparisons,
    explanation,
    rewardProgress,
  };
}

export function buildFacilityCapsFromSetup(
  homeLevel: number,
  machineOverrides?: Record<string, { count: number; level: number }>,
): Record<string, Array<{ count: number; level: number }>> {
  const base = simpleSetup(homeLevel).facilities;
  if (!machineOverrides) return base;
  const merged: Record<string, Array<{ count: number; level: number }>> = { ...base };
  for (const [facName, ov] of Object.entries(machineOverrides)) {
    if (!ov) continue;
    merged[facName] = ov.count > 0 ? [{ count: ov.count, level: ov.level }] : [];
  }
  return merged;
}

export interface ResolveAutoStarWishRequiredItemsParams {
  homeLevel: number;
  desiredHomeLevel: number;
  catalog: CatalogAdaptResult;
  dbItems: ItemRecord[];
  dbRecipes: RecipeRecord[];
  dbFacilities?: FacilityRecord[];
  eventPrefs: EventPrefs;
  starWishState: StarWishPlannerState;
  machineOverrides?: MachineOverrideMap;
}

export function resolveAutoStarWishRequiredItems(
  params: ResolveAutoStarWishRequiredItemsParams,
): string[] {
  const {
    homeLevel,
    desiredHomeLevel,
    catalog,
    dbItems,
    dbRecipes,
    dbFacilities,
    eventPrefs,
    starWishState,
    machineOverrides,
  } = params;

  if (!eventPrefs.enabled || homeLevel < EVENT_MIN_HOME_LEVEL) {
    return [];
  }

  const facilityCaps = buildFacilityCapsFromSetup(homeLevel, machineOverrides);
  const cards = resolveStarWishCatalog({
    dbItems,
    dbRecipes,
    dbFacilities: dbFacilities ?? [],
    catalog,
    homeLevel,
    facilityCaps,
    customItemLinks: starWishState.customCardLinks,
    includeProvisionalRecipes: starWishState.includeProvisionalRecipes,
  });

  const motorhomeProfile = buildMotorhomeBaselineProfile({
    homeLevel,
    desiredHomeLevel,
    facilityCaps,
    motorhomePlanSnapshot: null,
  });

  const analysisInput: ComputeStarWishAnalysisInput = {
    cards,
    state: starWishState,
    homeLevel,
    desiredHomeLevel,
    facilityCaps,
    eventPrefs,
    dbItems,
    catalogDisplayNames: catalog.displayNames,
    motorhomePlanSnapshot: null,
  };

  let activeTreePlan: StarWishTreePlan;
  if (starWishState.focusedTreeId === 'auto') {
    const solved = solveAllTreesForMode(
      analysisInput,
      starWishState.priorityMode,
      motorhomeProfile,
    );
    activeTreePlan = solved.treePlans[solved.recommendedTreeId];
  } else {
    const treeDef =
      STAR_WISH_TREES.find((t) => t.id === starWishState.focusedTreeId) ??
      STAR_WISH_TREES[0];
    activeTreePlan = optimizeTreePortfolio({
      treeId: treeDef.id,
      treeName: treeDef.name,
      cards,
      state: starWishState,
      homeLevel,
      desiredHomeLevel,
      facilityCaps,
      eventPrefs,
      dbItems,
      catalogDisplayNames: catalog.displayNames,
      motorhomeProfile,
      priorityMode: starWishState.priorityMode,
    });
  }

  const seen = new Set<string>();
  const out: string[] = [];
  for (const rec of activeTreePlan.cardRecommendations) {
    if (rec.unitsToProduce <= 0 || !rec.linkedItemId) continue;
    const itemId = rec.linkedItemId.trim();
    if (!itemId || seen.has(itemId)) continue;
    seen.add(itemId);
    out.push(itemId);
  }
  return out;
}

export type { FacilityRecord };
