import type {
  EventCropInfo,
  FieldStatus,
  ItemRecord,
  LocalizedName,
  ProductNature,
  RecipeRecord,
} from '../../../db/types';
import type { ReviewTranslationBundle } from '../../../i18n/reviewTranslations';
import type { LanguageCode } from '../../../i18n/translations';

export const RARITY_OPTIONS = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
] as const;

export const PRODUCT_NATURE_OPTIONS: ProductNature[] = [
  'raw',
  'intermediate',
  'final',
];

export const ORIGIN_MODE_KEYS = [
  'cultivo',
  'coleta',
  'fabricacao',
  'loja',
  'recompensa',
  'evento',
  'outra',
] as const;

export type OriginModeKey = (typeof ORIGIN_MODE_KEYS)[number];

export const NON_TRADABLE_CATEGORIES = new Set([
  'currency_or_reward',
  'profile_cosmetic',
  'formula_note',
  'furniture_blueprint',
  'quick_recipe',
]);

export function getLocalizedText(
  name: LocalizedName | undefined | null,
  language: LanguageCode,
  fallbackId = '',
): string {
  if (!name) return fallbackId;
  if (language !== 'en' && name[language] && name[language]!.trim()) {
    return name[language]!;
  }
  return name.en || fallbackId;
}

export function normalizeLocalizedDescription(
  desc: ItemRecord['description'],
): LocalizedName {
  if (!desc) {
    return { en: '', 'pt-BR': null, es: null };
  }
  if (typeof desc === 'string') {
    return { en: desc, 'pt-BR': null, es: null };
  }
  return {
    en: desc.en || '',
    'pt-BR': desc['pt-BR'] ?? null,
    es: desc.es ?? null,
  };
}

export function getLocalizedDescription(
  desc: ItemRecord['description'],
  language: LanguageCode,
): string {
  if (!desc) return '';
  if (typeof desc === 'string') return desc;
  if (language !== 'en' && desc[language] && desc[language]!.trim()) {
    return desc[language]!;
  }
  return desc.en || desc['pt-BR'] || desc.es || '';
}

export function buildDescriptionPatch(
  current: ItemRecord['description'],
  lang: keyof LocalizedName,
  value: string,
): LocalizedName | null {
  const normalized = normalizeLocalizedDescription(current);
  const next: LocalizedName = {
    en: lang === 'en' ? value : normalized.en,
    'pt-BR': lang === 'pt-BR' ? value || null : normalized['pt-BR'],
    es: lang === 'es' ? value || null : normalized.es,
  };
  const hasAny =
    Boolean(next.en.trim()) ||
    Boolean(next['pt-BR']?.trim()) ||
    Boolean(next.es?.trim());
  return hasAny ? next : null;
}

export function resolveMissingLabel(
  fieldStatus: FieldStatus | undefined,
  t: ReviewTranslationBundle,
  notApplicable = false,
): string {
  if (notApplicable) return t.detailSheet.states.notApplicable;
  if (fieldStatus === 'pending') return t.detailSheet.states.awaitingConfirmation;
  return t.detailSheet.states.notInformed;
}

export function resolveProductNature(
  item: ItemRecord,
  producedByRecipes: RecipeRecord[],
  usedInRecipes: RecipeRecord[],
  isEventCropOutput = false,
): { value: ProductNature; isDerived: boolean } {
  if (
    item.product_nature === 'raw' ||
    item.product_nature === 'intermediate' ||
    item.product_nature === 'final'
  ) {
    return { value: item.product_nature, isDerived: false };
  }

  const isProduced =
    producedByRecipes.length > 0 ||
    (item.acquisition_production?.recipes?.length ?? 0) > 0 ||
    item.acquisition?.mode === 'home_processing';
  const isUsedAsIngredient =
    usedInRecipes.length > 0 || (item.used_in_recipes?.length ?? 0) > 0;

  if (isProduced && isUsedAsIngredient) {
    return { value: 'intermediate', isDerived: true };
  }
  if (isProduced && !isUsedAsIngredient) {
    return { value: 'final', isDerived: true };
  }
  if (isEventCropOutput || isUsedAsIngredient) {
    return { value: 'raw', isDerived: true };
  }
  if (
    item.category === 'raw_resource' ||
    item.category === 'ingredient_or_raw_resource' ||
    item.category === 'crop_mutation' ||
    item.category === 'season_crop_seed'
  ) {
    return { value: 'raw', isDerived: true };
  }
  return { value: 'final', isDerived: true };
}

