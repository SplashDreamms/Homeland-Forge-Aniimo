import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  Lock,
  Minus,
  Package,
  PackageCheck,
  Plus,
  RotateCcw,
  Search,
  Snowflake,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useDatabase } from '../../db/databaseStore';
import { EVOLUTION_ITEM_PT_NAMES } from '../../i18n/evolutionTranslations';
import { MACHINE_PLANNER_TRANSLATIONS } from '../../i18n/machinePlannerTranslations';
import { REVIEW_TRANSLATIONS } from '../../i18n/reviewTranslations';
import type { LanguageCode } from '../../i18n/translations';
import { adaptCatalogForOptimizer } from '../../optimizer/catalogAdapter';
import {
  ACTIVE_EVENT_CURRENCY_ICON_URL,
  ACTIVE_EVENT_CURRENCY_ID,
  ACTIVE_EVENT_ID,
  ACTIVE_EVENT_ITEM_ICONS,
  DEFAULT_EVENT_CYCLES_PER_DAY,
  DEFAULT_EVENT_GINGER_PLOTS,
  DEFAULT_EVENT_PINE_PLOTS,
  EVENT_CROP_YIELD_PER_PLOT,
  EVENT_MIN_HOME_LEVEL,
  MAX_EVENT_PLOTS_PER_CROP,
} from '../../optimizer/eventCatalog';
import { buildCustomSetupForLevel, type MachineOverrideMap } from '../../optimizer/machinePlanner';
import { baseItemName } from '../../optimizer/models';
import {
  DEFAULT_FORCED_ITEM_QUANTITY,
  EVENT_PREFS_EVENT,
  FORCED_ITEM_PREFS_EVENT,
  loadEventPrefs,
  loadForcedItemPrefs,
  saveEventPrefs,
  saveForcedItemPrefs,
  type EventPrefs,
  type ForcedItemPrefs,
} from '../../optimizer/plannerCache';
import type { JsProductionPlan } from '../../optimizer/preparedInput';
import { OrnateFleuronBracket, OrnatePageTitleBlock } from './OrnateTitle';
import { StarWishPlannerView } from './StarWishPlannerView';
import { HighlightText } from '../HighlightText';

const FORCED_ITEMS_HIGHLIGHT_TERMS = [
  '4 Frutas Sino de Gelo',
  '4 Frostbell Fruits',
  'rende 8',
  'yield 8',
  'reservados obrigatoriamente',
  'obligatorily reserved',
  'quantidade desejada',
  'target quantity',
] as const;

interface ForcedItemsViewProps {
  language: LanguageCode;
  isDesktop: boolean;
  currentLevel: number;
  desiredLevel?: number;
  isActive?: boolean;
  recalcNonce?: number;
  motorhomePlanSnapshot?: JsProductionPlan | null;
  machineOverrides: MachineOverrideMap;
  initialSubTab?: 'items' | 'star_wish';
}

interface ForcedItemOption {
  id: string;
  label: string;
  iconUrl: string | null;
  isEventItem: boolean;
}

interface ChristmasShowcaseItem {
  id: string;
  label: string;
  iconUrl: string | null;
  facilityName: string;
  facilityLabel: string;
  motorhomeRequired: number;
  sellPrice: number;
  unlocked: boolean;
  isCrop: boolean;
  usesIcePine: boolean;
  usesLittleGinger: boolean;
}

