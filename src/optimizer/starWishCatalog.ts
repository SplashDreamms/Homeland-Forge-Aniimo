import type { FacilityRecord, ItemRecord, RecipeRecord } from '../db/types';
import type { CatalogAdaptResult } from './catalogAdapter';
import { ACTIVE_EVENT_ID } from './eventCatalog';

export type StarWishTreeId = 'bola_de_pelucia' | 'docinho' | 'happot';

export type StarWishConfirmationStatus =
  | 'confirmed'
  | 'needs_confirmation'
  | 'unconfirmed_catalog';

export type StarWishCardTier = 'raw_event' | 'high_craft' | 'raw_nuts' | 'low_craft';

export interface LocalizedLabel {
  'pt-BR': string;
  en: string;
}

export interface StarWishTreeDef {
  id: StarWishTreeId;
  order: number;
  name: LocalizedLabel;
  subtitle: LocalizedLabel;
  accentHex: string;
}

export interface StarWishCardTemplate {
  cardId: string;
  treeId: StarWishTreeId;
  /** Visual 1-based position strictly matching in-game UI order (1..10). Never sort. */
  displayOrder: number;
  tier: StarWishCardTier;
  displayName: LocalizedLabel;
  /** Linked Homeland Forge catalog item ID when known, or null if not yet in catalog. */
  linkedItemId: string | null;
  /** Optional fallback artwork URL when card is not linked to a catalog DB record. */
  defaultIconUrl?: string;
  /** True when the item can be earned/collected outside Motorhome machine crafting. */
  obtainableExternally?: boolean;
  quantityPerSelection: number;
  ticketsPerSelection: number;
  maxDailySelections: number | null;
  initialConfirmationStatus: StarWishConfirmationStatus;
  dataSourceNote: string;
}

export type StarWishRewardRequirementType = 'tickets' | 'special';

export interface StarWishRewardDef {
  id: string;
  title: LocalizedLabel;
  requirementType: StarWishRewardRequirementType;
  targetTickets: number | null;
  specialConditionNote?: LocalizedLabel;
  rewardDescription: LocalizedLabel;
}

export interface StarWishIngredientNode {
  itemId: string;
  displayName: LocalizedLabel;
  quantityPerParent: number;
  totalQuantity: number;
  isRaw: boolean;
  isEventCrop: boolean;
  facility: string | null;
  facilityLevelRequired: number;
  motorhomeLevelRequired: number;
  cycleTimeSeconds: number | null;
  yieldPerCycle: number;
  recipeConfirmed: boolean;
  dataStatus: StarWishConfirmationStatus;
  children: StarWishIngredientNode[];
}

export interface ResolvedStarWishCard {
  cardId: string;
  treeId: StarWishTreeId;
  displayOrder: number;
  tier: StarWishCardTier;
  displayName: LocalizedLabel;
  catalogOriginalName: string | null;
  catalogPtName: string | null;
  linkedItemId: string | null;
  iconUrl: string | null;
  obtainableExternally: boolean;
  quantityPerSelection: number;
  ticketsPerSelection: number;
  ticketsPerUnit: number;
  maxDailySelections: number | null;
  confirmationStatus: StarWishConfirmationStatus;
  dataSourceNote: string;
  /** Availability against player's current Motorhome level & unlocked machines */
  isUnlockedAtHomeLevel: boolean;
  missingFacilities: Array<{ facility: string; requiredLevel: number; currentLevel: number }>;
  requiredMotorhomeLevel: number;
  /** Direct recipe metadata (null if gathered raw or unconfirmed in DB) */
  facility: string | null;
  facilityLevelRequired: number;
  directCycleTimeSeconds: number | null;
  directYieldAmount: number;
  /** Aggregate single-item resource breakdown across full confirmed recipe DAG */
  recipeKnown: boolean;
  recipeProvisional: boolean;
  missingRecipeReason: string | null;
  totalCraftSecondsPerUnit: number | null;
  directIngredients: Array<{ itemId: string; displayName: LocalizedLabel; quantity: number }>;
  rawMaterialsPerUnit: Array<{
    itemId: string;
    displayName: LocalizedLabel;
    quantity: number;
    facility: string | null;
    isEventCrop: boolean;
  }>;
  intermediateStepsPerUnit: Array<{
    itemId: string;
    displayName: LocalizedLabel;
    quantity: number;
    facility: string;
    facilityLevelRequired: number;
    cycleTimeSeconds: number | null;
    yieldAmount: number;
  }>;
  machinesInChain: string[];
  dependencyTree: StarWishIngredientNode | null;
}

