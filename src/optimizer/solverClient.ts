// Main-thread client managing the optimization Web Worker, cancellation/generation IDs,
// reactive goal calculation, and ranked improvement candidate generation.

import {
  FACILITIES,
  MAX_HOME_LEVEL,
  SEASON,
  SPECIAL_RECIPES,
  simpleSetup,
} from './facilityConfig';
import { levelUpReady } from './exact';
import { MAX_ANIIMO_LEVEL, canonicalBaseItemName } from './models';
import {
  runTimeToReach,
  type ExactPipelineResult,
  type JsGoalResult,
  type JsPlanInput,
  type JsProductionPlan,
  type PipelineProgressEvent,
  type PreparedOverrides,
  type RankReportItem,
  type RecipeInfo,
} from './preparedInput';
import type {
  WorkerOverridesPayload,
  WorkerResponseMessage,
} from './plannerWorker';

export interface ImprovementCandidate {
  kind: 'Recipes' | 'Aniimo' | 'Modules' | 'Facilities';
  group?: string;
  family?: string;
  level?: number | null;
  label: string;
  input: JsPlanInput;
}

const MODULE_LABELS: Record<string, string> = {
  ecological_module: 'Ecological Module',
  kitchen_module: 'Kitchen Module',
  resource_detector: 'Resource Detector',
  crafting_module: 'Crafting Module',
};

const tierCount = (tiers?: Array<{ count: number; level: number }>) =>
  (tiers ?? []).reduce((sum, t) => sum + (t.count ?? 0), 0);

const tierLevel = (tiers?: Array<{ count: number; level: number }>) =>
  Math.max(0, ...(tiers ?? []).filter((t) => (t.count ?? 0) > 0).map((t) => t.level ?? 1));

export function homeLevelCovering(input: JsPlanInput): number {
  for (let level = 1; level <= MAX_HOME_LEVEL; level++) {
    const allowed = simpleSetup(level);
    const facilitiesFit = FACILITIES.every((f) => {
      const have = input.facilities[f.name];
      if (tierCount(have) === 0) return true;
      const cap = allowed.facilities[f.name];
      return (
        tierCount(have) <= tierCount(cap) &&
        (f.hasLevels === false || tierLevel(have) <= tierLevel(cap))
      );
    });
    const modulesFit = Object.entries(input.modules ?? {}).every(
      ([name, lvl]) => (lvl ?? 0) <= (allowed.modules[name] ?? 0),
    );
    if (facilitiesFit && modulesFit) return level;
  }
  return MAX_HOME_LEVEL;
}

export function rankMeasureOf(
  input: JsPlanInput,
  levelUpUnavailable = false,
): string {
  if (input.level_up && !levelUpUnavailable && !levelUpReady(input.level_up)) {
    return 'level_up';
  }
  return (input.priorities ?? [])[0] || 'coins';
}

function defaultLevelForAbility(ability: string): number {
  return ability === 'Perfumery' ? 3 : MAX_ANIIMO_LEVEL;
}

