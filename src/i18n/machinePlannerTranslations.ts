import type { LanguageCode } from './translations';
import {
  PURCHASED_RECIPES_TRANSLATIONS,
  type PurchasedRecipesTranslationBundle,
} from './evolutionTranslations';

export interface MachinePlannerTranslationBundle {
  headerTitle: string;
  headerSubtitle: string;
  profitHeaderSubtitle: string;
  controls: {
    currentLevel: string;
    desiredLevel: string;
    maxAniimoLevel: string;
    personalityToggle: string;
    personalityActive: string;
    personalityOff: string;
    analysisModeLabel: string;
    modeOptimized: string;
    modeByVersion: string;
    configureMachines: string;
    resetDefaults: string;
    seasonToggle: string;
    seasonLocked: string;
  };
  cards: {
    activeMachines: string;
    activeMachinesSub: (typesCount: number) => string;
    plannedProducts: string;
    plannedProductsSub: string;
    totalProduction: string;
    totalProductionSub: string;
    estimatedProfit: string;
    estimatedProfitSub: string;
    averageEfficiency: string;
    averageEfficiencySub: string;
  };
  filters: {
    title: string;
    searchPlaceholder: string;
    allMachines: string;
    allVersions: string;
    allAbilities: string;
    allPersonalities: string;
    noPersonalityFilter: string;
    clearFilters: string;
  };
  table: {
    productCol: string;
    materialsCol: string;
    noMaterialsDirect: string;
    machineCol: string;
    productionPerHourCol: string;
    recommendedAniimoGroup: string;
    aniimoTypeCol: string;
    aniimoLevelCol: string;
    aniimoPersonalityCol: string;
    profitPerHourCol: string;
    shareCol: string;
    profitUntilCol: (level: number) => string;
    profit24hCol: string;
    efficiencyCol: string;
    levelTagPrefix: (lvl: number) => string;
    levelShort: (lvl: number) => string;
    minLevelHint: (lvl: number) => string;
    noBonusShort: string;
    notApplicableProfit: string;
    internalUseNote: string;
    evolutionUseNote: string;
    expUseNote: string;
    aniipodUseNote: string;
    unitsShort: string;
    inactiveInPlanBadge: string;
    inactiveInPlanProduct: string;
    inactiveInPlanMaterials: string;
    emptyTitle: string;
    emptySubtitle: string;
  };
  summaryBar: {
    title: string;
    productsCount: (n: number) => string;
    machinesCount: (n: number) => string;
    totalProduction: (val: string) => string;
    estimatedProfit: (val: string) => string;
    avgEfficiency: (val: string) => string;
    recalculateBtn: string;
    recalculatingBtn: string;
    calculatingStage: (idx: number, total: number, from: number, to: number) => string;
    calculatingProfitStage: (level: number) => string;
  };
  configModal: {
    title: string;
    subtitle: string;
    machineCol: string;
    countCol: string;
    versionCol: string;
    personalityNoteCol: string;
    applyBtn: string;
    closeBtn: string;
    resetLevelBtn: string;
    noVersionsNote: string;
  };
  tooltip: {
    operatorReqTitle: string;
    genericOperatorNote: string;
    abilityLabel: string;
    minLevelLabel: string;
    recommendedLevelLabel: string;
    personalityLabel: string;
    noPersonalityBonusNotice: string;
    efficiencyFormulaLabel: string;
    productionCycleLabel: string;
    costBreakdownLabel: string;
    seedAndInputCost: (coins: string) => string;
    grossSales: (coins: string) => string;
    netProfit: (coins: string) => string;
    planReasonLabel: string;
    machineUnitsAllocated: (busy: string, total: number) => string;
    unverifiedNotice: string;
  };
  purchasedPrompt: PurchasedRecipesTranslationBundle;
  rosterBar: {
    title: string;
    totalAniimos: (n: number, maxAtLevel?: number, stations?: number) => string;
    minimumNote: (level: number, maxAtLevel: number, remaining: number) => string;
    anyPersonality: string;
    sharedMachinesHint: (stations: number) => string;
    sharedFarmSuffix: (duties: string) => string;
    filterAbilityHint: (ability: string) => string;
    clearAbilityFilter: string;
    farmlandDuties: {
      Earth: string;
      Grass: string;
      Water: string;
    };
  };
  clickMaterialHint: (name: string) => string;
  abilities: Record<string, string>;
  personalities: Record<string, string>;
  facilities: Record<string, string>;
}

