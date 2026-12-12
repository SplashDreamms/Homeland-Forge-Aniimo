import type { HistoryEntry, ItemRecord, RecipeRecord, RecordAuditMeta } from '../../db/types';
import { EVOLUTION_ITEM_PT_NAMES } from '../../i18n/evolutionTranslations';
import { MACHINE_PLANNER_TRANSLATIONS } from '../../i18n/machinePlannerTranslations';
import type { LanguageCode } from '../../i18n/translations';
import { adaptCatalogForOptimizer } from '../../optimizer/catalogAdapter';
import { getEmbeddedItems, getEmbeddedSeasonItems } from '../../optimizer/csvLoader';
import { resolveEventDisplayName } from '../../optimizer/eventCatalog';
import {
  FACILITIES,
  SEASON,
  SPECIAL_RECIPES,
  type FacilityConfigDef,
} from '../../optimizer/facilityConfig';
import { canonicalBaseItemName } from '../../optimizer/models';

export type ClimateKey = 'Warm' | 'Scorching' | 'Cool' | 'Freeze' | 'Adequate';
export type ClimateBuildingKey = 'Heat Furnace' | 'Cooling Unit' | 'Sunlamp';
export type SellCurrencyKey = 'coins' | 'aniimo_exp' | 'aniipods' | 'none';

export interface CatalogIngredient {
  itemId: string;
  namePt: string;
  nameEn: string;
  quantity: number;
  imageUrl: string | null;
}

export interface CatalogByproduct {
  itemId?: string;
  namePt: string;
  nameEn: string;
  quantity: number;
}

export interface CatalogModuleReq {
  moduleId: string;
  namePt: string;
  nameEn: string;
  level: number;
}

export interface CatalogRecipeEntry {
  key: string;
  itemId: string;
  namePt: string;
  nameEn: string;
  imageUrl: string | null;
  facility: string;
  facilityPt: string;
  facilityEn: string;
  facilityCategory: FacilityConfigDef['category'];
  facilityLevelReq: number;
  rvUnlockLevel: number;
  moduleReq: CatalogModuleReq | null;
  ingredients: CatalogIngredient[];
  seedCost: number | null;
  sellValue: number;
  sellCurrency: SellCurrencyKey;
  yieldAmount: number;
  productionTimeSec: number | null;
  foodEnergy: number | null;
  climate: ClimateKey | null;
  climateBuilding: ClimateBuildingKey | null;
  byproduct: CatalogByproduct | null;
  isQuickRecipe: boolean;
  isPurchasedRecipe: boolean;
  isEvent: boolean;
  eventNamePt: string | null;
  eventNameEn: string | null;
  ability: string | null;
  personality: string | null;
  recipeId: string | null;
  origFacilitySlug: string;
  isCustomOrEdited: boolean;
  isRecentlyAdded: boolean;
  addedOrder: number;
  lastModifiedAt: string | null;
}

export interface CatalogMachineSummary {
  name: string;
  namePt: string;
  nameEn: string;
  category: FacilityConfigDef['category'];
  rvUnlockLevel: number;
  maxCount: number;
  ability: string | null;
  personality: string | null;
  unlocks: Record<number, number>;
  entriesByLevel: Array<{
    facilityLevel: number;
    rvUnlockLevel: number;
    entries: CatalogRecipeEntry[];
  }>;
}

export interface CatalogBundle {
  entries: CatalogRecipeEntry[];
  byKey: Map<string, CatalogRecipeEntry>;
  byItemId: Map<string, CatalogRecipeEntry[]>;
  usedInByItemId: Map<string, CatalogRecipeEntry[]>;
  machines: CatalogMachineSummary[];
}

const EXTRA_PT_NAMES: Record<string, string> = {
  ...EVOLUTION_ITEM_PT_NAMES,
  'mwn-honey-glazed-pumpkin-cup': 'Copo de Abóbora Glaceado com Mel',
  'mwn-glowfruit-lantern-set': 'Conjunto de Lanternas Brilha-Fruta',
  'mwn-golden-lantern-pumpkin-soup': 'Sopa Dourada de Abóbora e Lanterna',
  'mwn-sea-salt-roasted-pumpkin': 'Abóbora Assada com Sal Marinho',
  'mwn-candied-lanternfruit': 'Fruta-Lanterna Cristalizada',
  'mwn-magic-pumpkin-lantern': 'Lanterna de Abóbora Mágica',
  'mwn-memory-lantern': 'Lanterna da Memória',
  'mwn-magic-pumpkin-cake': 'Bolo de Abóbora Mágica',
  'mwn-gleam-fruit-nectar': 'Néctar de Fruta Reluzente',
  'mwn-magic-pumpkin': 'Abóbora Mágica',
  'mwn-memory-lanternfruit': 'Fruta-Lanterna da Memória',
};