export function resolveOriginMode(
  item: ItemRecord,
  producedByRecipes: RecipeRecord[],
  eventCropInfo: { eventName: string; crop: EventCropInfo } | null,
): OriginModeKey | string {
  const acqMode = item.acquisition?.mode?.toLowerCase() || '';
  const acqFac = item.acquisition?.facility?.toLowerCase() || '';
  const hasProdRecipes =
    producedByRecipes.length > 0 ||
    (item.acquisition_production?.recipes?.length ?? 0) > 0;

  if (item.origin && item.origin !== 'unknown') {
    const raw = item.origin.toLowerCase();
    if (raw === 'gathered' || raw === 'coleta') {
      if (acqFac === 'farmland') return 'cultivo';
      return 'coleta';
    }
    if (
      raw === 'crafted' ||
      raw === 'fabricacao' ||
      raw === 'crafted_or_gathered' ||
      raw === 'home_processing'
    ) {
      return hasProdRecipes || raw === 'crafted' || raw === 'home_processing'
        ? 'fabricacao'
        : 'coleta';
    }
    if (raw === 'home_production') {
      if (acqFac === 'farmland') return 'cultivo';
      if (hasProdRecipes) return 'fabricacao';
      return 'coleta';
    }
    if (raw === 'cultivo' || raw === 'farming' || raw === 'crop') return 'cultivo';
    if (raw === 'loja' || raw === 'shop') return 'loja';
    if (raw === 'recompensa' || raw === 'reward') return 'recompensa';
    if (raw === 'evento' || raw === 'event') return 'evento';
    return item.origin;
  }

  if (acqMode === 'home_processing') return 'fabricacao';
  if (acqMode === 'home_production') {
    if (acqFac === 'farmland' || item.acquisition?.sources?.some((s) => s.toLowerCase() === 'farmland')) {
      return 'cultivo';
    }
    return hasProdRecipes ? 'fabricacao' : 'coleta';
  }

  if (eventCropInfo) {
    return eventCropInfo.crop.item_id === item.id ? 'cultivo' : 'loja';
  }
  if (hasProdRecipes) {
    return 'fabricacao';
  }
  if (item.category === 'season_crop_seed') {
    return 'loja';
  }
  if (item.category === 'crop_mutation') {
    return 'cultivo';
  }
  if (item.category === 'currency_or_reward') {
    return 'recompensa';
  }
  if (item.purchase_price != null || item.shop_price != null) {
    return 'loja';
  }
  if (item.availability === 'event_limited') {
    return 'evento';
  }
  return '';
}

export function isHomePropertiesApplicable(item: ItemRecord): boolean {
  return (
    item.category === 'furniture' ||
    item.category === 'furniture_blueprint' ||
    item.comfort != null ||
    item.load != null ||
    item.placement_limit != null
  );
}

export function isFoodEnergyApplicable(item: ItemRecord): boolean {
  return (
    item.food_energy != null ||
    item.category === 'consumable' ||
    item.category === 'season_recipe_output'
  );
}

export function isEffectsApplicable(item: ItemRecord): boolean {
  return (
    item.category === 'consumable' ||
    item.category === 'season_recipe_output' ||
    (typeof item.effects === 'string' && item.effects.trim() !== '')
  );
}

export function isPurchasableApplicable(
  item: ItemRecord,
  eventCropSeedCost: number | null,
): boolean {
  if (item.purchase_price != null || item.shop_price != null || eventCropSeedCost != null) {
    return true;
  }
  return (
    item.category === 'season_crop_seed' ||
    item.category === 'furniture_blueprint' ||
    item.category === 'formula_note' ||
    item.category === 'furniture'
  );
}
