import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readEncryptedJsonFile } from '../src/db/vaultCrypto';

import { setActiveHighs, type HighsInstance } from '../src/optimizer/lpSolver';
import {
  getEmbeddedAniimoRequirements,
  getEmbeddedGrowerSteps,
  getEmbeddedItems,
  getEmbeddedSeasonItems,
} from '../src/optimizer/csvLoader';
import {
  PACE_UNIT,
  checkPlan,
  netRates,
  solveExact,
  takesTurns,
  targetRate,
  targetStreams,
  toProductionPlan,
  type ExactPlan,
  type LevelUp,
} from '../src/optimizer/exact';
import {
  AniimoLevels,
  Crew,
  FacilityCounts,
  MAX_ANIIMO_LEVEL,
  ModuleLevels,
  ProductionItem,
  SEASON_POINTS,
  Worker,
  crewVariants,
  workEfficiency,
} from '../src/optimizer/models';
import { calculateEfficiencies, findProductionPlan } from '../src/optimizer/optimizer';
import {
  prepareInput,
  runExactPipeline,
  runRankImprovements,
  runTimeToReach,
} from '../src/optimizer/preparedInput';
import { allocateTurnFacilities } from '../src/optimizer/turnJobs';
import { buildHomelandLayout, getHomelandPlotCells } from '../src/optimizer/layout';
import {
  FACILITIES,
  FACILITY_FOOTPRINTS,
  HOMELAND_PLOTS,
  HOMELAND_PLOT_SIZE,
  SPECIAL_RECIPES,
} from '../src/optimizer/facilityConfig';
import { adaptCatalogForOptimizer } from '../src/optimizer/catalogAdapter';
import {
  aggregateLevelUpRequirements,
  buildEvolutionStageInput,
  buildFullChainBreakdown,
  clampEvolutionLevels,
  summarizeEvolutionPlans,
} from '../src/optimizer/evolutionPlanner';
import {
  buildMachineStagePlanInput,
  summarizeMachinePlan,
} from '../src/optimizer/machinePlanner';
import {
  EVENT_MIN_HOME_LEVEL,
  withActiveEventCatalog,
} from '../src/optimizer/eventCatalog';
import {
  MAX_FOOD_ENERGY_CRAFT_UNITS,
  buildFoodEnergyByItemMap,
  selectBestFoodEnergyRecipe,
} from '../src/optimizer/foodEnergyPlanner';
import type { FacilityRecord, ItemRecord, RecipeRecord } from '../src/db/types';

async function initHighsForNode(): Promise<void> {
  const mjsPath = path.resolve(process.cwd(), 'public/vendor/highs/highs.mjs');
  const wasmPath = path.resolve(process.cwd(), 'public/vendor/highs/highs.wasm');
  const mod = await import(pathToFileURL(mjsPath).href);
  const highsFactory = (mod.default ?? mod) as (opts: {
    wasmBinary: Uint8Array;
    print?: () => void;
    printErr?: () => void;
  }) => Promise<HighsInstance>;
  const wasmBinary = new Uint8Array(fs.readFileSync(wasmPath));
  const instance = await highsFactory({
    wasmBinary,
    print: () => {},
    printErr: () => {},
  });
  setActiveHighs(instance);
}

