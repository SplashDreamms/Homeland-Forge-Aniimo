import type { CatalogAdaptResult } from './catalogAdapter';
import { modeTemperature, temperatureMode } from './coverage';
import {
  FACILITIES,
  FACILITY_CATEGORY_BY_NAME,
  FACILITY_FOOTPRINTS,
  type FacilityTierConfig,
} from './facilityConfig';
import { splitByEnvironmentUnit, type EnvUnitSlice, type LayoutRect } from './layout';
import {
  CLIMATE_BUILDING_ABILITY_MAP,
  computeOperatorProfile,
  toRomanVersion,
} from './machinePlanner';
import {
  COVERAGE_RADIUS,
  ENVIRONMENT_BUILDINGS,
  ENVIRONMENT_GATED_FACILITIES,
  type AniimoRequirements,
  baseItemName,
  defaultLevelFor,
  type ProductionItem,
} from './models';
import type { JsPlanStep, JsProductionPlan } from './preparedInput';
import type { TurnJob } from './turnJobs';
import { getEmbeddedAniimoRequirements } from './csvLoader';

export type ThermalEnv = 'Scorching' | 'Warm' | 'Cool' | 'Freeze' | 'Adequate';
export type ThermalGroupKind = 'scorching' | 'warm' | 'cooling' | 'adequate' | 'neutral';

export type NodePlacementStatus =
  | 'optimal_synergy'
  | 'overlap_synergy'
  | 'neutral_ok'
  | 'uncovered'
  | 'wrong_climate'
  | 'thermal_canceled'
  | 'collision'
  | 'out_of_bounds'
  | 'unplaced'
  | 'storage';

export interface OperatorTaskInfo {
  ability: string;
  minLevel: number;
  recommendedLevel: number;
  personalityName: string | null;
  personalityLetter: string | null;
  personalityApplied: boolean;
  speedMultiplier: number;
  jobs: string[];
}

export interface MapFacilityNode {
  id: string;
  clusterId: string;
  kind: 'thermal' | 'facility';
  facility: string;
  category: string;
  x: number;
  y: number;
  w: number;
  h: number;
  optimalX: number;
  optimalY: number;
  optimalW: number;
  optimalH: number;
  placed: boolean;
  machineVersion: number;
  machineVersionRoman: string;
  hasLevels: boolean;
  itemId: string | null;
  rawItemName: string | null;
  status: 'producing' | 'idle';
  requiredEnvironment: ThermalEnv | null;
  thermalMode: ThermalEnv | null;
  optimalThermalMode: ThermalEnv | null;
  turnJobs: TurnJob[];
  cycleTimeSeconds: number | null;
  yieldAmount: number;
  materials: Array<{ itemId: string; quantity: number }>;
  operatorTasks: OperatorTaskInfo[];
  reason: string;
  profitKind: 'direct_coin' | 'intermediate' | 'evolution' | 'aniimo_exp' | 'aniipod' | 'utility';
  coinsPerHour: number | null;
}

export interface SynergyCluster {
  id: string;
  index: number;
  emitters: Array<{ building: string; mode: ThermalEnv }>;
  overlapModes: ThermalEnv[];
  nodes: MapFacilityNode[];
}

export interface ThermalAuraZone {
  buildingNodeId: string;
  clusterId: string;
  building: string;
  mode: ThermalEnv;
  rect: LayoutRect;
  centerX: number;
  centerY: number;
}

export interface ThermalOverlapRegion {
  id: string;
  rect: LayoutRect;
  zoneAId: string;
  zoneBId: string;
  buildingA: string;
  buildingB: string;
  modeA: ThermalEnv;
  modeB: ThermalEnv;
  netMode: ThermalEnv | 'Canceled' | 'Conflict';
  isOppositeCancellation: boolean;
}

export type MapConflictKind =
  | 'collision'
  | 'out_of_bounds'
  | 'wrong_climate'
  | 'thermal_canceled'
  | 'uncovered'
  | 'unplaced';

export interface MapConflict {
  id: string;
  kind: MapConflictKind;
  nodeId: string;
  clusterId: string;
  otherNodeId?: string;
  facility: string;
  itemId: string | null;
  expectedEnv?: ThermalEnv | null;
  actualEnv?: ThermalEnv | null;
}

export interface NodeEvaluation {
  nodeId: string;
  placementStatus: NodePlacementStatus;
  collidingWith: string[];
  overlappingThermalIds: string[];
  effectiveEnvironment: ThermalEnv | null;
  effectiveSpeedRatio: number;
  isOverlapSynergy: boolean;
  isCanceledThermal: boolean;
  coveredSensitiveCount: number;
}

export interface SynergyMetrics {
  totalClusters: number;
  totalPlaceableNodes: number;
  producingNodesCount: number;
  thermalBuildingsCount: number;
  properlyPositionedCount: number;
  activeSynergiesCount: number;
  overlapSynergiesCount: number;
  conflictsCount: number;
  repositioningNeededCount: number;
  estimatedEfficiencyPct: number;
}

export interface SynergyMapEvaluation {
  zones: ThermalAuraZone[];
  overlaps: ThermalOverlapRegion[];
  nodeEvalById: Map<string, NodeEvaluation>;
  conflicts: MapConflict[];
  metrics: SynergyMetrics;
}

export interface DutyAssignmentRow {
  rowKey: string;
  clusterId: string;
  group: ThermalGroupKind;
  facility: string;
  machineVersion: number;
  machineVersionRoman: string;
  hasLevels: boolean;
  count: number;
  itemId: string | null;
  materials: Array<{ itemId: string; quantity: number }>;
  cycleTimeSeconds: number | null;
  requiredEnvironment: ThermalEnv | null;
  effectiveEnvironments: ThermalEnv[];
  hasConflict: boolean;
  operatorTasks: OperatorTaskInfo[];
  reason: string;
  rawStepReason: string;
  profitKind: MapFacilityNode['profitKind'];
  coinsPerHourTotal: number | null;
  nodeIds: string[];
}

export interface DutyGroupSection {
  group: ThermalGroupKind;
  rows: DutyAssignmentRow[];
  totalUnits: number;
}

const EPS = 1e-6;
const SNAP_STEP = 0.25;
const ENVIRONMENT_MODE_ORDER: readonly ThermalEnv[] = [
  'Warm',
  'Scorching',
  'Cool',
  'Freeze',
  'Adequate',
];

const ENVIRONMENT_BUILDING_SIZES_MAP: Record<string, number> = {
  'Heat Furnace': 1,
  'Cooling Unit': 2,
  Sunlamp: 1,
};

const CLIMATE_INFLUENCED_FACILITY_SET = new Set<string>(
  ENVIRONMENT_GATED_FACILITIES.map(([name]) => name),
);

export function isClimateInfluencedFacility(facility: string): boolean {
  return CLIMATE_INFLUENCED_FACILITY_SET.has(facility);
}

export function snapMapCoord(v: number): number {
  return Math.round(v / SNAP_STEP) * SNAP_STEP;
}

export function thermalEnvGroup(env: ThermalEnv | null): ThermalGroupKind {
  switch (env) {
    case 'Scorching':
      return 'scorching';
    case 'Warm':
      return 'warm';
    case 'Cool':
    case 'Freeze':
      return 'cooling';
    case 'Adequate':
      return 'adequate';
    default:
      return 'neutral';
  }
}

export function allowedModesForBuilding(building: string): ThermalEnv[] {
  const found = ENVIRONMENT_BUILDINGS.find(
    ([name]: readonly [string, readonly string[]]) => name === building,
  );
  return found ? ([...found[1]] as ThermalEnv[]) : [];
}

/**
 * Temperature step efficiency matching Homeland rules:
 * Freeze = -2, Cool = -1, Room temp (neutral) = 0, Warm = +1, Scorching = +2.
 * 0 steps away => 100%, 1 step => 80%, 2 steps => 50%, 3+ steps => 20%.
 * Adequate is separate and strictly requires a Sunlamp.
 */
export function computeThermalSpeedRatio(
  requiredEnv: ThermalEnv | null,
  actualTempStep: number | null,
  hasAdequate: boolean,
): number {
  if (!requiredEnv) return 1.0;
  if (requiredEnv === 'Adequate') {
    return hasAdequate ? 1.0 : 0.0;
  }
  const reqStep = modeTemperature(requiredEnv);
  if (reqStep === null) return 1.0;
  const effStep = actualTempStep ?? 0;
  const distance = Math.abs(effStep - reqStep);
  if (distance === 0) return 1.0;
  if (distance === 1) return 0.8;
  if (distance === 2) return 0.5;
  return 0.2;
}

