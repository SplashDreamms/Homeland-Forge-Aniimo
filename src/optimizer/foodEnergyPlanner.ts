import type { ItemRecord, RecipeRecord } from '../db/types';
import type { CatalogAdaptResult } from './catalogAdapter';
import { EVENT_MIN_HOME_LEVEL } from './eventCatalog';
import { simpleSetup } from './facilityConfig';
import { baseItemName, type ProductionItem } from './models';
import { prepareInput, type JsSeasonCropLimits } from './preparedInput';

export const MAX_FOOD_ENERGY_CRAFT_UNITS = 297;
export const FOOD_ENERGY_ICON_URL =
  './assets/icons/ic_d08e26d9b94c18.webp';

export interface FoodEnergyIngredientNeed {
  id: string;
  quantityPerCraft: number;
  totalNeeded: number;
}

export interface FoodEnergyPlanSelection {
  itemId: string;
  facility: string;
  facilityLevel: number;
  yieldAmount: number;
  foodEnergyPerUnit: number;
  units: number;
  totalFoodEnergy: number;
  cycleTimeSeconds: number;
  sellValue: number;
  isEvent: boolean;
  ingredients: FoodEnergyIngredientNeed[];
}

export interface SelectBestFoodEnergyParams {
  homeLevel: number;
  seasonEnabled?: boolean;
  seasonPlotLimits?: JsSeasonCropLimits | null;
  excludedRecipes?: string[];
  catalog: Pick<CatalogAdaptResult, 'baseItems' | 'seasonItems' | 'unverifiedList'>;
  dbItems?: ItemRecord[];
  dbRecipes?: RecipeRecord[];
  /** Optional explicit food_energy lookup when dbItems/dbRecipes are not passed (e.g. headless tests). */
  foodEnergyByItemId?: ReadonlyMap<string, number>;
}

export function buildFoodEnergyByItemMap(
  dbItems?: ItemRecord[],
  dbRecipes?: RecipeRecord[],
): Map<string, number> {
  const map = new Map<string, number>();
  if (dbItems) {
    for (const item of dbItems) {
      const fe = item.food_energy;
      if (typeof fe === 'number' && Number.isFinite(fe) && fe > 0) {
        map.set(item.id, fe);
      }
    }
  }
  if (dbRecipes) {
    for (const rec of dbRecipes) {
      const fe = rec.food_energy;
      if (typeof fe === 'number' && Number.isFinite(fe) && fe > 0 && !map.has(rec.output_item_id)) {
        map.set(rec.output_item_id, fe);
      }
    }
  }
  return map;
}

