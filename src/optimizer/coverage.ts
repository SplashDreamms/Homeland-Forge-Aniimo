// Ported faithfully from core-engine

import { getPairCoverageCsv } from './csvLoader';
import { LpModelBuilder } from './lpSolver';
import {
  COVERAGE_RADIUS,
  COVERAGE_STEP as GRID_STEP,
  ENVIRONMENT_GATED_FACILITIES,
  facilityFootprint,
} from './models';
import { BAKED_SINGLE_COVERAGE } from './singleCoverageBaked';

const EPS = 1e-6;
const OVERHANG_COST = 0.4;
const ALIGN_REWARD = 1.0;

export const ENVIRONMENT_BUILDING_SIZES: ReadonlyArray<[string, number]> = [
  ['Heat Furnace', 1.0],
  ['Cooling Unit', 2.0],
  ['Sunlamp', 1.0],
];

export const DEFAULT_BUILDING_SIZE = 2.0;

export function buildingSize(name: string): number {
  const found = ENVIRONMENT_BUILDING_SIZES.find(([n]) => n === name);
  return found ? found[1] : DEFAULT_BUILDING_SIZE;
}

export interface Placement {
  facility: string;
  x: number;
  y: number;
  size: number;
}

interface Rect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function makeRect(x: number, y: number, w: number): Rect {
  return { x1: x, y1: y, x2: x + w, y2: y + w };
}

function rectArea(r: Rect): number {
  return Math.max(0, r.x2 - r.x1) * Math.max(0, r.y2 - r.y1);
}

function rectMeet(a: Rect, b: Rect): Rect | null {
  const x1 = Math.max(a.x1, b.x1);
  const y1 = Math.max(a.y1, b.y1);
  const x2 = Math.min(a.x2, b.x2);
  const y2 = Math.min(a.y2, b.y2);
  return x2 > x1 + EPS && y2 > y1 + EPS ? { x1, y1, x2, y2 } : null;
}

function rectOverlaps(a: Rect, b: Rect): boolean {
  return a.x1 < b.x2 - EPS && a.x2 > b.x1 + EPS && a.y1 < b.y2 - EPS && a.y2 > b.y1 + EPS;
}

function buildingRect(building: number): Rect {
  return { x1: 0, y1: 0, x2: building, y2: building };
}

function coverageRect(building: number): Rect {
  const c = building / 2.0;
  return {
    x1: c - COVERAGE_RADIUS,
    y1: c - COVERAGE_RADIUS,
    x2: c + COVERAGE_RADIUS,
    y2: c + COVERAGE_RADIUS,
  };
}

export function placementsOverlap(a: Placement, b: Placement): boolean {
  return rectOverlaps(makeRect(a.x, a.y, a.size), makeRect(b.x, b.y, b.size));
}

type HalfSpace =
  | { kind: 'Left'; line: number }
  | { kind: 'Right'; line: number }
  | { kind: 'Bottom'; line: number }
  | { kind: 'Top'; line: number };

function halfAllows(h: HalfSpace, r: Rect): boolean {
  switch (h.kind) {
    case 'Left':
      return r.x2 <= h.line + EPS;
    case 'Right':
      return r.x1 >= h.line - EPS;
    case 'Bottom':
      return r.y2 <= h.line + EPS;
    case 'Top':
      return r.y1 >= h.line - EPS;
  }
}

function offCenter(building: number, positions: Array<[number, number]>, size: number): number {
  if (positions.length === 0) return Infinity;
  const center = building / 2.0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of positions) {
    if (x < minX) minX = x;
    if (x + size > maxX) maxX = x + size;
    if (y < minY) minY = y;
    if (y + size > maxY) maxY = y + size;
  }
  return Math.abs((minX + maxX) / 2.0 - center) + Math.abs((minY + maxY) / 2.0 - center);
}

function bestGridPositions(
  building: number,
  size: number,
  half: HalfSpace | null,
): [Array<[number, number]>, Array<[number, number]>] {
  const buildingBox = buildingRect(building);
  const coverage = coverageRect(building);
  let best: Array<[number, number]> = [];
  let centered: Array<[number, number]> = [];

  const steps = Math.round(size / GRID_STEP);
  for (let oi = 0; oi < steps; oi++) {
    const offset = oi * GRID_STEP;
    for (let oj = 0; oj < steps; oj++) {
      const oy = oj * GRID_STEP;
      const positions: Array<[number, number]> = [];

      const kMin = Math.floor((coverage.x1 - size - offset) / size) - 2;
      const kMax = Math.ceil((coverage.x2 - offset) / size) + 2;
      const mMin = Math.floor((coverage.y1 - size - oy) / size) - 2;
      const mMax = Math.ceil((coverage.y2 - oy) / size) + 2;

      for (let k = kMin; k <= kMax; k++) {
        const px = offset + k * size;
        if (px + size < coverage.x1 - EPS || px > coverage.x2 + EPS) continue;
        for (let m = mMin; m <= mMax; m++) {
          const py = oy + m * size;
          const rect = makeRect(px, py, size);
          if (!rectOverlaps(rect, coverage)) continue;
          if (rectOverlaps(rect, buildingBox)) continue;
          if (half && !halfAllows(half, rect)) continue;
          positions.push([px, py]);
        }
      }

      if (positions.length > best.length) {
        best = [...positions];
        centered = [...positions];
      } else if (
        positions.length === best.length &&
        offCenter(building, positions, size) < offCenter(building, centered, size) - EPS
      ) {
        centered = [...positions];
      }
    }
  }
  return [best, centered];
}

