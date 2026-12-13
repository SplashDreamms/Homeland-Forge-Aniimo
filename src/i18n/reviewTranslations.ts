import type { LanguageCode } from './translations';
import type { AuditStatus, FieldStatus } from '../db/types';

export interface ReviewTranslationBundle {
  backToHome: string;
  openDatabaseReview: string;
  databaseManager: string;
  databaseReview: string;
  nav: {
    dashboard: string;
    items: string;
    recipes: string;
    facilities: string;
    pending: string;
    evolution: string;
    profitRoute: string;
    machines: string;
    synergyMap: string;
    forcedItems: string;
    starWish: string;
  };
  forcedItemsPage: {
    title: string;
    subtitle: string;
    eventSectionTitle: string;
    eventToggleLabel: string;
    eventDatesHint: string;
    eventPlotsSectionTitle: string;
    plotsPerBatchUnit: string;
    cyclesPerDayLabel: string;
    cyclesPerDayHint: string;
    dailyTotalsSummary: (
      plotsPerBatch: number,
      plotsPerDay: number,
      yieldPerDay: number,
      frostbellPerDay: number,
    ) => string;
    cropDailySummary: (plotsPerDay: number, yieldPerDay: number) => string;
    restoreDefaultPlots: string;
    eventShowcaseTitle: string;
    eventShowcaseHint: string;
    cropCategoryTag: string;
    craftCategoryTag: string;
    unlockAtRv: (lvl: number) => string;
    selectedInPlan: string;
    clickToAdd: string;
    itemsSectionTitle: string;
    itemsSectionHint: string;
    searchPlaceholder: string;
    addItemBtn: string;
    emptyState: string;
    clearAllBtn: string;
    removeItemLabel: string;
    alreadyAddedBadge: string;
    activeCountTag: (count: number) => string;
    eventActiveLabel: string;
    eventInactiveLabel: string;
    pineNeedlesName: string;
    pineNeedlesMeta: string;
    babyGingerName: string;
    babyGingerMeta: string;
    emptyCtaBtn: string;
    eventHolidayRibbon: string;
    eventLockedBadge: (minLevel: number) => string;
    eventLockedNote: (minLevel: number) => string;
    subTabItems: string;
    subTabStarWish: string;
    starWishNeedLevelNote: (minLevel: number) => string;
    starWishEventPausedNote: string;
    enableEventNowBtn: string;
  };
  sidebarPlanner: {
    motorhomeLevel: string;
    currentShort: string;
    desiredShort: string;
    recalculateBtn: string;
    recalculatingBtn: string;
    languageLabel: string;
    purchasedRecipesTitle: string;
    purchasedReminderQuestion: (pending: number) => string;
    purchasedOwnedSummary: (owned: number, total: number) => string;
    purchasedClickHint: string;
    synergyLockedReason: string;
    synergyUnlockAtLevel: (level: number) => string;
    synergyLockedCurrentPlan: string;
    purchasedLockedReason: string;
    purchasedUnlockAtLevel: (level: number) => string;
    starWishLockedByLevel: (level: number) => string;
    starWishLockedByEvent: string;
    unlockLevelTag: (level: number) => string;
    forcedItemTitle: string;
    forcedItemToggleLabel: string;
    forcedItemPlaceholder: string;
    forcedItemSearchPlaceholder: string;
    forcedItemQtyLabel: string;
    forcedItemActiveTag: (name: string, quantity?: number) => string;
  };
  actions: {
    saveChanges: string;
    discard: string;
    markComplete: string;
    previous: string;
    nextPending: string;
    newItem: string;
    newRecipe: string;
    newFacility: string;
    newEvent: string;
    exportJson: string;
    importJson: string;
    resetBaseline: string;
    restoreVersion: string;
    fixReference: string;
    createMissingItem: string;
    close: string;
    cancel: string;
    createRecord: string;
  };
  statuses: Record<AuditStatus, string>;
  fieldStatuses: Record<FieldStatus, string>;
  dashboard: {
    title: string;
    subtitle: string;
    overallProgress: string;
    totalItems: string;
    totalRecipes: string;
    totalFacilities: string;
    verified: string;
    partiallyVerified: string;
    pending: string;
    incorrectInfo: string;
    missingRequired: string;
    sourceConflicts: string;
    createdInAudit: string;
    optimizerEligible: string;
    brokenRefs: string;
    sectionItems: string;
    sectionRecipes: string;
    sectionFacilities: string;
    sourcePreservationTitle: string;
    sourcePreservationBody: string;
    reviewPendingBtn: string;
    fixBrokenRefsBtn: string;
    viewPendingQueueBtn: string;
  };
  filters: {
    searchPlaceholder: string;
    all: string;
    onlyNeedsAttention: string;
    optimizerEligibleOnly: string;
    brokenRefsOnly: string;
    recentlyAddedOnly: string;
    gridView: string;
    tableView: string;
    sortByName: string;
    sortByCategory: string;
    sortByStatus: string;
    sortByDate: string;
    allCategories: string;
    allAvailability: string;
    permanent: string;
    eventLimited: string;
  };
  plannerModal: {
    title: string;
    subtitle: string;
    selectedLevel: string;
    selectedObjective: string;
    optionalItemLabel: string;
    eventRecipes: string;
    enabled: string;
    lockedBelow10: string;
    disabled: string;
    optimizerReadiness: string;
    eligibleCountLabel: string;
    pendingCountLabel: string;
    safetyNotice: string;
    openReview: string;
  };
  common: {
    nullUnknown: string;
    unassigned: string;
    saving: string;
    saved: string;
    offlineCache: string;
    historyTab: string;
    detailsTab: string;
    eventsSubtab: string;
    pendingSubtab: string;
    changelogSubtab: string;
    noResults: string;
    resetFilters: string;
    confirmReset: string;
  };
  detailSheet: {
    tabs: {
      general: string;
      production: string;
      relationships: string;
      verification: string;
      history: string;
    };
    sections: {
      identification: string;
      economy: string;
      availability: string;
      production: string;
      relationships: string;
      verification: string;
      history: string;
    };
    fields: {
      nameEn: string;
      namePt: string;
      nameEs: string;
      descEn: string;
      descPt: string;
      descEs: string;
      category: string;
      subcategory: string;
      description: string;
      purchasePrice: string;
      sellPrice: string;
      currency: string;
      availabilityType: string;
      linkedEvent: string;
      motorhomeLevel: string;
      unlockRequirement: string;
      originType: string;
      sourceLink: string;
      auditStatus: string;
      auditNotes: string;
      conflictNotes: string;
      imageUrl: string;
    };
    states: {
      notInformed: string;
      awaitingConfirmation: string;
      notApplicable: string;
      noImage: string;
      unsavedChanges: string;
      savedNotice: string;
      favoriteOn: string;
      favoriteOff: string;
      baselineV1: string;
      createdInAudit: string;
    };
    actions: {
      changeImage: string;
      uploadImage: string;
      clearImage: string;
      previousItem: string;
      saveChanges: string;
      discardChanges: string;
      nextItem: string;
      editField: string;
      doneEditing: string;
      markVerified: string;
    };
    production: {
      producedByTitle: string;
      usedInTitle: string;
      eventCropTitle: string;
      noRecipesProduced: string;
      noRecipesUsed: string;
      outputQty: string;
      facility: string;
      ability: string;
      workloadOrTime: string;
      optimizerEligible: string;
      optimizerGated: string;
      seedCost: string;
      yieldPerSeed: string;
      growthTime: string;
    };
    relationships: {
      producedBy: string;
      usedAsIngredient: string;
      relatedFacilities: string;
      linkedEvent: string;
      noneRegistered: string;
      openRecord: string;
      rvUnlock: string;
    };
    itemSheet: {
      banners: {
        description: string;
        acquisitionProduction: string;
        usedInRecipes: string;
        economyProperties: string;
      };
      header: {
        translationsBtn: string;
        translationsTitle: string;
        eventBadge: string;
        addEventBadge: string;
        isEventItem: string;
        linkedEventLabel: string;
        noEventSelected: string;
      };
      descriptionSection: {
        translationsBtn: string;
        translationsTitle: string;
        englishFallbackHint: string;
      };
      natures: {
        raw: string;
        intermediate: string;
        final: string;
      };
      rarities: {
        common: string;
        uncommon: string;
        rare: string;
        epic: string;
        legendary: string;
        event: string;
      };
      acquisition: {
        mode: string;
        facility: string;
        ingredients: string;
        addIngredient: string;
        craftTime: string;
        yieldPerCycle: string;
        facilityLevel: string;
        aniimoAbility: string;
        specialReqs: string;
        additionalReqs: string;
        noIngredients: string;
        units: string;
        minutesShort: string;
        secondsShort: string;
        modes: {
          cultivo: string;
          coleta: string;
          fabricacao: string;
          loja: string;
          recompensa: string;
          evento: string;
          outra: string;
        };
      };
      usedIn: {
        resultingProduct: string;
        facility: string;
        qtyUsed: string;
        emptyMessage: string;
        unlinkedRef: string;
        addRecipeLink: string;
        selectRecipe: string;
        removeLink: string;
      };
      economyProps: {
        buyPrice: string;
        sellPrice: string;
        shopSource: string;
        comfort: string;
        load: string;
        placementLimit: string;
        foodEnergy: string;
        effects: string;
        noProperties: string;
        purchasable: string;
        notPurchasable: string;
      };
      validation: {
        emptyName: string;
        negativeNumber: string;
      };
    };
  };
}