function rectIntersection(a: LayoutRect, b: LayoutRect): LayoutRect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  if (x2 - x <= EPS || y2 - y <= EPS) return null;
  return { x, y, w: x2 - x, h: y2 - y };
}

function rectsOverlap(a: LayoutRect, b: LayoutRect): boolean {
  return (
    a.x < b.x + b.w - EPS &&
    b.x < a.x + a.w - EPS &&
    a.y < b.y + b.h - EPS &&
    b.y < a.y + a.h - EPS
  );
}

function classifyProfitKind(
  item: ProductionItem | undefined,
  reason: string,
  hasCoinStream: boolean,
): MapFacilityNode['profitKind'] {
  if (item?.sell_currency === 'aniimo_exp') return 'aniimo_exp';
  if (item?.sell_currency === 'aniipods') return 'aniipod';
  const lower = reason.toLowerCase();
  if (lower.includes('level-up') && !lower.includes('sells directly')) return 'evolution';
  if (lower.includes('used for') && !lower.includes('sells directly')) return 'intermediate';
  if (hasCoinStream || lower.includes('sells directly')) return 'direct_coin';
  return 'intermediate';
}

function buildOperatorTasksForNode(params: {
  step: JsPlanStep | undefined;
  facility: string;
  item: ProductionItem | undefined;
  maxAniimoLevel: number;
  includePersonalityBonus: boolean;
  requirements: AniimoRequirements;
}): OperatorTaskInfo[] {
  const { step, facility, item, maxAniimoLevel, includePersonalityBonus, requirements } = params;

  const fallbackProf = item
    ? computeOperatorProfile({
        item,
        facility,
        maxAniimoLevel,
        includePersonalityBonus,
        requirements,
      })
    : null;

  if (step?.aniimo_tasks && step.aniimo_tasks.length > 0) {
    return step.aniimo_tasks.map((task) => {
      const cap = Math.min(Math.max(1, Math.round(maxAniimoLevel)), defaultLevelFor(task.ability));
      const recLevel = Math.max(task.level, cap);
      const useFallback =
        fallbackProf &&
        step.aniimo_tasks!.length === 1 &&
        fallbackProf.ability === task.ability;
      return {
        ability: task.ability,
        minLevel: task.level,
        recommendedLevel: useFallback ? fallbackProf.recommendedLevel : recLevel,
        personalityName:
          task.personality_bonus && useFallback ? fallbackProf.personalityName : null,
        personalityLetter:
          task.personality_bonus && useFallback ? fallbackProf.personalityLetter : null,
        personalityApplied: Boolean(
          task.personality_bonus && useFallback && fallbackProf.personalityApplied,
        ),
        speedMultiplier: useFallback ? fallbackProf.speedMultiplier : 1.0,
        jobs: task.jobs ?? [],
      };
    });
  }

  if (step?.aniimo) {
    const cap = Math.min(
      Math.max(1, Math.round(maxAniimoLevel)),
      defaultLevelFor(step.aniimo.ability),
    );
    const recLevel = Math.max(step.aniimo.level, cap);
    const useFallback = fallbackProf && fallbackProf.ability === step.aniimo.ability;
    return [
      {
        ability: step.aniimo.ability,
        minLevel: step.aniimo.level,
        recommendedLevel: useFallback ? fallbackProf.recommendedLevel : recLevel,
        personalityName:
          step.aniimo.personality_bonus && useFallback ? fallbackProf.personalityName : null,
        personalityLetter:
          step.aniimo.personality_bonus && useFallback ? fallbackProf.personalityLetter : null,
        personalityApplied: Boolean(
          step.aniimo.personality_bonus && useFallback && fallbackProf.personalityApplied,
        ),
        speedMultiplier: useFallback ? fallbackProf.speedMultiplier : 1.0,
        jobs: [],
      },
    ];
  }

  if (fallbackProf) {
    return [
      {
        ability: fallbackProf.ability,
        minLevel: fallbackProf.minLevel,
        recommendedLevel: fallbackProf.recommendedLevel,
        personalityName: fallbackProf.personalityName,
        personalityLetter: fallbackProf.personalityLetter,
        personalityApplied: fallbackProf.personalityApplied,
        speedMultiplier: fallbackProf.speedMultiplier,
        jobs: [],
      },
    ];
  }

  if (facility === 'Farmland' || facility === 'Woodland') {
    const harvestingJob = facility === 'Farmland' ? 'Reaping' : 'Logging';
    return [
      {
        ability: 'Earth',
        minLevel: 1,
        recommendedLevel: 1,
        personalityName: null,
        personalityLetter: null,
        personalityApplied: false,
        speedMultiplier: 1,
        jobs: ['Reclaiming'],
      },
      {
        ability: 'Grass',
        minLevel: 1,
        recommendedLevel: 1,
        personalityName: null,
        personalityLetter: null,
        personalityApplied: false,
        speedMultiplier: 1,
        jobs: ['Sowing'],
      },
      {
        ability: 'Water',
        minLevel: 1,
        recommendedLevel: 1,
        personalityName: null,
        personalityLetter: null,
        personalityApplied: false,
        speedMultiplier: 1,
        jobs: ['Watering'],
      },
      {
        ability: 'Dark',
        minLevel: 1,
        recommendedLevel: 1,
        personalityName: null,
        personalityLetter: null,
        personalityApplied: false,
        speedMultiplier: 1,
        jobs: [harvestingJob],
      },
    ];
  }

  return [];
}

function fullEdgeFlushCount(a: LayoutRect, b: LayoutRect): number {
  let count = 0;
  if (
    Math.abs(a.x - b.x) < 1e-4 &&
    Math.abs(a.w - b.w) < 1e-4 &&
    (Math.abs(a.y + a.h - b.y) < 1e-4 || Math.abs(b.y + b.h - a.y) < 1e-4)
  ) {
    count += 1;
  }
  if (
    Math.abs(a.y - b.y) < 1e-4 &&
    Math.abs(a.h - b.h) < 1e-4 &&
    (Math.abs(a.x + a.w - b.x) < 1e-4 || Math.abs(b.x + b.w - a.x) < 1e-4)
  ) {
    count += 1;
  }
  return count;
}

function edgesTouch(a: LayoutRect, b: LayoutRect): boolean {
  const touchX =
    (Math.abs(a.x + a.w - b.x) < 1e-4 || Math.abs(b.x + b.w - a.x) < 1e-4) &&
    Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y) - 1e-4;
  const touchY =
    (Math.abs(a.y + a.h - b.y) < 1e-4 || Math.abs(b.y + b.h - a.y) < 1e-4) &&
    Math.min(a.x + a.w, b.x + b.w) > Math.max(a.x, b.x) - 1e-4;
  return touchX || touchY;
}

function outsideAuraArea(rect: LayoutRect, zones: Array<{ rect: LayoutRect }>): number {
  let inside = 0;
  const step = 0.5;
  // Fast grid sample or exact bounding union for 1-2 zones
  if (zones.length === 1) {
    const inter = rectIntersection(rect, zones[0].rect);
    inside = inter ? inter.w * inter.h : 0;
    return Math.max(0, rect.w * rect.h - inside);
  }
  if (zones.length === 2) {
    const iA = rectIntersection(rect, zones[0].rect);
    const iB = rectIntersection(rect, zones[1].rect);
    const shared = rectIntersection(zones[0].rect, zones[1].rect);
    const iShared = shared ? rectIntersection(rect, shared) : null;
    inside =
      (iA ? iA.w * iA.h : 0) +
      (iB ? iB.w * iB.h : 0) -
      (iShared ? iShared.w * iShared.h : 0);
    return Math.max(0, rect.w * rect.h - inside);
  }
  for (let x = rect.x; x < rect.x + rect.w - EPS; x += step) {
    for (let y = rect.y; y < rect.y + rect.h - EPS; y += step) {
      const sample: LayoutRect = { x, y, w: step, h: step };
      if (zones.some((z) => rectsOverlap(sample, z.rect))) {
        inside += step * step;
      }
    }
  }
  return Math.max(0, rect.w * rect.h - inside);
}