export function candidatePositions(building: number, size: number): Array<[number, number]> {
  const split = building / 2.0;
  const all: Array<[number, number]> = [...bestGridPositions(building, size, null)[0]];
  const add = (positions: Array<[number, number]>) => {
    for (const [px, py] of positions) {
      if (!all.some(([ax, ay]) => Math.abs(ax - px) < 1e-9 && Math.abs(ay - py) < 1e-9)) {
        all.push([px, py]);
      }
    }
  };
  const halves: HalfSpace[] = [
    { kind: 'Left', line: split },
    { kind: 'Right', line: split },
    { kind: 'Bottom', line: split },
    { kind: 'Top', line: split },
  ];
  for (const h of halves) {
    add(bestGridPositions(building, size, h)[0]);
  }
  return all;
}

export function candidatePlacements(building: number, facility: string, size: number): Placement[] {
  return candidatePositions(building, size).map(([x, y]) => ({
    facility,
    x,
    y,
    size,
  }));
}

function addCellConflictConstraints(
  problem: LpModelBuilder,
  vars: Array<{ placement: Placement; varIdx: number }>,
  capacity: number,
): void {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const { placement } of vars) {
    minX = Math.min(minX, placement.x);
    maxX = Math.max(maxX, placement.x + placement.size);
    minY = Math.min(minY, placement.y);
    maxY = Math.max(maxY, placement.y + placement.size);
  }
  if (!Number.isFinite(minX)) return;
  const cols = Math.round((maxX - minX) / GRID_STEP);
  const rows = Math.round((maxY - minY) / GRID_STEP);
  for (let cx = 0; cx < cols; cx++) {
    const cx1 = minX + cx * GRID_STEP;
    const cx2 = cx1 + GRID_STEP;
    for (let cy = 0; cy < rows; cy++) {
      const cy1 = minY + cy * GRID_STEP;
      const cy2 = cy1 + GRID_STEP;
      const terms: Array<[number, number]> = [];
      for (const { placement, varIdx } of vars) {
        if (
          placement.x < cx2 - EPS &&
          placement.x + placement.size > cx1 + EPS &&
          placement.y < cy2 - EPS &&
          placement.y + placement.size > cy1 + EPS
        ) {
          terms.push([varIdx, 1.0]);
        }
      }
      if (terms.length >= 2) {
        problem.addConstraint(terms, '<=', capacity);
      }
    }
  }
}

function packingIsSound(
  vars: Array<{ placement: Placement; varIdx: number }>,
  values: number[],
): boolean {
  for (const { varIdx } of vars) {
    const val = values[varIdx] ?? 0;
    if (val >= 1e-6 && val <= 1 - 1e-6) return false;
  }
  const taken: Placement[] = [];
  for (const { placement, varIdx } of vars) {
    if ((values[varIdx] ?? 0) > 0.5) taken.push(placement);
  }
  for (let i = 0; i < taken.length; i++) {
    for (let j = i + 1; j < taken.length; j++) {
      if (placementsOverlap(taken[i], taken[j])) return false;
    }
  }
  return true;
}

export interface PackingSolution {
  covered: Array<[string, number]>;
  placements: Array<[Placement, number]>;
}

export function solvePacking(
  building: number,
  weightedTypes: Array<[string, number]>,
  buildingCount: number,
): PackingSolution | null {
  if (buildingCount === 0 || weightedTypes.length === 0) return null;
  const problem = new LpModelBuilder('Maximize');
  const vars: Array<{ placement: Placement; varIdx: number }> = [];
  for (const [facility, weight] of weightedTypes) {
    if (weight <= 0) continue;
    const size = facilityFootprint(facility);
    if (size === undefined) continue;
    for (const placement of candidatePlacements(building, facility, size)) {
      const varIdx = problem.addIntegerVar(weight, 0, buildingCount);
      vars.push({ placement, varIdx });
    }
  }
  if (vars.length === 0) return null;
  addCellConflictConstraints(problem, vars, buildingCount);
  const sol = problem.solve({ mip_rel_gap: 0, time_limit: 5 });
  if (!sol) return null;

  const covered: Array<[string, number]> = [];
  const placements: Array<[Placement, number]> = [];
  for (const { placement, varIdx } of vars) {
    const count = Math.round(sol.values[varIdx] ?? 0);
    if (count <= 0) continue;
    const found = covered.find(([name]) => name === placement.facility);
    if (found) found[1] += count;
    else covered.push([placement.facility, count]);
    placements.push([placement, count]);
  }
  return { covered, placements };
}

function solveOneBuildingLayout(
  building: number,
  weightedTypes: Array<[string, number]>,
  remainingOwned: Map<string, number>,
): [Placement[], number] {
  const problem = new LpModelBuilder('Maximize');
  const vars: Array<{ placement: Placement; varIdx: number }> = [];
  for (const [facility, weight] of weightedTypes) {
    if (weight <= 0 || (remainingOwned.get(facility) ?? 0) === 0) continue;
    const size = facilityFootprint(facility);
    if (size === undefined) continue;
    for (const placement of candidatePlacements(building, facility, size)) {
      const varIdx = problem.addBinaryVar(weight);
      vars.push({ placement, varIdx });
    }
  }
  if (vars.length === 0) return [[], 0];
  addCellConflictConstraints(problem, vars, 1);

  const facilityTypes = Array.from(new Set(weightedTypes.map(([f]) => f)));
  for (const f of facilityTypes) {
    const ownedCount = remainingOwned.get(f) ?? 0;
    const terms: Array<[number, number]> = vars
      .filter((v) => v.placement.facility === f)
      .map((v) => [v.varIdx, 1.0]);
    if (terms.length > 0) {
      problem.addConstraint(terms, '<=', ownedCount);
    }
  }

  const sol = problem.solve({ mip_rel_gap: 0, time_limit: 0.5 });
  if (!sol) return [[], 0];
  const isIntegral = vars.every(({ varIdx }) => {
    const x = sol.values[varIdx] ?? 0;
    return !(x >= 1e-6 && x <= 1 - 1e-6);
  });
  if (!isIntegral) return [[], 0];
  const layout = vars
    .filter(({ varIdx }) => (sol.values[varIdx] ?? 0) > 0.5)
    .map(({ placement }) => placement);
  return [layout, sol.objective];
}