const EXTRA_EN_NAMES: Record<string, string> = {
  orange_flower_rice_drink: 'Orange Flower Rice Drink',
  coconut_milk_lotion: 'Coconut Milk Lotion',
  snowmelt_cold_spring: 'Snowmelt Cold Spring',
  quick_snowmelt_cold_spring: 'Quick Snowmelt Cold Spring',
  agave_fiber: 'Agave Fiber',
  dried_orange_flower: 'Dried Orange Flower',
  orange_flower_skin_balm: 'Orange Flower Skin Balm',
  gold_speck_cap: 'Gold-Speck Cap',
  gold_dust: 'Gold Dust',
  gold_dust_sachet: 'Gold Dust Sachet',
  potato_starch: 'Potato Starch',
  shredded_coconut_cake: 'Shredded Coconut Cake',
  cranberry_soft_cake: 'Cranberry Soft Cake',
  sorghum: 'Sorghum',
  sorghum_fermented_mash: 'Sorghum Fermented Mash',
  faux_wood_frame: 'Faux-Wood Frame',
  ceramoclast_component: 'Ceramoclast Component',
  honey_coffee_bread: 'Honey Coffee Bread',
  pine_needle_ginger_candy: 'Pine Needle Ginger Candy',
  pine_needle_ginger_tea: 'Pine Needle Ginger Tea',
  pine_needle_wreath: 'Pine Needle Wreath',
  cedarwood_incense: 'Cedarwood Incense',
  gingerbread_base: 'Gingerbread Base',
  pine_needle_gingerbread_house: 'Pine Needle Gingerbread House',
  pine_needle_dye: 'Pine Needle Dye',
  pine_needle_coaster: 'Pine Needle Coaster',
  ginger_dye: 'Ginger Dye',
  gingerbread_man_stocking: 'Gingerbread Man Stocking',
  gingerbread_man: 'Gingerbread Man',
  ginger_yellow_scarf: 'Ginger Yellow Scarf',
  starfruit: 'Starfruit',
  honey: 'Honey',
  honey_balm: 'Honey Balm',
  shimmering_conch_shards: 'Shimmering Conch Shards',
  quick_shimmering_conch_shards: 'Quick Shimmering Conch Shards',
  shimmering_conch_sand: 'Shimmering Conch Sand',
  shimmering_conch_powder: 'Shimmering Conch Powder',
  sorghum_flour: 'Sorghum Flour',
  silver_ore: 'Silver Ore',
  bright_silver_powder: 'Bright Silver Powder',
  coffee_fruit: 'Coffee Fruit',
  coffee_beans: 'Coffee Beans',
  ground_coffee: 'Ground Coffee',
  sisal_plush_mat: 'Sisal Plush Mat',
  shimmering_conch_shawl: 'Shimmering Conch Shawl',
  premium_shimmering_conch_shawl: 'Premium Shimmering Conch Shawl',
  shimmering_conch_cushion: 'Shimmering Conch Cushion',
  hot_cocoa: 'Hot Cocoa',
  orange_flower_dew: 'Orange Flower Dew',
  agave_drink: 'Agave Drink',
  red_sorghum_rice_drink: 'Red Sorghum Rice Drink',
  sweet_cone: 'Sweet Cone',
  quick_sweet_cone: 'Quick Cone',
  sugar_core_sweet_cone: 'Sugar Core Sweet Cone',
  cocoa_sweet_cone: 'Cocoa Sweet Cone',
  iced_americano: 'Iced Americano',
  honey_starfruit_juice: 'Honey Starfruit Juice',
  mocha_sauce: 'Mocha Sauce',
  crystal_jelly: 'Crystal Jelly',
  savory_crystal_jelly_salad: 'Savory Crystal Jelly Salad',
  coffee_honey: 'Coffee Honey',
  salt_preserved_starfruit: 'Salt-Preserved Starfruit',
  dried_starfruit: 'Dried Starfruit',
  sorghum_porridge: 'Sorghum Porridge',
  orange_flower_syrup: 'Orange Flower Syrup',
  starfruit_jam: 'Starfruit Jam',
  star_diamond: 'Star Diamond',
  pearl_face_cream: 'Pearl Face Cream',
  pearl_powder: 'Pearl Powder',
  quicksilver_springstone: 'Quicksilver Springstone',
  premium_quicksilver_springstone: 'Premium Quicksilver Springstone',
  glitter_powder: 'Glitter Powder',
  orange_flower_scented_mat: 'Orange Flower Scented Mat',
  quick_cocoa: 'Quick Cocoa',
  quick_petals: 'Quick Petal',
  mixed_perfume: 'Mixed Perfume',
  premium_mixed_perfume: 'Premium Mixed Perfume',
  candied_orange_flower: 'Candied Orange Flower',
  starfruit_bread: 'Starfruit Bread',
  cocoa_sorghum_cookies: 'Cocoa Sorghum Cookies',
  'mwn-honey-glazed-pumpkin-cup': 'Honey-Glazed Pumpkin Cup',
  'mwn-glowfruit-lantern-set': 'Glowfruit Lantern Set',
  'mwn-golden-lantern-pumpkin-soup': 'Golden Lantern Pumpkin Soup',
  'mwn-sea-salt-roasted-pumpkin': 'Sea Salt Roasted Pumpkin',
  'mwn-candied-lanternfruit': 'Candied Lanternfruit',
  'mwn-magic-pumpkin-lantern': 'Magic Pumpkin Lantern',
  'mwn-memory-lantern': 'Memory Lantern',
  'mwn-magic-pumpkin-cake': 'Magic Pumpkin Cake',
  'mwn-gleam-fruit-nectar': 'Gleam Fruit Nectar',
  'mwn-magic-pumpkin': 'Magic Pumpkin',
  'mwn-memory-lanternfruit': 'Memory Lanternfruit',
};