export function selectBestFoodEnergyRecipe(
  params: SelectBestFoodEnergyParams,
): FoodEnergyPlanSelection | null {
  const {
    homeLevel,
    seasonEnabled = false,
    seasonPlotLimits = null,
    excludedRecipes = [],
    catalog,
    dbItems,
    dbRecipes,
    foodEnergyByItemId,
  } = params;

  const safeLevel = Math.max(1, Math.min(25, Math.round(homeLevel)));
  const effectiveSeasonEnabled = Boolean(seasonEnabled) && safeLevel >= EVENT_MIN_HOME_LEVEL;
  const foodMap =
    foodEnergyByItemId && foodEnergyByItemId.size > 0
      ? foodEnergyByItemId
      : buildFoodEnergyByItemMap(dbItems, dbRecipes);

  if (foodMap.size === 0) return null;

  const setup = simpleSetup(safeLevel);
  const prep = prepareInput(
    {
      currency: 'coins',
      facilities: setup.facilities,
      modules: setup.modules,
      aniimo: 'best',
      priorities: ['coins'],
      season: effectiveSeasonEnabled,
      season_crop_limits: effectiveSeasonEnabled ? seasonPlotLimits : null,
      exclude: excludedRecipes,
    },
    {
      baseItems: catalog.baseItems,
      seasonItems: catalog.seasonItems,
      unverifiedList: catalog.unverifiedList,
    },
  );

  const excludedSet = new Set(excludedRecipes.map((id) => baseItemName(id)));
  const blockedZeroPlotCrops = new Set<string>();
  if (effectiveSeasonEnabled && seasonPlotLimits) {
    if (seasonPlotLimits.pinePlots <= 0) blockedZeroPlotCrops.add('ice_pine');
    if (seasonPlotLimits.gingerPlots <= 0) blockedZeroPlotCrops.add('little_ginger');
  }

  const activeItems = prep.items.filter((pi) => {
    if (pi.name.endsWith('__uncovered') || pi.name.startsWith('quick_')) return false;
    if (pi.production_time <= 0) return false;
    const base = baseItemName(pi.name);
    if (excludedSet.has(base)) return false;
    if (blockedZeroPlotCrops.has(base)) return false;
    if (!prep.facilityCounts.canProduce(pi.facility, pi.facility_level)) return false;
    if (
      pi.module_requirement &&
      !prep.moduleLevels.canUse(pi.module_requirement[0], pi.module_requirement[1])
    ) {
      return false;
    }
    return true;
  });

  // Compute recursive craftability at the current Motorhome level so we never pick
  // a dish whose required ingredients are still locked or unavailable.
  const craftableIds = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const pi of activeItems) {
      const base = baseItemName(pi.name);
      if (craftableIds.has(base)) continue;
      const mats = pi.raw_materials ?? [];
      if (mats.every((mat) => craftableIds.has(mat))) {
        craftableIds.add(base);
        changed = true;
      }
    }
  }

  interface RankedCandidate {
    itemId: string;
    fe: number;
    pi: ProductionItem;
    isEvent: boolean;
  }

  const candidates: RankedCandidate[] = [];
  for (const pi of activeItems) {
    const base = baseItemName(pi.name);
    if (!craftableIds.has(base)) continue;
    const fe = foodMap.get(base) ?? 0;
    if (fe <= 0) continue;
    candidates.push({
      itemId: base,
      fe,
      pi,
      isEvent: pi.season != null,
    });
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    if (b.fe !== a.fe) return b.fe - a.fe;
    if (a.isEvent !== b.isEvent) return Number(a.isEvent) - Number(b.isEvent);
    const aHasMod = a.pi.module_requirement ? 1 : 0;
    const bHasMod = b.pi.module_requirement ? 1 : 0;
    if (aHasMod !== bHasMod) return aHasMod - bHasMod;
    if (a.pi.production_time !== b.pi.production_time) {
      return a.pi.production_time - b.pi.production_time;
    }
    return b.pi.sell_value - a.pi.sell_value;
  });

  const best = candidates[0];
  const yieldAmount = best.pi.yield_amount > 0 ? best.pi.yield_amount : 1;
  const craftRuns = Math.ceil(MAX_FOOD_ENERGY_CRAFT_UNITS / yieldAmount);
  const mats = best.pi.raw_materials ?? [];
  const amts = best.pi.required_amount ?? [];
  const ingredients: FoodEnergyIngredientNeed[] = mats.map((matId: string, idx: number) => {
    const qtyPerCraft = amts[idx] ?? 1;
    return {
      id: matId,
      quantityPerCraft: qtyPerCraft,
      totalNeeded: qtyPerCraft * craftRuns,
    };
  });

  return {
    itemId: best.itemId,
    facility: best.pi.facility,
    facilityLevel: best.pi.facility_level,
    yieldAmount,
    foodEnergyPerUnit: best.fe,
    units: MAX_FOOD_ENERGY_CRAFT_UNITS,
    totalFoodEnergy: best.fe * MAX_FOOD_ENERGY_CRAFT_UNITS,
    cycleTimeSeconds: best.pi.production_time,
    sellValue: best.pi.sell_value,
    isEvent: best.isEvent,
    ingredients,
  };
}