function approxEq(actual: number, expected: number, tol = 1e-6, msg = ''): void {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg ? msg + ': ' : ''}expected ${expected} ± ${tol}, got ${actual}`,
  );
}

function solveAndCheck(
  items: ProductionItem[],
  counts: FacilityCounts,
  modules: ModuleLevels,
): ExactPlan {
  const plan = solveExact(
    items,
    'coins',
    counts,
    modules,
    { kind: 'Earn', floors: [] },
    { time_limit: 60 },
  );
  assert.ok(plan, 'exact plan should exist');
  assert.equal(plan.proven_optimal, true, 'plan must be proven optimal');
  const chk = checkPlan(plan, items, 'coins', counts, modules);
  assert.equal(chk.ok, true, `checkPlan failed: ${!chk.ok ? chk.error : ''}`);
  if (chk.ok) {
    approxEq(chk.earned, plan.rate_per_second, 1e-6, 'checkPlan earned');
  }
  const heuristic = findProductionPlan(items, 'coins', counts, modules, false)?.rate_per_second ?? 0;
  assert.ok(
    plan.rate_per_second >= heuristic - 1e-6,
    `exact ${plan.rate_per_second} below heuristic ${heuristic}`,
  );
  return plan;
}

function makeLevelUp(cost: Array<[string, number]>, stock: Array<[string, number]>): LevelUp {
  return { cost, stock };
}

function solveLevelUpCheck(
  items: ProductionItem[],
  counts: FacilityCounts,
  levelUp: LevelUp,
): { plan: ExactPlan; seconds: number } {
  const modules = new ModuleLevels();
  const fastest = solveExact(items, 'coins', counts, modules, { kind: 'LevelUp', levelUp }, { time_limit: 60 });
  assert.ok(fastest && fastest.proven_optimal && fastest.objective > 0, 'fastest level-up plan');
  const pace = fastest.objective;

  const plan = solveExact(
    items,
    'coins',
    counts,
    modules,
    { kind: 'EarnWhileLevelingUp', levelUp, pace },
    { time_limit: 60 },
  );
  assert.ok(plan && plan.proven_optimal, 'earning while leveling up plan');
  assert.ok((plan.pace ?? 0) >= pace * (1 - 2e-4), `pace ${plan.pace} below ${pace}`);
  const chk1 = checkPlan(plan, items, 'coins', counts, modules, levelUp);
  assert.equal(chk1.ok, true, `chk1 failed: ${!chk1.ok ? chk1.error : ''}`);

  const stocked = solveExact(
    items,
    'coins',
    counts,
    modules,
    { kind: 'StockUp', levelUp, pace, coins: plan.rate_per_second },
    { time_limit: 60 },
  );
  assert.ok(stocked && stocked.proven_optimal, 'stocked plan');
  assert.ok(stocked.rate_per_second >= plan.rate_per_second * (1 - 2e-3));
  const chk2 = checkPlan(stocked, items, 'coins', counts, modules, levelUp);
  assert.equal(chk2.ok, true, `chk2 failed: ${!chk2.ok ? chk2.error : ''}`);

  for (const [name, spare] of netRates(stocked, items)) {
    const sells = items.some((i) => i.name === name && i.sell_currency === 'coins' && i.sell_value > 0);
    assert.ok(!sells || spare < 1e-7, `${name}: ${spare}/sec left unsold`);
  }
  return { plan: stocked, seconds: PACE_UNIT / pace };
}

function makeCrew(members: Array<[number, Array<[string, number]>]>): Crew {
  return {
    members: members.map(([count, abilities]) => ({
      count,
      abilities: Object.fromEntries(abilities),
      personalities: [],
    })),
    residents: new Set([
      'Tidewhisper Sandcastle',
      'Dewy House',
      'Nimbus Bed',
      'Starfall Hammock',
      'Floral Windmill',
    ]),
    environment: {
      'Heat Furnace': 'Fire',
      'Cooling Unit': 'Ice',
      Sunlamp: 'Light',
    },
    personalities: {},
  };
}

function solveWithCrew(counts: FacilityCounts, crew: Crew): { plan: ExactPlan; items: ProductionItem[] } {
  const base = getEmbeddedItems();
  const requirements = getEmbeddedAniimoRequirements();
  const steps = getEmbeddedGrowerSteps();
  const items = crewVariants(base, crew, requirements, steps);
  const c = counts.clone();
  c.setCrew(crew);
  const modules = new ModuleLevels();
  const plan = solveExact(items, 'coins', c, modules, { kind: 'Earn', floors: [] }, { time_limit: 60 });
  assert.ok(plan && plan.proven_optimal, 'crew plan proven optimal');
  const chk = checkPlan(plan, items, 'coins', c, modules);
  assert.equal(chk.ok, true, `crew check failed: ${!chk.ok ? chk.error : ''}`);
  return { plan, items };
}

async function runTests(): Promise<void> {
  await initHighsForNode();
  const tests: Array<[string, () => void]> = [];
  const test = (name: string, fn: () => void) => tests.push([name, fn]);

  test('Worker speed formula matches core engine exactly', () => {
    approxEq(workEfficiency(1, 1, false), 1.0, 1e-12);
    approxEq(workEfficiency(2, 1, false), 3.0, 1e-12, 'processor +1 level = 3x');
    approxEq(workEfficiency(4, 1, false), 5.0, 1e-12, 'processor +3 levels = 5x');
    approxEq(workEfficiency(4, 1, true), 2.5, 1e-12, 'gathering lv4 vs req1');

    const w4 = new Worker(4, false);
    const w4Bonus = new Worker(4, true);
    approxEq(w4.speed(1, false), 5.0, 1e-12);
    approxEq(w4Bonus.speed(1, false), 5.0 * 1.2, 1e-12, 'personality 1.2x');
    approxEq(w4.secondsFor(1200, 1, false), 240, 1e-9);
    approxEq(w4Bonus.secondsFor(1200, 1, false), 200, 1e-9);
  });

  test('exact_picks_the_best_crop_on_its_own (wheat vs potato)', () => {
    const items = getEmbeddedItems();
    const counts = FacilityCounts.only([['Farmland', 6, 2]]);
    const plan = solveAndCheck(items, counts, new ModuleLevels());
    approxEq(plan.rate_per_second, (6 * 15) / 480, 1e-9);
    assert.equal(plan.units.get('potato'), 6);
  });

  test('exact_matches_the_hand_worked_rice_drink_plan', () => {
    const items = getEmbeddedItems();
    const counts = FacilityCounts.only([
      ['Farmland', 3, 3],
      ['Well', 4, 2],
      ['Carousel Mill', 2, 4],
    ]);
    const plan = solveAndCheck(items, counts, new ModuleLevels());
    const drinks = (((3 * 18) / 1800) / 18) / 2;
    const expected = drinks * (1860 - 24) + ((4 * 8) / 2250 - 16 * drinks) * 46;
    approxEq(plan.rate_per_second, expected, 1e-6);
    assert.equal(plan.units.get('rice_drink'), 1);
    assert.equal(plan.units.get('milled_rice'), 1);
    const shown = toProductionPlan(plan, items, 'coins', counts);
    const drink = shown.income_streams.find((s) => s.item_name === 'rice_drink');
    assert.ok(drink);
    approxEq(drink.rate_per_second, drinks * (1860 - 24), 1e-9);
  });

  test('exact_handles_environments_and_aniimo_speeds', () => {
    const items = getEmbeddedItems();
    const reqs = getEmbeddedAniimoRequirements();
    reqs.apply({ kind: 'Best', levels: new AniimoLevels(4) }, items);
    const counts = FacilityCounts.only([
      ['Farmland', 14, 4],
      ['Woodland', 8, 3],
      ['Mine', 4, 2],
      ['Well', 1, 1],
      ['Cooling Unit', 1, 1],
      ['Carousel Mill', 1, 2],
      ['Crafting Table', 1, 3],
      ['Jukebox Dryer', 1, 3],
      ['Claw Game Cooker', 1, 3],
      ['Phonolfactory Table', 1, 2],
      ['Dewy House', 1, 1],
      ['Tidewhisper Sandcastle', 1, 1],
    ]);
    const modules = new ModuleLevels({
      ecological_module: 2,
      kitchen_module: 2,
      resource_detector: 1,
      crafting_module: 2,
    });
    const plan = solveAndCheck(items, counts, modules);
    const shown = toProductionPlan(plan, items, 'coins', counts);
    for (const fac of ['Farmland', 'Woodland', 'Mine', 'Crafting Table', 'Jukebox Dryer']) {
      const rows = shown.coin_items
        .filter((s) => s.facility === fac)
        .reduce((sum, s) => sum + s.facility_count, 0);
      assert.equal(rows, counts.getCount(fac), `${fac} facility count conservation`);
    }
    const streamsSum = shown.income_streams.reduce((sum, s) => sum + s.rate_per_second, 0);
    approxEq(streamsSum, plan.rate_per_second, 1e-6);
    for (const stream of shown.income_streams) {
      assert.ok(stream.rate_per_second > 0, `${stream.item_name} positive profit`);
    }
  });

  test('exact_keeps_prioritized_byproducts_at_their_maximum', () => {
    const items = getEmbeddedItems();
    const counts = FacilityCounts.only([
      ['Woodland', 4, 2],
      ['Jukebox Dryer', 1, 2],
    ]);
    const modules = new ModuleLevels();
    const most = solveExact(
      items,
      'coins',
      counts,
      modules,
      { kind: 'MostOf', resource: 'Wood Blocks' },
      { time_limit: 60 },
    );
    assert.ok(most && most.proven_optimal && most.objective > 0);
    const plan = solveExact(
      items,
      'coins',
      counts,
      modules,
      { kind: 'Earn', floors: [['Wood Blocks', most.objective]] },
      { time_limit: 60 },
    );
    assert.ok(plan && plan.proven_optimal);
    let made = 0;
    for (const [name, rate] of plan.recipe_rates) {
      const it = items.find((i) => i.name === name);
      if (it?.byproduct && it.byproduct[0] === 'Wood Blocks') {
        made += rate * it.byproduct[1];
      }
    }
    assert.ok(made >= most.objective * (1 - 1e-5));
  });

  test('exact_grows_crops_without_their_environment (chestnut vs palm_bark & Heat Furnace)', () => {
    const items = getEmbeddedItems();
    const counts = FacilityCounts.only([['Woodland', 4, 4]]);
    const plan = solveAndCheck(items, counts, new ModuleLevels());
    approxEq(plan.rate_per_second, (4 * 653) / 2400, 1e-9);
    assert.equal(plan.units.get('chestnut__uncovered'), 4);
    assert.equal(plan.units.get('walnut__uncovered'), undefined);

    const warmed = FacilityCounts.only([
      ['Woodland', 4, 4],
      ['Heat Furnace', 1, 1],
    ]);
    const covered = solveAndCheck(items, warmed, new ModuleLevels());
    approxEq(covered.rate_per_second, (4 * 673) / 1800, 1e-9);
    assert.equal(covered.units.get('palm_bark'), 4);
  });

  test('exact_level_up_with_items_in_stock_is_only_coins', () => {
    const items = getEmbeddedItems();
    const counts = FacilityCounts.only([
      ['Farmland', 6, 2],
      ['Woodland', 3, 2],
      ['Mine', 2, 2],
    ]);
    const best = solveExact(
      items,
      'coins',
      counts,
      new ModuleLevels(),
      { kind: 'Earn', floors: [] },
      { time_limit: 60 },
    )!;
    const { plan, seconds } = solveLevelUpCheck(
      items,
      counts,
      makeLevelUp(
        [
          ['coins', 69000],
          ['rough_lumber', 290],
          ['coarse_sifted_ore', 360],
        ],
        [
          ['coins', 9000],
          ['rough_lumber', 300],
          ['coarse_sifted_ore', 400],
        ],
      ),
    );
    const expected = 60000 / best.rate_per_second;
    approxEq(seconds, expected, expected * 1e-4);
    approxEq(plan.rate_per_second, best.rate_per_second, 1e-6);
  });

  test('exact_level_up_takes_turns_on_one_bench + allocateTurnFacilities physical slots', () => {
    const items = getEmbeddedItems();
    const counts = FacilityCounts.only([
      ['Farmland', 6, 2],
      ['Woodland', 3, 2],
      ['Mine', 2, 2],
      ['Woodworking Bench', 1, 2],
      ['Chimney Kiln', 1, 2],
    ]);
    const lu = makeLevelUp(
      [
        ['coins', 680000],
        ['standard_planks', 320],
        ['sintered_ore_brick', 350],
      ],
      [],
    );
    const { plan } = solveLevelUpCheck(items, counts, lu);
    for (const name of [
      'rough_lumber',
      'standard_planks',
      'coarse_sifted_ore',
      'sintered_ore_brick',
    ]) {
      assert.equal(plan.units.get(name), 1, `${name} takes turns`);
    }
    const shown = toProductionPlan(plan, items, 'coins', counts);
    const planks = shown.coin_items.find((s) => s.item_name === 'standard_planks')!;
    assert.ok(planks.reason.includes('takes turns with rough_lumber'));
    const benchBusy = shown.coin_items
      .filter((s) => s.facility === 'Woodworking Bench')
      .reduce((sum, s) => sum + (s.busy_units ?? 0), 0);
    assert.ok(benchBusy <= 1 + 1e-6, `Bench busy ${benchBusy}`);

    const slots = allocateTurnFacilities(
      shown.coin_items,
      (fac) => counts.getCount(fac),
      (step) => {
        if (step.status !== 'producing' || !step.item_name) return false;
        const it = items.find((i) => i.name === step.item_name);
        return it ? takesTurns(it) : false;
      },
    );
    assert.equal(slots.get('Woodworking Bench')?.length, 1);
  });

  test('exact_season_currency_budget_caps_seeds & season_points priority', () => {
    const items = getEmbeddedItems();
    const season = getEmbeddedSeasonItems();
    for (const s of season) {
      if (s.season) s.season.currency_per_day = 60;
    }
    const all = [...items, ...season];
    const counts = FacilityCounts.only([['Farmland', 6, 2]]);
    const plan = solveAndCheck(all, counts, new ModuleLevels());
    const grow = all.find((i) => i.name === 'moondew_radish')!.production_time;
    const potatoTime = all.find((i) => i.name === 'potato')!.production_time;
    const expected = (15 * 8 * 74) / PACE_UNIT + (5 * (2 * 8 - 1)) / potatoTime;
    approxEq(plan.rate_per_second, expected, 1e-9);
    approxEq(grow, 1800, 1e-9);

    const allUnlimited = [...getEmbeddedItems(), ...getEmbeddedSeasonItems()];
    const countsPts = FacilityCounts.only([
      ['Farmland', 6, 2],
      ['Simmering Pot', 1, 1],
      ['Tidewhisper Sandcastle', 1, 1],
    ]);
    const mostPts = solveExact(
      allUnlimited,
      SEASON_POINTS,
      countsPts,
      new ModuleLevels(),
      { kind: 'Earn', floors: [] },
      { time_limit: 60 },
    )!;
    assert.equal(mostPts.proven_optimal, true);
    approxEq(mostPts.rate_per_second, (6 * 8) / grow, 1e-9);
    const streams = targetStreams(mostPts, allUnlimited, SEASON_POINTS);
    const streamSum = streams.reduce((s, [r]) => s + r, 0);
    approxEq(streamSum, targetRate(mostPts, allUnlimited, SEASON_POINTS), 1e-12);
  });

  test('exact_uses_the_fewest_environment_buildings', () => {
    const items = getEmbeddedItems();
    const counts = FacilityCounts.only([
      ['Farmland', 3, 5],
      ['Heat Furnace', 2, 1],
    ]);
    const plan = solveAndCheck(items, counts, new ModuleLevels());
    assert.equal(plan.units.get('sugarcane'), 3);
    const buildings =
      plan.environment.reduce((s, e) => s + e.count, 0) +
      2 * plan.pairs.reduce((s, p) => s + p.count, 0);
    assert.equal(buildings, 1);
  });

  test('crew_one_aniimo_works_one_day + crew_staffs_environment + unwatered + residents', () => {
    const mineCounts = FacilityCounts.only([['Mine', 4, 3]]);
    const { plan: one } = solveWithCrew(mineCounts, makeCrew([[1, [['Earth', 4]]]]));
    const { plan: four } = solveWithCrew(mineCounts, makeCrew([[4, [['Earth', 4]]]]));
    approxEq(one.rate_per_second * 4, four.rate_per_second, 1e-9);

    const farmFurnace = FacilityCounts.only([
      ['Farmland', 3, 5],
      ['Heat Furnace', 1, 1],
    ]);
    const farmer: Array<[string, number]> = [
      ['Earth', 1],
      ['Grass', 1],
      ['Dark', 1],
    ];
    const { plan: withoutFire } = solveWithCrew(farmFurnace, makeCrew([[1, farmer]]));
    assert.equal(withoutFire.environment.length, 0);
    const { plan: withFire } = solveWithCrew(
      farmFurnace,
      makeCrew([
        [1, farmer],
        [1, [['Fire', 1]]],
      ]),
    );
    assert.equal(withFire.environment.reduce((s, e) => s + e.count, 0), 1);
    assert.equal(withFire.staffing.length, 1);
    assert.equal(withFire.staffing[0][1], 1);
    assert.ok(withFire.rate_per_second > withoutFire.rate_per_second);

    const farm6 = FacilityCounts.only([['Farmland', 6, 2]]);
    const { plan: dry } = solveWithCrew(farm6, makeCrew([[1, farmer]]));
    const { plan: wet } = solveWithCrew(
      farm6,
      makeCrew([
        [1, farmer],
        [1, [['Water', 1]]],
      ]),
    );
    approxEq(dry.rate_per_second, (6 * 15) / 640, 1e-9);
    approxEq(wet.rate_per_second, (6 * 15) / 480, 1e-9);

    const sandCounts = FacilityCounts.only([['Tidewhisper Sandcastle', 2, 1]]);
    const countSand = (p: ExactPlan, its: ProductionItem[]) =>
      [...p.units.entries()]
        .filter(([n]) => its.some((i) => i.name === n && i.facility === 'Tidewhisper Sandcastle'))
        .reduce((s, [, c]) => s + c, 0);
    const { plan: oneSand, items: s1 } = solveWithCrew(sandCounts, makeCrew([[1, [['Leisure', 2]]]]));
    const { plan: twoSand, items: s2 } = solveWithCrew(sandCounts, makeCrew([[2, [['Leisure', 2]]]]));
    assert.equal(countSand(oneSand, s1), 1);
    assert.equal(countSand(twoSand, s2), 2);
  });

  test('runExactPipeline + runTimeToReach + runRankImprovements + buildHomelandLayout', () => {
    const baseInput = {
      currency: 'coins',
      facilities: {
        Farmland: [{ count: 6, level: 2 }],
        Woodland: [{ count: 3, level: 2 }],
        Mine: [{ count: 2, level: 2 }],
      },
      modules: { ecological_module: 1 },
      aniimo: 'best',
      prioritize_byproducts: false,
      priorities: ['Wood Blocks'],
      season: false,
    };
    const res = runExactPipeline(baseInput);
    assert.equal(res.plan.success, true);
    assert.equal(res.plan.solver_mode, 'exact_proven');
    assert.equal(res.plan.proven_optimal, true);
    assert.ok(res.plan.priorities.length === 1);
    assert.ok(res.plan.bottlenecks && res.plan.bottlenecks.length > 0);

    const goal = runTimeToReach({ plan: res.plan, target: 10000, current: 0 });
    assert.equal(goal.success, true);
    assert.ok(goal.total_time_seconds > 0);
    assert.ok(goal.seed_requirements.length > 0);

    const candidateInput = {
      ...baseInput,
      facilities: {
        ...baseInput.facilities,
        Farmland: [{ count: 8, level: 2 }],
      },
    };
    const ranked = runRankImprovements({
      measure: 'Wood Blocks',
      base: baseInput,
      candidates: [candidateInput],
      baseTop: res.firstMeasure,
    });
    assert.equal(ranked.length, 2);
    assert.equal(ranked[0].index, -1);
    assert.equal(ranked[1].index, 0);

    const layout = buildHomelandLayout({
      coinItems: res.plan.coin_items,
      environmentAssignments: res.plan.environment_assignments,
      facilitiesInput: baseInput.facilities,
      footprints: FACILITY_FOOTPRINTS,
      facilityNames: FACILITIES.map((f) => f.name),
      turnAllocations: new Map(),
      needsEnvironmentFn: () => false,
      cells: getHomelandPlotCells(HOMELAND_PLOTS, HOMELAND_PLOT_SIZE, 16),
    });
    assert.ok(layout.usedPlots > 0);
    assert.equal(layout.unplaced.length, 0);
  });

  test('catalogAdapter detects v1.5.1 discrepancies & respects strict_catalog mode', () => {
    const rawItems = readEncryptedJsonFile<{ records: ItemRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/items.enc'),
    ).records;
    const rawRecipes = readEncryptedJsonFile<{ records: RecipeRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/recipes.enc'),
    ).records;
    const rawFacilities = readEncryptedJsonFile<{ records: FacilityRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/facilities.enc'),
    ).records;

    const integrated = adaptCatalogForOptimizer({
      mode: 'integrated',
      items: rawItems,
      recipes: rawRecipes,
      facilities: rawFacilities,
    });
    assert.ok(integrated.baseItems.length > 100);
    assert.ok(integrated.seasonItems.length > 5);
    assert.ok(
      integrated.discrepancies.some((d) => d.id === 'potato' && d.field === 'sell_price'),
      'should disclose potato sell_price discrepancy (catalog 10 vs baseline 8)',
    );
    assert.ok(integrated.displayNames['rice_drink'], 'should provide English display name');

    const strict = adaptCatalogForOptimizer({
      mode: 'strict_catalog',
      items: rawItems,
      recipes: rawRecipes,
      facilities: rawFacilities,
    });
    assert.ok(strict.incompleteRecords.length > 0, 'strict mode discloses incomplete records honestly');
    assert.ok(strict.baseItems.length > 0);
  });

  test('exact craft_specific_item priority (item:<id>) maximizes item rate then bonus coins', () => {
    const res = runExactPipeline({
      currency: 'coins',
      facilities: {
        Farmland: [{ count: 3, level: 3 }],
        Well: [{ count: 4, level: 2 }],
        'Carousel Mill': [{ count: 2, level: 4 }],
        Woodland: [{ count: 2, level: 2 }],
      },
      modules: {},
      aniimo: 'best',
      priorities: ['item:rice_drink'],
      prioritize_byproducts: false,
      season: false,
    });
    assert.equal(res.plan.success, true);
    assert.equal(res.plan.proven_optimal, true);
    assert.equal(res.plan.priorities.length, 1);
    assert.equal(res.plan.priorities[0].target, 'item:rice_drink');
    assert.ok(res.plan.priorities[0].per_second > 0, 'should produce rice_drink at positive rate');
    assert.ok(res.plan.rate_per_second > 0, 'spare Woodland & water should earn bonus coins');
  });

  test('evolution planner aggregates Lv 10->11 requirements and extracts Farmland/Woodland rows', () => {
    const reqs = aggregateLevelUpRequirements(10, 11);
    assert.equal(reqs.coins, 680000);
    assert.equal(reqs.woodRawTotal, 320 * 64);
    assert.equal(reqs.stoneRawTotal, 350 * 64);

    const stageInput = buildEvolutionStageInput({ atLevel: 10, targetNextLevel: 11 });
    assert.ok(stageInput);
    const res = runExactPipeline(stageInput.planInput);
    assert.equal(res.plan.success, true);
    assert.equal(res.plan.proven_optimal, true);

    const catalog = adaptCatalogForOptimizer({
      mode: 'integrated',
      items: [],
      recipes: [],
      facilities: [],
    });
    const summary = summarizeEvolutionPlans({
      stages: [{ fromLevel: 10, toLevel: 11, plan: res.plan }],
      catalog,
      farmlandCountAtStart: 22,
      woodlandCountAtStart: 11,
      mineCountAtStart: 5,
    });
    assert.ok(summary.totalSeconds > 0);
    assert.ok(summary.farmlandRows.length > 0, 'should extract active Farmland rows');
    assert.ok(summary.woodlandRows.length > 0, 'should extract active Woodland rows');
    assert.ok(summary.mineRows.length > 0, 'should extract active Mine rows');
    assert.ok(summary.totalCycles > 0);
    for (const row of summary.farmlandRows) {
      assert.ok(
        row.explanation.downstreamProducts.length > 0 || row.explanation.directForLevelUp,
        `Farmland ${row.itemId} should explain downstream product/coins or upgrade usage`,
      );
      if (row.explanation.downstreamProducts.length > 0) {
        assert.ok(
          row.explanation.downstreamProducts[0].coinsGenerated > 0,
          `Farmland ${row.itemId} downstream product should report positive coins generated`,
        );
      }
    }
    for (const row of summary.woodlandRows) {
      assert.ok(row.explanation.woodBlocksTotal > 0, `Woodland ${row.itemId} should report Wood Blocks`);
      assert.ok(
        row.explanation.woodTargets.includes('standard_planks'),
        `Woodland ${row.itemId} should link to standard_planks requirement`,
      );
    }
    for (const row of summary.mineRows) {
      assert.ok(row.explanation.mineralSandTotal > 0, `Mine ${row.itemId} should report Mineral Sand`);
      assert.ok(
        row.explanation.stoneTargets.includes('sintered_ore_brick'),
        `Mine ${row.itemId} should link to sintered_ore_brick requirement`,
      );
    }
  });

  test('evolution planner Lv 14->15 maximizes Wood/Sand, reaches min pace, and activates all 10 coin processors', () => {
    const stageInput = buildEvolutionStageInput({ atLevel: 14, targetNextLevel: 15 });
    assert.ok(stageInput);
    const res = runExactPipeline(stageInput.planInput);
    assert.equal(res.plan.success, true);
    assert.equal(res.plan.proven_optimal, true);
    assert.equal(res.plan.solver_mode, 'exact_proven');

    const levelUpSec = res.plan.level_up?.seconds ?? 0;
    assert.ok(levelUpSec > 319000 && levelUpSec < 320000, `Expected ~88.76h min time, got ${levelUpSec}s`);

    const woodland = res.plan.coin_items.filter((s) => s.facility === 'Woodland' && s.status === 'producing');
    assert.equal(woodland.length, 1);
    assert.equal(woodland[0].item_name, 'coconut');
    assert.equal(woodland[0].busy_units ?? woodland[0].facility_count, 15);

    const mine = res.plan.coin_items.filter((s) => s.facility === 'Mine' && s.status === 'producing');
    assert.equal(mine.length, 1);
    assert.equal(mine[0].item_name, 'copper_ore');
    assert.equal(mine[0].busy_units ?? mine[0].facility_count, 7);

    const expectedCoinProcessors = [
      'Blazing Stove',
      'Bouncy Brew Keg',
      'Carousel Mill',
      'Claw Game Cooker',
      'Crafting Table',
      'Joy Wheel Loom',
      'Jukebox Dryer',
      'Phonolfactory Table',
      'Pickling Jar',
      'Simmering Pot',
    ];
    for (const fac of expectedCoinProcessors) {
      const active = res.plan.coin_items.some((s) => s.facility === fac && s.status === 'producing');
      assert.equal(active, true, `Expected ${fac} to stay active at Lv 14->15`);
    }

    const catalog = adaptCatalogForOptimizer({
      mode: 'integrated',
      items: [],
      recipes: [],
      facilities: [],
    });
    const summary = summarizeEvolutionPlans({
      stages: [{ fromLevel: 14, toLevel: 15, plan: res.plan }],
      catalog,
      farmlandCountAtStart: 30,
      woodlandCountAtStart: 15,
      mineCountAtStart: 7,
    });
    assert.ok(summary.farmlandRows.some((r) => r.itemId === 'ginseng'));
    assert.ok(summary.mineRows.some((r) => r.itemId === 'copper_ore'));
    for (const row of summary.farmlandRows) {
      assert.ok(
        row.explanation.downstreamProducts.length > 0,
        `Farmland ${row.itemId} should report downstream products`,
      );
    }
  });

  test('pools normal and quick_ variants for required_items and MILP constraints', () => {
    const res = runExactPipeline({
      currency: 'coins',
      facilities: {
        Farmland: [{ count: 4, level: 4 }],
        'Carousel Mill': [{ count: 1, level: 1 }],
      },
      required_items: ['wheat'],
      exclude: [],
    });
    assert.equal(res.plan.success, true);
    const wheatPrio = res.plan.priorities.find((p) => p.target === 'item:wheat');
    assert.ok(wheatPrio && wheatPrio.per_second > 0, 'wheat priority should report production rate');
    const producedWheat = wheatPrio.items.some(
      ([name, rate]) => (name === 'wheat' || name === 'quick_wheat') && rate > 0,
    );
    assert.equal(producedWheat, true, 'should pool quick_wheat and normal wheat into item:wheat');
  });

  test('heuristic calculateEfficiencies picks fastest normal vs quick_ raw variant', () => {
    const items = getEmbeddedItems();
    const counts = FacilityCounts.only([
      ['Farmland', 4, 8],
      ['Well', 2, 6],
      ['Carousel Mill', 1, 3],
      ['Pickling Jar', 1, 6],
    ]);
    const modules = new ModuleLevels({
      ecological_module: 4,
      resource_detector: 4,
      crafting_module: 4,
      kitchen_module: 4,
    });
    const effs = calculateEfficiencies(items, 'coins', counts, modules);

    const wheatmeal = effs.find((e) => e.item.name === 'wheatmeal');
    assert.ok(wheatmeal, 'wheatmeal should be evaluated');
    assert.ok(
      wheatmeal.facility_demand.some(([, itemName]) => itemName === 'quick_wheat'),
      'should choose quick_wheat (168/h) over normal wheat (100/h)',
    );

    const sorghumMash = effs.find((e) => e.item.name === 'sorghum_fermented_mash');
    assert.ok(sorghumMash, 'sorghum_fermented_mash should be evaluated');
    assert.ok(
      sorghumMash.facility_demand.some(([, itemName]) => itemName === 'snowmelt_cold_spring'),
      'should choose normal snowmelt_cold_spring (32/h) over slower quick_snowmelt_cold_spring (18/h)',
    );
  });

  test('exclude filters both normal and quick_ symmetrically without excluding premium or special variants', () => {
    const prepWheat = prepareInput({
      currency: 'coins',
      facilities: {
        Farmland: [{ count: 4, level: 4 }],
      },
      exclude: ['wheat', 'potato'],
    });
    const names = new Set(prepWheat.items.map((i) => i.name));
    assert.equal(names.has('wheat'), false, 'wheat should be excluded');
    assert.equal(names.has('quick_wheat'), false, 'quick_wheat should also be excluded');
    assert.equal(names.has('potato'), false, 'potato should be excluded');
    assert.equal(names.has('quick_potato'), false, 'quick_potato should also be excluded');
    assert.equal(names.has('premium_wheat'), true, 'premium_wheat should remain distinct and included');
    assert.equal(names.has('special_potato'), true, 'special_potato should remain distinct and included');

    const prepQuickOnly = prepareInput({
      currency: 'coins',
      facilities: {
        Farmland: [{ count: 4, level: 4 }],
      },
      exclude: ['quick_wheat'],
    });
    const qNames = new Set(prepQuickOnly.items.map((i) => i.name));
    assert.equal(qNames.has('wheat'), false, 'excluding quick_wheat should also exclude normal wheat');
    assert.equal(qNames.has('quick_wheat'), false, 'quick_wheat should be excluded');
  });

  test('season_crop_limits caps event crop plots/batch & cycles/day and SPECIAL_RECIPES classifies honey_coffee_bread', () => {
    assert.equal(
      SPECIAL_RECIPES.some((r) => r.name === 'honey_coffee_bread' && r.facility === 'Claw Game Cooker'),
      true,
      'honey_coffee_bread should be classified as a purchased/special recipe',
    );

    const limited = runExactPipeline({
      currency: 'season_points',
      facilities: {
        Farmland: [{ count: 12, level: 4 }],
      },
      modules: {},
      aniimo: 'best',
      season: true,
      season_crop_limits: {
        pinePlots: 2,
        gingerPlots: 1,
        cyclesPerDay: 3,
      },
    });
    assert.equal(limited.plan.success, true);
    assert.equal(limited.plan.proven_optimal, true);

    const pineUnits = limited.plan.coin_items
      .filter((s) => (s.item_name ?? '').replace(/__uncovered$/, '') === 'ice_pine' && s.status === 'producing')
      .reduce((sum, s) => sum + (s.busy_units ?? s.facility_count), 0);
    const gingerUnits = limited.plan.coin_items
      .filter((s) => (s.item_name ?? '').replace(/__uncovered$/, '') === 'little_ginger' && s.status === 'producing')
      .reduce((sum, s) => sum + (s.busy_units ?? s.facility_count), 0);

    assert.ok(pineUnits <= 2 + 1e-4, `ice_pine plots ${pineUnits} should not exceed pinePlots=2`);
    assert.ok(gingerUnits <= 1 + 1e-4, `little_ginger plots ${gingerUnits} should not exceed gingerPlots=1`);
  });

  test('season=true obligatorily reserves requested plots per event crop and yields exact harvests', () => {
    const starfrostCatalog = adaptCatalogForOptimizer({
      mode: 'integrated',
      items: [],
      recipes: [],
      facilities: [],
    });
    const reserved = runExactPipeline(
      {
        currency: 'coins',
        facilities: {
          Farmland: [{ count: 10, level: 4 }],
          Woodland: [{ count: 10, level: 4 }],
          Sunlamp: [{ count: 1, level: 1 }],
        },
        modules: {},
        aniimo: 'best',
        season: true,
        season_crop_limits: {
          pinePlots: 4,
          gingerPlots: 4,
          cyclesPerDay: 6,
        },
      },
      {
        baseItems: starfrostCatalog.baseItems,
        seasonItems: starfrostCatalog.seasonItems,
        unverifiedList: starfrostCatalog.unverifiedList,
      },
    );
    assert.equal(reserved.plan.success, true);
    assert.equal(reserved.plan.proven_optimal, true);

    const pineSteps = reserved.plan.coin_items.filter(
      (s) => (s.item_name ?? '').replace(/__uncovered$/, '') === 'ice_pine' && s.status === 'producing',
    );
    const gingerSteps = reserved.plan.coin_items.filter(
      (s) => (s.item_name ?? '').replace(/__uncovered$/, '') === 'little_ginger' && s.status === 'producing',
    );

    const pineReservedPlots = pineSteps.reduce((sum, s) => sum + s.facility_count, 0);
    const gingerReservedPlots = gingerSteps.reduce((sum, s) => sum + s.facility_count, 0);
    assert.equal(pineReservedPlots, 4, 'should obligatorily reserve 4 Woodland plots for ice_pine');
    assert.equal(gingerReservedPlots, 4, 'should obligatorily reserve 4 Farmland plots for little_ginger');

    const pineDailyBatches = reserved.plan.income_streams
      .filter((s) => s.item_name.replace(/__uncovered$/, '') === 'ice_pine')
      .reduce((sum, s) => sum + (s.units_per_second * 86400) / 8, 0);
    const gingerDailyBatches = reserved.plan.income_streams
      .filter((s) => s.item_name.replace(/__uncovered$/, '') === 'little_ginger')
      .reduce((sum, s) => sum + (s.units_per_second * 86400) / 8, 0);
    assert.ok(
      Math.abs(pineDailyBatches - 24) < 0.05,
      `expected 4 plots * 6 cycles/day = 24 harvests/day for ice_pine, got ${pineDailyBatches}`,
    );
    assert.ok(
      Math.abs(gingerDailyBatches - 24) < 0.05,
      `expected 4 plots * 6 cycles/day = 24 harvests/day for little_ginger, got ${gingerDailyBatches}`,
    );
  });

  test('levelUpReport preserves surplus initialStock (ownedStock) into leftovers for next stage', () => {
    const result = runExactPipeline({
      currency: 'coins',
      facilities: {
        Farmland: [{ count: 4, level: 4 }],
        Woodland: [{ count: 2, level: 4 }],
        'Crafting Table': [{ count: 1, level: 1 }],
      },
      level_up: {
        cost: [
          ['coins', 100],
          ['wood_block', 3],
        ],
        stock: [['wood_block', 10]],
      },
    });
    assert.equal(result.plan.success, true);
    const woodLeft = result.plan.level_up?.leftovers.find(([name]) => name === 'wood_block');
    assert.ok(woodLeft && woodLeft[1] >= 7 - 1e-5, 'surplus wood_block from ownedStock should carry over cleanly');
  });

  test('EVENT_MIN_HOME_LEVEL=10 gates seasonal event activation in evolution stages', () => {
    assert.equal(EVENT_MIN_HOME_LEVEL, 10);
    const stageAt9 = buildEvolutionStageInput({
      atLevel: 9,
      targetNextLevel: 10,
      seasonEnabled: true,
    });
    assert.ok(stageAt9);
    assert.equal(
      stageAt9.planInput.season,
      false,
      'event must remain locked/disabled at Motorhome Lv. 9',
    );

    const stageAt10 = buildEvolutionStageInput({
      atLevel: 10,
      targetNextLevel: 11,
      seasonEnabled: true,
    });
    assert.ok(stageAt10);
    assert.equal(
      stageAt10.planInput.season,
      true,
      'event activates starting at Motorhome Lv. 10',
    );
  });

  test('selectBestFoodEnergyRecipe picks max food_energy unlocked recipe at 297x limit', () => {
    assert.equal(MAX_FOOD_ENERGY_CRAFT_UNITS, 297);

    const rawItems = readEncryptedJsonFile<{ records: ItemRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/items.enc'),
    ).records;
    const rawRecipes = readEncryptedJsonFile<{ records: RecipeRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/recipes.enc'),
    ).records;

    const foodMap = buildFoodEnergyByItemMap(rawItems, rawRecipes);
    assert.ok(foodMap.size > 0, 'vault items/recipes should expose food_energy values');
    for (const item of rawItems) {
      if (item.food_energy == null) {
        assert.equal(
          foodMap.has(item.id),
          false,
          `item ${item.id} without explicit food_energy must never fall back to energy_required`,
        );
      }
    }

    const catalog = adaptCatalogForOptimizer({
      mode: 'integrated',
      items: rawItems,
      recipes: rawRecipes,
      facilities: [],
    });

    const lv1Pick = selectBestFoodEnergyRecipe({
      homeLevel: 1,
      catalog,
      dbItems: rawItems,
      dbRecipes: rawRecipes,
    });
    assert.ok(lv1Pick, 'should find a Food Energy recipe at Lv. 1');
    assert.equal(lv1Pick.units, 297);
    assert.equal(lv1Pick.totalFoodEnergy, lv1Pick.foodEnergyPerUnit * 297);

    const lv4Pick = selectBestFoodEnergyRecipe({
      homeLevel: 4,
      catalog,
      dbItems: rawItems,
      dbRecipes: rawRecipes,
    });
    assert.ok(lv4Pick, 'should find a Food Energy recipe at Lv. 4');
    assert.equal(lv4Pick.units, 297);
    assert.ok(
      lv4Pick.foodEnergyPerUnit >= lv1Pick.foodEnergyPerUnit,
      'higher level should give at least as much Food Energy per unit',
    );

    const lv25Pick = selectBestFoodEnergyRecipe({
      homeLevel: 25,
      catalog,
      dbItems: rawItems,
      dbRecipes: rawRecipes,
    });
    assert.ok(lv25Pick, 'should find a Food Energy recipe at Lv. 25');
    assert.equal(lv25Pick.units, 297);
    assert.ok(
      lv25Pick.foodEnergyPerUnit > lv4Pick.foodEnergyPerUnit,
      'Lv. 25 should unlock a strictly stronger Food Energy recipe than Lv. 4',
    );
  });

  test('buildFullChainBreakdown returns all 6 wood & stone stages with cascading counts and Já possuo deduction', () => {
    const reqs = aggregateLevelUpRequirements(10, 11);
    const woodEmpty = buildFullChainBreakdown('wood', reqs, {});
    assert.equal(woodEmpty.length, 6, 'must list all 6 wood stages');
    assert.deepEqual(
      woodEmpty.map((s) => s.id),
      [
        'wood_block',
        'rough_lumber',
        'standard_planks',
        'laminated_beams',
        'densified_timber_component',
        'faux_wood_frame',
      ],
    );
    assert.deepEqual(
      woodEmpty.map((s) => s.ratioFromPrev),
      [1, 8, 8, 8, 4, 4],
    );

    // At Lv 10->11, target is 320 standard_planks -> 320 * 8 = 2560 rough_lumber -> 2560 * 8 = 20480 wood_block
    assert.equal(woodEmpty[2].directGrossQuantity, 320);
    assert.equal(woodEmpty[2].pipelineRemainingQuantity, 320);
    assert.equal(woodEmpty[1].pipelineRemainingQuantity, 320 * 8);
    assert.equal(woodEmpty[0].pipelineRemainingQuantity, 320 * 64);

    // Deduct 100 standard_planks + 160 rough_lumber via "Já possuo"
    const woodWithStock = buildFullChainBreakdown('wood', reqs, {
      standard_planks: 100,
      rough_lumber: 160,
    });
    assert.equal(woodWithStock[2].pipelineRemainingQuantity, 220);
    assert.equal(woodWithStock[1].pipelineRemainingQuantity, 220 * 8 - 160);
    assert.equal(woodWithStock[0].pipelineRemainingQuantity, (220 * 8 - 160) * 8);

    const stoneEmpty = buildFullChainBreakdown('stone', reqs, {});
    assert.equal(stoneEmpty.length, 6, 'must list all 6 stone stages');
    assert.deepEqual(
      stoneEmpty.map((s) => s.id),
      [
        'mineral_sand',
        'coarse_sifted_ore',
        'sintered_ore_brick',
        'refined_ore',
        'microcrystalline_ore_plate',
        'ceramoclast_component',
      ],
    );
    assert.equal(stoneEmpty[2].directGrossQuantity, 350);
    assert.equal(stoneEmpty[0].pipelineRemainingQuantity, 350 * 64);
  });

  test('evolution planner Lv 19->20 and 20->21 with 297x Food Energy recipe solves cleanly via turn_roots', () => {
    const rawItems = readEncryptedJsonFile<{ records: ItemRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/items.enc'),
    ).records;
    const rawRecipes = readEncryptedJsonFile<{ records: RecipeRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/recipes.enc'),
    ).records;
    const rawFacilities = readEncryptedJsonFile<{ records: FacilityRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/facilities.enc'),
    ).records;
    const catalog = adaptCatalogForOptimizer({
      mode: 'integrated',
      items: rawItems,
      recipes: rawRecipes,
      facilities: rawFacilities,
    });
    const overrides = {
      baseItems: catalog.baseItems,
      seasonItems: catalog.seasonItems,
      unverifiedList: catalog.unverifiedList,
    };

    for (const atLevel of [19, 20]) {
      const stage = buildEvolutionStageInput({
        atLevel,
        targetNextLevel: atLevel + 1,
        extraRequiredItems: [['premium_berry_chocolate_coconut_pudding', MAX_FOOD_ENERGY_CRAFT_UNITS]],
      });
      assert.ok(stage, `stage ${atLevel}->${atLevel + 1} should build`);
      assert.ok(
        stage.planInput.turn_roots?.includes('premium_berry_chocolate_coconut_pudding'),
        'stage should propagate Food Energy item into turn_roots',
      );
      const res = runExactPipeline(stage.planInput, overrides);
      assert.equal(res.plan.success, true, `Lv ${atLevel}->${atLevel + 1} should solve`);
      assert.notEqual(
        res.plan.level_up_note,
        'unreachable',
        `Lv ${atLevel}->${atLevel + 1} must not be unreachable`,
      );
      assert.ok(
        (res.plan.level_up?.seconds ?? 0) > 0,
        `Lv ${atLevel}->${atLevel + 1} should compute positive upgrade seconds`,
      );
    }
  });

  test('ice_pine gives 122 Wood Blocks byproduct across withActiveEventCatalog, catalogAdapter, and summarizeEvolutionPlans', () => {
    const rawItems = readEncryptedJsonFile<{ records: ItemRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/items.enc'),
    ).records;
    const rawRecipes = readEncryptedJsonFile<{ records: RecipeRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/recipes.enc'),
    ).records;
    const rawFacilities = readEncryptedJsonFile<{ records: FacilityRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/facilities.enc'),
    ).records;

    const synced = withActiveEventCatalog({
      items: rawItems,
      recipes: rawRecipes,
      events: [],
    });
    const pineRecipe = synced.recipes.find((r) => r.id === 'woodland__ice_pine');
    assert.ok(pineRecipe, 'withActiveEventCatalog should provide woodland__ice_pine recipe');
    assert.deepEqual(
      pineRecipe.byproduct,
      { item_id: 'wood_block', quantity: 122 },
      'withActiveEventCatalog should enforce 122 wood_block byproduct on woodland__ice_pine',
    );

    const catalog = adaptCatalogForOptimizer({
      mode: 'integrated',
      items: synced.items,
      recipes: synced.recipes,
      facilities: rawFacilities,
    });
    const pineNormal = catalog.seasonItems.find((i) => i.name === 'ice_pine');
    assert.ok(pineNormal, 'ice_pine should exist in seasonItems');
    assert.equal(pineNormal.environment, 'Adequate');
    assert.deepEqual(pineNormal.byproduct, ['Wood Blocks', 122]);

    const stage = buildEvolutionStageInput({
      atLevel: 10,
      targetNextLevel: 11,
      seasonEnabled: true,
      seasonPlotLimits: { pinePlots: 4, gingerPlots: 4, cyclesPerDay: 6 },
    });
    assert.ok(stage);

    const res = runExactPipeline(stage.planInput, {
      baseItems: catalog.baseItems,
      seasonItems: catalog.seasonItems,
      unverifiedList: catalog.unverifiedList,
    });
    assert.equal(res.plan.success, true);

    const summary = summarizeEvolutionPlans({
      stages: [{ fromLevel: 10, toLevel: 11, plan: res.plan }],
      catalog,
      farmlandCountAtStart: stage.planInput.facilities.Farmland?.[0]?.count ?? 22,
      woodlandCountAtStart: stage.planInput.facilities.Woodland?.[0]?.count ?? 11,
      mineCountAtStart: stage.planInput.facilities.Mine?.[0]?.count ?? 5,
    });
    const pineRow = summary.woodlandRows.find((r) => r.itemId === 'ice_pine');
    assert.ok(pineRow, 'Woodland summary should include ice_pine when event is enabled at Lv 10');
    assert.equal(pineRow.plots, 4, 'ice_pine should reserve 4 Woodland plots');
    assert.equal(pineRow.woodPerPlot, 122, 'ice_pine should credit 122 Wood Blocks per plot');
    assert.equal(pineRow.woodPerCycle, 488, '4 plots of ice_pine should yield 488 Wood Blocks per cycle');
  });

  test('promoted 2026-12-12 items integrate cleanly and quick_petals pools with petals on Nimbus Bed Lv. 4', () => {
    const rawItems = readEncryptedJsonFile<{ records: ItemRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/items.enc'),
    ).records;
    const rawRecipes = readEncryptedJsonFile<{ records: RecipeRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/recipes.enc'),
    ).records;
    const rawFacilities = readEncryptedJsonFile<{ records: FacilityRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/facilities.enc'),
    ).records;

    const catalog = adaptCatalogForOptimizer({
      mode: 'integrated',
      items: rawItems,
      recipes: rawRecipes,
      facilities: rawFacilities,
    });

    const quickPetals = catalog.baseItems.find((i) => i.name === 'quick_petals');
    assert.ok(quickPetals, 'quick_petals should exist in adapted baseItems');
    assert.equal(quickPetals.facility, 'Nimbus Bed');
    assert.equal(quickPetals.facility_level, 4);
    assert.equal(quickPetals.yield_amount, 13);
    assert.equal(quickPetals.sell_value, 230);

    const premPerfume = catalog.baseItems.find((i) => i.name === 'premium_mixed_perfume');
    assert.ok(premPerfume, 'premium_mixed_perfume should exist in adapted baseItems');
    assert.deepEqual(premPerfume.module_requirement, ['crafting_module', 7]);

    const candiedOrange = catalog.baseItems.find((i) => i.name === 'candied_orange_flower');
    assert.ok(candiedOrange, 'candied_orange_flower should exist in adapted baseItems');
    assert.equal(candiedOrange.sell_value, 6950);

    const nimbusFac = FACILITIES.find((f) => f.name === 'Nimbus Bed');
    assert.equal(nimbusFac?.unlocks[4], 24, 'Nimbus Bed Lv. 4 should unlock at RV 24');

    const res = runExactPipeline(
      {
        currency: 'coins',
        facilities: {
          'Nimbus Bed': [{ count: 1, level: 4 }],
        },
        required_items: ['petals'],
      },
      {
        baseItems: catalog.baseItems,
        seasonItems: catalog.seasonItems,
        unverifiedList: catalog.unverifiedList,
      },
    );
    assert.equal(res.plan.success, true);
    const petalsPrio = res.plan.priorities.find((p) => p.target === 'item:petals');
    assert.ok(petalsPrio, 'item:petals priority should exist');
    assert.equal(
      petalsPrio.items.some(([name, rate]) => name === 'quick_petals' && rate > 0),
      true,
      'Nimbus Bed Lv. 4 should select quick_petals (13/cycle) to fulfill petals',
    );
  });

  test('accumulate_money profit mode solves Lv 15 and max Lv 25 purely for peak coin/hour rate', () => {
    const rawItems = readEncryptedJsonFile<{ records: ItemRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/items.enc'),
    ).records;
    const rawRecipes = readEncryptedJsonFile<{ records: RecipeRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/recipes.enc'),
    ).records;
    const rawFacilities = readEncryptedJsonFile<{ records: FacilityRecord[] }>(
      path.resolve(process.cwd(), 'data/vault/facilities.enc'),
    ).records;
    const catalog = adaptCatalogForOptimizer({
      mode: 'integrated',
      items: rawItems,
      recipes: rawRecipes,
      facilities: rawFacilities,
    });
    const overrides = {
      baseItems: catalog.baseItems,
      seasonItems: catalog.seasonItems,
      unverifiedList: catalog.unverifiedList,
    };

    assert.deepEqual(clampEvolutionLevels(15, 22, 'accumulate_money'), {
      fromLevel: 15,
      toLevel: 16,
    });
    assert.deepEqual(clampEvolutionLevels(25, 25, 'accumulate_money'), {
      fromLevel: 25,
      toLevel: 26,
    });

    // Compare Lv 15 upgrade mode vs profit mode
    const upgradeStage15 = buildEvolutionStageInput({
      objective: 'upgrade_motorhome',
      atLevel: 15,
      targetNextLevel: 16,
    });
    const profitStage15 = buildEvolutionStageInput({
      objective: 'accumulate_money',
      atLevel: 15,
      targetNextLevel: 16,
    });
    assert.ok(upgradeStage15 && profitStage15);
    assert.equal(profitStage15.planInput.prioritize_byproducts, false);
    assert.equal(profitStage15.planInput.activate_all_machines, false);
    assert.equal(profitStage15.planInput.level_up, null);

    const upgradeRes15 = runExactPipeline(upgradeStage15.planInput, overrides);
    const profitRes15 = runExactPipeline(profitStage15.planInput, overrides);
    assert.equal(profitRes15.plan.success, true);
    assert.ok(
      profitRes15.plan.rate_per_second > 0,
      'Profit mode Lv 15 must produce positive coins/sec',
    );
    assert.ok(
      profitRes15.plan.rate_per_second >= upgradeRes15.plan.rate_per_second - 1e-6,
      `Profit mode rate (${profitRes15.plan.rate_per_second}) should be >= upgrade mode rate (${upgradeRes15.plan.rate_per_second})`,
    );

    const profitSummary = summarizeEvolutionPlans({
      stages: [{ fromLevel: 15, toLevel: 16, plan: profitRes15.plan }],
      catalog,
      farmlandCountAtStart: profitStage15.planInput.facilities.Farmland?.[0]?.count ?? 22,
      woodlandCountAtStart: profitStage15.planInput.facilities.Woodland?.[0]?.count ?? 11,
      mineCountAtStart: profitStage15.planInput.facilities.Mine?.[0]?.count ?? 5,
      horizonSeconds: 3600,
    });
    assert.ok(profitSummary.totalCoinsPerHour > 0, 'Profit summary should report positive coins/h');
    assert.ok(profitSummary.topStreams.length > 0, 'Profit summary should include top profit streams');

    // Max Motorhome Lv 25 (only reachable/meaningful in profit mode)
    const machineInput25 = buildMachineStagePlanInput({
      objective: 'accumulate_money',
      atLevel: 25,
      targetNextLevel: 26,
      stock: [],
      maxAniimoLevel: MAX_ANIIMO_LEVEL,
      includePersonalityBonus: true,
    });
    assert.ok(machineInput25, 'Lv 25 should build valid machine plan input in profit mode');
    assert.equal(machineInput25.prioritize_byproducts, false);
    assert.equal(machineInput25.activate_all_machines, false);
    assert.equal(machineInput25.level_up, null);

    const profitRes25 = runExactPipeline(machineInput25, overrides);
    assert.equal(profitRes25.plan.success, true);
    assert.ok(profitRes25.plan.rate_per_second > 0, 'Profit mode Lv 25 should yield positive coins/sec');

    const machineSummary25 = summarizeMachinePlan({
      stages: [{ fromLevel: 25, toLevel: 26, plan: profitRes25.plan }],
      catalog,
      objective: 'accumulate_money',
      horizonSeconds: 86400,
      currentLevel: 25,
      desiredLevel: 26,
      maxAniimoLevel: MAX_ANIIMO_LEVEL,
      includePersonalityBonus: true,
    });
    assert.equal(machineSummary25.horizonHours, 24, '24h profit mode should set 24h horizon');
    assert.ok(
      machineSummary25.totalProfitPerHour > 0,
      '24h machine profit summary at Lv 25 should report positive coins/h',
    );
    assert.ok(
      machineSummary25.rows.some((r) => (r.profitUntilGoal ?? 0) > 0),
      '24h machine rows at Lv 25 should compute positive 24h coin profit',
    );

    // Profit mode should allocate idle Woodworking Benches & Chimney Kilns sequentially across unlocked stages
    const wbSteps15 = profitRes15.plan.coin_items.filter(
      (s) => s.facility === 'Woodworking Bench' && s.status === 'producing',
    );
    const ckSteps15 = profitRes15.plan.coin_items.filter(
      (s) => s.facility === 'Chimney Kiln' && s.status === 'producing',
    );
    assert.deepEqual(
      wbSteps15.map((s) => [s.item_name, s.facility_count]),
      [
        ['rough_lumber', 1],
        ['standard_planks', 1],
        ['laminated_beams', 1],
      ],
      'Lv 15 profit mode should dedicate 1 Woodworking Bench to each unlocked wood stage',
    );
    assert.deepEqual(
      ckSteps15.map((s) => [s.item_name, s.facility_count]),
      [
        ['coarse_sifted_ore', 1],
        ['sintered_ore_brick', 1],
        ['refined_ore', 1],
      ],
      'Lv 15 profit mode should dedicate 1 Chimney Kiln to each unlocked stone stage',
    );

    const wbRows25 = machineSummary25.rows.filter(
      (r) => r.facility === 'Woodworking Bench' && !r.isInactive,
    );
    const ckRows25 = machineSummary25.rows.filter(
      (r) => r.facility === 'Chimney Kiln' && !r.isInactive,
    );
    assert.equal(wbRows25.length, 5, 'Lv 25 profit mode should refine all 5 wood stages');
    assert.equal(ckRows25.length, 5, 'Lv 25 profit mode should refine all 5 stone stages');
    assert.equal(
      machineSummary25.rows.some(
        (r) => (r.facility === 'Woodworking Bench' || r.facility === 'Chimney Kiln') && r.isInactive,
      ),
      false,
      'Neither Woodworking Bench nor Chimney Kiln should be inactive in Lv 25 profit mode',
    );
    assert.ok(
      wbRows25.every((r) => r.profitKind === 'evolution' && r.unitsPerHour > 0),
      'All Woodworking Bench rows at Lv 25 should be tagged as evolution with positive rate',
    );
    assert.ok(
      machineSummary25.activeMachineUnits <= machineSummary25.totalOwnedMachineUnits,
      'Active machine units must never exceed owned machine units',
    );
  });

  let passed = 0;
  for (const [name, fn] of tests) {
    try {
      fn();
      console.log(`PASS  ${name}`);
      passed++;
    } catch (err) {
      console.error(`FAIL  ${name}`);
      console.error(err);
      process.exitCode = 1;
    }
  }
  console.log(`\n${passed}/${tests.length} optimizer tests passed.`);
}

void runTests();