export function buildImprovementCandidates(params: {
  base: JsPlanInput;
  simpleMode: boolean;
  homeLevel: number;
  skippedRecipes?: string[];
  displayNames?: Record<string, string>;
}): ImprovementCandidate[] {
  const { base, simpleMode, skippedRecipes = [], displayNames = {} } = params;
  const candidates: ImprovementCandidate[] = [];
  const owns = (facName: string) => tierCount(base.facilities[facName]) > 0;
  const exclude = base.exclude ?? [];
  const pretty = (id: string) =>
    displayNames[id] ||
    id
      .split('_')
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
      .join(' ');

  // 1. Locked special recipes & season recipe notes
  const skippedSet = new Set(skippedRecipes);
  const locked = [
    ...SPECIAL_RECIPES.map((r) => ({ ...r, note: false })),
    ...(base.season ? SEASON.recipeNotes.map((r) => ({ name: r.name, facility: undefined as string | undefined, note: true })) : []),
  ];
  for (const recipe of locked) {
    const canonRecipe = canonicalBaseItemName(recipe.name);
    if (!exclude.some((n) => canonicalBaseItemName(n) === canonRecipe) || skippedSet.has(recipe.name)) continue;
    if (recipe.facility && !owns(recipe.facility)) continue;
    candidates.push({
      kind: 'Recipes',
      label: recipe.note ? `Recipe Note: ${pretty(recipe.name)}` : `Unlock ${pretty(recipe.name)}`,
      input: { ...base, exclude: exclude.filter((n) => canonicalBaseItemName(n) !== canonRecipe) },
    });
  }

  for (const name of [...skippedSet].sort((a, b) => pretty(a).localeCompare(pretty(b)))) {
    const canonName = canonicalBaseItemName(name);
    if (!exclude.some((n) => canonicalBaseItemName(n) === canonName)) continue;
    candidates.push({
      kind: 'Recipes',
      label: `Unskip ${pretty(name)}`,
      input: { ...base, exclude: exclude.filter((n) => canonicalBaseItemName(n) !== canonName) },
    });
  }

  const levelsAbove = (from: number, to: number) =>
    Array.from({ length: Math.max(0, to - from) }, (_, i) => from + 1 + i);

  // 2. Aniimo level upgrades
  const ownedAbilities = new Set(
    FACILITIES.filter((f) => f.ability && owns(f.name)).map((f) => f.ability!),
  );
  const setup = base.aniimo ?? 'best';
  const roster = base.roster;
  if (setup.startsWith('roster') && roster) {
    roster.members.forEach((member, i) => {
      const who = member.name?.trim() || `Aniimo #${i + 1}`;
      for (const [ability, level] of Object.entries(member.abilities).filter(([a]) =>
        ownedAbilities.has(a),
      )) {
        for (const next of levelsAbove(level, defaultLevelForAbility(ability))) {
          const trained = {
            ...member,
            count: 1,
            abilities: { ...member.abilities, [ability]: next },
          };
          const members =
            member.count > 1
              ? [
                  ...roster.members.map((m, k) =>
                    k === i ? { ...m, count: m.count - 1 } : m,
                  ),
                  trained,
                ]
              : roster.members.map((m, k) => (k === i ? trained : m));
          const family = `${member.count > 1 ? 'One ' : ''}${who}: ${ability}`;
          candidates.push({
            kind: 'Aniimo',
            group: `roster:${i}:${ability}`,
            family,
            level: next,
            label: `${family} Lv.${next}`,
            input: { ...base, roster: { ...roster, members } },
          });
        }
      }
    });
  } else if (setup.startsWith('best')) {
    for (const ability of [...ownedAbilities].sort()) {
      const level = base.aniimo_levels?.[ability] ?? defaultLevelForAbility(ability);
      for (const next of levelsAbove(level, defaultLevelForAbility(ability))) {
        candidates.push({
          kind: 'Aniimo',
          group: `aniimo:${ability}`,
          family: `${ability} Aniimo`,
          level: next,
          label: `${ability} Aniimo Lv.${next}`,
          input: {
            ...base,
            aniimo_levels: { ...(base.aniimo_levels ?? {}), [ability]: next },
          },
        });
      }
    }
  }

  // 3. Advanced mode: modules, +1 facility, or facility tier upgrade within covering RV level
  if (!simpleMode) {
    const allowed = simpleSetup(homeLevelCovering(base));
    for (const [mod, lvl] of Object.entries(base.modules ?? {})) {
      for (const next of levelsAbove(lvl ?? 0, allowed.modules[mod] ?? 0)) {
        candidates.push({
          kind: 'Modules',
          group: `module:${mod}`,
          family: MODULE_LABELS[mod] || mod,
          level: next,
          label: `${MODULE_LABELS[mod] || mod} Lv.${next}`,
          input: { ...base, modules: { ...(base.modules ?? {}), [mod]: next } },
        });
      }
    }
    for (const f of FACILITIES) {
      const tiers = (base.facilities[f.name] ?? []).filter((t) => t.count > 0);
      const cap = allowed.facilities[f.name];
      const capLevel = f.hasLevels === false ? 1 : tierLevel(cap);
      if (tierCount(tiers) < tierCount(cap)) {
        for (const level of levelsAbove(0, capLevel)) {
          candidates.push({
            kind: 'Facilities',
            group: `another:${f.name}`,
            family: `+1 ${f.name}`,
            level: f.hasLevels === false || capLevel === 1 ? null : level,
            label:
              f.hasLevels === false || capLevel === 1
                ? `+1 ${f.name}`
                : `+1 ${f.name} (Lv.${level})`,
            input: {
              ...base,
              facilities: {
                ...base.facilities,
                [f.name]: [...tiers, { count: 1, level }],
              },
            },
          });
        }
      }
      if (f.hasLevels === false || tiers.length === 0) continue;
      const lowest = tiers.reduce((a, b) => (b.level < a.level ? b : a));
      for (const level of levelsAbove(lowest.level, capLevel)) {
        const raised = tiers
          .map((t) => (t === lowest ? { ...t, count: t.count - 1 } : t))
          .filter((t) => t.count > 0)
          .concat({ count: 1, level });
        candidates.push({
          kind: 'Facilities',
          group: `upgrade:${f.name}`,
          level,
          family: tierCount(tiers) > 1 ? `1 ${f.name} to` : `${f.name} to`,
          label: tierCount(tiers) > 1 ? `1 ${f.name} to Lv.${level}` : `${f.name} to Lv.${level}`,
          input: {
            ...base,
            facilities: { ...base.facilities, [f.name]: raised },
          },
        });
      }
    }
  }

  return candidates;
}

