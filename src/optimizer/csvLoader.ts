// CSV parser & dataset loaders ported faithfully from core-engine and wasm.rs

import { EMBEDDED_CSVS } from './data/embeddedCsvs';
import {
  AniimoRequirements,
  GrowerSteps,
  ProductionItem,
  Worker,
  addUncoveredVariants,
  applyWatering,
} from './models';

export function parseCsvRows(csvText: string): Record<string, string>[] {
  const lines: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (csvText[i + 1] === '\n') i++;
      row.push(field.trim());
      field = '';
      if (row.some((c) => c.length > 0)) lines.push(row);
      row = [];
    } else if (ch === '\n') {
      row.push(field.trim());
      field = '';
      if (row.some((c) => c.length > 0)) lines.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) lines.push(row);
  }
  if (lines.length === 0) return [];
  const headers = lines[0];
  const result: Record<string, string>[] = [];
  for (let r = 1; r < lines.length; r++) {
    const vals = lines[r];
    if (vals.length === 1 && vals[0] === '') continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = vals[c] ?? '';
    }
    result.push(obj);
  }
  return result;
}

function optNum(val: string | undefined): number | null {
  if (val === undefined || val === '' || val === 'NULL') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function optStr(val: string | undefined): string | null {
  if (val === undefined || val === '' || val === 'NULL') return null;
  return val;
}

function parseModuleRequirement(req: string | null | undefined): [string, number] | null {
  if (!req) return null;
  const trimmed = req.trim();
  if (!trimmed) return null;
  const parts = trimmed.split(':');
  if (parts.length === 2) {
    const lvl = Number(parts[1]);
    if (Number.isFinite(lvl)) {
      return [parts[0].trim(), lvl];
    }
  }
  return null;
}

function parseRawMaterials(s: string): string[] {
  return s
    .split(';')
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

function parseRequiredAmounts(s: string): number[] {
  return s
    .split(';')
    .map((p) => Number(p.trim()))
    .filter((n) => Number.isFinite(n));
}

export function getPairCoverageCsv(): string {
  return EMBEDDED_CSVS.pair_coverage ?? '';
}

let cachedAniimoReqs: AniimoRequirements | null = null;
export function getEmbeddedAniimoRequirements(): AniimoRequirements {
  if (cachedAniimoReqs) return cachedAniimoReqs;
  const reqs = new AniimoRequirements();
  for (const row of parseCsvRows(EMBEDDED_CSVS.aniimo_requirements ?? '')) {
    const lvl = optNum(row.min_level) ?? 1;
    if (row.name && row.ability) {
      reqs.insert(row.name, row.ability, lvl);
    }
  }
  if (!reqs.get('quick_petals')) {
    reqs.insert('quick_petals', 'Leisure', 3);
  }
  cachedAniimoReqs = reqs;
  return reqs;
}

let cachedGrowerSteps: GrowerSteps | null = null;
export function getEmbeddedGrowerSteps(): GrowerSteps {
  if (cachedGrowerSteps) return cachedGrowerSteps;
  const steps = new GrowerSteps();
  for (const row of parseCsvRows(EMBEDDED_CSVS.grower_steps ?? '')) {
    const minLevel = optNum(row.min_level) ?? 1;
    const workload = optNum(row.workload) ?? 0;
    if (row.name && row.step && row.ability) {
      steps.insert(row.name, {
        step: row.step,
        ability: row.ability,
        min_level: minLevel,
        workload,
      });
    }
  }
  cachedGrowerSteps = steps.withWatering();
  return cachedGrowerSteps;
}

let cachedUnverified: Array<[string, string]> | null = null;
export function getEmbeddedUnverified(): Array<[string, string]> {
  if (cachedUnverified) return cachedUnverified;
  const list: Array<[string, string]> = [];
  for (const row of parseCsvRows(EMBEDDED_CSVS.unverified ?? '')) {
    if (row.name && row.facility) {
      list.push([row.name, row.facility]);
    }
  }
  cachedUnverified = list;
  return list;
}

export function getEmbeddedSeasonItems(): ProductionItem[] {
  const items: ProductionItem[] = [];
  const lvl1Worker = new Worker(1, false);
  for (const row of parseCsvRows(EMBEDDED_CSVS.harvest_moon_festival ?? '')) {
    const rawMats = parseRawMaterials(row.raw_materials ?? '');
    const reqAmounts = parseRequiredAmounts(row.required_amount ?? '');
    const workload = optNum(row.workload);
    const prodTime = optNum(row.production_time);
    const time =
      workload !== null
        ? lvl1Worker.secondsFor(workload, 1, false)
        : prodTime ?? 0;

    items.push({
      name: row.name,
      facility: row.facility,
      raw_materials: rawMats.length > 0 ? rawMats : null,
      required_amount: rawMats.length > 0 ? reqAmounts : null,
      cost: null,
      sell_currency: 'coins',
      sell_value: optNum(row.sell_value) ?? 0,
      production_time: time,
      yield_amount: optNum(row.yield) ?? 1,
      energy: null,
      facility_level: optNum(row.facility_level) ?? 1,
      module_requirement: null,
      workload,
      byproduct: null,
      environment: null,
      season: {
        points: optNum(row.points) ?? 0,
        seed_cost: optNum(row.seed_cost) ?? 0,
        currency_per_day: null,
      },
      crew: null,
    });
  }
  applyWatering(items);
  return items;
}

const ANIIMO_MATERIAL_CSVS: ReadonlyArray<[string, string]> = [
  ['tidewhisper_sandcastle', 'Tidewhisper Sandcastle'],
  ['dewy_house', 'Dewy House'],
  ['nimbus_bed', 'Nimbus Bed'],
  ['starfall_hammock', 'Starfall Hammock'],
  ['floral_windmill', 'Floral Windmill'],
];

const ENERGY_PROCESSORS: ReadonlyArray<[string, string]> = [
  ['carousel_mill', 'Carousel Mill'],
  ['jukebox_dryer', 'Jukebox Dryer'],
  ['claw_game_cooker', 'Claw Game Cooker'],
];

const NO_ENERGY_PROCESSORS: ReadonlyArray<[string, string]> = [
  ['crafting_table', 'Crafting Table'],
  ['simmering_pot', 'Simmering Pot'],
  ['phonolfactory_table', 'Phonolfactory Table'],
  ['bouncy_brew_keg', 'Bouncy Brew Keg'],
  ['blazing_stove', 'Blazing Stove'],
  ['pickling_jar', 'Pickling Jar'],
  ['joy_wheel_loom', 'Joy Wheel Loom'],
  ['woodworking_bench', 'Woodworking Bench'],
  ['chimney_kiln', 'Chimney Kiln'],
  ['dance_pad_polisher', 'Dance Pad Polisher'],
  ['aniipod_maker', 'Aniipod Maker'],
];

export function getEmbeddedItems(): ProductionItem[] {
  const items: ProductionItem[] = [];
  const lvl1Worker = new Worker(1, false);

  // Farmland
  for (const row of parseCsvRows(EMBEDDED_CSVS.farmland ?? '')) {
    items.push({
      name: row.name,
      facility: 'Farmland',
      raw_materials: null,
      required_amount: null,
      cost: optNum(row.cost) ?? 0,
      sell_currency: 'coins',
      sell_value: optNum(row.sell_value) ?? 0,
      production_time: optNum(row.production_time) ?? 0,
      yield_amount: optNum(row.yield) ?? 1,
      energy: optNum(row.energy),
      facility_level: optNum(row.facility_level) ?? 1,
      module_requirement: parseModuleRequirement(row.module_requirement),
      workload: null,
      byproduct: null,
      environment: optStr(row.environment),
      season: null,
      crew: null,
    });
  }

  // Woodland
  for (const row of parseCsvRows(EMBEDDED_CSVS.woodland ?? '')) {
    const byp = optNum(row.byproduct_yield);
    items.push({
      name: row.name,
      facility: 'Woodland',
      raw_materials: null,
      required_amount: null,
      cost: optNum(row.cost) ?? 0,
      sell_currency: optStr(row.sell_currency) ?? 'coins',
      sell_value: optNum(row.sell_value) ?? 0,
      production_time: optNum(row.production_time) ?? 0,
      yield_amount: optNum(row.yield) ?? 1,
      energy: optNum(row.energy),
      facility_level: optNum(row.facility_level) ?? 1,
      module_requirement: parseModuleRequirement(row.module_requirement),
      workload: null,
      byproduct: byp !== null ? ['Wood Blocks', byp] : null,
      environment: optStr(row.environment),
      season: null,
      crew: null,
    });
  }

  // Mine
  for (const row of parseCsvRows(EMBEDDED_CSVS.mine ?? '')) {
    const workload = optNum(row.workload) ?? 0;
    const byp = optNum(row.byproduct_yield);
    items.push({
      name: row.name,
      facility: 'Mine',
      raw_materials: null,
      required_amount: null,
      cost: null,
      sell_currency: optStr(row.sell_currency) ?? 'coins',
      sell_value: optNum(row.sell_value) ?? 0,
      production_time: lvl1Worker.secondsFor(workload, 1, false),
      yield_amount: optNum(row.yield) ?? 1,
      energy: null,
      facility_level: optNum(row.facility_level) ?? 1,
      module_requirement: parseModuleRequirement(row.module_requirement),
      workload,
      byproduct: byp !== null ? ['Mineral Sand', byp] : null,
      environment: optStr(row.environment),
      season: null,
      crew: null,
    });
  }

  // Well + Aniimo Materials
  const gatheringCsvs: ReadonlyArray<[string, string]> = [
    ['well', 'Well'],
    ...ANIIMO_MATERIAL_CSVS,
  ];
  for (const [key, facilityName] of gatheringCsvs) {
    for (const row of parseCsvRows(EMBEDDED_CSVS[key] ?? '')) {
      const workload = optNum(row.workload) ?? 0;
      items.push({
        name: row.name,
        facility: facilityName,
        raw_materials: null,
        required_amount: null,
        cost: null,
        sell_currency: optStr(row.sell_currency) ?? 'coins',
        sell_value: optNum(row.sell_value) ?? 0,
        production_time: lvl1Worker.secondsFor(workload, 1, false),
        yield_amount: optNum(row.yield) ?? 1,
        energy: null,
        facility_level: optNum(row.facility_level) ?? 1,
        module_requirement: parseModuleRequirement(row.module_requirement),
        workload,
        byproduct: null,
        environment: optStr(row.environment),
        season: null,
        crew: null,
      });
    }
  }

  // Processors with energy
  for (const [key, facilityName] of ENERGY_PROCESSORS) {
    for (const row of parseCsvRows(EMBEDDED_CSVS[key] ?? '')) {
      const rawMats = parseRawMaterials(row.raw_materials ?? '');
      const reqAmounts = parseRequiredAmounts(row.required_amount ?? '');
      const workload = optNum(row.workload);
      const prodTime = optNum(row.production_time);
      const time =
        workload !== null
          ? lvl1Worker.secondsFor(workload, 1, false)
          : prodTime ?? 0;
      items.push({
        name: row.name,
        facility: facilityName,
        raw_materials: rawMats,
        required_amount: reqAmounts,
        cost: null,
        sell_currency: optStr(row.sell_currency) ?? 'coins',
        sell_value: optNum(row.sell_value) ?? 0,
        production_time: time,
        yield_amount: 1,
        energy: optNum(row.energy),
        facility_level: optNum(row.facility_level) ?? 1,
        module_requirement: parseModuleRequirement(row.module_requirement),
        workload,
        byproduct: null,
        environment: null,
        season: null,
        crew: null,
      });
    }
  }

  // Processors without energy
  for (const [key, facilityName] of NO_ENERGY_PROCESSORS) {
    for (const row of parseCsvRows(EMBEDDED_CSVS[key] ?? '')) {
      const rawMats = parseRawMaterials(row.raw_materials ?? '');
      const reqAmounts = parseRequiredAmounts(row.required_amount ?? '');
      const workload = optNum(row.workload);
      const prodTime = optNum(row.production_time);
      const time =
        workload !== null
          ? lvl1Worker.secondsFor(workload, 1, false)
          : prodTime ?? 0;
      items.push({
        name: row.name,
        facility: facilityName,
        raw_materials: rawMats,
        required_amount: reqAmounts,
        cost: null,
        sell_currency: optStr(row.sell_currency) ?? 'coins',
        sell_value: optNum(row.sell_value) ?? 0,
        production_time: time,
        yield_amount: optNum(row.yield) ?? 1,
        energy: null,
        facility_level: optNum(row.facility_level) ?? 1,
        module_requirement: parseModuleRequirement(row.module_requirement),
        workload,
        byproduct: null,
        environment: null,
        season: null,
        crew: null,
      });
    }
  }

  addUncoveredVariants(items);
  applyWatering(items);
  return items;
}
