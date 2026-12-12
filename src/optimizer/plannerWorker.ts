// Web Worker running the Core Engine exact MILP pipeline (via HiGHS WASM), heuristic backup,
// goal ETA solver, and ranked improvement analysis off the main thread.

import { setActiveHighs, type HighsInstance } from './lpSolver';
import {
  getAllRecipesInfo,
  runExactPipeline,
  runRankImprovements,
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

export type WorkerRequestType =
  | 'warmup'
  | 'find_plan'
  | 'rank_improvements'
  | 'time_to_reach'
  | 'get_all_items';

export interface WorkerOverridesPayload {
  baseItems?: PreparedOverrides['baseItems'];
  seasonItems?: PreparedOverrides['seasonItems'];
  unverifiedList?: PreparedOverrides['unverifiedList'];
}

export interface FindPlanPayload {
  input: JsPlanInput;
  overrides?: WorkerOverridesPayload;
}

export interface RankImprovementsPayload {
  measure: string;
  base: JsPlanInput;
  candidates: JsPlanInput[];
  baseTop?: ExactPipelineResult['firstMeasure'];
  overrides?: WorkerOverridesPayload;
}

export interface TimeToReachPayload {
  plan: JsProductionPlan;
  target?: number;
  current?: number;
  seconds?: number | null;
}

export interface GetAllItemsPayload {
  overrides?: WorkerOverridesPayload;
}

export type WorkerRequestMessage =
  | { id: number; type: 'warmup' }
  | { id: number; type: 'find_plan'; payload: FindPlanPayload }
  | { id: number; type: 'rank_improvements'; payload: RankImprovementsPayload }
  | { id: number; type: 'time_to_reach'; payload: TimeToReachPayload }
  | { id: number; type: 'get_all_items'; payload: GetAllItemsPayload };

export type WorkerResponseMessage =
  | { id: number; type: 'progress'; progress: PipelineProgressEvent }
  | { id: number; type: 'rank_report'; report: RankReportItem }
  | { id: number; type: 'result'; result: unknown }
  | { id: number; type: 'error'; error: string };

type HighsFactory = (opts: {
  wasmBinary: ArrayBuffer;
  print?: (line: string) => void;
  printErr?: (line: string) => void;
}) => Promise<HighsInstance>;

let highsFactoryPromise: Promise<HighsFactory> | null = null;
let highsBytesPromise: Promise<ArrayBuffer> | null = null;

async function getHighsFactory(): Promise<HighsFactory> {
  if (!highsFactoryPromise) {
    const url = new URL('/vendor/highs/highs.mjs', self.location.origin).href;
    highsFactoryPromise = import(/* @vite-ignore */ url).then(
      (mod) => (mod.default ?? mod) as HighsFactory,
    );
  }
  return highsFactoryPromise;
}

async function getHighsWasmBytes(): Promise<ArrayBuffer> {
  if (!highsBytesPromise) {
    const url = new URL('/vendor/highs/highs.wasm', self.location.origin).href;
    highsBytesPromise = fetch(url).then((resp) => {
      if (!resp.ok) {
        throw new Error(`Could not load HiGHS solver WASM (${resp.status})`);
      }
      return resp.arrayBuffer();
    });
  }
  return highsBytesPromise;
}

let cachedHighsPromise: Promise<HighsInstance> | null = null;

async function getWarmHighs(): Promise<HighsInstance> {
  if (!cachedHighsPromise) {
    cachedHighsPromise = (async () => {
      const [factory, wasmBytes] = await Promise.all([getHighsFactory(), getHighsWasmBytes()]);
      return factory({
        wasmBinary: wasmBytes,
        print: () => {},
        printErr: (line: string) => {
          if (line && !line.includes('Running HiGHS')) {
            console.warn('[HiGHS]', line);
          }
        },
      });
    })().catch((err) => {
      cachedHighsPromise = null;
      throw err;
    });
  }
  return cachedHighsPromise;
}

function hydrateOverrides(raw?: WorkerOverridesPayload): PreparedOverrides {
  if (!raw) return {};
  return {
    baseItems: raw.baseItems,
    seasonItems: raw.seasonItems,
    unverifiedList: raw.unverifiedList,
  };
}

self.addEventListener('message', async (event: MessageEvent<WorkerRequestMessage>) => {
  const msg = event.data;
  if (!msg || typeof msg.id !== 'number') return;

  try {
    if (msg.type === 'warmup') {
      void getWarmHighs().catch(() => {});
      return;
    }

    if (msg.type === 'find_plan') {
      let highs = await getWarmHighs();
      setActiveHighs(highs);
      let result: ExactPipelineResult;
      try {
        result = runExactPipeline(
          msg.payload.input,
          hydrateOverrides(msg.payload.overrides),
          (progress) => {
            const progressMsg: WorkerResponseMessage = {
              id: msg.id,
              type: 'progress',
              progress,
            };
            self.postMessage(progressMsg);
          },
        );
      } catch {
        // Recover cleanly if HiGHS WASM memory/state aborted
        cachedHighsPromise = null;
        highs = await getWarmHighs();
        setActiveHighs(highs);
        result = runExactPipeline(
          msg.payload.input,
          hydrateOverrides(msg.payload.overrides),
          (progress) => {
            const progressMsg: WorkerResponseMessage = {
              id: msg.id,
              type: 'progress',
              progress,
            };
            self.postMessage(progressMsg);
          },
        );
      }
      const doneMsg: WorkerResponseMessage = { id: msg.id, type: 'result', result };
      self.postMessage(doneMsg);
      return;
    }

    if (msg.type === 'rank_improvements') {
      let highs = await getWarmHighs();
      setActiveHighs(highs);
      let result: RankReportItem[];
      try {
        result = runRankImprovements(
          {
            measure: msg.payload.measure,
            base: msg.payload.base,
            candidates: msg.payload.candidates,
            baseTop: msg.payload.baseTop,
          },
          hydrateOverrides(msg.payload.overrides),
          (report) => {
            const reportMsg: WorkerResponseMessage = {
              id: msg.id,
              type: 'rank_report',
              report,
            };
            self.postMessage(reportMsg);
          },
        );
      } catch {
        cachedHighsPromise = null;
        highs = await getWarmHighs();
        setActiveHighs(highs);
        result = runRankImprovements(
          {
            measure: msg.payload.measure,
            base: msg.payload.base,
            candidates: msg.payload.candidates,
            baseTop: msg.payload.baseTop,
          },
          hydrateOverrides(msg.payload.overrides),
          (report) => {
            const reportMsg: WorkerResponseMessage = {
              id: msg.id,
              type: 'rank_report',
              report,
            };
            self.postMessage(reportMsg);
          },
        );
      }
      const doneMsg: WorkerResponseMessage = { id: msg.id, type: 'result', result };
      self.postMessage(doneMsg);
      return;
    }

    if (msg.type === 'time_to_reach') {
      const result: JsGoalResult = runTimeToReach(msg.payload);
      const doneMsg: WorkerResponseMessage = { id: msg.id, type: 'result', result };
      self.postMessage(doneMsg);
      return;
    }

    if (msg.type === 'get_all_items') {
      const result: RecipeInfo[] = getAllRecipesInfo(hydrateOverrides(msg.payload?.overrides));
      const doneMsg: WorkerResponseMessage = { id: msg.id, type: 'result', result };
      self.postMessage(doneMsg);
      return;
    }
  } catch (err) {
    const errorMsg: WorkerResponseMessage = {
      id: msg.id,
      type: 'error',
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(errorMsg);
  }
});
