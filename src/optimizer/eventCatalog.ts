import type { EventRecord, ItemRecord, RecipeRecord } from '../db/types';
import type { LanguageCode } from '../i18n/translations';

export const ACTIVE_EVENT_ID = 'ode_ao_gelo_estelar';
export const ACTIVE_EVENT_CURRENCY_ID = 'frutas_sino_de_gelo';
export const EVENT_MIN_HOME_LEVEL = 10;
export const EVENT_FROSTBELL_COST_PER_PLOT = 4;
export const EVENT_CROP_YIELD_PER_PLOT = 8;
export const DEFAULT_EVENT_PINE_PLOTS = 4;
export const DEFAULT_EVENT_GINGER_PLOTS = 4;
export const DEFAULT_EVENT_CYCLES_PER_DAY = 6;
export const MAX_EVENT_PLOTS_PER_CROP = 40;
export const MAX_EVENT_CYCLES_PER_DAY = 36;
export const DAILY_EVENT_CURRENCY_MAX =
  MAX_EVENT_PLOTS_PER_CROP * 2 * MAX_EVENT_CYCLES_PER_DAY * EVENT_FROSTBELL_COST_PER_PLOT;
export const DEFAULT_EVENT_DAILY_BUDGET =
  (DEFAULT_EVENT_PINE_PLOTS + DEFAULT_EVENT_GINGER_PLOTS) *
  DEFAULT_EVENT_CYCLES_PER_DAY *
  EVENT_FROSTBELL_COST_PER_PLOT;
export const ACTIVE_EVENT_START_DATE = '2026-12-10';
export const ACTIVE_EVENT_END_DATE = '2027-01-20';

export const ACTIVE_EVENT_ITEM_ICONS = {
  ice_pine: './assets/icons/ic_18a4acbb83a24d.webp',
  little_ginger: './assets/icons/ic_9dfceaf7723ba3.webp',
  frutas_sino_de_gelo:
    './assets/icons/ic_8830ea3ae30c2f.webp',
} as const;

export const ACTIVE_EVENT_CURRENCY_ICON_URL = ACTIVE_EVENT_ITEM_ICONS.frutas_sino_de_gelo;

export const LEGACY_HARVEST_MOON_EVENT_IDS = new Set<string>([
  'harvest_moon_festival',
  'harvest_moon_2026',
]);

export const LEGACY_HARVEST_MOON_ITEM_IDS = new Set<string>([
  'moonray_wheat',
  'moondew_radish',
  'harvest_platter',
  'umbral_pickle',
  'umbral_hot_pot',
  'umbral_sweet_and_spicy_sauce',
]);

export const ACTIVE_EVENT_DISPLAY_NAME = {
  en: 'Starfrost Ode',
  'pt-BR': 'Ode ao Gelo Estelar',
  es: 'Oda al Hielo Estelar',
} as const;

export const ACTIVE_EVENT_CURRENCY_NAME = {
  en: 'Frostbell Fruits',
  'pt-BR': 'Frutas Sino de Gelo',
  es: 'Frutas Campana de Hielo',
} as const;

export function resolveEventDisplayName(
  eventId: string | null | undefined,
  lang: LanguageCode,
): string | null {
  if (!eventId) return null;
  if (eventId === ACTIVE_EVENT_ID) {
    return ACTIVE_EVENT_DISPLAY_NAME[lang] ?? ACTIVE_EVENT_DISPLAY_NAME.en;
  }
  if (eventId === 'magical_wonder_night_2026') {
    if (lang === 'pt-BR') return 'Noite Mágica das Maravilhas';
    return 'Magical Wonder Night';
  }
  if (LEGACY_HARVEST_MOON_EVENT_IDS.has(eventId)) {
    if (lang === 'pt-BR') return 'Festival da Lua da Colheita';
    return 'Harvest Moon Festival';
  }
  if (lang === 'pt-BR') return 'Evento Sazonal';
  return 'Seasonal Event';
}

export function isExpiredLegacyEventRecord(
  eventId?: string | null,
  itemId?: string | null,
): boolean {
  if (eventId && LEGACY_HARVEST_MOON_EVENT_IDS.has(eventId)) return true;
  if (itemId && LEGACY_HARVEST_MOON_ITEM_IDS.has(itemId)) return true;
  return false;
}