interface PendingRequest {
  resolve: (value: any) => void;
  reject: (err: Error) => void;
  onProgress?: (ev: PipelineProgressEvent) => void;
  onReport?: (report: RankReportItem) => void;
}

let workerInstance: Worker | null = null;
let nextRequestId = 1;
const pending = new Map<number, PendingRequest>();

function getWorker(): Worker {
  if (!workerInstance) {
    workerInstance = new Worker(new URL('./plannerWorker.ts', import.meta.url), {
      type: 'module',
    });
    workerInstance.addEventListener('message', (event: MessageEvent<WorkerResponseMessage>) => {
      const msg = event.data;
      if (!msg || typeof msg.id !== 'number') return;
      const req = pending.get(msg.id);
      if (!req) return;
      if (msg.type === 'progress') {
        req.onProgress?.(msg.progress);
        return;
      }
      if (msg.type === 'rank_report') {
        req.onReport?.(msg.report);
        return;
      }
      pending.delete(msg.id);
      if (msg.type === 'error') {
        req.reject(new Error(msg.error));
      } else if (msg.type === 'result') {
        req.resolve(msg.result);
      }
    });
    workerInstance.addEventListener('error', (err) => {
      const error = new Error(err.message || 'Optimization worker crashed');
      for (const req of pending.values()) {
        req.reject(error);
      }
      pending.clear();
      workerInstance?.terminate();
      workerInstance = null;
    });
  }
  return workerInstance;
}

export function resetSolverWorker(reason = 'Cancelled by newer solve'): void {
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
  }
  for (const req of pending.values()) {
    req.reject(new Error(reason));
  }
  pending.clear();
}

function serializeOverrides(overrides?: PreparedOverrides): WorkerOverridesPayload | undefined {
  if (!overrides) return undefined;
  return {
    baseItems: overrides.baseItems,
    seasonItems: overrides.seasonItems,
    unverifiedList: overrides.unverifiedList,
  };
}

export function solveHomelandPlan(
  input: JsPlanInput,
  overrides?: PreparedOverrides,
  onProgress?: (ev: PipelineProgressEvent) => void,
): Promise<ExactPipelineResult> {
  // Always terminate any stale in-flight solve so HiGHS never blocks a newer edit
  if (pending.size > 0) {
    resetSolverWorker('Superseded by newer plan request');
  }
  const worker = getWorker();
  const id = nextRequestId++;
  return new Promise<ExactPipelineResult>((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress });
    worker.postMessage({
      id,
      type: 'find_plan',
      payload: { input, overrides: serializeOverrides(overrides) },
    });
  });
}

