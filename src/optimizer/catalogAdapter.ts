// Adapts the live DatabaseProvider (HOMELAND FORGE v1.5.1 catalog + user audit edits)
// to the Core Engine optimization engine under two honest modes:
// - 'integrated': Uses Core Engine verified gameplay tables for missing physics/timing fields
//   and full recipes while surfacing provenance & catalog discrepancies transparently.
// - 'strict_catalog': Uses strictly records present in DatabaseProvider without inventing missing fields.

import type {
  EventRecord,
  FacilityRecord,
  ItemRecord,
  RecipeRecord,
  RecordAuditMeta,
} from '../db/types';
import {
  getEmbeddedItems,
  getEmbeddedUnverified,
} from './csvLoader';
import {
  DEFAULT_ITEM_IMAGE_URLS,
} from './defaultItemIcons';
export { DEFAULT_ITEM_IMAGE_URLS };
import {
  ACTIVE_EVENT_CROP_SPECS,
  ACTIVE_EVENT_ID,
  isExpiredLegacyEventRecord,
} from './eventCatalog';
import {
  ProductionItem,
  UNCOVERED_SUFFIX,
  Worker,
  addUncoveredVariants,
  applyWatering,
  baseItemName,
} from './models';

export type DataSourceMode = 'integrated' | 'strict_catalog';

export type ProvenanceTag =
  | 'catalog_verified'
  | 'catalog_v1.5.1'
  | 'baseline_csv'
  | 'unverified';

export interface CatalogDiscrepancy {
  entityType: 'item' | 'recipe';
  id: string;
  name: string;
  field: string;
  catalogValue: string | number | null;
  baselineValue: string | number | null;
  resolution: 'catalog_verified_override' | 'baseline_csv_used' | 'info_only';
}

export interface IncompleteCatalogEntry {
  entityType: 'item' | 'recipe';
  id: string;
  name: string;
  facility: string;
  reason: string;
}

export interface CatalogAdaptResult {
  mode: DataSourceMode;
  baseItems: ProductionItem[];
  seasonItems: ProductionItem[];
  unverifiedList: Array<[string, string]>;
  provenanceByName: Record<string, ProvenanceTag>;
  discrepancies: CatalogDiscrepancy[];
  incompleteRecords: IncompleteCatalogEntry[];
  displayNames: Record<string, string>;
  itemImageUrls: Record<string, string>;
  stats: {
    totalCatalogItems: number;
    totalCatalogRecipes: number;
    activeBaseRecipes: number;
    activeSeasonRecipes: number;
    verifiedOverridesApplied: number;
    incompleteCount: number;
    discrepancyCount: number;
  };
}

function normalizeCurrency(raw: string | null | undefined): string {
  if (!raw) return 'none';
  const s = raw.trim().toLowerCase();
  if (s === 'home_coin' || s === 'home coin' || s === 'home_coins' || s === 'coins') {
    return 'coins';
  }
  if (s === 'aniimo_exp' || s === 'exp') return 'aniimo_exp';
  if (s === 'aniipod' || s === 'aniipods') return 'aniipods';
  if (s === 'none' || s === '') return 'none';
  return s;
}

function parseModuleReq(raw: string | null | undefined): [string, number] | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const colon = trimmed.split(':');
  if (colon.length === 2 && Number.isFinite(Number(colon[1]))) {
    return [colon[0].trim(), Number(colon[1])];
  }
  const m = trimmed.match(/^(.*?)\s+(?:Level|Lv\.?)\s*(\d+)$/i);
  if (m) {
    const slug = m[1].trim().toLowerCase().replace(/\s+/g, '_');
    return [slug, Number(m[2])];
  }
  return null;
}

function resolveRecipeByproductTuple(
  byproduct: RecipeRecord['byproduct'],
  displayNames: Record<string, string>,
): [string, number] | null {
  if (!byproduct || !byproduct.item_id || byproduct.quantity == null || byproduct.quantity <= 0) {
    return null;
  }
  const canonicalName =
    byproduct.item_id === 'wood_block'
      ? 'Wood Blocks'
      : byproduct.item_id === 'mineral_sand'
        ? 'Mineral Sand'
        : byproduct.display_name?.trim() || displayNames[byproduct.item_id] || byproduct.item_id;
  return [canonicalName, byproduct.quantity];
}