function rectMatchesTargetEnv(
  rect: LayoutRect,
  requiredEnv: ThermalEnv | null,
  zones: Array<{ mode: ThermalEnv; rect: LayoutRect }>,
): boolean {
  if (!requiredEnv) return true;
  const overlapping = zones.filter((z) => rectsOverlap(rect, z.rect));
  if (requiredEnv === 'Adequate') {
    return overlapping.some((z) => z.mode === 'Adequate');
  }
  const tempZones = overlapping.filter((z) => modeTemperature(z.mode) !== null);
  if (tempZones.length === 0) return false;
  const sum = tempZones.reduce((s, z) => s + (modeTemperature(z.mode) ?? 0), 0);
  const clamped = Math.max(-2, Math.min(2, sum));
  if (clamped === 0) return false;
  return temperatureMode(clamped) === requiredEnv;
}

/**
 * Re-packs a cluster's facility plots onto clean, orthogonally aligned coordinates
 * while keeping identical-crop plots contiguously grouped together, preserving exact
 * emitter positions, 100% thermal zone matching, and zero collisions.
 * Falls back cleanly to MILP positions (with spatial crop grouping) if dense packing requires it.
 */
function tidyClusterLayoutInPlace(clusterNodes: MapFacilityNode[]): void {
  const emitters = clusterNodes.filter((n) => n.kind === 'thermal' && n.placed);
  const facilities = clusterNodes.filter((n) => n.kind === 'facility' && n.placed);
  if (emitters.length === 0 || facilities.length === 0) return;

  const zones = emitters
    .filter((e) => e.thermalMode !== null)
    .map((e) => {
      const cx = e.x + e.w / 2;
      const cy = e.y + e.h / 2;
      return {
        mode: e.thermalMode!,
        rect: {
          x: cx - COVERAGE_RADIUS,
          y: cy - COVERAGE_RADIUS,
          w: COVERAGE_RADIUS * 2,
          h: COVERAGE_RADIUS * 2,
        },
      };
    });

  if (zones.length === 0) return;

  const minZX = Math.min(...zones.map((z) => z.rect.x));
  const minZY = Math.min(...zones.map((z) => z.rect.y));
  const maxZX = Math.max(...zones.map((z) => z.rect.x + z.rect.w));
  const maxZY = Math.max(...zones.map((z) => z.rect.y + z.rect.h));

  // Group facilities by (requiredEnvironment, facility, itemId)
  const envRank: Record<string, number> = {
    Scorching: 0,
    Warm: 1,
    Cool: 2,
    Freeze: 3,
    Adequate: 4,
  };
  const groupsMap = new Map<
    string,
    {
      requiredEnv: ThermalEnv | null;
      facility: string;
      itemId: string;
      size: number;
      nodes: MapFacilityNode[];
    }
  >();
  for (const n of facilities) {
    const key = `${n.requiredEnvironment ?? ''}\0${n.facility}\0${n.itemId ?? ''}`;
    const g = groupsMap.get(key);
    if (g) {
      g.nodes.push(n);
    } else {
      groupsMap.set(key, {
        requiredEnv: n.requiredEnvironment,
        facility: n.facility,
        itemId: n.itemId ?? '',
        size: n.w,
        nodes: [n],
      });
    }
  }

  const orderedGroups = [...groupsMap.values()].sort(
    (a, b) =>
      (envRank[a.requiredEnv ?? ''] ?? 9) - (envRank[b.requiredEnv ?? ''] ?? 9) ||
      b.size - a.size ||
      b.nodes.length - a.nodes.length ||
      a.itemId.localeCompare(b.itemId),
  );

  const candidateCountFor = (grp: (typeof orderedGroups)[number], step: number): number => {
    const s = grp.size;
    let cnt = 0;
    const xStart = Math.floor((minZX - s + 0.25) / step) * step;
    const xEnd = Math.ceil((maxZX - 0.25) / step) * step;
    const yStart = Math.floor((minZY - s + 0.25) / step) * step;
    const yEnd = Math.ceil((maxZY - 0.25) / step) * step;
    for (let x = xStart; x <= xEnd + EPS; x = snapMapCoord(x + step)) {
      for (let y = yStart; y <= yEnd + EPS; y = snapMapCoord(y + step)) {
        const rect: LayoutRect = { x, y, w: s, h: s };
        if (emitters.some((em) => rectsOverlap(rect, em))) continue;
        if (rectMatchesTargetEnv(rect, grp.requiredEnv, zones)) cnt++;
      }
    }
    return cnt;
  };

  const tryAlignedPack = (step: number): Map<string, LayoutRect> | null => {
    const placedById = new Map<string, LayoutRect>();
    const occupied: LayoutRect[] = emitters.map((e) => ({ x: e.x, y: e.y, w: e.w, h: e.h }));
    const facilityPlaced: LayoutRect[] = [];

    const mrvGroups = [...orderedGroups].sort((a, b) => {
      const slackA = candidateCountFor(a, step) / Math.max(1, a.nodes.length);
      const slackB = candidateCountFor(b, step) / Math.max(1, b.nodes.length);
      return slackA - slackB || b.size - a.size || b.nodes.length - a.nodes.length;
    });

    for (const grp of mrvGroups) {
      const s = grp.size;
      const candidates: LayoutRect[] = [];
      const xStart = Math.floor((minZX - s + 0.25) / step) * step;
      const xEnd = Math.ceil((maxZX - 0.25) / step) * step;
      const yStart = Math.floor((minZY - s + 0.25) / step) * step;
      const yEnd = Math.ceil((maxZY - 0.25) / step) * step;

      for (let x = xStart; x <= xEnd + EPS; x = snapMapCoord(x + step)) {
        for (let y = yStart; y <= yEnd + EPS; y = snapMapCoord(y + step)) {
          const rect: LayoutRect = { x, y, w: s, h: s };
          if (emitters.some((em) => rectsOverlap(rect, em))) continue;
          if (!rectMatchesTargetEnv(rect, grp.requiredEnv, zones)) continue;
          candidates.push(rect);
        }
      }

      if (candidates.length < grp.nodes.length) return null;

      // Zone anchor = centroid of valid zone spots (keeps each zone centered around its target region)
      const anchorX =
        candidates.reduce((sum, r) => sum + r.x + r.w / 2, 0) / candidates.length;
      const anchorY =
        candidates.reduce((sum, r) => sum + r.y + r.h / 2, 0) / candidates.length;

      const groupPlaced: LayoutRect[] = [];

      for (const node of grp.nodes) {
        let bestRect: LayoutRect | null = null;
        let bestScore = -Infinity;

        const grpCx =
          groupPlaced.length > 0
            ? groupPlaced.reduce((sum, r) => sum + r.x + r.w / 2, 0) / groupPlaced.length
            : anchorX;
        const grpCy =
          groupPlaced.length > 0
            ? groupPlaced.reduce((sum, r) => sum + r.y + r.h / 2, 0) / groupPlaced.length
            : anchorY;

        for (const cand of candidates) {
          if (occupied.some((occ) => rectsOverlap(cand, occ))) continue;

          let score = 0;

          // 1. Strongly reward flush edge contact & clustering with same crop group
          for (const gp of groupPlaced) {
            const flush = fullEdgeFlushCount(cand, gp);
            if (flush > 0) score += 2200 * flush;
            else if (edgesTouch(cand, gp)) score += 650;
          }

          // 2. Reward orthogonal flush edges & axis alignment with any placed plot/emitter
          for (const fp of facilityPlaced) {
            const flush = fullEdgeFlushCount(cand, fp);
            if (flush > 0) score += 280 * flush;
            else if (edgesTouch(cand, fp)) score += 80;
            if (Math.abs(cand.x - fp.x) < 1e-4) score += 45;
            if (Math.abs(cand.y - fp.y) < 1e-4) score += 45;
          }
          for (const em of emitters) {
            if (edgesTouch(cand, em)) score += 110;
            if (
              Math.abs(cand.x - em.x) < 1e-4 ||
              Math.abs(cand.x + cand.w - (em.x + em.w)) < 1e-4
            ) {
              score += 35;
            }
            if (
              Math.abs(cand.y - em.y) < 1e-4 ||
              Math.abs(cand.y + cand.h - (em.y + em.h)) < 1e-4
            ) {
              score += 35;
            }
          }

          // 3. Clean integer / tile-grid alignment preference
          const isIntX = Math.abs(cand.x - Math.round(cand.x)) < 1e-4;
          const isIntY = Math.abs(cand.y - Math.round(cand.y)) < 1e-4;
          if (isIntX && isIntY) score += 60;

          // 4. Compactness around group centroid & zone anchor + minimize overhang outside aura
          const cx = cand.x + cand.w / 2;
          const cy = cand.y + cand.h / 2;
          const distToGroup = Math.hypot(cx - grpCx, cy - grpCy);
          const distToAnchor = Math.hypot(cx - anchorX, cy - anchorY);
          const overhang = outsideAuraArea(cand, zones);

          score -= distToGroup * (groupPlaced.length > 0 ? 55 : 0);
          score -= distToAnchor * 22;
          score -= overhang * 25;

          if (score > bestScore) {
            bestScore = score;
            bestRect = cand;
          }
        }

        if (!bestRect) return null;
        placedById.set(node.id, bestRect);
        occupied.push(bestRect);
        facilityPlaced.push(bestRect);
        groupPlaced.push(bestRect);
      }
    }

    return placedById;
  };

  const packed = tryAlignedPack(1.0) ?? tryAlignedPack(0.5);
  if (packed) {
    for (const n of facilities) {
      const r = packed.get(n.id);
      if (r) {
        n.x = r.x;
        n.y = r.y;
        n.optimalX = r.x;
        n.optimalY = r.y;
      }
    }
    return;
  }

  // Fallback for ultra-dense MILP packings: keep exact MILP slot geometry,
  // but re-assign slots within each (requiredEnv, facility) bucket spatially so
  // identical crops occupy nearest contiguous neighbors instead of interleaving.
  const buckets = new Map<string, MapFacilityNode[]>();
  for (const n of facilities) {
    const key = `${n.requiredEnvironment ?? ''}\0${n.facility}`;
    const arr = buckets.get(key) ?? [];
    arr.push(n);
    buckets.set(key, arr);
  }
  for (const bucketNodes of buckets.values()) {
    const distinctCrops = new Set(bucketNodes.map((n) => n.itemId));
    if (distinctCrops.size <= 1) continue;

    const remainingSlots = bucketNodes.map((n) => ({
      x: n.x,
      y: n.y,
      w: n.w,
      h: n.h,
    }));
    // Order smallest crops first from a corner so smaller groups claim tight contiguous patches
    const cropGroups = new Map<string, MapFacilityNode[]>();
    for (const n of bucketNodes) {
      const arr = cropGroups.get(n.itemId ?? '') ?? [];
      arr.push(n);
      cropGroups.set(n.itemId ?? '', arr);
    }
    const sortedCrops = [...cropGroups.values()].sort((a, b) => a.length - b.length);

    for (const cropNodes of sortedCrops) {
      // Start from most peripheral / corner remaining slot to carve out contiguous sub-patches
      remainingSlots.sort((a, b) => a.x - b.x || a.y - b.y);
      const seed = remainingSlots.shift()!;
      const picked = [seed];
      while (picked.length < cropNodes.length && remainingSlots.length > 0) {
        const cx = picked.reduce((s, r) => s + r.x, 0) / picked.length;
        const cy = picked.reduce((s, r) => s + r.y, 0) / picked.length;
        let bestIdx = 0;
        let bestD = Infinity;
        for (let i = 0; i < remainingSlots.length; i++) {
          const d = Math.hypot(remainingSlots[i].x - cx, remainingSlots[i].y - cy);
          if (d < bestD) {
            bestD = d;
            bestIdx = i;
          }
        }
        picked.push(remainingSlots.splice(bestIdx, 1)[0]);
      }
      cropNodes.forEach((n, idx) => {
        const slot = picked[idx];
        if (slot) {
          n.x = slot.x;
          n.y = slot.y;
          n.optimalX = slot.x;
          n.optimalY = slot.y;
        }
      });
    }
  }

  // Per-group local alignment pass: keep all other nodes fixed, and repack each crop group
  // onto clean integer coordinates if it yields a tighter, flush-aligned sub-block.
  for (const grp of orderedGroups) {
    if (grp.nodes.length === 0) continue;
    const s = grp.size;
    const groupIds = new Set(grp.nodes.map((n) => n.id));
    const fixedOthers: LayoutRect[] = [
      ...emitters.map((e) => ({ x: e.x, y: e.y, w: e.w, h: e.h })),
      ...facilities.filter((f) => !groupIds.has(f.id)).map((f) => ({ x: f.x, y: f.y, w: f.w, h: f.h })),
    ];

    const candidates: LayoutRect[] = [];
    const xStart = Math.floor(minZX - s + 0.25);
    const xEnd = Math.ceil(maxZX - 0.25);
    const yStart = Math.floor(minZY - s + 0.25);
    const yEnd = Math.ceil(maxZY - 0.25);

    for (let x = xStart; x <= xEnd; x += 1) {
      for (let y = yStart; y <= yEnd; y += 1) {
        const rect: LayoutRect = { x, y, w: s, h: s };
        if (fixedOthers.some((occ) => rectsOverlap(rect, occ))) continue;
        if (!rectMatchesTargetEnv(rect, grp.requiredEnv, zones)) continue;
        candidates.push(rect);
      }
    }

    if (candidates.length < grp.nodes.length) continue;

    // Anchor near the current centroid of this crop group so it stays in the same zone region
    const curAnchorX = grp.nodes.reduce((sum, n) => sum + n.x + n.w / 2, 0) / grp.nodes.length;
    const curAnchorY = grp.nodes.reduce((sum, n) => sum + n.y + n.h / 2, 0) / grp.nodes.length;

    const placedGrp: LayoutRect[] = [];
    let ok = true;
    for (let idx = 0; idx < grp.nodes.length; idx++) {
      let bestRect: LayoutRect | null = null;
      let bestScore = -Infinity;
      const grpCx =
        placedGrp.length > 0
          ? placedGrp.reduce((sum, r) => sum + r.x + r.w / 2, 0) / placedGrp.length
          : curAnchorX;
      const grpCy =
        placedGrp.length > 0
          ? placedGrp.reduce((sum, r) => sum + r.y + r.h / 2, 0) / placedGrp.length
          : curAnchorY;

      for (const cand of candidates) {
        if (placedGrp.some((occ) => rectsOverlap(cand, occ))) continue;
        let score = 0;
        for (const gp of placedGrp) {
          const flush = fullEdgeFlushCount(cand, gp);
          if (flush > 0) score += 2200 * flush;
          else if (edgesTouch(cand, gp)) score += 650;
        }
        for (const fp of fixedOthers) {
          const flush = fullEdgeFlushCount(cand, fp);
          if (flush > 0) score += 240 * flush;
          else if (edgesTouch(cand, fp)) score += 70;
          if (Math.abs(cand.x - fp.x) < 1e-4) score += 30;
          if (Math.abs(cand.y - fp.y) < 1e-4) score += 30;
        }
        const cx = cand.x + cand.w / 2;
        const cy = cand.y + cand.h / 2;
        score -= Math.hypot(cx - grpCx, cy - grpCy) * (placedGrp.length > 0 ? 55 : 0);
        score -= Math.hypot(cx - curAnchorX, cy - curAnchorY) * 18;
        score -= outsideAuraArea(cand, zones) * 25;
        if (score > bestScore) {
          bestScore = score;
          bestRect = cand;
        }
      }
      if (!bestRect) {
        ok = false;
        break;
      }
      placedGrp.push(bestRect);
    }

    if (ok && placedGrp.length === grp.nodes.length) {
      grp.nodes.forEach((n, idx) => {
        n.x = placedGrp[idx].x;
        n.y = placedGrp[idx].y;
        n.optimalX = placedGrp[idx].x;
        n.optimalY = placedGrp[idx].y;
      });
    }
  }
}

