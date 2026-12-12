import type { LanguageCode } from './translations';
import {
  PURCHASED_RECIPES_TRANSLATIONS,
  type PurchasedRecipesTranslationBundle,
} from './evolutionTranslations';

export interface PlannerTranslationBundle {
  nav: {
    home: string;
    planner: string;
    databaseReview: string;
    calculatePlan: string;
    calculating: string;
    customizeSetup: string;
    hideSetup: string;
  };
  optimality: {
    provenTitle: string;
    provenDesc: string;
    timeLimitedTitle: string;
    timeLimitedDesc: string;
    heuristicTitle: string;
    heuristicDesc: string;
    emptyTitle: string;
    emptyDesc: string;
    upperBoundLabel: string;
    stepProofsLabel: string;
  };
  units: {
    perSecond: string;
    perMinute: string;
    perHour: string;
    perDay: string;
    rateUnitLabel: string;
  };
  config: {
    sectionTitle: string;
    dataSourceLabel: string;
    dataSourceIntegrated: string;
    dataSourceStrict: string;
    integratedHint: string;
    strictHint: string;
    verifiedOnlyLabel: string;
    rvLevelLabel: string;
    setupModeLabel: string;
    simpleMode: string;
    advancedMode: string;
    facilitiesTitle: string;
    addTier: string;
    levelShort: string;
    modulesTitle: string;
    moduleNames: Record<string, string>;
    aniimoTitle: string;
    aniimoModes: {
      best: string;
      minimum: string;
      custom: string;
      roster: string;
    };
    personalityBonus: string;
    rosterTitle: string;
    addMember: string;
    memberCount: string;
    memberNamePlaceholder: string;
    prioritiesTitle: string;
    prioritizeByproducts: string;
    rvLevelUpTitle: string;
    levelUpNone: string;
    levelUpTo: string;
    stockLabel: string;
    seasonTitle: string;
    seasonToggle: string;
    seasonBudgetLabel: string;
    seasonBudgetUnlimited: string;
    excludeTitle: string;
    excludeSearchPlaceholder: string;
    goalTitle: string;
    goalTargetLabel: string;
    goalCurrentLabel: string;
    resetDefaults: string;
  };
  objectiveBar: {
    objectiveLabel: string;
    rvLevelBadge: string;
    targetItemLabel: string;
    targetQtyLabel: string;
    targetFilterPlaceholder: string;
    bonusCoinsLabel: string;
    craftRateLabel: string;
    craftEtaLabel: string;
    craftTargetCardTitle: string;
    craftFirstBatchLabel: string;
    craftUnreachableLabel: string;
    coinRateLabel: string;
    coinCurrencyLabel: string;
    coinsRemainingLabel: (amount: string) => string;
    alreadyStockedLabel: string;
    upgradePlanNote: string;
    openFullUpgradeView: string;
    includeForcedItemToggle: string;
    includeForcedItemHint: string;
    forcedItemActiveNote: string;
    openForcedItemsPage: string;
    forcedItemsEmptyHint: string;
    forcedItemsCountBadge: (count: number) => string;
  };
  purchasedPrompt: PurchasedRecipesTranslationBundle;
  tabs: {
    overview: string;
    materials: string;
    layouts: string;
    diagnostics: string;
  };
  results: {
    primaryRate: string;
    goalEta: string;
    goalReady: string;
    machinesUsed: string;
    activeRecipes: string;
    soldStreamsSuffix: (count: number) => string;
    facilityAllocationTitle: string;
    colFacility: string;
    colRecipe: string;
    colUnits: string;
    colCycle: string;
    colStatus: string;
    colNotes: string;
    statusProducing: string;
    statusIdle: string;
    statusNothing: string;
    statusBlocked: string;
    showIdleToggle: string;
    hideIdleToggle: string;
    turnSlotsTitle: string;
    machineUnit: string;
    productsTitle: string;
    bonusProductsTitle: string;
    colItem: string;
    colSellUnit: string;
    colThroughput: string;
    colRevenue: string;
    colFirstHarvest: string;
    surplusesTitle: string;
    byproductsTitle: string;
    noByproducts: string;
    seedsTitle: string;
    noSeedsRequired: string;
    seedsUnit: string;
    ingredientsTitle: string;
    noIngredientsRequired: string;
    staffingTitle: string;
    dayShareSuffix: string;
    unitsWord: string;
    excludedCountLabel: (count: number) => string;
    presetSummaryLabel: (level: number) => string;
    customSetupSummaryLabel: string;
    solverErrorTitle: string;
    levelUpReportTitle: string;
    levelUpEta: string;
    levelUpLeftovers: string;
    coverageTitle: string;
    homelandLayoutTitle: string;
    homelandLayoutHint: string;
    unlockedPlotsLabel: string;
    unplacedLabel: string;
    bottlenecksTitle: string;
    noBottlenecks: string;
    improvementsTitle: string;
    improvementsHint: string;
    runImprovementsBtn: string;
    runningImprovements: string;
    colChange: string;
    colGain: string;
    colNewRate: string;
    catalogAuditTitle: string;
    discrepanciesTitle: string;
    incompleteTitle: string;
    methodologyTitle: string;
    methodologySteps: Array<{ title: string; body: string }>;
  };
  priorities: Record<string, string>;
  abilities: Record<string, string>;
}

