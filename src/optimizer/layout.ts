// Whole-homeland facility layout solver around a Storage Unit.
// Ported faithfully from core-engine

const STEP = 0.25;
const EPSILON = 1e-6;
const CELL = 4;
const RADIUS = 4.5;
const CLUSTER_TRIES = 24;
const CLUSTER_PACKS = 2;
const CLUSTER_PACK_MOST = 12;

export interface LayoutRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RigidMember extends LayoutRect {
  weight: number;
  sensitive?: boolean;
  facility?: string;
  item_name?: string | null;
}

export interface ClusterPlot {
  w: number;
  h: number;
  weight: number;
  zone: number;
  facility?: string;
  item_name?: string | null;
}

export interface RigidPieceInput {
  cluster?: false;
  label?: string;
  facility?: string;
  members: RigidMember[];
}

export interface ClusterPieceInput {
  cluster: true;
  label?: string;
  buildings: Array<LayoutRect & { building?: string; mode?: string }>;
  plots: ClusterPlot[];
  planned: Array<{ x: number; y: number }>;
}

export type LayoutPieceInput = RigidPieceInput | ClusterPieceInput;

export interface PlacedMember extends LayoutRect {
  weight?: number;
  sensitive?: boolean;
  zone?: number;
  facility?: string;
  item_name?: string | null;
  building?: string;
  mode?: string;
}

export interface PlacedPieceResult {
  cluster?: boolean;
  label?: string;
  facility?: string;
  members: PlacedMember[];
  cost: number;
  buildings?: Array<LayoutRect & { building?: string; mode?: string }>;
  plots?: ClusterPlot[];
  planned?: Array<{ x: number; y: number }>;
}

export interface LayoutOutput {
  storage: LayoutRect;
  pieces: PlacedPieceResult[];
  unplaced: number[];
  tried: number;
  storageAt?: { x: number; y: number };
}

interface RigidOrientation {
  turns: number;
  members: RigidMember[];
  cx: number;
  cy: number;
  spread: number;
}

interface ClusterOrientation {
  turns: number;
  pair: boolean;
  buildings: Array<LayoutRect & { building?: string; mode?: string }>;
  plots: ClusterPlot[];
  planned: Array<LayoutRect & { x: number; y: number; w: number; h: number }>;
  cx: number;
  cy: number;
}

const snap = (v: number): number => Math.round(v / STEP) * STEP;

