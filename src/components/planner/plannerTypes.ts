import type { LanguageCode, ObjectiveId } from '../../i18n/translations';
import { EVOLUTION_ITEM_PT_NAMES } from '../../i18n/evolutionTranslations';
import type { PlannerTranslationBundle } from '../../i18n/plannerTranslations';
import {
  MAX_HOME_LEVEL,
  OPTIONAL_LIGHTNING_FACILITIES,
  OPTIONAL_LIGHTNING_RECIPES_BY_FACILITY,
  type FacilityTierConfig,
} from '../../optimizer/facilityConfig';
import {
  ANIIPOD_CRAFT_OPTIONS,
  GROWTH_FRUIT_CRAFT_OPTIONS,
  resolveHomeCraftForLevel,
  type ForcedItemEntry,
  type HomeCraftPrefs,
} from '../../optimizer/plannerCache';
import { DEFAULT_EVENT_DAILY_BUDGET, EVENT_MIN_HOME_LEVEL } from '../../optimizer/eventCatalog';
import { canonicalBaseItemName } from '../../optimizer/models';
import type { JsPlanInput, JsRosterAniimo, JsSeasonCropLimits } from '../../optimizer/preparedInput';
import type { DataSourceMode } from '../../optimizer/catalogAdapter';

export type RateUnit = 'second' | 'minute' | 'hour' | 'day';

export interface PlannerConfigState {
  objective: ObjectiveId;
  forcedItems: ForcedItemEntry[];
  dataSourceMode: DataSourceMode;
  verifiedOnly: boolean;
  homeLevel: number;
  simpleMode: boolean;
  facilities: Record<string, FacilityTierConfig[]>;
  modules: Record<string, number>;
  aniimoMode: 'best' | 'minimum' | 'custom' | 'roster';
  aniimoLevels: Record<string, number>;
  customWorkers: Record<string, { suitability: number; personality_bonus: boolean }>;
  rosterMembers: JsRosterAniimo[];
  rosterResidents: string[];
  rosterEnvironment: Record<string, string>;
  rosterPersonalities: Record<string, string>;
  priorities: string[];
  prioritizeByproducts: boolean;
  levelUpTarget: number | null;
  levelUpStock: Record<string, number>;
  seasonEnabled: boolean;
  seasonCurrencyPerDay: number | null;
  seasonPlotLimits?: JsSeasonCropLimits | null;
  exclude: string[];
  goalTarget: number;
  goalCurrent: number;
  unlockedPlots: number;
}

export const RATE_UNIT_MULTIPLIER: Record<RateUnit, number> = {
  second: 1,
  minute: 60,
  hour: 3600,
  day: 86400,
};

export function formatNumberRate(
  ratePerSec: number,
  unit: RateUnit,
  decimals?: number,
): string {
  const val = ratePerSec * RATE_UNIT_MULTIPLIER[unit];
  if (Math.abs(val) < 1e-9) return '0';
  if (decimals !== undefined) return val.toFixed(decimals);
  if (Math.abs(val) >= 1000) return Math.round(val).toLocaleString();
  if (Math.abs(val) >= 10) return val.toFixed(1);
  if (Math.abs(val) >= 0.1) return val.toFixed(2);
  return val.toFixed(3);
}