export const STAR_WISH_EVENT_ID = ACTIVE_EVENT_ID;
export const STAR_WISH_DAILY_SELECTION_LIMIT = 10;

export const STAR_WISH_TREES: readonly StarWishTreeDef[] = [
  {
    id: 'bola_de_pelucia',
    order: 1,
    name: {
      'pt-BR': 'Bola de Pelúcia',
      en: 'Plush Ball',
    },
    subtitle: {
      'pt-BR': 'Artesanato têxtil, corantes e teares festivos',
      en: 'Textile crafts, dyes & festive looms',
    },
    accentHex: '#B6462C',
  },
  {
    id: 'docinho',
    order: 2,
    name: {
      'pt-BR': 'Docinho',
      en: 'Sweetie',
    },
    subtitle: {
      'pt-BR': 'Confeitaria, infusões quentes e açúcar derretido',
      en: 'Confectionery, warm infusions & rock candy',
    },
    accentHex: '#C27A22',
  },
  {
    id: 'happot',
    order: 3,
    name: {
      'pt-BR': 'Happot',
      en: 'Happot',
    },
    subtitle: {
      'pt-BR': 'Construções de gengibre, guirlandas e incenso',
      en: 'Gingerbread cottages, wreaths & cedar incense',
    },
    accentHex: '#3B6E3A',
  },
] as const;

interface TreeExclusiveTriple {
  highOrder4: { id: string; pt: string; en: string; linkedItemId: string };
  highOrder5: { id: string; pt: string; en: string; linkedItemId: string };
  highOrder6: { id: string; pt: string; en: string; linkedItemId: string };
}

const TREE_EXCLUSIVE_ITEMS: Record<StarWishTreeId, TreeExclusiveTriple> = {
  bola_de_pelucia: {
    highOrder4: {
      id: 'meia',
      pt: 'Meia',
      en: 'Stocking',
      linkedItemId: 'gingerbread_man_stocking',
    },
    highOrder5: {
      id: 'cachecol',
      pt: 'Cachecol',
      en: 'Scarf',
      linkedItemId: 'ginger_yellow_scarf',
    },
    highOrder6: {
      id: 'porta_copo',
      pt: 'Porta-copo',
      en: 'Coaster',
      linkedItemId: 'pine_needle_coaster',
    },
  },
  docinho: {
    highOrder4: {
      id: 'doce',
      pt: 'Doce',
      en: 'Candy',
      linkedItemId: 'pine_needle_ginger_candy',
    },
    highOrder5: {
      id: 'cha',
      pt: 'Chá',
      en: 'Tea',
      linkedItemId: 'pine_needle_ginger_tea',
    },
    highOrder6: {
      id: 'boneco',
      pt: 'Boneco',
      en: 'Gingerbread Man',
      linkedItemId: 'gingerbread_man',
    },
  },
  happot: {
    highOrder4: {
      id: 'casinha',
      pt: 'Casinha',
      en: 'Gingerbread House',
      linkedItemId: 'pine_needle_gingerbread_house',
    },
    highOrder5: {
      id: 'guirlanda',
      pt: 'Guirlanda',
      en: 'Wreath',
      linkedItemId: 'pine_needle_wreath',
    },
    highOrder6: {
      id: 'incenso',
      pt: 'Incenso',
      en: 'Incense',
      linkedItemId: 'cedarwood_incense',
    },
  },
};