export function rankHomelandImprovements(
  payload: {
    measure: string;
    base: JsPlanInput;
    candidates: JsPlanInput[];
    baseTop?: ExactPipelineResult['firstMeasure'];
  },
  overrides?: PreparedOverrides,
  onReport?: (report: RankReportItem) => void,
): Promise<RankReportItem[]> {
  const worker = getWorker();
  const id = nextRequestId++;
  return new Promise<RankReportItem[]>((resolve, reject) => {
    pending.set(id, { resolve, reject, onReport });
    worker.postMessage({
      id,
      type: 'rank_improvements',
      payload: { ...payload, overrides: serializeOverrides(overrides) },
    });
  });
}

export function computeGoalTimeline(opts: {
  plan: JsProductionPlan;
  target?: number;
  current?: number;
  seconds?: number | null;
}): JsGoalResult {
  return runTimeToReach(opts);
}

export function fetchPlannerRecipes(overrides?: PreparedOverrides): Promise<RecipeInfo[]> {
  const worker = getWorker();
  const id = nextRequestId++;
  return new Promise<RecipeInfo[]>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({
      id,
      type: 'get_all_items',
      payload: { overrides: serializeOverrides(overrides) },
    });
  });
}

// =========================================================================
// Parallel Batch Worker Pool for Multi-Stage Evolution & Machine Planning
// =========================================================================

export interface BatchSolverTask<T = unknown> {
  key: string;
  input: JsPlanInput;
  meta?: T;
}

interface PoolSlot {
  worker: Worker;
  busy: boolean;
  activeBatchId: number | null;
  activeReqId: number | null;
  resolve: ((res: ExactPipelineResult) => void) | null;
  reject: ((err: Error) => void) | null;
}

const DEFAULT_POOL_CONCURRENCY =
  typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
    ? Math.min(6, Math.max(2, navigator.hardwareConcurrency))
    : 4;

const batchPool: PoolSlot[] = [];
let nextBatchId = 1;
let nextPoolReqId = 1;

function createPoolSlot(): PoolSlot {
  const worker = new Worker(new URL('./plannerWorker.ts', import.meta.url), {
    type: 'module',
  });
  const slot: PoolSlot = {
    worker,
    busy: false,
    activeBatchId: null,
    activeReqId: null,
    resolve: null,
    reject: null,
  };

  worker.addEventListener('message', (event: MessageEvent<WorkerResponseMessage>) => {
    const msg = event.data;
    if (!msg || typeof msg.id !== 'number') return;
    if (msg.type === 'progress' || msg.type === 'rank_report') return;
    if (msg.id !== slot.activeReqId) return;

    const resolve = slot.resolve;
    const reject = slot.reject;
    slot.busy = false;
    slot.activeBatchId = null;
    slot.activeReqId = null;
    slot.resolve = null;
    slot.reject = null;

    if (msg.type === 'error') {
      reject?.(new Error(msg.error));
    } else if (msg.type === 'result') {
      resolve?.(msg.result as ExactPipelineResult);
    }
  });

  worker.addEventListener('error', (err) => {
    const reject = slot.reject;
    const idx = batchPool.indexOf(slot);
    if (idx >= 0) batchPool.splice(idx, 1);
    try {
      slot.worker.terminate();
    } catch {
      // ignore
    }
    slot.busy = false;
    slot.activeBatchId = null;
    slot.activeReqId = null;
    slot.resolve = null;
    slot.reject = null;
    reject?.(new Error(err.message || 'Batch optimization worker crashed'));
  });

  return slot;
}

let poolWarmed = false;

/**
 * Spawns idle worker slots ahead of time and triggers HiGHS WASM download +
 * compilation in the background so the first solve completes almost instantly.
 */
export function warmBatchSolverPool(count = 2): void {
  if (poolWarmed || typeof Worker === 'undefined') return;
  poolWarmed = true;
  const target = Math.max(1, Math.min(DEFAULT_POOL_CONCURRENCY, count));
  try {
    while (batchPool.length < target) {
      const slot = createPoolSlot();
      batchPool.push(slot);
      slot.worker.postMessage({ id: 0, type: 'warmup' });
    }
  } catch {
    // Ignore environments where workers cannot spawn eagerly
  }
}