function packClimateFreeNodes(nodes: MapFacilityNode[]): void {
  if (nodes.length === 0) return;

  const facilityOrder = (facility: string): number => {
    if (facility === 'Farmland') return 0;
    if (facility === 'Woodland') return 1;
    return 2;
  };

  // Group nodes by (facility, itemId) so identical crops form contiguous colored blocks
  const groups = new Map<string, MapFacilityNode[]>();
  for (const n of nodes) {
    const key = `${n.facility}\0${n.itemId ?? ''}`;
    const arr = groups.get(key) ?? [];
    arr.push(n);
    groups.set(key, arr);
  }

  const orderedGroups = [...groups.values()].sort((a, b) => {
    const na = a[0];
    const nb = b[0];
    return (
      facilityOrder(na.facility) - facilityOrder(nb.facility) ||
      na.facility.localeCompare(nb.facility) ||
      b.length - a.length ||
      (na.itemId ?? '').localeCompare(nb.itemId ?? '')
    );
  });

  const totalArea = nodes.reduce((sum, n) => sum + n.w * n.h, 0);
  const maxItemW = Math.max(...nodes.map((n) => n.w));
  const rawTargetW = Math.max(maxItemW, Math.ceil(Math.sqrt(totalArea * 1.15)));
  const targetWidth = Math.max(maxItemW, rawTargetW % 2 === 1 ? rawTargetW + 1 : rawTargetW);

  const placedAll: Array<{ rect: LayoutRect; groupKey: string }> = [];

  for (const grpNodes of orderedGroups) {
    const first = grpNodes[0];
    const groupKey = `${first.facility}\0${first.itemId ?? ''}`;
    const w = first.w;
    const h = first.h;

    for (const node of grpNodes) {
      const currentMaxY = placedAll.reduce((m, p) => Math.max(m, p.rect.y + p.rect.h), 0);
      const maxSearchY = currentMaxY + h + 2;
      let bestRect: LayoutRect | null = null;
      let bestScore = -Infinity;

      for (let y = 0; y <= maxSearchY; y += 1) {
        for (let x = 0; x <= Math.max(0, targetWidth - w); x += 1) {
          const cand: LayoutRect = { x, y, w, h };
          if (placedAll.some((p) => rectsOverlap(cand, p.rect))) continue;

          let score = 0;
          for (const p of placedAll) {
            const flush = fullEdgeFlushCount(cand, p.rect);
            if (p.groupKey === groupKey) {
              if (flush > 0) score += 2000 * flush;
              else if (edgesTouch(cand, p.rect)) score += 600;
            } else {
              if (flush > 0) score += 260 * flush;
              else if (edgesTouch(cand, p.rect)) score += 80;
            }
          }
          // Prefer even grid alignment for 2x2 Farmlands & compact top-left packing
          if (x % 2 === 0 && y % 2 === 0) score += 45;
          score -= y * 24 + x * 6;

          if (score > bestScore) {
            bestScore = score;
            bestRect = cand;
          }
        }
      }

      const chosen = bestRect ?? { x: 0, y: currentMaxY, w, h };
      node.x = chosen.x;
      node.y = chosen.y;
      node.optimalX = chosen.x;
      node.optimalY = chosen.y;
      placedAll.push({ rect: chosen, groupKey });
    }
  }
}