function buildTreeCards(treeId: StarWishTreeId): StarWishCardTemplate[] {
  const exclusive = TREE_EXCLUSIVE_ITEMS[treeId];
  return [
    {
      cardId: `${treeId}:1`,
      treeId,
      displayOrder: 1,
      tier: 'raw_event',
      displayName: {
        'pt-BR': 'Agulha de Pinheiro',
        en: 'Pine Needle',
      },
      linkedItemId: 'ice_pine',
      quantityPerSelection: 100,
      ticketsPerSelection: 25,
      maxDailySelections: null,
      initialConfirmationStatus: 'confirmed',
      dataSourceNote: 'Starfrost Ode active catalog (ice_pine)',
    },
    {
      cardId: `${treeId}:2`,
      treeId,
      displayOrder: 2,
      tier: 'raw_event',
      displayName: {
        'pt-BR': 'Gengibrezinho',
        en: 'Baby Ginger',
      },
      linkedItemId: 'little_ginger',
      quantityPerSelection: 100,
      ticketsPerSelection: 25,
      maxDailySelections: null,
      initialConfirmationStatus: 'confirmed',
      dataSourceNote: 'Starfrost Ode active catalog (little_ginger)',
    },
    {
      cardId: `${treeId}:3`,
      treeId,
      displayOrder: 3,
      tier: 'raw_event',
      displayName: {
        'pt-BR': 'Estrela do Desejo',
        en: 'Wish Star',
      },
      linkedItemId: null,
      defaultIconUrl:
        './assets/icons/ic_906d0ec420abf9.webp',
      obtainableExternally: true,
      quantityPerSelection: 188,
      ticketsPerSelection: 20,
      maxDailySelections: null,
      initialConfirmationStatus: 'unconfirmed_catalog',
      dataSourceNote:
        'Estrela do Desejo can be obtained outside Motorhome production (no machine craft required). Enter owned quantity manually to count it toward votes.',
    },
    {
      cardId: `${treeId}:4`,
      treeId,
      displayOrder: 4,
      tier: 'high_craft',
      displayName: {
        'pt-BR': exclusive.highOrder4.pt,
        en: exclusive.highOrder4.en,
      },
      linkedItemId: exclusive.highOrder4.linkedItemId,
      quantityPerSelection: 10,
      ticketsPerSelection: 45,
      maxDailySelections: null,
      initialConfirmationStatus: 'confirmed',
      dataSourceNote: `Linked to ${exclusive.highOrder4.linkedItemId}`,
    },
    {
      cardId: `${treeId}:5`,
      treeId,
      displayOrder: 5,
      tier: 'high_craft',
      displayName: {
        'pt-BR': exclusive.highOrder5.pt,
        en: exclusive.highOrder5.en,
      },
      linkedItemId: exclusive.highOrder5.linkedItemId,
      quantityPerSelection: 10,
      ticketsPerSelection: 42,
      maxDailySelections: null,
      initialConfirmationStatus: 'confirmed',
      dataSourceNote: `Linked to ${exclusive.highOrder5.linkedItemId}`,
    },
    {
      cardId: `${treeId}:6`,
      treeId,
      displayOrder: 6,
      tier: 'high_craft',
      displayName: {
        'pt-BR': exclusive.highOrder6.pt,
        en: exclusive.highOrder6.en,
      },
      linkedItemId: exclusive.highOrder6.linkedItemId,
      quantityPerSelection: 10,
      ticketsPerSelection: 36,
      maxDailySelections: null,
      initialConfirmationStatus: 'confirmed',
      dataSourceNote: `Linked to ${exclusive.highOrder6.linkedItemId}`,
    },
    {
      cardId: `${treeId}:7`,
      treeId,
      displayOrder: 7,
      tier: 'raw_nuts',
      displayName: {
        'pt-BR': 'Fruta Sino de Gelo',
        en: 'Nut',
      },
      linkedItemId: 'nuts',
      obtainableExternally: true,
      quantityPerSelection: 100,
      ticketsPerSelection: 25,
      maxDailySelections: null,
      initialConfirmationStatus: 'needs_confirmation',
      dataSourceNote:
        'Can be obtained outside Motorhome production; optional catalog link to "nuts" (Jukebox Dryer Lv.5) awaits live confirmation.',
    },
    {
      cardId: `${treeId}:8`,
      treeId,
      displayOrder: 8,
      tier: 'low_craft',
      displayName: {
        'pt-BR': exclusive.highOrder4.pt,
        en: exclusive.highOrder4.en,
      },
      linkedItemId: exclusive.highOrder4.linkedItemId,
      quantityPerSelection: 3,
      ticketsPerSelection: 15,
      maxDailySelections: null,
      initialConfirmationStatus: 'confirmed',
      dataSourceNote: `Linked to ${exclusive.highOrder4.linkedItemId} (tier 3x)`,
    },
    {
      cardId: `${treeId}:9`,
      treeId,
      displayOrder: 9,
      tier: 'low_craft',
      displayName: {
        'pt-BR': exclusive.highOrder5.pt,
        en: exclusive.highOrder5.en,
      },
      linkedItemId: exclusive.highOrder5.linkedItemId,
      quantityPerSelection: 3,
      ticketsPerSelection: 14,
      maxDailySelections: null,
      initialConfirmationStatus: 'confirmed',
      dataSourceNote: `Linked to ${exclusive.highOrder5.linkedItemId} (tier 3x)`,
    },
    {
      cardId: `${treeId}:10`,
      treeId,
      displayOrder: 10,
      tier: 'low_craft',
      displayName: {
        'pt-BR': exclusive.highOrder6.pt,
        en: exclusive.highOrder6.en,
      },
      linkedItemId: exclusive.highOrder6.linkedItemId,
      quantityPerSelection: 3,
      ticketsPerSelection: 12,
      maxDailySelections: null,
      initialConfirmationStatus: 'confirmed',
      dataSourceNote: `Linked to ${exclusive.highOrder6.linkedItemId} (tier 3x)`,
    },
  ];
}