function overlapArea(a: LayoutRect, b: LayoutRect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function overlaps(a: LayoutRect, b: LayoutRect): boolean {
  return (
    a.x < b.x + b.w - EPSILON &&
    b.x < a.x + a.w - EPSILON &&
    a.y < b.y + b.h - EPSILON &&
    b.y < a.y + a.h - EPSILON
  );
}

function centerDistance(m: LayoutRect, x: number, y: number): number {
  return Math.hypot(m.x + x + m.w / 2, m.y + y + m.h / 2);
}

function cellsOf(r: LayoutRect): string[] {
  const cells: string[] = [];
  for (let cx = Math.floor(r.x / CELL); cx <= Math.floor((r.x + r.w - EPSILON) / CELL); cx++) {
    for (let cy = Math.floor(r.y / CELL); cy <= Math.floor((r.y + r.h - EPSILON) / CELL); cy++) {
      cells.push(`${cx},${cy}`);
    }
  }
  return cells;
}

function latticeByDistance(
  extent: { x: number; y: number; x2: number; y2: number },
  step: number,
): Array<[number, number, number]> {
  const points: Array<[number, number, number]> = [];
  for (let i = Math.floor(extent.x / step); i <= Math.ceil(extent.x2 / step); i++) {
    for (let j = Math.floor(extent.y / step); j <= Math.ceil(extent.y2 / step); j++) {
      const x = i * step;
      const y = j * step;
      points.push([x, y, Math.hypot(x, y)]);
    }
  }
  return points.sort((a, b) => a[2] - b[2]);
}

function turn<T extends LayoutRect>(m: T, turns: number): T {
  let { x, y, w, h } = m;
  for (let t = 0; t < turns; t++) {
    [x, y, w, h] = [-(y + h), x, h, w];
  }
  return { ...m, x, y, w, h };
}

function orientations(members: RigidMember[]): RigidOrientation[] {
  const seen = new Set<string>();
  const out: RigidOrientation[] = [];
  for (let turns = 0; turns < 4; turns++) {
    const turned = members.map((m) => turn(m, turns));
    const minX = Math.min(...turned.map((m) => m.x));
    const minY = Math.min(...turned.map((m) => m.y));
    const shifted = turned.map((m) => ({ ...m, x: snap(m.x - minX), y: snap(m.y - minY) }));
    const key = shifted.map((m) => `${m.x},${m.y},${m.w},${m.h}`).sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    const weight = shifted.reduce((sum, m) => sum + m.weight, 0);
    const areaWeight = shifted.reduce((sum, m) => sum + m.w * m.h, 0);
    const by = weight > EPSILON ? (m: RigidMember) => m.weight / weight : (m: RigidMember) => (m.w * m.h) / areaWeight;
    const cx = shifted.reduce((sum, m) => sum + by(m) * (m.x + m.w / 2), 0);
    const cy = shifted.reduce((sum, m) => sum + by(m) * (m.y + m.h / 2), 0);
    const spread = Math.max(...shifted.map((m) => Math.hypot(m.x + m.w / 2 - cx, m.y + m.h / 2 - cy)));
    out.push({ turns, members: shifted, cx, cy, spread });
  }
  return out;
}

function clusterOrientations(cluster: ClusterPieceInput): ClusterOrientation[] {
  const pair = cluster.buildings.length > 1;
  const out: ClusterOrientation[] = [];
  const mirror = <T extends LayoutRect>(r: T): T => ({ ...r, x: -(r.x + r.w) });
  for (let variant = 0; variant < 8; variant++) {
    const turns = variant % 4;
    const flip = variant >= 4 ? mirror : <T extends LayoutRect>(r: T) => r;
    const buildings = cluster.buildings.map((b) => turn(flip(b), turns));
    const planned = cluster.plots.map((p, j) =>
      turn(flip({ ...cluster.planned[j], w: p.w, h: p.h }), turns),
    );
    const minX = Math.min(...buildings.map((b) => b.x));
    const minY = Math.min(...buildings.map((b) => b.y));
    const shift = <T extends LayoutRect>(r: T): T => ({ ...r, x: snap(r.x - minX), y: snap(r.y - minY) });
    const shifted = buildings.map(shift);
    out.push({
      turns,
      pair,
      buildings: shifted,
      plots: cluster.plots,
      planned: planned.map(shift),
      cx: shifted[0].x + shifted[0].w / 2,
      cy: shifted[0].y + shifted[0].h / 2,
    });
  }
  return out;
}

function assignSlots(plots: ClusterPlot[], slots: LayoutRect[]): LayoutRect[] {
  const result = new Array<LayoutRect>(plots.length);
  const groups = new Map<string, number[]>();
  plots.forEach((p, j) => {
    const key = `${p.facility ?? ''}|${p.zone}|${p.w}x${p.h}`;
    const list = groups.get(key) ?? [];
    list.push(j);
    groups.set(key, list);
  });
  for (const members of groups.values()) {
    const nearest = members
      .map((j) => slots[j])
      .sort((a, b) => Math.hypot(a.x + a.w / 2, a.y + a.h / 2) - Math.hypot(b.x + b.w / 2, b.y + b.h / 2));
    const busiest = [...members].sort((a, b) => plots[b].weight - plots[a].weight);
    busiest.forEach((j, k) => {
      result[j] = nearest[k];
    });
  }
  return result;
}

function packPlots(
  plots: ClusterPlot[],
  squares: LayoutRect[],
  allowed: (rect: LayoutRect, zone: number) => boolean,
  free: (rect: LayoutRect) => boolean,
  buildings: LayoutRect[],
): LayoutRect[] | null {
  const minX = Math.min(...squares.map((s) => s.x));
  const minY = Math.min(...squares.map((s) => s.y));
  const maxX = Math.max(...squares.map((s) => s.x + s.w));
  const maxY = Math.max(...squares.map((s) => s.y + s.h));
  const result = new Array<LayoutRect>(plots.length);
  const taken = [...buildings];
  const order = plots.map((_, j) => j).sort((a, b) => plots[b].weight - plots[a].weight);
  const spots = new Map<string, Array<LayoutRect & { distance: number }>>();
  const spotsFor = (w: number, h: number) => {
    const key = `${w}x${h}`;
    let list = spots.get(key);
    if (!list) {
      list = [];
      for (let x = snap(minX - w + STEP); x <= maxX - STEP + EPSILON; x += STEP) {
        for (let y = snap(minY - h + STEP); y <= maxY - STEP + EPSILON; y += STEP) {
          list.push({ x, y, w, h, distance: Math.hypot(x + w / 2, y + h / 2) });
        }
      }
      list.sort((a, b) => a.distance - b.distance);
      spots.set(key, list);
    }
    return list;
  };
  for (const j of order) {
    const p = plots[j];
    const r = spotsFor(p.w, p.h).find(
      (cand) => allowed(cand, p.zone) && !taken.some((t) => overlaps(cand, t)) && free(cand),
    );
    if (!r) return null;
    result[j] = { x: r.x, y: r.y, w: r.w, h: r.h };
    taken.push(result[j]);
  }
  return result;
}

export function layOut(
  pieces: LayoutPieceInput[],
  options: { storage?: { w: number; h: number }; passes?: number; cells?: LayoutRect[] | null } = {},
): LayoutOutput {
  const { storage = { w: 2, h: 2 }, passes = 6, cells = null } = options;
  const storageRect: LayoutRect = { x: -storage.w / 2, y: -storage.h / 2, w: storage.w, h: storage.h };
  let tried = 0;

  const inside = (r: LayoutRect) =>
    !cells || cells.reduce((sum, c) => sum + overlapArea(r, c), 0) >= r.w * r.h - EPSILON;

  const shapes = pieces.map((piece) =>
    piece.cluster ? clusterOrientations(piece) : orientations(piece.members),
  );
  const membersOf = (piece: LayoutPieceInput) =>
    piece.cluster
      ? [...piece.buildings.map((b) => ({ ...b, weight: 0 })), ...piece.plots]
      : piece.members;
  const weightOf = (piece: LayoutPieceInput) => membersOf(piece).reduce((sum, m) => sum + m.weight, 0);
  const areaOf = (piece: LayoutPieceInput) => membersOf(piece).reduce((sum, m) => sum + m.w * m.h, 0);

  const order = pieces
    .map((piece, i) => ({ i, density: weightOf(piece) / Math.max(areaOf(piece), EPSILON) }))
    .sort((a, b) => b.density - a.density || areaOf(pieces[b.i]) - areaOf(pieces[a.i]))
    .map((p) => p.i);

  const totalArea = pieces.reduce((sum, p) => sum + areaOf(p), 0) + storage.w * storage.h;
  const reach = Math.ceil(Math.sqrt(totalArea) * 1.6 + 16);
  const extent = cells
    ? {
        x: Math.min(...cells.map((c) => c.x)),
        y: Math.min(...cells.map((c) => c.y)),
        x2: Math.max(...cells.map((c) => c.x + c.w)),
        y2: Math.max(...cells.map((c) => c.y + c.h)),
      }
    : { x: -reach, y: -reach, x2: reach, y2: reach };
  const offsets = latticeByDistance(extent, STEP);
  const clusterOffsets = latticeByDistance(extent, 1);

  const grid = new Map<string, Set<string | number>>();
  const placedRects = new Map<string | number, LayoutRect[]>();
  const squares = new Map<string | number, LayoutRect[]>();
  const sensitive = new Map<string | number, LayoutRect[]>();

  const occupy = (
    key: string | number,
    spot: { rects: LayoutRect[]; squares?: LayoutRect[]; sensitive?: LayoutRect[] },
  ) => {
    placedRects.set(key, spot.rects);
    for (const r of spot.rects) {
      for (const c of cellsOf(r)) {
        let set = grid.get(c);
        if (!set) {
          set = new Set();
          grid.set(c, set);
        }
        set.add(key);
      }
    }
    if (spot.squares) squares.set(key, spot.squares);
    if (spot.sensitive && spot.sensitive.length > 0) sensitive.set(key, spot.sensitive);
  };

  const vacate = (key: string | number) => {
    for (const r of placedRects.get(key) ?? []) {
      for (const c of cellsOf(r)) {
        grid.get(c)?.delete(key);
      }
    }
    placedRects.delete(key);
    squares.delete(key);
    sensitive.delete(key);
  };

  const free = (r: LayoutRect, ignore: string | number, extra: LayoutRect[] = []) => {
    if (!inside(r)) return false;
    for (const c of cellsOf(r)) {
      for (const other of grid.get(c) ?? []) {
        if (other === ignore) continue;
        if ((placedRects.get(other) ?? []).some((o) => overlaps(r, o))) return false;
      }
    }
    return !extra.some((o) => overlaps(r, o));
  };

  const inOtherSquare = (r: LayoutRect, ignore: string | number) => {
    for (const [key, list] of squares) {
      if (key !== ignore && list.some((s) => overlaps(r, s))) return true;
    }
    return false;
  };

  occupy('storage', { rects: [storageRect] });

  interface SpotResult {
    cost: number;
    rects: LayoutRect[];
    squares?: LayoutRect[];
    sensitive?: LayoutRect[];
  }

  const placeRigid = (i: number): SpotResult | null => {
    let best: SpotResult | null = null;
    for (const shape of shapes[i] as RigidOrientation[]) {
      let firstFit: number | null = null;
      for (const [ox, oy, distance] of offsets) {
        if (firstFit !== null && distance > firstFit + shape.spread + STEP) break;
        const x = snap(ox - shape.cx);
        const y = snap(oy - shape.cy);
        tried++;
        const rects = shape.members.map((m) => ({ x: m.x + x, y: m.y + y, w: m.w, h: m.h }));
        if (!rects.every((r) => free(r, i))) continue;
        const touchy = rects.filter((_, j) => shape.members[j].sensitive);
        if (touchy.some((r) => inOtherSquare(r, i))) continue;
        if (firstFit === null) firstFit = distance;
        const cost =
          shape.members.reduce((sum, m) => sum + m.weight * centerDistance(m, x, y), 0) +
          EPSILON * Math.hypot(shape.cx + x, shape.cy + y);
        if (!best || cost < best.cost - EPSILON) {
          best = { cost, rects, sensitive: touchy };
        }
      }
    }
    return best;
  };

  const tryCluster = (
    i: number,
    shape: ClusterOrientation,
    x: number,
    y: number,
    pack: boolean,
    clear: (buildings: LayoutRect[], own: LayoutRect[]) => boolean,
  ): SpotResult | null => {
    tried++;
    const buildings = shape.buildings.map((b) => ({ x: b.x + x, y: b.y + y, w: b.w, h: b.h }));
    const own = buildings.map((b) => ({
      x: b.x + b.w / 2 - RADIUS,
      y: b.y + b.h / 2 - RADIUS,
      w: 2 * RADIUS,
      h: 2 * RADIUS,
    }));
    if (!clear(buildings, own)) return null;
    const allowed = (r: LayoutRect, zone: number) => {
      const insideIdx = shape.pair ? [[0], [0, 1], [1]][zone] : [0];
      const outsideIdx = shape.pair ? [[1], [], [0]][zone] : [];
      return (
        insideIdx.every((k) => overlaps(r, own[k])) &&
        outsideIdx.every((k) => !overlaps(r, own[k])) &&
        !inOtherSquare(r, i)
      );
    };
    const costOf = (rects: LayoutRect[]) =>
      shape.plots.reduce((sum, p, j) => sum + p.weight * Math.hypot(rects[j].x + p.w / 2, rects[j].y + p.h / 2), 0);
    let plots: LayoutRect[] | null = null;
    const slots = shape.plots.map((p, j) => ({
      x: shape.planned[j].x + x,
      y: shape.planned[j].y + y,
      w: p.w,
      h: p.h,
    }));
    if (slots.every((r) => free(r, i) && !buildings.some((b) => overlaps(r, b)))) {
      plots = assignSlots(shape.plots, slots);
      if (!plots.every((r, j) => allowed(r, shape.plots[j].zone))) plots = null;
    }
    if (pack && plots) {
      const packed = packPlots(shape.plots, own, allowed, (r) => free(r, i), buildings);
      if (packed && costOf(packed) < costOf(plots) - EPSILON) plots = packed;
    }
    if (!plots) return null;
    return {
      cost: costOf(plots),
      rects: [...buildings, ...plots],
      squares: own,
      sensitive: plots,
    };
  };

  const placeCluster = (i: number): SpotResult | null => {
    let best: SpotResult | null = null;
    const known = new Map<string, boolean>();
    const clear = (buildings: LayoutRect[], own: LayoutRect[]) => {
      const key = buildings.map((b) => `${b.x},${b.y},${b.w}`).join('|');
      let ok = known.get(key);
      if (ok === undefined) {
        ok =
          buildings.every((r) => free(r, i)) &&
          ![...squares].some(([k, list]) => k !== i && list.some((s) => own.some((o) => overlaps(o, s)))) &&
          ![...sensitive].some(([k, list]) => k !== i && list.some((r) => own.some((o) => overlaps(o, r))));
        known.set(key, ok);
      }
      return ok;
    };
    for (const shape of shapes[i] as ClusterOrientation[]) {
      let fits = 0;
      for (const [ox, oy] of clusterOffsets) {
        if (fits >= CLUSTER_TRIES) break;
        const pack = fits < CLUSTER_PACKS && shape.plots.length <= CLUSTER_PACK_MOST;
        const spot = tryCluster(i, shape, Math.round(ox - shape.cx), Math.round(oy - shape.cy), pack, clear);
        if (!spot) continue;
        fits++;
        if (!best || spot.cost < best.cost - EPSILON) best = spot;
      }
    }
    return best;
  };

  const place = (i: number) => (pieces[i].cluster ? placeCluster(i) : placeRigid(i));
  const placed = new Map<number, SpotResult>();
  const unplaced: number[] = [];
  const noRoom = new Set<string>();
  const shapeOf = (i: number): string | null => {
    const p = pieces[i];
    if (p.cluster) return null;
    return JSON.stringify(p.members.map((m) => [m.x, m.y, m.w, m.h, !!m.sensitive]));
  };

  for (const i of order) {
    const shape = shapeOf(i);
    const spot = shape !== null && noRoom.has(shape) ? null : place(i);
    if (!spot) {
      if (shape !== null) noRoom.add(shape);
      unplaced.push(i);
      continue;
    }
    placed.set(i, spot);
    occupy(i, spot);
  }

  for (let pass = 0; pass < passes; pass++) {
    let moved = false;
    for (const i of order) {
      const current = placed.get(i);
      if (!current) continue;
      vacate(i);
      const spot = place(i);
      if (spot && spot.cost < current.cost - 1e-9) {
        placed.set(i, spot);
        moved = true;
      }
      occupy(i, placed.get(i)!);
    }
    if (!moved) break;
  }

  return {
    storage: storageRect,
    unplaced,
    tried,
    pieces: pieces.map((piece, i) => {
      const spot = placed.get(i);
      if (!spot) return { ...piece, members: [], cost: 0 };
      const source = piece.cluster ? [...piece.buildings, ...piece.plots] : piece.members;
      return {
        ...piece,
        members: spot.rects.map((r, j) => ({
          ...(source[j] as Partial<PlacedMember>),
          x: r.x,
          y: r.y,
          w: r.w,
          h: r.h,
        })),
        cost: spot.cost,
      };
    }),
  };
}

export function layOutHomeland(
  pieces: LayoutPieceInput[],
  cells: LayoutRect[],
  storage: { w: number; h: number } = { w: 2, h: 2 },
): LayoutOutput {
  const area = cells.reduce((sum, c) => sum + c.w * c.h, 0);
  const mid = {
    x: cells.reduce((sum, c) => sum + (c.x + c.w / 2) * c.w * c.h, 0) / Math.max(area, 1),
    y: cells.reduce((sum, c) => sum + (c.y + c.h / 2) * c.w * c.h, 0) / Math.max(area, 1),
  };
  const byMid = cells
    .map((c) => ({ x: c.x + c.w / 2, y: c.y + c.h / 2 }))
    .sort((a, b) => Math.hypot(a.x - mid.x, a.y - mid.y) - Math.hypot(b.x - mid.x, b.y - mid.y));
  const candidates = [mid, ...byMid.slice(0, 4)]
    .map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }))
    .filter((p, i, all) => all.findIndex((q) => q.x === p.x && q.y === p.y) === i);

  let best: { out: LayoutOutput; cost: number; at: { x: number; y: number } } | null = null;
  let tried = 0;

  for (const at of candidates) {
    const storageRect: LayoutRect = {
      x: at.x - storage.w / 2,
      y: at.y - storage.h / 2,
      w: storage.w,
      h: storage.h,
    };
    if (cells.reduce((sum, c) => sum + overlapArea(storageRect, c), 0) < storage.w * storage.h - EPSILON) {
      continue;
    }
    const relative = cells.map((c) => ({ x: c.x - at.x, y: c.y - at.y, w: c.w, h: c.h }));
    const out = layOut(pieces, { storage, cells: relative });
    tried += out.tried;
    const cost = out.pieces.reduce((sum, p) => sum + p.cost, 0);
    const better =
      !best ||
      out.unplaced.length < best.out.unplaced.length ||
      (out.unplaced.length === best.out.unplaced.length && cost < best.cost - EPSILON);
    if (better) best = { out, cost, at };
  }

  if (!best) {
    return layOut(pieces, { storage });
  }

  const { out, at } = best;
  const move = <T extends LayoutRect>(r: T): T => ({ ...r, x: r.x + at.x, y: r.y + at.y });
  return {
    ...out,
    tried,
    storageAt: at,
    storage: move(out.storage),
    pieces: out.pieces.map((p) => ({ ...p, members: p.members.map(move) })),
  };
}

