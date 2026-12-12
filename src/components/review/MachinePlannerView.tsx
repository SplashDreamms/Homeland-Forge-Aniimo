import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Award,
  ChevronDown,
  Cog,
  Info,
  Layers,
  Minus,
  Package,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useDatabase } from '../../db/databaseStore';
import { EVOLUTION_ITEM_PT_NAMES } from '../../i18n/evolutionTranslations';
import { MACHINE_PLANNER_TRANSLATIONS } from '../../i18n/machinePlannerTranslations';
import type { LanguageCode } from '../../i18n/translations';
import { adaptCatalogForOptimizer } from '../../optimizer/catalogAdapter';
import {
  clampEvolutionLevels,
  type EvolutionStageResult,
} from '../../optimizer/evolutionPlanner';
import {
  MAX_HOME_LEVEL,
  getMaxAniimosAtLevel,
  personalityLetter,
} from '../../optimizer/facilityConfig';
import {
  buildCustomSetupForLevel,
  buildMachineStagePlanInput,
  buildVersionBreakdownRows,
  getMaxFacilityVersion,
  summarizeMachinePlan,
  WORKER_MACHINES,
  type MachineOverrideMap,
  type MachinePlanRow,
  type MachinePlanViewMode,
} from '../../optimizer/machinePlanner';
import {
  baseItemName,
  canonicalBaseItemName,
  hasPersonalityBonus,
  MAX_ANIIMO_LEVEL,
} from '../../optimizer/models';
import { EVENT_MIN_HOME_LEVEL } from '../../optimizer/eventCatalog';
import {
  EVENT_PREFS_EVENT,
  FORCED_ITEM_PREFS_EVENT,
  HOME_CRAFT_PREFS_EVENT,
  PURCHASED_RECIPES_EVENT,
  STAR_WISH_STATE_EVENT,
  buildMachinePlanSignature,
  buildSynergyStageSignature,
  computeCatalogFingerprint,
  getCachedMachinePlan,
  getEventPlotLimits,
  getExcludedSpecialRecipeIds,
  getForcedItemIds,
  getForcedItemIdsSignature,
  getHomeCraftPrefsSignature,
  getPurchasedSignature,
  loadEventPrefs,
  loadForcedItemPrefs,
  loadHomeCraftPrefs,
  loadMachineSettings,
  loadPurchasedRecipes,
  loadStarWishState,
  mergeForcedItemIds,
  saveMachineSettings,
  setCachedMachinePlan,
  setCachedSynergyStagePlan,
  type EventPrefs,
  type ForcedItemPrefs,
  type HomeCraftPrefs,
  type PurchasedRecipesMap,
  type StarWishPlannerState,
} from '../../optimizer/plannerCache';
import { canonicalStageKey, solveSpeculativeStages } from '../../optimizer/preSolvePlanners';
import { resolveAutoStarWishRequiredItems } from '../../optimizer/starWishPlanner';
import type { ExactPipelineResult } from '../../optimizer/preparedInput';
import type { MaterialOriginTarget } from './DatabaseReviewWorkspace';
import {
  getAniimoFamilyLabels,
  getFacilitySpecificFamilies,
  getSpecificAniimoFamilyById,
  makeFamilyFilterKey,
  parseFamilyFilterKey,
  resolveSpecificAniimoFamily,
  type AniimoFamilyDef,
} from '../../optimizer/aniimoFamilies';
import {
  AbilityElementIcon,
  AniimoFamilyPortrait,
  MachineIllustrationIcon,
  PersonalityBadgeTile,
  StarLevelIcon,
} from './MachineIcons';
import { OrnateFleuronBracket, OrnatePageTitleBlock } from './OrnateTitle';
import { ParchmentFilterSelect, type FilterSelectOption } from './ParchmentFilterSelect';
import { PlannerCalculatingOverlay } from './PlannerCalculatingOverlay';

interface MachinePlannerViewProps {
  language: LanguageCode;
  onBackToHome?: () => void;
  isDesktop: boolean;
  backLabel?: string;
  initialCurrentLevel?: number;
  currentLevel?: number;
  desiredLevel?: number;
  isActive?: boolean;
  onNavigateToMaterialOrigin?: (target: Omit<MaterialOriginTarget, 'nonce'>) => void;
  recalcNonce?: number;
  onSolvingChange?: (solving: boolean) => void;
}

export const FALLBACK_ITEM_ICONS: Record<string, string> = {
  wood_block: '/assets/icons/ic_e00d4f2225844b.webp',
  rough_lumber: '/assets/icons/ic_8d78ed24bf6d7d.webp',
  standard_planks:
    '/assets/icons/ic_01e4bc6aa28cbb.webp',
  laminated_beams:
    '/assets/icons/ic_889a49fb041238.webp',
  densified_timber_component:
    '/assets/icons/ic_aa8cccdb0d1a5d.webp',
  faux_wood_frame:
    '/assets/icons/ic_ea04e381db36e9.webp',
  mineral_sand:
    '/assets/icons/ic_efc89095e8259f.webp',
  coarse_sifted_ore:
    '/assets/icons/ic_12ec01e2325a5f.webp',
  sintered_ore_brick:
    '/assets/icons/ic_180ada339d7f31.webp',
  refined_ore: '/assets/icons/ic_6c95a4cbc6d9de.webp',
  microcrystalline_ore_plate:
    '/assets/icons/ic_499d4574e20d89.webp',
  ceramoclast_component:
    '/assets/icons/ic_c1504300d0e66f.webp',
  rice_vinegar:
    '/assets/icons/ic_a5915f9ba8b16d.webp',
  advanced_wind_chime:
    '/assets/icons/ic_6491950f0f5292.webp',
  ginseng_porridge:
    '/assets/icons/ic_da006e6791e961.webp',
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
  premium_wheat:
    '/assets/icons/ic_90be53f464cae7.webp',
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
  mixed_perfume:
    '/assets/icons/ic_bb2bafd1eeb52e.webp',
  premium_mixed_perfume:
    '/assets/icons/ic_87a4f714d962ae.webp',
  candied_orange_flower:
    '/assets/icons/ic_9b7bb9555798c7.webp',
  quick_petals:
    '/assets/icons/ic_bf7ee6f6b1f692.webp',
};

function getLocale(language: LanguageCode): string {
  return language === 'pt-BR' ? 'pt-BR' : 'en-US';
}

function formatCoins(value: number, language: LanguageCode): string {
  return Math.round(value).toLocaleString(getLocale(language));
}