export function solveBuildingPacking(
  building: string,
  modes: readonly string[],
  weighted: Array<[string, string, number]>,
  owned: number,
  facilityOwned: Array<[string, number]>,
): {
  modeCounts: Map<string, number>; // key: `${building}|${mode}`
  placements: Map<string, Array<[Placement, number]>>;
  layouts: Map<string, Placement[][]>;
} {
  const modeCounts = new Map<string, number>();
  const resultPlacements = new Map<string, Array<[Placement, number]>>();
  const layouts = new Map<string, Placement[][]>();

  if (owned === 0 || weighted.length === 0) {
    return { modeCounts, placements: resultPlacements, layouts };
  }

  const byMode = new Map<string, Array<[string, number]>>();
  for (const [f, mode, weight] of weighted) {
    const list = byMode.get(mode) ?? [];
    list.push([f, weight]);
    byMode.set(mode, list);
  }
  const activeModes = modes.filter((m) => byMode.has(m));
  if (activeModes.length === 0) {
    return { modeCounts, placements: resultPlacements, layouts };
  }

  const remainingOwned = new Map<string, number>(facilityOwned);
  const bSize = buildingSize(building);

  for (let u = 0; u < owned; u++) {
    let best: { mode: string; layout: Placement[]; value: number } | null = null;
    for (const mode of activeModes) {
      const entries = byMode.get(mode)!;
      const [layout, value] = solveOneBuildingLayout(bSize, entries, remainingOwned);
      if (value > EPS && (!best || value > best.value)) {
        best = { mode, layout, value };
      }
    }
    if (!best) break;
    for (const p of best.layout) {
      const cur = remainingOwned.get(p.facility) ?? 0;
      remainingOwned.set(p.facility, Math.max(0, cur - 1));
    }
    const key = `${building}|${best.mode}`;
    modeCounts.set(key, (modeCounts.get(key) ?? 0) + 1);
    const list = layouts.get(best.mode) ?? [];
    list.push(best.layout);
    layouts.set(best.mode, list);
  }

  for (const [mode, modeLayouts] of layouts) {
    const agg: Array<[Placement, number]> = [];
    for (const layout of modeLayouts) {
      for (const p of layout) {
        const hit = agg.find(
          ([q]) =>
            q.facility === p.facility &&
            Math.abs(q.x - p.x) < 1e-9 &&
            Math.abs(q.y - p.y) < 1e-9 &&
            Math.abs(q.size - p.size) < 1e-9,
        );
        if (hit) hit[1] += 1;
        else agg.push([{ ...p }, 1]);
      }
    }
    resultPlacements.set(mode, agg);
  }

  return { modeCounts, placements: resultPlacements, layouts };
}

export interface CoverageOption {
  counts: number[];
  layout: Placement[];
}

function distanceToBuilding(building: number, p: Placement): number {
  const center = building / 2.0;
  return Math.hypot(p.x + p.size / 2.0 - center, p.y + p.size / 2.0 - center);
}

function compactLayout(building: number, layoutInput: Placement[], types: readonly string[]): Placement[] {
  const layout = layoutInput.map((p) => ({ ...p }));
  const candidates: Placement[] = [];
  for (const f of types) {
    const size = facilityFootprint(f);
    if (size === undefined) continue;
    candidates.push(...candidatePlacements(building, f, size));
    for (const [x, y] of bestGridPositions(building, size, null)[1]) {
      candidates.push({ facility: f, x, y, size });
    }
  }
  candidates.sort((a, b) => distanceToBuilding(building, a) - distanceToBuilding(building, b));

  while (true) {
    layout.sort((a, b) => distanceToBuilding(building, b) - distanceToBuilding(building, a));
    let moved = false;
    for (let i = 0; i < layout.length; i++) {
      const current = distanceToBuilding(building, layout[i]);
      const spot = candidates.find(
        (c) =>
          c.facility === layout[i].facility &&
          distanceToBuilding(building, c) < current - EPS &&
          layout.every((other, j) => j === i || !placementsOverlap(c, other)),
      );
      if (spot) {
        layout[i] = { ...spot };
        moved = true;
        break;
      }
    }
    if (!moved) return layout;
  }
}