export const STAR_WISH_CARD_TEMPLATES: readonly StarWishCardTemplate[] = [
  ...buildTreeCards('bola_de_pelucia'),
  ...buildTreeCards('docinho'),
  ...buildTreeCards('happot'),
];

export const DEFAULT_STAR_WISH_REWARDS: StarWishRewardDef[] = [
  {
    id: 'sw_tier_100',
    title: {
      'pt-BR': 'Marco 1 — Participação Inicial',
      en: 'Tier 1 — Initial Participation',
    },
    requirementType: 'tickets',
    targetTickets: 100,
    rewardDescription: {
      'pt-BR': 'Primeira faixa diária de tickets de votação',
      en: 'First voting ticket milestone',
    },
  },
  {
    id: 'sw_tier_250',
    title: {
      'pt-BR': 'Marco 2 — Contribuição Regular',
      en: 'Tier 2 — Steady Contribution',
    },
    requirementType: 'tickets',
    targetTickets: 250,
    rewardDescription: {
      'pt-BR': 'Meta intermediária equilibrada com o Motorhome',
      en: 'Balanced mid-tier ticket milestone',
    },
  },
  {
    id: 'sw_tier_450',
    title: {
      'pt-BR': 'Marco 3 — Votação Máxima (10×45)',
      en: 'Tier 3 — Max Daily Tickets (10×45)',
    },
    requirementType: 'tickets',
    targetTickets: 450,
    rewardDescription: {
      'pt-BR': 'Teto teórico diário com 10 seleções de 45 tickets',
      en: 'Theoretical daily ceiling with 10× 45-ticket votes',
    },
  },
  {
    id: 'sw_special_all_trees',
    title: {
      'pt-BR': 'Recompensa Especial / Extra',
      en: 'Special / Extra Reward',
    },
    requirementType: 'special',
    targetTickets: null,
    specialConditionNote: {
      'pt-BR': 'Requisito configurável fora de tickets (ex.: etapa de árvore ou missão)',
      en: 'Configurable non-ticket condition (e.g. tree milestone or quest)',
    },
    rewardDescription: {
      'pt-BR': 'Desbloqueio adicional do evento',
      en: 'Additional event milestone unlock',
    },
  },
];

const EXTRA_PT_ITEM_NAMES: Record<string, string> = {
  ice_pine: 'Agulhas de Pinheiro',
  little_ginger: 'Gengibrezinho',
  gingerbread_man_stocking: 'Meia do Homem de Pão de Gengibre',
  ginger_yellow_scarf: 'Cachecol Amarelo Gengibre',
  pine_needle_coaster: 'Porta-copo de Agulha de Pinheiro',
  pine_needle_ginger_candy: 'Doce de Gengibre com Agulhas de Pinheiro',
  pine_needle_ginger_tea: 'Chá de Gengibre com Agulhas de Pinheiro',
  gingerbread_man: 'Homem de Pão de Gengibre',
  pine_needle_gingerbread_house: 'Casa de Pão de Gengibre com Agulhas de Pinheiro',
  pine_needle_wreath: 'Guirlanda de Agulhas de Pinheiro',
  cedarwood_incense: 'Incenso de Cedro',
  nuts: 'Fruta Sino de Gelo',
  pine_needle_dye: 'Corante de Agulhas de Pinheiro',
  ginger_dye: 'Corante de Gengibre',
  gingerbread_base: 'Base de Pão de Gengibre',
  cotton_thread: 'Linha de Algodão',
  cotton_fabric: 'Tecido de Algodão',
  woolen_yarn: 'Novelo de Lã',
  rock_candy: 'Açúcar Derretido',
  wheatmeal: 'Farinha de Trigo',
  fresh_water: 'Água Fresca',
  cotton: 'Algodão',
  wool: 'Lã',
  sugarcane: 'Cana-de-Açúcar',
  wheat: 'Trigo',
  rose: 'Rosa',
  aromathyst: 'Arometista',
  chestnut: 'Castanha',
  walnut: 'Noz-pecã',
};

