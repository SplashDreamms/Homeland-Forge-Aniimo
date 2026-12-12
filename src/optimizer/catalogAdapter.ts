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

const DEFAULT_ITEM_IMAGE_URLS: Record<string, string> = {
  rice_vinegar:
    '/assets/icons/ic_a5915f9ba8b16d.webp',
  advanced_wind_chime:
    '/assets/icons/ic_6491950f0f5292.webp',
  grape_candy:
    '/assets/icons/ic_271095b468e20f.webp',
  quick_fresh_water:
    '/assets/icons/ic_96c8b89b3fbcc1.webp',
  quick_deep_rock_spring_water:
    '/assets/icons/ic_cc2638529ffb09.webp',
  quick_rice:
    '/assets/icons/ic_ef26a282c1893d.webp',
  quick_lemon:
    '/assets/icons/ic_1e87aa85e8fc86.webp',
  quick_coconut:
    '/assets/icons/ic_23f7ca0157d166.webp',
  quick_strawberry:
    '/assets/icons/ic_7d966c029213d5.webp',
  coconut_cocoa:
    '/assets/icons/ic_18978af2e2e186.webp',
  advanced_gemstone_dust:
    '/assets/icons/ic_f13eded20fcaa3.webp',
  quick_bamboo:
    '/assets/icons/ic_491c6c31afd4a8.webp',
  quick_wheat:
    '/assets/icons/ic_fc4c09200b624b.webp',
  rose_shortbread:
    '/assets/icons/ic_03d1f2b55564a9.webp',
  premium_rose_freshener:
    '/assets/icons/ic_a0da05e9ddf218.webp',
  quick_well_water:
    '/assets/icons/ic_460ed646510328.webp',
  quick_potato:
    '/assets/icons/ic_d89d3448408482.webp',
  apple_candy:
    '/assets/icons/ic_de499f6de711b8.webp',
  potato_kvass:
    '/assets/icons/ic_a9b5807489a85c.webp',
  ginseng_porridge:
    '/assets/icons/ic_da006e6791e961.webp',
  lotion:
    '/assets/icons/ic_df348fbe8ef63d.webp',
  strawberry_candy:
    '/assets/icons/ic_5580702d3fc419.webp',
  flowers_in_a_bottle:
    '/assets/icons/ic_b49b8755765ed9.webp',
  advanced_lemon_incense:
    '/assets/icons/ic_a2d76beac9d42c.webp',
  premium_sweet_rice_wine:
    '/assets/icons/ic_2fde0173381238.webp',
  ginseng_water:
    '/assets/icons/ic_ecd45f80b98a87.webp',
  orange_flower_rice_drink:
    '/assets/icons/ic_99befce9011ef9.webp',
  maple_sugar_chunk:
    '/assets/icons/ic_1cf0bedd443529.webp',
  quick_maple_syrup:
    '/assets/icons/ic_06f5a4ded37aaf.webp',
  coconut_cookie:
    '/assets/icons/ic_1a89b21c35818b.webp',
  maple_candy_star:
    '/assets/icons/ic_59b3fb63a416cf.webp',
  candied_strawberries:
    '/assets/icons/ic_5402e8b225db47.webp',
  cranberry_juice:
    '/assets/icons/ic_e15c0bc8ef276e.webp',
  natural_mineral_spring_water:
    '/assets/icons/ic_c8bc8f9b0ce7d6.webp',
  quick_natural_mineral_spring_water:
    '/assets/icons/ic_963271b091b06b.webp',
  quick_natural_mineral_water:
    '/assets/icons/ic_963271b091b06b.webp',
  premium_soap:
    '/assets/icons/ic_862b9d501e0907.webp',
  coconut_cooler:
    '/assets/icons/ic_d8eeec7d7c692e.webp',
  premium_river_washed_stones:
    '/assets/icons/ic_5580a35cce639d.webp',
  maple_candy_roasted_potatoes:
    '/assets/icons/ic_3be30479febde7.webp',
  special_potato:
    '/assets/icons/ic_3c418cfc0ed70b.webp',
  strawberry_cream_puff:
    '/assets/icons/ic_4e66e4d5ed5beb.webp',
  coconut_milk_lotion:
    '/assets/icons/ic_cd2af5b6a081b0.webp',
  snowmelt_cold_spring:
    '/assets/icons/ic_851dc74222e7cc.webp',
  quick_snowmelt_cold_spring:
    '/assets/icons/ic_0c602f268f8ba6.webp',
  agave_fiber:
    '/assets/icons/ic_442db48307d7da.webp',
  dried_orange_flower:
    '/assets/icons/ic_9a4489141a0996.webp',
  orange_flower_skin_balm:
    '/assets/icons/ic_dbc0b5239a6903.webp',
  gold_speck_cap:
    '/assets/icons/ic_17e399d1050079.webp',
  gold_dust:
    '/assets/icons/ic_f295dbecd38f30.webp',
  gold_dust_sachet:
    '/assets/icons/ic_10cff9280227d5.webp',
  potato_starch:
    '/assets/icons/ic_2a749478e57d4c.webp',
  shredded_coconut_cake:
    '/assets/icons/ic_03bc0d089cb6a0.webp',
  cranberry_soft_cake:
    '/assets/icons/ic_52939734acec54.webp',
  sorghum:
    '/assets/icons/ic_15060b576d3db4.webp',
  sorghum_fermented_mash:
    '/assets/icons/ic_02293cc1afea4f.webp',
  flower_bread:
    '/assets/icons/ic_d716e937208c2d.webp',
  ice_pine:
    '/assets/icons/ic_18a4acbb83a24d.webp',
  little_ginger:
    '/assets/icons/ic_9dfceaf7723ba3.webp',
  frutas_sino_de_gelo:
    '/assets/icons/ic_8830ea3ae30c2f.webp',
  faux_wood_frame:
    '/assets/icons/ic_ea04e381db36e9.webp',
  ceramoclast_component:
    '/assets/icons/ic_c1504300d0e66f.webp',
  pine_needle_ginger_candy:
    '/assets/icons/ic_7e1e80e4bb2c3f.webp',
  pine_needle_ginger_tea:
    '/assets/icons/ic_b38bacb4a444e1.webp',
  pine_needle_wreath:
    '/assets/icons/ic_d5fcf4833f052b.webp',
  cedarwood_incense:
    '/assets/icons/ic_ed52a3f84814a5.webp',
  gingerbread_base:
    '/assets/icons/ic_01776f218c93a7.webp',
  pine_needle_gingerbread_house:
    '/assets/icons/ic_5b27cf2a5d4b02.webp',
  pine_needle_dye:
    '/assets/icons/ic_a88bdd0ca3a32c.webp',
  pine_needle_coaster:
    '/assets/icons/ic_94d9e94e6f09d9.webp',
  ginger_dye:
    '/assets/icons/ic_ca738e27f17a79.webp',
  gingerbread_man_stocking:
    '/assets/icons/ic_c81d0d84f894a3.webp',
  gingerbread_man:
    '/assets/icons/ic_ca861d2eadd22a.webp',
  ginger_yellow_scarf:
    '/assets/icons/ic_78d9e7fff82d29.webp',
  starfruit:
    '/assets/icons/ic_ddd9dfc47cf482.webp',
  honey:
    '/assets/icons/ic_f2c4aa38cf6b24.webp',
  honey_balm:
    '/assets/icons/ic_6ca4a1e21ca8d3.webp',
  shimmering_conch_shards:
    '/assets/icons/ic_d9dc76e71b1a99.webp',
  quick_shimmering_conch_shards:
    '/assets/icons/ic_88fd25b1854c24.webp',
  shimmering_conch_sand:
    '/assets/icons/ic_7fa6c8bbeaae71.webp',
  shimmering_conch_powder:
    '/assets/icons/ic_83718acee347e6.webp',
  sorghum_flour:
    '/assets/icons/ic_01b04eae1c8a8c.webp',
  silver_ore:
    '/assets/icons/ic_4cb963d15973e5.webp',
  bright_silver_powder:
    '/assets/icons/ic_8f7ded3d472eda.webp',
  coffee_fruit:
    '/assets/icons/ic_eb2155a15d96f2.webp',
  coffee_beans:
    '/assets/icons/ic_797f10196c6d18.webp',
  ground_coffee:
    '/assets/icons/ic_998191dae16640.webp',
  sisal_plush_mat:
    '/assets/icons/ic_72c0998a1bd205.webp',
  shimmering_conch_shawl:
    '/assets/icons/ic_5c6ad4ff751c20.webp',
  premium_shimmering_conch_shawl:
    '/assets/icons/ic_6561330506797b.webp',
  shimmering_conch_cushion:
    '/assets/icons/ic_37d70eec216774.webp',
  hot_cocoa:
    '/assets/icons/ic_2957e645f63280.webp',
  orange_flower_dew:
    '/assets/icons/ic_297ae94322809b.webp',
  agave_drink:
    '/assets/icons/ic_2f9feb1ff38880.webp',
  red_sorghum_rice_drink:
    '/assets/icons/ic_431b1d8293abbb.webp',
  sweet_cone:
    '/assets/icons/ic_6690afd3015290.webp',
  quick_sweet_cone:
    '/assets/icons/ic_8951c3ef40b636.webp',
  sugar_core_sweet_cone:
    '/assets/icons/ic_a1c5c0764666a0.webp',
  cocoa_sweet_cone:
    '/assets/icons/ic_27dafd74702da9.webp',
  iced_americano:
    '/assets/icons/ic_e92002b0dc71ea.webp',
  honey_starfruit_juice:
    '/assets/icons/ic_c99f5eb2139bd7.webp',
  mocha_sauce:
    '/assets/icons/ic_41cccef75dbfd8.webp',
  crystal_jelly:
    '/assets/icons/ic_12bb1cf5345fa1.webp',
  savory_crystal_jelly_salad:
    '/assets/icons/ic_d6bedf1cb21e37.webp',
  coffee_honey:
    '/assets/icons/ic_db6ef3b2dae434.webp',
  salt_preserved_starfruit:
    '/assets/icons/ic_5b59cccd5d4009.webp',
  dried_starfruit:
    '/assets/icons/ic_1f780ca4f5a9c2.webp',
  sorghum_porridge:
    '/assets/icons/ic_71ca0742f705a9.webp',
  orange_flower_syrup:
    '/assets/icons/ic_9cc056428f9f53.webp',
  starfruit_jam:
    '/assets/icons/ic_7adca406baf4e6.webp',
  star_diamond:
    '/assets/icons/ic_29cb5f4b55c2ef.webp',
  pearl_face_cream:
    '/assets/icons/ic_da090929a3a742.webp',
  pearl_powder:
    '/assets/icons/ic_6b26a30c4fd06b.webp',
  quicksilver_springstone:
    '/assets/icons/ic_375ebc49479b3c.webp',
  premium_quicksilver_springstone:
    '/assets/icons/ic_11f90a95c28af7.webp',
  glitter_powder:
    '/assets/icons/ic_a5e39b1d917c56.webp',
  orange_flower_scented_mat:
    '/assets/icons/ic_2d3535c436040c.webp',
  quick_cocoa:
    '/assets/icons/ic_8214c7a275f351.webp',
  berry_chocolate_coconut_pudding:
    '/assets/icons/ic_fab29938b890de.webp',
  premium_berry_chocolate_coconut_pudding:
    '/assets/icons/ic_70b0f6fc049905.webp',
  starfruit_bread:
    '/assets/icons/ic_b3814f925d51fe.webp',
  cocoa_sorghum_cookies:
    '/assets/icons/ic_b63df42f6830c9.webp',
  honey_coffee_bread:
    '/assets/icons/ic_0af27d28e5bf16.webp',
  caramel_nut_chips:
    '/assets/icons/ic_376928f7eb82d3.webp',
  chestnut_puree:
    '/assets/icons/ic_4e73eb2707d22d.webp',
  mixed_perfume:
    '/assets/icons/ic_bb2bafd1eeb52e.webp',
  premium_mixed_perfume:
    '/assets/icons/ic_87a4f714d962ae.webp',
  candied_orange_flower:
    '/assets/icons/ic_9b7bb9555798c7.webp',
  quick_petals:
    '/assets/icons/ic_bf7ee6f6b1f692.webp',
};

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