const FACILITY_ID_TO_NAME: Record<string, string> = {
  farmland: 'Farmland',
  woodland: 'Woodland',
  mine: 'Mine',
  well: 'Well',
  tidewhisper_sandcastle: 'Tidewhisper Sandcastle',
  dewy_house: 'Dewy House',
  nimbus_bed: 'Nimbus Bed',
  starfall_hammock: 'Starfall Hammock',
  floral_windmill: 'Floral Windmill',
  heat_furnace: 'Heat Furnace',
  cooling_unit: 'Cooling Unit',
  sunlamp: 'Sunlamp',
  carousel_mill: 'Carousel Mill',
  crafting_table: 'Crafting Table',
  claw_game_cooker: 'Claw Game Cooker',
  jukebox_dryer: 'Jukebox Dryer',
  simmering_pot: 'Simmering Pot',
  phonolfactory_table: 'Phonolfactory Table',
  bouncy_brew_keg: 'Bouncy Brew Keg',
  blazing_stove: 'Blazing Stove',
  pickling_jar: 'Pickling Jar',
  joy_wheel_loom: 'Joy Wheel Loom',
  dance_pad_polisher: 'Dance Pad Polisher',
  aniipod_maker: 'Aniipod Maker',
  woodworking_bench: 'Woodworking Bench',
  chimney_kiln: 'Chimney Kiln',
};

const FACILITY_BY_NAME = new Map<string, FacilityConfigDef>(
  FACILITIES.map((f) => [f.name, f]),
);

export const FACILITY_NAME_TO_ID: Record<string, string> = Object.fromEntries(
  Object.entries(FACILITY_ID_TO_NAME).map(([id, name]) => [name, id]),
);

const PURCHASED_RECIPE_SET = new Set<string>([
  ...SPECIAL_RECIPES.map((s) => s.name),
  'orange_flower_rice_drink',
  'honey_coffee_bread',
]);

const MODULE_LABELS: Record<string, { pt: string; en: string }> = {
  ecological_module: { pt: 'Módulo Ecológico', en: 'Ecological Module' },
  kitchen_module: { pt: 'Módulo de Cozinha', en: 'Kitchen Module' },
  crafting_module: { pt: 'Módulo de Criação', en: 'Crafting Module' },
  resource_detector: { pt: 'Detector de Recursos', en: 'Resource Detector' },
};

export const CLIMATE_LABELS: Record<ClimateKey, { pt: string; en: string }> = {
  Warm: { pt: 'Afável', en: 'Warm' },
  Scorching: { pt: 'Escaldante', en: 'Scorching' },
  Cool: { pt: 'Fresco', en: 'Cool' },
  Freeze: { pt: 'Congelante', en: 'Freeze' },
  Adequate: { pt: 'Adequado', en: 'Adequate' },
};

export const CLIMATE_BUILDING_LABELS: Record<
  ClimateBuildingKey,
  { pt: string; en: string; conditionsPt: string; conditionsEn: string; rvUnlock: number }
> = {
  'Heat Furnace': {
    pt: 'Fornalha Térmica',
    en: 'Heat Furnace',
    conditionsPt: 'Afável · Escaldante',
    conditionsEn: 'Warm · Scorching',
    rvUnlock: 7,
  },
  'Cooling Unit': {
    pt: 'Unidade de Resfriamento',
    en: 'Cooling Unit',
    conditionsPt: 'Fresco · Congelante',
    conditionsEn: 'Cool · Freeze',
    rvUnlock: 7,
  },
  Sunlamp: {
    pt: 'Lâmpada Solar',
    en: 'Sunlamp',
    conditionsPt: 'Adequado',
    conditionsEn: 'Adequate',
    rvUnlock: 9,
  },
};

export const EXTRA_FACILITY_LABELS: Record<string, { pt: string; en: string }> = {
  'Heat Furnace': { pt: 'Fornalha Térmica', en: 'Heat Furnace' },
  'Cooling Unit': { pt: 'Unidade de Resfriamento', en: 'Cooling Unit' },
  Sunlamp: { pt: 'Lâmpada Solar', en: 'Sunlamp' },
};