export const ACTIVE_EVENT_RECORD: EventRecord = {
  id: ACTIVE_EVENT_ID,
  name: {
    en: ACTIVE_EVENT_DISPLAY_NAME.en,
    'pt-BR': ACTIVE_EVENT_DISPLAY_NAME['pt-BR'],
    es: ACTIVE_EVENT_DISPLAY_NAME.es,
  },
  type: 'seasonal_event',
  status_as_of: ACTIVE_EVENT_START_DATE,
  start_date: ACTIVE_EVENT_START_DATE,
  end_date_server_time: ACTIVE_EVENT_END_DATE,
  timezone_note: 'De 10 de dezembro de 2026 até 20 de janeiro de 2027.',
  motorhome_level_required: EVENT_MIN_HOME_LEVEL,
  magical_crops: [
    {
      item_id: 'ice_pine',
      seed_item_id: 'ice_pine_seed',
      seed_cost: 4,
      seed_currency: ACTIVE_EVENT_CURRENCY_ID,
      yield_per_seed: 8,
      growth_time_minutes: 40,
      data_status: 'active_event',
    },
    {
      item_id: 'little_ginger',
      seed_item_id: 'little_ginger_seed',
      seed_cost: 4,
      seed_currency: ACTIVE_EVENT_CURRENCY_ID,
      yield_per_seed: 8,
      growth_time_minutes: 40,
      data_status: 'active_event',
    },
  ],
  daily_tasks: [
    {
      task: 'Missões e plantações do evento Ode ao Gelo Estelar (4 Frutas Sino de Gelo por semente)',
      weird_jelly_beans: DEFAULT_EVENT_DAILY_BUDGET,
      additional_reward: 'Frutas Sino de Gelo',
    },
  ],
  data_status: 'active_event',
  notes:
    'Evento ativo de 10/12/2026 até 20/01/2027. Sementes de Agulhas de Pinheiro (Bosque, clima Adequado, custo 4, rende 8 + 122 Madeiras Brutas) e Sementes de Gengibrezinho (Fazenda, clima Afável, custo 4, rende 8).',
};

export const ACTIVE_EVENT_CURRENCY_ITEM: ItemRecord = {
  id: ACTIVE_EVENT_CURRENCY_ID,
  name: {
    en: 'Frostbell Fruit',
    'pt-BR': 'Fruta Sino de Gelo',
    es: 'Fruta Campana de Hielo',
  },
  category: 'currency_or_reward',
  category_label: 'Event Currency',
  availability: 'event_limited',
  event_id: ACTIVE_EVENT_ID,
  rarity: 'event',
  image_url: ACTIVE_EVENT_CURRENCY_ICON_URL,
  data_status: 'active_event',
  verification_status: 'verified',
  source: { name: 'Starfrost Ode' },
  notes:
    'Moeda sazonal do evento Ode ao Gelo Estelar / Starfrost Ode (10/12/2026 a 20/01/2027) usada para comprar sementes do evento.',
};

export interface ActiveEventCropSeedSpec {
  item: ItemRecord;
  recipe: RecipeRecord;
  facilityName: 'Woodland' | 'Farmland';
  climate: 'Adequate' | 'Warm';
  seedCost: number;
  yieldAmount: number;
  defaultProductionTimeSeconds: number;
  defaultSellValue: number;
  defaultByproduct?: { item_id: 'wood_block' | 'mineral_sand'; quantity: number } | null;
}