function prettifyId(id: string): string {
  return id
    .split('_')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
    .join(' ');
}

export function resolveLocalizedItemName(
  itemId: string,
  itemsById: Map<string, ItemRecord>,
  catalogDisplayNames: Record<string, string>,
): LocalizedLabel {
  const dbItem = itemsById.get(itemId);
  const en = dbItem?.name?.en?.trim() || catalogDisplayNames[itemId] || prettifyId(itemId);
  const pt =
    dbItem?.name?.['pt-BR']?.trim() ||
    EXTRA_PT_ITEM_NAMES[itemId] ||
    en;
  return { 'pt-BR': pt, en };
}

function isRecipeVerifiedInCatalog(recipe: RecipeRecord | undefined): boolean {
  if (!recipe) return false;
  const status = String(recipe.verification_status ?? '').toLowerCase();
  if (
    status === 'verified' ||
    status === 'user_verified_catalog_entry' ||
    status === 'catalog_details_confirmed_needs_in_game_verification'
  ) {
    return true;
  }
  return false;
}

export interface ResolveStarWishCatalogInput {
  dbItems: ItemRecord[];
  dbRecipes: RecipeRecord[];
  dbFacilities: FacilityRecord[];
  catalog: CatalogAdaptResult;
  homeLevel: number;
  facilityCaps: Record<string, Array<{ count: number; level: number }>>;
  customItemLinks?: Record<string, string | null>;
  includeProvisionalRecipes?: boolean;
}