export const PLANNER_TRANSLATIONS: Record<LanguageCode, PlannerTranslationBundle> = {
  en: {
    nav: {
      home: 'Home',
      planner: 'Production Planner',
      databaseReview: 'Database Review',
      calculatePlan: 'Recalculate Plan',
      calculating: 'Solving MILP...',
      customizeSetup: 'Customize Facilities & Crew',
      hideSetup: 'Hide Customization',
    },
    optimality: {
      provenTitle: 'Mathematically Proven Optimal Plan',
      provenDesc:
        'Every sequential MILP stage reached HiGHS Proven Optimal status (zero optimality gap) and passed independent mass-balance & capacity re-checks.',
      timeLimitedTitle: 'Time-Limited Best Integer Solution (Optimality Not Proven)',
      timeLimitedDesc:
        'The HiGHS MILP solver reached its 30s time limit on one or more stages. The plan is valid and feasible, and the LP relaxation upper bound is shown alongside.',
      heuristicTitle: 'Heuristic Backup Plan (Not Exact MILP)',
      heuristicDesc:
        'The exact MILP solver could not prove or complete a feasible schedule under current constraints, so the continuous heuristic backup generated this approximation.',
      emptyTitle: 'Ready to Optimize',
      emptyDesc:
        'Configure your facilities, Aniimo team, modules, and objective settings, then calculate to solve the full mathematical production plan.',
      upperBoundLabel: 'LP Upper Bound',
      stepProofsLabel: 'Solver Stage Proofs',
    },
    units: {
      perSecond: '/s',
      perMinute: '/min',
      perHour: '/h',
      perDay: '/day',
      rateUnitLabel: 'Display Unit',
    },
    config: {
      sectionTitle: 'Homeland Configuration',
      dataSourceLabel: 'Catalog Mode',
      dataSourceIntegrated: 'Integrated',
      dataSourceStrict: 'Strict Catalog',
      integratedHint:
        'Combines live v1.5.1 catalog overrides with verified base timings, grower steps, and environment mechanics; discloses discrepancies transparently.',
      strictHint:
        'Uses strictly complete records from Database Review without filling missing timings; incomplete catalog entries are skipped and listed.',
      verifiedOnlyLabel: 'Verified records only (Strict mode)',
      rvLevelLabel: 'Motorhome (RV) Preset',
      setupModeLabel: 'Facility Setup',
      simpleMode: 'Preset by RV Level',
      advancedMode: 'Custom Tiers',
      facilitiesTitle: 'Owned Facilities & Levels',
      addTier: '+ Tier',
      levelShort: 'Lv.',
      modulesTitle: 'Upgrade Modules',
      moduleNames: {
        ecological_module: 'Ecological Module',
        kitchen_module: 'Kitchen Module',
        resource_detector: 'Resource Detector',
        crafting_module: 'Crafting Module',
      },
      aniimoTitle: 'Aniimo Workforce',
      aniimoModes: {
        best: 'Best per Ability',
        minimum: 'Minimum Required',
        custom: 'Custom per Facility',
        roster: 'My Aniimo Crew Roster',
      },
      personalityBonus: 'Personality Bonus (+20%)',
      rosterTitle: 'Crew Members',
      addMember: '+ Add Aniimo',
      memberCount: 'Count',
      memberNamePlaceholder: 'Name (optional)',
      prioritiesTitle: 'Optimization Focus',
      prioritizeByproducts: 'Maximize Wood Blocks & Mineral Sand before Coins',
      rvLevelUpTitle: 'RV Level-Up Target',
      levelUpNone: 'None (Steady-State Production)',
      levelUpTo: 'Upgrade to RV Lv.',
      stockLabel: 'Current Stock',
      seasonTitle: 'Starfrost Ode (Event)',
      seasonToggle: 'Include Event Crops & Recipes',
      seasonBudgetLabel: 'Daily Budget (Frostbell Fruits)',
      seasonBudgetUnlimited: 'Unlimited if empty',
      excludeTitle: 'Exclude / Lock Recipes',
      excludeSearchPlaceholder: 'Filter recipes to exclude...',
      goalTitle: 'Coin Goal',
      goalTargetLabel: 'Target Coins',
      goalCurrentLabel: 'Current Coins',
      resetDefaults: 'Reset Preset',
    },
    objectiveBar: {
      objectiveLabel: 'Active Objective',
      rvLevelBadge: 'RV Lv.',
      targetItemLabel: 'Target Item',
      targetQtyLabel: 'Quantity',
      targetFilterPlaceholder: 'Search item...',
      bonusCoinsLabel: 'Bonus Coins (spare capacity)',
      craftRateLabel: 'Target Output Rate',
      craftEtaLabel: 'Time to Craft',
      craftTargetCardTitle: 'Target Item Focus',
      craftFirstBatchLabel: 'First batch ready in',
      craftUnreachableLabel: 'Cannot craft with active facilities or exclusions',
      coinRateLabel: 'Net Coin Income',
      coinCurrencyLabel: 'Coins',
      coinsRemainingLabel: (amount) => `${amount} remaining`,
      alreadyStockedLabel: 'Stocked / Ready',
      upgradePlanNote: 'Optimizes time & materials to reach the target level.',
      openFullUpgradeView: 'Open Evolution View',
      includeForcedItemToggle: 'Specific Items in Production',
      includeForcedItemHint: 'Guarantees production for chosen items alongside your main goal.',
      forcedItemActiveNote: 'Guaranteed production floor active alongside main goal.',
      openForcedItemsPage: 'Manage Specific Items',
      forcedItemsEmptyHint: 'None selected — click to add items or adjust Starfrost Ode.',
      forcedItemsCountBadge: (count) => `${count} ${count === 1 ? 'item' : 'items'}`,
    },
    purchasedPrompt: PURCHASED_RECIPES_TRANSLATIONS.en,
    tabs: {
      overview: 'Production Plan',
      materials: 'Materials & Crew',
      layouts: '2D Layout',
      diagnostics: 'Bottlenecks & Audit',
    },
    results: {
      primaryRate: 'Net Coin Rate',
      goalEta: 'Time to Reach Goal',
      goalReady: 'Already Reached',
      machinesUsed: 'Facilities Active',
      activeRecipes: 'Active Recipes',
      soldStreamsSuffix: (count) => `· ${count} sold`,
      facilityAllocationTitle: 'Facility Assignment & Production Schedule',
      colFacility: 'Facility',
      colRecipe: 'Product / Crop',
      colUnits: 'Units',
      colCycle: 'Cycle Time',
      colStatus: 'Status',
      colNotes: 'Notes & Environment',
      statusProducing: 'Producing',
      statusIdle: 'Idle',
      statusNothing: 'Locked / Unavailable',
      statusBlocked: 'Blocked',
      showIdleToggle: 'Show idle & locked facilities',
      hideIdleToggle: 'Hide idle & locked facilities',
      turnSlotsTitle: 'Physical Machine Turn-Taking Slots',
      machineUnit: 'Unit',
      productsTitle: 'Income Streams & Sold Outputs',
      bonusProductsTitle: 'Bonus Income from Spare Capacity',
      colItem: 'Item',
      colSellUnit: 'Net Value',
      colThroughput: 'Throughput',
      colRevenue: 'Earnings',
      colFirstHarvest: 'First Batch',
      surplusesTitle: 'Net Production & Surpluses',
      byproductsTitle: 'Byproduct Rates',
      noByproducts: 'No active byproduct streams.',
      seedsTitle: 'Seed Requirements Until Goal',
      noSeedsRequired: 'No purchased seeds required up to the current goal.',
      seedsUnit: 'seeds',
      ingredientsTitle: 'Consumed Intermediate Ingredients',
      noIngredientsRequired:
        'Only raw crops/gathering resources are running (no intermediate crafting inputs).',
      staffingTitle: 'Aniimo Crew & Environment Staffing',
      dayShareSuffix: 'day',
      unitsWord: 'units',
      excludedCountLabel: (count) => `${count} excluded`,
      presetSummaryLabel: (level) => `RV Lv.${level} preset`,
      customSetupSummaryLabel: 'Custom multi-tier setup',
      solverErrorTitle: 'Solver Error',
      levelUpReportTitle: 'RV Level-Up Schedule & Remaining Materials',
      levelUpEta: 'Fastest Level-Up Time',
      levelUpLeftovers: 'Extra Stocked Materials',
      coverageTitle: '2D Environment Building Coverage Maps (9x9 Radius)',
      homelandLayoutTitle: 'Whole-Homeland Spatial Layout Around Storage Unit',
      homelandLayoutHint:
        'Positions environment clusters and high-trip facilities closest to the Storage Unit within unlocked homeland plots.',
      unlockedPlotsLabel: 'Unlocked Plots',
      unplacedLabel: 'Unplaced (no footprint or out of space)',
      bottlenecksTitle: 'Detected Production Bottlenecks',
      noBottlenecks: 'No active bottlenecks detected for current objective.',
      improvementsTitle: 'Ranked Next Upgrades (Exact MILP Evaluation)',
      improvementsHint:
        'Tests unlocking special recipes, leveling Aniimo, adding facilities, upgrading tiers, and advancing modules one step at a time.',
      runImprovementsBtn: 'Evaluate Upgrade Candidates',
      runningImprovements: 'Evaluating',
      colChange: 'Upgrade Candidate',
      colGain: 'Improvement',
      colNewRate: 'Projected Rate',
      catalogAuditTitle: 'Catalog Provenance & Discrepancy Audit',
      discrepanciesTitle: 'v1.5.1 Catalog vs Base Table Differences',
      incompleteTitle: 'Incomplete Catalog Records',
      methodologyTitle: 'How This Plan Was Calculated',
      methodologySteps: [
        {
          title: '1. Exact Mixed-Integer Linear Program (MILP)',
          body: 'Each recipe, crop, facility tier, environment mode (including 80%/50% uncovered penalties), and Aniimo crew member is modeled as a flow & integer unit assignment problem solved by HiGHS WASM.',
        },
        {
          title: '2. Zero Double-Counting Conservation',
          body: 'Intermediate ingredients produced inside your Homeland can only be consumed once or sold once: net production of every intermediate item must be >= 0 across all active machines.',
        },
        {
          title: '3. Optional Guaranteed Item Inclusion',
          body: 'When you opt to include a specific item, the solver reserves at least 1 dedicated slot (or turn share on shared benches) for that item while optimizing net Home Coins or Motorhome upgrade speed on the rest of your Homeland.',
        },
        {
          title: '4. Motorhome Upgrade Pace & Spare Stock-Up',
          body: 'Motorhome upgrade mode maximizes the shared completion pace across required coins and materials (sharing Woodworking Bench / Chimney Kiln turns cleanly), then maximizes leftover coin rate and extra mats.',
        },
        {
          title: '5. Strict Optimality Honesty',
          body: 'A plan is marked Proven Optimal only if every MILP stage returned HiGHS status Optimal and passed independent checkPlan verification. Time-limited or heuristic results are always disclosed.',
        },
      ],
    },
    priorities: {
      coins: 'Home Coins',
      aniimo_exp: 'Aniimo EXP',
      aniipods: 'Aniipods',
      'Wood Blocks': 'Wood Blocks',
      'Mineral Sand': 'Mineral Sand',
      season_points: 'Event Points',
    },
    abilities: {
      Earth: 'Earth',
      Water: 'Water',
      Fire: 'Fire',
      Grass: 'Grass',
      Wind: 'Wind',
      Dark: 'Dark',
      Ice: 'Ice',
      Light: 'Light',
      Lightning: 'Lightning',
      Artisanship: 'Artisanship',
      Perfumery: 'Perfumery',
      Leisure: 'Leisure',
    },
  },
  'pt-BR': {
    nav: {
      home: 'Início',
      planner: 'Planejador de Produção',
      databaseReview: 'Revisão do Banco',
      calculatePlan: 'Recalcular Plano',
      calculating: 'Resolvendo MILP...',
      customizeSetup: 'Personalizar Instalações e Equipe',
      hideSetup: 'Ocultar Painel',
    },
    optimality: {
      provenTitle: 'Plano Matematicamente Ótimo Comprovado',
      provenDesc:
        'Todas as etapas sequenciais MILP alcançaram o status Proven Optimal no HiGHS (gap zero) e passaram pela verificação independente de balanço de massa e capacidade.',
      timeLimitedTitle: 'Melhor Solução Inteira no Limite de Tempo (Optimalidade Não Comprovada)',
      timeLimitedDesc:
        'O solver HiGHS atingiu o limite de 30s em uma ou mais etapas. O plano é viável e válido; o limite superior da relaxação linear é exibido ao lado.',
      heuristicTitle: 'Plano Heurístico de Contingência (Aproximação)',
      heuristicDesc:
        'O solver MILP exato não conseguiu comprovar ou concluir uma agenda viável com as restrições atuais, então o fallback heurístico gerou esta aproximação.',
      emptyTitle: 'Pronto para Otimizar',
      emptyDesc:
        'Configure suas instalações, equipe Aniimo, módulos e objetivo e clique em calcular para gerar o plano matemático completo.',
      upperBoundLabel: 'Limite Superior LP',
      stepProofsLabel: 'Provas por Etapa do Solver',
    },
    units: {
      perSecond: '/s',
      perMinute: '/min',
      perHour: '/h',
      perDay: '/dia',
      rateUnitLabel: 'Unidade de Taxa',
    },
    config: {
      sectionTitle: 'Configuração da Homeland',
      dataSourceLabel: 'Modo do Catálogo',
      dataSourceIntegrated: 'Integrado',
      dataSourceStrict: 'Catálogo Estrito',
      integratedHint:
        'Combina as edições verificadas do catálogo v1.5.1 com tempos, etapas agrícolas e ambientes verificados da tabela base; exibe divergências de forma transparente.',
      strictHint:
        'Usa apenas registros completos da Revisão do Banco sem inventar dados ausentes; registros incompletos são ignorados e listados.',
      verifiedOnlyLabel: 'Somente registros verificados (Modo Estrito)',
      rvLevelLabel: 'Predefinição por Nível do Motorhome',
      setupModeLabel: 'Configuração das Instalações',
      simpleMode: 'Predefinição por Nível',
      advancedMode: 'Níveis Personalizados',
      facilitiesTitle: 'Instalações Possuídas e Níveis',
      addTier: '+ Nível',
      levelShort: 'Nv.',
      modulesTitle: 'Módulos de Melhoria',
      moduleNames: {
        ecological_module: 'Módulo Ecológico',
        kitchen_module: 'Módulo de Cozinha',
        resource_detector: 'Detector de Recursos',
        crafting_module: 'Módulo de Artesanato',
      },
      aniimoTitle: 'Equipe Aniimo',
      aniimoModes: {
        best: 'Melhor por Habilidade',
        minimum: 'Mínimo Exigido',
        custom: 'Por Instalação',
        roster: 'Meu Elenco (Roster)',
      },
      personalityBonus: 'Bônus de Personalidade (+20%)',
      rosterTitle: 'Aniimos do Elenco',
      addMember: '+ Adicionar Aniimo',
      memberCount: 'Qtd.',
      memberNamePlaceholder: 'Nome (opcional)',
      prioritiesTitle: 'Foco de Otimização',
      prioritizeByproducts: 'Maximizar Blocos de Madeira e Areia Mineral antes de Moedas',
      rvLevelUpTitle: 'Meta de Upgrade do Motorhome',
      levelUpNone: 'Nenhuma (Produção Contínua)',
      levelUpTo: 'Subir para Motorhome Nv.',
      stockLabel: 'Estoque Atual',
      seasonTitle: 'Ode ao Gelo Estelar (Evento)',
      seasonToggle: 'Incluir Cultivos e Receitas do Evento',
      seasonBudgetLabel: 'Orçamento Diário (Frutas Sino de Gelo)',
      seasonBudgetUnlimited: 'Ilimitado se vazio',
      excludeTitle: 'Excluir / Bloquear Receitas',
      excludeSearchPlaceholder: 'Filtrar receitas para excluir...',
      goalTitle: 'Meta de Moedas',
      goalTargetLabel: 'Meta de Moedas',
      goalCurrentLabel: 'Moedas Atuais',
      resetDefaults: 'Restaurar Padrão',
    },
    objectiveBar: {
      objectiveLabel: 'Objetivo Ativo',
      rvLevelBadge: 'Motorhome Nv.',
      targetItemLabel: 'Item Alvo',
      targetQtyLabel: 'Quantidade',
      targetFilterPlaceholder: 'Buscar item...',
      bonusCoinsLabel: 'Moedas Extras (capacidade livre)',
      craftRateLabel: 'Produção do Item Alvo',
      craftEtaLabel: 'Tempo para Fabricar',
      craftTargetCardTitle: 'Item Alvo em Foco',
      craftFirstBatchLabel: 'Primeiro lote pronto em',
      craftUnreachableLabel: 'Não é possível fabricar com as instalações/exclusões atuais',
      coinRateLabel: 'Renda Líquida de Moedas',
      coinCurrencyLabel: 'Moedas',
      coinsRemainingLabel: (amount) => `Faltam ${amount}`,
      alreadyStockedLabel: 'Já em Estoque',
      upgradePlanNote: 'Otimiza tempo e materiais para alcançar o nível alvo.',
      openFullUpgradeView: 'Abrir Evolução Completa',
      includeForcedItemToggle: 'Itens Específicos na Produção',
      includeForcedItemHint: 'Garante vagas de produção para os itens escolhidos junto ao objetivo principal.',
      forcedItemActiveNote: 'Piso mínimo de produção garantido junto ao objetivo principal.',
      openForcedItemsPage: 'Gerenciar Itens Específicos',
      forcedItemsEmptyHint: 'Nenhum selecionado — clique para escolher itens ou ajustar Ode ao Gelo Estelar.',
      forcedItemsCountBadge: (count) => `${count} ${count === 1 ? 'item' : 'itens'}`,
    },
    purchasedPrompt: PURCHASED_RECIPES_TRANSLATIONS['pt-BR'],
    tabs: {
      overview: 'Plano de Produção',
      materials: 'Materiais e Equipe',
      layouts: 'Layout 2D',
      diagnostics: 'Gargalos e Auditoria',
    },
    results: {
      primaryRate: 'Renda de Moedas',
      goalEta: 'Tempo até a Meta',
      goalReady: 'Meta Atingida',
      machinesUsed: 'Instalações Ativas',
      activeRecipes: 'Receitas Ativas',
      soldStreamsSuffix: (count) => `· ${count} ${count === 1 ? 'vendida' : 'vendidas'}`,
      facilityAllocationTitle: 'Distribuição por Instalação e Agenda de Produção',
      colFacility: 'Instalação',
      colRecipe: 'Produto / Cultivo',
      colUnits: 'Unid.',
      colCycle: 'Ciclo',
      colStatus: 'Estado',
      colNotes: 'Observações e Ambiente',
      statusProducing: 'Produzindo',
      statusIdle: 'Ociosa',
      statusNothing: 'Bloqueada / Indisponível',
      statusBlocked: 'Bloqueado',
      showIdleToggle: 'Mostrar instalações ociosas / bloqueadas',
      hideIdleToggle: 'Ocultar instalações ociosas / bloqueadas',
      turnSlotsTitle: 'Turnos em Instalações Físicas Compartilhadas',
      machineUnit: 'Instalação',
      productsTitle: 'Fontes de Renda e Saídas Vendidas',
      bonusProductsTitle: 'Renda Extra com Capacidade Livre',
      colItem: 'Item',
      colSellUnit: 'Valor Líquido',
      colThroughput: 'Vazão',
      colRevenue: 'Rendimento',
      colFirstHarvest: '1º Lote',
      surplusesTitle: 'Produção Líquida e Excedentes',
      byproductsTitle: 'Taxas de Subprodutos',
      noByproducts: 'Nenhum subproduto ativo no plano.',
      seedsTitle: 'Sementes Necessárias até a Meta',
      noSeedsRequired: 'Nenhuma semente comprada necessária até a meta atual.',
      seedsUnit: 'sementes',
      ingredientsTitle: 'Ingredientes Intermediários Consumidos',
      noIngredientsRequired:
        'Apenas cultivos/coletas diretas em operação (sem insumos intermediários).',
      staffingTitle: 'Alocação do Elenco Aniimo e Ambientes',
      dayShareSuffix: 'dia',
      unitsWord: 'unid.',
      excludedCountLabel: (count) => `${count} ${count === 1 ? 'excluída' : 'excluídas'}`,
      presetSummaryLabel: (level) => `Predefinição Nv.${level}`,
      customSetupSummaryLabel: 'Configuração personalizada',
      solverErrorTitle: 'Erro no Solver',
      levelUpReportTitle: 'Cronograma de Upgrade do Motorhome e Sobras',
      levelUpEta: 'Tempo Mínimo de Upgrade',
      levelUpLeftovers: 'Materiais Extras Acumulados',
      coverageTitle: 'Mapas 2D de Cobertura Ambiental (Raio 9x9)',
      homelandLayoutTitle: 'Layout Espacial Completo ao Redor da Unidade de Armazenamento',
      homelandLayoutHint:
        'Posiciona blocos ambientais e instalações de alta frequência o mais próximo possível do Storage Unit nos lotes desbloqueados.',
      unlockedPlotsLabel: 'Lotes Desbloqueados',
      unplacedLabel: 'Não posicionadas (sem tamanho conhecido ou sem espaço)',
      bottlenecksTitle: 'Gargalos de Produção Detectados',
      noBottlenecks: 'Nenhum gargalo crítico detectado para o objetivo atual.',
      improvementsTitle: 'Próximas Melhorias Ranqueadas (Avaliação MILP Exata)',
      improvementsHint:
        'Simula desbloqueio de receitas especiais, evolução de Aniimos, novas instalações, upgrades de nível e módulos um passo por vez.',
      runImprovementsBtn: 'Avaliar Candidatos de Melhoria',
      runningImprovements: 'Avaliando',
      colChange: 'Melhoria Testada',
      colGain: 'Ganho',
      colNewRate: 'Nova Taxa',
      catalogAuditTitle: 'Proveniência e Auditoria do Catálogo',
      discrepanciesTitle: 'Diferenças entre Catálogo v1.5.1 e Tabela Base',
      incompleteTitle: 'Registros Incompletos no Catálogo',
      methodologyTitle: 'Como Este Plano Foi Calculado',
      methodologySteps: [
        {
          title: '1. Programação Linear Inteira Mista (MILP Exato)',
          body: 'Cada receita, cultivo, nível de instalação, modo climático (incluindo penalidades de 80%/50% sem cobertura) e membro do elenco Aniimo é modelado como fluxo de rede com variáveis inteiras resolvido via HiGHS WASM.',
        },
        {
          title: '2. Conservação sem Dupla Contagem',
          body: 'Ingredientes intermediários produzidos na Homeland só podem ser consumidos ou vendidos uma vez: o saldo líquido de cada item intermediário deve ser >= 0 em todas as instalações.',
        },
        {
          title: '3. Inclusão Opcional de Item Garantido',
          body: 'Quando você ativa a inclusão opcional de um item específico, o solver reserva ao menos 1 vaga dedicada (ou turno em instalações compartilhadas) para produzi-lo enquanto otimiza moedas ou upgrade do Motorhome no restante da base.',
        },
        {
          title: '4. Ritmo de Upgrade do Motorhome e Stock-Up',
          body: 'O modo de upgrade maximiza o ritmo conjunto de conclusão entre moedas e materiais (revezando bancadas e fornos), depois maximiza moedas restantes e produz sobras com o tempo ocioso.',
        },
        {
          title: '5. Honestidade Estrita de Optimalidade',
          body: 'O plano só é declarado Matematicamente Ótimo quando todas as etapas retornam status Optimal do HiGHS e passam pela checagem independente checkPlan. Limites de tempo ou aproximações heurísticas são sempre sinalizados.',
        },
      ],
    },
    priorities: {
      coins: 'Moedas do Lar',
      aniimo_exp: 'EXP de Aniimo',
      aniipods: 'Aniicápsulas',
      'Wood Blocks': 'Blocos de Madeira',
      'Mineral Sand': 'Areia Mineral',
      season_points: 'Pontos do Evento',
    },
    abilities: {
      Earth: 'Terra',
      Water: 'Água',
      Fire: 'Fogo',
      Grass: 'Planta',
      Wind: 'Vento',
      Dark: 'Sombra',
      Ice: 'Gelo',
      Light: 'Luz',
      Lightning: 'Raio',
      Artisanship: 'Artesanato',
      Perfumery: 'Perfumaria',
      Leisure: 'Lazer',
    },
  },
};