export const ACTIVE_EVENT_CROP_SPECS: readonly ActiveEventCropSeedSpec[] = [
  {
    item: {
      id: 'ice_pine',
      name: {
        en: 'Frostpine Needles',
        'pt-BR': 'Agulhas de Pinheiro',
        es: 'Agujas de Pino Helado',
      },
      category: 'raw_resource',
      category_label: 'Event Crops',
      product_nature: 'raw',
      purchase_price: 4,
      shop_currency: ACTIVE_EVENT_CURRENCY_ID,
      shop_source: ACTIVE_EVENT_DISPLAY_NAME['pt-BR'],
      sell_price: 82,
      sell_currency: 'coins',
      origin: 'gathered',
      availability: 'event_limited',
      event_id: ACTIVE_EVENT_ID,
      rarity: 'event',
      motorhome_level_required: EVENT_MIN_HOME_LEVEL,
      growth_time_seconds: 2400,
      image_url: ACTIVE_EVENT_ITEM_ICONS.ice_pine,
      acquisition: {
        mode: 'home_production',
        facility: 'Woodland',
        facility_level: 1,
        output_quantity: 8,
      },
      data_status: 'active_event',
      verification_status: 'verified',
      source: { name: 'Starfrost Ode' },
      notes:
        'Sementes de Agulhas de Pinheiro: custam 4 Frutas Sino de Gelo, cultivadas no Bosque em clima Adequado, rendem 8 Agulhas de Pinheiro + 122 Madeiras Brutas de subproduto.',
    },
    recipe: {
      id: 'woodland__ice_pine',
      name: {
        en: 'Frostpine Needles',
        'pt-BR': 'Agulhas de Pinheiro',
        es: 'Agujas de Pino Helado',
      },
      output_item_id: 'ice_pine',
      output_quantity: 8,
      ingredients: [],
      byproduct: {
        item_id: 'wood_block',
        quantity: 122,
      },
      facility_id: 'woodland',
      facility_level_required: 1,
      motorhome_level_required: EVENT_MIN_HOME_LEVEL,
      workload: null,
      production_time_seconds: 2400,
      seed_cost: 4,
      sell_value: 82,
      sell_currency: 'coins',
      method: 'farming',
      environment_requirement: 'Adequate',
      availability: 'event_limited',
      event_id: ACTIVE_EVENT_ID,
      image_url: ACTIVE_EVENT_ITEM_ICONS.ice_pine,
      season_order: {
        weird_jelly_beans: 1,
      },
      data_status: 'active_event',
      verification_status: 'verified',
      source: { name: 'Starfrost Ode' },
      notes: 'Semente custa 4 Frutas Sino de Gelo • Bosque (Clima Adequado) • Rende 8 (+122 Madeiras Brutas).',
    },
    facilityName: 'Woodland',
    climate: 'Adequate',
    seedCost: 4,
    yieldAmount: 8,
    defaultProductionTimeSeconds: 2400,
    defaultSellValue: 82,
    defaultByproduct: { item_id: 'wood_block', quantity: 122 },
  },
  {
    item: {
      id: 'little_ginger',
      name: {
        en: 'Baby Ginger',
        'pt-BR': 'Gengibrezinho',
        es: 'Jengibrito',
      },
      category: 'raw_resource',
      category_label: 'Event Crops',
      product_nature: 'raw',
      purchase_price: 4,
      shop_currency: ACTIVE_EVENT_CURRENCY_ID,
      shop_source: ACTIVE_EVENT_DISPLAY_NAME['pt-BR'],
      sell_price: 98,
      sell_currency: 'coins',
      food_energy: 1360,
      origin: 'gathered',
      availability: 'event_limited',
      event_id: ACTIVE_EVENT_ID,
      rarity: 'event',
      motorhome_level_required: EVENT_MIN_HOME_LEVEL,
      growth_time_seconds: 2400,
      image_url: ACTIVE_EVENT_ITEM_ICONS.little_ginger,
      acquisition: {
        mode: 'home_production',
        facility: 'Farmland',
        facility_level: 1,
        output_quantity: 8,
      },
      data_status: 'active_event',
      verification_status: 'verified',
      source: { name: 'Starfrost Ode' },
      notes:
        'Sementes de Gengibrezinho: custam 4 Frutas Sino de Gelo, cultivadas na Fazenda em clima Afável, rendem 8 Gengibrezinho.',
    },
    recipe: {
      id: 'farmland__little_ginger',
      name: {
        en: 'Baby Ginger',
        'pt-BR': 'Gengibrezinho',
        es: 'Jengibrito',
      },
      output_item_id: 'little_ginger',
      output_quantity: 8,
      ingredients: [],
      facility_id: 'farmland',
      facility_level_required: 1,
      motorhome_level_required: EVENT_MIN_HOME_LEVEL,
      workload: null,
      production_time_seconds: 2400,
      food_energy: 1360,
      seed_cost: 4,
      sell_value: 98,
      sell_currency: 'coins',
      method: 'farming',
      environment_requirement: 'Warm',
      availability: 'event_limited',
      event_id: ACTIVE_EVENT_ID,
      image_url: ACTIVE_EVENT_ITEM_ICONS.little_ginger,
      season_order: {
        weird_jelly_beans: 1,
      },
      data_status: 'active_event',
      verification_status: 'verified',
      source: { name: 'Starfrost Ode' },
      notes: 'Semente custa 4 Frutas Sino de Gelo • Fazenda (Clima Afável) • Rende 8.',
    },
    facilityName: 'Farmland',
    climate: 'Warm',
    seedCost: 4,
    yieldAmount: 8,
    defaultProductionTimeSeconds: 2400,
    defaultSellValue: 98,
  },
] as const;

export function withActiveEventCatalog<
  T extends {
    items: ItemRecord[];
    recipes: RecipeRecord[];
    events: EventRecord[];
  },