export function resolveStarWishCatalog(
  input: ResolveStarWishCatalogInput,
): ResolvedStarWishCard[] {
  const {
    dbItems,
    dbRecipes,
    catalog,
    facilityCaps,
    customItemLinks = {},
    includeProvisionalRecipes = false,
  } = input;

  const itemsById = new Map<string, ItemRecord>(dbItems.map((it) => [it.id, it]));

  // Index recipes by output_item_id, preferring verified & non-quick normal recipes
  const recipesByOutput = new Map<string, RecipeRecord[]>();
  for (const r of dbRecipes) {
    if (!r.output_item_id) continue;
    const list = recipesByOutput.get(r.output_item_id) ?? [];
    list.push(r);
    recipesByOutput.set(r.output_item_id, list);
  }

  // Also index adapted ProductionItems (contains confirmed embedded timings for Farmland/Woodland/Loom/Mill/etc.)
  const prodItemsByOutput = new Map<string, CatalogAdaptResult['baseItems'][number]>();
  for (const pi of [...catalog.seasonItems, ...catalog.baseItems]) {
    if (pi.name.endsWith(' (Uncovered)')) continue;
    if (pi.name.startsWith('quick_')) continue;
    if (!prodItemsByOutput.has(pi.name)) {
      prodItemsByOutput.set(pi.name, pi);
    }
  }

  const pickBestRecipeForItem = (
    itemId: string,
  ): {
    facility: string | null;
    facilityLevelRequired: number;
    motorhomeLevelRequired: number;
    cycleTimeSeconds: number | null;
    yieldAmount: number;
    ingredients: Array<{ itemId: string; quantity: number }>;
    confirmed: boolean;
    provisional: boolean;
    isEventCrop: boolean;
    reasonIfMissing: string | null;
  } => {
    const dbList = (recipesByOutput.get(itemId) ?? []).filter(
      (r) => !r.id.includes('__quick_') && !r.output_item_id.startsWith('quick_'),
    );
    const verifiedDb = dbList.find((r) => isRecipeVerifiedInCatalog(r));
    const anyDb = verifiedDb ?? dbList[0];
    const adapted = prodItemsByOutput.get(itemId);
    const adaptedVerified =
      Boolean(adapted) &&
      itemId !== 'nuts' &&
      catalog.provenanceByName[itemId] !== 'unverified' &&
      !catalog.unverifiedList.some(([, name]) => name === itemId) &&
      (adapted?.production_time ?? 0) > 0;

    const isEventCrop = itemId === 'ice_pine' || itemId === 'little_ginger';

    if (anyDb) {
      const confirmedInDb = isRecipeVerifiedInCatalog(anyDb);
      const effectiveConfirmed = confirmedInDb || adaptedVerified;
      const sec =
        anyDb.production_time_seconds && anyDb.production_time_seconds > 0
          ? anyDb.production_time_seconds
          : adapted && adapted.production_time > 0
            ? adapted.production_time
            : null;
      const facilityName =
        adapted?.facility ??
        (anyDb.facility_id
          ? input.dbFacilities.find((f) => f.id === anyDb.facility_id)?.name?.en ?? anyDb.facility_id
          : null);
      const ingredients = (anyDb.ingredients ?? [])
        .filter(
          (g): g is { item_id: string; quantity: number } =>
            Boolean(g.item_id) && g.quantity !== null && g.quantity > 0,
        )
        .map((g) => ({ itemId: g.item_id, quantity: g.quantity }));
      const dbYield =
        anyDb.output_quantity && anyDb.output_quantity > 0 ? anyDb.output_quantity : 1;
      const yieldAmt =
        !confirmedInDb && adaptedVerified && adapted && adapted.yield_amount > 0
          ? adapted.yield_amount
          : dbYield;

      if (!effectiveConfirmed && !includeProvisionalRecipes) {
        return {
          facility: facilityName,
          facilityLevelRequired: anyDb.facility_level_required ?? 1,
          motorhomeLevelRequired: anyDb.motorhome_level_required ?? 1,
          cycleTimeSeconds: null,
          yieldAmount: yieldAmt,
          ingredients,
          confirmed: false,
          provisional: true,
          isEventCrop,
          reasonIfMissing: 'pending_live_verification',
        };
      }

      return {
        facility: facilityName,
        facilityLevelRequired: anyDb.facility_level_required ?? 1,
        motorhomeLevelRequired: anyDb.motorhome_level_required ?? 1,
        cycleTimeSeconds: sec,
        yieldAmount: yieldAmt,
        ingredients,
        confirmed: effectiveConfirmed,
        provisional: !effectiveConfirmed,
        isEventCrop,
        reasonIfMissing: sec == null ? 'missing_production_time' : null,
      };
    }

    if (adapted) {
      const provenance = catalog.provenanceByName[itemId];
      const confirmed = provenance !== 'unverified';
      const ingredients = (adapted.raw_materials ?? []).map((matId, idx) => ({
        itemId: matId,
        quantity: adapted.required_amount?.[idx] ?? 1,
      }));
      return {
        facility: adapted.facility,
        facilityLevelRequired: adapted.facility_level ?? 1,
        motorhomeLevelRequired: 1,
        cycleTimeSeconds: adapted.production_time > 0 ? adapted.production_time : null,
        yieldAmount: adapted.yield_amount > 0 ? adapted.yield_amount : 1,
        ingredients,
        confirmed,
        provisional: !confirmed,
        isEventCrop,
        reasonIfMissing: null,
      };
    }

    // Check if it's a gathered raw resource with no recipe (like cotton/rose/wheat via DB vs adapted)
    const dbItem = itemsById.get(itemId);
    if (dbItem) {
      return {
        facility: dbItem.acquisition?.facility ?? null,
        facilityLevelRequired: dbItem.acquisition?.facility_level ?? 1,
        motorhomeLevelRequired: 1,
        cycleTimeSeconds: dbItem.production_time_seconds ?? dbItem.growth_time_seconds ?? null,
        yieldAmount: dbItem.acquisition?.output_quantity ?? 1,
        ingredients: [],
        confirmed: dbItem.verification_status === 'verified' || dbItem.verification_status === 'user_verified_catalog_entry',
        provisional: true,
        isEventCrop,
        reasonIfMissing: 'missing_recipe_in_catalog',
      };
    }

    return {
      facility: null,
      facilityLevelRequired: 1,
      motorhomeLevelRequired: 1,
      cycleTimeSeconds: null,
      yieldAmount: 1,
      ingredients: [],
      confirmed: false,
      provisional: false,
      isEventCrop,
      reasonIfMissing: 'not_found_in_catalog',
    };
  };

  return STAR_WISH_CARD_TEMPLATES.map((tpl) => {
    const customOverride = customItemLinks[tpl.cardId];
    const linkedItemId =
      customOverride !== undefined ? customOverride : tpl.linkedItemId;

    if (!linkedItemId) {
      return {
        cardId: tpl.cardId,
        treeId: tpl.treeId,
        displayOrder: tpl.displayOrder,
        tier: tpl.tier,
        displayName: tpl.displayName,
        catalogOriginalName: null,
        catalogPtName: null,
        linkedItemId: null,
        iconUrl: tpl.defaultIconUrl ?? null,
        obtainableExternally: Boolean(tpl.obtainableExternally),
        quantityPerSelection: tpl.quantityPerSelection,
        ticketsPerSelection: tpl.ticketsPerSelection,
        ticketsPerUnit: tpl.ticketsPerSelection / tpl.quantityPerSelection,
        maxDailySelections: tpl.maxDailySelections,
        confirmationStatus: 'unconfirmed_catalog',
        dataSourceNote: tpl.dataSourceNote,
        isUnlockedAtHomeLevel: Boolean(tpl.obtainableExternally),
        missingFacilities: [],
        requiredMotorhomeLevel: 1,
        facility: null,
        facilityLevelRequired: 1,
        directCycleTimeSeconds: null,
        directYieldAmount: 1,
        recipeKnown: false,
        recipeProvisional: false,
        missingRecipeReason: 'not_linked_in_catalog',
        totalCraftSecondsPerUnit: null,
        directIngredients: [],
        rawMaterialsPerUnit: [],
        intermediateStepsPerUnit: [],
        machinesInChain: [],
        dependencyTree: null,
      };
    }

    const dbItem = itemsById.get(linkedItemId);
    const catalogOriginalName = dbItem?.name?.en ?? catalog.displayNames[linkedItemId] ?? null;
    const catalogPtName = dbItem?.name?.['pt-BR'] ?? EXTRA_PT_ITEM_NAMES[linkedItemId] ?? null;
    const iconUrl =
      dbItem?.image_url ??
      catalog.itemImageUrls[linkedItemId] ??
      tpl.defaultIconUrl ??
      null;

    // Expand full recipe tree
    const rawMap = new Map<
      string,
      {
        itemId: string;
        displayName: LocalizedLabel;
        quantity: number;
        facility: string | null;
        isEventCrop: boolean;
      }
    >();
    const stepMap = new Map<
      string,
      {
        itemId: string;
        displayName: LocalizedLabel;
        quantity: number;
        facility: string;
        facilityLevelRequired: number;
        cycleTimeSeconds: number | null;
        yieldAmount: number;
      }
    >();
    const missingFacMap = new Map<string, { facility: string; requiredLevel: number; currentLevel: number }>();
    const machinesSet = new Set<string>();
    let maxHomeLv = 1;
    let totalCraftSeconds = 0;
    let allTimesKnown = true;
    let allConfirmed = tpl.initialConfirmationStatus === 'confirmed';
    let anyProvisional = tpl.initialConfirmationStatus === 'needs_confirmation';
    let missingReason: string | null = null;

    const expandNode = (
      itemId: string,
      multiplier: number,
      visited: Set<string>,
    ): StarWishIngredientNode => {
      const label = resolveLocalizedItemName(itemId, itemsById, catalog.displayNames);
      if (visited.has(itemId)) {
        allConfirmed = false;
        allTimesKnown = false;
        return {
          itemId,
          displayName: label,
          quantityPerParent: multiplier,
          totalQuantity: multiplier,
          isRaw: true,
          isEventCrop: itemId === 'ice_pine' || itemId === 'little_ginger',
          facility: null,
          facilityLevelRequired: 1,
          motorhomeLevelRequired: 1,
          cycleTimeSeconds: null,
          yieldPerCycle: 1,
          recipeConfirmed: false,
          dataStatus: 'unconfirmed_catalog',
          children: [],
        };
      }

      const info = pickBestRecipeForItem(itemId);
      if (info.motorhomeLevelRequired > maxHomeLv) {
        maxHomeLv = info.motorhomeLevelRequired;
      }
      if (info.facility) {
        machinesSet.add(info.facility);
        const ownedTiers = (facilityCaps[info.facility] ?? []).filter((t) => t.count > 0);
        const ownedMaxLevel = ownedTiers.reduce((m, t) => Math.max(m, t.level), 0);
        if (ownedTiers.length === 0 || ownedMaxLevel < info.facilityLevelRequired) {
          const existingMissing = missingFacMap.get(info.facility);
          if (!existingMissing || info.facilityLevelRequired > existingMissing.requiredLevel) {
            missingFacMap.set(info.facility, {
              facility: info.facility,
              requiredLevel: info.facilityLevelRequired,
              currentLevel: ownedMaxLevel,
            });
          }
        }
      }

      if (!info.confirmed) {
        allConfirmed = false;
        if (info.provisional) anyProvisional = true;
      }
      if (info.reasonIfMissing && !missingReason) {
        missingReason = info.reasonIfMissing;
      }

      const isRaw = info.ingredients.length === 0;
      const batchesNeeded = multiplier / Math.max(1, info.yieldAmount);

      if (info.cycleTimeSeconds == null || info.cycleTimeSeconds <= 0) {
        allTimesKnown = false;
      } else if (!isRaw) {
        totalCraftSeconds += batchesNeeded * info.cycleTimeSeconds;
      }

      if (isRaw) {
        const prev = rawMap.get(itemId);
        if (prev) {
          prev.quantity += multiplier;
        } else {
          rawMap.set(itemId, {
            itemId,
            displayName: label,
            quantity: multiplier,
            facility: info.facility,
            isEventCrop: info.isEventCrop,
          });
        }
      } else if (info.facility) {
        const prevStep = stepMap.get(itemId);
        if (prevStep) {
          prevStep.quantity += multiplier;
        } else {
          stepMap.set(itemId, {
            itemId,
            displayName: label,
            quantity: multiplier,
            facility: info.facility,
            facilityLevelRequired: info.facilityLevelRequired,
            cycleTimeSeconds: info.cycleTimeSeconds,
            yieldAmount: info.yieldAmount,
          });
        }
      }

      const nextVisited = new Set(visited);
      nextVisited.add(itemId);

      const children = info.ingredients.map((ing) =>
        expandNode(ing.itemId, batchesNeeded * ing.quantity, nextVisited),
      );

      return {
        itemId,
        displayName: label,
        quantityPerParent: multiplier,
        totalQuantity: multiplier,
        isRaw,
        isEventCrop: info.isEventCrop,
        facility: info.facility,
        facilityLevelRequired: info.facilityLevelRequired,
        motorhomeLevelRequired: info.motorhomeLevelRequired,
        cycleTimeSeconds: info.cycleTimeSeconds,
        yieldPerCycle: info.yieldAmount,
        recipeConfirmed: info.confirmed,
        dataStatus: info.confirmed
          ? 'confirmed'
          : info.provisional
            ? 'needs_confirmation'
            : 'unconfirmed_catalog',
        children,
      };
    };

    const topInfo = pickBestRecipeForItem(linkedItemId);
    const treeRoot = expandNode(linkedItemId, 1, new Set<string>());

    const directIngredients = topInfo.ingredients.map((ing) => ({
      itemId: ing.itemId,
      displayName: resolveLocalizedItemName(ing.itemId, itemsById, catalog.displayNames),
      quantity: ing.quantity,
    }));

    const confirmationStatus: StarWishConfirmationStatus =
      tpl.initialConfirmationStatus === 'unconfirmed_catalog'
        ? 'unconfirmed_catalog'
        : allConfirmed
          ? 'confirmed'
          : anyProvisional
            ? 'needs_confirmation'
            : 'unconfirmed_catalog';

    const recipeKnown =
      confirmationStatus === 'confirmed' ||
      (includeProvisionalRecipes && confirmationStatus === 'needs_confirmation' && topInfo.cycleTimeSeconds != null);

    const missingFacilities = Array.from(missingFacMap.values());
    const isUnlockedAtHomeLevel = missingFacilities.length === 0;

    return {
      cardId: tpl.cardId,
      treeId: tpl.treeId,
      displayOrder: tpl.displayOrder,
      tier: tpl.tier,
      displayName: tpl.displayName,
      catalogOriginalName,
      catalogPtName,
      linkedItemId,
      iconUrl,
      obtainableExternally: Boolean(tpl.obtainableExternally),
      quantityPerSelection: tpl.quantityPerSelection,
      ticketsPerSelection: tpl.ticketsPerSelection,
      ticketsPerUnit: tpl.ticketsPerSelection / tpl.quantityPerSelection,
      maxDailySelections: tpl.maxDailySelections,
      confirmationStatus,
      dataSourceNote: tpl.dataSourceNote,
      isUnlockedAtHomeLevel,
      missingFacilities,
      requiredMotorhomeLevel: maxHomeLv,
      facility: topInfo.facility,
      facilityLevelRequired: topInfo.facilityLevelRequired,
      directCycleTimeSeconds: topInfo.cycleTimeSeconds,
      directYieldAmount: topInfo.yieldAmount,
      recipeKnown,
      recipeProvisional: anyProvisional,
      missingRecipeReason: missingReason,
      totalCraftSecondsPerUnit: allTimesKnown && recipeKnown ? totalCraftSeconds : null,
      directIngredients,
      rawMaterialsPerUnit: Array.from(rawMap.values()),
      intermediateStepsPerUnit: Array.from(stepMap.values()),
      machinesInChain: Array.from(machinesSet),
      dependencyTree: treeRoot,
    };
  });
}