export interface HomelandPlotCell extends LayoutRect {
  number: number;
}

const ENVIRONMENT_MODE_ORDER = ['Warm', 'Scorching', 'Cool', 'Freeze', 'Adequate'] as const;
const ENVIRONMENT_BUILDING_SIZES: Record<string, number> = {
  'Heat Furnace': 1,
  'Cooling Unit': 2,
  Sunlamp: 1,
};

export interface EnvUnitSlice {
  building: string;
  mode: string;
  rows: Array<{
    item_name: string | null;
    facility: string;
    facility_count: number;
    status: string;
    cycle_time: number | null;
    environment: string | null;
    busy_units?: number | null;
  }>;
  layout: Array<{ facility: string; x: number; y: number; size: number }>;
  partner: [string, number, number] | null;
  zone: number | null;
  pairModes: [string, string] | null;
}

export function splitByEnvironmentUnit(
  rows: EnvUnitSlice['rows'],
  assignmentsForMode: Array<{
    building: string;
    mode: string;
    layouts: Array<Array<{ facility: string; x: number; y: number; size: number }>>;
    partner?: [string, number, number] | null;
    zone?: number | null;
    pair_modes?: [string, string] | null;
  }>,
): EnvUnitSlice[] {
  const units: Array<EnvUnitSlice & { remaining: Record<string, number> }> = [];
  for (const a of assignmentsForMode) {
    for (const layout of a.layouts ?? []) {
      const remaining: Record<string, number> = {};
      for (const p of layout) {
        remaining[p.facility] = (remaining[p.facility] ?? 0) + 1;
      }
      units.push({
        building: a.building,
        mode: a.mode,
        remaining,
        rows: [],
        layout: layout.map((p) => ({ ...p })),
        partner: a.partner ?? null,
        zone: a.zone ?? null,
        pairModes: a.pair_modes ?? null,
      });
    }
  }

  for (const step of rows) {
    let remaining = step.facility_count;
    for (const unit of units) {
      if (remaining <= 0) break;
      const available = unit.remaining[step.facility] ?? 0;
      const take = Math.min(remaining, available);
      if (take <= 0) continue;
      unit.remaining[step.facility] -= take;
      unit.rows.push({ ...step, facility_count: take });
      remaining -= take;
    }
  }

  for (const unit of units) {
    const totalByFacility: Record<string, number> = {};
    for (const p of unit.layout) {
      totalByFacility[p.facility] = (totalByFacility[p.facility] ?? 0) + 1;
    }
    const takenSoFar: Record<string, number> = {};
    unit.layout = unit.layout.filter((p) => {
      const unused = unit.remaining[p.facility] ?? 0;
      const used = (totalByFacility[p.facility] ?? 0) - unused;
      takenSoFar[p.facility] = takenSoFar[p.facility] ?? 0;
      if (takenSoFar[p.facility] < used) {
        takenSoFar[p.facility] += 1;
        return true;
      }
      return false;
    });
  }

  return units.filter((u) => u.rows.length > 0);
}

