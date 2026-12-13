import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readEncryptedJsonFile } from '../src/db/vaultCrypto';
import type { EventRecord, FacilityRecord, ItemRecord, RecipeRecord } from '../src/db/types';
import { adaptCatalogForOptimizer } from '../src/optimizer/catalogAdapter';
import { setActiveHighs, type HighsInstance } from '../src/optimizer/lpSolver';
import {
  createDefaultStarWishState,
  getForcedItemIdsSignature,
  loadEventPrefs,
  loadStarWishState,
  mergeForcedItemIds,
  saveStarWishState,
} from '../src/optimizer/plannerCache';
import {
  STAR_WISH_CARD_TEMPLATES,
  STAR_WISH_DAILY_SELECTION_LIMIT,
  resolveStarWishCatalog,
  type StarWishTreeId,
} from '../src/optimizer/starWishCatalog';
import {
  buildFacilityCapsFromSetup,
  computeStarWishPlanAnalysis,
  resolveAutoStarWishRequiredItems,
} from '../src/optimizer/starWishPlanner';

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

function loadVaultFixtures() {
  const itemsDoc = readEncryptedJsonFile<{ records: ItemRecord[] }>('data/vault/items.enc');
  const recipesDoc = readEncryptedJsonFile<{ records: RecipeRecord[] }>('data/vault/recipes.enc');
  const facilitiesDoc = readEncryptedJsonFile<{ records: FacilityRecord[] }>(
    'data/vault/facilities.enc',
  );
  const eventsDoc = readEncryptedJsonFile<{ records: EventRecord[] }>('data/vault/events.enc');

  const catalog = adaptCatalogForOptimizer({
    mode: 'integrated',
    verifiedOnly: false,
    items: itemsDoc.records,
    recipes: recipesDoc.records,
    facilities: facilitiesDoc.records,
    events: eventsDoc.records,
    itemMeta: new Map(),
    recipeMeta: new Map(),
  });

  return {
    dbItems: itemsDoc.records,
    dbRecipes: recipesDoc.records,
    dbFacilities: facilitiesDoc.records,
    catalog,
  };
}