export function buildInitialSynergyMapState(params: {
  plan: JsProductionPlan;
  catalog: CatalogAdaptResult;
  facilitiesInput: Record<string, FacilityTierConfig[]>;
  seasonEnabled: boolean;
  atLevel: number;
  maxAniimoLevel: number;
  includePersonalityBonus: boolean;
}): {
  clusters: SynergyCluster[];
  uncoveredNodes: MapFacilityNode[];
  climateFreeNodes: MapFacilityNode[];
} {
  const {
    plan,
    catalog,
    facilitiesInput,
    seasonEnabled,
    atLevel,
    maxAniimoLevel,
    includePersonalityBonus,
  } = params;

  const allItems: ProductionItem[] = [
    ...catalog.baseItems,
    ...(seasonEnabled ? catalog.seasonItems : []),
  ];
  const requirements = getEmbeddedAniimoRequirements();

  const itemByFacAndName = new Map<string, ProductionItem>();
  for (const it of allItems) {
    itemByFacAndName.set(`${it.facility}\0${it.name}`, it);
    const b = baseItemName(it.name);
    if (!itemByFacAndName.has(`${it.facility}\0${b}`)) {
      itemByFacAndName.set(`${it.facility}\0${b}`, it);
    }
  }

  const stepQueueByFacItem = new Map<string, JsPlanStep[]>();
  for (const s of plan.coin_items) {
    if (s.status !== 'producing' || !s.item_name) continue;
    const base = baseItemName(s.item_name);
    const keyExact = `${s.facility}\0${s.item_name}`;
    const keyBase = `${s.facility}\0${base}`;
    const arrE = stepQueueByFacItem.get(keyExact) ?? [];
    arrE.push(s);
    stepQueueByFacItem.set(keyExact, arrE);
    if (keyBase !== keyExact) {
      const arrB = stepQueueByFacItem.get(keyBase) ?? [];
      arrB.push(s);
      stepQueueByFacItem.set(keyBase, arrB);
    }
  }

  const streamByFacItem = new Map<string, { ratePerSecond: number }>();
  for (const stream of plan.income_streams) {
    const key = `${stream.facility}\0${baseItemName(stream.item_name)}`;
    const prev = streamByFacItem.get(key);
    if (prev) {
      prev.ratePerSecond += stream.rate_per_second;
    } else {
      streamByFacItem.set(key, { ratePerSecond: stream.rate_per_second });
    }
  }

  const makeThermalNode = (
    clusterId: string,
    building: string,
    mode: ThermalEnv,
    rect: LayoutRect,
    uid: number,
  ): MapFacilityNode => {
    const thermalAbility =
      CLIMATE_BUILDING_ABILITY_MAP.find((m) => m.building === building)?.ability ?? null;
    return {
      id: `${clusterId}_emitter_${uid}`,
      clusterId,
      kind: 'thermal',
      facility: building,
      category: 'Environment',
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      optimalX: rect.x,
      optimalY: rect.y,
      optimalW: rect.w,
      optimalH: rect.h,
      placed: true,
      machineVersion: 1,
      machineVersionRoman: 'I',
      hasLevels: false,
      itemId: null,
      rawItemName: null,
      status: 'producing',
      requiredEnvironment: null,
      thermalMode: mode,
      optimalThermalMode: mode,
      turnJobs: [],
      cycleTimeSeconds: null,
      yieldAmount: 0,
      materials: [],
      operatorTasks: thermalAbility
        ? [
            {
              ability: thermalAbility,
              minLevel: 1,
              recommendedLevel: 1,
              personalityName: null,
              personalityLetter: null,
              personalityApplied: false,
              speedMultiplier: 1,
              jobs: [],
            },
          ]
        : [],
      reason: `Emits ${mode} zone (9×9)`,
      profitKind: 'utility',
      coinsPerHour: null,
    };
  };

  const makeFacilityNode = (paramsNode: {
    clusterId: string;
    facility: string;
    rawItemName: string;
    placed: boolean;
    rect: LayoutRect;
    uid: number;
    stepOverride?: JsPlanStep;
  }): MapFacilityNode => {
    const { clusterId, facility, rawItemName, placed, rect, uid, stepOverride } = paramsNode;
    const facDef = FACILITIES.find((f) => f.name === facility);
    const hasLevels = facDef ? facDef.hasLevels !== false : false;
    const ownedTiers = facilitiesInput[facility] ?? [{ count: 1, level: 1 }];
    const maxOwnedLevel = Math.max(
      1,
      ...ownedTiers.filter((t) => t.count > 0).map((t) => t.level),
    );

    const baseId = baseItemName(rawItemName);
    const itemDef =
      itemByFacAndName.get(`${facility}\0${rawItemName}`) ??
      itemByFacAndName.get(`${facility}\0${baseId}`);
    const matchingStep =
      stepOverride ??
      stepQueueByFacItem.get(`${facility}\0${rawItemName}`)?.[0] ??
      stepQueueByFacItem.get(`${facility}\0${baseId}`)?.[0];

    const stream = streamByFacItem.get(`${facility}\0${baseId}`);
    const hasCoinStream = Boolean(stream);
    const coinsPerHour = stream
      ? (stream.ratePerSecond * 3600) / Math.max(1, matchingStep?.facility_count ?? 1)
      : null;

    const requiredEnv = (matchingStep?.environment ??
      itemDef?.environment ??
      null) as ThermalEnv | null;
    const stepReason = matchingStep?.reason ?? 'Allocated by optimizer';
    const machineVersion = hasLevels ? Math.max(1, itemDef?.facility_level || maxOwnedLevel) : 1;

    const operatorTasks = buildOperatorTasksForNode({
      step: matchingStep,
      facility,
      item: itemDef,
      maxAniimoLevel,
      includePersonalityBonus,
      requirements,
    });

    return {
      id: `${clusterId}_fac_${uid}`,
      clusterId,
      kind: 'facility',
      facility,
      category: FACILITY_CATEGORY_BY_NAME.get(facility) ?? 'Materials',
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      optimalX: rect.x,
      optimalY: rect.y,
      optimalW: rect.w,
      optimalH: rect.h,
      placed,
      machineVersion,
      machineVersionRoman: toRomanVersion(machineVersion),
      hasLevels,
      itemId: baseId,
      rawItemName,
      status: 'producing',
      requiredEnvironment: requiredEnv,
      thermalMode: null,
      optimalThermalMode: null,
      turnJobs: [],
      cycleTimeSeconds: matchingStep?.cycle_time ?? itemDef?.production_time ?? null,
      yieldAmount: itemDef?.yield_amount ?? 1,
      materials: (itemDef?.raw_materials ?? []).map((matId, idx) => ({
        itemId: baseItemName(matId),
        quantity: itemDef?.required_amount?.[idx] ?? 1,
      })),
      operatorTasks,
      reason: stepReason,
      profitKind: classifyProfitKind(itemDef, stepReason, hasCoinStream),
      coinsPerHour,
    };
  };

  // 1. Group active thermal assignments into independent cluster blocks (matching layout.ts)
  const envSteps = plan.coin_items.filter((s) => s.environment && s.status === 'producing');
  const units: Array<{ mode: ThermalEnv; unit: EnvUnitSlice }> = [];
  for (const mode of ENVIRONMENT_MODE_ORDER) {
    const rows = envSteps.filter((s) => s.environment === mode);
    if (rows.length > 0) {
      const slices = splitByEnvironmentUnit(
        rows,
        plan.environment_assignments.filter((a) => a.mode === mode),
      );
      for (const u of slices) {
        units.push({ mode, unit: u });
      }
    }
  }

  const blocks = new Map<
    string,
    {
      mode: ThermalEnv;
      unit: EnvUnitSlice;
      parts: Array<{ zone: number; layout: EnvUnitSlice['layout']; rows: EnvUnitSlice['rows'] }>;
    }
  >();
  units.forEach(({ mode, unit }, idx) => {
    const partnerPrefix = unit.partner ? `${unit.building}|${unit.partner.join(',')}|` : '';
    const pairKey = unit.partner
      ? [...blocks.keys()].find(
          (k) =>
            k.startsWith(partnerPrefix) &&
            !blocks.get(k)!.parts.some((p) => p.zone === (unit.zone ?? 0)),
        )
      : undefined;
    const key = pairKey ?? (unit.partner ? `${partnerPrefix}${idx}` : `#${idx}`);
    const block = blocks.get(key) ?? { mode, unit, parts: [] };
    block.parts.push({ zone: unit.zone ?? 0, layout: unit.layout, rows: unit.rows });
    blocks.set(key, block);
  });

  const clusters: SynergyCluster[] = [];
  const placedCountByStepKey = new Map<string, number>();
  let uid = 0;
  let clusterIdx = 0;

  for (const { mode, unit, parts } of blocks.values()) {
    const clusterId = `cluster_${clusterIdx}`;
    const clusterNodes: MapFacilityNode[] = [];
    const emitters: Array<{ building: string; mode: ThermalEnv }> = [];

    const primarySize = ENVIRONMENT_BUILDING_SIZES_MAP[unit.building] ?? 1;
    const primaryMode = (unit.pairModes ? unit.pairModes[0] : mode) as ThermalEnv;
    emitters.push({ building: unit.building, mode: primaryMode });
    clusterNodes.push(
      makeThermalNode(
        clusterId,
        unit.building,
        primaryMode,
        { x: 0, y: 0, w: primarySize, h: primarySize },
        uid++,
      ),
    );

    if (unit.partner) {
      const [partnerBld, px, py] = unit.partner;
      const partnerSize = ENVIRONMENT_BUILDING_SIZES_MAP[partnerBld] ?? 1;
      const partnerMode = (unit.pairModes ? unit.pairModes[1] : mode) as ThermalEnv;
      emitters.push({ building: partnerBld, mode: partnerMode });
      clusterNodes.push(
        makeThermalNode(
          clusterId,
          partnerBld,
          partnerMode,
          { x: px, y: py, w: partnerSize, h: partnerSize },
          uid++,
        ),
      );
    }

    const overlapModes: ThermalEnv[] = [];
    for (const part of parts) {
      if (unit.partner && part.zone === 1) {
        for (const r of part.rows) {
          if (r.environment) {
            const env = r.environment as ThermalEnv;
            if (!overlapModes.includes(env)) overlapModes.push(env);
          }
        }
      }
      const cropQueueByFac = new Map<string, string[]>();
      for (const r of part.rows) {
        if (!r.item_name) continue;
        const list = cropQueueByFac.get(r.facility) ?? [];
        for (let k = 0; k < r.facility_count; k++) {
          list.push(r.item_name);
        }
        cropQueueByFac.set(r.facility, list);
      }

      for (const p of part.layout) {
        const cropName = cropQueueByFac.get(p.facility)?.shift();
        if (!cropName) continue;
        const stepKey = `${p.facility}\0${cropName}`;
        placedCountByStepKey.set(stepKey, (placedCountByStepKey.get(stepKey) ?? 0) + 1);

        clusterNodes.push(
          makeFacilityNode({
            clusterId,
            facility: p.facility,
            rawItemName: cropName,
            placed: true,
            rect: { x: p.x, y: p.y, w: p.size, h: p.size },
            uid: uid++,
          }),
        );
      }
    }

    tidyClusterLayoutInPlace(clusterNodes);

    clusters.push({
      id: clusterId,
      index: clusterIdx,
      emitters,
      overlapModes,
      nodes: clusterNodes,
    });
    clusterIdx++;
  }

  // 2. Collect uncovered thermal facilities AND climate-free plot facilities (e.g. Farmland crops without climate)
  const uncoveredNodes: MapFacilityNode[] = [];
  const climateFreeNodes: MapFacilityNode[] = [];
  for (const step of plan.coin_items) {
    if (step.status !== 'producing' || !step.item_name) continue;
    if (!isClimateInfluencedFacility(step.facility)) continue;

    const baseId = baseItemName(step.item_name);
    const itemDef =
      itemByFacAndName.get(`${step.facility}\0${step.item_name}`) ??
      itemByFacAndName.get(`${step.facility}\0${baseId}`);
    const reqEnv = (step.environment ?? itemDef?.environment ?? null) as ThermalEnv | null;

    if (!reqEnv) {
      if (step.facility_count <= 0) continue;
      const fp = FACILITY_FOOTPRINTS[step.facility] ?? [2, 2];
      for (let i = 0; i < step.facility_count; i++) {
        climateFreeNodes.push(
          makeFacilityNode({
            clusterId: 'climate_free',
            facility: step.facility,
            rawItemName: step.item_name,
            placed: true,
            rect: { x: 0, y: 0, w: fp[0], h: fp[1] },
            uid: uid++,
            stepOverride: step,
          }),
        );
      }
      continue;
    }

    const stepKey = `${step.facility}\0${step.item_name}`;
    const alreadyInClusters = placedCountByStepKey.get(stepKey) ?? 0;
    const remaining = step.facility_count - alreadyInClusters;
    if (remaining <= 0) continue;

    placedCountByStepKey.set(stepKey, alreadyInClusters + remaining);
    const fp = FACILITY_FOOTPRINTS[step.facility] ?? [2, 2];

    for (let i = 0; i < remaining; i++) {
      uncoveredNodes.push(
        makeFacilityNode({
          clusterId: 'uncovered_thermal',
          facility: step.facility,
          rawItemName: step.item_name,
          placed: false,
          rect: { x: 0, y: 0, w: fp[0], h: fp[1] },
          uid: uid++,
          stepOverride: step,
        }),
      );
    }
  }

  packClimateFreeNodes(climateFreeNodes);

  return { clusters, uncoveredNodes, climateFreeNodes };
}