>(bundle: T): T {
  const itemIds = new Set(bundle.items.map((x) => x.id));
  const recipeIds = new Set(bundle.recipes.map((x) => x.id));
  const recipeFacOutput = new Set(
    bundle.recipes.map((x) => `${x.facility_id ?? ''}\0${x.output_item_id}`),
  );

  let nextItems = bundle.items;
  let nextRecipes = bundle.recipes;
  let nextEvents = bundle.events;

  const existingEventIdx = nextEvents.findIndex((x) => x.id === ACTIVE_EVENT_ID);
  if (existingEventIdx === -1) {
    nextEvents = [...nextEvents, ACTIVE_EVENT_RECORD];
  } else {
    const existing = nextEvents[existingEventIdx];
    if (
      existing.data_status === 'active_event' &&
      (existing.end_date_server_time !== ACTIVE_EVENT_END_DATE ||
        existing.name?.en !== ACTIVE_EVENT_DISPLAY_NAME.en ||
        existing.timezone_note !== ACTIVE_EVENT_RECORD.timezone_note ||
        JSON.stringify(existing.magical_crops) !== JSON.stringify(ACTIVE_EVENT_RECORD.magical_crops))
    ) {
      nextEvents = nextEvents.map((ev, idx) =>
        idx === existingEventIdx ? ACTIVE_EVENT_RECORD : ev,
      );
    }
  }

  const desiredActiveItems = new Map<string, ItemRecord>([
    [ACTIVE_EVENT_CURRENCY_ITEM.id, ACTIVE_EVENT_CURRENCY_ITEM],
    ...ACTIVE_EVENT_CROP_SPECS.map((spec) => [spec.item.id, spec.item] as const),
  ]);

  let itemsMutated = false;
  const refreshedItems = nextItems.map((it) => {
    const canonical = desiredActiveItems.get(it.id);
    if (canonical && it.data_status === 'active_event') {
      const needsUpdate =
        it.name?.en !== canonical.name.en ||
        it.name?.['pt-BR'] !== canonical.name['pt-BR'] ||
        it.image_url !== canonical.image_url ||
        it.notes !== canonical.notes ||
        it.sell_price !== canonical.sell_price ||
        it.growth_time_seconds !== canonical.growth_time_seconds ||
        it.food_energy !== canonical.food_energy;
      if (needsUpdate) {
        itemsMutated = true;
        return canonical;
      }
    }
    return it;
  });
  if (itemsMutated) {
    nextItems = refreshedItems;
  }

  const itemsToAdd: ItemRecord[] = [];
  for (const [id, canonical] of desiredActiveItems.entries()) {
    if (!itemIds.has(id)) {
      itemsToAdd.push(canonical);
      itemIds.add(id);
    }
  }
  if (itemsToAdd.length > 0) {
    nextItems = [...nextItems, ...itemsToAdd];
  }

  const desiredActiveRecipes = new Map<string, RecipeRecord>(
    ACTIVE_EVENT_CROP_SPECS.map((spec) => [spec.recipe.id, spec.recipe]),
  );

  let recipesMutated = false;
  const refreshedRecipes = nextRecipes.map((rec) => {
    const canonical = desiredActiveRecipes.get(rec.id);
    if (canonical && rec.data_status === 'active_event') {
      const needsUpdate =
        rec.name?.en !== canonical.name?.en ||
        rec.name?.['pt-BR'] !== canonical.name?.['pt-BR'] ||
        rec.image_url !== canonical.image_url ||
        rec.notes !== canonical.notes ||
        rec.sell_value !== canonical.sell_value ||
        rec.production_time_seconds !== canonical.production_time_seconds ||
        (rec.food_energy ?? null) !== (canonical.food_energy ?? null) ||
        (rec.byproduct?.item_id ?? null) !== (canonical.byproduct?.item_id ?? null) ||
        (rec.byproduct?.quantity ?? null) !== (canonical.byproduct?.quantity ?? null);
      if (needsUpdate) {
        recipesMutated = true;
        return canonical;
      }
    }
    return rec;
  });
  if (recipesMutated) {
    nextRecipes = refreshedRecipes;
  }

  const recipesToAdd: RecipeRecord[] = [];
  for (const spec of ACTIVE_EVENT_CROP_SPECS) {
    const pairKey = `${spec.recipe.facility_id ?? ''}\0${spec.recipe.output_item_id}`;
    if (!recipeIds.has(spec.recipe.id) && !recipeFacOutput.has(pairKey)) {
      recipesToAdd.push(spec.recipe);
      recipeIds.add(spec.recipe.id);
      recipeFacOutput.add(pairKey);
    }
  }
  if (recipesToAdd.length > 0) {
    nextRecipes = [...nextRecipes, ...recipesToAdd];
  }

  if (
    nextItems === bundle.items &&
    nextRecipes === bundle.recipes &&
    nextEvents === bundle.events
  ) {
    return bundle;
  }

  return {
    ...bundle,
    items: nextItems,
    recipes: nextRecipes,
    events: nextEvents,
  };
}
