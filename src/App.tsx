import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CatalogWorkspace } from './components/catalog/CatalogWorkspace';
import { FeedbackNotice } from './components/FeedbackNotice';
import { LanguageSelector } from './components/LanguageSelector';
import { HomeCraftSelector } from './components/HomeCraftSelector';
import { HomeEventPlotsControl } from './components/HomeEventPlotsControl';
import { ParchmentSelect, type SelectOption } from './components/ParchmentSelect';
import { ParchmentToggle } from './components/ParchmentToggle';
import { PlannerReadinessModal } from './components/PlannerReadinessModal';
import { PlannerWorkspace } from './components/planner/PlannerWorkspace';
import type { ReviewSection } from './components/review/AuditDashboardView';
import { DatabaseReviewWorkspace } from './components/review/DatabaseReviewWorkspace';
import { PlannerCalculatingOverlay } from './components/review/PlannerCalculatingOverlay';
import { DatabaseProvider, useDatabase } from './db/databaseStore';
import {
  OBJECTIVE_IDS,
  TRANSLATIONS,
  type LanguageCode,
  type ObjectiveId,
} from './i18n/translations';
import { adaptCatalogForOptimizer } from './optimizer/catalogAdapter';
import {
  EVENT_PREFS_EVENT,
  FOOD_ENERGY_PREFS_EVENT,
  HOME_CRAFT_PREFS_EVENT,
  STAR_WISH_STATE_EVENT,
  getEventPlotLimits,
  getExcludedSpecialRecipeIds,
  getHomeCraftPrefsSignature,
  loadAppSession,
  loadEventPrefs,
  loadFoodEnergyPrefs,
  loadHomeCraftPrefs,
  loadPurchasedRecipes,
  loadSharedLevels,
  loadStarWishState,
  saveAppSession,
  saveEventPrefs,
  saveFoodEnergyPrefs,
  saveHomeCraftPrefs,
  saveStarWishState,
  type EventPrefs,
  type FoodEnergyPrefs,
  type HomeCraftPrefs,
  type SavedReviewSection,
  type StarWishPlannerState,
  type StarWishPriorityMode,
} from './optimizer/plannerCache';
import { selectBestFoodEnergyRecipe } from './optimizer/foodEnergyPlanner';
import { EVOLUTION_ITEM_PT_NAMES } from './i18n/evolutionTranslations';
import { MAX_HOME_LEVEL } from './optimizer/facilityConfig';
import { EVENT_MIN_HOME_LEVEL } from './optimizer/eventCatalog';
import { preSolveEvolutionAndMachines } from './optimizer/preSolvePlanners';
import { warmBatchSolverPool } from './optimizer/solverClient';
import {
  HOME_DESKTOP_BG_SRC,
  HOME_MOBILE_BG_FALLBACK_SRC,
  HOME_MOBILE_BG_SRC,
  PLANNER_BOOK_BG_SRC,
  ensureBackgroundDecoded,
  warmAllBackgroundArtworks,
  warmAssetUrlBatch,
} from './utils/backgroundAssets';

const LEVELS = Array.from({ length: MAX_HOME_LEVEL }, (_, index) => index + 1);