async function runTests(): Promise<void> {
  await initHighsForNode();
  const { dbItems, dbRecipes, dbFacilities, catalog } = loadVaultFixtures();
  const defaultEventPrefs = loadEventPrefs();

  // 1. Strict 1-10 ordering & tree-exclusive catalog accuracy (no invented data)
  {
    const caps = buildFacilityCapsFromSetup(14);
    const cards = resolveStarWishCatalog({
      dbItems,
      dbRecipes,
      dbFacilities,
      catalog,
      homeLevel: 14,
      facilityCaps: caps,
    });

    const trees: StarWishTreeId[] = ['bola_de_pelucia', 'docinho', 'happot'];
    for (const treeId of trees) {
      const treeCards = cards.filter((c) => c.treeId === treeId);
      assert.equal(treeCards.length, 10, `${treeId} must have 10 cards`);
      assert.deepEqual(
        treeCards.map((c) => c.displayOrder),
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        `${treeId} card order must strictly remain 1..10`,
      );
      assert.equal(treeCards[0].linkedItemId, 'ice_pine');
      assert.equal(treeCards[0].quantityPerSelection, 100);
      assert.equal(treeCards[0].ticketsPerSelection, 25);

      assert.equal(treeCards[1].linkedItemId, 'little_ginger');
      assert.equal(treeCards[1].quantityPerSelection, 100);
      assert.equal(treeCards[1].ticketsPerSelection, 25);

      assert.equal(treeCards[2].linkedItemId, null);
      assert.equal(treeCards[2].quantityPerSelection, 188);
      assert.equal(treeCards[2].ticketsPerSelection, 20);
      assert.equal(treeCards[2].confirmationStatus, 'unconfirmed_catalog');
      assert.equal(treeCards[2].recipeKnown, false);

      assert.equal(treeCards[6].linkedItemId, 'nuts');
      assert.equal(treeCards[6].confirmationStatus, 'needs_confirmation');
      assert.equal(treeCards[6].quantityPerSelection, 100);
      assert.equal(treeCards[6].ticketsPerSelection, 25);
    }

    // Distinct tree-specific 4-6 & 8-10 items
    assert.deepEqual(
      cards
        .filter((c) => c.treeId === 'bola_de_pelucia' && [4, 5, 6, 8, 9, 10].includes(c.displayOrder))
        .map((c) => c.linkedItemId),
      [
        'gingerbread_man_stocking',
        'ginger_yellow_scarf',
        'pine_needle_coaster',
        'gingerbread_man_stocking',
        'ginger_yellow_scarf',
        'pine_needle_coaster',
      ],
    );
    assert.deepEqual(
      cards
        .filter((c) => c.treeId === 'docinho' && [4, 5, 6, 8, 9, 10].includes(c.displayOrder))
        .map((c) => c.linkedItemId),
      [
        'pine_needle_ginger_candy',
        'pine_needle_ginger_tea',
        'gingerbread_man',
        'pine_needle_ginger_candy',
        'pine_needle_ginger_tea',
        'gingerbread_man',
      ],
    );
    assert.deepEqual(
      cards
        .filter((c) => c.treeId === 'happot' && [4, 5, 6, 8, 9, 10].includes(c.displayOrder))
        .map((c) => c.linkedItemId),
      [
        'pine_needle_gingerbread_house',
        'pine_needle_wreath',
        'cedarwood_incense',
        'pine_needle_gingerbread_house',
        'pine_needle_wreath',
        'cedarwood_incense',
      ],
    );
    assert.equal(STAR_WISH_CARD_TEMPLATES.length, 30);
  }

  // 2. Default priority is 'balance'; reserves & inventory persist across priority changes
  {
    const def = createDefaultStarWishState();
    assert.equal(def.priorityMode, 'balance', 'Default priority mode must be balance');

    const withReserves = {
      ...def,
      ownedInventory: { ice_pine: 350, honey: 40 },
      resourceReserves: {
        honey: 'reserved_motorhome' as const,
        ice_pine: 'reserved_event' as const,
        nuts: 'do_not_use' as const,
      },
    };
    saveStarWishState(withReserves);
    saveStarWishState({ ...loadStarWishState(), priorityMode: 'prioritize_event' });
    const reloaded = loadStarWishState();
    assert.equal(reloaded.priorityMode, 'prioritize_event');
    assert.deepEqual(reloaded.resourceReserves, withReserves.resourceReserves);
    assert.deepEqual(reloaded.ownedInventory, withReserves.ownedInventory);
  }

  // 3. Unit vs selection cap enforcement + manual inventory on unconfirmed Estrela do Lar
  {
    const caps = buildFacilityCapsFromSetup(14);
    const cards = resolveStarWishCatalog({
      dbItems,
      dbRecipes,
      dbFacilities,
      catalog,
      homeLevel: 14,
      facilityCaps: caps,
    });
    const baseState = createDefaultStarWishState();
    const state = {
      ...baseState,
      selectionsUsedToday: 7, // only 3 remaining out of 10
      dailyTicketGoal: 200,
    };
    const res = computeStarWishPlanAnalysis({
      cards,
      state,
      homeLevel: 14,
      desiredHomeLevel: 15,
      facilityCaps: caps,
      eventPrefs: defaultEventPrefs,
      dbItems,
      catalogDisplayNames: catalog.displayNames,
    });

    assert.equal(res.activeTreePlan.usedHighsSolver, true, 'HiGHS MILP must run in tests');
    assert.ok(
      res.activeTreePlan.selectionsPlanned <= 3,
      `Must honor remaining 3/${STAR_WISH_DAILY_SELECTION_LIMIT} selections`,
    );
    // Verify Estrela do Desejo rename, official icon URL, and external obtainability (plus Noz)
    const wishStar = cards.find((c) => c.treeId === 'bola_de_pelucia' && c.displayOrder === 3);
    const nutCard = cards.find((c) => c.treeId === 'bola_de_pelucia' && c.displayOrder === 7);
    assert.equal(wishStar?.displayName['pt-BR'], 'Estrela do Desejo');
    assert.equal(
      wishStar?.iconUrl,
      './assets/icons/ic_906d0ec420abf9.webp',
    );
    assert.equal(wishStar?.obtainableExternally, true);
    assert.equal(wishStar?.isUnlockedAtHomeLevel, true);
    assert.equal(nutCard?.obtainableExternally, true);
    for (const treeId of ['bola_de_pelucia', 'docinho', 'happot'] as const) {
      const starCard = cards.find((c) => c.cardId === `${treeId}:3`);
      assert.equal(starCard?.isUnlockedAtHomeLevel, true, `${treeId}:3 Estrela do Desejo must not show locked`);
    }

    // Estrela do Desejo must NOT have crafted recommendations when zero inventory
    for (const treePlan of Object.values(res.treePlans)) {
      const starRec = treePlan.cardRecommendations.find((r) => r.displayOrder === 3);
      assert.equal(starRec?.selections ?? 0, 0, 'External Estrela do Desejo cannot simulate craft without stock');
    }
  }

  // 4. Shared intermediate consolidation + inventory deduction
  {
    const caps = buildFacilityCapsFromSetup(16);
    const cards = resolveStarWishCatalog({
      dbItems,
      dbRecipes,
      dbFacilities,
      catalog,
      homeLevel: 16,
      facilityCaps: caps,
    });
    const baseState = createDefaultStarWishState();
    const res = computeStarWishPlanAnalysis({
      cards,
      state: {
        ...baseState,
        priorityMode: 'prioritize_event',
        focusedTreeId: 'bola_de_pelucia',
        dailyTicketGoal: 400,
      },
      homeLevel: 16,
      desiredHomeLevel: 17,
      facilityCaps: caps,
      eventPrefs: defaultEventPrefs,
      dbItems,
      catalogDisplayNames: catalog.displayNames,
    });

    const plan = res.activeTreePlan;
    assert.equal(plan.treeId, 'bola_de_pelucia');
    assert.equal(plan.selectionsPlanned, 10, 'Should use all 10 available selections');
    assert.ok(plan.estimatedTicketsEarned >= 300, 'Should achieve >= 300 tickets when prioritizing event');
    const stepIds = plan.productionOrder.map((s) => s.itemId);
    // Crops/raw before intermediates before finals
    const idxCrop = stepIds.findIndex((id) => id === 'ice_pine' || id === 'little_ginger');
    const idxFinal = stepIds.findIndex(
      (id) =>
        id === 'gingerbread_man_stocking' ||
        id === 'ginger_yellow_scarf' ||
        id === 'pine_needle_coaster',
    );
    if (idxCrop !== -1 && idxFinal !== -1) {
      assert.ok(idxCrop < idxFinal, 'Crops must be scheduled before final crafts');
    }
  }

  // 5. Dynamic Priority Differentiation: busy Motorhome machines vs prioritize_event
  {
    const caps = buildFacilityCapsFromSetup(15);
    const cards = resolveStarWishCatalog({
      dbItems,
      dbRecipes,
      dbFacilities,
      catalog,
      homeLevel: 15,
      facilityCaps: caps,
    });
    // Simulate a heavy Motorhome production snapshot occupying Joy Wheel Loom & Blazing Stove at ~88-92%
    const heavyRvSnapshot = {
      success: true,
      error: null,
      currency: 'Gold',
      rate_per_second: 1,
      coin_items: [
        {
          facility: 'Joy Wheel Loom',
          facility_count: 1,
          item_name: 'cotton_fabric',
          status: 'producing',
          reason: '',
          is_grower: false,
          cycle_time: 120,
          environment: null,
          aniimo: null,
          busy_units: 0.92,
          aniimo_tasks: [],
          crew: null,
        },
        {
          facility: 'Blazing Stove',
          facility_count: 1,
          item_name: 'berry_jam',
          status: 'producing',
          reason: '',
          is_grower: false,
          cycle_time: 180,
          environment: null,
          aniimo: null,
          busy_units: 0.9,
          aniimo_tasks: [],
          crew: null,
        },
        {
          facility: 'Chimney Kiln',
          facility_count: 1,
          item_name: 'brick',
          status: 'producing',
          reason: '',
          is_grower: false,
          cycle_time: 120,
          environment: null,
          aniimo: null,
          busy_units: 0.88,
          aniimo_tasks: [],
          crew: null,
        },
        {
          facility: 'Simmering Pot',
          facility_count: 1,
          item_name: 'rock_candy',
          status: 'producing',
          reason: '',
          is_grower: false,
          cycle_time: 120,
          environment: null,
          aniimo: null,
          busy_units: 0.88,
          aniimo_tasks: [],
          crew: null,
        },
      ],
      income_streams: [],
      byproduct_rates: [],
      environment_assignments: [],
      candidates_evaluated: 1,
      trial_solves: 1,
      proven_optimal: true,
      upper_bound: null,
      unverified: [],
      level_up: null,
      priorities: [],
      season_points: null,
      staffing: [],
    } as unknown as Parameters<typeof computeStarWishPlanAnalysis>[0]['motorhomePlanSnapshot'];

    const baseState = createDefaultStarWishState();
    const analysis = computeStarWishPlanAnalysis({
      cards,
      state: {
        ...baseState,
        priorityMode: 'balance',
        planningHorizonHours: 8,
        dailyTicketGoal: 350,
      },
      homeLevel: 15,
      desiredHomeLevel: 16,
      facilityCaps: caps,
      eventPrefs: defaultEventPrefs,
      dbItems,
      catalogDisplayNames: catalog.displayNames,
      motorhomePlanSnapshot: heavyRvSnapshot,
    });

    const rvFirst = analysis.modeComparisons.prioritize_motorhome;
    const eventFirst = analysis.modeComparisons.prioritize_event;
    assert.ok(
      rvFirst.motorhomeImpactScore <= eventFirst.motorhomeImpactScore,
      `Expected RV-first impact (${rvFirst.motorhomeImpactScore}) <= Event-first (${eventFirst.motorhomeImpactScore})`,
    );
    assert.ok(
      eventFirst.estimatedTicketsEarned >= rvFirst.estimatedTicketsEarned,
      `Expected Event-first tickets (${eventFirst.estimatedTicketsEarned}) >= RV-first (${rvFirst.estimatedTicketsEarned})`,
    );
  }

  // 6. Unreachable goal diagnostics (e.g. Level 10 with daily goal = 1000 tickets)
  {
    const caps = buildFacilityCapsFromSetup(10);
    const cards = resolveStarWishCatalog({
      dbItems,
      dbRecipes,
      dbFacilities,
      catalog,
      homeLevel: 10,
      facilityCaps: caps,
    });
    const baseState = createDefaultStarWishState();
    const res = computeStarWishPlanAnalysis({
      cards,
      state: {
        ...baseState,
        dailyTicketGoal: 1000,
        currentTickets: 0,
      },
      homeLevel: 10,
      desiredHomeLevel: 11,
      facilityCaps: caps,
      eventPrefs: defaultEventPrefs,
      dbItems,
      catalogDisplayNames: catalog.displayNames,
    });

    assert.equal(res.activeTreePlan.goalReachable, false);
    assert.ok(res.activeTreePlan.unreachableDiagnostics !== null);
    assert.ok(res.activeTreePlan.unreachableDiagnostics!.missingTickets > 0);
    assert.ok(res.activeTreePlan.unreachableDiagnostics!.suggestions.length > 0);
  }

  // 7. Provisional Noz recipe respects includeProvisionalRecipes flag
  {
    const caps = buildFacilityCapsFromSetup(18);
    const offCards = resolveStarWishCatalog({
      dbItems,
      dbRecipes,
      dbFacilities,
      catalog,
      homeLevel: 18,
      facilityCaps: caps,
      includeProvisionalRecipes: false,
    });
    const onCards = resolveStarWishCatalog({
      dbItems,
      dbRecipes,
      dbFacilities,
      catalog,
      homeLevel: 18,
      facilityCaps: caps,
      includeProvisionalRecipes: true,
    });
    const nozOff = offCards.find((c) => c.cardId === 'docinho:7')!;
    const nozOn = onCards.find((c) => c.cardId === 'docinho:7')!;
    assert.equal(nozOff.recipeKnown, false);
    assert.equal(nozOn.recipeProvisional, true);
    assert.equal(nozOn.recipeKnown, true);
  }

  // 8. Auto-sync helper: resolveAutoStarWishRequiredItems + forced item merging
  {
    const baseState = createDefaultStarWishState();
    const disabledIds = resolveAutoStarWishRequiredItems({
      homeLevel: 14,
      desiredHomeLevel: 15,
      catalog,
      dbItems,
      dbRecipes,
      dbFacilities,
      eventPrefs: { ...defaultEventPrefs, enabled: false },
      starWishState: baseState,
    });
    assert.deepEqual(disabledIds, [], 'Disabled event must not sync Star Wish items');

    const lowLevelIds = resolveAutoStarWishRequiredItems({
      homeLevel: 9,
      desiredHomeLevel: 10,
      catalog,
      dbItems,
      dbRecipes,
      dbFacilities,
      eventPrefs: { ...defaultEventPrefs, enabled: true },
      starWishState: baseState,
    });
    assert.deepEqual(lowLevelIds, [], 'Home level below 10 must not sync Star Wish items');

    const activeIds = resolveAutoStarWishRequiredItems({
      homeLevel: 16,
      desiredHomeLevel: 17,
      catalog,
      dbItems,
      dbRecipes,
      dbFacilities,
      eventPrefs: { ...defaultEventPrefs, enabled: true },
      starWishState: {
        ...baseState,
        focusedTreeId: 'bola_de_pelucia',
        priorityMode: 'prioritize_event',
        dailyTicketGoal: 400,
      },
    });
    assert.ok(activeIds.length > 0, 'Active event at Lv.16 must auto-sync Star Wish craft items');

    const coveredByStockIds = resolveAutoStarWishRequiredItems({
      homeLevel: 16,
      desiredHomeLevel: 17,
      catalog,
      dbItems,
      dbRecipes,
      dbFacilities,
      eventPrefs: { ...defaultEventPrefs, enabled: true },
      starWishState: {
        ...baseState,
        focusedTreeId: 'bola_de_pelucia',
        priorityMode: 'prioritize_event',
        dailyTicketGoal: 400,
        ownedInventory: {
          ice_pine: 2000,
          little_ginger: 2000,
          gingerbread_man_stocking: 2000,
          ginger_yellow_scarf: 2000,
          pine_needle_coaster: 2000,
        },
      },
    });
    assert.deepEqual(
      coveredByStockIds,
      [],
      'Items completely covered by owned inventory must not need crafting sync',
    );

    const merged = mergeForcedItemIds(['cotton_fabric', 'gingerbread_man_stocking'], activeIds);
    assert.equal(new Set(merged).size, merged.length, 'mergeForcedItemIds must deduplicate');
    assert.equal(
      getForcedItemIdsSignature(['b', 'a', 'b']),
      getForcedItemIdsSignature(['a', 'b']),
    );
  }

  console.log('✓ All Star Wish Intelligent Planner tests passed!');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