export function hasClimateEligibleItemAtLevel(params: {
  catalog: CatalogAdaptResult;
  facilitiesInput: Record<string, FacilityTierConfig[]>;
  seasonEnabled: boolean;
  atLevel: number;
}): boolean {
  const { catalog, facilitiesInput, seasonEnabled, atLevel } = params;
  const maxFacLevel = new Map<string, number>();
  for (const [facName, tiers] of Object.entries(facilitiesInput)) {
    const activeLevels = tiers.filter((t) => t.count > 0).map((t) => t.level);
    if (activeLevels.length > 0) {
      maxFacLevel.set(facName, Math.max(...activeLevels));
    }
  }

  const allItems: ProductionItem[] = [
    ...catalog.baseItems,
    ...(seasonEnabled ? catalog.seasonItems : []),
  ];
  for (const it of allItems) {
    if (!it.environment) continue;
    if (!isClimateInfluencedFacility(it.facility)) continue;
    const ownedLvl = maxFacLevel.get(it.facility) ?? 0;
    if (ownedLvl >= Math.max(1, it.facility_level || 1)) {
      return true;
    }
  }
  return false;
}

export function hasSynergyMapContent(params: {
  plan: JsProductionPlan;
  catalog: CatalogAdaptResult;
  facilitiesInput: Record<string, FacilityTierConfig[]>;
  seasonEnabled: boolean;
  atLevel: number;
  maxAniimoLevel: number;
  includePersonalityBonus: boolean;
}): boolean {
  const { clusters, uncoveredNodes } = buildInitialSynergyMapState(params);
  return clusters.length > 0 || uncoveredNodes.length > 0;
}