function recycleBatchWorkers(batchId: number, reason: string): void {
  for (let i = batchPool.length - 1; i >= 0; i--) {
    const slot = batchPool[i];
    if (slot.busy && slot.activeBatchId === batchId) {
      const reject = slot.reject;
      batchPool.splice(i, 1);
      try {
        slot.worker.terminate();
      } catch {
        // ignore
      }
      slot.busy = false;
      slot.activeBatchId = null;
      slot.activeReqId = null;
      slot.resolve = null;
      slot.reject = null;
      reject?.(new Error(reason));
    }
  }
}

function runOnPoolSlot(
  slot: PoolSlot,
  batchId: number,
  input: JsPlanInput,
  overridesPayload: WorkerOverridesPayload | undefined,
): Promise<ExactPipelineResult> {
  const reqId = nextPoolReqId++;
  slot.busy = true;
  slot.activeBatchId = batchId;
  slot.activeReqId = reqId;
  return new Promise<ExactPipelineResult>((resolve, reject) => {
    slot.resolve = resolve;
    slot.reject = reject;
    slot.worker.postMessage({
      id: reqId,
      type: 'find_plan',
      payload: { input, overrides: overridesPayload },
    });
  });
}

export async function solveHomelandBatch<T = unknown>(
  tasks: ReadonlyArray<BatchSolverTask<T>>,
  overrides?: PreparedOverrides,
  opts?: {
    onTaskDone?: (info: {
      task: BatchSolverTask<T>;
      result: ExactPipelineResult;
      completed: number;
      total: number;
    }) => void;
    isCancelled?: () => boolean;
    concurrency?: number;
  },
): Promise<Map<string, ExactPipelineResult>> {
  const results = new Map<string, ExactPipelineResult>();
  if (tasks.length === 0 || opts?.isCancelled?.()) return results;

  // Deduplicate by key preserving caller order
  const uniqueTasks: BatchSolverTask<T>[] = [];
  const seen = new Set<string>();
  for (const t of tasks) {
    if (seen.has(t.key)) continue;
    seen.add(t.key);
    uniqueTasks.push(t);
  }

  const total = uniqueTasks.length;
  const maxWorkers = Math.max(
    1,
    Math.min(opts?.concurrency ?? DEFAULT_POOL_CONCURRENCY, total),
  );
  const overridesPayload = serializeOverrides(overrides);
  const batchId = nextBatchId++;

  while (batchPool.length < maxWorkers) {
    batchPool.push(createPoolSlot());
  }

  let cursor = 0;
  let completed = 0;
  let aborted = false;

  const checkCancelled = (): boolean => {
    if (aborted) return true;
    if (opts?.isCancelled?.()) {
      aborted = true;
      recycleBatchWorkers(batchId, 'Cancelled by newer solve');
      return true;
    }
    return false;
  };

  const runWorkerLoop = async (slotIndex: number): Promise<void> => {
    while (!checkCancelled()) {
      const idx = cursor++;
      if (idx >= total) return;
      const task = uniqueTasks[idx];

      // Acquire an idle slot (either the assigned one or another free slot)
      let slot = batchPool[slotIndex];
      if (!slot || slot.busy) {
        slot = batchPool.find((s) => !s.busy) ?? createPoolSlot();
        if (!batchPool.includes(slot)) {
          if (batchPool.length < maxWorkers) batchPool.push(slot);
        }
      }

      let res: ExactPipelineResult;
      try {
        res = await runOnPoolSlot(slot, batchId, task.input, overridesPayload);
      } catch (err) {
        if (checkCancelled()) return;
        throw err;
      }

      if (checkCancelled()) return;
      results.set(task.key, res);
      completed++;
      opts?.onTaskDone?.({ task, result: res, completed, total });
    }
  };

  // Run one worker coroutine per slot up to maxWorkers, plus poll cancellation cleanly
  let cancelTimer: ReturnType<typeof setInterval> | null = null;
  if (opts?.isCancelled) {
    cancelTimer = setInterval(() => {
      checkCancelled();
    }, 80);
  }

  try {
    await Promise.all(
      Array.from({ length: maxWorkers }, (_, idx) => runWorkerLoop(idx)),
    );
  } finally {
    if (cancelTimer !== null) clearInterval(cancelTimer);
  }

  return results;
}