export function getHomelandPlotCells(
  plotsGrid: number[][],
  plotSize: { w: number; h: number },
  unlockedPlotCount = 16,
): HomelandPlotCell[] {
  const cells: HomelandPlotCell[] = [];
  for (let r = 0; r < plotsGrid.length; r++) {
    for (let c = 0; c < plotsGrid[r].length; c++) {
      const number = plotsGrid[r][c];
      if (number <= unlockedPlotCount) {
        cells.push({
          number,
          x: c * plotSize.w,
          y: r * plotSize.h,
          w: plotSize.w,
          h: plotSize.h,
        });
      }
    }
  }
  return cells;
}

export function buildHomelandLayout(params: {
  coinItems: Array<{
    item_name: string | null;
    facility: string;
    facility_count: number;
    status: string;
    cycle_time: number | null;
    environment: string | null;
    busy_units?: number | null;
  }>;
  environmentAssignments: Array<{
    building: string;
    mode: string;
    units: number;
    covered: Array<{ facility: string; count: number }>;
    layouts: Array<Array<{ facility: string; x: number; y: number; size: number }>>;
    partner?: [string, number, number] | null;
    zone?: number | null;
    pair_modes?: [string, string] | null;
  }>;
  facilitiesInput: Record<string, Array<{ count: number; level: number }>>;
  footprints: Record<string, [number, number]>;
  facilityNames: string[];
  turnAllocations: Map<string, Array<Array<{ item: string; cycle: number; rate: number }>>>;
  needsEnvironmentFn: (itemName: string | null) => boolean;
  cells: LayoutRect[];
}): LayoutOutput & { unplacedFacilities: string[]; usedPlots: number } {
  const {
    coinItems,
    environmentAssignments,
    facilitiesInput,
    footprints,
    facilityNames,
    turnAllocations,
    needsEnvironmentFn,
    cells,
  } = params;

  const tripsPerUnit = (step: (typeof coinItems)[number]): number => {
    if (step.status !== 'producing' || !step.cycle_time || !step.facility_count) return 0;
    const busy = step.busy_units ?? step.facility_count;
    return ((busy / step.cycle_time) / step.facility_count) * 3600;
  };

  const pieces: LayoutPieceInput[] = [];
  const placed: Record<string, number> = {};
  const countFac = (fac: string, n = 1) => {
    placed[fac] = (placed[fac] ?? 0) + n;
  };
  const unplacedFacilities = new Set<string>();

  const envSteps = coinItems.filter((s) => s.environment && s.status === 'producing');
  const units: Array<{ mode: string; unit: EnvUnitSlice }> = [];
  for (const mode of ENVIRONMENT_MODE_ORDER) {
    const rows = envSteps.filter((s) => s.environment === mode);
    if (rows.length > 0) {
      const slices = splitByEnvironmentUnit(
        rows,
        environmentAssignments.filter((a) => a.mode === mode),
      );
      for (const u of slices) units.push({ mode, unit: u });
    }
  }

  const blocks = new Map<
    string,
    {
      mode: string;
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

  const placedInBlocks: Record<string, number> = {};
  for (const { mode, unit, parts } of blocks.values()) {
    const size = ENVIRONMENT_BUILDING_SIZES[unit.building] ?? 1;
    const buildings: Array<LayoutRect & { building?: string; mode?: string }> = [
      {
        x: 0,
        y: 0,
        w: size,
        h: size,
        building: unit.building,
        mode: unit.pairModes ? unit.pairModes[0] : mode,
      },
    ];
    countFac(unit.building);
    if (unit.partner) {
      const pSize = ENVIRONMENT_BUILDING_SIZES[unit.partner[0]] ?? 1;
      buildings.push({
        x: unit.partner[1],
        y: unit.partner[2],
        w: pSize,
        h: pSize,
        building: unit.partner[0],
        mode: unit.pairModes ? unit.pairModes[1] : mode,
      });
      countFac(unit.partner[0]);
    }
    const plots: ClusterPlot[] = [];
    const planned: Array<{ x: number; y: number }> = [];
    for (const part of parts) {
      const crops: Record<string, Array<{ crop: string | null; trips: number }>> = {};
      for (const r of part.rows) {
        const list = (crops[r.facility] ??= []);
        for (let n = 0; n < r.facility_count; n++) {
          list.push({ crop: r.item_name, trips: tripsPerUnit(r) });
        }
      }
      for (const p of part.layout) {
        const crop = crops[p.facility]?.shift() ?? { crop: null, trips: 0 };
        plots.push({
          w: p.size,
          h: p.size,
          weight: crop.trips,
          zone: unit.partner ? part.zone : 0,
          facility: p.facility,
          item_name: crop.crop,
        });
        planned.push({ x: p.x, y: p.y });
        countFac(p.facility);
        const pk = `${p.facility}|${crop.crop ?? ''}`;
        placedInBlocks[pk] = (placedInBlocks[pk] ?? 0) + 1;
      }
    }
    pieces.push({ cluster: true, label: unit.building, buildings, plots, planned });
  }

  for (const [facility, allocations] of turnAllocations) {
    const fp = footprints[facility];
    if (!fp) {
      unplacedFacilities.add(facility);
      continue;
    }
    for (const jobs of allocations) {
      const weight = jobs.reduce((sum, j) => sum + j.rate * 3600, 0);
      pieces.push({
        facility,
        members: [
          {
            x: 0,
            y: 0,
            w: fp[0],
            h: fp[1],
            weight,
            facility,
            item_name: jobs[0]?.item ?? null,
            sensitive: false,
          },
        ],
      });
    }
    countFac(facility, allocations.length);
  }

  for (const step of coinItems) {
    if (!step.facility || turnAllocations.has(step.facility)) continue;
    let n = step.facility_count;
    if (step.environment && step.status === 'producing') {
      const key = `${step.facility}|${step.item_name ?? ''}`;
      const taken = Math.min(n, placedInBlocks[key] ?? 0);
      placedInBlocks[key] = (placedInBlocks[key] ?? 0) - taken;
      n -= taken;
    }
    const fp = footprints[step.facility];
    if (!fp) {
      if (n > 0) unplacedFacilities.add(step.facility);
      continue;
    }
    const growing = step.status === 'producing';
    for (let i = 0; i < n; i++) {
      pieces.push({
        facility: step.facility,
        members: [
          {
            x: 0,
            y: 0,
            w: fp[0],
            h: fp[1],
            weight: tripsPerUnit(step),
            facility: step.facility,
            item_name: growing ? step.item_name : null,
            sensitive: growing && needsEnvironmentFn(step.item_name),
          },
        ],
      });
    }
    countFac(step.facility, n);
  }

  for (const fac of facilityNames) {
    const owned = (facilitiesInput[fac] ?? []).reduce((s, t) => s + (t.count ?? 0), 0);
    const extra = owned - (placed[fac] ?? 0);
    if (extra <= 0) continue;
    const fp =
      fac in ENVIRONMENT_BUILDING_SIZES
        ? [ENVIRONMENT_BUILDING_SIZES[fac], ENVIRONMENT_BUILDING_SIZES[fac]]
        : footprints[fac];
    if (!fp) {
      unplacedFacilities.add(fac);
      continue;
    }
    for (let i = 0; i < extra; i++) {
      pieces.push({
        facility: fac,
        members: [{ x: 0, y: 0, w: fp[0], h: fp[1], weight: 0, facility: fac, item_name: null }],
      });
    }
  }

  const out = layOutHomeland(pieces, cells);
  const usedPlotSet = new Set<number>();
  for (const piece of out.pieces) {
    for (const m of piece.members) {
      for (let idx = 0; idx < cells.length; idx++) {
        if (overlapArea(m, cells[idx]) > EPSILON) {
          usedPlotSet.add(idx);
        }
      }
    }
  }

  return {
    ...out,
    unplacedFacilities: [...unplacedFacilities],
    usedPlots: usedPlotSet.size,
  };
}