export const MACHINE_PLANNER_TRANSLATIONS: Record<
  LanguageCode,
  MachinePlannerTranslationBundle
> = {
  'pt-BR': {
    headerTitle: 'CENTRAL DE PRODUÇÃO',
    headerSubtitle:
      'Veja o que fabricar em cada instalação, os materiais necessários e o Aniimo ideal para máxima eficiência e lucro.',
    profitHeaderSubtitle:
      'Veja o que fabricar em cada instalação, os materiais necessários e o Aniimo ideal para gerar o maior lucro possível em pouco tempo.',
    controls: {
      currentLevel: 'Nível Atual',
      desiredLevel: 'Nível Desejado',
      maxAniimoLevel: 'Nível Máx. Aniimo',
      personalityToggle: 'Personalidade Ideal',
      personalityActive: 'Ativa (+20%)',
      personalityOff: 'Sem bônus',
      analysisModeLabel: 'Visão',
      modeOptimized: 'Plano Otimizado',
      modeByVersion: 'Por Level',
      configureMachines: 'Configurar Instalações',
      resetDefaults: 'Padrão do Nível',
      seasonToggle: 'Evento Festival',
      seasonLocked: 'Disponível a partir do Nv. 10',
    },
    cards: {
      activeMachines: 'Instalações Ativas',
      activeMachinesSub: (n) => `${n} ${n === 1 ? 'tipo em operação' : 'tipos em operação'}`,
      plannedProducts: 'Produtos Planejados',
      plannedProductsSub: 'Receitas alocadas no plano',
      totalProduction: 'Produção Total',
      totalProductionSub: 'Unidades produzidas por hora',
      estimatedProfit: 'Lucro Estimado',
      estimatedProfitSub: 'Moedas líquidas por hora',
      averageEfficiency: 'Eficiência Média',
      averageEfficiencySub: 'Ganho de velocidade sobre o mínimo',
    },
    filters: {
      title: 'Filtros',
      searchPlaceholder: 'Filtrar produto ou material...',
      allMachines: 'Todas as instalações',
      allVersions: 'Todos os Levels',
      allAbilities: 'Todas tipagens',
      allPersonalities: 'Todas personalidades',
      noPersonalityFilter: 'Sem bônus',
      clearFilters: 'Limpar filtros',
    },
    table: {
      productCol: 'Produto',
      materialsCol: 'Materiais Necessários',
      noMaterialsDirect: 'Coleta direta',
      machineCol: 'Instalação (Level)',
      productionPerHourCol: 'Produção / Hora',
      recommendedAniimoGroup: 'Aniimo Recomendado',
      aniimoTypeCol: 'Tipo',
      aniimoLevelCol: 'Nível',
      aniimoPersonalityCol: 'Personalidade',
      profitPerHourCol: 'Lucro / Hora',
      shareCol: 'Participação',
      profitUntilCol: (lvl) => `Lucro até Nv. ${lvl}`,
      profit24hCol: 'Lucro (24h)',
      efficiencyCol: 'Eficiência',
      levelTagPrefix: (lvl) => `Level ${lvl}`,
      levelShort: (lvl) => `Nv. ${lvl}`,
      minLevelHint: (lvl) => `mín. ${lvl}`,
      noBonusShort: 'Sem bônus',
      notApplicableProfit: '—',
      internalUseNote: 'Uso interno',
      evolutionUseNote: 'Evolução',
      expUseNote: 'EXP Aniimo',
      aniipodUseNote: 'Captura',
      unitsShort: 'unid.',
      inactiveInPlanBadge: 'Inativa neste plano',
      inactiveInPlanProduct: 'Sem produção',
      inactiveInPlanMaterials: 'Inativa neste plano',
      emptyTitle: 'Nenhuma linha corresponde aos filtros ativos',
      emptySubtitle:
        'Ajuste os filtros acima ou aumente o nível do Motor Home para desbloquear mais instalações e receitas.',
    },
    summaryBar: {
      title: 'Resumo do Plano',
      productsCount: (n) => `${n} ${n === 1 ? 'produto' : 'produtos'}`,
      machinesCount: (n) => `${n} ${n === 1 ? 'instalação' : 'instalações'}`,
      totalProduction: (val) => `Produção total: ${val} / h`,
      estimatedProfit: (val) => `Lucro estimado: ${val} / h`,
      avgEfficiency: (val) => `Eficiência média: ${val}`,
      recalculateBtn: 'Recalcular Plano',
      recalculatingBtn: 'Calculando...',
      calculatingStage: (idx, total, from, to) =>
        `Otimizando etapa ${idx}/${total} (Nv. ${from} → ${to})...`,
      calculatingProfitStage: (level) => `Otimizando lucro máximo (Nv. ${level})...`,
    },
    configModal: {
      title: 'Instalações Disponíveis do Jogador',
      subtitle:
        'Ajuste quantas unidades e qual Level de cada instalação você possui. Os cálculos e otimizações serão recalculados em seguida.',
      machineCol: 'Instalação',
      countCol: 'Quantidade',
      versionCol: 'Level Máximo',
      personalityNoteCol: 'Operador Ideal',
      applyBtn: 'Aplicar e Recalcular',
      closeBtn: 'Fechar',
      resetLevelBtn: 'Restaurar Padrão do Nível',
      noVersionsNote: 'Level único',
    },
    tooltip: {
      operatorReqTitle: 'Requisito Genérico de Operador',
      genericOperatorNote:
        'Qualquer Aniimo com esta tipagem, nível igual ou superior e personalidade recomendada atinge esta eficiência.',
      abilityLabel: 'Tipagem necessária',
      minLevelLabel: 'Nível mínimo da receita',
      recommendedLevelLabel: 'Nível recomendado',
      personalityLabel: 'Personalidade ideal',
      noPersonalityBonusNotice:
        'Esta instalação não possui bônus de personalidade documentado na mecânica do jogo.',
      efficiencyFormulaLabel: 'Ganho de eficiência documentado',
      productionCycleLabel: 'Ciclo por unidade',
      costBreakdownLabel: 'Composição econômica por hora',
      seedAndInputCost: (coins) => `Custos de sementes/insumos: -${coins} / h`,
      grossSales: (coins) => `Receita bruta de venda: ${coins} / h`,
      netProfit: (coins) => `Lucro líquido: ${coins} / h`,
      planReasonLabel: 'Papel no plano',
      machineUnitsAllocated: (busy, total) => `${busy} / ${total} unidades ocupadas`,
      unverifiedNotice: 'Receita marcada como não verificada em campo; valores baseados na tabela atual.',
    },
    abilities: {
      Fire: 'Fogo',
      Water: 'Água',
      Wind: 'Vento',
      Earth: 'Terra',
      Dark: 'Sombra',
      Ice: 'Gelo',
      Light: 'Luz',
      Lightning: 'Raio',
      Artisanship: 'Artesanato',
      Perfumery: 'Perfumaria',
      Leisure: 'Lazer',
      Grass: 'Planta',
    },
    personalities: {
      Instinctive: 'Instintivo',
      Energetic: 'Enérgico',
      Nimble: 'Ágil',
      Practical: 'Prático',
      Faithful: 'Fiel',
      Tenacious: 'Tenaz',
      Playful: 'Brincalhão',
      Judicious: 'Prudente',
    },
    facilities: {
      Farmland: 'Fazenda',
      Woodland: 'Bosque',
      Mine: 'Mina',
      Well: 'Poço',
      'Tidewhisper Sandcastle': 'Castelo de Areia',
      'Dewy House': 'Casa Orvalhada',
      'Nimbus Bed': 'Cama Nimbo',
      'Starfall Hammock': 'Rede Quedestrela',
      'Floral Windmill': 'Moinho de Vento Floral',
      'Carousel Mill': 'Moinho de Carrol',
      'Crafting Table': 'Mesa de Criação',
      'Claw Game Cooker': 'Máquina de Garra Gurmê',
      'Jukebox Dryer': 'Secadora Jukebox',
      'Simmering Pot': 'Panela de Cozimento',
      'Phonolfactory Table': 'Mesa Fonolfatória',
      'Bouncy Brew Keg': 'Saltibarril',
      'Blazing Stove': 'Fogão de Brasa',
      'Pickling Jar': 'Pote de Conserva',
      'Joy Wheel Loom': 'Tear Roda-Gigante',
      'Dance Pad Polisher': 'Polidor de Dança',
      'Aniipod Maker': 'Fábrica de Aniicápsulas',
      'Woodworking Bench': 'Banca de Marcenaria',
      'Chimney Kiln': 'Forno com Chaminé',
      'Heat Furnace': 'Forno de Calor',
      'Cooling Unit': 'Resfriador',
      Sunlamp: 'Lâmpada Solar',
    },
    purchasedPrompt: PURCHASED_RECIPES_TRANSLATIONS['pt-BR'],
    rosterBar: {
      title: 'Aniimos Necessários (Tipagem e Personalidades)',
      totalAniimos: (n, maxAtLevel, stations) => {
        const prefix = typeof stations === 'number' && n < stations ? '~' : '';
        return typeof maxAtLevel === 'number'
          ? `${prefix}${n}/${maxAtLevel} ${n === 1 ? 'Aniimo' : 'Aniimos'}`
          : `${prefix}${n} ${n === 1 ? 'Aniimo' : 'Aniimos'}`;
      },
      minimumNote: (level, maxAtLevel, remaining) =>
        remaining > 0
          ? `Estimativa prática: 1 Aniimo consegue cobrir mais de uma instalação ou tarefa da mesma tipagem (por exemplo, ~3 Aniimos Fiéis já dão conta de 5 instalações e também ajudam na Fazenda). Ainda sobram ~${remaining} espaços livres (de ${maxAtLevel} no Motorhome Nv. ${level}) para reserva, coleta ou batalha.`
          : `Estimativa prática: 1 Aniimo consegue cobrir mais de uma instalação ou tarefa da mesma tipagem (por exemplo, ~3 Aniimos Fiéis já dão conta de 5 instalações e também ajudam na Fazenda). Este plano usa perto do limite de ${maxAtLevel} Aniimos do Motorhome Nv. ${level}.`,
      anyPersonality: 'Qualquer',
      sharedMachinesHint: (stations) => `(cobre ${stations} inst.)`,
      sharedFarmSuffix: (duties) => `+ ${duties} (Fazenda)`,
      filterAbilityHint: (ability) => `Filtrar por ${ability}`,
      clearAbilityFilter: 'Limpar filtro',
      farmlandDuties: {
        Earth: 'cultivar',
        Grass: 'semear',
        Water: 'regar',
      },
    },
    clickMaterialHint: (name) => `Ir para onde faz ${name}`,
  },
  en: {
    headerTitle: 'PRODUCTION HUB',
    headerSubtitle:
      'See what each facility should produce, required materials, and the ideal Aniimo operator for maximum efficiency and profit.',
    profitHeaderSubtitle:
      'See what each facility should craft, required materials, and the ideal Aniimo operator to earn the highest profit in the shortest time.',
    controls: {
      currentLevel: 'Current Level',
      desiredLevel: 'Desired Level',
      maxAniimoLevel: 'Max Aniimo Lv.',
      personalityToggle: 'Ideal Personality',
      personalityActive: 'Active (+20%)',
      personalityOff: 'No bonus',
      analysisModeLabel: 'View',
      modeOptimized: 'Optimized Plan',
      modeByVersion: 'By Level',
      configureMachines: 'Configure Machines',
      resetDefaults: 'Level Defaults',
      seasonToggle: 'Festival Event',
      seasonLocked: 'Available from Lv. 10+',
    },
    cards: {
      activeMachines: 'Active Machines',
      activeMachinesSub: (n) => `${n} ${n === 1 ? 'machine type active' : 'machine types active'}`,
      plannedProducts: 'Planned Products',
      plannedProductsSub: 'Allocated plan recipes',
      totalProduction: 'Total Production',
      totalProductionSub: 'Units produced per hour',
      estimatedProfit: 'Estimated Profit',
      estimatedProfitSub: 'Net coins per hour',
      averageEfficiency: 'Average Efficiency',
      averageEfficiencySub: 'Speed boost over minimum req.',
    },
    filters: {
      title: 'Filters',
      searchPlaceholder: 'Filter product or material...',
      allMachines: 'All machines',
      allVersions: 'All Levels',
      allAbilities: 'All types',
      allPersonalities: 'All personalities',
      noPersonalityFilter: 'No bonus',
      clearFilters: 'Clear filters',
    },
    table: {
      productCol: 'Product',
      materialsCol: 'Required Materials',
      noMaterialsDirect: 'Direct gathering',
      machineCol: 'Machine (Level)',
      productionPerHourCol: 'Output / Hour',
      recommendedAniimoGroup: 'Recommended Aniimo',
      aniimoTypeCol: 'Type',
      aniimoLevelCol: 'Level',
      aniimoPersonalityCol: 'Personality',
      profitPerHourCol: 'Profit / Hour',
      shareCol: 'Share',
      profitUntilCol: (lvl) => `Profit to Lv. ${lvl}`,
      profit24hCol: 'Profit (24h)',
      efficiencyCol: 'Efficiency',
      levelTagPrefix: (lvl) => `Level ${lvl}`,
      levelShort: (lvl) => `Lv. ${lvl}`,
      minLevelHint: (lvl) => `min ${lvl}`,
      noBonusShort: 'No bonus',
      notApplicableProfit: '—',
      internalUseNote: 'Intermediate',
      evolutionUseNote: 'Upgrade',
      expUseNote: 'Aniimo EXP',
      aniipodUseNote: 'Catching',
      unitsShort: 'units',
      inactiveInPlanBadge: 'Inactive in this plan',
      inactiveInPlanProduct: 'No production',
      inactiveInPlanMaterials: 'Inactive in this plan',
      emptyTitle: 'No rows match the active filters',
      emptySubtitle:
        'Adjust the filters above or increase the Motor Home level to unlock additional machines and recipes.',
    },
    summaryBar: {
      title: 'Plan Summary',
      productsCount: (n) => `${n} ${n === 1 ? 'product' : 'products'}`,
      machinesCount: (n) => `${n} ${n === 1 ? 'machine' : 'machines'}`,
      totalProduction: (val) => `Total output: ${val} / h`,
      estimatedProfit: (val) => `Estimated profit: ${val} / h`,
      avgEfficiency: (val) => `Average efficiency: ${val}`,
      recalculateBtn: 'Recalculate Plan',
      recalculatingBtn: 'Calculating...',
      calculatingStage: (idx, total, from, to) =>
        `Optimizing stage ${idx}/${total} (Lv. ${from} → ${to})...`,
      calculatingProfitStage: (level) => `Optimizing max profit (Lv. ${level})...`,
    },
    configModal: {
      title: 'Available Player Machines',
      subtitle:
        'Adjust how many units and which Level of each machine you own. Optimization updates automatically.',
      machineCol: 'Machine',
      countCol: 'Quantity',
      versionCol: 'Max Level',
      personalityNoteCol: 'Ideal Operator',
      applyBtn: 'Apply & Recalculate',
      closeBtn: 'Close',
      resetLevelBtn: 'Restore Level Defaults',
      noVersionsNote: 'Single Level',
    },
    tooltip: {
      operatorReqTitle: 'Generic Operator Requirement',
      genericOperatorNote:
        'Any Aniimo matching this type, at least this level, and the ideal personality reaches this speed.',
      abilityLabel: 'Required type',
      minLevelLabel: 'Recipe minimum level',
      recommendedLevelLabel: 'Recommended level',
      personalityLabel: 'Ideal personality',
      noPersonalityBonusNotice:
        'This facility has no documented personality bonus in the game formulas.',
      efficiencyFormulaLabel: 'Documented speed gain',
      productionCycleLabel: 'Cycle per unit',
      costBreakdownLabel: 'Hourly economics',
      seedAndInputCost: (coins) => `Seed / input costs: -${coins} / h`,
      grossSales: (coins) => `Gross sales: ${coins} / h`,
      netProfit: (coins) => `Net profit: ${coins} / h`,
      planReasonLabel: 'Role in plan',
      machineUnitsAllocated: (busy, total) => `${busy} / ${total} units busy`,
      unverifiedNotice: 'Recipe flagged as unverified in field data; using current table values.',
    },
    abilities: {
      Fire: 'Fire',
      Water: 'Water',
      Wind: 'Wind',
      Earth: 'Earth',
      Dark: 'Dark',
      Ice: 'Ice',
      Light: 'Light',
      Lightning: 'Lightning',
      Artisanship: 'Artisanship',
      Perfumery: 'Perfumery',
      Leisure: 'Leisure',
      Grass: 'Grass',
    },
    personalities: {
      Instinctive: 'Instinctive',
      Energetic: 'Energetic',
      Nimble: 'Nimble',
      Practical: 'Practical',
      Faithful: 'Faithful',
      Tenacious: 'Tenacious',
      Playful: 'Playful',
      Judicious: 'Judicious',
    },
    facilities: {
      Farmland: 'Farmland',
      Woodland: 'Woodland',
      Mine: 'Mine',
      Well: 'Well',
      'Tidewhisper Sandcastle': 'Tidewhisper Sandcastle',
      'Dewy House': 'Dewy House',
      'Nimbus Bed': 'Nimbus Bed',
      'Starfall Hammock': 'Starfall Hammock',
      'Floral Windmill': 'Floral Windmill',
      'Carousel Mill': 'Carousel Mill',
      'Crafting Table': 'Crafting Table',
      'Claw Game Cooker': 'Claw Game Cooker',
      'Jukebox Dryer': 'Jukebox Dryer',
      'Simmering Pot': 'Simmering Pot',
      'Phonolfactory Table': 'Phonolfactory Table',
      'Bouncy Brew Keg': 'Bouncy Brew Keg',
      'Blazing Stove': 'Blazing Stove',
      'Pickling Jar': 'Pickling Jar',
      'Joy Wheel Loom': 'Joy Wheel Loom',
      'Dance Pad Polisher': 'Dance Pad Polisher',
      'Aniipod Maker': 'Aniipod Maker',
      'Woodworking Bench': 'Woodworking Bench',
      'Chimney Kiln': 'Chimney Kiln',
      'Heat Furnace': 'Heat Furnace',
      'Cooling Unit': 'Cooling Unit',
      Sunlamp: 'Sunlamp',
    },
    purchasedPrompt: PURCHASED_RECIPES_TRANSLATIONS.en,
    rosterBar: {
      title: 'Required Aniimos (Types & Personalities)',
      totalAniimos: (n, maxAtLevel, stations) => {
        const prefix = typeof stations === 'number' && n < stations ? '~' : '';
        return typeof maxAtLevel === 'number'
          ? `${prefix}${n}/${maxAtLevel} ${n === 1 ? 'Aniimo' : 'Aniimos'}`
          : `${prefix}${n} ${n === 1 ? 'Aniimo' : 'Aniimos'}`;
      },
      minimumNote: (level, maxAtLevel, remaining) =>
        remaining > 0
          ? `Practical estimate: 1 Aniimo can cover multiple machines or farm duties of the same type (for example, ~3 Faithful Aniimos can handle 5 machines plus Farmland chores). Leaves ~${remaining} free slots (out of ${maxAtLevel} at RV Lv. ${level}) for rest rotations, gathering, or combat.`
          : `Practical estimate: 1 Aniimo can cover multiple machines or farm duties of the same type (for example, ~3 Faithful Aniimos can handle 5 machines plus Farmland chores). Near the ${maxAtLevel}-Aniimo cap unlocked at RV Lv. ${level}.`,
      anyPersonality: 'Any',
      sharedMachinesHint: (stations) => `(covers ${stations} mach.)`,
      sharedFarmSuffix: (duties) => `+ ${duties} (Farm)`,
      filterAbilityHint: (ability) => `Filter by ${ability}`,
      clearAbilityFilter: 'Clear filter',
      farmlandDuties: {
        Earth: 'till soil',
        Grass: 'sow',
        Water: 'water',
      },
    },
    clickMaterialHint: (name) => `Jump to where ${name} is produced`,
  },
};