function formatRate(value: number, language: LanguageCode): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  const locale = getLocale(language);
  if (value >= 10) {
    return Math.round(value).toLocaleString(locale);
  }
  return value.toLocaleString(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

function resolveProductName(
  itemId: string,
  language: LanguageCode,
  displayNames: Record<string, string>,
  ptCatalogNames: Record<string, string>,
): string {
  const base = baseItemName(itemId);
  if (language === 'pt-BR') {
    if (ptCatalogNames[itemId]) return ptCatalogNames[itemId];
    if (ptCatalogNames[base]) return ptCatalogNames[base];
    if (EVOLUTION_ITEM_PT_NAMES[itemId]) return EVOLUTION_ITEM_PT_NAMES[itemId];
    if (EVOLUTION_ITEM_PT_NAMES[base]) return EVOLUTION_ITEM_PT_NAMES[base];
  }
  if (displayNames[itemId]) return displayNames[itemId];
  if (displayNames[base]) return displayNames[base];
  return base
    .split('_')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

export function MachinePlannerView({
  language,
  isDesktop,
  initialCurrentLevel,
  currentLevel: currentLevelProp,
  desiredLevel: desiredLevelProp,
  isActive = true,
  onNavigateToMaterialOrigin,
  recalcNonce = 0,
  onSolvingChange,
}: MachinePlannerViewProps) {
  const db = useDatabase();
  const t = MACHINE_PLANNER_TRANSLATIONS[language];

  const [initialSaved] = useState(() => loadMachineSettings());

  const resolvedInitialFrom = (() => {
    if (typeof initialCurrentLevel === 'number' && Number.isFinite(initialCurrentLevel)) {
      return Math.max(1, Math.min(MAX_HOME_LEVEL - 1, Math.round(initialCurrentLevel)));
    }
    if (initialSaved && Number.isFinite(initialSaved.currentLevel)) {
      return Math.max(1, Math.min(MAX_HOME_LEVEL - 1, Math.round(initialSaved.currentLevel)));
    }
    return 10;
  })();

  const resolvedInitialTo = (() => {
    if (
      initialSaved &&
      Number.isFinite(initialSaved.desiredLevel) &&
      (typeof initialCurrentLevel !== 'number' || initialSaved.currentLevel === resolvedInitialFrom)
    ) {
      return Math.max(resolvedInitialFrom + 1, Math.min(MAX_HOME_LEVEL, Math.round(initialSaved.desiredLevel)));
    }
    return Math.min(MAX_HOME_LEVEL, resolvedInitialFrom + 1);
  })();

  const [localCurrentLevel] = useState<number>(resolvedInitialFrom);
  const [localDesiredLevel] = useState<number>(resolvedInitialTo);
  const currentLevel =
    typeof currentLevelProp === 'number' && Number.isFinite(currentLevelProp)
      ? currentLevelProp
      : localCurrentLevel;
  const desiredLevel =
    typeof desiredLevelProp === 'number' && Number.isFinite(desiredLevelProp)
      ? desiredLevelProp
      : localDesiredLevel;
  const [maxAniimoLevel, setMaxAniimoLevel] = useState<number>(
    initialSaved?.maxAniimoLevel ?? MAX_ANIIMO_LEVEL,
  );
  const [includePersonalityBonus, setIncludePersonalityBonus] = useState<boolean>(
    initialSaved?.includePersonalityBonus ?? true,
  );
  const [viewMode, setViewMode] = useState<MachinePlanViewMode>('optimized');
  const [eventPrefs, setEventPrefs] = useState<EventPrefs>(() => loadEventPrefs());
  const seasonCurrencyPerDay = eventPrefs.dailyBudget;
  const seasonPlotLimits = useMemo(() => getEventPlotLimits(eventPrefs), [eventPrefs]);
  const [machineOverrides, setMachineOverrides] = useState<MachineOverrideMap>(
    initialSaved?.machineOverrides ?? {},
  );

  // Table Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [facilityFilter, setFacilityFilter] = useState<string>(
    initialSaved?.facilityFilter ?? 'all',
  );
  const [versionFilter, setVersionFilter] = useState<string>(
    initialSaved?.versionFilter ?? 'all',
  );
  const [abilityFilter, setAbilityFilter] = useState<string>(
    initialSaved?.abilityFilter ?? 'all',
  );
  const [personalityFilter, setPersonalityFilter] = useState<string>(
    initialSaved?.personalityFilter ?? 'all',
  );

  // Solver & interactive states
  const [isSolving, setIsSolving] = useState<boolean>(false);
  const [solveProgress, setSolveProgress] = useState<{
    idx: number;
    total: number;
    from: number;
    to: number;
  } | null>(null);
  const [solveError, setSolveError] = useState<string | null>(null);
  const [configModalOpen, setConfigModalOpen] = useState<boolean>(false);
  const [draftOverrides, setDraftOverrides] = useState<MachineOverrideMap>({});
  const [purchasedRecipes, setPurchasedRecipes] = useState<PurchasedRecipesMap>(() =>
    loadPurchasedRecipes(),
  );
  const [homeCraftPrefs, setHomeCraftPrefs] = useState<HomeCraftPrefs>(() =>
    loadHomeCraftPrefs(),
  );
  const [forcedItemPrefs, setForcedItemPrefs] = useState<ForcedItemPrefs>(() =>
    loadForcedItemPrefs(),
  );
  const [starWishState, setStarWishState] = useState<StarWishPlannerState>(() =>
    loadStarWishState(),
  );
  const [highlightedRowKey, setHighlightedRowKey] = useState<string | null>(null);
  const [pendingScrollRowKey, setPendingScrollRowKey] = useState<string | null>(null);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<PurchasedRecipesMap>).detail;
      setPurchasedRecipes(detail ? { ...detail } : loadPurchasedRecipes());
    };
    const onCraft = (ev: Event) => {
      const detail = (ev as CustomEvent<HomeCraftPrefs>).detail;
      setHomeCraftPrefs(detail ?? loadHomeCraftPrefs());
    };
    const onForced = (ev: Event) => {
      const detail = (ev as CustomEvent<ForcedItemPrefs>).detail;
      setForcedItemPrefs(detail ?? loadForcedItemPrefs());
    };
    const onEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<EventPrefs>).detail;
      setEventPrefs(detail ?? loadEventPrefs());
    };
    const onStarWish = (ev: Event) => {
      const detail = (ev as CustomEvent<StarWishPlannerState>).detail;
      setStarWishState(detail ?? loadStarWishState());
    };
    window.addEventListener(PURCHASED_RECIPES_EVENT, handler);
    window.addEventListener(HOME_CRAFT_PREFS_EVENT, onCraft);
    window.addEventListener(FORCED_ITEM_PREFS_EVENT, onForced);
    window.addEventListener(EVENT_PREFS_EVENT, onEvent);
    window.addEventListener(STAR_WISH_STATE_EVENT, onStarWish);
    return () => {
      window.removeEventListener(PURCHASED_RECIPES_EVENT, handler);
      window.removeEventListener(HOME_CRAFT_PREFS_EVENT, onCraft);
      window.removeEventListener(FORCED_ITEM_PREFS_EVENT, onForced);
      window.removeEventListener(EVENT_PREFS_EVENT, onEvent);
      window.removeEventListener(STAR_WISH_STATE_EVENT, onStarWish);
    };
  }, []);

  const [rosterExpanded, setRosterExpanded] = useState(false);

  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const solveGenRef = useRef(0);

  const catalog = useMemo(
    () =>
      adaptCatalogForOptimizer({
        mode: 'integrated',
        verifiedOnly: false,
        items: db.items,
        recipes: db.recipes,
        facilities: db.facilities,
        events: db.events,
        itemMeta: db.itemMeta,
        recipeMeta: db.recipeMeta,
      }),
    [db.items, db.recipes, db.facilities, db.events, db.itemMeta, db.recipeMeta],
  );

  const catalogFingerprint = useMemo(
    () => (db.loading ? 'loading' : computeCatalogFingerprint(catalog)),
    [db.loading, catalog],
  );

  const ptCatalogNames = useMemo(() => {
    const pt: Record<string, string> = {};
    for (const item of db.items) {
      const rawPt = item.name?.['pt-BR']?.trim();
      if (rawPt) {
        pt[item.id] =
          item.id === 'flower_bread' && rawPt === 'Pão Floral'
            ? 'Pão de Flor'
            : rawPt;
      }
    }
    return pt;
  }, [db.items]);

  const { fromLevel, toLevel } = useMemo(
    () => clampEvolutionLevels(currentLevel, desiredLevel),
    [currentLevel, desiredLevel],
  );
  const seasonEnabled =
    (eventPrefs.enabled || Boolean(initialSaved?.seasonEnabled)) &&
    toLevel > EVENT_MIN_HOME_LEVEL;

  const excludedRecipes = useMemo(
    () => getExcludedSpecialRecipeIds(purchasedRecipes),
    [purchasedRecipes],
  );
  const purchasedSig = useMemo(
    () => getPurchasedSignature(purchasedRecipes),
    [purchasedRecipes],
  );
  const homeCraftSig = useMemo(
    () => getHomeCraftPrefsSignature(homeCraftPrefs),
    [homeCraftPrefs],
  );
  const autoStarWishIds = useMemo(() => {
    if (db.loading) return [];
    return resolveAutoStarWishRequiredItems({
      homeLevel: fromLevel,
      desiredHomeLevel: toLevel,
      catalog,
      dbItems: db.items,
      dbRecipes: db.recipes,
      dbFacilities: db.facilities,
      eventPrefs,
      starWishState,
      machineOverrides,
    });
  }, [
    db.loading,
    fromLevel,
    toLevel,
    catalog,
    db.items,
    db.recipes,
    db.facilities,
    eventPrefs,
    starWishState,
    machineOverrides,
  ]);
  const forcedItemIds = useMemo(
    () => mergeForcedItemIds(getForcedItemIds(forcedItemPrefs), autoStarWishIds),
    [forcedItemPrefs, autoStarWishIds],
  );
  const forcedItemSig = useMemo(
    () => getForcedItemIdsSignature(forcedItemIds),
    [forcedItemIds],
  );

  const planSignature = useMemo(
    () =>
      buildMachinePlanSignature({
        fromLevel,
        toLevel,
        maxAniimoLevel,
        includePersonalityBonus,
        seasonEnabled,
        seasonCurrencyPerDay,
        seasonPlotLimits,
        purchasedSignature: purchasedSig,
        homeCraftSignature: homeCraftSig,
        forcedItemSignature: forcedItemSig,
        machineOverrides,
        catalogFingerprint,
      }),
    [
      fromLevel,
      toLevel,
      maxAniimoLevel,
      includePersonalityBonus,
      seasonEnabled,
      seasonCurrencyPerDay,
      seasonPlotLimits,
      purchasedSig,
      homeCraftSig,
      forcedItemSig,
      machineOverrides,
      catalogFingerprint,
    ],
  );

  const initialCachedStages = !db.loading ? getCachedMachinePlan(planSignature) : null;
  const [stageResults, setStageResults] = useState<EvolutionStageResult[]>(
    () => initialCachedStages ?? [],
  );
  const solvedSignatureRef = useRef<string | null>(initialCachedStages ? planSignature : null);

  useEffect(() => {
    saveMachineSettings({
      currentLevel: fromLevel,
      desiredLevel: toLevel,
      maxAniimoLevel,
      includePersonalityBonus,
      viewMode,
      seasonEnabled,
      seasonCurrencyPerDay,
      machineOverrides,
      facilityFilter,
      versionFilter,
      abilityFilter,
      personalityFilter,
    });
  }, [
    fromLevel,
    toLevel,
    maxAniimoLevel,
    includePersonalityBonus,
    viewMode,
    seasonEnabled,
    seasonCurrencyPerDay,
    machineOverrides,
    facilityFilter,
    versionFilter,
    abilityFilter,
    personalityFilter,
  ]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const runOptimization = useCallback(
    async (force = false) => {
      if (db.loading) return;

      if (!force) {
        const cached = getCachedMachinePlan(planSignature);
        if (cached) {
          solvedSignatureRef.current = planSignature;
          setSolveError(null);
          setStageResults(cached);
          return;
        }
      }

      const gen = ++solveGenRef.current;
      setIsSolving(true);
      setSolveError(null);
      const totalStages = toLevel - fromLevel;

      try {
        setSolveProgress({ idx: 0, total: totalStages, from: fromLevel, to: fromLevel + 1 });
        const stageMemo = new Map<string, ExactPipelineResult>();

        const collected = await solveSpeculativeStages({
          fromLevel,
          toLevel,
          buildInput: (lvl, stock) =>
            buildMachineStagePlanInput({
              atLevel: lvl,
              targetNextLevel: lvl + 1,
              stock,
              maxAniimoLevel,
              includePersonalityBonus,
              overrides: machineOverrides,
              seasonEnabled,
              seasonCurrencyPerDay,
              seasonPlotLimits,
              exclude: excludedRecipes,
              skipLayouts: false,
              homeCraftPrefs,
              forcedItemIds,
            }),
          overrides: {
            baseItems: catalog.baseItems,
            seasonItems: catalog.seasonItems,
            unverifiedList: catalog.unverifiedList,
          },
          memo: stageMemo,
          onProgress: ({ completed, total, fromLevel: fl, toLevel: tl }) => {
            if (solveGenRef.current !== gen) return;
            setSolveProgress({ idx: completed, total, from: fl, to: tl });
          },
          isCancelled: () => solveGenRef.current !== gen,
        });

        if (solveGenRef.current !== gen) return;
        solvedSignatureRef.current = planSignature;
        setCachedMachinePlan(planSignature, collected);

        for (let lvl = fromLevel; lvl < toLevel; lvl++) {
          const synInp = buildMachineStagePlanInput({
            atLevel: lvl,
            targetNextLevel: lvl + 1,
            stock: [],
            maxAniimoLevel,
            includePersonalityBonus,
            overrides: machineOverrides,
            seasonEnabled,
            seasonCurrencyPerDay,
            seasonPlotLimits,
            exclude: excludedRecipes,
            skipLayouts: false,
            homeCraftPrefs,
            forcedItemIds,
          });
          if (!synInp) continue;
          const res = stageMemo.get(canonicalStageKey(synInp));
          if (res) {
            const synSig = buildSynergyStageSignature({
              atLevel: lvl,
              targetNextLevel: lvl + 1,
              maxAniimoLevel,
              includePersonalityBonus,
              seasonEnabled,
              seasonCurrencyPerDay,
              seasonPlotLimits,
              purchasedSignature: purchasedSig,
              homeCraftSignature: homeCraftSig,
              forcedItemSignature: forcedItemSig,
              machineOverrides,
              catalogFingerprint,
            });
            setCachedSynergyStagePlan(synSig, {
              fromLevel: lvl,
              toLevel: lvl + 1,
              plan: res.plan,
            });
          }
        }

        setStageResults(collected);
      } catch (err) {
        if (solveGenRef.current !== gen) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.toLowerCase().includes('superseded') && !msg.toLowerCase().includes('cancelled')) {
          setSolveError(msg);
        }
      } finally {
        if (solveGenRef.current === gen) {
          setIsSolving(false);
          setSolveProgress(null);
        }
      }
    },
    [
      db.loading,
      planSignature,
      fromLevel,
      toLevel,
      maxAniimoLevel,
      includePersonalityBonus,
      machineOverrides,
      seasonEnabled,
      seasonCurrencyPerDay,
      seasonPlotLimits,
      excludedRecipes,
      purchasedSig,
      homeCraftSig,
      forcedItemSig,
      homeCraftPrefs,
      forcedItemIds,
      catalogFingerprint,
      catalog,
    ],
  );

  useEffect(() => {
    if (!isActive || db.loading) return;
    if (solvedSignatureRef.current === planSignature) return;

    const cached = getCachedMachinePlan(planSignature);
    if (cached) {
      solvedSignatureRef.current = planSignature;
      setSolveError(null);
      setStageResults(cached);
      return;
    }

    const timer = window.setTimeout(() => {
      void runOptimization(false);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [isActive, db.loading, planSignature, runOptimization]);

  useEffect(() => {
    onSolvingChange?.(isSolving);
  }, [isSolving, onSolvingChange]);

  const lastRecalcNonceRef = useRef<number>(recalcNonce);
  useEffect(() => {
    if (recalcNonce > 0 && recalcNonce !== lastRecalcNonceRef.current) {
      lastRecalcNonceRef.current = recalcNonce;
      void runOptimization(true);
    }
  }, [recalcNonce, runOptimization]);

  const optimizedSummary = useMemo(
    () =>
      summarizeMachinePlan({
        stages: stageResults,
        catalog,
        currentLevel: fromLevel,
        desiredLevel: toLevel,
        maxAniimoLevel,
        includePersonalityBonus,
        overrides: machineOverrides,
        homeCraftPrefs,
        forcedItemIds,
      }),
    [
      stageResults,
      catalog,
      fromLevel,
      toLevel,
      maxAniimoLevel,
      includePersonalityBonus,
      machineOverrides,
      homeCraftPrefs,
      forcedItemIds,
    ],
  );

  const versionSummary = useMemo(
    () =>
      buildVersionBreakdownRows({
        catalog,
        atLevel: fromLevel,
        horizonHours: optimizedSummary.horizonHours > 0 ? optimizedSummary.horizonHours : 1,
        maxAniimoLevel,
        includePersonalityBonus,
        overrides: machineOverrides,
        seasonEnabled,
        exclude: excludedRecipes,
        homeCraftPrefs,
      }),
    [
      catalog,
      fromLevel,
      optimizedSummary.horizonHours,
      maxAniimoLevel,
      includePersonalityBonus,
      machineOverrides,
      seasonEnabled,
      excludedRecipes,
      homeCraftPrefs,
    ],
  );

  const activeSummary = viewMode === 'optimized' ? optimizedSummary : versionSummary;

  const getProductLabel = useCallback(
    (itemId: string) =>
      resolveProductName(
        itemId,
        language,
        catalog.displayNames,
        ptCatalogNames,
      ),
    [language, catalog.displayNames, ptCatalogNames],
  );

  const getFacilityLabel = useCallback(
    (facility: string) => t.facilities[facility] || facility,
    [t.facilities],
  );

  const getAbilityLabel = useCallback(
    (ability: string) => t.abilities[ability] || ability,
    [t.abilities],
  );

  const getPersonalityLabel = useCallback(
    (personality: string | null) =>
      personality ? t.personalities[personality] || personality : t.table.noBonusShort,
    [t.personalities, t.table.noBonusShort],
  );

  // Filter options derived from active rows
  const filterOptions = useMemo(() => {
    const machines = new Set<string>();
    const versions = new Set<number>();
    const abilities = new Set<string>();
    const families = new Map<string, AniimoFamilyDef>();
    const personalities = new Set<string>();
    let hasNoPersonalityRow = false;

    for (const r of activeSummary.rows) {
      machines.add(r.facility);
      versions.add(r.machineVersion);
      abilities.add(r.aniimoAbility);
      const specificFam = r.isInactive
        ? null
        : resolveSpecificAniimoFamily(r.facility, r.itemId);
      if (specificFam) {
        families.set(specificFam.id, specificFam);
      }
      if (r.hasPersonalityBonus && r.personalityName) {
        personalities.add(r.personalityName);
      } else {
        hasNoPersonalityRow = true;
      }
    }

    return {
      machines: [...machines].sort((a, b) => getFacilityLabel(a).localeCompare(getFacilityLabel(b))),
      versions: [...versions].sort((a, b) => a - b),
      abilities: [...abilities].sort((a, b) => getAbilityLabel(a).localeCompare(getAbilityLabel(b))),
      families: [...families.values()].sort((a, b) =>
        getAniimoFamilyLabels(a, language).short.localeCompare(
          getAniimoFamilyLabels(b, language).short,
        ),
      ),
      personalities: [...personalities].sort((a, b) =>
        getPersonalityLabel(a).localeCompare(getPersonalityLabel(b)),
      ),
      hasNoPersonalityRow,
    };
  }, [activeSummary.rows, getFacilityLabel, getAbilityLabel, getPersonalityLabel, language]);

  const machineSelectOptions = useMemo<FilterSelectOption[]>(
    () => [
      { value: 'all', label: t.filters.allMachines },
      ...filterOptions.machines.map((fac) => ({
        value: fac,
        label: getFacilityLabel(fac),
        icon: <MachineIllustrationIcon facility={fac} className="h-4 w-4 shrink-0" />,
      })),
    ],
    [filterOptions.machines, getFacilityLabel, t.filters.allMachines],
  );

  const versionSelectOptions = useMemo<FilterSelectOption[]>(
    () => [
      { value: 'all', label: t.filters.allVersions },
      ...filterOptions.versions.map((ver) => ({
        value: String(ver),
        label: t.table.levelTagPrefix(ver),
      })),
    ],
    [filterOptions.versions, t.filters.allVersions, t.table],
  );

  const abilitySelectOptions = useMemo<FilterSelectOption[]>(
    () => [
      { value: 'all', label: t.filters.allAbilities },
      ...filterOptions.abilities.map((ab) => ({
        value: ab,
        label: getAbilityLabel(ab),
        icon: <AbilityElementIcon ability={ab} tone="dark-green" className="h-4 w-4 shrink-0" />,
      })),
      ...filterOptions.families.map((fam) => {
        const famLabel = getAniimoFamilyLabels(fam, language).short;
        return {
          value: makeFamilyFilterKey(fam.id),
          label: famLabel,
          icon: <AniimoFamilyPortrait iconUrl={fam.iconUrl} alt={famLabel} size="xs" />,
        };
      }),
    ],
    [filterOptions.abilities, filterOptions.families, getAbilityLabel, language, t.filters.allAbilities],
  );

  const personalitySelectOptions = useMemo<FilterSelectOption[]>(
    () => [
      { value: 'all', label: t.filters.allPersonalities },
      ...filterOptions.personalities.map((p) => ({
        value: p,
        label: getPersonalityLabel(p),
        icon: (
          <PersonalityBadgeTile
            letter={personalityLetter(p)}
            applied
            className="h-4 w-4 shrink-0 text-[9px]"
          />
        ),
      })),
      ...(filterOptions.hasNoPersonalityRow
        ? [
            {
              value: '__none__',
              label: t.filters.noPersonalityFilter,
              icon: (
                <PersonalityBadgeTile
                  letter={null}
                  applied={false}
                  className="h-4 w-4 shrink-0 text-[9px]"
                />
              ),
            },
          ]
        : []),
    ],
    [
      filterOptions.personalities,
      filterOptions.hasNoPersonalityRow,
      getPersonalityLabel,
      t.filters.allPersonalities,
      t.filters.noPersonalityFilter,
    ],
  );

  const filteredAndSortedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const selectedFamilyId = abilityFilter !== 'all' ? parseFamilyFilterKey(abilityFilter) : null;
    const filtered = activeSummary.rows.filter((r) => {
      if (facilityFilter !== 'all' && r.facility !== facilityFilter) return false;
      if (versionFilter !== 'all' && String(r.machineVersion) !== versionFilter) return false;
      const rowFamily = r.isInactive
        ? null
        : resolveSpecificAniimoFamily(r.facility, r.itemId);
      if (abilityFilter !== 'all') {
        if (selectedFamilyId) {
          if (rowFamily?.id !== selectedFamilyId) return false;
        } else if (r.aniimoAbility !== abilityFilter) {
          return false;
        }
      }
      if (personalityFilter !== 'all') {
        if (personalityFilter === '__none__') {
          if (r.hasPersonalityBonus) return false;
        } else if (r.personalityName !== personalityFilter) {
          return false;
        }
      }
      if (q) {
        const pName = r.isInactive
          ? `${t.table.inactiveInPlanProduct} ${t.table.inactiveInPlanBadge}`.toLowerCase()
          : getProductLabel(r.itemId).toLowerCase();
        const mName = getFacilityLabel(r.facility).toLowerCase();
        const aName = getAbilityLabel(r.aniimoAbility).toLowerCase();
        const famMatch = rowFamily
          ? (() => {
              const famNames = getAniimoFamilyLabels(rowFamily, language);
              return (
                famNames.short.toLowerCase().includes(q) ||
                famNames.full.toLowerCase().includes(q)
              );
            })()
          : false;
        const matMatch = r.materials.some(
          (mat) =>
            getProductLabel(mat.itemId).toLowerCase().includes(q) ||
            mat.itemId.toLowerCase().includes(q),
        );
        if (
          !pName.includes(q) &&
          !mName.includes(q) &&
          !aName.includes(q) &&
          !famMatch &&
          !r.itemId.toLowerCase().includes(q) &&
          !matMatch
        ) {
          return false;
        }
      }
      return true;
    });

    filtered.sort(
      (a, b) =>
        Number(Boolean(a.isInactive)) - Number(Boolean(b.isInactive)) ||
        (b.profitUntilGoal ?? -1) - (a.profitUntilGoal ?? -1) ||
        (b.profitPerHour ?? -1) - (a.profitPerHour ?? -1) ||
        b.unitsPerHour - a.unitsPerHour ||
        a.facility.localeCompare(b.facility),
    );

    return filtered;
  }, [
    activeSummary.rows,
    facilityFilter,
    versionFilter,
    abilityFilter,
    personalityFilter,
    searchQuery,
    getProductLabel,
    getFacilityLabel,
    getAbilityLabel,
    language,
    t.table.inactiveInPlanBadge,
    t.table.inactiveInPlanProduct,
  ]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    facilityFilter !== 'all' ||
    versionFilter !== 'all' ||
    abilityFilter !== 'all' ||
    personalityFilter !== 'all';

  const hasCustomMachines = Object.keys(machineOverrides).length > 0;

  function clearFilters() {
    setSearchQuery('');
    setFacilityFilter('all');
    setVersionFilter('all');
    setAbilityFilter('all');
    setPersonalityFilter('all');
  }

  function openConfigModal() {
    const base = buildCustomSetupForLevel(fromLevel, {}, false, homeCraftPrefs, forcedItemIds);
    const draft: MachineOverrideMap = {};
    for (const f of WORKER_MACHINES) {
      const existing = machineOverrides[f.name];
      if (existing) {
        draft[f.name] = { ...existing };
      } else {
        const tiers = base.facilities[f.name] ?? [{ count: 0, level: 1 }];
        const count = tiers.reduce((s, tier) => s + (tier.count ?? 0), 0);
        const level = Math.max(1, ...tiers.map((tier) => tier.level ?? 1));
        draft[f.name] = { count, level };
      }
    }
    setDraftOverrides(draft);
    setConfigModalOpen(true);
  }

  function resetDraftToLevel() {
    const base = buildCustomSetupForLevel(fromLevel, {}, false, homeCraftPrefs, forcedItemIds);
    const draft: MachineOverrideMap = {};
    for (const f of WORKER_MACHINES) {
      const tiers = base.facilities[f.name] ?? [{ count: 0, level: 1 }];
      const count = tiers.reduce((s, tier) => s + (tier.count ?? 0), 0);
      const level = Math.max(1, ...tiers.map((tier) => tier.level ?? 1));
      draft[f.name] = { count, level };
    }
    setDraftOverrides(draft);
  }

  function applyDraftOverrides() {
    const base = buildCustomSetupForLevel(fromLevel, {}, false, homeCraftPrefs, forcedItemIds);
    const cleaned: MachineOverrideMap = {};
    for (const f of WORKER_MACHINES) {
      const d = draftOverrides[f.name];
      if (!d) continue;
      const tiers = base.facilities[f.name] ?? [{ count: 0, level: 1 }];
      const defCount = tiers.reduce((s, tier) => s + (tier.count ?? 0), 0);
      const defLevel = Math.max(1, ...tiers.map((tier) => tier.level ?? 1));
      if (d.count !== defCount || d.level !== defLevel) {
        cleaned[f.name] = { ...d };
      }
    }
    setMachineOverrides(cleaned);
    setConfigModalOpen(false);
  }

  const triggerRowHighlight = useCallback((rowKey: string) => {
    setHighlightedRowKey(rowKey);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedRowKey(null);
      highlightTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    if (!pendingScrollRowKey) return;
    const container = tableScrollRef.current;
    if (!container) return;
    const rows = container.querySelectorAll<HTMLElement>('[data-row-key]');
    let targetEl: HTMLElement | null = null;
    for (const rowNode of rows) {
      if (rowNode.dataset.rowKey === pendingScrollRowKey) {
        targetEl = rowNode;
        break;
      }
    }
    if (!targetEl) return;
    targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setPendingScrollRowKey(null);
  }, [pendingScrollRowKey, filteredAndSortedRows]);

  const handleMaterialClick = useCallback(
    (itemId: string) => {
      const targetBase = baseItemName(itemId);

      // 1. Check active table rows
      const activeMatch = activeSummary.rows.find(
        (r) => baseItemName(r.itemId) === targetBase,
      );
      if (activeMatch) {
        const alreadyVisible = filteredAndSortedRows.some(
          (r) => r.rowKey === activeMatch.rowKey,
        );
        if (!alreadyVisible) {
          clearFilters();
        }
        setPendingScrollRowKey(activeMatch.rowKey);
        triggerRowHighlight(activeMatch.rowKey);
        return;
      }

      // 2. Check alternate view mode rows
      const altRows =
        viewMode === 'optimized' ? versionSummary.rows : optimizedSummary.rows;
      const altMatch = altRows.find((r) => baseItemName(r.itemId) === targetBase);
      if (altMatch) {
        setViewMode(viewMode === 'optimized' ? 'by_version' : 'optimized');
        clearFilters();
        setPendingScrollRowKey(altMatch.rowKey);
        triggerRowHighlight(altMatch.rowKey);
        return;
      }

      // 3. Check Farmland / Woodland / Mine in Evolution Planner, otherwise Recipes catalog
      const allCatalogItems = [...catalog.baseItems, ...catalog.seasonItems];
      const gatheringMatch = allCatalogItems.find(
        (item) =>
          baseItemName(item.name) === targetBase &&
          (item.facility === 'Farmland' ||
            item.facility === 'Woodland' ||
            item.facility === 'Mine'),
      );
      if (gatheringMatch) {
        onNavigateToMaterialOrigin?.({
          kind: 'evolution',
          facility: gatheringMatch.facility as 'Farmland' | 'Woodland' | 'Mine',
          itemId: targetBase,
          displayName: getProductLabel(itemId),
        });
        return;
      }

      onNavigateToMaterialOrigin?.({
        kind: 'recipes',
        itemId: targetBase,
        displayName: getProductLabel(itemId),
      });
    },
    [
      activeSummary.rows,
      filteredAndSortedRows,
      viewMode,
      versionSummary.rows,
      optimizedSummary.rows,
      catalog.baseItems,
      catalog.seasonItems,
      onNavigateToMaterialOrigin,
      getProductLabel,
      triggerRowHighlight,
    ],
  );

  // Aggregate unique active facilities / specific Aniimo families into practical shared Aniimo counts
  const requiredAniimoSummary = useMemo(() => {
    const estimateSharedCount = (stations: number) =>
      stations <= 0 ? 0 : stations <= 2 ? stations : Math.ceil(stations * 0.6);

    const byFacilityAndGroup = new Map<
      string,
      {
        groupKey: string;
        facility: string;
        count: number;
        ability: string;
        specificFamily: AniimoFamilyDef | null;
        hasPersonality: boolean;
        personalityName: string | null;
        personalityLetter: string | null;
      }
    >();

    for (const row of activeSummary.rows) {
      if (row.isInactive) continue;
      const units = Math.max(1, Math.round(row.unitsActive));
      const specificFamily = resolveSpecificAniimoFamily(row.facility, row.itemId);
      const groupKey = specificFamily
        ? makeFamilyFilterKey(specificFamily.id)
        : row.aniimoAbility;
      const facGroupKey = `${row.facility}\0${groupKey}`;
      const existing = byFacilityAndGroup.get(facGroupKey);
      if (!existing) {
        byFacilityAndGroup.set(facGroupKey, {
          groupKey,
          facility: row.facility,
          count: units,
          ability: row.aniimoAbility,
          specificFamily,
          hasPersonality: row.hasPersonalityBonus,
          personalityName: row.personalityName,
          personalityLetter: row.personalityLetter,
        });
      } else if (units > existing.count) {
        existing.count = units;
      }
    }

    const byGroup = new Map<
      string,
      {
        key: string;
        ability: string;
        specificFamily: AniimoFamilyDef | null;
        stationCount: number;
        hasTableRows: boolean;
        sharedFarmDuties: string[];
        personalities: Map<
          string,
          {
            personalityName: string | null;
            personalityLetter: string | null;
            stationCount: number;
            dutyLabel?: string;
          }
        >;
      }
    >();

    for (const facEntry of byFacilityAndGroup.values()) {
      let group = byGroup.get(facEntry.groupKey);
      if (!group) {
        group = {
          key: facEntry.groupKey,
          ability: facEntry.ability,
          specificFamily: facEntry.specificFamily,
          stationCount: 0,
          hasTableRows: true,
          sharedFarmDuties: [],
          personalities: new Map(),
        };
        byGroup.set(facEntry.groupKey, group);
      } else {
        group.hasTableRows = true;
      }
      group.stationCount += facEntry.count;

      const pKey =
        facEntry.hasPersonality && facEntry.personalityName
          ? facEntry.personalityName
          : '__any__';
      const existingP = group.personalities.get(pKey);
      if (existingP) {
        existingP.stationCount += facEntry.count;
      } else {
        group.personalities.set(pKey, {
          personalityName:
            facEntry.hasPersonality && facEntry.personalityName
              ? facEntry.personalityName
              : null,
          personalityLetter:
            facEntry.hasPersonality && facEntry.personalityLetter
              ? facEntry.personalityLetter
              : null,
          stationCount: facEntry.count,
        });
      }
    }

    // Farmland duties: reuse already-active Earth/Water Aniimos when present, only add a slot if missing (e.g. Grass)
    const mandatoryFarmAniimos: Array<{
      ability: 'Earth' | 'Grass' | 'Water';
      dutyLabel: string;
    }> = [
      { ability: 'Earth', dutyLabel: t.rosterBar.farmlandDuties.Earth },
      { ability: 'Grass', dutyLabel: t.rosterBar.farmlandDuties.Grass },
      { ability: 'Water', dutyLabel: t.rosterBar.farmlandDuties.Water },
    ];

    for (const mandatory of mandatoryFarmAniimos) {
      const existingGroup = byGroup.get(mandatory.ability);
      if (existingGroup && existingGroup.stationCount > 0) {
        if (!existingGroup.sharedFarmDuties.includes(mandatory.dutyLabel)) {
          existingGroup.sharedFarmDuties.push(mandatory.dutyLabel);
        }
        continue;
      }

      const group = existingGroup ?? {
        key: mandatory.ability,
        ability: mandatory.ability,
        specificFamily: null,
        stationCount: 0,
        hasTableRows: false,
        sharedFarmDuties: [],
        personalities: new Map(),
      };
      if (!existingGroup) {
        byGroup.set(mandatory.ability, group);
      }
      group.stationCount += 1;
      group.personalities.set('__any__', {
        personalityName: null,
        personalityLetter: null,
        stationCount: 1,
        dutyLabel: mandatory.dutyLabel,
      });
    }

    let totalEstimatedAniimos = 0;
    let totalStations = 0;
    const groups = [...byGroup.values()]
      .map((g) => {
        const personalities = [...g.personalities.values()]
          .map((p) => ({
            ...p,
            estimatedCount: estimateSharedCount(p.stationCount),
          }))
          .sort((a, b) => b.estimatedCount - a.estimatedCount || b.stationCount - a.stationCount);
        const estimatedCount = personalities.reduce((s, p) => s + p.estimatedCount, 0);
        totalEstimatedAniimos += estimatedCount;
        totalStations += g.stationCount;
        return {
          key: g.key,
          ability: g.ability,
          specificFamily: g.specificFamily,
          stationCount: g.stationCount,
          estimatedCount,
          hasTableRows: g.hasTableRows,
          sharedFarmDuties: g.sharedFarmDuties,
          personalities,
        };
      })
      .sort((a, b) => {
        const aSpecific = a.specificFamily ? 1 : 0;
        const bSpecific = b.specificFamily ? 1 : 0;
        if (aSpecific !== bSpecific) return aSpecific - bSpecific;
        const aTitle = a.specificFamily
          ? getAniimoFamilyLabels(a.specificFamily, language).short
          : getAbilityLabel(a.ability);
        const bTitle = b.specificFamily
          ? getAniimoFamilyLabels(b.specificFamily, language).short
          : getAbilityLabel(b.ability);
        return (
          b.estimatedCount - a.estimatedCount ||
          b.stationCount - a.stationCount ||
          aTitle.localeCompare(bTitle)
        );
      });

    return {
      totalAniimos: totalEstimatedAniimos,
      totalStations,
      groups,
    };
  }, [activeSummary.rows, getAbilityLabel, language, t.rosterBar.farmlandDuties]);

  function getItemImageUrl(itemId: string): string | undefined {
    const base = baseItemName(itemId);
    const canon = canonicalBaseItemName(itemId);
    return (
      FALLBACK_ITEM_ICONS[itemId] ??
      catalog.itemImageUrls[itemId] ??
      FALLBACK_ITEM_ICONS[base] ??
      catalog.itemImageUrls[base] ??
      FALLBACK_ITEM_ICONS[canon] ??
      catalog.itemImageUrls[canon]
    );
  }

  function renderProductImage(itemId: string, productName: string, sizeClass: string) {
    const imgUrl = getItemImageUrl(itemId);
    if (imgUrl) {
      return (
        <img
          src={imgUrl}
          alt={productName}
          referrerPolicy="no-referrer"
          className={`${sizeClass} shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(45,22,6,0.28)]`}
        />
      );
    }
    return <Package className={`${sizeClass} shrink-0 text-[#7B4B1E]`} />;
  }

  function formatNonCoinNote(row: MachinePlanRow): string {
    switch (row.profitKind) {
      case 'evolution':
        return t.table.evolutionUseNote;
      case 'aniimo_exp':
        return t.table.expUseNote;
      case 'aniipod':
        return t.table.aniipodUseNote;
      default:
        return t.table.internalUseNote;
    }
  }

  return (
    <div
      className={
        isDesktop
          ? 'relative flex h-full w-full flex-col overflow-hidden text-[#351A09]'
          : 'relative flex flex-col overflow-hidden text-[#351A09]'
      }
    >
      {/* 1. Header */}
      <header
        className={
          isDesktop
            ? 'relative shrink-0 px-[1.2cqw] pb-[0.55cqw] pt-[0.65cqw]'
            : 'relative px-3 pb-3 pt-2.5'
        }
      >
        {/* Centered Ornate Arch Title Crest */}
        <OrnatePageTitleBlock
          isDesktop={isDesktop}
          sizeVariant="wide"
          maxWidthDesktop="max-w-[84%]"
          icon={
            <Cog
              className={
                isDesktop
                  ? 'relative h-[1.3cqw] w-[1.3cqw] text-[#4B2509]'
                  : 'relative h-4.5 w-4.5 text-[#4B2509]'
              }
            />
          }
          title={t.headerTitle}
          subtitle={t.headerSubtitle}
        />
      </header>

      {/* 3. Filter Toolbar (Forest & Brass Frame + Recessed Parchment Ledger) */}
      <section
        aria-label={t.filters.title}
        className={isDesktop ? 'relative z-30 shrink-0 px-[0.95cqw] pt-[0.36cqw]' : 'relative z-30 px-3 pt-2'}
      >
        <div className="hf-frame-forest rounded-2xl border-2 p-2">
          {/* Forest & Brass Header Strip */}
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#D9BD83]/60 bg-[#112414] text-[#F1C154] shadow-xs">
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </span>
              <OrnateFleuronBracket tone="gold" className="hidden h-3 w-5 shrink-0 sm:block" />
              <h3 className="hf-hero-title-gold text-[14.5px] font-black leading-none tracking-[0.04em] sm:text-[15.5px]">
                {t.filters.title}
              </h3>
              <OrnateFleuronBracket flip tone="gold" className="hidden h-3 w-5 shrink-0 sm:block" />
            </div>

            <div className="flex items-center gap-2">
              <AnimatePresence initial={false}>
                {hasActiveFilters && (
                  <motion.button
                    key="clear-filters-btn"
                    type="button"
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.94 }}
                    transition={{ duration: 0.14 }}
                    onClick={clearFilters}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#E5B85B]/75 bg-[#2A4E2E] px-2.5 py-0.5 font-serif-book text-[10.5px] font-semibold text-[#FFF4D6] transition-colors hover:bg-[#346139]"
                  >
                    <RotateCcw className="h-2.5 w-2.5 text-[#F1C154]" />
                    <span>{t.filters.clearFilters}</span>
                  </motion.button>
                )}
              </AnimatePresence>
              <span className="rounded-xl border border-[#DFB357]/75 bg-[#102113] px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#FBF2DC] shadow-xs">
                {filteredAndSortedRows.length} / {activeSummary.rows.length}
              </span>
            </div>
          </div>

          {/* Inner Recessed Parchment Controls Tray */}
          <div className="hf-table-parchment rounded-xl border p-1.5">
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-[1.45fr_1fr_0.82fr_0.96fr_1.06fr]">
              {/* Search Plaque */}
              <div className="relative">
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute left-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-md border transition-colors ${
                    searchQuery.trim() !== ''
                      ? 'border-[#D9BD83]/60 bg-[#142917] text-[#F1C154]'
                      : 'border-[#A77632]/55 bg-gradient-to-b from-[#FAF0D6] to-[#E6C585] text-[#6B421D]'
                  }`}
                >
                  <Search className="h-3 w-3" />
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.filters.searchPlaceholder}
                  className={`h-[34px] w-full rounded-xl border pl-8.5 pr-7 font-serif-book text-[11.5px] font-medium text-[#2B1406] placeholder-[#84572B] shadow-[inset_0_1px_2px_rgba(68,36,8,0.14)] transition-all focus:border-[#214725] focus:bg-[#FFFDF5] focus:outline-none focus:ring-1 focus:ring-[#214725]/35 ${
                    searchQuery.trim() !== ''
                      ? 'border-[#25492A] bg-[#FFFDF5] ring-1 ring-[#25492A]/30'
                      : 'border-[#B2813A]/75 bg-gradient-to-b from-[#FFFDF7] via-[#FBF1D9] to-[#F3DCAD]'
                  }`}
                />
                {searchQuery.trim() !== '' && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={t.filters.clearFilters}
                    className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#7B4B1C] transition-colors hover:bg-[#E7C98F]/70 hover:text-[#2B1406]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              <ParchmentFilterSelect
                value={facilityFilter}
                options={machineSelectOptions}
                onChange={setFacilityFilter}
                ariaLabel={t.filters.allMachines}
                isActive={facilityFilter !== 'all'}
                leadingIcon={
                  facilityFilter !== 'all' ? (
                    <MachineIllustrationIcon facility={facilityFilter} className="h-3.5 w-3.5" />
                  ) : (
                    <Cog className="h-3 w-3" />
                  )
                }
              />

              <ParchmentFilterSelect
                value={versionFilter}
                options={versionSelectOptions}
                onChange={setVersionFilter}
                ariaLabel={t.filters.allVersions}
                isActive={versionFilter !== 'all'}
                leadingIcon={<Layers className="h-3 w-3" />}
              />

              <ParchmentFilterSelect
                value={abilityFilter}
                options={abilitySelectOptions}
                onChange={setAbilityFilter}
                ariaLabel={t.filters.allAbilities}
                isActive={abilityFilter !== 'all'}
                leadingIcon={(() => {
                  if (abilityFilter === 'all') {
                    return <Sparkles className="h-3 w-3" />;
                  }
                  const famId = parseFamilyFilterKey(abilityFilter);
                  const fam = getSpecificAniimoFamilyById(famId);
                  if (fam) {
                    const famLabel = getAniimoFamilyLabels(fam, language).short;
                    return (
                      <AniimoFamilyPortrait
                        iconUrl={fam.iconUrl}
                        alt={famLabel}
                        size="xs"
                      />
                    );
                  }
                  return <AbilityElementIcon ability={abilityFilter} tone="light" className="h-3.5 w-3.5" />;
                })()}
              />

              <ParchmentFilterSelect
                value={personalityFilter}
                options={personalitySelectOptions}
                onChange={setPersonalityFilter}
                ariaLabel={t.filters.allPersonalities}
                isActive={personalityFilter !== 'all'}
                leadingIcon={
                  personalityFilter !== 'all' && personalityFilter !== '__none__' ? (
                    <PersonalityBadgeTile
                      letter={personalityLetter(personalityFilter)}
                      applied
                      className="h-3.5 w-3.5 text-[8.5px]"
                    />
                  ) : (
                    <Award className="h-3 w-3" />
                  )
                }
              />
            </div>
          </div>
        </div>
      </section>

      {/* Solve Error Banner (if any) */}
      {solveError && (
        <div className="mx-3 mt-1.5 flex items-center gap-2 rounded-2xl border border-[#8E2418]/60 bg-[#FCE6E0] px-3.5 py-2 text-xs text-[#701910]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="truncate">{solveError}</span>
        </div>
      )}

      {/* 3.5. Required Aniimos Guild Roster Board */}
      {requiredAniimoSummary.groups.length > 0 && (
        <section
          aria-label={t.rosterBar.title}
          className={isDesktop ? 'shrink-0 px-[0.95cqw] pt-[0.34cqw]' : 'px-3 pt-2'}
        >
          <div className="hf-frame-forest overflow-hidden rounded-2xl border-2 p-2">
            {/* Forest & Brass Clickable Accordion Header Strip */}
            <div
              role="button"
              tabIndex={0}
              aria-expanded={rosterExpanded}
              onClick={() => setRosterExpanded((prev) => !prev)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setRosterExpanded((prev) => !prev);
                }
              }}
              className="group/roster flex cursor-pointer select-none flex-wrap items-center justify-between gap-2 rounded-xl px-1 py-0.5 transition-colors hover:bg-[#1E3B22]/60 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F1C154]"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#D9BD83]/60 bg-[#112414] text-[#F1C154] shadow-xs transition-colors group-hover/roster:border-[#F1C154]">
                  <Users className="h-3.5 w-3.5" />
                </span>
                <OrnateFleuronBracket tone="gold" className="hidden h-3 w-5 shrink-0 sm:block" />
                <h3 className="hf-hero-title-gold text-[14.5px] font-black leading-none tracking-[0.04em] sm:text-[15.5px]">
                  {t.rosterBar.title}
                </h3>
                <OrnateFleuronBracket flip tone="gold" className="hidden h-3 w-5 shrink-0 sm:block" />
              </div>

              <div className="flex items-center gap-2">
                {abilityFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setAbilityFilter('all');
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#E5B85B]/75 bg-[#2A4E2E] px-2.5 py-0.5 font-serif-book text-[10.5px] font-semibold text-[#FFF4D6] transition-colors hover:bg-[#346139]"
                  >
                    <X className="h-2.5 w-2.5 text-[#F1C154]" />
                    <span>{t.rosterBar.clearAbilityFilter}</span>
                  </button>
                )}
                {(() => {
                  const maxUnlockedAniimos = getMaxAniimosAtLevel(fromLevel);
                  const overCapacity = requiredAniimoSummary.totalAniimos > maxUnlockedAniimos;
                  return (
                    <span
                      className={`rounded-xl border px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums shadow-xs ${
                        overCapacity
                          ? 'border-[#F2C14E] bg-[#4A2E0B] text-[#FDE68A]'
                          : 'border-[#DFB357]/75 bg-[#102113] text-[#FBF2DC]'
                      }`}
                    >
                      {t.rosterBar.totalAniimos(
                        requiredAniimoSummary.totalAniimos,
                        maxUnlockedAniimos,
                        requiredAniimoSummary.totalStations,
                      )}
                    </span>
                  );
                })()}
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#DFB357]/70 bg-[#102113] text-[#F1C154] shadow-xs transition-colors group-hover/roster:border-[#F1C154] group-hover/roster:bg-[#1A361E]"
                >
                  <motion.span
                    animate={{ rotate: rosterExpanded ? 180 : 0 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="inline-flex items-center justify-center"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </motion.span>
                </span>
              </div>
            </div>

            {/* Inner Recessed Parchment Guild Plaques Grid (Collapsible) */}
            <AnimatePresence initial={false}>
              {rosterExpanded && (
                <motion.div
                  key="aniimo-roster-body"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="overflow-hidden"
                >
                  <div className="pt-1.5">
                    <div className="hf-table-parchment rounded-xl border p-1.5">
              <div
                className={`grid gap-1.5 ${
                  requiredAniimoSummary.groups.length <= 4
                    ? 'grid-cols-2 sm:grid-cols-4'
                    : requiredAniimoSummary.groups.length === 5
                      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
                      : requiredAniimoSummary.groups.length === 6
                        ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
                        : requiredAniimoSummary.groups.length <= 8
                          ? 'grid-cols-2 sm:grid-cols-4'
                          : requiredAniimoSummary.groups.length <= 12
                            ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
                            : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7'
                }`}
              >
                {requiredAniimoSummary.groups.map((group) => {
                  const isSelected = group.hasTableRows && abilityFilter === group.key;
                  const famLabels = group.specificFamily
                    ? getAniimoFamilyLabels(group.specificFamily, language)
                    : null;
                  const abName = famLabels ? famLabels.short : getAbilityLabel(group.ability);
                  const abTooltip = famLabels
                    ? `${famLabels.full} (${getAbilityLabel(group.ability)})`
                    : abName;
                  const countBadge =
                    group.estimatedCount < group.stationCount
                      ? `~${group.estimatedCount}×`
                      : `${group.estimatedCount}×`;
                  const compactPlaque =
                    isDesktop && requiredAniimoSummary.groups.length > 8;
                  const cardContent = (
                    <>
                      {/* Top Plaque Band: Medallion / Family Portrait + Title + Count Seal */}
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex min-w-0 items-center gap-1.5">
                          {group.specificFamily ? (
                            <AniimoFamilyPortrait
                              iconUrl={group.specificFamily.iconUrl}
                              alt={abName}
                              title={abTooltip}
                              size={compactPlaque ? 'sm' : 'md'}
                              selected={isSelected}
                              imgClassName={group.specificFamily.imgClassName}
                            />
                          ) : (
                            <span
                              className={`flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                                isSelected
                                  ? 'border-[#D9BD83]/60 bg-[#0E1E10]'
                                  : 'border-[#A77632]/55 bg-gradient-to-b from-[#FAF0D6] to-[#E6C585] shadow-[inset_0_1px_0_rgba(255,253,245,0.8)]'
                              }`}
                            >
                              <AbilityElementIcon
                                ability={group.ability}
                                tone={isSelected ? 'light' : 'dark-green'}
                                className="h-4 w-4"
                              />
                            </span>
                          )}
                          <span
                            title={abTooltip}
                            className="truncate font-display-book text-[11.5px] font-bold leading-tight tracking-[0.02em]"
                          >
                            {abName}
                          </span>
                        </div>

                        <span
                          className={`shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10.5px] font-extrabold leading-none tabular-nums ${
                            isSelected
                              ? 'border-[#F1C154]/55 bg-[#0E1E10] text-[#F1C154]'
                              : 'border-[#966826]/40 bg-[#E7C98F]/70 text-[#1A4620]'
                          }`}
                        >
                          {countBadge}
                        </span>
                      </div>

                      {/* Bottom Plaque Band: Hairline-separated Personalities & Shared Coverage */}
                      {(group.personalities.length > 0 || group.sharedFarmDuties.length > 0) && (
                        <div
                          className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 border-t pt-1 text-[10px] ${
                            compactPlaque ? 'mt-1' : 'mt-1.5'
                          } ${
                            isSelected ? 'border-[#D9BD83]/25' : 'border-[#B68642]/35'
                          }`}
                        >
                          {group.personalities.map((p, idx) => (
                            <span
                              key={`${p.personalityName ?? 'any'}-${idx}`}
                              className="inline-flex items-center gap-1"
                            >
                              {idx > 0 && (
                                <span
                                  aria-hidden="true"
                                  className={
                                    isSelected ? 'text-[#D9BD83]/50' : 'text-[#8C6134]/70'
                                  }
                                >
                                  ·
                                </span>
                              )}
                              {p.personalityName ? (
                                <>
                                  <PersonalityBadgeTile
                                    letter={p.personalityLetter}
                                    applied={includePersonalityBonus}
                                    className="h-3.5 w-3.5 shrink-0 text-[8px]"
                                  />
                                  <span
                                    className={`font-serif-book font-semibold leading-none ${
                                      includePersonalityBonus
                                        ? isSelected
                                          ? 'text-[#F5E7C6]'
                                          : 'text-[#4B2912]'
                                        : 'line-through opacity-75'
                                    }`}
                                  >
                                    {getPersonalityLabel(p.personalityName)}
                                  </span>
                                </>
                              ) : (
                                <span
                                  className={`font-serif-book italic leading-none ${
                                    isSelected ? 'text-[#DFD2AE]' : 'text-[#6B421D]'
                                  }`}
                                >
                                  {t.rosterBar.anyPersonality}
                                  {p.dutyLabel ? ` (${p.dutyLabel})` : ''}
                                </span>
                              )}
                              {(group.personalities.length > 1 ||
                                p.estimatedCount !== group.estimatedCount ||
                                p.estimatedCount < p.stationCount) && (
                                <span
                                  className={`font-mono text-[9.5px] font-bold leading-none tabular-nums ${
                                    isSelected ? 'text-[#F1C154]' : 'text-[#5B3210]'
                                  }`}
                                >
                                  {p.estimatedCount < p.stationCount
                                    ? `~${p.estimatedCount}×`
                                    : `${p.estimatedCount}×`}
                                </span>
                              )}
                              {p.estimatedCount < p.stationCount && (
                                <span
                                  className={`font-serif-book text-[9px] leading-none ${
                                    isSelected ? 'text-[#DFD2AE]/85' : 'text-[#7B4F24]'
                                  }`}
                                >
                                  {t.rosterBar.sharedMachinesHint(p.stationCount)}
                                </span>
                              )}
                            </span>
                          ))}
                          {group.sharedFarmDuties.length > 0 && (
                            <span
                              className={`font-serif-book text-[9.5px] italic leading-none ${
                                isSelected ? 'text-[#C8DFA8]' : 'text-[#2B5A23]'
                              }`}
                            >
                              {t.rosterBar.sharedFarmSuffix(group.sharedFarmDuties.join(', '))}
                            </span>
                          )}
                        </div>
                      )}
                    </>
                  );

                  if (!group.hasTableRows) {
                    return (
                      <div
                        key={group.key}
                        title={
                          group.personalities[0]?.dutyLabel
                            ? `${abTooltip} · ${group.personalities[0].dutyLabel}`
                            : abTooltip
                        }
                        className={`flex flex-col justify-between rounded-xl border border-[#B2813A]/75 bg-gradient-to-b from-[#FFF9E8] via-[#F7E4BA] to-[#ECC989] px-2.5 text-left text-[#2B1406] shadow-[inset_0_1px_0_rgba(255,253,245,0.88),0_1px_3px_rgba(48,25,6,0.14)] ${
                          compactPlaque ? 'py-1' : 'py-1.5'
                        }`}
                      >
                        {cardContent}
                      </div>
                    );
                  }

                  return (
                    <motion.button
                      key={group.key}
                      type="button"
                      onClick={() =>
                        setAbilityFilter((prev) =>
                          prev === group.key ? 'all' : group.key,
                        )
                      }
                      title={t.rosterBar.filterAbilityHint(abTooltip)}
                      whileHover={{ y: -1.5 }}
                      whileTap={{ scale: 0.98 }}
                      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                      className={`group flex cursor-pointer flex-col justify-between rounded-xl border px-2.5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C9963B] ${
                        compactPlaque ? 'py-1' : 'py-1.5'
                      } ${
                        isSelected
                          ? 'border-[#F1C154] bg-gradient-to-b from-[#25492A] via-[#18331B] to-[#102212] text-[#FBF2DC] ring-1 ring-[#F1C154]/65 shadow-[0_4px_12px_rgba(10,20,10,0.38)]'
                          : 'border-[#B2813A]/75 bg-gradient-to-b from-[#FFF9E8] via-[#F7E4BA] to-[#ECC989] text-[#2B1406] shadow-[inset_0_1px_0_rgba(255,253,245,0.88),0_1px_3px_rgba(48,25,6,0.14)] hover:border-[#214725] hover:from-[#FFFDF5] hover:to-[#F3D8A0]'
                      }`}
                    >
                      {cardContent}
                    </motion.button>
                  );
                })}
              </div>
              {(() => {
                const maxUnlockedAniimos = getMaxAniimosAtLevel(fromLevel);
                const remaining = Math.max(0, maxUnlockedAniimos - requiredAniimoSummary.totalAniimos);
                return (
                  <p className="mt-1.5 flex items-start gap-1.5 border-t border-[#B68642]/35 px-1 pt-1.5 font-serif-book text-[10.5px] leading-snug text-[#5B3210]">
                    <Info className="mt-0.5 h-3 w-3 shrink-0 text-[#8E571B]" />
                    <span>{t.rosterBar.minimumNote(fromLevel, maxUnlockedAniimos, remaining)}</span>
                  </p>
                );
              })()}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>
      )}

      {/* 4. Main Panel Frame (#142817 + #C9963B outer frame, #FAF0D6 -> #EED4A2 table, #E6C485 sticky thead — identical to Evolution Planning) */}
      <section
        aria-label={t.headerTitle}
        className={isDesktop ? 'min-h-0 flex-1 px-[0.95cqw] py-[0.4cqw]' : 'px-3 py-2.5'}
      >
        <div
          className={`hf-frame-forest flex flex-col overflow-hidden rounded-2xl border-2 p-2.5 ${
            isDesktop ? 'h-full' : ''
          }`}
        >
          {/* Dark Forest Panel Title Strip */}
          <div className="mb-2 flex shrink-0 items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <Cog className="h-4.5 w-4.5 shrink-0 text-[#F1C154]" />
              <h3 className="hf-hero-title-gold text-base font-black leading-none tracking-[0.04em] sm:text-[1.08rem]">
                {viewMode === 'optimized'
                  ? t.controls.modeOptimized
                  : t.controls.modeByVersion}{' '}
                — {t.table.machineCol}
              </h3>
            </div>
            <span className="rounded-xl border border-[#DFB357]/75 bg-[#122616] px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#FBF2DC]">
              {filteredAndSortedRows.length}
            </span>
          </div>

          {/* Inner Parchment Content: Clean Mobile Cards (!isDesktop) vs Desktop Table (isDesktop) */}
          {!isDesktop ? (
            <div
              ref={tableScrollRef}
              className="parchment-scroll hf-table-parchment space-y-2.5 overflow-y-auto rounded-xl border p-2.5 text-[#2F1708]"
            >
              {filteredAndSortedRows.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <div className="font-display-book text-lg font-bold text-[#351A09]">
                    {t.table.emptyTitle}
                  </div>
                  <p className="mt-1 font-serif-book text-xs text-[#6A3F1A]">
                    {t.table.emptySubtitle}
                  </p>
                </div>
              ) : (
                filteredAndSortedRows.map((row) => {
                  const isInactive = Boolean(row.isInactive);
                  const productName = isInactive
                    ? t.table.inactiveInPlanProduct
                    : getProductLabel(row.itemId);
                  const machineName = getFacilityLabel(row.facility);
                  const abilityName = getAbilityLabel(row.aniimoAbility);
                  const personalityName = getPersonalityLabel(row.personalityName);
                  const isHighlighted = highlightedRowKey === row.rowKey;

                  return (
                    <div
                      key={row.rowKey}
                      data-row-key={row.rowKey}
                      className={`rounded-2xl border p-3 transition-all duration-150 ${
                        isHighlighted
                          ? 'hf-row-highlight-pulse border-[#B7791F] bg-[#FCE39C] ring-2 ring-[#B7791F]'
                          : isInactive
                            ? 'border-[#B78846]/40 bg-[#EFE0BE]/70 opacity-90'
                            : 'border-[#B78846]/50 bg-[#FAF0D7]/90'
                      }`}
                    >
                      {/* Top row: Product + Profit/Note */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          {isInactive ? (
                            <MachineIllustrationIcon
                              facility={row.facility}
                              className="h-10 w-10 shrink-0 opacity-65 grayscale-[25%]"
                            />
                          ) : (
                            renderProductImage(row.itemId, productName, 'h-10 w-10')
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 font-serif-book text-sm font-bold leading-tight text-[#2B1406]">
                              <span className={`truncate ${isInactive ? 'italic text-[#6B421D]' : ''}`}>
                                {productName}
                              </span>
                              {!isInactive && row.isUnverified && (
                                <AlertTriangle
                                  className="h-3.5 w-3.5 shrink-0 text-[#B36014]"
                                  aria-label={t.tooltip.unverifiedNotice}
                                />
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#6B421D]">
                              <MachineIllustrationIcon
                                facility={row.facility}
                                className="h-4 w-4 shrink-0"
                              />
                              <span>{machineName}</span>
                              <span>
                                ({t.table.levelTagPrefix(row.machineVersion)}
                                {row.unitsActive > 1 ? ` · ×${row.unitsActive}` : ''})
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right tabular-nums">
                          {isInactive ? (
                            <span className="inline-block rounded-lg border border-[#A77632]/55 bg-[#E7D2A8] px-2 py-0.5 text-[10px] font-bold text-[#6B421D]">
                              {t.table.inactiveInPlanBadge}
                            </span>
                          ) : row.profitUntilGoal !== null ? (
                            <div className="font-serif-book text-sm font-bold text-[#1D4B22]">
                              {formatCoins(row.profitUntilGoal, language)}
                            </div>
                          ) : (
                            <span className="inline-block rounded-lg border border-[#C49640]/70 bg-[#F3DFB5] px-2 py-0.5 text-[10px] font-semibold text-[#5E3A19]">
                              {formatNonCoinNote(row)}
                            </span>
                          )}
                          <div className="mt-0.5 font-serif-book text-[11px] font-bold text-[#4A290E]">
                            {isInactive ? (
                              <span className="text-[#8A653A]">—</span>
                            ) : (
                              <>
                                {formatRate(row.unitsPerHour, language)}{' '}
                                <span className="text-[10px] font-medium text-[#6B421D]">/ h</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Materials */}
                      <div className="mt-2.5 border-t border-[#B78846]/25 pt-2">
                        {isInactive ? (
                          <span className="font-serif-book text-[11px] italic text-[#7B5228]">
                            {t.table.inactiveInPlanMaterials}
                          </span>
                        ) : row.materials.length === 0 ? (
                          <span className="font-serif-book text-[11px] italic text-[#6B421D]">
                            {t.table.noMaterialsDirect}
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {row.materials.map((mat, matIdx) => {
                              const matName = getProductLabel(mat.itemId);
                              const matImg = getItemImageUrl(mat.itemId);
                              return (
                                <button
                                  key={`${mat.itemId}-${matIdx}`}
                                  type="button"
                                  onClick={() => handleMaterialClick(mat.itemId)}
                                  title={t.clickMaterialHint(matName)}
                                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#B78846]/45 bg-[#F4E1B8]/80 px-2 py-1 text-[11.5px] font-semibold text-[#2F1708] active:scale-[0.97]"
                                >
                                  {matImg ? (
                                    <img
                                      src={matImg}
                                      alt={matName}
                                      referrerPolicy="no-referrer"
                                      className="h-5 w-5 shrink-0 object-contain"
                                    />
                                  ) : (
                                    <Package className="h-4 w-4 shrink-0 text-[#7B4D1E]" />
                                  )}
                                  <span className="font-mono text-[11px] font-bold text-[#5B3210]">
                                    {mat.quantity}×
                                  </span>
                                  <span className="font-serif-book underline decoration-[#8E571B]/50 decoration-dotted underline-offset-2">
                                    {matName}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Recommended Aniimo footer */}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#B78846]/25 pt-2 text-[11px]">
                        <div className="flex items-center gap-1.5">
                          {(() => {
                            const specificFam = isInactive
                              ? null
                              : resolveSpecificAniimoFamily(row.facility, row.itemId);
                            if (specificFam) {
                              const famNames = getAniimoFamilyLabels(specificFam, language);
                              return (
                                <>
                                  <AniimoFamilyPortrait
                                    iconUrl={specificFam.iconUrl}
                                    alt={famNames.short}
                                    title={`${famNames.full} · ${abilityName}`}
                                    size="sm"
                                  />
                                  <span
                                    title={`${famNames.full} · ${abilityName}`}
                                    className="font-serif-book font-semibold text-[#2B1406]"
                                  >
                                    {famNames.short}
                                  </span>
                                </>
                              );
                            }
                            return (
                              <>
                                <AbilityElementIcon
                                  ability={row.aniimoAbility}
                                  className="h-4 w-4 shrink-0"
                                />
                                <span className="font-serif-book font-semibold text-[#2B1406]">
                                  {abilityName}
                                </span>
                              </>
                            );
                          })()}
                          {!isInactive && (
                            <>
                              <span className="text-[#8E6539]">·</span>
                              <StarLevelIcon className="h-3.5 w-3.5 shrink-0" />
                              <span className="font-serif-book font-bold tabular-nums text-[#2B1406]">
                                {t.table.levelShort(row.aniimoRecommendedLevel)}
                              </span>
                              {row.aniimoRecommendedLevel > row.aniimoMinLevel && (
                                <span className="text-[10px] text-[#6B421D]">
                                  ({t.table.minLevelHint(row.aniimoMinLevel)})
                                </span>
                              )}
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {row.hasPersonalityBonus ? (
                            <>
                              <PersonalityBadgeTile
                                letter={row.personalityLetter}
                                applied={row.personalityApplied}
                                className="h-4 w-4 shrink-0 text-[9.5px]"
                              />
                              <span
                                className={`font-serif-book font-semibold ${
                                  row.personalityApplied
                                    ? 'text-[#2B1406]'
                                    : 'text-[#735A3D] line-through'
                                }`}
                              >
                                {personalityName}
                              </span>
                            </>
                          ) : (
                            <>
                              <PersonalityBadgeTile
                                letter={null}
                                applied={false}
                                className="h-4 w-4 shrink-0 text-[9.5px]"
                              />
                              <span className="italic text-[#6B421D]">
                                {t.table.noBonusShort}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div
              ref={tableScrollRef}
              className="parchment-scroll hf-table-parchment flex-1 overflow-auto rounded-xl border text-[#2F1708]"
            >
              <table className="w-full min-w-[880px] border-collapse text-left">
              <thead className="sticky top-0 z-20 border-b border-[#AA7B3B]/70 bg-[#E6C485] text-[#381B08] shadow-[0_1px_0_rgba(255,248,225,0.5)]">
                {/* Group Header Row */}
                <tr>
                  <th
                    rowSpan={2}
                    className="border-b border-r border-[#AA7B3B]/55 px-2.5 py-1.5 align-middle font-serif-book text-[11px] font-bold text-[#381B08]"
                  >
                    {t.table.productCol}
                  </th>
                  <th
                    rowSpan={2}
                    className="border-b border-r border-[#AA7B3B]/55 px-2.5 py-1.5 align-middle font-serif-book text-[11px] font-bold text-[#381B08]"
                  >
                    {t.table.materialsCol}
                  </th>
                  <th
                    rowSpan={2}
                    className="border-b border-r border-[#AA7B3B]/55 px-2.5 py-1.5 align-middle font-serif-book text-[11px] font-bold text-[#381B08]"
                  >
                    {t.table.machineCol}
                  </th>
                  <th
                    rowSpan={2}
                    className="w-[78px] max-w-[84px] border-b border-r border-[#AA7B3B]/55 px-1.5 py-1.5 text-right align-middle font-serif-book text-[10.5px] font-bold leading-[1.15] text-[#381B08]"
                  >
                    {t.table.productionPerHourCol}
                  </th>
                  <th
                    colSpan={3}
                    className="border-b border-r border-[#AA7B3B]/55 bg-[#DDBA76] px-2 py-1 text-center font-serif-book text-[10.5px] font-bold tracking-wide text-[#351806]"
                  >
                    {t.table.recommendedAniimoGroup}
                  </th>
                  <th
                    rowSpan={2}
                    className="border-b border-[#AA7B3B]/55 px-2.5 py-1.5 text-right align-middle font-serif-book text-[11px] font-bold text-[#381B08]"
                  >
                    {t.table.profitUntilCol(toLevel)}
                  </th>
                </tr>

                {/* Sub-header row under Aniimo Recomendado */}
                <tr className="bg-[#DFBD7A] text-[#381B08]">
                  <th className="border-b border-r border-[#AA7B3B]/55 px-2 py-1 text-left font-serif-book text-[10px] font-bold">
                    {t.table.aniimoTypeCol}
                  </th>
                  <th className="w-[92px] min-w-[88px] border-b border-r border-[#AA7B3B]/55 px-2.5 py-1 text-center font-serif-book text-[10px] font-bold">
                    {t.table.aniimoLevelCol}
                  </th>
                  <th className="border-b border-r border-[#AA7B3B]/55 px-2 py-1 text-left font-serif-book text-[10px] font-bold">
                    {t.table.aniimoPersonalityCol}
                  </th>
                </tr>
              </thead>

              <tbody className="text-[12px]">
                {filteredAndSortedRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-10 text-center">
                      <div className="font-display-book text-lg font-bold text-[#351A09]">
                        {t.table.emptyTitle}
                      </div>
                      <p className="mt-1 font-serif-book text-xs text-[#6A3F1A]">
                        {t.table.emptySubtitle}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredAndSortedRows.map((row) => {
                    const isInactive = Boolean(row.isInactive);
                    const productName = isInactive
                      ? t.table.inactiveInPlanProduct
                      : getProductLabel(row.itemId);
                    const machineName = getFacilityLabel(row.facility);
                    const abilityName = getAbilityLabel(row.aniimoAbility);
                    const personalityName = getPersonalityLabel(row.personalityName);
                    const isHighlighted = highlightedRowKey === row.rowKey;

                    return (
                      <tr
                        key={row.rowKey}
                        data-row-key={row.rowKey}
                        className={`group border-b border-[#B78846]/35 transition-all duration-150 last:border-b-0 ${
                          isHighlighted
                            ? 'hf-row-highlight-pulse bg-[#FCE39C] ring-2 ring-inset ring-[#B7791F]'
                            : isInactive
                              ? 'bg-[#EAE0C8]/55 opacity-90 hover:bg-[#E7D8B6]/70'
                              : 'odd:bg-[#F7E8C7]/60 even:bg-[#EED39E]/45 hover:bg-[#E4BD79]/55 hover:shadow-[inset_3px_0_0_#C9963B]'
                        }`}
                      >
                        {/* Col 1: Produto (frameless icon + name) */}
                        <td className="border-r border-[#B78846]/30 px-2.5 py-1.5">
                          <div className="flex items-center gap-2">
                            {isInactive ? (
                              <MachineIllustrationIcon
                                facility={row.facility}
                                className="h-9 w-9 shrink-0 opacity-65 grayscale-[25%]"
                              />
                            ) : (
                              renderProductImage(
                                row.itemId,
                                productName,
                                'h-9 w-9 transition-transform duration-150 group-hover:scale-110',
                              )
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1 font-serif-book text-[12px] font-bold leading-tight text-[#2B1406]">
                                <span className={`truncate ${isInactive ? 'italic text-[#6B421D]' : ''}`}>
                                  {productName}
                                </span>
                                {!isInactive && row.isUnverified && (
                                  <span
                                    title={t.tooltip.unverifiedNotice}
                                    className="inline-flex shrink-0 items-center"
                                  >
                                    <AlertTriangle
                                      className="h-3.5 w-3.5 text-[#B36014]"
                                      aria-label={t.tooltip.unverifiedNotice}
                                    />
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Col 2: Materiais Necessários */}
                        <td className="border-r border-[#B78846]/30 px-2.5 py-1.5">
                          {isInactive ? (
                            <span className="font-serif-book text-[11px] italic text-[#7B5228]">
                              {t.table.inactiveInPlanMaterials}
                            </span>
                          ) : row.materials.length === 0 ? (
                            <span className="font-serif-book text-[11px] italic text-[#6B421D]">
                              {t.table.noMaterialsDirect}
                            </span>
                          ) : (
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              {row.materials.map((mat, matIdx) => {
                                const matName = getProductLabel(mat.itemId);
                                const matImg = getItemImageUrl(mat.itemId);
                                return (
                                  <div
                                    key={`${mat.itemId}-${matIdx}`}
                                    className="inline-flex items-center gap-1"
                                  >
                                    {matIdx > 0 && (
                                      <span className="mr-0.5 text-[11.5px] font-bold text-[#7B4D1E]">
                                        +
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleMaterialClick(mat.itemId)}
                                      title={t.clickMaterialHint(matName)}
                                      className="group/mat inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-1.5 py-0.5 text-[11.5px] font-semibold text-[#2F1708] transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#DFB977]/65 hover:text-[#162C19] active:scale-[0.97] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#8E571B]"
                                    >
                                      {matImg ? (
                                        <img
                                          src={matImg}
                                          alt={matName}
                                          referrerPolicy="no-referrer"
                                          className="h-7 w-7 shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(45,22,6,0.28)] transition-transform duration-150 group-hover/mat:scale-110"
                                        />
                                      ) : (
                                        <Package className="h-6 w-6 shrink-0 text-[#7B4D1E] transition-transform duration-150 group-hover/mat:scale-110" />
                                      )}
                                      <span className="font-mono text-[11px] font-bold text-[#5B3210]">
                                        {mat.quantity}×
                                      </span>
                                      <span className="truncate font-serif-book underline decoration-[#8E571B]/50 decoration-dotted underline-offset-2">
                                        {matName}
                                      </span>
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </td>

                        {/* Col 3: Instalação (Level N) */}
                        <td className="border-r border-[#B78846]/30 px-2.5 py-1.5">
                          <div className="flex items-center gap-2">
                            <MachineIllustrationIcon
                              facility={row.facility}
                              className="h-9 w-9 shrink-0 drop-shadow-[0_1px_2px_rgba(40,20,5,0.25)] transition-transform duration-150 group-hover:scale-110"
                            />
                            <div className="min-w-0 leading-tight">
                              <div className="truncate font-serif-book text-[12px] font-bold text-[#2B1406]">
                                {machineName}
                              </div>
                              <div className="text-[10.5px] font-semibold text-[#6B421D]">
                                ({t.table.levelTagPrefix(row.machineVersion)})
                                {row.unitsActive > 1 ? ` · ×${row.unitsActive}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Col 4: Produção / Hora */}
                        <td className="w-[78px] max-w-[84px] whitespace-nowrap border-r border-[#B78846]/30 px-1.5 py-1.5 text-right font-serif-book text-[12px] font-bold tabular-nums text-[#2B1406]">
                          {isInactive ? (
                            <span className="text-[#8A653A]">—</span>
                          ) : (
                            <>
                              {formatRate(row.unitsPerHour, language)}{' '}
                              <span className="text-[10.5px] font-medium text-[#6B421D]">/ h</span>
                            </>
                          )}
                        </td>

                        {/* Col 5: Aniimo — Tipo */}
                        <td className="border-r border-[#B78846]/30 px-2 py-1.5">
                          {(() => {
                            const specificFam = isInactive
                              ? null
                              : resolveSpecificAniimoFamily(row.facility, row.itemId);
                            if (specificFam) {
                              const famNames = getAniimoFamilyLabels(specificFam, language);
                              return (
                                <div
                                  className="flex items-center gap-1.5"
                                  title={`${famNames.full} · ${abilityName}`}
                                >
                                  <AniimoFamilyPortrait
                                    iconUrl={specificFam.iconUrl}
                                    alt={famNames.short}
                                    title={`${famNames.full} · ${abilityName}`}
                                    size="sm"
                                  />
                                  <span className="truncate font-serif-book text-[11.5px] font-semibold text-[#2B1406]">
                                    {famNames.short}
                                  </span>
                                </div>
                              );
                            }
                            return (
                              <div className="flex items-center gap-1.5">
                                <AbilityElementIcon
                                  ability={row.aniimoAbility}
                                  className="h-5 w-5 shrink-0"
                                />
                                <span className="truncate font-serif-book text-[11.5px] font-semibold text-[#2B1406]">
                                  {abilityName}
                                </span>
                              </div>
                            );
                          })()}
                        </td>

                        {/* Col 6: Aniimo — Nível */}
                        <td className="w-[92px] min-w-[88px] whitespace-nowrap border-r border-[#B78846]/30 px-2.5 py-1.5 text-center">
                          {isInactive ? (
                            <span className="font-serif-book text-[12px] font-bold text-[#8A653A]">
                              —
                            </span>
                          ) : (
                            <>
                              <div className="inline-flex items-center justify-center gap-1">
                                <StarLevelIcon className="h-4 w-4 shrink-0" />
                                <span className="font-serif-book text-[12px] font-bold tabular-nums text-[#2B1406]">
                                  {t.table.levelShort(row.aniimoRecommendedLevel)}
                                </span>
                              </div>
                              {row.aniimoRecommendedLevel > row.aniimoMinLevel && (
                                <div className="whitespace-nowrap text-[9.5px] text-[#6B421D]">
                                  ({t.table.minLevelHint(row.aniimoMinLevel)})
                                </div>
                              )}
                            </>
                          )}
                        </td>

                        {/* Col 7: Aniimo — Personalidade */}
                        <td className="border-r border-[#B78846]/30 px-2 py-1.5">
                          {row.hasPersonalityBonus ? (
                            <div className="flex items-center gap-1.5">
                              <PersonalityBadgeTile
                                letter={row.personalityLetter}
                                applied={row.personalityApplied}
                                className="h-5 w-5 shrink-0 text-[11px]"
                              />
                              <span
                                className={`truncate font-serif-book text-[11.5px] font-semibold ${
                                  row.personalityApplied
                                    ? 'text-[#2B1406]'
                                    : 'text-[#735A3D] line-through'
                                }`}
                              >
                                {personalityName}
                              </span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <PersonalityBadgeTile
                                letter={null}
                                applied={false}
                                className="h-5 w-5 shrink-0 text-[11px]"
                              />
                              <span className="text-[11px] italic text-[#6B421D]">
                                {t.table.noBonusShort}
                              </span>
                            </div>
                          )}
                        </td>

                        {/* Col 8: Lucro até nível desejado */}
                        <td className="px-2.5 py-1.5 text-right tabular-nums">
                          {isInactive ? (
                            <span className="inline-block rounded-lg border border-[#A77632]/55 bg-[#E7D2A8] px-2 py-0.5 text-[10px] font-bold text-[#6B421D]">
                              {t.table.inactiveInPlanBadge}
                            </span>
                          ) : row.profitUntilGoal !== null ? (
                            <span className="font-serif-book text-[12.5px] font-bold text-[#2B1406]">
                              {formatCoins(row.profitUntilGoal, language)}
                            </span>
                          ) : (
                            <span className="rounded-lg border border-[#C49640]/70 bg-[#FAF0D7]/70 px-2 py-0.5 text-[10px] font-semibold text-[#5E3A19]">
                              {formatNonCoinNote(row)}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            </div>
          )}
        </div>
      </section>

      {/* 6. Machine Configuration Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {configModalOpen && (
              <motion.div
                key="machine-config-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="fixed inset-0 z-50 flex items-end justify-center bg-[#09120A]/75 p-0 backdrop-blur-[2px] md:items-center md:p-4"
                onClick={() => setConfigModalOpen(false)}
              >
                <motion.div
                  key="machine-config-dialog"
                  initial={{ opacity: 0, scale: 0.94, y: 14 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 10 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="hf-card-parchment flex max-h-[90svh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl rounded-b-none border-2 text-[#351A09] shadow-2xl md:max-h-[86vh] md:rounded-3xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="hf-frame-forest flex items-start justify-between gap-3 border-b border-[#C9963B]/75 px-4 py-3 text-[#FBF2DC] md:px-5 md:py-3.5">
                    <div>
                      <h3 className="hf-hero-title-gold text-xl font-black tracking-[0.04em] md:text-2xl">
                        {t.configModal.title}
                      </h3>
                      <p className="mt-0.5 font-serif-book text-xs text-[#DFD2AE]">
                        {t.configModal.subtitle}
                      </p>
                    </div>
                    <motion.button
                      type="button"
                      onClick={() => setConfigModalOpen(false)}
                      whileHover={{ scale: 1.08, rotate: 90 }}
                      whileTap={{ scale: 0.92 }}
                      transition={{ duration: 0.16 }}
                      className="flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl p-1.5 text-[#EAD7A6] hover:bg-[#233E26] md:min-h-0 md:min-w-0"
                      aria-label={t.configModal.closeBtn}
                    >
                      <X className="h-5 w-5" />
                    </motion.button>
                  </div>

              <div className="parchment-scroll hf-table-parchment flex-1 overflow-y-auto p-3.5">
                {/* Mobile Stacked Cards (< 768px) */}
                <div className="space-y-2.5 md:hidden">
                  {WORKER_MACHINES.map((f) => {
                    const maxVer = getMaxFacilityVersion(f.name);
                    const draft = draftOverrides[f.name] ?? { count: 0, level: 1 };
                    const hasP = hasPersonalityBonus(f.name) && Boolean(f.personality);
                    const pLetter = hasP && f.personality ? personalityLetter(f.personality) : null;
                    const pName =
                      hasP && f.personality
                        ? getPersonalityLabel(f.personality)
                        : t.table.noBonusShort;
                    const abName = getAbilityLabel(f.ability || 'Artisanship');
                    const unlockLevels = Object.values(f.unlocks || {});
                    const minUnlock = unlockLevels.length > 0 ? Math.min(...unlockLevels) : 1;

                    return (
                      <div
                        key={f.name}
                        className="rounded-2xl border border-[#B78846]/55 bg-[#FAF0D7]/85 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <MachineIllustrationIcon
                              facility={f.name}
                              className="h-8 w-8 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-serif-book font-bold text-[#2B1406]">
                                {getFacilityLabel(f.name)}
                              </div>
                              <div className="text-[10.5px] text-[#6B421D]">
                                Nv. {Math.max(1, minUnlock)}+
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setDraftOverrides((prev) => ({
                                  ...prev,
                                  [f.name]: {
                                    ...draft,
                                    count: Math.max(0, draft.count - 1),
                                  },
                                }))
                              }
                              className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-xl border border-[#9E6E2B]/70 bg-[#F3DFB5] text-[#5B3210] active:scale-90"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-[1.8rem] text-center font-mono text-sm font-bold tabular-nums text-[#2B1406]">
                              {draft.count}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setDraftOverrides((prev) => ({
                                  ...prev,
                                  [f.name]: {
                                    ...draft,
                                    count: Math.min(20, draft.count + 1),
                                  },
                                }))
                              }
                              className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-xl border border-[#9E6E2B]/70 bg-[#F3DFB5] text-[#5B3210] active:scale-90"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#B78846]/30 pt-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(() => {
                              const specificFamilies = getFacilitySpecificFamilies(f.name);
                              if (specificFamilies.length === 1) {
                                const fam = specificFamilies[0];
                                const famNames = getAniimoFamilyLabels(fam, language);
                                return (
                                  <>
                                    <AniimoFamilyPortrait
                                      iconUrl={fam.iconUrl}
                                      alt={famNames.short}
                                      title={famNames.full}
                                      size="xs"
                                    />
                                    <span className="font-medium text-[#2B1406]">
                                      {famNames.short}
                                    </span>
                                  </>
                                );
                              }
                              return (
                                <>
                                  <AbilityElementIcon
                                    ability={f.ability || 'Artisanship'}
                                    className="h-4 w-4 shrink-0"
                                  />
                                  <span className="font-medium text-[#2B1406]">{abName}</span>
                                  {specificFamilies.length > 1 && (
                                    <span className="inline-flex items-center -space-x-1">
                                      {specificFamilies.map((fam) => {
                                        const famNames = getAniimoFamilyLabels(fam, language);
                                        return (
                                          <AniimoFamilyPortrait
                                            key={fam.id}
                                            iconUrl={fam.iconUrl}
                                            alt={famNames.short}
                                            title={famNames.full}
                                            size="xs"
                                          />
                                        );
                                      })}
                                    </span>
                                  )}
                                </>
                              );
                            })()}
                            <span className="text-[#8E6539]">·</span>
                            <PersonalityBadgeTile
                              letter={pLetter}
                              applied={hasP}
                              className="h-4 w-4 text-[9.5px]"
                            />
                            <span className="text-[11px] text-[#573416]">{pName}</span>
                          </div>

                          {maxVer > 1 ? (
                            <div className="inline-flex flex-wrap items-center gap-0.5 rounded-xl border border-[#9E6E2B]/70 bg-[#F3DFB5] p-0.5">
                              {Array.from({ length: maxVer }, (_, i) => i + 1).map((ver) => (
                                <button
                                  key={ver}
                                  type="button"
                                  onClick={() =>
                                    setDraftOverrides((prev) => ({
                                      ...prev,
                                      [f.name]: { ...draft, level: ver },
                                    }))
                                  }
                                  className={`min-h-[34px] cursor-pointer rounded-lg px-2.5 py-1 font-serif-book text-[11px] font-bold ${
                                    draft.level === ver
                                      ? 'bg-[#162C19] text-[#FBF2DC]'
                                      : 'text-[#5B3210] hover:bg-[#E7C88B]'
                                  }`}
                                >
                                  Lv.{ver}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[11px] italic text-[#6B421D]">
                              {t.configModal.noVersionsNote}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (>= 768px) */}
                <table className="hidden w-full border-collapse text-left text-xs md:table">
                  <thead>
                    <tr className="border-b border-[#AA7B3B]/70 bg-[#E6C485] font-serif-book text-[11px] font-bold text-[#381B08]">
                      <th className="px-2 py-2">{t.configModal.machineCol}</th>
                      <th className="px-2 py-2 text-center">{t.configModal.countCol}</th>
                      <th className="px-2 py-2 text-center">{t.configModal.versionCol}</th>
                      <th className="px-2 py-2">{t.configModal.personalityNoteCol}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#B78846]/35">
                    {WORKER_MACHINES.map((f) => {
                      const maxVer = getMaxFacilityVersion(f.name);
                      const draft = draftOverrides[f.name] ?? { count: 0, level: 1 };
                      const hasP = hasPersonalityBonus(f.name) && Boolean(f.personality);
                      const pLetter = hasP && f.personality ? personalityLetter(f.personality) : null;
                      const pName =
                        hasP && f.personality
                          ? getPersonalityLabel(f.personality)
                          : t.table.noBonusShort;
                      const abName = getAbilityLabel(f.ability || 'Artisanship');

                      return (
                        <tr
                          key={f.name}
                          className="odd:bg-[#F7E8C7]/60 even:bg-[#EED39E]/45 hover:bg-[#E4BD79]/55"
                        >
                          <td className="px-2 py-1.5">
                            <div className="flex items-center gap-2">
                              <MachineIllustrationIcon
                                facility={f.name}
                                className="h-7 w-7 shrink-0"
                              />
                              <div>
                                <div className="font-serif-book font-bold text-[#2B1406]">
                                  {getFacilityLabel(f.name)}
                                </div>
                                <div className="text-[10px] text-[#6B421D]">
                                  {(() => {
                                    const unlockLevels = Object.values(f.unlocks || {});
                                    const minUnlock =
                                      unlockLevels.length > 0 ? Math.min(...unlockLevels) : 1;
                                    return `Nv. ${Math.max(1, minUnlock)}+`;
                                  })()}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-2 py-1.5">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftOverrides((prev) => ({
                                    ...prev,
                                    [f.name]: {
                                      ...draft,
                                      count: Math.max(0, draft.count - 1),
                                    },
                                  }))
                                }
                                className="cursor-pointer rounded-xl border border-[#9E6E2B]/70 bg-[#F3DFB5] p-1 text-[#5B3210] transition-all duration-150 hover:bg-[#E7C88B] active:scale-90"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="min-w-[1.8rem] text-center font-mono font-bold tabular-nums text-[#2B1406]">
                                {draft.count}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftOverrides((prev) => ({
                                    ...prev,
                                    [f.name]: {
                                      ...draft,
                                      count: Math.min(20, draft.count + 1),
                                    },
                                  }))
                                }
                                className="cursor-pointer rounded-xl border border-[#9E6E2B]/70 bg-[#F3DFB5] p-1 text-[#5B3210] transition-all duration-150 hover:bg-[#E7C88B] active:scale-90"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          </td>

                          <td className="px-2 py-1.5 text-center">
                            {maxVer > 1 ? (
                              <div className="inline-flex items-center gap-0.5 rounded-xl border border-[#9E6E2B]/70 bg-[#F3DFB5] p-0.5">
                                {Array.from({ length: maxVer }, (_, i) => i + 1).map((ver) => (
                                  <button
                                    key={ver}
                                    type="button"
                                    onClick={() =>
                                      setDraftOverrides((prev) => ({
                                        ...prev,
                                        [f.name]: { ...draft, level: ver },
                                      }))
                                    }
                                    className={`cursor-pointer rounded-lg px-2 py-0.5 font-serif-book text-[10.5px] font-bold ${
                                      draft.level === ver
                                        ? 'bg-[#162C19] text-[#FBF2DC]'
                                        : 'text-[#5B3210] hover:bg-[#E7C88B]'
                                    }`}
                                  >
                                    Lv.{ver}
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[11px] italic text-[#6B421D]">
                                {t.configModal.noVersionsNote}
                              </span>
                            )}
                          </td>

                          <td className="px-2 py-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              {(() => {
                                const specificFamilies = getFacilitySpecificFamilies(f.name);
                                if (specificFamilies.length === 1) {
                                  const fam = specificFamilies[0];
                                  const famNames = getAniimoFamilyLabels(fam, language);
                                  return (
                                    <>
                                      <AniimoFamilyPortrait
                                        iconUrl={fam.iconUrl}
                                        alt={famNames.short}
                                        title={famNames.full}
                                        size="xs"
                                      />
                                      <span className="font-medium text-[#2B1406]">
                                        {famNames.short}
                                      </span>
                                    </>
                                  );
                                }
                                return (
                                  <>
                                    <AbilityElementIcon
                                      ability={f.ability || 'Artisanship'}
                                      className="h-4 w-4 shrink-0"
                                    />
                                    <span className="font-medium text-[#2B1406]">{abName}</span>
                                    {specificFamilies.length > 1 && (
                                      <span className="inline-flex items-center -space-x-1">
                                        {specificFamilies.map((fam) => {
                                          const famNames = getAniimoFamilyLabels(fam, language);
                                          return (
                                            <AniimoFamilyPortrait
                                              key={fam.id}
                                              iconUrl={fam.iconUrl}
                                              alt={famNames.short}
                                              title={famNames.full}
                                              size="xs"
                                            />
                                          );
                                        })}
                                      </span>
                                    )}
                                  </>
                                );
                              })()}
                              <span className="text-[#8E6539]">·</span>
                              <PersonalityBadgeTile
                                letter={pLetter}
                                applied={hasP}
                                className="h-4 w-4 text-[9.5px]"
                              />
                              <span className="text-[11px] text-[#573416]">{pName}</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#9B6B2E] bg-[#EED09A] px-5 py-3">
                <button
                  type="button"
                  onClick={resetDraftToLevel}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#8B5D30]/70 bg-gradient-to-b from-[#F7E6C8] to-[#DFB97E] px-3.5 py-1.5 font-serif-book text-xs font-semibold text-[#3B1E0D] hover:brightness-95"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.configModal.resetLevelBtn}</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfigModalOpen(false)}
                    className="cursor-pointer rounded-xl border border-[#8B5D30]/70 bg-[#FAF0D7] px-3.5 py-1.5 font-serif-book text-xs font-semibold text-[#3B1E0D] hover:bg-[#F3DFB5]"
                  >
                    {t.configModal.closeBtn}
                  </button>
                  <button
                    type="button"
                    onClick={applyDraftOverrides}
                    className="hf-btn-sheen cursor-pointer rounded-xl border border-[#C99B42] bg-[#162C19] px-4 py-1.5 font-serif-book text-xs font-bold text-[#FBF2DC] shadow transition-all hover:brightness-115 active:scale-95"
                  >
                    {t.configModal.applyBtn}
                  </button>
                </div>
              </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}

      <AnimatePresence>
        {isSolving && (
          <PlannerCalculatingOverlay
            key="machine-calc-overlay"
            variant="parchment-overlay"
            language={language}
            progressRatio={
              solveProgress && solveProgress.total > 0
                ? solveProgress.idx / solveProgress.total
                : null
            }
          />
        )}
      </AnimatePresence>
    </div>
  );
}