function titleCaseId(id: string): string {
  return id
    .replace(/^mwn-/, '')
    .split(/[_-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function resolveClimateBuilding(climate: string | null | undefined): ClimateBuildingKey | null {
  if (climate === 'Warm' || climate === 'Scorching') return 'Heat Furnace';
  if (climate === 'Cool' || climate === 'Freeze') return 'Cooling Unit';
  if (climate === 'Adequate') return 'Sunlamp';
  return null;
}

export function formatDurationCompact(seconds: number | null, lang: LanguageCode): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return '—';
  const rounded = Math.round(seconds);
  if (rounded < 60) {
    return `${rounded}s`;
  }
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  if (mins < 60) {
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

export function getFacilityDisplayName(facilityName: string, lang: LanguageCode): string {
  if (lang === 'pt-BR') {
    return (
      MACHINE_PLANNER_TRANSLATIONS['pt-BR'].facilities[facilityName] ||
      EXTRA_FACILITY_LABELS[facilityName]?.pt ||
      facilityName
    );
  }
  return (
    MACHINE_PLANNER_TRANSLATIONS.en.facilities[facilityName] ||
    EXTRA_FACILITY_LABELS[facilityName]?.en ||
    facilityName
  );
}

export function getAbilityDisplayName(ability: string | null, lang: LanguageCode): string | null {
  if (!ability) return null;
  return MACHINE_PLANNER_TRANSLATIONS[lang].abilities[ability] || ability;
}

export function getPersonalityDisplayName(
  personality: string | null,
  lang: LanguageCode,
): string | null {
  if (!personality) return null;
  return MACHINE_PLANNER_TRANSLATIONS[lang].personalities[personality] || personality;
}

function getItemLocalizedNames(
  itemId: string,
  itemsById: Map<string, ItemRecord>,
  fallbackEn?: string | null,
): { pt: string; en: string } {
  const dbItem = itemsById.get(itemId);
  const en =
    dbItem?.name?.en?.trim() ||
    EXTRA_EN_NAMES[itemId] ||
    fallbackEn?.trim() ||
    titleCaseId(itemId);
  const pt =
    EXTRA_PT_NAMES[itemId] ||
    dbItem?.name?.['pt-BR']?.trim() ||
    en;
  return { pt, en };
}

function resolveItemImage(
  itemId: string,
  itemImageUrls: Record<string, string>,
  itemsById: Map<string, ItemRecord>,
): string | null {
  if (itemImageUrls[itemId]) return itemImageUrls[itemId];
  const dbImg = itemsById.get(itemId)?.image_url;
  if (dbImg) return dbImg;
  if (itemId.startsWith('quick_')) {
    const baseId = itemId.slice('quick_'.length);
    if (itemImageUrls[baseId]) return itemImageUrls[baseId];
    const baseImg = itemsById.get(baseId)?.image_url;
    if (baseImg) return baseImg;
  }
  return null;
}

export function getFacilityRvUnlock(
  unlocks: Record<number, number> | undefined,
  facilityLevelReq: number,
): number {
  if (!unlocks) return 1;
  if (typeof unlocks[facilityLevelReq] === 'number') return unlocks[facilityLevelReq];
  const keys = Object.keys(unlocks)
    .map(Number)
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
  if (keys.length === 0) return 1;
  let chosen = unlocks[keys[0]] ?? 1;
  for (const k of keys) {
    if (k <= facilityLevelReq) {
      chosen = unlocks[k] ?? chosen;
    } else {
      break;
    }
  }
  return chosen;
}

export function normalizeFacilitySlug(raw: string | null | undefined): string {
  return (raw ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
}

function getRecipeSourceName(rec: RecipeRecord): string {
  return rec.source && typeof rec.source === 'object' && !Array.isArray(rec.source)
    ? String((rec.source as { name?: unknown }).name ?? '')
    : '';
}

function isCatalogEditedRecipe(rec: RecipeRecord): boolean {
  const src = getRecipeSourceName(rec);
  return (
    src === 'Catalog editor' ||
    rec.verification_status === 'edited_in_catalog' ||
    rec.data_status === 'modified_in_audit'
  );
}

function isUserOrEditedRecipe(rec: RecipeRecord, meta?: RecordAuditMeta): boolean {
  const src = getRecipeSourceName(rec);
  return (
    isCatalogEditedRecipe(rec) ||
    src === 'Catalog creator' ||
    src === 'Manual Database Review entry' ||
    rec.verification_status === 'created_by_user_unverified' ||
    Boolean(meta?.modifiedInAudit) ||
    Boolean(meta?.createdInAudit)
  );
}

export function buildLearnedFacilityUnlocks(
  recipes: readonly RecipeRecord[],
  recipeMeta?: ReadonlyMap<string, RecordAuditMeta>,
): Record<string, Record<number, number>> {
  const learned: Record<string, Record<number, number>> = {};
  for (const fac of FACILITIES) {
    learned[normalizeFacilitySlug(fac.slug)] = { ...fac.unlocks };
  }

  const isPermanentUnlockSource = (rec: RecipeRecord): boolean =>
    rec.availability !== 'event_limited' &&
    !rec.event_id &&
    Boolean(rec.facility_id) &&
    typeof rec.facility_level_required === 'number' &&
    Number.isFinite(rec.facility_level_required) &&
    rec.facility_level_required >= 1 &&
    typeof rec.motorhome_level_required === 'number' &&
    Number.isFinite(rec.motorhome_level_required) &&
    rec.motorhome_level_required >= 1;

  // Pass 1: baseline imported permanent recipes fill levels missing from static FACILITIES
  for (const rec of recipes) {
    if (!isPermanentUnlockSource(rec)) continue;
    const slug = normalizeFacilitySlug(rec.facility_id);
    const facLv = Math.round(rec.facility_level_required as number);
    const rvLv = Math.round(rec.motorhome_level_required as number);
    if (!learned[slug]) learned[slug] = {};
    if (learned[slug][facLv] === undefined) {
      learned[slug][facLv] = rvLv;
    }
  }

  // Pass 2: user-created or edited permanent recipes override/add levels (latest edit wins)
  const userEdited: Array<{ rec: RecipeRecord; idx: number; reviewedAt: string }> = [];
  recipes.forEach((rec, idx) => {
    if (!isPermanentUnlockSource(rec)) return;
    const meta = recipeMeta?.get(rec.id);
    if (!isUserOrEditedRecipe(rec, meta)) return;
    userEdited.push({
      rec,
      idx,
      reviewedAt: meta?.reviewedAt ?? '',
    });
  });

  userEdited.sort((a, b) => {
    if (a.reviewedAt !== b.reviewedAt) return a.reviewedAt.localeCompare(b.reviewedAt);
    return a.idx - b.idx;
  });

  for (const { rec } of userEdited) {
    const slug = normalizeFacilitySlug(rec.facility_id);
    const facLv = Math.round(rec.facility_level_required as number);
    const rvLv = Math.round(rec.motorhome_level_required as number);
    if (!learned[slug]) learned[slug] = {};
    learned[slug][facLv] = rvLv;
  }

  return learned;
}

function resolveRvUnlockLevel(
  facilityName: string,
  facilityLevelReq: number,
  explicitRvLevel?: number | null,
  isSeasonHarvestMoon?: boolean,
  learnedUnlocks?: Record<string, Record<number, number>>,
): number {
  const fac = FACILITY_BY_NAME.get(facilityName);
  const facSlug = normalizeFacilitySlug(fac?.slug ?? facilityName);
  const unlocksMap = learnedUnlocks?.[facSlug] ?? fac?.unlocks;
  const baseFromFacility = getFacilityRvUnlock(unlocksMap, facilityLevelReq);
  if (typeof explicitRvLevel === 'number' && Number.isFinite(explicitRvLevel) && explicitRvLevel >= 1) {
    return explicitRvLevel;
  }
  if (isSeasonHarvestMoon) {
    return Math.max(SEASON.minHomeLevel, baseFromFacility);
  }
  return baseFromFacility;
}

export function buildCatalogBundle(params: {
  items: ItemRecord[];
  recipes: RecipeRecord[];
  recipeMeta?: ReadonlyMap<string, RecordAuditMeta>;
  history?: readonly HistoryEntry[];
}): CatalogBundle {
  const { items, recipes, recipeMeta, history } = params;
  const latestHistoryByEntity = new Map<string, string>();
  if (history) {
    for (const h of history) {
      const key = `${h.entityType}:${h.entityId}`;
      const prev = latestHistoryByEntity.get(key);
      if (!prev || h.timestamp > prev) {
        latestHistoryByEntity.set(key, h.timestamp);
      }
    }
  }
  const learnedUnlocks = buildLearnedFacilityUnlocks(recipes, recipeMeta);
  const itemsById = new Map<string, ItemRecord>(items.map((i) => [i.id, i]));
  const recipesById = new Map<string, RecipeRecord>(recipes.map((r) => [r.id, r]));
  const vaultIndexById = new Map<string, number>(recipes.map((r, idx) => [r.id, idx]));
  const recipesByFacAndOutput = new Map<string, RecipeRecord>();
  for (const r of recipes) {
    if (r.facility_id && r.output_item_id) {
      const key = `${r.facility_id}__${r.output_item_id}`;
      if (!recipesByFacAndOutput.has(key) || isCatalogEditedRecipe(r)) {
        recipesByFacAndOutput.set(key, r);
      }
    }
  }

  const computeRecentMeta = (
    rec: RecipeRecord | undefined | null,
    explicitIdx?: number,
  ): { isRecentlyAdded: boolean; addedOrder: number; lastModifiedAt: string | null } => {
    if (!rec) {
      return { isRecentlyAdded: false, addedOrder: -1, lastModifiedAt: null };
    }
    const vaultIdx = explicitIdx ?? vaultIndexById.get(rec.id) ?? -1;
    const src = getRecipeSourceName(rec);
    const meta = recipeMeta?.get(rec.id);
    const recHist = latestHistoryByEntity.get(`recipe:${rec.id}`) ?? null;
    const itemHist = latestHistoryByEntity.get(`item:${rec.output_item_id}`) ?? null;
    const metaTs =
      meta?.createdInAudit || meta?.modifiedInAudit ? meta.reviewedAt || null : null;
    const candidates = [recHist, itemHist, metaTs].filter((x): x is string => Boolean(x));
    candidates.sort((a, b) => b.localeCompare(a));
    const lastModifiedAt = candidates[0] ?? null;
    const isRecentStatus =
      rec.data_status === 'verified_promoted_from_user_catalog' ||
      rec.data_status === 'active_event' ||
      rec.data_status === 'created_in_audit_pending_verification' ||
      rec.data_status === 'modified_in_audit' ||
      rec.verification_status === 'user_verified_catalog_entry' ||
      rec.verification_status === 'edited_in_catalog' ||
      rec.verification_status === 'created_by_user_unverified';
    const isRecent =
      isCatalogEditedRecipe(rec) ||
      src === 'Catalog creator' ||
      src === 'Catalog entry' ||
      src === 'Manual Database Review entry' ||
      isRecentStatus ||
      Boolean(meta?.createdInAudit) ||
      Boolean(meta?.modifiedInAudit) ||
      Boolean(lastModifiedAt);
    return {
      isRecentlyAdded: isRecent,
      addedOrder: isRecent ? vaultIdx : -1,
      lastModifiedAt,
    };
  };
  const adapted = adaptCatalogForOptimizer({
    mode: 'integrated',
    verifiedOnly: false,
    items,
    recipes,
    facilities: [],
  });
  const imageMap = adapted.itemImageUrls;

  const entries: CatalogRecipeEntry[] = [];
  const seenKeys = new Set<string>();
  const seenItemFacility = new Set<string>();

  const pushEntry = (entry: CatalogRecipeEntry) => {
    if (seenKeys.has(entry.key)) return;
    seenKeys.add(entry.key);
    seenItemFacility.add(`${entry.itemId}::${entry.facility}`);
    entries.push(entry);
  };

  // 1. Permanent embedded recipes & resource nodes
  const embeddedPerm = getEmbeddedItems().filter((row) => !row.name.includes('__uncovered'));
  const embeddedByproductByKey = new Map<string, CatalogByproduct>();
  for (const row of embeddedPerm) {
    const facSlug =
      FACILITY_NAME_TO_ID[row.facility] ??
      row.facility.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const canonicalKey = `${facSlug}__${row.name}`;
    const byproduct: CatalogByproduct | null = row.byproduct
      ? {
          itemId: row.byproduct[0] === 'Wood Blocks' ? 'wood_block' : 'mineral_sand',
          namePt: row.byproduct[0] === 'Wood Blocks' ? 'Bloco de Madeira' : 'Areia Mineral',
          nameEn: row.byproduct[0],
          quantity: row.byproduct[1],
        }
      : null;
    if (byproduct) {
      embeddedByproductByKey.set(canonicalKey, byproduct);
    }
    const matchingVaultRec =
      recipesById.get(canonicalKey) ?? recipesByFacAndOutput.get(canonicalKey);
    if (matchingVaultRec && isCatalogEditedRecipe(matchingVaultRec)) {
      continue;
    }
    const facDef = FACILITY_BY_NAME.get(row.facility);
    const names = getItemLocalizedNames(row.name, itemsById);
    const dbItem = itemsById.get(row.name);
    const climate = (row.environment as ClimateKey | null) ?? null;
    const ingredients: CatalogIngredient[] = (row.raw_materials ?? []).map((matId, idx) => {
      const matNames = getItemLocalizedNames(matId, itemsById);
      return {
        itemId: matId,
        namePt: matNames.pt,
        nameEn: matNames.en,
        quantity: row.required_amount?.[idx] ?? 1,
        imageUrl: resolveItemImage(matId, imageMap, itemsById),
      };
    });

    const modReq: CatalogModuleReq | null = row.module_requirement
      ? {
          moduleId: row.module_requirement[0],
          namePt: MODULE_LABELS[row.module_requirement[0]]?.pt ?? titleCaseId(row.module_requirement[0]),
          nameEn: MODULE_LABELS[row.module_requirement[0]]?.en ?? titleCaseId(row.module_requirement[0]),
          level: row.module_requirement[1],
        }
      : null;

    const sellCurrency: SellCurrencyKey =
      row.sell_currency === 'aniimo_exp'
        ? 'aniimo_exp'
        : row.sell_currency === 'aniipods'
          ? 'aniipods'
          : row.sell_currency === 'none' || row.sell_value <= 0
            ? 'none'
            : 'coins';

    pushEntry({
      key: `${row.facility}::${row.name}`,
      itemId: row.name,
      namePt: names.pt,
      nameEn: names.en,
      imageUrl: resolveItemImage(row.name, imageMap, itemsById),
      facility: row.facility,
      facilityPt: getFacilityDisplayName(row.facility, 'pt-BR'),
      facilityEn: getFacilityDisplayName(row.facility, 'en'),
      facilityCategory: facDef?.category ?? 'Materials Processing',
      facilityLevelReq: row.facility_level,
      rvUnlockLevel: resolveRvUnlockLevel(
        row.facility,
        row.facility_level,
        null,
        false,
        learnedUnlocks,
      ),
      moduleReq: modReq,
      ingredients,
      seedCost: row.cost ?? null,
      sellValue: row.sell_value,
      sellCurrency,
      yieldAmount: row.yield_amount,
      productionTimeSec: row.production_time > 0 ? row.production_time : null,
      foodEnergy: dbItem?.food_energy ?? row.energy ?? null,
      climate,
      climateBuilding: resolveClimateBuilding(climate),
      byproduct,
      isQuickRecipe: row.name.startsWith('quick_'),
      isPurchasedRecipe: PURCHASED_RECIPE_SET.has(row.name),
      isEvent: false,
      eventNamePt: null,
      eventNameEn: null,
      ability: facDef?.ability ?? (row.facility === 'Farmland' ? 'Grass' : null),
      personality: facDef?.personality ?? null,
      recipeId: matchingVaultRec?.id ?? null,
      origFacilitySlug: facSlug,
      isCustomOrEdited: false,
      ...computeRecentMeta(matchingVaultRec),
    });
  }

  // 2. Harvest Moon Festival items (embedded season CSV)
  const embeddedSeason = getEmbeddedSeasonItems().filter(
    (row) => !row.name.includes('__uncovered'),
  );
  for (const row of embeddedSeason) {
    const facSlug =
      FACILITY_NAME_TO_ID[row.facility] ??
      row.facility.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const canonicalKey = `${facSlug}__${row.name}`;
    const matchingVaultRec =
      recipesById.get(canonicalKey) ?? recipesByFacAndOutput.get(canonicalKey);
    if (matchingVaultRec && isCatalogEditedRecipe(matchingVaultRec)) {
      continue;
    }
    const facDef = FACILITY_BY_NAME.get(row.facility);
    const names = getItemLocalizedNames(row.name, itemsById);
    const dbItem = itemsById.get(row.name);
    const ingredients: CatalogIngredient[] = (row.raw_materials ?? []).map((matId, idx) => {
      const matNames = getItemLocalizedNames(matId, itemsById);
      return {
        itemId: matId,
        namePt: matNames.pt,
        nameEn: matNames.en,
        quantity: row.required_amount?.[idx] ?? 1,
        imageUrl: resolveItemImage(matId, imageMap, itemsById),
      };
    });

    pushEntry({
      key: `${row.facility}::${row.name}`,
      itemId: row.name,
      namePt: names.pt,
      nameEn: names.en,
      imageUrl: resolveItemImage(row.name, imageMap, itemsById),
      facility: row.facility,
      facilityPt: getFacilityDisplayName(row.facility, 'pt-BR'),
      facilityEn: getFacilityDisplayName(row.facility, 'en'),
      facilityCategory: facDef?.category ?? 'Materials Processing',
      facilityLevelReq: row.facility_level,
      rvUnlockLevel: resolveRvUnlockLevel(
        row.facility,
        row.facility_level,
        null,
        true,
        learnedUnlocks,
      ),
      moduleReq: null,
      ingredients,
      seedCost: row.season?.seed_cost ?? row.cost ?? null,
      sellValue: row.sell_value,
      sellCurrency: row.sell_value > 0 ? 'coins' : 'none',
      yieldAmount: row.yield_amount,
      productionTimeSec: row.production_time > 0 ? row.production_time : null,
      foodEnergy: dbItem?.food_energy ?? row.energy ?? null,
      climate: null,
      climateBuilding: null,
      byproduct: null,
      isQuickRecipe: false,
      isPurchasedRecipe: false,
      isEvent: true,
      eventNamePt: 'Festival da Lua da Colheita',
      eventNameEn: 'Harvest Moon Festival',
      ability: facDef?.ability ?? (row.facility === 'Farmland' ? 'Grass' : null),
      personality: facDef?.personality ?? null,
      recipeId: matchingVaultRec?.id ?? null,
      origFacilitySlug: facSlug,
      isCustomOrEdited: false,
      ...computeRecentMeta(matchingVaultRec),
    });
  }

  // 3. Vault-only event, special & user-created/edited DB recipes
  for (let vaultIdx = 0; vaultIdx < recipes.length; vaultIdx++) {
    const rec = recipes[vaultIdx];
    const facilityName = FACILITY_ID_TO_NAME[rec.facility_id ?? ''] ?? rec.facility_id ?? '';
    if (!facilityName) continue;

    const dedupKey = `${rec.output_item_id}::${facilityName}`;
    const sourceName = getRecipeSourceName(rec);
    const isMirrorOfEmbedded =
      seenItemFacility.has(dedupKey) &&
      !isCatalogEditedRecipe(rec) &&
      (rec.id === `${rec.facility_id}__${rec.output_item_id}` ||
        sourceName === 'Homeland Forge Table');
    if (isMirrorOfEmbedded) continue;

    const facDef = FACILITY_BY_NAME.get(facilityName);
    const outItem = itemsById.get(rec.output_item_id);
    const fallbackNames = getItemLocalizedNames(rec.output_item_id, itemsById);
    const customEn = rec.name?.en?.trim();
    const customPt = rec.name?.['pt-BR']?.trim();
    const names = {
      en: customEn || fallbackNames.en,
      pt: customPt || customEn || fallbackNames.pt,
    };

    const ingredients: CatalogIngredient[] = (rec.ingredients ?? []).map((ing) => {
      const ingNames = getItemLocalizedNames(ing.item_id, itemsById, ing.display_name);
      return {
        itemId: ing.item_id,
        namePt: ingNames.pt,
        nameEn: ingNames.en,
        quantity: ing.quantity ?? 1,
        imageUrl: resolveItemImage(ing.item_id, imageMap, itemsById),
      };
    });

    const facLevel = rec.facility_level_required ?? 1;
    const sellPrice = rec.sell_value ?? outItem?.sell_price ?? 0;
    const rawCurrency = (rec.sell_currency ?? outItem?.sell_currency ?? 'coins').toLowerCase();
    const sellCurrency: SellCurrencyKey =
      rawCurrency === 'aniimo_exp'
        ? 'aniimo_exp'
        : rawCurrency === 'aniipod' || rawCurrency === 'aniipods'
          ? 'aniipods'
          : rawCurrency === 'none' || !sellPrice || sellPrice <= 0
            ? 'none'
            : 'coins';
    const isMwn = rec.event_id === 'magical_wonder_night_2026' || rec.id.startsWith('mwn-');
    const climate = (rec.environment_requirement as ClimateKey | null) ?? null;

    let modReq: CatalogModuleReq | null = null;
    if (rec.module_requirement) {
      const parts = rec.module_requirement.split(':');
      if (parts.length === 2 && Number.isFinite(Number(parts[1]))) {
        const mId = parts[0].trim();
        modReq = {
          moduleId: mId,
          namePt: MODULE_LABELS[mId]?.pt ?? titleCaseId(mId),
          nameEn: MODULE_LABELS[mId]?.en ?? titleCaseId(mId),
          level: Number(parts[1]),
        };
      }
    }

    const baseKey = `${facilityName}::${rec.output_item_id}`;
    const entryKey = seenKeys.has(baseKey) ? `${baseKey}::${rec.id}` : baseKey;
    const seedCost =
      typeof rec.seed_cost === 'number'
        ? rec.seed_cost
        : (facilityName === 'Farmland' || facilityName === 'Woodland') &&
            typeof outItem?.purchase_price === 'number'
          ? outItem.purchase_price
          : null;

    let resolvedByproduct: CatalogByproduct | null = null;
    if (rec.byproduct && rec.byproduct.item_id && (rec.byproduct.quantity ?? 0) > 0) {
      const bypNames = getItemLocalizedNames(
        rec.byproduct.item_id,
        itemsById,
        rec.byproduct.display_name,
      );
      resolvedByproduct = {
        itemId: rec.byproduct.item_id,
        namePt: bypNames.pt,
        nameEn: bypNames.en,
        quantity: rec.byproduct.quantity as number,
      };
    } else if (rec.byproduct === undefined && rec.facility_id && rec.output_item_id) {
      resolvedByproduct =
        embeddedByproductByKey.get(`${rec.facility_id}__${rec.output_item_id}`) ?? null;
    }

    pushEntry({
      key: entryKey,
      itemId: rec.output_item_id,
      namePt: names.pt,
      nameEn: names.en,
      imageUrl: rec.image_url?.trim() || resolveItemImage(rec.output_item_id, imageMap, itemsById),
      facility: facilityName,
      facilityPt: getFacilityDisplayName(facilityName, 'pt-BR'),
      facilityEn: getFacilityDisplayName(facilityName, 'en'),
      facilityCategory: facDef?.category ?? 'Materials Processing',
      facilityLevelReq: facLevel,
      rvUnlockLevel: resolveRvUnlockLevel(
        facilityName,
        facLevel,
        rec.motorhome_level_required,
        false,
        learnedUnlocks,
      ),
      moduleReq: modReq,
      ingredients,
      seedCost,
      sellValue: typeof sellPrice === 'number' ? sellPrice : 0,
      sellCurrency,
      yieldAmount: rec.output_quantity ?? 1,
      productionTimeSec: rec.production_time_seconds ?? null,
      foodEnergy: rec.food_energy ?? outItem?.food_energy ?? null,
      climate,
      climateBuilding: resolveClimateBuilding(climate),
      byproduct: resolvedByproduct,
      isQuickRecipe: rec.output_item_id.startsWith('quick_'),
      isPurchasedRecipe: PURCHASED_RECIPE_SET.has(rec.output_item_id),
      isEvent: rec.availability === 'event_limited' || Boolean(rec.event_id),
      eventNamePt:
        resolveEventDisplayName(rec.event_id, 'pt-BR') ??
        (isMwn
          ? 'Noite Mágica das Maravilhas'
          : rec.availability === 'event_limited'
            ? 'Ode ao Gelo Estelar'
            : null),
      eventNameEn:
        resolveEventDisplayName(rec.event_id, 'en') ??
        (isMwn
          ? 'Magical Wonder Night'
          : rec.availability === 'event_limited'
            ? 'Starfrost Ode'
            : null),
      ability: facDef?.ability ?? rec.aniimo_work_ability ?? null,
      personality: facDef?.personality ?? null,
      recipeId: rec.id,
      origFacilitySlug: rec.facility_id ?? '',
      isCustomOrEdited:
        isCatalogEditedRecipe(rec) ||
        sourceName === 'Catalog creator' ||
        rec.verification_status === 'created_by_user_unverified',
      ...computeRecentMeta(rec, vaultIdx),
    });
  }

  const byKey = new Map<string, CatalogRecipeEntry>();
  const byItemId = new Map<string, CatalogRecipeEntry[]>();
  const usedInByItemId = new Map<string, CatalogRecipeEntry[]>();

  for (const entry of entries) {
    byKey.set(entry.key, entry);
    const list = byItemId.get(entry.itemId) ?? [];
    list.push(entry);
    byItemId.set(entry.itemId, list);

    for (const ing of entry.ingredients) {
      const canonIngId = canonicalBaseItemName(ing.itemId);
      const consumers = usedInByItemId.get(canonIngId) ?? [];
      if (!consumers.some((c) => c.key === entry.key)) {
        consumers.push(entry);
      }
      usedInByItemId.set(canonIngId, consumers);
    }
  }

  const machines: CatalogMachineSummary[] = FACILITIES.map((fac) => {
    const facEntries = entries.filter((e) => e.facility === fac.name);
    const facSlug = normalizeFacilitySlug(fac.slug);
    const facUnlocks = learnedUnlocks[facSlug] ?? fac.unlocks;
    const byLevelMap = new Map<number, CatalogRecipeEntry[]>();
    for (const e of facEntries) {
      const bucket = byLevelMap.get(e.facilityLevelReq) ?? [];
      bucket.push(e);
      byLevelMap.set(e.facilityLevelReq, bucket);
    }

    const levelKeys = Array.from(
      new Set([
        ...Object.keys(facUnlocks).map(Number),
        ...Array.from(byLevelMap.keys()),
      ]),
    ).sort((a, b) => a - b);

    const entriesByLevel = levelKeys.map((lvl) => ({
      facilityLevel: lvl,
      rvUnlockLevel: getFacilityRvUnlock(facUnlocks, lvl),
      entries: (byLevelMap.get(lvl) ?? []).sort((a, b) => a.namePt.localeCompare(b.namePt)),
    }));

    return {
      name: fac.name,
      namePt: getFacilityDisplayName(fac.name, 'pt-BR'),
      nameEn: getFacilityDisplayName(fac.name, 'en'),
      category: fac.category,
      rvUnlockLevel: facUnlocks[1] ?? 1,
      maxCount: fac.counts[fac.counts.length - 1] ?? fac.defaultCount,
      ability: fac.ability ?? (fac.name === 'Farmland' ? 'Grass' : null),
      personality: fac.personality ?? null,
      unlocks: facUnlocks,
      entriesByLevel,
    };
  });

  return {
    entries,
    byKey,
    byItemId,
    usedInByItemId,
    machines,
  };
}