function mostWithMinimums(
  building: number,
  types: readonly string[],
  minimums: number[],
  target: number,
): CoverageOption | null {
  const problem = new LpModelBuilder('Maximize');
  const vars: Array<{ placement: Placement; varIdx: number }> = [];
  const typeOf: number[] = [];

  for (let t = 0; t < types.length; t++) {
    const f = types[t];
    const size = facilityFootprint(f);
    if (size === undefined) return null;
    const weight = t === target ? 1.0 : 1e-3;
    for (const placement of candidatePlacements(building, f, size)) {
      vars.push({ placement, varIdx: problem.addBinaryVar(weight) });
      typeOf.push(t);
    }
  }
  addCellConflictConstraints(problem, vars, 1);
  for (let t = 0; t < minimums.length; t++) {
    const minimum = minimums[t];
    if (t === target || minimum === 0) continue;
    const terms: Array<[number, number]> = [];
    for (let i = 0; i < vars.length; i++) {
      if (typeOf[i] === t) terms.push([vars[i].varIdx, 1.0]);
    }
    problem.addConstraint(terms, '>=', minimum);
  }

  const sol = problem.solve({ mip_rel_gap: 0, time_limit: 5 });
  if (!sol) return null;
  for (const { varIdx } of vars) {
    const v = sol.values[varIdx] ?? 0;
    if (v >= 1e-6 && v <= 1 - 1e-6) return null;
  }
  const chosen: number[] = [];
  const counts = new Array<number>(types.length).fill(0);
  for (let i = 0; i < vars.length; i++) {
    if ((sol.values[vars[i].varIdx] ?? 0) > 0.5) {
      chosen.push(i);
      counts[typeOf[i]] += 1;
    }
  }
  for (let t = 0; t < minimums.length; t++) {
    if (t !== target && counts[t] < minimums[t]) return null;
  }
  const layout = compactLayout(
    building,
    chosen.map((i) => vars[i].placement),
    types,
  );
  return { counts, layout };
}

function walkMinimums(
  building: number,
  types: readonly string[],
  minimums: number[],
  position: number,
  found: CoverageOption[],
): boolean {
  const last = types.length - 1;
  if (position === last) {
    const option = mostWithMinimums(building, types, minimums, last);
    if (option) {
      found.push(option);
      return true;
    }
    return false;
  }
  let minimum = 0;
  while (true) {
    minimums[position] = minimum;
    if (!walkMinimums(building, types, minimums, position + 1, found)) {
      break;
    }
    minimum += 1;
  }
  minimums[position] = 0;
  return minimum > 0;
}

const OPTION_CACHE = new Map<string, CoverageOption[]>();

export function singleBuildingOptions(building: number, types: readonly string[]): CoverageOption[] {
  const key = `${building}:${types.join('|')}`;
  const hit = OPTION_CACHE.get(key);
  if (hit) return hit;

  const fpKey = `${building}:${types.map((t) => facilityFootprint(t) ?? 0).join(',')}`;
  const baked = BAKED_SINGLE_COVERAGE[fpKey];
  if (baked) {
    const resolved: CoverageOption[] = baked.map((opt) => ({
      counts: [...opt.counts],
      layout: opt.layout
        .filter(([idx]) => idx >= 0 && idx < types.length)
        .map(([idx, x, y, size]) => ({
          facility: types[idx],
          x,
          y,
          size,
        })),
    }));
    OPTION_CACHE.set(key, resolved);
    return resolved;
  }

  const found: CoverageOption[] = [];
  if (types.length > 0) {
    const minimums = new Array<number>(types.length).fill(0);
    walkMinimums(building, types, minimums, 0, found);
  }
  const undominated = found.filter(
    (a) =>
      !found.some(
        (b) =>
          !arraysEqual(b.counts, a.counts) &&
          b.counts.every((v, idx) => v >= a.counts[idx]),
      ),
  );
  const unique: CoverageOption[] = [];
  for (const opt of undominated) {
    if (!unique.some((u) => arraysEqual(u.counts, opt.counts))) {
      unique.push(opt);
    }
  }
  OPTION_CACHE.set(key, unique);
  return unique;
}