export function formatItemDisplayName(
  itemId: string | null | undefined,
  displayNames: Record<string, string>,
  language: LanguageCode = 'en',
): string {
  if (!itemId) return '—';
  const clean = itemId.replace(/__by\d+$/, '').replace(/__uncovered$/, '');
  if (language === 'pt-BR') {
    if (clean === 'coins') return 'Moedas do Lar';
    if (clean === 'Wood Blocks') return 'Blocos de Madeira';
    if (clean === 'Mineral Sand') return 'Areia Mineral';
    if (EVOLUTION_ITEM_PT_NAMES[clean]) return EVOLUTION_ITEM_PT_NAMES[clean];
    if (clean.startsWith('quick_')) {
      const base = clean.slice(6);
      if (EVOLUTION_ITEM_PT_NAMES[base]) {
        return `${EVOLUTION_ITEM_PT_NAMES[base]} (Rápido)`;
      }
    }
  } else {
    if (clean === 'coins') return 'Home Coins';
  }
  if (displayNames[clean]) return displayNames[clean];
  return clean
    .split('_')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

export function formatPriorityLabel(
  target: string,
  t: PlannerTranslationBundle,
  displayNames: Record<string, string>,
  language: LanguageCode = 'en',
): string {
  if (target.startsWith('item:')) {
    return formatItemDisplayName(target.slice(5), displayNames, language);
  }
  return t.priorities[target] ?? target;
}

export function normalizeObjectiveId(raw: unknown): ObjectiveId {
  if (raw === 'accumulate_money' || raw === 'upgrade_motorhome') {
    return raw;
  }
  return 'accumulate_money';
}

export function applyObjectiveToConfig(
  cfg: PlannerConfigState,
  objective: ObjectiveId,
): PlannerConfigState {
  const safeObjective = normalizeObjectiveId(objective);
  if (safeObjective === 'upgrade_motorhome') {
    const nextLevel =
      cfg.levelUpTarget != null && cfg.levelUpTarget > cfg.homeLevel
        ? cfg.levelUpTarget
        : Math.min(MAX_HOME_LEVEL, Math.max(2, cfg.homeLevel + 1));
    return {
      ...cfg,
      objective: safeObjective,
      priorities: [],
      prioritizeByproducts: false,
      levelUpTarget: nextLevel,
    };
  }
  return {
    ...cfg,
    objective: 'accumulate_money',
    priorities: [],
    prioritizeByproducts: false,
    levelUpTarget: null,
  };
}

export function buildJsPlanInput(
  state: PlannerConfigState,
  homeCraftPrefs?: HomeCraftPrefs | null,
): JsPlanInput {
  const priorities: string[] = [];
  const requiredItems: string[] = [
    ...new Set(state.forcedItems.map((entry) => entry.itemId.trim()).filter(Boolean)),
  ];
  const prioritizeByproducts = false;

  const forcedAniipod = requiredItems.some((id) => id.startsWith('aniipod'));
  const forcedGrowth = requiredItems.some((id) => id.startsWith('growth_'));
  const homeCraftRes = homeCraftPrefs
    ? resolveHomeCraftForLevel(homeCraftPrefs, state.homeLevel)
    : null;

  const allowAniipodMaker =
    !state.simpleMode || forcedAniipod || Boolean(homeCraftRes?.enableAniipodMaker);
  const allowDancePadPolisher =
    !state.simpleMode || forcedGrowth || Boolean(homeCraftRes?.enableDancePadPolisher);

  const facilities: Record<string, FacilityTierConfig[]> = {};
  for (const [name, tiers] of Object.entries(state.facilities)) {
    const allowed =
      name === 'Aniipod Maker'
        ? allowAniipodMaker
        : name === 'Dance Pad Polisher'
          ? allowDancePadPolisher
          : true;
    if (!allowed && OPTIONAL_LIGHTNING_FACILITIES.has(name)) {
      const maxLevel = Math.max(1, ...tiers.map((t) => t.level ?? 1));
      facilities[name] = [{ count: 0, level: maxLevel }];
    } else {
      facilities[name] = tiers;
    }
  }

  const optionalExcludes: string[] = [];
  if (!allowAniipodMaker) {
    optionalExcludes.push(...OPTIONAL_LIGHTNING_RECIPES_BY_FACILITY['Aniipod Maker']);
  } else if (homeCraftRes?.enableAniipodMaker) {
    for (const opt of ANIIPOD_CRAFT_OPTIONS) {
      if (!homeCraftRes.enabledAniipods.includes(opt.id) && !requiredItems.includes(opt.id)) {
        optionalExcludes.push(opt.id);
      }
    }
  }
  if (!allowDancePadPolisher) {
    optionalExcludes.push(...OPTIONAL_LIGHTNING_RECIPES_BY_FACILITY['Dance Pad Polisher']);
  } else if (homeCraftRes?.enableDancePadPolisher) {
    for (const opt of GROWTH_FRUIT_CRAFT_OPTIONS) {
      if (!homeCraftRes.enabledGrowthFruits.includes(opt.id) && !requiredItems.includes(opt.id)) {
        optionalExcludes.push(opt.id);
      }
    }
  }

  const requiredSet = new Set(requiredItems.map(canonicalBaseItemName));
  const exclude = [...new Set([...state.exclude, ...optionalExcludes])].filter(
    (id) => !requiredSet.has(canonicalBaseItemName(id)),
  );

  const craftGroups: string[][] = [];
  const hasFacilityUnits = (facName: string) =>
    (facilities[facName] ?? []).some((t) => (t.count ?? 0) > 0);
  if (homeCraftRes) {
    if (
      homeCraftRes.enabledAniipods.length > 0 &&
      hasFacilityUnits('Aniipod Maker')
    ) {
      craftGroups.push(homeCraftRes.enabledAniipods);
    }
    if (
      homeCraftRes.enabledGrowthFruits.length > 0 &&
      hasFacilityUnits('Dance Pad Polisher')
    ) {
      craftGroups.push(homeCraftRes.enabledGrowthFruits);
    }
  }

  const effectiveSeasonEnabled =
    Boolean(state.seasonEnabled) && state.homeLevel >= EVENT_MIN_HOME_LEVEL;

  return {
    currency: 'coins',
    facilities,
    modules: state.modules,
    aniimo: state.aniimoMode,
    aniimo_levels: state.aniimoMode === 'best' ? state.aniimoLevels : undefined,
    workers: state.aniimoMode === 'custom' ? state.customWorkers : undefined,
    roster:
      state.aniimoMode === 'roster'
        ? {
            members: state.rosterMembers,
            residents: state.rosterResidents,
            environment: state.rosterEnvironment,
            personalities: state.rosterPersonalities,
          }
        : null,
    priorities,
    ...(requiredItems.length > 0 ? { required_items: requiredItems } : {}),
    prioritize_byproducts: prioritizeByproducts,
    level_up: null, // Populated by PlannerWorkspace from LEVEL_UP_COSTS when levelUpTarget != null
    season: effectiveSeasonEnabled,
    season_currency_per_day: effectiveSeasonEnabled
      ? (state.seasonCurrencyPerDay ?? DEFAULT_EVENT_DAILY_BUDGET)
      : null,
    season_crop_limits: effectiveSeasonEnabled ? (state.seasonPlotLimits ?? null) : null,
    exclude,
    ...(craftGroups.length > 0 ? { craft_groups: craftGroups } : {}),
  };
}