export function evaluateClusterNodes(
  nodes: readonly MapFacilityNode[],
  clusterCount = 1,
): SynergyMapEvaluation {
  const placedNodes = nodes.filter((n) => n.placed);

  // 1. Collect active thermal aura zones (9x9 around each emitter center)
  const zones: ThermalAuraZone[] = [];
  for (const n of placedNodes) {
    if (n.kind !== 'thermal' || !n.thermalMode) continue;
    const cx = n.x + n.w / 2;
    const cy = n.y + n.h / 2;
    zones.push({
      buildingNodeId: n.id,
      clusterId: n.clusterId,
      building: n.facility,
      mode: n.thermalMode,
      rect: {
        x: cx - COVERAGE_RADIUS,
        y: cy - COVERAGE_RADIUS,
        w: COVERAGE_RADIUS * 2,
        h: COVERAGE_RADIUS * 2,
      },
      centerX: cx,
      centerY: cy,
    });
  }

  // 2. Pairwise overlapping aura regions (scoped per cluster)
  const overlaps: ThermalOverlapRegion[] = [];
  for (let i = 0; i < zones.length; i++) {
    for (let j = i + 1; j < zones.length; j++) {
      const za = zones[i];
      const zb = zones[j];
      if (za.clusterId !== zb.clusterId) continue;
      const inter = rectIntersection(za.rect, zb.rect);
      if (!inter) continue;
      const tA = modeTemperature(za.mode);
      const tB = modeTemperature(zb.mode);
      let netMode: ThermalOverlapRegion['netMode'] = 'Conflict';
      let isOppositeCancellation = false;

      if (tA !== null && tB !== null) {
        const clampedSum = Math.max(-2, Math.min(2, tA + tB));
        if (clampedSum === 0) {
          netMode = 'Canceled';
          isOppositeCancellation = true;
        } else {
          netMode = (temperatureMode(clampedSum) as ThermalEnv | null) ?? 'Conflict';
        }
      } else if (za.mode === 'Adequate' && zb.mode === 'Adequate') {
        netMode = 'Adequate';
      } else if (za.mode === 'Adequate') {
        netMode = zb.mode;
      } else if (zb.mode === 'Adequate') {
        netMode = za.mode;
      }

      overlaps.push({
        id: `ov_${za.buildingNodeId}_${zb.buildingNodeId}`,
        rect: inter,
        zoneAId: za.buildingNodeId,
        zoneBId: zb.buildingNodeId,
        buildingA: za.building,
        buildingB: zb.building,
        modeA: za.mode,
        modeB: zb.mode,
        netMode,
        isOppositeCancellation,
      });
    }
  }

  // 3. Evaluate collisions & thermal coverage per node (scoped per cluster)
  const nodesByCluster = new Map<string, MapFacilityNode[]>();
  for (const n of placedNodes) {
    const arr = nodesByCluster.get(n.clusterId) ?? [];
    arr.push(n);
    nodesByCluster.set(n.clusterId, arr);
  }

  const zonesByCluster = new Map<string, ThermalAuraZone[]>();
  for (const z of zones) {
    const owner = nodes.find((n) => n.id === z.buildingNodeId);
    const cid = owner?.clusterId ?? 'cluster_0';
    const arr = zonesByCluster.get(cid) ?? [];
    arr.push(z);
    zonesByCluster.set(cid, arr);
  }

  const nodeEvalById = new Map<string, NodeEvaluation>();
  const conflicts: MapConflict[] = [];
  const coveredCountByBuilding = new Map<string, number>();

  for (const node of nodes) {
    if (!node.placed) {
      nodeEvalById.set(node.id, {
        nodeId: node.id,
        placementStatus: 'unplaced',
        collidingWith: [],
        overlappingThermalIds: [],
        effectiveEnvironment: null,
        effectiveSpeedRatio: computeThermalSpeedRatio(node.requiredEnvironment, 0, false),
        isOverlapSynergy: false,
        isCanceledThermal: false,
        coveredSensitiveCount: 0,
      });
      conflicts.push({
        id: `c_unplaced_${node.id}`,
        kind: 'unplaced',
        nodeId: node.id,
        clusterId: node.clusterId,
        facility: node.facility,
        itemId: node.itemId,
        expectedEnv: node.requiredEnvironment,
      });
      continue;
    }

    const clusterPeers = nodesByCluster.get(node.clusterId) ?? [];
    const collidingWith: string[] = [];
    for (const peer of clusterPeers) {
      if (peer.id === node.id) continue;
      if (rectsOverlap(node, peer)) {
        collidingWith.push(peer.id);
        if (node.id < peer.id) {
          conflicts.push({
            id: `c_col_${node.id}_${peer.id}`,
            kind: 'collision',
            nodeId: node.id,
            clusterId: node.clusterId,
            otherNodeId: peer.id,
            facility: node.facility,
            itemId: node.itemId,
          });
        }
      }
    }

    const clusterZones = zonesByCluster.get(node.clusterId) ?? [];
    const overlappingZones = clusterZones.filter(
      (z) => z.buildingNodeId !== node.id && rectsOverlap(node, z.rect),
    );
    const tempZones = overlappingZones.filter((z) => modeTemperature(z.mode) !== null);
    const hasAdequate = overlappingZones.some((z) => z.mode === 'Adequate');
    const rawTempSum = tempZones.reduce((sum, z) => sum + (modeTemperature(z.mode) ?? 0), 0);
    const clampedTempSum = Math.max(-2, Math.min(2, rawTempSum));
    const isCanceledThermal = tempZones.length >= 2 && clampedTempSum === 0;
    const tempEffective =
      tempZones.length > 0 && !isCanceledThermal
        ? (temperatureMode(clampedTempSum) as ThermalEnv | null)
        : null;
    const actualTempStep = tempZones.length > 0 ? clampedTempSum : 0;

    let effectiveEnvironment: ThermalEnv | null = null;
    if (node.kind === 'facility') {
      if (node.requiredEnvironment === 'Adequate') {
        effectiveEnvironment = hasAdequate ? 'Adequate' : tempEffective;
      } else {
        effectiveEnvironment = tempEffective ?? (hasAdequate ? 'Adequate' : null);
      }
    }

    let placementStatus: NodePlacementStatus = 'neutral_ok';
    let effectiveSpeedRatio = 1.0;
    let isOverlapSynergy = false;

    if (node.kind === 'thermal') {
      placementStatus = collidingWith.length > 0 ? 'collision' : 'neutral_ok';
    } else if (collidingWith.length > 0) {
      placementStatus = 'collision';
      effectiveSpeedRatio = 0;
    } else if (node.requiredEnvironment) {
      if (effectiveEnvironment === node.requiredEnvironment) {
        isOverlapSynergy =
          (node.requiredEnvironment !== 'Adequate' && tempZones.length >= 2) ||
          (node.requiredEnvironment === 'Adequate' && overlappingZones.length >= 2);
        placementStatus = isOverlapSynergy ? 'overlap_synergy' : 'optimal_synergy';
        effectiveSpeedRatio = 1.0;
        for (const z of overlappingZones) {
          coveredCountByBuilding.set(
            z.buildingNodeId,
            (coveredCountByBuilding.get(z.buildingNodeId) ?? 0) + 1,
          );
        }
      } else if (isCanceledThermal) {
        placementStatus = 'thermal_canceled';
        effectiveSpeedRatio = computeThermalSpeedRatio(
          node.requiredEnvironment,
          0,
          hasAdequate,
        );
        conflicts.push({
          id: `c_cancel_${node.id}`,
          kind: 'thermal_canceled',
          nodeId: node.id,
          clusterId: node.clusterId,
          facility: node.facility,
          itemId: node.itemId,
          expectedEnv: node.requiredEnvironment,
          actualEnv: null,
        });
      } else if (effectiveEnvironment === null) {
        placementStatus = 'uncovered';
        effectiveSpeedRatio = computeThermalSpeedRatio(
          node.requiredEnvironment,
          0,
          hasAdequate,
        );
        conflicts.push({
          id: `c_uncov_${node.id}`,
          kind: 'uncovered',
          nodeId: node.id,
          clusterId: node.clusterId,
          facility: node.facility,
          itemId: node.itemId,
          expectedEnv: node.requiredEnvironment,
          actualEnv: null,
        });
      } else {
        placementStatus = 'wrong_climate';
        effectiveSpeedRatio = computeThermalSpeedRatio(
          node.requiredEnvironment,
          actualTempStep,
          hasAdequate,
        );
        conflicts.push({
          id: `c_wrong_${node.id}`,
          kind: 'wrong_climate',
          nodeId: node.id,
          clusterId: node.clusterId,
          facility: node.facility,
          itemId: node.itemId,
          expectedEnv: node.requiredEnvironment,
          actualEnv: effectiveEnvironment,
        });
      }
    }

    nodeEvalById.set(node.id, {
      nodeId: node.id,
      placementStatus,
      collidingWith,
      overlappingThermalIds: overlappingZones.map((z) => z.buildingNodeId),
      effectiveEnvironment,
      effectiveSpeedRatio,
      isOverlapSynergy,
      isCanceledThermal,
      coveredSensitiveCount: 0,
    });
  }

  for (const [bldId, count] of coveredCountByBuilding) {
    const ev = nodeEvalById.get(bldId);
    if (ev) ev.coveredSensitiveCount = count;
  }

  const producingFacilities = nodes.filter((n) => n.kind === 'facility');
  const thermalNodes = nodes.filter((n) => n.kind === 'thermal' && n.thermalMode !== null);

  let properlyPositionedCount = 0;
  let activeSynergiesCount = 0;
  let overlapSynergiesCount = 0;
  let repositioningNeededCount = 0;

  for (const n of nodes) {
    const ev = nodeEvalById.get(n.id);
    if (!ev) continue;
    const isConflictStatus =
      ev.placementStatus === 'collision' ||
      ev.placementStatus === 'out_of_bounds' ||
      ev.placementStatus === 'wrong_climate' ||
      ev.placementStatus === 'thermal_canceled' ||
      ev.placementStatus === 'uncovered' ||
      ev.placementStatus === 'unplaced';

    if (isConflictStatus) {
      repositioningNeededCount++;
    } else {
      properlyPositionedCount++;
    }

    if (ev.placementStatus === 'optimal_synergy' || ev.placementStatus === 'overlap_synergy') {
      activeSynergiesCount++;
    }
    if (ev.placementStatus === 'overlap_synergy') {
      overlapSynergiesCount++;
    }
  }

  const speedSamples = producingFacilities.map(
    (n) => nodeEvalById.get(n.id)?.effectiveSpeedRatio ?? 1,
  );
  const emitterCollisions = thermalNodes.filter((n) => {
    const ev = nodeEvalById.get(n.id);
    return ev?.placementStatus === 'collision';
  }).length;

  const avgFacilityEff =
    speedSamples.length > 0
      ? speedSamples.reduce((sum, r) => sum + r, 0) / speedSamples.length
      : 1;
  const thermalFactor =
    thermalNodes.length > 0
      ? Math.max(0.5, 1 - (emitterCollisions / thermalNodes.length) * 0.25)
      : 1;
  const estimatedEfficiencyPct = Math.round(avgFacilityEff * thermalFactor * 100);

  return {
    zones,
    overlaps,
    nodeEvalById,
    conflicts,
    metrics: {
      totalClusters: clusterCount,
      totalPlaceableNodes: nodes.length,
      producingNodesCount: producingFacilities.length,
      thermalBuildingsCount: thermalNodes.length,
      properlyPositionedCount,
      activeSynergiesCount,
      overlapSynergiesCount,
      conflictsCount: conflicts.length,
      repositioningNeededCount,
      estimatedEfficiencyPct,
    },
  };
}