function arraysEqual(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export function pinwheelLayout(
  building: number,
  counts: Array<[string, number]>,
): Placement[] | null {
  const buildingBox = buildingRect(building);
  const coverage = coverageRect(building);
  const center = building / 2.0;
  const wanted: Array<[string, number, number]> = [];
  for (const [f, n] of counts) {
    if (n <= 0) continue;
    const size = facilityFootprint(f);
    if (size === undefined) return null;
    wanted.push([f, size, n]);
  }
  wanted.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  const placed: Placement[] = [];
  const edges = [buildingBox.x1, buildingBox.x2];
  for (const [facility, size, count] of wanted) {
    const lo = Math.floor(coverage.x1 - size);
    const hi = Math.ceil(coverage.x2);
    const spots: Array<{ key: [number, number, number, number]; p: Placement }> = [];
    for (let x = lo; x <= hi; x++) {
      for (let y = lo; y <= hi; y++) {
        const rect = makeRect(x, y, size);
        if (!rectOverlaps(rect, coverage) || rectOverlaps(rect, buildingBox)) continue;
        const dx = x + size / 2.0 - center;
        const dy = y + size / 2.0 - center;
        const gapX = Math.max(0, buildingBox.x1 - rect.x2, rect.x1 - buildingBox.x2);
        const gapY = Math.max(0, buildingBox.y1 - rect.y2, rect.y1 - buildingBox.y2);
        const aligned =
          (edges.includes(rect.x1) || edges.includes(rect.x2)) &&
          (edges.includes(rect.y1) || edges.includes(rect.y2));
        const angle = ((Math.atan2(dx, dy) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        spots.push({
          key: [Math.hypot(gapX, gapY), aligned ? 0.0 : 1.0, Math.hypot(dx, dy), angle],
          p: { facility, x, y, size },
        });
      }
    }
    spots.sort((a, b) => {
      const k0 = Math.round(a.key[0] * 1e6) - Math.round(b.key[0] * 1e6);
      if (k0 !== 0) return k0;
      const k1 = a.key[1] - b.key[1];
      if (k1 !== 0) return k1;
      const k2 = Math.round(a.key[2] * 1e6) - Math.round(b.key[2] * 1e6);
      if (k2 !== 0) return k2;
      return a.key[3] - b.key[3];
    });
    let left = count;
    for (const s of spots) {
      if (left === 0) break;
      if (placed.every((p) => !placementsOverlap(s.p, p))) {
        placed.push(s.p);
        left -= 1;
      }
    }
    if (left > 0) return null;
  }
  return placed;
}

export function gridLayout(building: number, counts: Array<[string, number]>): Placement[] | null {
  const buildingBox = buildingRect(building);
  const coverage = coverageRect(building);
  const center = building / 2.0;
  const wanted: Array<[string, number, number]> = [];
  for (const [f, n] of counts) {
    if (n <= 0) continue;
    const size = facilityFootprint(f);
    if (size === undefined) return null;
    wanted.push([f, size, n]);
  }
  wanted.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  const placed: Placement[] = [];
  for (const [facility, size, count] of wanted) {
    let best: { total: number; cells: Placement[] } | null = null;
    const steps = Math.round(size);
    for (let ox = 0; ox < steps; ox++) {
      for (let oy = 0; oy < steps; oy++) {
        const cells: Array<{ dist: number; angle: number; p: Placement }> = [];
        const first = (off: number, lo: number) => off + Math.floor((lo - size - off) / size) * size;
        for (let x = first(ox, coverage.x1); x <= coverage.x2; x += size) {
          for (let y = first(oy, coverage.y1); y <= coverage.y2; y += size) {
            const rect = makeRect(x, y, size);
            const cell: Placement = { facility, x, y, size };
            if (
              rectOverlaps(rect, coverage) &&
              !rectOverlaps(rect, buildingBox) &&
              placed.every((p) => !placementsOverlap(cell, p))
            ) {
              const dx = x + size / 2.0 - center;
              const dy = y + size / 2.0 - center;
              const angle = ((Math.atan2(dx, dy) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
              cells.push({ dist: Math.hypot(dx, dy), angle, p: cell });
            }
          }
        }
        if (cells.length < count) continue;
        cells.sort((a, b) => {
          const d = Math.round(a.dist * 1e6) - Math.round(b.dist * 1e6);
          return d !== 0 ? d : a.angle - b.angle;
        });
        const picked = cells.slice(0, count);
        const total = picked.reduce((s, c) => s + c.dist, 0);
        if (!best || total < best.total - 1e-9) {
          best = { total, cells: picked.map((c) => c.p) };
        }
      }
    }
    if (!best) return null;
    placed.push(...best.cells);
  }
  return placed;
}

const ALIGNMENTS: ReadonlyArray<[number, number]> = [
  [0.0, 0.0],
  [0.5, 0.5],
  [0.0, 0.5],
  [0.5, 0.0],
  [0.25, 0.25],
  [0.75, 0.75],
  [0.25, 0.75],
  [0.75, 0.25],
  [0.0, 0.25],
  [0.25, 0.0],
  [0.0, 0.75],
  [0.75, 0.0],
  [0.5, 0.25],
  [0.25, 0.5],
  [0.5, 0.75],
  [0.75, 0.5],
];

function nearestLayoutAt(
  building: number,
  counts: Array<[string, number]>,
  [ox, oy]: [number, number],
): [number, Placement[]] | null {
  const buildingBox = buildingRect(building);
  const coverage = coverageRect(building);
  const center = building / 2.0;
  const problem = new LpModelBuilder('Minimize');
  const vars: Array<{ placement: Placement; varIdx: number }> = [];

  for (const [facility, count] of counts) {
    if (count <= 0) continue;
    const size = facilityFootprint(facility);
    if (size === undefined) return null;
    const lo = Math.floor(coverage.x1 - size);
    const hi = Math.ceil(coverage.x2);
    const ofType: Array<[number, number]> = [];
    for (let xi = lo; xi <= hi; xi++) {
      for (let yi = lo; yi <= hi; yi++) {
        const x = xi + ox;
        const y = yi + oy;
        const rect = makeRect(x, y, size);
        if (!rectOverlaps(rect, coverage) || rectOverlaps(rect, buildingBox)) continue;
        const dist = Math.hypot(x + size / 2.0 - center, y + size / 2.0 - center);
        const v = problem.addBinaryVar(dist);
        ofType.push([v, 1.0]);
        vars.push({ placement: { facility, x, y, size }, varIdx: v });
      }
    }
    if (ofType.length === 0) return null;
    problem.addConstraint(ofType, '=', count);
  }

  for (let i = 0; i < vars.length; i++) {
    const a = vars[i].placement;
    const va = vars[i].varIdx;
    for (let j = i + 1; j < vars.length; j++) {
      const b = vars[j].placement;
      const vb = vars[j].varIdx;
      const side =
        Math.abs(a.size - b.size) < EPS &&
        ((Math.abs(Math.abs(a.x - b.x) - a.size) < EPS && Math.abs(a.y - b.y) < EPS) ||
          (Math.abs(Math.abs(a.y - b.y) - a.size) < EPS && Math.abs(a.x - b.x) < EPS));
      if (side) {
        const both = problem.addVar(-ALIGN_REWARD, 0, 1, 'Continuous');
        problem.addConstraint([[both, 1.0], [va, -1.0]], '<=', 0);
        problem.addConstraint([[both, 1.0], [vb, -1.0]], '<=', 0);
      }
    }
  }

  addCellConflictConstraints(problem, vars, 1);
  const sol = problem.solve({ mip_rel_gap: 0.02, time_limit: 0.12 });
  if (!sol || !packingIsSound(vars, sol.values)) return null;
  const chosen = vars
    .filter(({ varIdx }) => (sol.values[varIdx] ?? 0) > 0.5)
    .map(({ placement }) => placement);
  const wanted = counts.reduce((s, [, n]) => s + n, 0);
  return chosen.length === wanted ? [sol.objective, chosen] : null;
}

export function nearestLayout(building: number, counts: Array<[string, number]>): Placement[] | null {
  for (const offset of ALIGNMENTS.slice(0, 4)) {
    const hit = nearestLayoutAt(building, counts, offset);
    if (hit) return hit[1];
  }
  return null;
}

function fallbackLayout(building: number, counts: Array<[string, number]>): Placement[] | null {
  const center = building / 2.0;
  const spread = (layout: Placement[]) =>
    layout.reduce((s, p) => s + Math.hypot(p.x + p.size / 2.0 - center, p.y + p.size / 2.0 - center), 0);
  const opts = [pinwheelLayout(building, counts), gridLayout(building, counts)].filter(
    (x): x is Placement[] => x !== null,
  );
  if (opts.length === 0) return null;
  opts.sort((a, b) => spread(a) - spread(b));
  return opts[0];
}

const TIDY_CACHE = new Map<string, Placement[] | null>();

export function tidyLayout(building: number, countsInput: Array<[string, number]>): Placement[] | null {
  const counts = countsInput.filter(([, n]) => n > 0);
  const key = `${building}:${counts.map(([f, n]) => `${f}=${n}`).join('|')}`;
  if (TIDY_CACHE.has(key)) return TIDY_CACHE.get(key) ?? null;
  const layout = nearestLayout(building, counts) ?? fallbackLayout(building, counts);
  TIDY_CACHE.set(key, layout);
  return layout;
}

export function modeTemperature(mode: string): number | null {
  switch (mode) {
    case 'Freeze':
      return -2;
    case 'Cool':
      return -1;
    case 'Warm':
      return 1;
    case 'Scorching':
      return 2;
    default:
      return null;
  }
}

export function temperatureMode(temperature: number): string | null {
  const clamped = Math.max(-2, Math.min(2, temperature));
  switch (clamped) {
    case -2:
      return 'Freeze';
    case -1:
      return 'Cool';
    case 1:
      return 'Warm';
    case 2:
      return 'Scorching';
    default:
      return null;
  }
}

export enum Zone {
  First = 0,
  Both = 1,
  Second = 2,
}

export interface Offset {
  dx: number;
  dy: number;
}

export interface PairSizes {
  first: number;
  second: number;
}

export function pairSizesOf(first: string, second: string): PairSizes {
  return { first: buildingSize(first), second: buildingSize(second) };
}

function pairCoverage(sizes: PairSizes, offset: Offset): [Rect, Rect] {
  const a = coverageRect(sizes.first);
  const raw = coverageRect(sizes.second);
  const b: Rect = {
    x1: raw.x1 + offset.dx,
    y1: raw.y1 + offset.dy,
    x2: raw.x2 + offset.dx,
    y2: raw.y2 + offset.dy,
  };
  return [a, b];
}

function pairCandidates(
  sizes: PairSizes,
  facility: string,
  size: number,
  offset: Offset,
): Array<[Placement, Zone]> {
  const [a, b] = pairCoverage(sizes, offset);
  const buildings = [
    buildingRect(sizes.first),
    { x1: offset.dx, y1: offset.dy, x2: offset.dx + sizes.second, y2: offset.dy + sizes.second },
  ];
  const out: Array<[Placement, Zone]> = [];
  for (let x = Math.ceil(a.x1 - size); x <= b.x2; x += 1) {
    for (let y = Math.ceil(a.y1 - size); y <= b.y2; y += 1) {
      const rect = makeRect(x, y, size);
      const ovA = rectOverlaps(rect, a);
      const ovB = rectOverlaps(rect, b);
      let zone: Zone | null = null;
      if (ovA && ovB) zone = Zone.Both;
      else if (ovA) zone = Zone.First;
      else if (ovB) zone = Zone.Second;
      if (zone !== null && !buildings.some((bld) => rectOverlaps(rect, bld))) {
        out.push([{ facility, x, y, size }, zone]);
      }
    }
  }
  return out;
}

export interface PairOption {
  offset: Offset;
  counts: [number[], number[], number[]];
}

function outsideCoverage(plot: Rect, a: Rect, b: Rect): number {
  const meetA = rectMeet(plot, a);
  const meetB = rectMeet(plot, b);
  const shared = rectMeet(a, b);
  const meetShared = shared ? rectMeet(plot, shared) : null;
  const inside =
    (meetA ? rectArea(meetA) : 0) +
    (meetB ? rectArea(meetB) : 0) -
    (meetShared ? rectArea(meetShared) : 0);
  return Math.max(0, rectArea(plot) - inside);
}

export function pairLayoutFor(
  sizes: PairSizes,
  types: readonly string[],
  offset: Offset,
  counts: [number[], number[], number[]],
): [Placement[], Placement[], Placement[]] | null {
  const problem = new LpModelBuilder('Maximize');
  const vars: Array<{ placement: Placement; varIdx: number }> = [];
  const tagged: Array<[number, Zone]> = [];
  for (let t = 0; t < types.length; t++) {
    const f = types[t];
    const size = facilityFootprint(f);
    if (size === undefined) return null;
    for (const [placement, zone] of pairCandidates(sizes, f, size, offset)) {
      vars.push({ placement, varIdx: problem.addBinaryVar(0) });
      tagged.push([t, zone]);
    }
  }
  if (vars.length === 0) {
    return counts.every((z) => z.every((n) => n === 0)) ? [[], [], []] : null;
  }
  addCellConflictConstraints(problem, vars, 1);
  for (const zone of [Zone.First, Zone.Both, Zone.Second]) {
    for (let t = 0; t < types.length; t++) {
      const terms: Array<[number, number]> = [];
      for (let i = 0; i < vars.length; i++) {
        if (tagged[i][0] === t && tagged[i][1] === zone) {
          terms.push([vars[i].varIdx, 1.0]);
        }
      }
      if (terms.length === 0) {
        if (counts[zone][t] > 0) return null;
        continue;
      }
      problem.addConstraint(terms, '=', counts[zone][t]);
    }
  }
  const sol = problem.solve({ mip_rel_gap: 0, time_limit: 5 });
  if (!sol || !packingIsSound(vars, sol.values)) return null;
  const layouts: [Placement[], Placement[], Placement[]] = [[], [], []];
  for (let i = 0; i < vars.length; i++) {
    if ((sol.values[vars[i].varIdx] ?? 0) > 0.5) {
      layouts[tagged[i][1]].push(vars[i].placement);
    }
  }
  for (let z = 0; z < 3; z++) {
    const wanted = counts[z].reduce((s, n) => s + n, 0);
    if (layouts[z].length !== wanted) return null;
  }
  return layouts;
}

export function tidyPairLayout(
  sizes: PairSizes,
  types: readonly string[],
  offset: Offset,
  counts: [number[], number[], number[]],
): [Placement[], Placement[], Placement[]] | null {
  const [a, b] = pairCoverage(sizes, offset);
  const first = sizes.first / 2.0;
  const second = sizes.second / 2.0;
  const anchors: [number, number][] = [
    [first, first],
    [(first + second + offset.dx) / 2.0, (first + second + offset.dy) / 2.0],
    [second + offset.dx, second + offset.dy],
  ];
  const problem = new LpModelBuilder('Minimize');
  const vars: Array<{ placement: Placement; varIdx: number }> = [];
  const tagged: Array<[number, Zone]> = [];

  for (let t = 0; t < types.length; t++) {
    const f = types[t];
    const size = facilityFootprint(f);
    if (size === undefined) return null;
    for (const [placement, zone] of pairCandidates(sizes, f, size, offset)) {
      const [ax, ay] = anchors[zone];
      const ox = placement.x + size / 2.0 - ax;
      const oy = placement.y + size / 2.0 - ay;
      const rect = makeRect(placement.x, placement.y, placement.size);
      const cost = Math.hypot(ox, oy) + OVERHANG_COST * outsideCoverage(rect, a, b);
      vars.push({ placement, varIdx: problem.addBinaryVar(cost) });
      tagged.push([t, zone]);
    }
  }
  if (vars.length === 0) {
    return counts.every((z) => z.every((n) => n === 0)) ? [[], [], []] : null;
  }
  for (let i = 0; i < vars.length; i++) {
    const va = vars[i].varIdx;
    const pA = vars[i].placement;
    for (let j = i + 1; j < vars.length; j++) {
      const vb = vars[j].varIdx;
      const pB = vars[j].placement;
      const side =
        Math.abs(pA.size - pB.size) < EPS &&
        ((Math.abs(Math.abs(pA.x - pB.x) - pA.size) < EPS && Math.abs(pA.y - pB.y) < EPS) ||
          (Math.abs(Math.abs(pA.y - pB.y) - pA.size) < EPS && Math.abs(pA.x - pB.x) < EPS));
      if (side) {
        const both = problem.addVar(-ALIGN_REWARD, 0, 1, 'Continuous');
        problem.addConstraint([[both, 1.0], [va, -1.0]], '<=', 0);
        problem.addConstraint([[both, 1.0], [vb, -1.0]], '<=', 0);
      }
    }
  }
  addCellConflictConstraints(problem, vars, 1);
  for (const zone of [Zone.First, Zone.Both, Zone.Second]) {
    for (let t = 0; t < types.length; t++) {
      const terms: Array<[number, number]> = [];
      for (let i = 0; i < vars.length; i++) {
        if (tagged[i][0] === t && tagged[i][1] === zone) {
          terms.push([vars[i].varIdx, 1.0]);
        }
      }
      if (terms.length === 0) {
        if (counts[zone][t] > 0) return null;
        continue;
      }
      problem.addConstraint(terms, '=', counts[zone][t]);
    }
  }
  const sol = problem.solve({ mip_rel_gap: 0.05, time_limit: 0.25 });
  if (!sol || !packingIsSound(vars, sol.values)) return null;
  const layouts: [Placement[], Placement[], Placement[]] = [[], [], []];
  for (let i = 0; i < vars.length; i++) {
    if ((sol.values[vars[i].varIdx] ?? 0) > 0.5) {
      layouts[tagged[i][1]].push(vars[i].placement);
    }
  }
  for (let z = 0; z < 3; z++) {
    const wanted = counts[z].reduce((s, n) => s + n, 0);
    if (layouts[z].length !== wanted) return null;
  }
  return layouts;
}

export function pairOffsets(sizes: PairSizes): Offset[] {
  const out: Offset[] = [];
  const limit = Math.floor(2.0 * COVERAGE_RADIUS);
  for (let dx = 0; dx <= limit; dx++) {
    for (let dy = 0; dy <= dx; dy++) {
      const offset: Offset = { dx, dy };
      const [a, b] = pairCoverage(sizes, offset);
      const onTop = dx < sizes.first && dy < sizes.first;
      if (!onTop && rectOverlaps(a, b)) {
        out.push(offset);
      }
    }
  }
  return out;
}

function pairLayout(
  sizes: PairSizes,
  types: readonly string[],
  offset: Offset,
  weights: Array<[number, number, number]>,
): PairOption | null {
  const problem = new LpModelBuilder('Maximize');
  const vars: Array<{ placement: Placement; varIdx: number }> = [];
  const tagged: Array<[number, Zone]> = [];
  for (let t = 0; t < types.length; t++) {
    const f = types[t];
    const size = facilityFootprint(f);
    if (size === undefined) return null;
    for (const [placement, zone] of pairCandidates(sizes, f, size, offset)) {
      vars.push({ placement, varIdx: problem.addBinaryVar(weights[t][zone]) });
      tagged.push([t, zone]);
    }
  }
  if (vars.length === 0) return null;
  addCellConflictConstraints(problem, vars, 1);
  const sol = problem.solve({ mip_rel_gap: 0, time_limit: 0.75 });
  if (!sol || !packingIsSound(vars, sol.values)) return null;
  const counts: [number[], number[], number[]] = [
    new Array<number>(types.length).fill(0),
    new Array<number>(types.length).fill(0),
    new Array<number>(types.length).fill(0),
  ];
  for (let i = 0; i < vars.length; i++) {
    if ((sol.values[vars[i].varIdx] ?? 0) > 0.5) {
      const [t, zone] = tagged[i];
      counts[zone][t] += 1;
    }
  }
  return { offset, counts };
}

function undominatedPairs(found: PairOption[]): PairOption[] {
  const flat = (o: PairOption) => [...o.counts[0], ...o.counts[1], ...o.counts[2]];
  let unique: PairOption[] = [];
  for (const opt of found) {
    const mine = flat(opt);
    if (unique.some((u) => flat(u).every((x, idx) => x >= mine[idx]))) continue;
    unique = unique.filter((u) => !mine.every((x, idx) => x >= flat(u)[idx]));
    unique.push(opt);
  }
  return unique;
}

export function pairOptionsUncached(
  sizes: PairSizes,
  types: readonly string[],
  offset: Offset,
): PairOption[] {
  const strengths = [0.01, 1.0, 6.0];
  const weightings: Array<Array<[number, number, number]>> = [];
  for (const a of strengths) {
    for (const b of strengths) {
      for (const c of strengths) {
        weightings.push(Array.from({ length: types.length }, () => [a, b, c]));
        if (types.length > 1) {
          for (let t = 0; t < types.length; t++) {
            const w: Array<[number, number, number]> = Array.from({ length: types.length }, () => [
              0.01,
              0.01,
              0.01,
            ]);
            w[t] = [a, b, c];
            weightings.push(w);
          }
        }
      }
    }
  }
  const found: PairOption[] = [];
  for (const weights of weightings) {
    const opt = pairLayout(sizes, types, offset, weights);
    if (
      opt &&
      !found.some(
        (f) =>
          f.offset.dx === opt.offset.dx &&
          f.offset.dy === opt.offset.dy &&
          arraysEqual(f.counts[0], opt.counts[0]) &&
          arraysEqual(f.counts[1], opt.counts[1]) &&
          arraysEqual(f.counts[2], opt.counts[2]),
      )
    ) {
      found.push(opt);
    }
  }
  return undominatedPairs(found);
}

let BAKED_PAIR_TABLE: Map<string, PairOption[]> | null = null;

function bakedPairCoverage(): Map<string, PairOption[]> {
  if (BAKED_PAIR_TABLE) return BAKED_PAIR_TABLE;
  const table = new Map<string, PairOption[]>();
  const raw = getPairCoverageCsv();
  const lines = raw.split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const parts = line.split(',').map((s) => s.trim());
    if (parts.length < 6) continue;
    const typesStr = parts[0];
    const first = Number(parts[1]);
    const second = Number(parts[2]);
    const dx = Number(parts[3]);
    const dy = Number(parts[4]);
    const countsRaw = parts[5];
    const types = typesStr.split(';');
    const flat = countsRaw.split(';').map((n) => Number(n));
    if (
      !Number.isFinite(first) ||
      !Number.isFinite(second) ||
      !Number.isFinite(dx) ||
      !Number.isFinite(dy) ||
      flat.length !== types.length * 3
    ) {
      continue;
    }
    const offset: Offset = { dx, dy };
    const n = types.length;
    const counts: [number[], number[], number[]] = [
      flat.slice(0, n),
      flat.slice(n, 2 * n),
      flat.slice(2 * n, 3 * n),
    ];
    const key = `${first}|${second}:${types.join('|')}`;
    const list = table.get(key) ?? [];
    list.push({ offset, counts });
    table.set(key, list);
  }
  BAKED_PAIR_TABLE = table;
  return table;
}

const PAIR_OPTION_CACHE = new Map<string, PairOption[]>();

export function pairOptionsOverOffsets(sizes: PairSizes, types: readonly string[]): PairOption[] {
  const key = `${sizes.first}|${sizes.second}:${types.join('|')}`;
  const hit = bakedPairCoverage().get(key);
  if (hit) return hit;
  const memHit = PAIR_OPTION_CACHE.get(key);
  if (memHit) return memHit;

  const all: PairOption[] = [];
  for (const offset of pairOffsets(sizes)) {
    for (const option of pairOptionsUncached(sizes, types, offset)) {
      if (
        !all.some(
          (o) =>
            arraysEqual(o.counts[0], option.counts[0]) &&
            arraysEqual(o.counts[1], option.counts[1]) &&
            arraysEqual(o.counts[2], option.counts[2]),
        )
      ) {
        all.push(option);
      }
    }
  }
  const res = undominatedPairs(all);
  PAIR_OPTION_CACHE.set(key, res);
  return res;
}