const FACILITY_ID_LOOKUP: Record<string, string> = {
  farmland: 'Farmland',
  woodland: 'Woodland',
  mine: 'Mine',
  well: 'Well',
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

function ItemSpriteThumb({
  src,
  alt,
  frameClass,
  iconClass,
  framed = true,
}: {
  src: string | null;
  alt?: string;
  frameClass: string;
  iconClass: string;
  framed?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${frameClass} flex shrink-0 items-center justify-center ${
          framed
            ? 'border border-[#9A6C38]/40 bg-[#F4E3BF]/85 text-[#75481C]'
            : 'text-[#75481C]'
        }`}
      >
        <Package className={iconClass} />
      </div>
    );
  }

  return (
    <div
      className={`${frameClass} flex shrink-0 items-center justify-center overflow-hidden ${
        framed
          ? 'border border-[#9A6C38]/38 bg-[#FBF4E2] shadow-[inset_0_1px_0_rgba(255,252,242,0.85)]'
          : ''
      }`}
    >
      <img
        src={src}
        alt={alt ?? ''}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-contain drop-shadow-[0_1px_2px_rgba(45,22,6,0.22)]"
      />
    </div>
  );
}

export function ForcedItemsView({
  language,
  isDesktop,
  currentLevel,
  desiredLevel = Math.min(25, currentLevel + 1),
  isActive = true,
  recalcNonce = 0,
  motorhomePlanSnapshot = null,
  machineOverrides,
  initialSubTab = 'items',
}: ForcedItemsViewProps) {
  const db = useDatabase();
  const t = REVIEW_TRANSLATIONS[language];
  const copy = t.forcedItemsPage;
  const machT = MACHINE_PLANNER_TRANSLATIONS[language];

  const [subTab, setSubTab] = useState<'items' | 'star_wish'>(initialSubTab);
  const [forcedPrefs, setForcedPrefs] = useState<ForcedItemPrefs>(() => loadForcedItemPrefs());
  const [eventPrefs, setEventPrefs] = useState<EventPrefs>(() => loadEventPrefs());
  const isEventUnlocked = currentLevel >= EVENT_MIN_HOME_LEVEL;
  const effectiveEventEnabled = isEventUnlocked && eventPrefs.enabled;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onForced = (ev: Event) => {
      const detail = (ev as CustomEvent<ForcedItemPrefs>).detail;
      setForcedPrefs(detail ?? loadForcedItemPrefs());
    };
    const onEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<EventPrefs>).detail;
      setEventPrefs(detail ?? loadEventPrefs());
    };
    window.addEventListener(FORCED_ITEM_PREFS_EVENT, onForced);
    window.addEventListener(EVENT_PREFS_EVENT, onEvent);
    return () => {
      window.removeEventListener(FORCED_ITEM_PREFS_EVENT, onForced);
      window.removeEventListener(EVENT_PREFS_EVENT, onEvent);
    };
  }, []);

  useEffect(() => {
    if (!pickerOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (pickerRef.current && !pickerRef.current.contains(target)) {
        setPickerOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [pickerOpen]);

  useEffect(() => {
    if (!pickerOpen) return;
    const id = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [pickerOpen]);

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

  const ptItemNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of db.items) {
      const pt = item.name?.['pt-BR']?.trim();
      if (pt) {
        map[item.id] = item.id === 'flower_bread' && pt === 'Pão Floral' ? 'Pão de Flor' : pt;
      }
    }
    return map;
  }, [db.items]);

  const setupAllLightning = useMemo(
    () =>
      buildCustomSetupForLevel(currentLevel, machineOverrides, false, {
        craftAniipods: true,
        craftGrowthFruits: true,
        aniipods: ['aniipod', 'aniipod_pro', 'aniipod_mega'],
        growthFruits: ['growth_bud', 'growth_flower', 'growth_fruit'],
      }),
    [currentLevel, machineOverrides],
  );

  const itemOptions = useMemo<ForcedItemOption[]>(() => {
    const pool = [...catalog.baseItems, ...catalog.seasonItems];
    const seasonIdSet = new Set(catalog.seasonItems.map((it) => baseItemName(it.name)));
    const byId = new Map<string, ForcedItemOption>();

    for (const item of pool) {
      if (item.name.startsWith('quick_') || item.name.endsWith('__uncovered')) continue;
      if (item.production_time <= 0) continue;
      const tiers = setupAllLightning.facilities[item.facility] ?? [];
      const hasFac = tiers.some(
        (tier) => (tier.count ?? 0) > 0 && (tier.level ?? 1) >= item.facility_level,
      );
      const hasMod =
        !item.module_requirement ||
        (setupAllLightning.modules[item.module_requirement[0]] ?? 0) >= item.module_requirement[1];
      if (!hasFac || !hasMod) continue;

      const id = baseItemName(item.name);
      const isSeasonItem = seasonIdSet.has(id);
      if (isSeasonItem && !isEventUnlocked) continue;
      if (!byId.has(id)) {
        const label =
          language === 'pt-BR'
            ? ptItemNames[id] ?? EVOLUTION_ITEM_PT_NAMES[id] ?? catalog.displayNames[id] ?? id
            : catalog.displayNames[id] ?? id;
        byId.set(id, {
          id,
          label,
          iconUrl: catalog.itemImageUrls[id] ?? null,
          isEventItem: isSeasonItem,
        });
      }
    }

    return [...byId.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [
    setupAllLightning,
    catalog.baseItems,
    catalog.seasonItems,
    catalog.displayNames,
    catalog.itemImageUrls,
    language,
    ptItemNames,
    isEventUnlocked,
  ]);

  const unlockedIdSet = useMemo(() => new Set(itemOptions.map((o) => o.id)), [itemOptions]);

  const christmasItems = useMemo<ChristmasShowcaseItem[]>(() => {
    const recipeByOutput = new Map<string, (typeof db.recipes)[number]>();
    for (const rec of db.recipes) {
      if (!recipeByOutput.has(rec.output_item_id)) {
        recipeByOutput.set(rec.output_item_id, rec);
      }
    }

    const collectDeps = (itemId: string, seen = new Set<string>()): Set<string> => {
      if (seen.has(itemId)) return seen;
      seen.add(itemId);
      const rec = recipeByOutput.get(itemId);
      if (rec) {
        for (const ing of rec.ingredients ?? []) {
          collectDeps(ing.item_id, seen);
        }
      }
      return seen;
    };

    const eventItems = db.items.filter(
      (item) => item.event_id === ACTIVE_EVENT_ID && item.id !== ACTIVE_EVENT_CURRENCY_ID,
    );

    return eventItems
      .map((item) => {
        const rec = recipeByOutput.get(item.id);
        const rawFacility =
          item.acquisition?.facility ??
          (rec?.facility_id ? FACILITY_ID_LOOKUP[rec.facility_id] ?? rec.facility_id : '') ??
          '';
        const facilityName = FACILITY_ID_LOOKUP[rawFacility] ?? rawFacility;
        const facilityLabel = machT.facilities[facilityName] ?? facilityName;
        const motorhomeRequired = Math.max(
          EVENT_MIN_HOME_LEVEL,
          item.motorhome_level_required ?? rec?.motorhome_level_required ?? EVENT_MIN_HOME_LEVEL,
        );
        const isCrop = item.id === 'ice_pine' || item.id === 'little_ginger';
        const deps = collectDeps(item.id);
        const label =
          language === 'pt-BR'
            ? ptItemNames[item.id] ?? item.name?.['pt-BR'] ?? item.name?.en ?? item.id
            : item.name?.en ?? catalog.displayNames[item.id] ?? item.id;
        return {
          id: item.id,
          label,
          iconUrl: item.image_url ?? catalog.itemImageUrls[item.id] ?? null,
          facilityName,
          facilityLabel,
          motorhomeRequired,
          sellPrice: item.sell_price ?? rec?.sell_value ?? 0,
          unlocked:
            isEventUnlocked && (unlockedIdSet.has(item.id) || currentLevel >= motorhomeRequired),
          isCrop,
          usesIcePine: isCrop ? item.id === 'ice_pine' : deps.has('ice_pine'),
          usesLittleGinger: isCrop ? item.id === 'little_ginger' : deps.has('little_ginger'),
        };
      })
      .sort((a, b) => {
        if (a.isCrop !== b.isCrop) return a.isCrop ? -1 : 1;
        if (a.motorhomeRequired !== b.motorhomeRequired) {
          return a.motorhomeRequired - b.motorhomeRequired;
        }
        return a.sellPrice - b.sellPrice;
      });
  }, [
    db.items,
    db.recipes,
    machT.facilities,
    language,
    ptItemNames,
    catalog.displayNames,
    catalog.itemImageUrls,
    unlockedIdSet,
    currentLevel,
    isEventUnlocked,
  ]);

  const optionById = useMemo(() => {
    const map = new Map<string, ForcedItemOption>();
    for (const opt of itemOptions) {
      map.set(opt.id, opt);
    }
    return map;
  }, [itemOptions]);

  const selectedIds = useMemo(
    () => new Set(forcedPrefs.items.map((entry) => entry.itemId)),
    [forcedPrefs.items],
  );

  const eventIdSet = useMemo(() => new Set(christmasItems.map((c) => c.id)), [christmasItems]);

  const filteredOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return itemOptions;
    return itemOptions.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.id.toLowerCase().includes(q),
    );
  }, [itemOptions, searchQuery]);

  const handleAddItem = (itemId: string) => {
    if (selectedIds.has(itemId)) return;
    if (eventIdSet.has(itemId)) {
      if (!isEventUnlocked) return;
      const meta = christmasItems.find((c) => c.id === itemId);
      const patch: Partial<EventPrefs> = { enabled: true };
      if (meta?.usesIcePine && eventPrefs.pinePlots === 0) patch.pinePlots = 1;
      if (meta?.usesLittleGinger && eventPrefs.gingerPlots === 0) patch.gingerPlots = 1;
      saveEventPrefs(patch);
    }
    saveForcedItemPrefs({
      items: [
        ...forcedPrefs.items,
        { itemId, quantity: DEFAULT_FORCED_ITEM_QUANTITY },
      ],
    });
  };

  const handleToggleChristmasItem = (item: ChristmasShowcaseItem) => {
    if (!item.unlocked) return;
    if (selectedIds.has(item.id)) {
      saveForcedItemPrefs({
        items: forcedPrefs.items.filter((entry) => entry.itemId !== item.id),
      });
      return;
    }
    const patch: Partial<EventPrefs> = { enabled: true };
    if (item.usesIcePine && eventPrefs.pinePlots === 0) patch.pinePlots = 1;
    if (item.usesLittleGinger && eventPrefs.gingerPlots === 0) patch.gingerPlots = 1;
    saveEventPrefs(patch);
    saveForcedItemPrefs({
      items: [
        ...forcedPrefs.items,
        { itemId: item.id, quantity: DEFAULT_FORCED_ITEM_QUANTITY },
      ],
    });
  };

  const handleUpdateQty = (itemId: string, nextQty: number) => {
    const clamped = Math.max(1, Math.round(nextQty || 1));
    saveForcedItemPrefs({
      items: forcedPrefs.items.map((entry) =>
        entry.itemId === itemId ? { ...entry, quantity: clamped } : entry,
      ),
    });
  };

  const handleRemoveItem = (itemId: string) => {
    saveForcedItemPrefs({
      items: forcedPrefs.items.filter((entry) => entry.itemId !== itemId),
    });
  };

  const handleClearAll = () => {
    saveForcedItemPrefs({ items: [] });
  };

  const handleUpdatePinePlots = (raw: number) => {
    const clamped = Number.isFinite(raw)
      ? Math.max(0, Math.min(MAX_EVENT_PLOTS_PER_CROP, Math.round(raw)))
      : DEFAULT_EVENT_PINE_PLOTS;
    saveEventPrefs({ pinePlots: clamped });
  };

  const handleUpdateGingerPlots = (raw: number) => {
    const clamped = Number.isFinite(raw)
      ? Math.max(0, Math.min(MAX_EVENT_PLOTS_PER_CROP, Math.round(raw)))
      : DEFAULT_EVENT_GINGER_PLOTS;
    saveEventPrefs({ gingerPlots: clamped });
  };

  const resolveSelectedMeta = (itemId: string): { label: string; iconUrl: string | null } => {
    const hit = optionById.get(itemId);
    if (hit) return { label: hit.label, iconUrl: hit.iconUrl };
    const xmas = christmasItems.find((c) => c.id === itemId);
    if (xmas) return { label: xmas.label, iconUrl: xmas.iconUrl };
    const label =
      language === 'pt-BR'
        ? ptItemNames[itemId] ?? EVOLUTION_ITEM_PT_NAMES[itemId] ?? catalog.displayNames[itemId] ?? itemId
        : catalog.displayNames[itemId] ?? itemId;
    return { label, iconUrl: catalog.itemImageUrls[itemId] ?? null };
  };

  const plotsAreModified =
    eventPrefs.pinePlots !== DEFAULT_EVENT_PINE_PLOTS ||
    eventPrefs.gingerPlots !== DEFAULT_EVENT_GINGER_PLOTS ||
    eventPrefs.cyclesPerDay !== DEFAULT_EVENT_CYCLES_PER_DAY;

  const eventCropControls = [
    {
      id: 'ice_pine',
      iconUrl: ACTIVE_EVENT_ITEM_ICONS.ice_pine,
      name: copy.pineNeedlesName,
      meta: copy.pineNeedlesMeta,
      value: eventPrefs.pinePlots,
      onChange: handleUpdatePinePlots,
    },
    {
      id: 'little_ginger',
      iconUrl: ACTIVE_EVENT_ITEM_ICONS.little_ginger,
      name: copy.babyGingerName,
      meta: copy.babyGingerMeta,
      value: eventPrefs.gingerPlots,
      onChange: handleUpdateGingerPlots,
    },
  ];

  return (
    <div
      className={
        isDesktop
          ? 'flex h-full flex-col overflow-hidden px-[1.65cqw] pt-[0.65cqw] pb-[0.95cqw]'
          : 'flex min-h-full flex-col px-3.5 py-4 pb-8'
      }
    >
      <OrnatePageTitleBlock
        icon={
          <PackageCheck
            className={
              isDesktop ? 'h-[1.7cqw] w-[1.7cqw] text-[#6B3E16]' : 'h-6 w-6 text-[#6B3E16]'
            }
          />
        }
        title={copy.title}
        subtitle={copy.subtitle}
        isDesktop={isDesktop}
        sizeVariant="medium"
      />

      {/* Centered Sub-Tab Switcher: Specific Items & Event Crops vs Star Wish Trees */}
      <div
        className={
          isDesktop
            ? 'mx-auto mt-[0.45cqw] flex shrink-0 justify-center'
            : 'mx-auto mt-3 flex w-full max-w-5xl justify-center'
        }
      >
        <div
          role="tablist"
          aria-label={copy.title}
          className={
            isDesktop
              ? 'hf-frame-forest inline-grid grid-cols-2 gap-[0.22cqw] rounded-[0.75cqw] border-[0.13cqw] p-[0.22cqw]'
              : 'hf-frame-forest grid w-full grid-cols-2 gap-1 rounded-2xl border-2 p-1.5 sm:w-auto'
          }
        >
          {(
            [
              {
                id: 'items' as const,
                label: copy.subTabItems,
                Icon: PackageCheck,
                badge: forcedPrefs.items.length > 0 ? forcedPrefs.items.length : null,
                locked: false,
              },
              {
                id: 'star_wish' as const,
                label: copy.subTabStarWish,
                Icon: Sparkles,
                badge: null,
                locked: !isEventUnlocked,
              },
            ]
          ).map(({ id, label, Icon, badge, locked }) => {
            const active = subTab === id;
            return (
              <motion.button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                whileHover={active ? undefined : { y: -0.5 }}
                whileTap={{ scale: 0.97 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => setSubTab(id)}
                className={`relative flex cursor-pointer items-center justify-center gap-1.5 font-display-book font-bold whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F5CF6B] ${
                  active
                    ? 'text-[#FFF6DE]'
                    : 'text-[#E5D4AA] hover:bg-[#1E3B23]/75 hover:text-[#FFF5D4]'
                } ${
                  isDesktop
                    ? 'rounded-[0.52cqw] px-[0.95cqw] py-[0.28cqw] text-[0.72cqw] tracking-[0.025em]'
                    : 'min-h-[40px] rounded-xl px-3 py-1.5 text-xs'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="event-items-subtab-pill"
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 border border-[#F1CA6C]/85 bg-gradient-to-b from-[#3E6A28] via-[#2A4D1B] to-[#1A3410] shadow-[inset_0_1px_0_rgba(255,244,198,0.32),0_1px_4px_rgba(0,0,0,0.4)] ${
                      isDesktop ? 'rounded-[0.52cqw]' : 'rounded-xl'
                    }`}
                  />
                )}
                <Icon
                  className={`relative z-10 shrink-0 ${
                    isDesktop ? 'h-[0.82cqw] w-[0.82cqw]' : 'h-3.5 w-3.5'
                  } ${active ? 'text-[#FFE48C]' : 'text-[#D9BD83]'}`}
                  aria-hidden="true"
                />
                <span className="relative z-10">{label}</span>
                {locked ? (
                  <Lock
                    className={`relative z-10 shrink-0 ${
                      isDesktop ? 'h-[0.7cqw] w-[0.7cqw]' : 'h-3 w-3'
                    } ${active ? 'text-[#FDE2E1]' : 'text-[#D8AE9B]'}`}
                    aria-hidden="true"
                  />
                ) : (
                  badge !== null && (
                    <span
                      className={`relative z-10 rounded border px-1.5 py-0.2 font-mono font-bold tabular-nums ${
                        isDesktop ? 'text-[0.6cqw]' : 'text-[10px]'
                      } ${
                        active
                          ? 'border-[#F1CA6C]/70 bg-[#14270D]/80 text-[#FFF5D4]'
                          : 'border-[#C9963B]/45 bg-[#0D1A0F]/80 text-[#DFD2AE]'
                      }`}
                    >
                      {badge}
                    </span>
                  )
                )}
              </motion.button>
            );
          })}
        </div>
      </div>

      {subTab === 'star_wish' ? (
        <div
          className={
            isDesktop
              ? 'mt-[0.42cqw] flex min-h-0 flex-1 flex-col overflow-hidden'
              : 'mt-3 flex flex-col gap-3'
          }
        >
          {(!isEventUnlocked || !eventPrefs.enabled) && (
            <div
              className={
                isDesktop
                  ? 'mx-auto mb-[0.35cqw] flex w-full max-w-[97%] shrink-0 items-center justify-between gap-2 rounded-[0.62cqw] border border-[#9E5B1E]/65 bg-gradient-to-r from-[#FFF6DF] via-[#FAE5B5] to-[#F4D898] px-[0.85cqw] py-[0.32cqw] text-[#4A2209] shadow-sm'
                  : 'mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 rounded-xl border border-[#9E5B1E]/65 bg-gradient-to-r from-[#FFF6DF] via-[#FAE5B5] to-[#F4D898] px-3.5 py-2 text-[#4A2209] shadow-sm'
              }
            >
              <div className="flex min-w-0 items-center gap-2">
                <Lock
                  className={isDesktop ? 'h-[0.85cqw] w-[0.85cqw] shrink-0 text-[#8F1F1D]' : 'h-4 w-4 shrink-0 text-[#8F1F1D]'}
                />
                <span
                  className={
                    isDesktop
                      ? 'font-serif-book text-[0.68cqw] font-semibold leading-snug'
                      : 'font-serif-book text-xs font-semibold leading-snug'
                  }
                >
                  {!isEventUnlocked
                    ? copy.starWishNeedLevelNote(EVENT_MIN_HOME_LEVEL)
                    : copy.starWishEventPausedNote}
                </span>
              </div>
              {isEventUnlocked && !eventPrefs.enabled && (
                <button
                  type="button"
                  onClick={() => saveEventPrefs({ enabled: true })}
                  className={`hf-btn-sheen shrink-0 cursor-pointer border border-[#234C22] bg-gradient-to-b from-[#2E622A] to-[#1B3E19] font-serif-book font-bold text-[#FFF6DC] transition-all hover:brightness-110 ${
                    isDesktop
                      ? 'rounded-[0.45cqw] px-[0.7cqw] py-[0.22cqw] text-[0.65cqw]'
                      : 'min-h-[36px] rounded-lg px-3 py-1 text-xs'
                  }`}
                >
                  {copy.enableEventNowBtn}
                </button>
              )}
            </div>
          )}

          <StarWishPlannerView
            language={language}
            isDesktop={isDesktop}
            currentLevel={currentLevel}
            desiredLevel={desiredLevel}
            isActive={isActive && subTab === 'star_wish'}
            recalcNonce={recalcNonce}
            motorhomePlanSnapshot={motorhomePlanSnapshot}
            embedded={true}
          />
        </div>
      ) : (
      /* Two-Page Book Spread framed with matching Forest Strips (.hf-frame-forest) */
      <div
        className={
          isDesktop
            ? 'mx-auto mt-[0.55cqw] grid min-h-0 w-full max-w-[97%] flex-1 grid-cols-12 items-stretch gap-[1.1cqw]'
            : 'mx-auto mt-3.5 grid w-full max-w-5xl grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch'
        }
      >
        {/* LEFT FOLIO (Wider): Christmas-Themed Forest Strip + Event Plots & Showcase */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
          className={
            isDesktop
              ? 'hf-frame-forest col-span-7 flex min-h-0 flex-col overflow-hidden rounded-[1.1cqw] border-[0.15cqw] p-[0.45cqw]'
              : 'hf-frame-forest flex flex-col overflow-hidden rounded-2xl border-2 p-2.5 lg:col-span-7'
          }
        >
          {/* Christmas Garland Forest + Crimson Header Strip */}
          <div
            className={
              isDesktop
                ? 'mb-[0.38cqw] flex shrink-0 items-center justify-between gap-[0.55cqw] rounded-[0.72cqw] border border-[#DFB357]/45 bg-gradient-to-r from-[#12331C] via-[#1B3A21] to-[#581617]/90 px-[0.7cqw] py-[0.38cqw]'
                : 'mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DFB357]/45 bg-gradient-to-r from-[#12331C] via-[#1B3A21] to-[#581617]/90 px-3 py-2'
            }
          >
            <div className="flex min-w-0 items-center gap-2">
              <ItemSpriteThumb
                src={ACTIVE_EVENT_CURRENCY_ICON_URL}
                alt={copy.eventSectionTitle}
                framed={false}
                frameClass={isDesktop ? 'h-[1.8cqw] w-[1.8cqw]' : 'h-7 w-7'}
                iconClass={isDesktop ? 'h-[1.05cqw] w-[1.05cqw]' : 'h-4 w-4'}
              />
              <Snowflake
                className={
                  isDesktop
                    ? 'h-[0.95cqw] w-[0.95cqw] shrink-0 text-[#FDE6B6]'
                    : 'h-4 w-4 shrink-0 text-[#FDE6B6]'
                }
              />
              <h2
                className={
                  isDesktop
                    ? 'hf-hero-title-gold truncate text-[1.05cqw] font-extrabold leading-none tracking-[0.03em]'
                    : 'hf-hero-title-gold truncate text-base font-extrabold tracking-wide sm:text-lg'
                }
              >
                {copy.eventSectionTitle}
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {!isEventUnlocked ? (
                <span
                  className={
                    isDesktop
                      ? 'inline-flex items-center gap-[0.28cqw] rounded-[0.42cqw] border border-[#FCA5A5]/55 bg-[#4C1313] px-[0.5cqw] py-[0.16cqw] font-serif-book text-[0.66cqw] font-bold whitespace-nowrap text-[#FDE2E1]'
                      : 'inline-flex items-center gap-1 rounded-md border border-[#FCA5A5]/55 bg-[#4C1313] px-2 py-0.5 font-serif-book text-[11px] font-bold whitespace-nowrap text-[#FDE2E1]'
                  }
                >
                  <Lock className={isDesktop ? 'h-[0.68cqw] w-[0.68cqw]' : 'h-3 w-3'} />
                  {copy.eventLockedBadge(EVENT_MIN_HOME_LEVEL)}
                </span>
              ) : (
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={effectiveEventEnabled ? 'active' : 'inactive'}
                    initial={{ opacity: 0, y: -3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 3 }}
                    transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                    className={
                      isDesktop
                        ? `font-serif-book text-[0.7cqw] font-bold whitespace-nowrap ${
                            effectiveEventEnabled ? 'text-[#A7F3D0]' : 'text-[#EAD7A6]'
                          }`
                        : `font-serif-book text-xs font-bold whitespace-nowrap ${
                            effectiveEventEnabled ? 'text-[#A7F3D0]' : 'text-[#EAD7A6]'
                          }`
                    }
                  >
                    {effectiveEventEnabled ? copy.eventActiveLabel : copy.eventInactiveLabel}
                  </motion.span>
                </AnimatePresence>
              )}
              <motion.button
                type="button"
                role="switch"
                disabled={!isEventUnlocked}
                aria-checked={effectiveEventEnabled}
                aria-label={copy.eventToggleLabel}
                whileTap={isEventUnlocked ? { scale: 0.94 } : undefined}
                transition={{ duration: 0.12 }}
                onClick={() => {
                  if (!isEventUnlocked) return;
                  saveEventPrefs({ enabled: !eventPrefs.enabled });
                }}
                className={`relative inline-flex shrink-0 items-center rounded-full border transition-colors duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isDesktop ? 'h-[1.45cqw] w-[2.68cqw]' : 'h-7 w-12'
                } ${
                  !isEventUnlocked
                    ? 'cursor-not-allowed border-[#DFB357]/35 bg-[#3A281A] opacity-55'
                    : effectiveEventEnabled
                      ? 'cursor-pointer border-[#F5CF6B] bg-[#9E241E] shadow-[inset_0_1px_2px_rgba(0,0,0,0.3)]'
                      : 'cursor-pointer border-[#C9963B]/70 bg-[#2A3F2B] shadow-[inset_0_1px_2px_rgba(0,0,0,0.28)]'
                }`}
              >
                <span
                  className={`inline-block rounded-full bg-[#FFF8E4] shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    isDesktop
                      ? `h-[1.04cqw] w-[1.04cqw] ${
                          effectiveEventEnabled ? 'translate-x-[1.34cqw]' : 'translate-x-[0.2cqw]'
                        }`
                      : `h-5 w-5 ${effectiveEventEnabled ? 'translate-x-[23px]' : 'translate-x-[3px]'}`
                  }`}
                />
              </motion.button>
            </div>
          </div>

          {/* Inner Parchment Sheet with Christmas Pine & Crimson Accents */}
          <div
            className={
              isDesktop
                ? 'hf-table-parchment flex min-h-0 flex-1 flex-col overflow-hidden rounded-[0.8cqw] border border-[#C49640] border-t-[0.22cqw] border-t-[#96221E] px-[1.15cqw] py-[0.85cqw] text-[#2F1A08]'
                : 'hf-table-parchment flex flex-1 flex-col rounded-xl border border-[#C49640] border-t-[3px] border-t-[#96221E] p-3.5 text-[#2F1A08]'
            }
          >
            <AnimatePresence initial={false}>
              {!isEventUnlocked && (
                <motion.div
                  key="event-locked-banner"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className={
                    isDesktop
                      ? 'mb-[0.55cqw] flex items-center gap-[0.4cqw] rounded-[0.48cqw] border border-[#A62924]/45 bg-[#FCE9E6] px-[0.65cqw] py-[0.35cqw] font-serif-book text-[0.68cqw] font-semibold text-[#7D1B18]'
                      : 'mb-2.5 flex items-center gap-2 rounded-lg border border-[#A62924]/45 bg-[#FCE9E6] px-3 py-2 font-serif-book text-xs font-semibold text-[#7D1B18]'
                  }
                >
                  <Lock className={isDesktop ? 'h-[0.8cqw] w-[0.8cqw] shrink-0' : 'h-4 w-4 shrink-0'} />
                  <span>{copy.eventLockedNote(EVENT_MIN_HOME_LEVEL)}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Event Crop Plots Planner: Plots per Batch ("por vez") & Harvests per Day ("por dia") */}
            <div
              className={`transition-opacity ${
                !isEventUnlocked
                  ? 'pointer-events-none opacity-55'
                  : effectiveEventEnabled
                    ? 'opacity-100'
                    : 'opacity-70'
              }`}
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <div
                  className={
                    isDesktop
                      ? 'flex items-center gap-[0.35cqw] font-display-book text-[0.72cqw] font-bold uppercase tracking-[0.05em] text-[#1D4B25]'
                      : 'flex items-center gap-1.5 font-display-book text-[11px] font-bold uppercase tracking-wider text-[#1D4B25]'
                  }
                >
                  <OrnateFleuronBracket
                    tone="bronze"
                    className={isDesktop ? 'h-[0.72cqw] w-[1.25cqw]' : 'h-3 w-5'}
                  />
                  <span>{copy.eventPlotsSectionTitle}</span>
                </div>

                <AnimatePresence initial={false}>
                  {plotsAreModified && (
                    <motion.button
                      key="restore-plots"
                      type="button"
                      disabled={!isEventUnlocked}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.95 }}
                      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                      onClick={() =>
                        saveEventPrefs({
                          pinePlots: DEFAULT_EVENT_PINE_PLOTS,
                          gingerPlots: DEFAULT_EVENT_GINGER_PLOTS,
                          cyclesPerDay: DEFAULT_EVENT_CYCLES_PER_DAY,
                        })
                      }
                      className={
                        isDesktop
                          ? 'inline-flex cursor-pointer items-center gap-[0.25cqw] rounded-[0.38cqw] border border-[#9E241E]/45 bg-[#FFF6EC] px-[0.5cqw] py-[0.18cqw] font-serif-book text-[0.66cqw] font-bold text-[#7A1E1B] transition-colors hover:bg-[#FCE5DE]'
                          : 'inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md border border-[#9E241E]/45 bg-[#FFF6EC] px-2 py-0.5 font-serif-book text-[11px] font-bold text-[#7A1E1B] transition-colors hover:bg-[#FCE5DE]'
                      }
                    >
                      <RotateCcw className={isDesktop ? 'h-[0.62cqw] w-[0.62cqw]' : 'h-3 w-3'} />
                      <span>{copy.restoreDefaultPlots}</span>
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>

            {/* Side-by-side Plot Steppers for Agulhas de Pinheiro & Gengibrezinho */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {eventCropControls.map((crop) => {
                const cropPerDay = crop.value * eventPrefs.cyclesPerDay;
                const cropYieldDay = cropPerDay * EVENT_CROP_YIELD_PER_PLOT;
                const canDecCrop = crop.value > 0;
                const canIncCrop = crop.value < MAX_EVENT_PLOTS_PER_CROP;
                return (
                  <div
                    key={crop.id}
                    className={
                      isDesktop
                        ? 'flex items-center justify-between gap-[0.55cqw] rounded-[0.55cqw] border border-[#9A6C38]/40 bg-[#FBF3E0]/75 px-[0.65cqw] py-[0.45cqw] transition-colors duration-150 hover:border-[#9A6C38]/65 hover:bg-[#FFF9EB]/95'
                        : 'flex items-center justify-between gap-2.5 rounded-lg border border-[#9A6C38]/40 bg-[#FBF3E0]/75 px-3 py-2 transition-colors duration-150 hover:border-[#9A6C38]/65 hover:bg-[#FFF9EB]/95'
                    }
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <ItemSpriteThumb
                        src={crop.iconUrl}
                        alt={crop.name}
                        frameClass={
                          isDesktop
                            ? 'h-[2.1cqw] w-[2.1cqw] rounded-[0.4cqw] p-[0.18cqw]'
                            : 'h-9 w-9 rounded-lg p-1'
                        }
                        iconClass={isDesktop ? 'h-[1cqw] w-[1cqw]' : 'h-4 w-4'}
                      />
                      <div className="min-w-0">
                        <div
                          className={
                            isDesktop
                              ? 'truncate font-serif-book text-[0.78cqw] font-bold text-[#2B1707]'
                              : 'truncate font-serif-book text-xs font-bold text-[#2B1707]'
                          }
                        >
                          {crop.name}
                        </div>
                        <div
                          className={
                            isDesktop
                              ? 'truncate font-serif-book text-[0.65cqw] font-medium text-[#613E1E]'
                              : 'truncate font-serif-book text-[11px] font-medium text-[#613E1E]'
                          }
                        >
                          {crop.meta}
                        </div>
                        <div
                          className={
                            isDesktop
                              ? 'truncate font-mono text-[0.64cqw] font-bold tabular-nums text-[#2D551A]'
                              : 'truncate font-mono text-[10.5px] font-bold tabular-nums text-[#2D551A]'
                          }
                        >
                          {copy.cropDailySummary(cropPerDay, cropYieldDay)}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-0.5">
                      <div className="flex items-center gap-1">
                        <motion.button
                          type="button"
                          onClick={() => crop.onChange(crop.value - 1)}
                          disabled={!canDecCrop}
                          aria-label="-1"
                          whileTap={canDecCrop ? { scale: 0.9 } : undefined}
                          transition={{ duration: 0.12 }}
                          className={
                            isDesktop
                              ? 'flex h-[1.6cqw] w-[1.6cqw] cursor-pointer items-center justify-center rounded-[0.36cqw] border border-[#9E6E30]/55 bg-[#FFF9EB] text-[#3A2009] transition-colors hover:bg-[#EFE0BC] disabled:cursor-not-allowed disabled:opacity-40'
                              : 'flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[#9E6E30]/55 bg-[#FFF9EB] text-[#3A2009] transition-colors hover:bg-[#EFE0BC] disabled:cursor-not-allowed disabled:opacity-40'
                          }
                        >
                          <Minus className={isDesktop ? 'h-[0.72cqw] w-[0.72cqw]' : 'h-3.5 w-3.5'} />
                        </motion.button>
                        <input
                          type="number"
                          min={0}
                          max={MAX_EVENT_PLOTS_PER_CROP}
                          value={crop.value}
                          onChange={(e) => crop.onChange(Number(e.target.value))}
                          className={
                            isDesktop
                              ? 'h-[1.6cqw] w-[2.75cqw] rounded-[0.36cqw] border border-[#9E6E30]/65 bg-[#FFFDF8] text-center font-mono text-[0.76cqw] font-bold tabular-nums text-[#2A1506] transition-colors focus:border-[#366B24] focus:outline-none'
                              : 'h-8 w-12 rounded-md border border-[#9E6E30]/65 bg-[#FFFDF8] text-center font-mono text-xs font-bold tabular-nums text-[#2A1506] transition-colors focus:border-[#366B24] focus:outline-none'
                          }
                        />
                        <motion.button
                          type="button"
                          onClick={() => crop.onChange(crop.value + 1)}
                          disabled={!canIncCrop}
                          aria-label="+1"
                          whileTap={canIncCrop ? { scale: 0.9 } : undefined}
                          transition={{ duration: 0.12 }}
                          className={
                            isDesktop
                              ? 'flex h-[1.6cqw] w-[1.6cqw] cursor-pointer items-center justify-center rounded-[0.36cqw] border border-[#9E6E30]/55 bg-[#FFF9EB] text-[#3A2009] transition-colors hover:bg-[#EFE0BC] disabled:cursor-not-allowed disabled:opacity-40'
                              : 'flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[#9E6E30]/55 bg-[#FFF9EB] text-[#3A2009] transition-colors hover:bg-[#EFE0BC] disabled:cursor-not-allowed disabled:opacity-40'
                          }
                        >
                          <Plus className={isDesktop ? 'h-[0.72cqw] w-[0.72cqw]' : 'h-3.5 w-3.5'} />
                        </motion.button>
                      </div>
                      <span
                        className={
                          isDesktop
                            ? 'font-serif-book text-[0.62cqw] font-semibold text-[#6E4924]'
                            : 'font-serif-book text-[10px] font-semibold text-[#6E4924]'
                        }
                      >
                        {copy.plotsPerBatchUnit}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

            <div
              aria-hidden="true"
              className={
                isDesktop
                  ? 'my-[0.55cqw] h-px bg-gradient-to-r from-[#1E4B27]/25 via-[#9E241E]/45 to-[#1E4B27]/25'
                  : 'my-3 h-px bg-gradient-to-r from-[#1E4B27]/25 via-[#9E241E]/45 to-[#1E4B27]/25'
              }
            />

            {/* Christmas Event Items Showcase (Interactive Picker Grid) */}
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                <div
                  className={
                    isDesktop
                      ? 'flex items-center gap-[0.38cqw] font-display-book text-[0.72cqw] font-bold uppercase tracking-[0.05em] text-[#8C1D1A]'
                      : 'flex items-center gap-1.5 font-display-book text-[11px] font-bold uppercase tracking-wider text-[#8C1D1A]'
                  }
                >
                  <Snowflake
                    className={
                      isDesktop ? 'h-[0.85cqw] w-[0.85cqw] text-[#9E241E]' : 'h-3.5 w-3.5 text-[#9E241E]'
                    }
                  />
                  <span>{copy.eventShowcaseTitle}</span>
                </div>
                <span
                  className={
                    isDesktop
                      ? 'font-serif-book text-[0.67cqw] font-medium text-[#6B421D]'
                      : 'font-serif-book text-[11px] font-medium text-[#6B421D]'
                  }
                >
                  {copy.eventShowcaseHint}
                </span>
              </div>

              <div
                className={
                  isDesktop
                    ? 'parchment-scroll min-h-0 flex-1 overflow-y-auto pr-[0.22cqw]'
                    : 'max-h-[420px] overflow-y-auto pr-1'
                }
              >
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {christmasItems.map((item) => {
                    const isSelected = selectedIds.has(item.id);
                    return (
                      <motion.button
                        key={item.id}
                        type="button"
                        disabled={!item.unlocked}
                        whileHover={item.unlocked ? { y: -1.5, scale: 1.01 } : undefined}
                        whileTap={item.unlocked ? { scale: 0.985 } : undefined}
                        transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                        onClick={() => handleToggleChristmasItem(item)}
                        className={`group flex items-center justify-between gap-2 text-left transition-colors duration-150 ${
                          isDesktop
                            ? 'rounded-[0.52cqw] border px-[0.6cqw] py-[0.42cqw]'
                            : 'min-h-[54px] rounded-lg border px-2.5 py-2'
                        } ${
                          !item.unlocked
                            ? 'cursor-not-allowed border-[#9A6C38]/25 bg-[#EDE0C4]/50 text-[#7E5D3B] opacity-65'
                            : isSelected
                              ? 'cursor-pointer border-[#255C2A] bg-[#DFEFD6] text-[#16381A] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]'
                              : 'cursor-pointer border-[#9E241E]/30 bg-[#FFF8EB]/90 text-[#2B1707] hover:border-[#2E6B34] hover:bg-[#FFFDF6]'
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <ItemSpriteThumb
                            src={item.iconUrl}
                            alt={item.label}
                            frameClass={
                              isDesktop
                                ? 'h-[2.05cqw] w-[2.05cqw] rounded-[0.38cqw] p-[0.16cqw]'
                                : 'h-9 w-9 rounded-md p-1'
                            }
                            iconClass={isDesktop ? 'h-[1cqw] w-[1cqw]' : 'h-4 w-4'}
                          />
                          <div className="min-w-0 flex-1">
                            <div
                              className={
                                isDesktop
                                  ? 'truncate font-serif-book text-[0.75cqw] font-bold leading-tight'
                                  : 'truncate font-serif-book text-xs font-bold leading-tight'
                              }
                            >
                              {item.label}
                            </div>
                            <div
                              className={
                                isDesktop
                                  ? 'mt-[0.12cqw] flex items-center gap-1.5 truncate font-serif-book text-[0.64cqw] font-medium text-[#634121]'
                                  : 'mt-0.5 flex items-center gap-1.5 truncate font-serif-book text-[10.5px] font-medium text-[#634121]'
                              }
                            >
                              <span className="truncate">{item.facilityLabel}</span>
                              {item.sellPrice > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono font-bold tabular-nums">
                                    {item.sellPrice.toLocaleString(
                                      language === 'pt-BR' ? 'pt-BR' : 'en-US',
                                    )}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {!item.unlocked ? (
                            <span
                              className={
                                isDesktop
                                  ? 'inline-flex items-center gap-1 font-mono text-[0.64cqw] font-bold tabular-nums text-[#8B2723]'
                                  : 'inline-flex items-center gap-1 font-mono text-[10.5px] font-bold tabular-nums text-[#8B2723]'
                              }
                            >
                              <Lock className={isDesktop ? 'h-[0.7cqw] w-[0.7cqw]' : 'h-3 w-3'} />
                              {copy.unlockAtRv(item.motorhomeRequired)}
                            </span>
                          ) : (
                            <AnimatePresence mode="wait" initial={false}>
                              {isSelected ? (
                                <motion.span
                                  key="sel"
                                  initial={{ opacity: 0, scale: 0.85 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 0.85 }}
                                  transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                                  className={
                                    isDesktop
                                      ? 'inline-flex items-center gap-[0.22cqw] font-serif-book text-[0.67cqw] font-extrabold text-[#1E4F17]'
                                      : 'inline-flex items-center gap-1 font-serif-book text-[11px] font-extrabold text-[#1E4F17]'
                                  }
                                >
                                  <Check className={isDesktop ? 'h-[0.8cqw] w-[0.8cqw]' : 'h-3.5 w-3.5'} />
                                  {copy.selectedInPlan}
                                </motion.span>
                              ) : (
                                <motion.span
                                  key="add"
                                  initial={{ opacity: 0, scale: 0.85 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 0.85 }}
                                  transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                                  className={
                                    isDesktop
                                      ? 'inline-flex items-center gap-[0.2cqw] font-serif-book text-[0.66cqw] font-bold text-[#8E241E] opacity-80 transition-opacity group-hover:text-[#1D5424] group-hover:opacity-100'
                                      : 'inline-flex items-center gap-1 font-serif-book text-[11px] font-bold text-[#8E241E]'
                                  }
                                >
                                  <Plus className={isDesktop ? 'h-[0.75cqw] w-[0.75cqw]' : 'h-3.5 w-3.5'} />
                                  {copy.clickToAdd}
                                </motion.span>
                              )}
                            </AnimatePresence>
                          )}
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* RIGHT FOLIO (Compact): Matching Forest Frame Strip + Included Specific Items Parchment */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className={
            isDesktop
              ? 'hf-frame-forest col-span-5 flex min-h-0 flex-col overflow-hidden rounded-[1.1cqw] border-[0.15cqw] p-[0.45cqw]'
              : 'hf-frame-forest flex flex-col overflow-hidden rounded-2xl border-2 p-2.5 lg:col-span-5'
          }
        >
          {/* Dark Forest Panel Title Strip matching Instalações & Evolução */}
          <div
            className={
              isDesktop
                ? 'mb-[0.38cqw] flex shrink-0 items-center justify-between gap-2 px-[0.25cqw]'
                : 'mb-2 flex shrink-0 items-center justify-between gap-2 px-1'
            }
          >
            <div className="flex min-w-0 items-center gap-2">
              <PackageCheck
                className={
                  isDesktop ? 'h-[1.05cqw] w-[1.05cqw] shrink-0 text-[#F1C154]' : 'h-4.5 w-4.5 shrink-0 text-[#F1C154]'
                }
              />
              <h2
                className={
                  isDesktop
                    ? 'hf-hero-title-gold truncate text-[1.05cqw] font-extrabold leading-none tracking-[0.03em]'
                    : 'hf-hero-title-gold truncate text-base font-extrabold tracking-wide sm:text-lg'
                }
              >
                {copy.itemsSectionTitle}
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <span
                className={
                  isDesktop
                    ? 'rounded-[0.42cqw] border border-[#DFB357]/75 bg-[#122616] px-[0.48cqw] py-[0.14cqw] font-mono text-[0.65cqw] font-bold tabular-nums whitespace-nowrap text-[#FBF2DC]'
                    : 'rounded-lg border border-[#DFB357]/75 bg-[#122616] px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums whitespace-nowrap text-[#FBF2DC]'
                }
              >
                {copy.activeCountTag(forcedPrefs.items.length)}
              </span>
              <AnimatePresence initial={false}>
                {forcedPrefs.items.length > 0 && (
                  <motion.button
                    key="clear-all-btn"
                    type="button"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    whileTap={{ scale: 0.94 }}
                    transition={{ duration: 0.14 }}
                    onClick={handleClearAll}
                    className={
                      isDesktop
                        ? 'cursor-pointer rounded-[0.42cqw] border border-[#E58A7E]/55 bg-[#461A16] px-[0.48cqw] py-[0.14cqw] font-serif-book text-[0.65cqw] font-bold whitespace-nowrap text-[#FCE2DC] transition-colors hover:bg-[#5E221D]'
                        : 'min-h-[30px] cursor-pointer rounded-lg border border-[#E58A7E]/55 bg-[#461A16] px-2 py-0.5 font-serif-book text-[11px] font-bold whitespace-nowrap text-[#FCE2DC] transition-colors hover:bg-[#5E221D]'
                    }
                  >
                    {copy.clearAllBtn}
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Inner Parchment Sheet */}
          <div
            className={
              isDesktop
                ? 'hf-table-parchment flex min-h-0 flex-1 flex-col rounded-[0.8cqw] border border-[#C49640] px-[1.15cqw] py-[0.85cqw] text-[#2F1A08]'
                : 'hf-table-parchment flex flex-1 flex-col rounded-xl border border-[#C49640] p-3.5 text-[#2F1A08]'
            }
          >
            <p
              className={
                isDesktop
                  ? 'mb-[0.6cqw] font-serif-book text-[0.69cqw] font-medium text-[#5B3818]'
                  : 'mb-2.5 font-serif-book text-xs font-medium text-[#5B3818]'
              }
            >
              <HighlightText
                text={copy.itemsSectionHint}
                terms={FORCED_ITEMS_HIGHLIGHT_TERMS}
                strongClassName="font-bold text-[#2B1406]"
              />
            </p>

          {/* Search & Add Picker */}
          <div ref={pickerRef} className="relative z-30">
            <button
              type="button"
              onClick={() => setPickerOpen((prev) => !prev)}
              aria-expanded={pickerOpen}
              className={
                isDesktop
                  ? 'flex w-full cursor-pointer items-center justify-between gap-[0.55cqw] rounded-[0.55cqw] border border-[#9A6C38]/65 bg-[#FCF5E4] px-[0.8cqw] py-[0.5cqw] text-left font-serif-book text-[0.78cqw] font-bold text-[#331A08] shadow-[inset_0_1px_0_rgba(255,253,245,0.9),0_1px_3px_rgba(68,36,8,0.1)] transition-colors hover:border-[#366B24] hover:bg-[#FFF9EB]'
                  : 'flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#9A6C38]/65 bg-[#FCF5E4] px-3 py-2.5 text-left font-serif-book text-xs font-bold text-[#331A08] shadow-sm transition-colors hover:border-[#366B24] hover:bg-[#FFF9EB]'
              }
            >
              <span className="flex items-center gap-2">
                <Plus
                  className={isDesktop ? 'h-[0.9cqw] w-[0.9cqw] text-[#2F611E]' : 'h-4 w-4 text-[#2F611E]'}
                />
                <span>{copy.addItemBtn}</span>
              </span>
              <ChevronDown
                className={`${
                  isDesktop ? 'h-[0.9cqw] w-[0.9cqw]' : 'h-4 w-4'
                } text-[#734A22] transition-transform ${pickerOpen ? 'rotate-180' : ''}`}
              />
            </button>

            <AnimatePresence>
              {pickerOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className={
                    isDesktop
                      ? 'absolute left-0 right-0 top-full z-40 mt-[0.35cqw] overflow-hidden rounded-[0.7cqw] border border-[#9E6E30] bg-[#FAF0D6] text-[#2F1A08] shadow-[0_14px_30px_rgba(32,16,4,0.34)]'
                      : 'absolute left-0 right-0 top-full z-40 mt-1.5 overflow-hidden rounded-xl border border-[#9E6E30] bg-[#FAF0D6] text-[#2F1A08] shadow-[0_14px_30px_rgba(32,16,4,0.34)]'
                  }
                >
                  <div
                    className={
                      isDesktop
                        ? 'flex items-center gap-[0.45cqw] border-b border-[#9A6C38]/30 bg-[#F2DFB6] px-[0.75cqw] py-[0.48cqw]'
                        : 'flex items-center gap-2 border-b border-[#9A6C38]/30 bg-[#F2DFB6] px-3 py-2'
                    }
                  >
                    <Search
                      className={isDesktop ? 'h-[0.85cqw] w-[0.85cqw] shrink-0 text-[#7A4E24]' : 'h-4 w-4 shrink-0 text-[#7A4E24]'}
                    />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={copy.searchPlaceholder}
                      className={
                        isDesktop
                          ? 'w-full bg-transparent font-serif-book text-[0.76cqw] text-[#2B1707] placeholder:text-[#7F5933] focus:outline-none'
                          : 'w-full bg-transparent font-serif-book text-xs text-[#2B1707] placeholder:text-[#7F5933] focus:outline-none'
                      }
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label={t.actions.close}
                        className="cursor-pointer rounded p-0.5 text-[#7A4E24] hover:bg-[#E7CC98] hover:text-[#2B1707]"
                      >
                        <X className={isDesktop ? 'h-[0.8cqw] w-[0.8cqw]' : 'h-3.5 w-3.5'} />
                      </button>
                    )}
                  </div>

                  <div
                    className={
                      isDesktop
                        ? 'parchment-scroll max-h-[15cqw] divide-y divide-[#9A6C38]/15 overflow-y-auto p-[0.28cqw]'
                        : 'parchment-scroll max-h-64 divide-y divide-[#9A6C38]/15 overflow-y-auto p-1'
                    }
                  >
                    {filteredOptions.length === 0 ? (
                      <div className="px-3 py-5 text-center font-serif-book text-xs text-[#734C27]">
                        —
                      </div>
                    ) : (
                      filteredOptions.map((opt) => {
                        const already = selectedIds.has(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={already}
                            onClick={() => {
                              handleAddItem(opt.id);
                              setPickerOpen(false);
                              setSearchQuery('');
                            }}
                            className={`flex w-full items-center justify-between gap-2 text-left transition-colors ${
                              isDesktop
                                ? 'rounded-[0.4cqw] px-[0.6cqw] py-[0.35cqw] text-[0.75cqw]'
                                : 'min-h-[40px] rounded-md px-2.5 py-2 text-xs'
                            } ${
                              already
                                ? 'cursor-default bg-[#EDE0C1]/70 text-[#695238]'
                                : 'cursor-pointer text-[#2C1707] hover:bg-[#EDD39F]'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <ItemSpriteThumb
                                src={opt.iconUrl}
                                framed={false}
                                frameClass={isDesktop ? 'h-[1.45cqw] w-[1.45cqw]' : 'h-6 w-6'}
                                iconClass={isDesktop ? 'h-[0.95cqw] w-[0.95cqw]' : 'h-4 w-4'}
                              />
                              <span className="truncate font-serif-book font-semibold">
                                {opt.label}
                              </span>
                            </span>
                            {already && (
                              <span
                                className={
                                  isDesktop
                                    ? 'inline-flex shrink-0 items-center gap-[0.2cqw] font-serif-book text-[0.65cqw] font-bold text-[#2F611E]'
                                    : 'inline-flex shrink-0 items-center gap-1 font-serif-book text-[11px] font-bold text-[#2F611E]'
                                }
                              >
                                <Check className={isDesktop ? 'h-[0.72cqw] w-[0.72cqw]' : 'h-3 w-3'} />
                                {copy.alreadyAddedBadge}
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Selected Specific Items Ledger */}
          <div
            className={
              isDesktop
                ? 'parchment-scroll mt-[0.7cqw] min-h-0 flex-1 overflow-y-auto pr-[0.2cqw]'
                : 'mt-3 flex-1'
            }
          >
            <AnimatePresence mode="wait" initial={false}>
              {forcedPrefs.items.length === 0 ? (
                <motion.div
                  key="empty-ledger"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className={
                    isDesktop
                      ? 'flex h-full min-h-[11cqw] flex-col items-center justify-center px-[1.2cqw] py-[1.2cqw] text-center'
                      : 'flex min-h-[180px] flex-col items-center justify-center px-4 py-7 text-center'
                  }
                >
                  <div
                    className={
                      isDesktop
                        ? 'mb-[0.6cqw] flex h-[3.1cqw] w-[3.1cqw] items-center justify-center rounded-full border border-[#9A6C38]/35 bg-[#FBF2DC]/80 text-[#7C4E22]'
                        : 'mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#9A6C38]/35 bg-[#FBF2DC]/80 text-[#7C4E22]'
                    }
                  >
                    <Package className={isDesktop ? 'h-[1.5cqw] w-[1.5cqw]' : 'h-6 w-6'} />
                  </div>
                  <p
                    className={
                      isDesktop
                        ? 'max-w-[21cqw] font-serif-book text-[0.75cqw] leading-relaxed text-[#5F3C1C]'
                        : 'max-w-xs font-serif-book text-xs leading-relaxed text-[#5F3C1C]'
                    }
                  >
                    {copy.emptyState}
                  </p>
                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.96 }}
                    transition={{ duration: 0.14 }}
                    onClick={() => setPickerOpen(true)}
                    className={
                      isDesktop
                        ? 'mt-[0.8cqw] inline-flex cursor-pointer items-center gap-[0.35cqw] rounded-[0.52cqw] border border-[#244428] bg-[#244428] px-[0.95cqw] py-[0.42cqw] font-serif-book text-[0.74cqw] font-bold text-[#F9EED2] whitespace-nowrap shadow-sm transition-colors hover:bg-[#1B351E]'
                        : 'mt-4 inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#244428] bg-[#244428] px-4 py-2 font-serif-book text-xs font-bold text-[#F9EED2] whitespace-nowrap shadow-sm transition-colors hover:bg-[#1B351E]'
                    }
                  >
                    <Plus className={isDesktop ? 'h-[0.82cqw] w-[0.82cqw]' : 'h-3.5 w-3.5'} />
                    <span>{copy.emptyCtaBtn}</span>
                  </motion.button>
                </motion.div>
              ) : (
                <motion.div
                  key="items-ledger"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.14 }}
                  className="divide-y divide-[#9A6C38]/25 border-t border-b border-[#9A6C38]/28"
                >
                  <AnimatePresence initial={false}>
                    {forcedPrefs.items.map((entry) => {
                      const meta = resolveSelectedMeta(entry.itemId);
                      return (
                        <motion.div
                          key={entry.itemId}
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 8 }}
                          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                          className={
                            isDesktop
                              ? 'flex items-center justify-between gap-[0.6cqw] px-[0.2cqw] py-[0.48cqw] transition-colors hover:bg-[#FBF2DB]/45'
                              : 'flex flex-wrap items-center justify-between gap-2 px-1 py-2.5 transition-colors hover:bg-[#FBF2DB]/45'
                          }
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <ItemSpriteThumb
                              src={meta.iconUrl}
                              alt={meta.label}
                              frameClass={
                                isDesktop
                                  ? 'h-[2.15cqw] w-[2.15cqw] rounded-[0.42cqw] p-[0.18cqw]'
                                  : 'h-9 w-9 rounded-lg p-1'
                              }
                              iconClass={isDesktop ? 'h-[1cqw] w-[1cqw]' : 'h-4 w-4'}
                            />
                            <span
                              className={
                                isDesktop
                                  ? 'truncate font-serif-book text-[0.79cqw] font-bold text-[#2B1707]'
                                  : 'truncate font-serif-book text-sm font-bold text-[#2B1707]'
                              }
                            >
                              {meta.label}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <span
                              className={
                                isDesktop
                                  ? 'mr-[0.15cqw] font-serif-book text-[0.67cqw] font-semibold text-[#664322]'
                                  : 'mr-1 font-serif-book text-[11px] font-semibold text-[#664322]'
                              }
                            >
                              {t.sidebarPlanner.forcedItemQtyLabel}
                            </span>
                            <motion.button
                              type="button"
                              onClick={() => handleUpdateQty(entry.itemId, entry.quantity - 1)}
                              disabled={entry.quantity <= 1}
                              aria-label="-"
                              whileTap={entry.quantity > 1 ? { scale: 0.9 } : undefined}
                              transition={{ duration: 0.12 }}
                              className={
                                isDesktop
                                  ? 'flex h-[1.65cqw] w-[1.65cqw] cursor-pointer items-center justify-center rounded-[0.35cqw] border border-[#9E6E30]/55 bg-[#FBF2DC] text-[#3A2009] transition-colors hover:bg-[#EFE0BC] disabled:cursor-not-allowed disabled:opacity-40'
                                  : 'flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[#9E6E30]/55 bg-[#FBF2DC] text-[#3A2009] transition-colors hover:bg-[#EFE0BC] disabled:cursor-not-allowed disabled:opacity-40'
                              }
                            >
                              <Minus className={isDesktop ? 'h-[0.72cqw] w-[0.72cqw]' : 'h-3.5 w-3.5'} />
                            </motion.button>
                            <input
                              type="number"
                              min={1}
                              value={entry.quantity}
                              onChange={(e) =>
                                handleUpdateQty(entry.itemId, Math.max(1, Number(e.target.value) || 1))
                              }
                              className={
                                isDesktop
                                  ? 'h-[1.65cqw] w-[3.4cqw] rounded-[0.35cqw] border border-[#9E6E30]/65 bg-[#FFFDF8] px-[0.25cqw] text-center font-mono text-[0.75cqw] font-bold tabular-nums text-[#2A1506] transition-colors focus:border-[#366B24] focus:outline-none'
                                  : 'h-8 w-14 rounded-md border border-[#9E6E30]/65 bg-[#FFFDF8] px-1.5 text-center font-mono text-xs font-bold tabular-nums text-[#2A1506] transition-colors focus:border-[#366B24] focus:outline-none'
                              }
                            />
                            <motion.button
                              type="button"
                              onClick={() => handleUpdateQty(entry.itemId, entry.quantity + 1)}
                              aria-label="+"
                              whileTap={{ scale: 0.9 }}
                              transition={{ duration: 0.12 }}
                              className={
                                isDesktop
                                  ? 'flex h-[1.65cqw] w-[1.65cqw] cursor-pointer items-center justify-center rounded-[0.35cqw] border border-[#9E6E30]/55 bg-[#FBF2DC] text-[#3A2009] transition-colors hover:bg-[#EFE0BC]'
                                  : 'flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[#9E6E30]/55 bg-[#FBF2DC] text-[#3A2009] transition-colors hover:bg-[#EFE0BC]'
                              }
                            >
                              <Plus className={isDesktop ? 'h-[0.72cqw] w-[0.72cqw]' : 'h-3.5 w-3.5'} />
                            </motion.button>
                            <motion.button
                              type="button"
                              onClick={() => handleRemoveItem(entry.itemId)}
                              title={copy.removeItemLabel}
                              aria-label={copy.removeItemLabel}
                              whileTap={{ scale: 0.9 }}
                              transition={{ duration: 0.12 }}
                              className={
                                isDesktop
                                  ? 'ml-[0.18cqw] flex h-[1.65cqw] w-[1.65cqw] cursor-pointer items-center justify-center rounded-[0.35cqw] border border-[#96422F]/40 bg-[#FBF0E6] text-[#8E2A17] transition-colors hover:bg-[#F5D6CB]'
                                  : 'ml-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[#96422F]/40 bg-[#FBF0E6] text-[#8E2A17] transition-colors hover:bg-[#F5D6CB]'
                              }
                            >
                              <Trash2 className={isDesktop ? 'h-[0.72cqw] w-[0.72cqw]' : 'h-3.5 w-3.5'} />
                            </motion.button>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          </div>
        </motion.section>
      </div>
      )}
    </div>
  );
}