export function buildFacilityDutyGroups(
  nodes: readonly MapFacilityNode[],
  evaluation: SynergyMapEvaluation,
): DutyGroupSection[] {
  const producing = nodes.filter((n) => n.kind === 'facility' && n.itemId);

  interface GroupAgg {
    key: string;
    clusterId: string;
    group: ThermalGroupKind;
    facility: string;
    machineVersion: number;
    machineVersionRoman: string;
    hasLevels: boolean;
    count: number;
    itemId: string;
    materials: Array<{ itemId: string; quantity: number }>;
    cycleTimeSeconds: number | null;
    requiredEnvironment: ThermalEnv | null;
    effectiveEnvs: Set<ThermalEnv>;
    hasConflict: boolean;
    operatorTasks: OperatorTaskInfo[];
    reason: string;
    profitKind: MapFacilityNode['profitKind'];
    coinsPerHourTotal: number | null;
    nodeIds: string[];
  }

  const map = new Map<string, GroupAgg>();

  for (const node of producing) {
    const group = thermalEnvGroup(node.requiredEnvironment);
    const key = `${node.clusterId}\0${group}\0${node.facility}\0${node.machineVersion}\0${node.itemId}\0${node.requiredEnvironment ?? ''}`;
    const ev = evaluation.nodeEvalById.get(node.id);
    const hasConflict = Boolean(
      ev &&
        (ev.placementStatus === 'collision' ||
          ev.placementStatus === 'out_of_bounds' ||
          ev.placementStatus === 'wrong_climate' ||
          ev.placementStatus === 'thermal_canceled' ||
          ev.placementStatus === 'uncovered' ||
          ev.placementStatus === 'unplaced'),
    );

    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      existing.nodeIds.push(node.id);
      if (ev?.effectiveEnvironment) existing.effectiveEnvs.add(ev.effectiveEnvironment);
      if (hasConflict) existing.hasConflict = true;
      if (node.coinsPerHour !== null) {
        existing.coinsPerHourTotal = (existing.coinsPerHourTotal ?? 0) + node.coinsPerHour;
      }
    } else {
      map.set(key, {
        key,
        clusterId: node.clusterId,
        group,
        facility: node.facility,
        machineVersion: node.machineVersion,
        machineVersionRoman: node.machineVersionRoman,
        hasLevels: node.hasLevels,
        count: 1,
        itemId: node.itemId!,
        materials: node.materials,
        cycleTimeSeconds: node.cycleTimeSeconds,
        requiredEnvironment: node.requiredEnvironment,
        effectiveEnvs: new Set(ev?.effectiveEnvironment ? [ev.effectiveEnvironment] : []),
        hasConflict,
        operatorTasks: node.operatorTasks,
        reason: node.reason,
        profitKind: node.profitKind,
        coinsPerHourTotal: node.coinsPerHour,
        nodeIds: [node.id],
      });
    }
  }

  const groupOrder: ThermalGroupKind[] = ['scorching', 'warm', 'cooling', 'adequate'];
  const sections: DutyGroupSection[] = [];

  for (const grp of groupOrder) {
    const rows: DutyAssignmentRow[] = [];
    for (const agg of map.values()) {
      if (agg.group !== grp) continue;
      rows.push({
        rowKey: agg.key,
        clusterId: agg.clusterId,
        group: agg.group,
        facility: agg.facility,
        machineVersion: agg.machineVersion,
        machineVersionRoman: agg.machineVersionRoman,
        hasLevels: agg.hasLevels,
        count: agg.count,
        itemId: agg.itemId,
        materials: agg.materials,
        cycleTimeSeconds: agg.cycleTimeSeconds,
        requiredEnvironment: agg.requiredEnvironment,
        effectiveEnvironments: [...agg.effectiveEnvs],
        hasConflict: agg.hasConflict,
        operatorTasks: agg.operatorTasks,
        reason: agg.reason,
        rawStepReason: agg.reason,
        profitKind: agg.profitKind,
        coinsPerHourTotal: agg.coinsPerHourTotal,
        nodeIds: agg.nodeIds,
      });
    }

    if (rows.length > 0) {
      rows.sort(
        (a, b) =>
          (b.coinsPerHourTotal ?? -1) - (a.coinsPerHourTotal ?? -1) ||
          b.count - a.count ||
          a.facility.localeCompare(b.facility),
      );
      sections.push({
        group: grp,
        rows,
        totalUnits: rows.reduce((sum, r) => sum + r.count, 0),
      });
    }
  }

  return sections;
}