function HomelandForgeApp() {
  const db = useDatabase();
  const initialSessionRef = useRef<ReturnType<typeof loadAppSession> | undefined>(undefined);
  if (initialSessionRef.current === undefined) {
    initialSessionRef.current = loadAppSession();
  }
  const savedSession = initialSessionRef.current;
  const savedSharedLevels = useMemo(() => loadSharedLevels(), []);

  const [view, setView] = useState<'home' | 'database_review' | 'catalog' | 'planner'>(
    () => savedSession?.view ?? 'home',
  );
  const [catalogReturnView, setCatalogReturnView] = useState<'home' | 'database_review' | 'planner'>(
    () => savedSession?.view ?? 'home',
  );
  const [reviewInitialSection, setReviewInitialSection] = useState<ReviewSection>(
    () => savedSession?.reviewSection ?? 'evolution',
  );
  const [language, setLanguage] = useState<LanguageCode>(() => savedSession?.language ?? 'pt-BR');
  const [motorhomeLevel, setMotorhomeLevel] = useState<number>(
    () => savedSession?.motorhomeLevel ?? savedSharedLevels?.currentLevel ?? 1,
  );
  const [hasExplicitHomeLevel, setHasExplicitHomeLevel] = useState<boolean>(
    () => savedSession?.hasExplicitHomeLevel ?? Boolean(savedSharedLevels),
  );
  const [objective, setObjective] = useState<ObjectiveId>(
    () => savedSession?.objective ?? 'upgrade_motorhome',
  );
  const [eventPrefs, setEventPrefs] = useState<EventPrefs>(() => loadEventPrefs());
  const [starWishPriority, setStarWishPriority] = useState<StarWishPriorityMode>(
    () => loadStarWishState().priorityMode,
  );
  const isEventUnlocked = motorhomeLevel >= EVENT_MIN_HOME_LEVEL;
  const includeEventRecipes = eventPrefs.enabled && isEventUnlocked;
  const [homeCraftPrefs, setHomeCraftPrefs] = useState<HomeCraftPrefs>(() => loadHomeCraftPrefs());
  const [foodEnergyPrefs, setFoodEnergyPrefs] = useState<FoodEnergyPrefs>(() =>
    loadFoodEnergyPrefs(),
  );
  const [planPressed, setPlanPressed] = useState<boolean>(false);
  const [launchingPlan, setLaunchingPlan] = useState<boolean>(false);
  const [launchMilestoneIdx, setLaunchMilestoneIdx] = useState<number>(0);
  const [launchProgressRatio, setLaunchProgressRatio] = useState<number>(0.12);
  const [plannerModalOpen, setPlannerModalOpen] = useState<boolean>(false);
  const [mobileBgSrc, setMobileBgSrc] = useState<string>(HOME_MOBILE_BG_SRC);
  const launchTimersRef = useRef<number[]>([]);
  const launchRunIdRef = useRef<number>(0);
  const dbReadyWaitersRef = useRef<Array<() => void>>([]);

  function handleMobileBgError() {
    setMobileBgSrc((prev) =>
      prev === HOME_MOBILE_BG_FALLBACK_SRC ? prev : HOME_MOBILE_BG_FALLBACK_SRC,
    );
  }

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
  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;

  useEffect(() => {
    if (!db.loading && dbReadyWaitersRef.current.length > 0) {
      const waiters = dbReadyWaitersRef.current.splice(0);
      for (const resolve of waiters) resolve();
    }
  }, [db.loading]);

  useEffect(() => {
    if (db.loading) return;
    const urls: string[] = [];
    for (const item of db.items) {
      if (item.image_url) urls.push(item.image_url);
    }
    for (const fac of db.facilities) {
      if (fac.image_url) urls.push(fac.image_url);
    }
    for (const u of Object.values(catalog.itemImageUrls)) {
      if (u) urls.push(u);
    }
    warmAssetUrlBatch(urls, 16);
  }, [db.loading, db.items, db.facilities, catalog.itemImageUrls]);

  function clearLaunchTimers() {
    for (const id of launchTimersRef.current) {
      window.clearTimeout(id);
    }
    launchTimersRef.current = [];
  }

  useEffect(() => {
    warmAllBackgroundArtworks();
    const idleCb = (window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    }).requestIdleCallback;
    const cancelIdle = (window as Window & {
      cancelIdleCallback?: (id: number) => void;
    }).cancelIdleCallback;

    let idleId: number | null = null;
    let fallbackTimer: number | null = null;
    if (typeof idleCb === 'function') {
      idleId = idleCb(() => warmBatchSolverPool(2), { timeout: 600 });
    } else {
      fallbackTimer = window.setTimeout(() => warmBatchSolverPool(2), 180);
    }

    return () => {
      if (idleId !== null && typeof cancelIdle === 'function') {
        cancelIdle(idleId);
      }
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
      }
      launchRunIdRef.current++;
      clearLaunchTimers();
    };
  }, []);

  const t = TRANSLATIONS[language];

  function openCatalog(from: 'home' | 'database_review' | 'planner') {
    setCatalogReturnView(from);
    setReviewInitialSection('catalog');
    setView('database_review');
  }

  useEffect(() => {
    const persistedSection: SavedReviewSection =
      reviewInitialSection === 'star_wish'
        ? 'forced_items'
        : reviewInitialSection === 'evolution' ||
            reviewInitialSection === 'machines' ||
            reviewInitialSection === 'synergy_map' ||
            reviewInitialSection === 'forced_items' ||
            reviewInitialSection === 'catalog' ||
            reviewInitialSection === 'recipes'
          ? reviewInitialSection
          : 'evolution';
    saveAppSession({
      ...(view !== 'catalog' ? { view } : {}),
      reviewSection: persistedSection,
      motorhomeLevel,
      hasExplicitHomeLevel,
      objective,
      language,
    });
  }, [view, reviewInitialSection, motorhomeLevel, hasExplicitHomeLevel, objective, language]);

  const levelOptions = useMemo<SelectOption<number>[]>(
    () =>
      LEVELS.map((lvl) => ({
        value: lvl,
        label: `${t.levelPrefix} ${lvl}`,
      })),
    [t.levelPrefix],
  );

  const objectiveOptions = useMemo<SelectOption<ObjectiveId>[]>(
    () =>
      OBJECTIVE_IDS.map((id) => ({
        value: id,
        label: t.objectives[id],
      })),
    [t.objectives],
  );

  useEffect(() => {
    const onCraftPrefsChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<HomeCraftPrefs>).detail;
      setHomeCraftPrefs(detail ?? loadHomeCraftPrefs());
    };
    const onEventPrefsChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<EventPrefs>).detail;
      setEventPrefs(detail ?? loadEventPrefs());
    };
    const onFoodEnergyChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<FoodEnergyPrefs>).detail;
      setFoodEnergyPrefs(detail ?? loadFoodEnergyPrefs());
    };
    const onStarWishChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<StarWishPlannerState>).detail;
      setStarWishPriority(detail?.priorityMode ?? loadStarWishState().priorityMode);
    };
    window.addEventListener(HOME_CRAFT_PREFS_EVENT, onCraftPrefsChanged);
    window.addEventListener(EVENT_PREFS_EVENT, onEventPrefsChanged);
    window.addEventListener(FOOD_ENERGY_PREFS_EVENT, onFoodEnergyChanged);
    window.addEventListener(STAR_WISH_STATE_EVENT, onStarWishChanged);
    return () => {
      window.removeEventListener(HOME_CRAFT_PREFS_EVENT, onCraftPrefsChanged);
      window.removeEventListener(EVENT_PREFS_EVENT, onEventPrefsChanged);
      window.removeEventListener(FOOD_ENERGY_PREFS_EVENT, onFoodEnergyChanged);
      window.removeEventListener(STAR_WISH_STATE_EVENT, onStarWishChanged);
    };
  }, []);

  function handleHomeCraftChange(next: HomeCraftPrefs) {
    setHomeCraftPrefs(next);
    saveHomeCraftPrefs(next);
  }

  function handleEventToggleChange(next: boolean) {
    saveEventPrefs({ enabled: next });
    setEventPrefs(loadEventPrefs());
  }

  function handleEventPlotChange(field: 'pinePlots' | 'gingerPlots', value: number) {
    saveEventPrefs({ [field]: value });
    setEventPrefs(loadEventPrefs());
  }

  function handleStarWishPriorityChange(next: StarWishPriorityMode) {
    const saved = saveStarWishState({ priorityMode: next });
    setStarWishPriority(saved.priorityMode);
  }

  function handleFoodEnergyToggleChange(next: boolean) {
    saveFoodEnergyPrefs({ enabled: next });
    setFoodEnergyPrefs(loadFoodEnergyPrefs());
  }

  const foodEnergySelection = useMemo(() => {
    if (!foodEnergyPrefs.enabled || db.loading) return null;
    const purchased = loadPurchasedRecipes();
    return selectBestFoodEnergyRecipe({
      homeLevel: motorhomeLevel,
      seasonEnabled: includeEventRecipes,
      seasonPlotLimits: getEventPlotLimits(eventPrefs),
      excludedRecipes: getExcludedSpecialRecipeIds(purchased),
      catalog,
      dbItems: db.items,
      dbRecipes: db.recipes,
    });
  }, [
    foodEnergyPrefs.enabled,
    db.loading,
    db.items,
    db.recipes,
    motorhomeLevel,
    includeEventRecipes,
    eventPrefs,
    catalog,
  ]);

  const foodEnergyPreview = useMemo(() => {
    if (!foodEnergySelection) return null;
    const itemId = foodEnergySelection.itemId;
    const dbItem = db.items.find((i) => i.id === itemId);
    const itemName =
      language === 'pt-BR'
        ? dbItem?.name?.['pt-BR'] ??
          EVOLUTION_ITEM_PT_NAMES[itemId] ??
          catalog.displayNames[itemId] ??
          itemId
        : dbItem?.name?.en ?? catalog.displayNames[itemId] ?? itemId;
    return {
      itemName,
      perUnit: foodEnergySelection.foodEnergyPerUnit,
      total: foodEnergySelection.totalFoodEnergy,
      units: foodEnergySelection.units,
    };
  }, [foodEnergySelection, db.items, language, catalog.displayNames]);

  const homeCraftSignature = useMemo(
    () => getHomeCraftPrefsSignature(homeCraftPrefs),
    [homeCraftPrefs],
  );

  function handleLevelChange(level: number) {
    setHasExplicitHomeLevel(true);
    setMotorhomeLevel(level);
  }

  function waitForDatabaseReady(): Promise<void> {
    if (!db.loading) return Promise.resolve();
    return new Promise((resolve) => {
      dbReadyWaitersRef.current.push(resolve);
    });
  }

  async function handleGenerateClick() {
    if (launchingPlan) return;
    clearLaunchTimers();
    const runId = ++launchRunIdRef.current;
    setHasExplicitHomeLevel(true);
    setPlanPressed(true);
    setLaunchingPlan(true);
    setLaunchMilestoneIdx(0);
    setLaunchProgressRatio(0.14);

    const pressTimer = window.setTimeout(() => {
      setPlanPressed(false);
    }, 180);
    launchTimersRef.current.push(pressTimer);

    if (objective === 'upgrade_motorhome') {
      const startedAt = performance.now();
      try {
        await waitForDatabaseReady();
        if (launchRunIdRef.current !== runId) return;

        await Promise.all([
          preSolveEvolutionAndMachines({
            motorhomeLevel,
            catalog: catalogRef.current,
            dbItems: db.items,
            dbRecipes: db.recipes,
            dbFacilities: db.facilities,
            isCancelled: () => launchRunIdRef.current !== runId,
            onProgress: ({ milestoneIdx, ratio }) => {
              if (launchRunIdRef.current !== runId) return;
              setLaunchMilestoneIdx(milestoneIdx);
              setLaunchProgressRatio(ratio);
            },
          }),
          ensureBackgroundDecoded(PLANNER_BOOK_BG_SRC, 1200),
        ]);
      } catch {
        // Fallback smoothly: views will display or retry cleanly if needed
      }
      if (launchRunIdRef.current !== runId) return;

      const elapsed = performance.now() - startedAt;
      const remainingMinMs = Math.max(0, 120 - elapsed);
      if (remainingMinMs > 0) {
        await new Promise((resolve) => {
          const id = window.setTimeout(resolve, remainingMinMs);
          launchTimersRef.current.push(id);
        });
      }
      if (launchRunIdRef.current !== runId) return;

      setLaunchingPlan(false);
      setReviewInitialSection('evolution');
      setView('database_review');
      return;
    }

    const t1 = window.setTimeout(() => {
      setLaunchMilestoneIdx(2);
      setLaunchProgressRatio(0.92);
    }, 100);
    const t2 = window.setTimeout(() => {
      setLaunchingPlan(false);
      setView('planner');
    }, 220);

    launchTimersRef.current = [pressTimer, t1, t2];
  }

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait">
        {view === 'planner' ? (
          <motion.div
            key="view-planner"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="min-h-screen w-full"
          >
            <PlannerWorkspace
              key={`${motorhomeLevel}-${objective}-${includeEventRecipes}-${eventPrefs.pinePlots}-${eventPrefs.gingerPlots}-${homeCraftSignature}`}
              language={language}
              onChangeLanguage={setLanguage}
              onBackToHome={() => setView('home')}
              onOpenCatalog={() => openCatalog('planner')}
              onOpenDatabaseReview={(section) => {
                setReviewInitialSection(section ?? 'evolution');
                setView('database_review');
              }}
              onOpenEvolutionPlanning={(lvl) => {
                setMotorhomeLevel(lvl);
                setReviewInitialSection('evolution');
                setView('database_review');
              }}
              initialHomeLevel={motorhomeLevel}
              initialObjective={objective}
              initialIncludeEventRecipes={includeEventRecipes}
            />
          </motion.div>
        ) : view === 'catalog' ? (
          <motion.div
            key="view-catalog"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full"
          >
            <CatalogWorkspace
              language={language}
              onChangeLanguage={setLanguage}
              onBackToHome={() => setView(catalogReturnView)}
            />
          </motion.div>
        ) : view === 'database_review' ? (
          <motion.div
            key="view-review"
            initial={{ opacity: 0, scale: 0.99 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.992 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            className="w-full"
          >
            <DatabaseReviewWorkspace
              language={language}
              onChangeLanguage={setLanguage}
              onBackToHome={() => setView('home')}
              onOpenCatalog={() => openCatalog('database_review')}
              initialSection={reviewInitialSection}
              onActiveSectionChange={setReviewInitialSection}
              initialMotorhomeLevel={hasExplicitHomeLevel ? motorhomeLevel : undefined}
              onSyncMotorhomeLevel={setMotorhomeLevel}
            />
          </motion.div>
        ) : (
          <motion.main
            key="view-home"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="viewport-shell relative m-0 p-0 bg-[#120C07] flex flex-col items-center justify-start md:justify-center"
          >
            {/* Complementary Full-Viewport Backdrop Extracted from Artwork (Desktop/Ultrawide) */}
            <div aria-hidden="true" className="hidden md:block absolute inset-0 h-full w-full overflow-hidden pointer-events-none">
              <img
                src={HOME_DESKTOP_BG_SRC}
                alt=""
                draggable={false}
                loading="eager"
                decoding="sync"
                fetchPriority="high"
                className="absolute inset-0 h-full w-full object-cover scale-110 blur-2xl brightness-[0.5] saturate-110"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#171208]/45 via-transparent to-[#140D06]/55" />
            </div>

            {/* Desktop & Tablet Book Composition (>= 768px) */}
            <motion.section
              aria-label={t.title}
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
              className="book-stage relative z-10 hidden md:block select-none"
            >
              <img
                src={HOME_DESKTOP_BG_SRC}
                alt={t.artworkAlt}
                draggable={false}
                loading="eager"
                decoding="sync"
                fetchPriority="high"
                className="absolute inset-0 block h-full w-full pointer-events-none"
              />

              {/* Proportional UI Overlay Layer */}
              <div className="absolute inset-0">
                {/* Top-Right Language Selector */}
                <div className="absolute top-[3.1%] right-[2.3%]">
                  <LanguageSelector
                    value={language}
                    onChange={setLanguage}
                    ariaLabel={t.languageAriaLabel}
                  />
                </div>

                {/* Subtitle Positioned Below Illustrated Logo Flourish */}
                <motion.header
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute left-[31.5%] top-[19.1%] flex h-[4.8%] w-[37%] flex-col items-center justify-center text-center"
                >
                  <h1 className="sr-only">{t.title}</h1>
                  <p className="font-serif-book text-[clamp(12px,1.42cqw,23px)] font-bold tracking-[0.06em] text-[#422310] whitespace-nowrap">
                    {t.subtitle}
                  </p>
                </motion.header>

                {/* Left Parchment Column: Motorhome Level, Event Recipes & Optional Forced Item */}
                <motion.div
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.34, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute left-[35.6%] top-[27.8%] z-20 flex w-[18.6%] flex-col gap-[0.85cqw]"
                >
                  <div className="relative z-20">
                    <ParchmentSelect
                      label={t.motorhomeLevelTitle}
                      value={motorhomeLevel}
                      options={levelOptions}
                      onChange={handleLevelChange}
                      variant="overlay"
                      tabular
                    />
                  </div>

                  <div
                    aria-hidden="true"
                    className="h-px w-full bg-gradient-to-r from-transparent via-[#8C5B2C]/35 to-transparent"
                  />

                  <ParchmentToggle
                    label={t.eventRecipesTitle}
                    helperText={t.eventRecipesHelper}
                    checked={includeEventRecipes}
                    onChange={handleEventToggleChange}
                    disabled={!isEventUnlocked}
                    lockedNotice={t.eventLockedNotice}
                    activeNotice={t.eventNotice}
                    variant="overlay"
                  >
                    <HomeEventPlotsControl
                      language={language}
                      pinePlots={eventPrefs.pinePlots}
                      gingerPlots={eventPrefs.gingerPlots}
                      onChangePinePlots={(val) => handleEventPlotChange('pinePlots', val)}
                      onChangeGingerPlots={(val) => handleEventPlotChange('gingerPlots', val)}
                      starWishPriority={starWishPriority}
                      onChangeStarWishPriority={handleStarWishPriorityChange}
                      variant="overlay"
                    />
                  </ParchmentToggle>
                </motion.div>

                {/* Right Parchment Column: Objective & Optional Craft Choices */}
                <motion.div
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.34, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute left-[58.1%] top-[27.8%] flex w-[19%] flex-col gap-[0.85cqw]"
                >
                  <div className="relative z-30">
                    <ParchmentSelect
                      label={t.objectiveTitle}
                      value={objective}
                      options={objectiveOptions}
                      onChange={setObjective}
                      variant="overlay"
                    />
                  </div>

                  <div
                    aria-hidden="true"
                    className="h-px w-full bg-gradient-to-r from-transparent via-[#8C5B2C]/35 to-transparent"
                  />

                  <div className="relative z-10">
                    <HomeCraftSelector
                      language={language}
                      motorhomeLevel={motorhomeLevel}
                      value={homeCraftPrefs}
                      onChange={handleHomeCraftChange}
                      foodEnergyEnabled={foodEnergyPrefs.enabled}
                      onToggleFoodEnergy={handleFoodEnergyToggleChange}
                      foodEnergyPreview={foodEnergyPreview}
                      variant="overlay"
                    />
                  </div>
                </motion.div>

                {/* Bottom Green Ornate Plaque Button */}
                <motion.button
                  type="button"
                  onClick={handleGenerateClick}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ scale: 1.022, y: -1.5 }}
                  whileTap={{ scale: 0.974 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className={`hf-btn-sheen absolute left-[33.23%] top-[74.71%] flex h-[11.05%] w-[33.18%] cursor-pointer items-center justify-center rounded-[14px] px-[2cqw] transition-[filter,box-shadow] duration-200 hover:brightness-112 hover:drop-shadow-[0_0_16px_rgba(232,190,84,0.38)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E4C27A] ${
                    planPressed ? 'brightness-115' : ''
                  }`}
                >
                  <motion.span
                    animate={planPressed ? { scale: 0.97 } : { scale: 1 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="font-serif-book text-[clamp(13px,1.72cqw,29px)] font-bold uppercase tracking-[0.08em] text-[#F5E7C6] drop-shadow-[0_1px_2px_rgba(8,14,4,0.88)] whitespace-nowrap"
                  >
                    {t.generateButton}
                  </motion.span>
                </motion.button>
                {/* Bottom-Left Feedback / Bug Report Notice */}
                <div className="absolute bottom-[3.1%] left-[2.3%] z-20">
                  <FeedbackNotice language={language} variant="home-overlay" />
                </div>
              </div>
            </motion.section>

            {/* Narrow & Mobile Layout (< 768px): Portrait Book Artwork Framing Controls & Bottom Plaque Button */}
            <div className="relative flex min-h-screen min-h-svh w-full flex-col items-center overflow-x-hidden md:hidden">
              {/* Subtle Blurred Portrait Backdrop on Wider Small Screens */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                <img
                  src={mobileBgSrc}
                  alt=""
                  draggable={false}
                  loading="eager"
                  decoding="sync"
                  fetchPriority="high"
                  onError={handleMobileBgError}
                  className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl brightness-[0.42] saturate-110"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-[#140D06]/65 via-transparent to-[#120C07]/75" />
              </div>

              {/* Portrait Book Composition */}
              <section
                aria-label={t.title}
                className="mobile-book-stage relative z-10 w-full max-w-[460px] px-1.5 pt-3 pb-5 select-none"
              >
                {/* 1. Top Cap: Book Header, "HOMELAND FORGE", Windmill Illustration & Divider */}
                <div className="relative z-10 w-full">
                  <div className="relative aspect-[941/586] w-full overflow-hidden">
                    <img
                      src={mobileBgSrc}
                      alt={t.artworkAlt}
                      draggable={false}
                      loading="eager"
                      decoding="sync"
                      fetchPriority="high"
                      onError={handleMobileBgError}
                      className="pointer-events-none absolute top-0 left-0 block h-auto w-full max-w-none"
                    />
                  </div>

                  <header className="pointer-events-none absolute inset-x-[10%] top-[84.5%] bottom-[1%] flex flex-col items-center justify-center text-center">
                    <h1 className="sr-only">{t.title}</h1>
                    <p className="font-serif-book text-[clamp(12px,3.6cqw,16.5px)] font-bold tracking-[0.055em] text-[#422310]">
                      {t.subtitle}
                    </p>
                  </header>
                </div>

                {/* 2. Flexible Middle Parchment Body: Scales Seamlessly With Expanded Controls */}
                <div className="relative z-20 -mt-[1px] w-full px-[10.5%] pt-1.5 pb-1.5 text-[#351B0C]">
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                    <img
                      src={mobileBgSrc}
                      alt=""
                      draggable={false}
                      loading="eager"
                      decoding="sync"
                      fetchPriority="high"
                      onError={handleMobileBgError}
                      className="absolute left-0 top-[-74.1117%] h-[211.9289%] w-full max-w-none"
                    />
                  </div>

                  <div className="relative z-10 flex flex-col gap-4">
                    <div className="relative z-40">
                      <ParchmentSelect
                        label={t.motorhomeLevelTitle}
                        value={motorhomeLevel}
                        options={levelOptions}
                        onChange={handleLevelChange}
                        variant="mobile"
                        tabular
                      />
                    </div>

                    <div className="relative z-30">
                      <ParchmentSelect
                        label={t.objectiveTitle}
                        value={objective}
                        options={objectiveOptions}
                        onChange={setObjective}
                        variant="mobile"
                      />
                      <p className="mt-1.5 font-serif-book text-[12.5px] leading-snug text-[#55331B]">
                        {t.objectiveDescriptions[objective]}
                      </p>
                    </div>

                    <div className="relative z-20">
                      <ParchmentToggle
                        label={t.eventRecipesTitle}
                        helperText={t.eventRecipesHelper}
                        checked={includeEventRecipes}
                        onChange={handleEventToggleChange}
                        disabled={!isEventUnlocked}
                        lockedNotice={t.eventLockedNotice}
                        activeNotice={t.eventNotice}
                        variant="mobile"
                      >
                        <HomeEventPlotsControl
                          language={language}
                          pinePlots={eventPrefs.pinePlots}
                          gingerPlots={eventPrefs.gingerPlots}
                          onChangePinePlots={(val) => handleEventPlotChange('pinePlots', val)}
                          onChangeGingerPlots={(val) => handleEventPlotChange('gingerPlots', val)}
                          starWishPriority={starWishPriority}
                          onChangeStarWishPriority={handleStarWishPriorityChange}
                          variant="mobile"
                        />
                      </ParchmentToggle>
                    </div>

                    <div
                      aria-hidden="true"
                      className="h-px w-full bg-gradient-to-r from-transparent via-[#8C5B2C]/35 to-transparent"
                    />

                    <div className="relative z-10">
                      <HomeCraftSelector
                        language={language}
                        motorhomeLevel={motorhomeLevel}
                        value={homeCraftPrefs}
                        onChange={handleHomeCraftChange}
                        foodEnergyEnabled={foodEnergyPrefs.enabled}
                        onToggleFoodEnergy={handleFoodEnergyToggleChange}
                        foodEnergyPreview={foodEnergyPreview}
                        variant="mobile"
                      />
                    </div>

                    <div
                      aria-hidden="true"
                      className="h-px w-full bg-gradient-to-r from-transparent via-[#8C5B2C]/35 to-transparent"
                    />

                    {/* Feedback & Language Row Directly Above the Green Generate Plaque */}
                    <div className="relative z-30 flex items-center justify-between gap-2">
                      <FeedbackNotice language={language} variant="home-mobile" />
                      <LanguageSelector
                        value={language}
                        onChange={setLanguage}
                        ariaLabel={t.languageAriaLabel}
                        variant="parchment-compact"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Bottom Cap: Leaves, Book Bottom & Green Ornate Plaque CTA */}
                <div className="relative z-10 -mt-[1px] w-full">
                  <div aria-hidden="true" className="relative aspect-[941/301] w-full overflow-hidden">
                    <img
                      src={mobileBgSrc}
                      alt=""
                      draggable={false}
                      loading="eager"
                      decoding="sync"
                      fetchPriority="high"
                      onError={handleMobileBgError}
                      className="pointer-events-none absolute bottom-0 left-0 block h-auto w-full max-w-none"
                    />
                  </div>

                  <motion.button
                    type="button"
                    onClick={handleGenerateClick}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.974 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className={`hf-btn-sheen absolute left-[13.9%] top-[26.2%] flex h-[39.9%] w-[72.2%] cursor-pointer items-center justify-center rounded-[14px] px-[2.5cqw] transition-[filter,box-shadow] duration-200 hover:brightness-112 hover:drop-shadow-[0_0_16px_rgba(232,190,84,0.38)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E4C27A] ${
                      planPressed ? 'brightness-115' : ''
                    }`}
                  >
                    <motion.span
                      animate={planPressed ? { scale: 0.97 } : { scale: 1 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="font-serif-book text-[clamp(10.5px,3.4cqw,16.5px)] font-bold uppercase tracking-[0.055em] text-[#F5E7C6] drop-shadow-[0_1px_2px_rgba(8,14,4,0.88)] whitespace-nowrap"
                    >
                      {t.generateButton}
                    </motion.span>
                  </motion.button>
                </div>
              </section>
            </div>

            <PlannerReadinessModal
              open={plannerModalOpen}
              language={language}
              motorhomeLevel={motorhomeLevel}
              objective={objective}
              includeEventRecipes={includeEventRecipes}
              onClose={() => setPlannerModalOpen(false)}
              onOpenDatabaseReview={() => setView('database_review')}
              onOpenPlanner={() => setView('planner')}
            />
          </motion.main>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {launchingPlan && (
          <PlannerCalculatingOverlay
            key="launch-calc-overlay"
            variant="fullscreen"
            language={language}
            contextChips={[`${t.levelPrefix} ${motorhomeLevel}`, t.objectives[objective]]}
            progressRatio={launchProgressRatio}
            activeMilestoneIdx={launchMilestoneIdx}
          />
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <DatabaseProvider>
      <HomelandForgeApp />
    </DatabaseProvider>
  );
}