export const REVIEW_TRANSLATIONS: Record<LanguageCode, ReviewTranslationBundle> = {
  en: {
    backToHome: 'Back to Home',
    openDatabaseReview: 'Catalog',
    databaseManager: 'Database Manager',
    databaseReview: 'Database Review',
    nav: {
      dashboard: 'Audit Dashboard',
      items: 'Items Catalog',
      recipes: 'Recipes Catalog',
      facilities: 'Facilities Catalog',
      pending: 'Pending & Events',
      evolution: 'Evolution Route',
      profitRoute: 'Profit Route',
      machines: 'Production Hub',
      synergyMap: 'Climate Map',
      forcedItems: 'Goals & Events',
      starWish: 'Star Wish',
    },
    forcedItemsPage: {
      title: 'GOALS & EVENTS',
      subtitle:
        'Pick specific items to craft and configure Starfrost Ode event plots and Star Wish voting goals.',
      eventSectionTitle: 'Starfrost Ode (Christmas Event)',
      eventToggleLabel: 'Include event crops & items in calculations',
      eventDatesHint:
        'Dec 10, 2026 – Jan 20, 2027 · 4 Frostbell Fruits per seed (yield 8) · plots obligatorily reserved',
      eventPlotsSectionTitle: 'Event Crop Plots (per batch & per day)',
      plotsPerBatchUnit: 'plots / batch',
      cyclesPerDayLabel: 'Harvests / batches per day',
      cyclesPerDayHint: '40 min cycle',
      dailyTotalsSummary: (plotsPerBatch, plotsPerDay, yieldPerDay, frostbellPerDay) =>
        `${plotsPerBatch} plots/batch · ${plotsPerDay} plots/day (${yieldPerDay} items) · ${frostbellPerDay} Frostbell Fruits/day`,
      cropDailySummary: (plotsPerDay, yieldPerDay) => `${plotsPerDay} plots/day · ${yieldPerDay} items`,
      restoreDefaultPlots: 'Default (4/4 · 6×)',
      eventShowcaseTitle: 'Christmas Event Items',
      eventShowcaseHint: 'Click any item below to add or remove it from Specific Items.',
      cropCategoryTag: 'Crop',
      craftCategoryTag: 'Crafted',
      unlockAtRv: (lvl) => `RV Lv. ${lvl}`,
      selectedInPlan: 'Selected',
      clickToAdd: 'Produce',
      itemsSectionTitle: 'Included Specific Items',
      itemsSectionHint:
        'Add any item and adjust the target quantity you want guaranteed in the plan.',
      searchPlaceholder: 'Search item to add...',
      addItemBtn: 'Choose item to add...',
      emptyState: 'No specific items selected yet. Pick a Christmas item on the left or add any item above.',
      clearAllBtn: 'Clear all',
      removeItemLabel: 'Remove item',
      alreadyAddedBadge: 'Added',
      activeCountTag: (count) => `${count} specific ${count === 1 ? 'item' : 'items'}`,
      eventActiveLabel: 'Active in plan',
      eventInactiveLabel: 'Paused',
      pineNeedlesName: 'Frostpine Needles',
      pineNeedlesMeta: 'Woodland · Adequate · 40m',
      babyGingerName: 'Baby Ginger',
      babyGingerMeta: 'Farmland · Warm · 40m',
      emptyCtaBtn: 'Choose first item',
      eventHolidayRibbon: 'Christmas · Dec 10 – Jan 20',
      eventLockedBadge: (minLevel) => `Locked · Lv. ${minLevel}+`,
      eventLockedNote: (minLevel) => `Event crops and recipes unlock starting at Motorhome Level ${minLevel}.`,
      subTabItems: 'Specific Items & Crops',
      subTabStarWish: 'Star Wish',
      starWishNeedLevelNote: (minLevel) =>
        `Star Wish voting trees unlock starting at Motorhome Level ${minLevel}. You can still preview the 3 trees below.`,
      starWishEventPausedNote:
        'The Christmas event is currently paused — turn it on to include Star Wish and event crops in your Motorhome plans.',
      enableEventNowBtn: 'Enable Starfrost Ode Event',
    },
    sidebarPlanner: {
      motorhomeLevel: 'Motorhome Level',
      currentShort: 'Current',
      desiredShort: 'Target',
      recalculateBtn: 'Recalculate Plan',
      recalculatingBtn: 'Recalculating...',
      languageLabel: 'Language',
      purchasedRecipesTitle: 'Purchased Recipes',
      purchasedReminderQuestion: (pending) =>
        pending === 1
          ? "Own this shop recipe? Don't forget to select!"
          : `Own any of ${pending} shop recipes? Don't forget to pick!`,
      purchasedOwnedSummary: (owned, total) => `${owned}/${total} selected`,
      purchasedClickHint: 'Select owned shop recipes',
      synergyLockedReason: 'Locked: no climate-dependent facilities needed at this level',
      synergyUnlockAtLevel: (level) =>
        `Unlocks starting at Motorhome Level ${level}, when climate-dependent crops and facilities become available.`,
      synergyLockedCurrentPlan:
        'No climate-dependent facilities are needed in the current plan for this level.',
      purchasedLockedReason: 'Locked: no shop recipes available at this level',
      purchasedUnlockAtLevel: (level) =>
        `Unlocks starting at Motorhome Level ${level}, when the first shop recipe becomes available.`,
      starWishLockedByLevel: (level) =>
        `Unlocks starting at Motorhome Level ${level} after enabling "Event Recipes" on the Home screen.`,
      starWishLockedByEvent:
        'Unavailable: enable "Event Recipes" on the Home screen (or in Goals & Events) to access Star Wish.',
      unlockLevelTag: (level) => `Lv. ${level}`,
      forcedItemTitle: 'Include Specific Item',
      forcedItemToggleLabel: 'Force item production',
      forcedItemPlaceholder: 'Select item...',
      forcedItemSearchPlaceholder: 'Search item...',
      forcedItemQtyLabel: 'Qty',
      forcedItemActiveTag: (name, quantity) =>
        quantity && quantity > 0 ? `Forced item: ${quantity}× ${name}` : `Forced item: ${name}`,
    },
    actions: {
      saveChanges: 'Save Changes',
      discard: 'Discard',
      markComplete: 'Mark Review Complete',
      previous: 'Previous',
      nextPending: 'Next Pending',
      newItem: 'New Item',
      newRecipe: 'New Recipe',
      newFacility: 'New Facility',
      newEvent: 'New Event',
      exportJson: 'Export Audited JSON',
      importJson: 'Import Backup',
      resetBaseline: 'Reset to v1.5.1',
      restoreVersion: 'Restore',
      fixReference: 'Link Suggested Match',
      createMissingItem: 'Create Missing Item',
      close: 'Close',
      cancel: 'Cancel',
      createRecord: 'Create Record',
    },
    statuses: {
      unreviewed: 'Unreviewed',
      in_review: 'In Review',
      verified: 'Verified',
      partially_verified: 'Partially Verified',
      incorrect: 'Incorrect Info',
      awaiting_confirmation: 'Awaiting Confirmation',
    },
    fieldStatuses: {
      confirmed: 'Confirmed',
      imported: 'Imported',
      pending: 'Pending',
      incorrect: 'Incorrect',
      missing: 'Missing',
      conflict: 'Conflict',
    },
    dashboard: {
      title: 'Database Review — Audit Overview',
      subtitle: 'Manual verification center preserving the v1.5.1 imported baseline alongside audited versions.',
      overallProgress: 'Audit Completion',
      totalItems: 'Registered Items',
      totalRecipes: 'Registered Recipes',
      totalFacilities: 'Registered Facilities',
      verified: 'Verified',
      partiallyVerified: 'Partially Verified',
      pending: 'Pending Review',
      incorrectInfo: 'Incorrect Info',
      missingRequired: 'Missing Fields / Warnings',
      sourceConflicts: 'Source Conflicts',
      createdInAudit: 'Created in Audit',
      optimizerEligible: 'Optimizer Eligible',
      brokenRefs: 'Broken Ingredient Refs',
      sectionItems: 'Items Breakdown',
      sectionRecipes: 'Recipes Breakdown',
      sectionFacilities: 'Facilities Breakdown',
      sourcePreservationTitle: 'Source Integrity & Optimizer Gate',
      sourcePreservationBody:
        'Original JSON files remain untouched. Every edit creates a versioned field-level changelog entry. Only verified recipes with complete ingredients, output quantity, facility, levels, Aniimo ability, and workload/time are eligible for exact optimization.',
      reviewPendingBtn: 'Review Pending Items',
      fixBrokenRefsBtn: 'Inspect Broken Recipe Refs',
      viewPendingQueueBtn: 'Open Pending Queue',
    },
    filters: {
      searchPlaceholder: 'Search by name, ID, category, facility, or source...',
      all: 'All',
      onlyNeedsAttention: 'Needs Attention Only',
      optimizerEligibleOnly: 'Optimizer Eligible',
      brokenRefsOnly: 'Broken Refs',
      recentlyAddedOnly: 'Recently Added',
      gridView: 'Grid',
      tableView: 'Table',
      sortByName: 'Sort: Name',
      sortByCategory: 'Sort: Category',
      sortByStatus: 'Sort: Audit Status',
      sortByDate: 'Sort: Recently Added',
      allCategories: 'All Categories',
      allAvailability: 'All Availability',
      permanent: 'Permanent',
      eventLimited: 'Event-Limited',
    },
    plannerModal: {
      title: 'Homestead Plan Readiness',
      subtitle: 'Live status from the central HOMELAND FORGE database.',
      selectedLevel: 'Motorhome Level',
      selectedObjective: 'Objective',
      optionalItemLabel: 'Included Specific Item',
      eventRecipes: 'Event Recipes (Starfrost Ode)',
      enabled: 'Included',
      lockedBelow10: 'Locked below Level 10',
      disabled: 'Excluded',
      optimizerReadiness: 'Database Verification Gate',
      eligibleCountLabel: 'Optimizer-Eligible Recipes',
      pendingCountLabel: 'Pending / Incomplete Recipes',
      safetyNotice:
        'Exact production optimization is gated on verified data: incomplete or unverified recipes are visible in Database Review but excluded from exact calculations so missing fields are never guessed.',
      openReview: 'Open Database Review',
    },
    common: {
      nullUnknown: 'null (unknown)',
      unassigned: 'Unassigned',
      saving: 'Writing JSON file...',
      saved: 'Saved to JSON files',
      offlineCache: 'Read-only (export JSON)',
      historyTab: 'Change History',
      detailsTab: 'Fields & Verification',
      eventsSubtab: 'Events & Conflicts',
      pendingSubtab: 'Pending Queue',
      changelogSubtab: 'Global Changelog',
      noResults: 'No records match the active filters.',
      resetFilters: 'Reset Filters',
      confirmReset: 'Reset all audited changes and revert to the imported v1.5.1 baseline?',
    },
    detailSheet: {
      tabs: {
        general: 'General',
        production: 'Production',
        relationships: 'Relationships',
        verification: 'Verification',
        history: 'History',
      },
      sections: {
        identification: 'Identification',
        economy: 'Economy',
        availability: 'Availability',
        production: 'Production & Recipes',
        relationships: 'Database Relationships',
        verification: 'Verification & Audit',
        history: 'Change History',
      },
      fields: {
        nameEn: 'Name (EN)',
        namePt: 'Name (PT-BR)',
        nameEs: 'Name (ES)',
        descEn: 'Description (EN)',
        descPt: 'Description (PT-BR)',
        descEs: 'Description (ES)',
        category: 'Category',
        subcategory: 'Subcategory',
        description: 'Description',
        purchasePrice: 'Buy Price',
        sellPrice: 'Sell Price',
        currency: 'Currency',
        availabilityType: 'Availability',
        linkedEvent: 'Linked Event',
        motorhomeLevel: 'Motorhome Level',
        unlockRequirement: 'Unlock Req.',
        originType: 'Classification',
        sourceLink: 'Source & Reference URL',
        auditStatus: 'Audit Status',
        auditNotes: 'Review Notes',
        conflictNotes: 'Source Conflict Notes',
        imageUrl: 'Image URL',
      },
      states: {
        notInformed: 'Not informed',
        awaitingConfirmation: 'Awaiting confirmation',
        notApplicable: 'Not applicable',
        noImage: 'No image',
        unsavedChanges: 'Unsaved changes',
        savedNotice: 'Saved to database',
        favoriteOn: 'Favorited',
        favoriteOff: 'Mark as favorite',
        baselineV1: 'Baseline v1.5.1',
        createdInAudit: 'Created in Audit',
      },
      actions: {
        changeImage: 'Change Image',
        uploadImage: 'Upload File',
        clearImage: 'Clear',
        previousItem: 'Previous Item',
        saveChanges: 'Save Changes',
        discardChanges: 'Discard',
        nextItem: 'Next Item',
        editField: 'Edit field',
        doneEditing: 'Done',
        markVerified: 'Verify & Save',
      },
      production: {
        producedByTitle: 'Recipes Producing This Item',
        usedInTitle: 'Recipes Using This Item as Ingredient',
        eventCropTitle: 'Event Crop Data',
        noRecipesProduced: 'No production recipe registered for this item.',
        noRecipesUsed: 'Not registered as an ingredient in any recipe.',
        outputQty: 'Output',
        facility: 'Facility',
        ability: 'Aniimo Ability',
        workloadOrTime: 'Workload / Time',
        optimizerEligible: 'Optimizer Eligible',
        optimizerGated: 'Pending Verification',
        seedCost: 'Seed Cost',
        yieldPerSeed: 'Yield',
        growthTime: 'Growth Time',
      },
      relationships: {
        producedBy: 'Produced By',
        usedAsIngredient: 'Used as Ingredient In',
        relatedFacilities: 'Related Facilities',
        linkedEvent: 'Linked Event',
        noneRegistered: 'None registered',
        openRecord: 'Open record',
        rvUnlock: 'RV Level',
      },
      itemSheet: {
        banners: {
          description: 'Description',
          acquisitionProduction: 'Acquisition & Production',
          usedInRecipes: 'Used in Recipes',
          economyProperties: 'Economy & Properties',
        },
        header: {
          translationsBtn: 'Name translations (EN / PT-BR / ES)',
          translationsTitle: 'Product Name Translations',
          eventBadge: 'Event',
          addEventBadge: '+ Event',
          isEventItem: 'Event Item',
          linkedEventLabel: 'Linked Event',
          noEventSelected: 'No specific event',
        },
        descriptionSection: {
          translationsBtn: 'Description translations (EN / PT-BR / ES)',
          translationsTitle: 'Product Description Translations',
          englishFallbackHint: 'Leave PT-BR/ES blank to fall back to English until translated.',
        },
        natures: {
          raw: 'Raw Material',
          intermediate: 'Intermediate Product',
          final: 'Final Product',
        },
        rarities: {
          common: 'Common',
          uncommon: 'Uncommon',
          rare: 'Rare',
          epic: 'Epic',
          legendary: 'Legendary',
          event: 'Event',
        },
        acquisition: {
          mode: 'Acquisition Mode',
          facility: 'Facility',
          ingredients: 'Ingredients',
          addIngredient: '+ Ingredient',
          craftTime: 'Production Time',
          yieldPerCycle: 'Output per Cycle',
          facilityLevel: 'Facility Level',
          aniimoAbility: 'Aniimo Ability',
          specialReqs: 'Special Reqs.',
          additionalReqs: 'Requirements',
          noIngredients: 'None',
          units: 'units',
          minutesShort: 'min',
          secondsShort: 's',
          modes: {
            cultivo: 'Farming',
            coleta: 'Gathering',
            fabricacao: 'Crafting',
            loja: 'Shop',
            recompensa: 'Reward',
            evento: 'Event',
            outra: 'Other Source',
          },
        },
        usedIn: {
          resultingProduct: 'Crafted Product',
          facility: 'Facility',
          qtyUsed: 'Qty',
          emptyMessage: 'This item is not used as an ingredient in any registered recipe.',
          unlinkedRef: 'Pending ID link',
          addRecipeLink: 'Add to recipe',
          selectRecipe: 'Select recipe...',
          removeLink: 'Remove from recipe',
        },
        economyProps: {
          buyPrice: 'Buy Price',
          sellPrice: 'Sell Price',
          shopSource: 'Shop / Source',
          comfort: 'Comfort',
          load: 'Load',
          placementLimit: 'Placement Limit',
          foodEnergy: 'Food Energy',
          effects: 'Effects',
          noProperties: 'No specific Home properties or effects apply.',
          purchasable: 'Purchasable',
          notPurchasable: 'Not purchasable',
        },
        validation: {
          emptyName: 'Item name cannot be empty.',
          negativeNumber: 'Numeric values cannot be negative.',
        },
      },
    },
  },
  'pt-BR': {
    backToHome: 'Voltar ao Início',
    openDatabaseReview: 'Catálogo',
    databaseManager: 'Database Manager',
    databaseReview: 'Database Review',
    nav: {
      dashboard: 'Dashboard de Auditoria',
      items: 'Catálogo de Itens',
      recipes: 'Catálogo de Receitas',
      facilities: 'Catálogo de Instalações',
      pending: 'Pendências e Eventos',
      evolution: 'Rota de Evolução',
      profitRoute: 'Rota de Lucro',
      machines: 'Central de Produção',
      synergyMap: 'Mapa de Climas',
      forcedItems: 'Metas & Eventos',
      starWish: 'Desejo Celeste',
    },
    forcedItemsPage: {
      title: 'METAS & EVENTOS',
      subtitle:
        'Escolha itens específicos para fabricar e configure os cultivos do evento Ode ao Gelo Estelar e o Desejo Celeste.',
      eventSectionTitle: 'Evento Ode ao Gelo Estelar',
      eventToggleLabel: 'Incluir plantações e itens do evento nos cálculos',
      eventDatesHint:
        '10/12/2026 – 20/01/2027 · 4 Frutas Sino de Gelo por semente (rende 8) · plots reservados obrigatoriamente',
      eventPlotsSectionTitle: 'Plantações do Evento (por vez e por dia)',
      plotsPerBatchUnit: 'plots / vez',
      cyclesPerDayLabel: 'Colheitas / vezes por dia',
      cyclesPerDayHint: 'Ciclo de 40 min',
      dailyTotalsSummary: (plotsPerBatch, plotsPerDay, yieldPerDay, frostbellPerDay) =>
        `${plotsPerBatch} plots/vez · ${plotsPerDay} plots/dia (${yieldPerDay} unid.) · ${frostbellPerDay} Frutas Sino/dia`,
      cropDailySummary: (plotsPerDay, yieldPerDay) => `${plotsPerDay} plots/dia · ${yieldPerDay} unid.`,
      restoreDefaultPlots: 'Padrão (4/4 · 6×)',
      eventShowcaseTitle: 'Itens do Evento de Natal',
      eventShowcaseHint: 'Clique em qualquer item abaixo para marcar ou remover dos Itens Específicos.',
      cropCategoryTag: 'Plantação',
      craftCategoryTag: 'Receita',
      unlockAtRv: (lvl) => `Motorhome Nv. ${lvl}`,
      selectedInPlan: 'No plano',
      clickToAdd: 'Produzir',
      itemsSectionTitle: 'Itens Específicos Incluídos',
      itemsSectionHint:
        'Adicione quantos itens quiser e ajuste a quantidade desejada para cada um.',
      searchPlaceholder: 'Buscar item para adicionar...',
      addItemBtn: 'Adicionar item específico...',
      emptyState: 'Nenhum item específico selecionado. Clique em um item de Natal ao lado ou adicione acima.',
      clearAllBtn: 'Limpar tudo',
      removeItemLabel: 'Remover item',
      alreadyAddedBadge: 'Adicionado',
      activeCountTag: (count) =>
        count === 1 ? '1 item específico' : `${count} itens específicos`,
      eventActiveLabel: 'Ativo nos cálculos',
      eventInactiveLabel: 'Pausado',
      pineNeedlesName: 'Agulhas de Pinheiro',
      pineNeedlesMeta: 'Bosque · Adequado · 40 min',
      babyGingerName: 'Gengibrezinho',
      babyGingerMeta: 'Fazenda · Afável · 40 min',
      emptyCtaBtn: 'Escolher primeiro item',
      eventHolidayRibbon: 'Natal · 10/12 – 20/01',
      eventLockedBadge: (minLevel) => `Bloqueado · Nv. ${minLevel}+`,
      eventLockedNote: (minLevel) => `As plantações e receitas do evento liberam a partir do Motorhome Nível ${minLevel}.`,
      subTabItems: 'Itens & Cultivos',
      subTabStarWish: 'Desejo Celeste',
      starWishNeedLevelNote: (minLevel) =>
        `As árvores do Desejo Celeste liberam a partir do Motorhome Nível ${minLevel}. Você ainda pode conferir as 3 árvores abaixo.`,
      starWishEventPausedNote:
        'O evento de Natal está pausado — ative-o para incluir o Desejo Celeste e os cultivos natalinos no plano do Motorhome.',
      enableEventNowBtn: 'Ativar Evento de Natal',
    },
    sidebarPlanner: {
      motorhomeLevel: 'Nível do Motorhome',
      currentShort: 'Atual',
      desiredShort: 'Meta',
      recalculateBtn: 'Recalcular Plano',
      recalculatingBtn: 'Recalculando...',
      languageLabel: 'Idioma',
      purchasedRecipesTitle: 'Receitas Compradas',
      purchasedReminderQuestion: (pending) =>
        pending === 1
          ? 'Você já comprou? Não esqueça de marcar!'
          : `Tem alguma das ${pending}? Não esqueça de marcar!`,
      purchasedOwnedSummary: (owned, total) => `${owned}/${total} marcadas`,
      purchasedClickHint: 'Selecionar receitas da loja',
      synergyLockedReason: 'Bloqueado: nenhuma instalação dependente de clima neste nível',
      synergyUnlockAtLevel: (level) =>
        `Só desbloqueia a partir do Nível ${level} do Motorhome, quando surgem cultivos e instalações dependentes de clima.`,
      synergyLockedCurrentPlan:
        'Nenhuma instalação dependente de clima é necessária no plano atual deste nível.',
      purchasedLockedReason: 'Bloqueado: nenhuma receita da loja disponível neste nível',
      purchasedUnlockAtLevel: (level) =>
        `Só desbloqueia a partir do Nível ${level} do Motorhome, quando a primeira receita da loja é liberada.`,
      starWishLockedByLevel: (level) =>
        `Só desbloqueia a partir do Nível ${level} do Motorhome após ativar "Receitas de Evento" na tela inicial.`,
      starWishLockedByEvent:
        'Indisponível: ative "Receitas de Evento" na tela inicial (ou na aba Metas & Eventos) para acessar o Desejo Celeste.',
      unlockLevelTag: (level) => `Nível ${level}`,
      forcedItemTitle: 'Incluir Item Específico',
      forcedItemToggleLabel: 'Incluir na produção',
      forcedItemPlaceholder: 'Escolher item...',
      forcedItemSearchPlaceholder: 'Buscar item...',
      forcedItemQtyLabel: 'Qtd.',
      forcedItemActiveTag: (name, quantity) =>
        quantity && quantity > 0 ? `Item incluído: ${quantity}× ${name}` : `Item incluído: ${name}`,
    },
    actions: {
      saveChanges: 'Salvar Alterações',
      discard: 'Descartar',
      markComplete: 'Marcar Revisão Concluída',
      previous: 'Anterior',
      nextPending: 'Próximo Pendente',
      newItem: 'Novo Item',
      newRecipe: 'Nova Receita',
      newFacility: 'Nova Instalação',
      newEvent: 'Novo Evento',
      exportJson: 'Exportar JSON Auditado',
      importJson: 'Importar Backup',
      resetBaseline: 'Restaurar v1.5.1',
      restoreVersion: 'Restaurar',
      fixReference: 'Vincular Sugestão',
      createMissingItem: 'Criar Item Faltante',
      close: 'Fechar',
      cancel: 'Cancelar',
      createRecord: 'Criar Registro',
    },
    statuses: {
      unreviewed: 'Não revisado',
      in_review: 'Em revisão',
      verified: 'Verificado',
      partially_verified: 'Parcialmente verificado',
      incorrect: 'Informação incorreta',
      awaiting_confirmation: 'Aguardando confirmação',
    },
    fieldStatuses: {
      confirmed: 'Confirmado',
      imported: 'Importado',
      pending: 'Pendente',
      incorrect: 'Incorreto',
      missing: 'Ausente',
      conflict: 'Conflito',
    },
    dashboard: {
      title: 'Database Review — Painel de Auditoria',
      subtitle: 'Central de revisão manual preservando o pacote original v1.5.1 e armazenando versões auditadas.',
      overallProgress: 'Conclusão da Auditoria',
      totalItems: 'Itens Cadastrados',
      totalRecipes: 'Receitas Cadastradas',
      totalFacilities: 'Instalações Cadastradas',
      verified: 'Verificados',
      partiallyVerified: 'Parcialmente Verificados',
      pending: 'Pendentes',
      incorrectInfo: 'Informações Incorretas',
      missingRequired: 'Campos Ausentes / Alertas',
      sourceConflicts: 'Conflitos entre Fontes',
      createdInAudit: 'Criados na Auditoria',
      optimizerEligible: 'Elegíveis ao Otimizador',
      brokenRefs: 'Refs. de Ingredientes Quebradas',
      sectionItems: 'Indicadores de Itens',
      sectionRecipes: 'Indicadores de Receitas',
      sectionFacilities: 'Indicadores de Instalações',
      sourcePreservationTitle: 'Integridade da Fonte & Regra do Otimizador',
      sourcePreservationBody:
        'Os arquivos JSON originais permanecem intactos. Cada alteração gera histórico por campo com restauração. Somente receitas verificadas com ingredientes completos, quantidade produzida, instalação, níveis, habilidade do Aniimo e workload/tempo entram no otimizador exato.',
      reviewPendingBtn: 'Revisar Itens Pendentes',
      fixBrokenRefsBtn: 'Corrigir Refs. de Receitas',
      viewPendingQueueBtn: 'Abrir Fila de Pendências',
    },
    filters: {
      searchPlaceholder: 'Buscar por nome, ID, categoria, instalação ou fonte...',
      all: 'Todos',
      onlyNeedsAttention: 'Somente Pendências',
      optimizerEligibleOnly: 'Elegíveis ao Otimizador',
      brokenRefsOnly: 'Refs. Quebradas',
      recentlyAddedOnly: 'Últimas Adicionadas',
      gridView: 'Cards',
      tableView: 'Tabela',
      sortByName: 'Ordenar: Nome',
      sortByCategory: 'Ordenar: Categoria',
      sortByStatus: 'Ordenar: Status',
      sortByDate: 'Ordenar: Mais Recentes',
      allCategories: 'Todas as Categorias',
      allAvailability: 'Toda Disponibilidade',
      permanent: 'Permanente',
      eventLimited: 'Limitado a Evento',
    },
    plannerModal: {
      title: 'Prontidão do Plano da Propriedade',
      subtitle: 'Situação em tempo real do banco unificado HOMELAND FORGE.',
      selectedLevel: 'Nível do Motorhome',
      selectedObjective: 'Objetivo',
      optionalItemLabel: 'Item Específico Incluído',
      eventRecipes: 'Receitas de Evento (Ode ao Gelo Estelar)',
      enabled: 'Incluídas',
      lockedBelow10: 'Bloqueadas abaixo do Nível 10',
      disabled: 'Excluídas',
      optimizerReadiness: 'Barreira de Verificação do Otimizador',
      eligibleCountLabel: 'Receitas Elegíveis ao Otimizador',
      pendingCountLabel: 'Receitas Pendentes / Incompletas',
      safetyNotice:
        'A otimização exata exige dados verificados: receitas incompletas ou não verificadas permanecem visíveis no Database Review, mas ficam fora dos cálculos para nunca inventar valores.',
      openReview: 'Abrir Database Review',
    },
    common: {
      nullUnknown: 'null (desconhecido)',
      unassigned: 'Não definido',
      saving: 'Gravando arquivo JSON...',
      saved: 'Salvo nos arquivos JSON',
      offlineCache: 'Somente leitura (exportar JSON)',
      historyTab: 'Histórico',
      detailsTab: 'Campos e Verificação',
      eventsSubtab: 'Eventos e Conflitos',
      pendingSubtab: 'Fila de Pendências',
      changelogSubtab: 'Histórico Global',
      noResults: 'Nenhum registro corresponde aos filtros ativos.',
      resetFilters: 'Limpar Filtros',
      confirmReset: 'Descartar todas as edições auditadas e restaurar a base v1.5.1?',
    },
    detailSheet: {
      tabs: {
        general: 'Geral',
        production: 'Produção',
        relationships: 'Relacionamentos',
        verification: 'Verificação',
        history: 'Histórico',
      },
      sections: {
        identification: 'Identificação',
        economy: 'Economia',
        availability: 'Disponibilidade',
        production: 'Produção e Receitas',
        relationships: 'Relacionamentos do Banco',
        verification: 'Verificação e Auditoria',
        history: 'Histórico de Alterações',
      },
      fields: {
        nameEn: 'Nome (EN)',
        namePt: 'Nome (PT-BR)',
        nameEs: 'Nome (ES)',
        descEn: 'Descrição (EN)',
        descPt: 'Descrição (PT-BR)',
        descEs: 'Descrição (ES)',
        category: 'Categoria',
        subcategory: 'Subcategoria',
        description: 'Descrição',
        purchasePrice: 'Preço de compra',
        sellPrice: 'Preço de venda',
        currency: 'Moeda utilizada',
        availabilityType: 'Disponibilidade',
        linkedEvent: 'Evento associado',
        motorhomeLevel: 'Nível do Motorhome',
        unlockRequirement: 'Desbloqueio',
        originType: 'Classificação',
        sourceLink: 'Fonte e Link de Referência',
        auditStatus: 'Estado da Auditoria',
        auditNotes: 'Notas de Revisão',
        conflictNotes: 'Notas de Conflito',
        imageUrl: 'URL da Imagem',
      },
      states: {
        notInformed: 'Não informado',
        awaitingConfirmation: 'Aguardando confirmação',
        notApplicable: 'Não aplicável',
        noImage: 'Sem imagem',
        unsavedChanges: 'Alterações não salvas',
        savedNotice: 'Salvo no banco central',
        favoriteOn: 'Item favorito',
        favoriteOff: 'Marcar como favorito',
        baselineV1: 'Base v1.5.1',
        createdInAudit: 'Criado na Auditoria',
      },
      actions: {
        changeImage: 'Alterar imagem',
        uploadImage: 'Enviar arquivo',
        clearImage: 'Limpar',
        previousItem: 'Item anterior',
        saveChanges: 'Salvar alterações',
        discardChanges: 'Descartar',
        nextItem: 'Próximo item',
        editField: 'Editar campo',
        doneEditing: 'Concluir',
        markVerified: 'Verificar e Salvar',
      },
      production: {
        producedByTitle: 'Receitas que Produzem este Item',
        usedInTitle: 'Receitas que Usam como Ingrediente',
        eventCropTitle: 'Dados de Cultivo do Evento',
        noRecipesProduced: 'Nenhuma receita de produção registrada para este item.',
        noRecipesUsed: 'Não registrado como ingrediente em nenhuma receita.',
        outputQty: 'Produz',
        facility: 'Instalação',
        ability: 'Habilidade Aniimo',
        workloadOrTime: 'Carga / Tempo',
        optimizerEligible: 'Elegível ao Otimizador',
        optimizerGated: 'Aguardando Verificação',
        seedCost: 'Custo da Semente',
        yieldPerSeed: 'Rendimento',
        growthTime: 'Crescimento',
      },
      relationships: {
        producedBy: 'Produzido por',
        usedAsIngredient: 'Usado como Ingrediente em',
        relatedFacilities: 'Instalações Relacionadas',
        linkedEvent: 'Evento Associado',
        noneRegistered: 'Nenhum registro vinculado',
        openRecord: 'Abrir registro',
        rvUnlock: 'Nível RV',
      },
      itemSheet: {
        banners: {
          description: 'Descrição',
          acquisitionProduction: 'Obtenção e Produção',
          usedInRecipes: 'Usado em Receitas',
          economyProperties: 'Economia e Propriedades',
        },
        header: {
          translationsBtn: 'Traduções do nome (EN / PT-BR / ES)',
          translationsTitle: 'Traduções do Nome do Produto',
          eventBadge: 'Evento',
          addEventBadge: '+ Evento',
          isEventItem: 'Item de Evento',
          linkedEventLabel: 'Evento Associado',
          noEventSelected: 'Sem evento específico',
        },
        descriptionSection: {
          translationsBtn: 'Traduções da descrição (EN / PT-BR / ES)',
          translationsTitle: 'Traduções da Descrição do Produto',
          englishFallbackHint: 'Deixe PT-BR/ES em branco para usar o inglês até traduzir.',
        },
        natures: {
          raw: 'Matéria-Prima',
          intermediate: 'Produto Intermediário',
          final: 'Produto Final',
        },
        rarities: {
          common: 'Comum',
          uncommon: 'Incomum',
          rare: 'Raro',
          epic: 'Épico',
          legendary: 'Lendário',
          event: 'Evento',
        },
        acquisition: {
          mode: 'Modo de obtenção',
          facility: 'Instalação',
          ingredients: 'Ingredientes',
          addIngredient: '+ Ingrediente',
          craftTime: 'Tempo de produção',
          yieldPerCycle: 'Rendimento',
          facilityLevel: 'Nível da instalação',
          aniimoAbility: 'Habilidade Aniimo',
          specialReqs: 'Req. especiais',
          additionalReqs: 'Requisitos',
          noIngredients: 'Nenhum',
          units: 'unidades',
          minutesShort: 'min',
          secondsShort: 's',
          modes: {
            cultivo: 'Cultivo',
            coleta: 'Coleta',
            fabricacao: 'Fabricação',
            loja: 'Loja',
            recompensa: 'Recompensa',
            evento: 'Evento',
            outra: 'Outra fonte',
          },
        },
        usedIn: {
          resultingProduct: 'Produto fabricado',
          facility: 'Instalação',
          qtyUsed: 'Qtd',
          emptyMessage: 'Este item não é utilizado como ingrediente em nenhuma receita cadastrada.',
          unlinkedRef: 'Ref. pendente',
          addRecipeLink: 'Vincular a receita',
          selectRecipe: 'Selecionar receita...',
          removeLink: 'Remover da receita',
        },
        economyProps: {
          buyPrice: 'Preço de compra',
          sellPrice: 'Preço de venda',
          shopSource: 'Loja / Origem',
          comfort: 'Conforto',
          load: 'Carga',
          placementLimit: 'Limite de colocação',
          foodEnergy: 'Comida de Aniimo',
          effects: 'Efeitos',
          noProperties: 'Sem propriedades da Home ou efeitos específicos.',
          purchasable: 'Comprável',
          notPurchasable: 'Não comprável',
        },
        validation: {
          emptyName: 'O nome do item não pode ficar vazio.',
          negativeNumber: 'Valores numéricos não podem ser negativos.',
        },
      },
    },
  },
};