function buildItemDictionaries(items: readonly ItemRecord[]): {
  displayNames: Record<string, string>;
  itemImageUrls: Record<string, string>;
  byId: Map<string, ItemRecord>;
} {
  const displayNames: Record<string, string> = {};
  const itemImageUrls: Record<string, string> = { ...DEFAULT_ITEM_IMAGE_URLS };
  const byId = new Map<string, ItemRecord>();
  for (const item of items) {
    byId.set(item.id, item);
    if (item.name?.en) displayNames[item.id] = item.name.en;
    if (item.image_url) itemImageUrls[item.id] = item.image_url;
  }
  return { displayNames, itemImageUrls, byId };
}

export function adaptCatalogForOptimizer(params: {
  mode: DataSourceMode;
  verifiedOnly?: boolean;
  items: ItemRecord[];
  recipes: RecipeRecord[];
  facilities: FacilityRecord[];
  events?: EventRecord[];
  itemMeta?: Map<string, RecordAuditMeta>;
  recipeMeta?: Map<string, RecordAuditMeta>;
}): CatalogAdaptResult {
  const {
    mode,
    verifiedOnly = false,
    items,
    recipes,
    facilities,
    itemMeta,
    recipeMeta,
  } = params;

  const { displayNames, itemImageUrls, byId: itemsById } = buildItemDictionaries(items);
  const facilitiesById = new Map<string, FacilityRecord>(facilities.map((f) => [f.id, f]));
  const unverifiedCsv = getEmbeddedUnverified();
  const unverifiedSet = new Set(unverifiedCsv.map(([n, f]) => `${f}\0${n}`));

  const discrepancies: CatalogDiscrepancy[] = [];
  const incompleteRecords: IncompleteCatalogEntry[] = [];
  const provenanceByName: Record<string, ProvenanceTag> = {};
  let verifiedOverridesApplied = 0;

  if (mode === 'integrated') {
    const embeddedBase = getEmbeddedItems();
    const recipesByOutputAndFac = new Map<string, RecipeRecord>();
    for (const r of recipes) {
      if (isExpiredLegacyEventRecord(r.event_id, r.output_item_id)) continue;
      const facName = r.facility_id ? facilitiesById.get(r.facility_id)?.name?.en : null;
      if (facName && r.output_item_id) {
        recipesByOutputAndFac.set(`${facName}\0${r.output_item_id}`, r);
      }
    }

    const baseOut = embeddedBase.map((pi) => ({ ...pi }));
    const existingBaseKeys = new Set(
      baseOut.filter((pi) => !pi.name.endsWith(UNCOVERED_SUFFIX)).map((pi) => `${pi.facility}\0${pi.name}`),
    );
    const activeEventCropIds = new Set<string>(ACTIVE_EVENT_CROP_SPECS.map((s) => s.item.id));
    const seasonOut: ProductionItem[] = [];

    for (const spec of ACTIVE_EVENT_CROP_SPECS) {
      const cropId = spec.item.id;
      const dbItem = itemsById.get(cropId);
      const dbRecipe = recipesByOutputAndFac.get(`${spec.facilityName}\0${cropId}`);
      const variant = dbItem?.home_production_variants?.[0];
      const seedItem = itemsById.get(`${cropId}_seed`);

      if (!displayNames[cropId]) {
        displayNames[cropId] = spec.item.name.en ?? cropId;
      }

      const sellValue = dbItem?.sell_price ?? dbRecipe?.sell_value ?? spec.defaultSellValue;
      const prodTime =
        variant?.growth_time_seconds ??
        dbItem?.growth_time_seconds ??
        dbItem?.production_time_seconds ??
        dbRecipe?.production_time_seconds ??
        spec.defaultProductionTimeSeconds;
      const yieldAmt =
        variant?.output_quantity ??
        dbItem?.acquisition?.output_quantity ??
        dbRecipe?.output_quantity ??
        spec.yieldAmount;
      const environment = dbRecipe?.environment_requirement ?? spec.climate;
      const seedCost =
        seedItem?.purchase_price != null && seedItem.purchase_price > 0
          ? seedItem.purchase_price
          : spec.seedCost;

      const resolvedByproduct =
        dbRecipe?.byproduct !== undefined
          ? resolveRecipeByproductTuple(dbRecipe.byproduct, displayNames)
          : spec.recipe.byproduct
            ? resolveRecipeByproductTuple(spec.recipe.byproduct, displayNames)
            : spec.defaultByproduct
              ? resolveRecipeByproductTuple(spec.defaultByproduct, displayNames)
              : null;

      seasonOut.push({
        name: cropId,
        facility: spec.facilityName,
        raw_materials: null,
        required_amount: null,
        cost: null,
        sell_currency: 'coins',
        sell_value: sellValue,
        production_time: prodTime,
        yield_amount: yieldAmt,
        energy: dbItem?.food_energy ?? dbRecipe?.food_energy ?? spec.item.food_energy ?? null,
        facility_level: spec.recipe.facility_level_required ?? 1,
        module_requirement: null,
        workload: null,
        byproduct: resolvedByproduct,
        environment,
        season: {
          points: 0,
          seed_cost: seedCost,
          currency_per_day: null,
        },
        crew: null,
      });
      provenanceByName[cropId] = 'catalog_verified';
    }

    const lvl1Worker = new Worker(1, false);
    const customBase: ProductionItem[] = [];
    const customSeason: ProductionItem[] = [];
    const seenCustomKeys = new Set<string>();

    // Include user-added and new event recipes from live catalog
    for (const r of recipes) {
      if (isExpiredLegacyEventRecord(r.event_id, r.output_item_id)) continue;
      const fac = r.facility_id ? facilitiesById.get(r.facility_id) : undefined;
      const facName = fac?.name?.en;
      if (!facName || !r.output_item_id) continue;
      const pairKey = `${facName}\0${r.output_item_id}`;
      if (existingBaseKeys.has(pairKey) || activeEventCropIds.has(r.output_item_id) || seenCustomKeys.has(pairKey)) {
        continue;
      }

      const workload = r.workload != null && r.workload > 0 ? r.workload : null;
      const prodTime =
        workload !== null
          ? lvl1Worker.secondsFor(workload, 1, false)
          : r.production_time_seconds != null && r.production_time_seconds > 0
            ? r.production_time_seconds
            : null;
      if (prodTime === null || prodTime <= 0) continue;

      const rawMats: string[] = [];
      const reqAmts: number[] = [];
      let validIngredients = true;
      for (const ing of r.ingredients ?? []) {
        if (!ing.item_id || ing.quantity == null || ing.quantity <= 0) {
          validIngredients = false;
          break;
        }
        rawMats.push(ing.item_id);
        reqAmts.push(ing.quantity);
      }
      if (!validIngredients) continue;

      const outItem = itemsById.get(r.output_item_id);
      const isEvent =
        r.availability === 'event_limited' ||
        r.event_id === ACTIVE_EVENT_ID ||
        outItem?.availability === 'event_limited' ||
        outItem?.event_id === ACTIVE_EVENT_ID;

      const prodItem: ProductionItem = {
        name: r.output_item_id,
        facility: facName,
        raw_materials: rawMats.length > 0 ? rawMats : null,
        required_amount: rawMats.length > 0 ? reqAmts : null,
        cost:
          !isEvent && (facName === 'Farmland' || facName === 'Woodland')
            ? (r.seed_cost ?? outItem?.purchase_price ?? null)
            : null,
        sell_currency: normalizeCurrency(r.sell_currency ?? outItem?.sell_currency),
        sell_value: r.sell_value ?? outItem?.sell_price ?? 0,
        production_time: prodTime,
        yield_amount: r.output_quantity ?? 1,
        energy: r.energy_required ?? r.food_energy ?? outItem?.food_energy ?? null,
        facility_level: r.facility_level_required ?? 1,
        module_requirement: parseModuleReq(r.module_requirement),
        workload,
        byproduct: resolveRecipeByproductTuple(r.byproduct, displayNames),
        environment: r.environment_requirement ?? null,
        season: isEvent
          ? {
              points: r.season_order?.weird_jelly_beans ?? 0,
              seed_cost: 0,
              currency_per_day: null,
            }
          : null,
        crew: null,
      };

      seenCustomKeys.add(pairKey);
      const meta = recipeMeta?.get(r.id);
      provenanceByName[prodItem.name] =
        meta?.auditStatus === 'verified' ? 'catalog_verified' : 'catalog_v1.5.1';
      if (isEvent) {
        customSeason.push(prodItem);
      } else {
        customBase.push(prodItem);
      }
    }

    // Include custom home-production items (crops/gatherables) added directly to catalog
    for (const it of items) {
      if (isExpiredLegacyEventRecord(it.event_id, it.id)) continue;
      if (activeEventCropIds.has(it.id)) continue;
      const isHomeProd =
        it.acquisition?.mode === 'home_production' ||
        (it.home_production_variants && it.home_production_variants.length > 0);
      if (!isHomeProd) continue;

      const variant = it.home_production_variants?.[0];
      const facName = variant?.facility ?? it.acquisition?.facility ?? null;
      const growthTime =
        variant?.growth_time_seconds ?? it.growth_time_seconds ?? it.production_time_seconds ?? null;
      if (!facName || growthTime == null || growthTime <= 0) continue;

      const pairKey = `${facName}\0${it.id}`;
      if (existingBaseKeys.has(pairKey) || seenCustomKeys.has(pairKey)) continue;

      const isEvent = it.availability === 'event_limited' || it.event_id === ACTIVE_EVENT_ID;
      const yieldAmt = variant?.output_quantity ?? it.acquisition?.output_quantity ?? 1;
      const pi: ProductionItem = {
        name: it.id,
        facility: facName,
        raw_materials: null,
        required_amount: null,
        cost:
          !isEvent && (facName === 'Farmland' || facName === 'Woodland')
            ? (it.purchase_price ?? null)
            : null,
        sell_currency: normalizeCurrency(it.sell_currency),
        sell_value: it.sell_price ?? 0,
        production_time: growthTime,
        yield_amount: yieldAmt,
        energy: it.food_energy ?? null,
        facility_level: variant?.facility_level ?? it.acquisition?.facility_level ?? 1,
        module_requirement: null,
        workload: null,
        byproduct: null,
        environment: null,
        season: isEvent
          ? {
              points: 0,
              seed_cost: it.purchase_price ?? 0,
              currency_per_day: null,
            }
          : null,
        crew: null,
      };
      seenCustomKeys.add(pairKey);
      const meta = itemMeta?.get(it.id);
      provenanceByName[pi.name] =
        meta?.auditStatus === 'verified' ? 'catalog_verified' : 'catalog_v1.5.1';
      if (isEvent) {
        customSeason.push(pi);
      } else {
        customBase.push(pi);
      }
    }

    addUncoveredVariants(customBase);
    applyWatering(customBase);
    baseOut.push(...customBase);

    addUncoveredVariants(seasonOut);
    addUncoveredVariants(customSeason);
    applyWatering(seasonOut);
    applyWatering(customSeason);
    seasonOut.push(...customSeason);

    const applyCatalogAuditChecks = (list: ProductionItem[], isSeason: boolean) => {
      for (const pi of list) {
        if (pi.name.endsWith(UNCOVERED_SUFFIX)) {
          provenanceByName[pi.name] = provenanceByName[baseItemName(pi.name)] ?? 'baseline_csv';
          continue;
        }
        const key = `${pi.facility}\0${pi.name}`;
        const dbRecipe = recipesByOutputAndFac.get(key);
        const dbItem = itemsById.get(pi.name);
        const rMeta = dbRecipe ? recipeMeta?.get(dbRecipe.id) : undefined;
        const iMeta = dbItem ? itemMeta?.get(dbItem.id) : undefined;
        const isUnverifiedCsv = unverifiedSet.has(`${pi.facility}\0${pi.name}`);

        const isUserVerified =
          rMeta?.auditStatus === 'verified' ||
          iMeta?.auditStatus === 'verified' ||
          Boolean(rMeta?.modifiedInAudit || iMeta?.modifiedInAudit);

        if (isUnverifiedCsv && !isUserVerified) {
          provenanceByName[pi.name] = 'unverified';
        } else if (isUserVerified) {
          provenanceByName[pi.name] = 'catalog_verified';
        } else if (dbRecipe || dbItem) {
          provenanceByName[pi.name] = 'baseline_csv';
        } else {
          provenanceByName[pi.name] = 'baseline_csv';
        }

        // Detect and surface discrepancies between v1.5.1 JSON and Core Engine CSVs
        if (dbItem?.sell_price != null && pi.sell_currency === 'coins') {
          if (Math.abs(dbItem.sell_price - pi.sell_value) > 1e-6) {
            const shouldOverride = iMeta?.auditStatus === 'verified' && iMeta?.modifiedInAudit;
            if (shouldOverride) {
              pi.sell_value = dbItem.sell_price;
              verifiedOverridesApplied += 1;
            }
            discrepancies.push({
              entityType: 'item',
              id: dbItem.id,
              name: dbItem.name?.en || pi.name,
              field: 'sell_price',
              catalogValue: dbItem.sell_price,
              baselineValue: pi.sell_value,
              resolution: shouldOverride ? 'catalog_verified_override' : 'baseline_csv_used',
            });
          }
        }

        if (dbRecipe) {
          if (dbRecipe.sell_value != null && Math.abs(dbRecipe.sell_value - pi.sell_value) > 1e-6) {
            const shouldOverride = rMeta?.auditStatus === 'verified' && rMeta?.modifiedInAudit;
            if (shouldOverride) {
              pi.sell_value = dbRecipe.sell_value;
              verifiedOverridesApplied += 1;
            }
            discrepancies.push({
              entityType: 'recipe',
              id: dbRecipe.id,
              name: displayNames[dbRecipe.output_item_id] || dbRecipe.output_item_id,
              field: 'sell_value',
              catalogValue: dbRecipe.sell_value,
              baselineValue: pi.sell_value,
              resolution: shouldOverride ? 'catalog_verified_override' : 'baseline_csv_used',
            });
          }
          if (
            dbRecipe.workload != null &&
            pi.workload != null &&
            Math.abs(dbRecipe.workload - pi.workload) > 1e-6
          ) {
            const shouldOverride = rMeta?.auditStatus === 'verified' && rMeta?.modifiedInAudit;
            if (shouldOverride) {
              pi.workload = dbRecipe.workload;
              pi.production_time = lvl1Worker.secondsFor(dbRecipe.workload, 1, false);
              verifiedOverridesApplied += 1;
            }
            discrepancies.push({
              entityType: 'recipe',
              id: dbRecipe.id,
              name: displayNames[dbRecipe.output_item_id] || dbRecipe.output_item_id,
              field: 'workload',
              catalogValue: dbRecipe.workload,
              baselineValue: pi.workload,
              resolution: shouldOverride ? 'catalog_verified_override' : 'baseline_csv_used',
            });
          }
          if (dbRecipe.byproduct !== undefined) {
            const shouldOverride = rMeta?.auditStatus === 'verified' && rMeta?.modifiedInAudit;
            if (shouldOverride) {
              pi.byproduct = resolveRecipeByproductTuple(dbRecipe.byproduct, displayNames);
              verifiedOverridesApplied += 1;
            }
          }
        }

        // Flag season/event incomplete items cleanly without crashing
        if (isSeason && dbItem && dbItem.sell_price == null) {
          incompleteRecords.push({
            entityType: 'item',
            id: dbItem.id,
            name: dbItem.name?.en || pi.name,
            facility: pi.facility,
            reason: 'v1.5.1 event record missing sell_price/timing; enriched from Core Engine season table',
          });
        }
      }
    };

    applyCatalogAuditChecks(baseOut, false);
    applyCatalogAuditChecks(seasonOut, true);

    return {
      mode,
      baseItems: baseOut,
      seasonItems: seasonOut,
      unverifiedList: unverifiedCsv,
      provenanceByName,
      discrepancies,
      incompleteRecords,
      displayNames,
      itemImageUrls,
      stats: {
        totalCatalogItems: items.length,
        totalCatalogRecipes: recipes.length,
        activeBaseRecipes: baseOut.filter((i) => !i.name.endsWith(UNCOVERED_SUFFIX)).length,
        activeSeasonRecipes: seasonOut.length,
        verifiedOverridesApplied,
        incompleteCount: incompleteRecords.length,
        discrepancyCount: discrepancies.length,
      },
    };
  }

  // Strict Catalog Mode: zero fabrication from external CSVs
  const strictBase: ProductionItem[] = [];
  const strictSeason: ProductionItem[] = [];
  const strictUnverified: Array<[string, string]> = [];
  const lvl1Worker = new Worker(1, false);

  for (const r of recipes) {
    const fac = r.facility_id ? facilitiesById.get(r.facility_id) : undefined;
    const facName = fac?.name?.en ?? r.facility_id ?? 'Unknown';
    const meta = recipeMeta?.get(r.id);
    const isVerified = meta?.auditStatus === 'verified';

    if (verifiedOnly && !isVerified) {
      incompleteRecords.push({
        entityType: 'recipe',
        id: r.id,
        name: displayNames[r.output_item_id] || r.output_item_id,
        facility: facName,
        reason: 'Excluded by verified-only filter',
      });
      continue;
    }

    if (!fac) {
      incompleteRecords.push({
        entityType: 'recipe',
        id: r.id,
        name: displayNames[r.output_item_id] || r.output_item_id,
        facility: facName,
        reason: 'Unknown facility_id',
      });
      continue;
    }

    const workload = r.workload != null && r.workload > 0 ? r.workload : null;
    const prodTime =
      workload !== null
        ? lvl1Worker.secondsFor(workload, 1, false)
        : r.production_time_seconds != null && r.production_time_seconds > 0
          ? r.production_time_seconds
          : null;

    if (prodTime === null) {
      incompleteRecords.push({
        entityType: 'recipe',
        id: r.id,
        name: displayNames[r.output_item_id] || r.output_item_id,
        facility: facName,
        reason: 'Missing workload and production_time_seconds in catalog',
      });
      continue;
    }

    const outItem = itemsById.get(r.output_item_id);
    const sellValue = r.sell_value ?? outItem?.sell_price ?? 0;
    const sellCurrency = normalizeCurrency(r.sell_currency ?? outItem?.sell_currency);

    const rawMats: string[] = [];
    const reqAmts: number[] = [];
    let validIngredients = true;
    for (const ing of r.ingredients ?? []) {
      if (!ing.item_id || ing.quantity == null || ing.quantity <= 0) {
        validIngredients = false;
        break;
      }
      rawMats.push(ing.item_id);
      reqAmts.push(ing.quantity);
    }
    if (!validIngredients) {
      incompleteRecords.push({
        entityType: 'recipe',
        id: r.id,
        name: displayNames[r.output_item_id] || r.output_item_id,
        facility: facName,
        reason: 'Missing ingredient quantity in catalog',
      });
      continue;
    }

    const prodItem: ProductionItem = {
      name: r.output_item_id,
      facility: facName,
      raw_materials: rawMats.length > 0 ? rawMats : null,
      required_amount: rawMats.length > 0 ? reqAmts : null,
      cost:
        r.availability !== 'event_limited' &&
        (facName === 'Farmland' || facName === 'Woodland')
          ? (r.seed_cost ?? outItem?.purchase_price ?? null)
          : null,
      sell_currency: sellCurrency,
      sell_value: sellValue,
      production_time: prodTime,
      yield_amount: r.output_quantity ?? 1,
      energy: r.energy_required ?? r.food_energy ?? outItem?.food_energy ?? null,
      facility_level: r.facility_level_required ?? 1,
      module_requirement: parseModuleReq(r.module_requirement),
      workload,
      byproduct: resolveRecipeByproductTuple(r.byproduct, displayNames),
      environment: r.environment_requirement ?? null,
      season:
        r.availability === 'event_limited'
          ? {
              points: r.season_order?.weird_jelly_beans ?? 0,
              seed_cost: 0,
              currency_per_day: null,
            }
          : null,
      crew: null,
    };

    provenanceByName[prodItem.name] = isVerified ? 'catalog_verified' : 'catalog_v1.5.1';
    if (!isVerified) {
      strictUnverified.push([prodItem.name, prodItem.facility]);
    }
    if (r.availability === 'event_limited') strictSeason.push(prodItem);
    else strictBase.push(prodItem);
  }

  // Also extract gathering / grower items from ItemRecord when timing is explicitly present
  for (const it of items) {
    const meta = itemMeta?.get(it.id);
    const isVerified = meta?.auditStatus === 'verified';
    const isHomeProd =
      it.acquisition?.mode === 'home_production' ||
      (it.home_production_variants && it.home_production_variants.length > 0);
    if (!isHomeProd) continue;
    if (verifiedOnly && !isVerified) continue;

    const variant = it.home_production_variants?.[0];
    const facName = variant?.facility ?? it.acquisition?.facility ?? null;
    const growthTime = variant?.growth_time_seconds ?? it.growth_time_seconds ?? it.production_time_seconds ?? null;
    const yieldAmt = variant?.output_quantity ?? it.acquisition?.output_quantity ?? 1;

    if (!facName || growthTime == null || growthTime <= 0) {
      incompleteRecords.push({
        entityType: 'item',
        id: it.id,
        name: it.name?.en || it.id,
        facility: facName ?? 'Unknown',
        reason: 'Missing growth/production time in catalog',
      });
      continue;
    }

    // Check seed cost if seed input exists
    const seedInput = variant?.inputs?.[0] ?? it.acquisition?.inputs?.[0];
    let seedCost: number | null = null;
    if (seedInput?.item) {
      const seedRec = items.find(
        (x) => x.name?.en === seedInput.item || x.id === seedInput.item.toLowerCase().replace(/\s+/g, '_'),
      );
      if (seedRec?.purchase_price != null) {
        seedCost = seedRec.purchase_price * (seedInput.quantity ?? 1);
      }
    }

    const pi: ProductionItem = {
      name: it.id,
      facility: facName,
      raw_materials: null,
      required_amount: null,
      cost: seedCost,
      sell_currency: normalizeCurrency(it.sell_currency),
      sell_value: it.sell_price ?? 0,
      production_time: growthTime,
      yield_amount: yieldAmt,
      energy: it.food_energy ?? null,
      facility_level: variant?.facility_level ?? it.acquisition?.facility_level ?? 1,
      module_requirement: null,
      workload: null,
      byproduct: null,
      environment: null,
      season: null,
      crew: null,
    };

    provenanceByName[pi.name] = isVerified ? 'catalog_verified' : 'catalog_v1.5.1';
    if (!isVerified) {
      strictUnverified.push([pi.name, pi.facility]);
    }
    if (it.availability === 'event_limited') strictSeason.push(pi);
    else strictBase.push(pi);
  }

  addUncoveredVariants(strictBase);
  applyWatering(strictBase);
  applyWatering(strictSeason);

  return {
    mode,
    baseItems: strictBase,
    seasonItems: strictSeason,
    unverifiedList: strictUnverified,
    provenanceByName,
    discrepancies,
    incompleteRecords,
    displayNames,
    itemImageUrls,
    stats: {
      totalCatalogItems: items.length,
      totalCatalogRecipes: recipes.length,
      activeBaseRecipes: strictBase.filter((i) => !i.name.endsWith(UNCOVERED_SUFFIX)).length,
      activeSeasonRecipes: strictSeason.length,
      verifiedOverridesApplied: 0,
      incompleteCount: incompleteRecords.length,
      discrepancyCount: discrepancies.length,
    },
  };
}
