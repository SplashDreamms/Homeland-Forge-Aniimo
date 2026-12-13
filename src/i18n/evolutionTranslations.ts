import type { LanguageCode } from '../i18n/translations';
import type {
  PurchasedRecipeId,
  PurchasedRecipeVerdict,
} from '../optimizer/plannerCache';

export interface EvolutionTranslationBundle {
  headerTitle: string;
  headerSubtitle: string;
  currentLevelLabel: string;
  desiredLevelLabel: string;
  objectiveLabel: string;
  objectiveTemplate: (from: number, to: number) => string;
  requirementsHeading: string;
  cards: {
    wood: string;
    coins: string;
    stone: string;
    totalTime: string;
    woodBlocksUnit: string;
    mineralSandUnit: string;
    coinsUnit: string;
    calculating: string;
    unavailable: string;
    unreachable: string;
    ownedLabel: string;
    remainingLabel: string;
    grossLabel: string;
    rawEquivalentLabel: string;
    hoverBreakdownHint: string;
    woodBreakdownTitle: string;
    stoneBreakdownTitle: string;
    clearOwnedTooltip: string;
    coveredComplete: string;
    stageLabel: (step: number) => string;
    directUpgradeTag: string;
    intermediateTag: string;
    inactiveStageTag: string;
    conversionRatioFromPrev: (ratio: number, prevName: string) => string;
    rawBaseTag: string;
    neededToCraftLabel: string;
  };
  foodEnergy: {
    title: string;
    toggleQuestion: string;
    toggleHint: string;
    activeBadge: string;
    inactiveBadge: string;
    noRecipeAvailable: string;
    bestRecipeLabel: string;
    perUnitLabel: (fe: string) => string;
    totalLabel: (total: string, units: number) => string;
    ingredientsPrefix: string;
  };
  farmlands: {
    title: string;
    availablePrefix: string;
    cropCol: string;
    plotsCol: string;
    qtyPerCycleCol: string;
    growTimeCol: string;
    cyclesCol: string;
    totalNeededCol: string;
    emptyMsg: string;
    lockedMsg: string;
  };
  woodlands: {
    title: string;
    availablePrefix: string;
    treeCol: string;
    plotsCol: string;
    woodPerCycleCol: string;
    prodTimeCol: string;
    cyclesCol: string;
    totalWoodCol: string;
    emptyMsg: string;
    lockedMsg: string;
  };
  mines: {
    title: string;
    availablePrefix: string;
    oreCol: string;
    plotsCol: string;
    sandPerCycleCol: string;
    prodTimeCol: string;
    cyclesCol: string;
    totalSandCol: string;
    emptyMsg: string;
    lockedMsg: string;
  };
  summary: {
    title: string;
    cropsCount: (n: number) => string;
    treesCount: (n: number) => string;
    minesCount: (n: number) => string;
    cyclesCount: (n: number) => string;
    stagesInfo: (n: number) => string;
    recalculateBtn: string;
    recalculatingBtn: string;
    calculatingStage: (idx: number, total: number, from: number, to: number) => string;
    customCountsReset: string;
    timeLimitNote: string;
    unreachableNote: (levels: number[]) => string;
    maxLevelNote: string;
  };
  tooltip: {
    whyChosenTitle: string;
    woodBlocksBadge: string;
    woodBlocksDesc: (perCycle: string, total: string, targetsText: string | null) => string;
    mineralSandBadge: string;
    mineralSandDesc: (perCycle: string, total: string, targetsText: string | null) => string;
    finalProductsBadge: string;
    directSaleLabel: string;
    craftedProductLabel: string;
    coinsGenerated: (coins: string) => string;
    coinsPerHour: (rate: string) => string;
    forUpgradeLabel: string;
    environmentNote: (env: string, speedPct: number) => string;
    moreProducts: (n: number) => string;
  };
  profitMode: {
    headerTitle: string;
    headerSubtitle: string;
    objectiveTemplate: (level: number) => string;
    heading: string;
    cards: {
      profitPerHour: string;
      perHourUnit: string;
      profit24h: string;
      coins24hUnit: string;
      topSource: string;
      noProfitStream: string;
      shareFormat: (pct: number, ratePerHour: string) => string;
      goalTime: string;
      goalInputLabel: string;
      shortestTimeBadge: string;
    };
    farmlandsGoalCol: string;
    woodlandsQtyPerCycleCol: string;
    woodlandsTotalGoalCol: string;
    minesQtyPerCycleCol: string;
    minesTotalGoalCol: string;
    calculatingStage: (level: number) => string;
    stageLabel: (level: number) => string;
  };
  purchasedPrompt: PurchasedRecipesTranslationBundle;
}

export interface PurchasedRecipesTranslationBundle {
  badge: string;
  toolbarLabel: (owned: number, total: number) => string;
  toolbarNeedsCheck: (pending: number) => string;
  promptQuestion: (pendingCount: number) => string;
  promptHint: string;
  chooseBtn: string;
  noneBtn: string;
  modalTitle: string;
  modalSubtitle: string;
  selectAllBtn: string;
  selectNoneBtn: string;
  applyBtn: string;
  closeBtn: string;
  emptyUnlockedTitle: string;
  emptyUnlockedBody: string;
  ownedBadge: string;
  excludedBadge: string;
  motorhomeReq: (lvl: number) => string;
  facilityReq: (facility: string, level: number) => string;
  catalogPendingNote: string;
  verdictBadges: Record<PurchasedRecipeVerdict, string>;
  adviceSummaryTitle: (homeLevel: number) => string;
  adviceSummaryRecommended: (names: string[]) => {
    before: string;
    highlight: string;
    after: string;
  };
  adviceSummarySituationalOnly: (names: string[]) => {
    before: string;
    highlight: string;
    after: string;
  };
  adviceSummarySkipAll: string;
  unlocksSoonPrefix: (minLevel: number) => string;
  getRecipeAdvice: (id: PurchasedRecipeId, homeLevel: number) => string;
  recipeNames: Record<
    | 'potato_kvass'
    | 'ginseng_porridge'
    | 'lotion'
    | 'rose_shortbread'
    | 'strawberry_candy'
    | 'flowers_in_a_bottle'
    | 'orange_flower_rice_drink'
    | 'honey_coffee_bread',
    string
  >;
}

export const PURCHASED_RECIPES_TRANSLATIONS: Record<
  LanguageCode,
  PurchasedRecipesTranslationBundle
> = {
  'pt-BR': {
    badge: 'Receitas Compradas',
    toolbarLabel: (owned, total) => `Receitas Compradas (${owned}/${total})`,
    toolbarNeedsCheck: (pending) => `${pending} por verificar`,
    promptQuestion: (pendingCount) =>
      pendingCount === 1
        ? 'Há 1 receita comprada disponível até este nível — você já comprou ela?'
        : `Há ${pendingCount} receitas compradas disponíveis até este nível — você já comprou alguma delas?`,
    promptHint: 'Receitas não marcadas como compradas ficam excluídas do plano.',
    chooseBtn: 'Selecionar receitas',
    noneBtn: 'Não comprei',
    modalTitle: 'Verificar Receitas Compradas',
    modalSubtitle:
      'Marque quais destas receitas da loja (Notas de Fórmula) você já comprou. Apenas as marcadas entram no planejamento.',
    selectAllBtn: 'Marcar todas',
    selectNoneBtn: 'Desmarcar todas',
    applyBtn: 'Aplicar',
    closeBtn: 'Fechar',
    emptyUnlockedTitle: 'Nenhuma receita comprada liberada ainda',
    emptyUnlockedBody:
      'Até este nível do Motorhome nenhuma receita comprável da loja foi desbloqueada ainda (a primeira libera no Nv. 7).',
    ownedBadge: 'Comprada',
    excludedBadge: 'Não comprada',
    motorhomeReq: (lvl) => `Motorhome Nv. ${lvl}+`,
    facilityReq: (facility, level) => `${facility} Nv. ${level}`,
    catalogPendingNote: 'Receita pendente no catálogo',
    verdictBadges: {
      recommended: 'Vale a pena',
      situational: 'Situacional',
      skip: 'Dispensável',
    },
    adviceSummaryTitle: (homeLevel) =>
      `O que compensa comprar no Motorhome Nv. ${homeLevel}`,
    adviceSummaryRecommended: (names) => ({
      before: 'Compra recomendada: ',
      highlight: names.join(', '),
      after: '. As outras receitas listadas rendem menos que opções gratuitas do mesmo nível ou só servem em casos muito específicos.',
    }),
    adviceSummarySituationalOnly: (names) => ({
      before: 'Nenhuma é obrigatória neste nível. Só ',
      highlight: names.join(', '),
      after: ' pode ajudar se você já tiver ou quiser focar nessa instalação específica.',
    }),
    adviceSummarySkipAll:
      'Neste nível nenhuma receita da loja compensa o gasto — as receitas gratuitas já dão mais lucro. Guarde seus recursos.',
    unlocksSoonPrefix: (minLevel) => `Libera no Nv. ${minLevel}`,
    getRecipeAdvice: (id, homeLevel) => {
      switch (id) {
        case 'rose_shortbread':
          return homeLevel <= 7
            ? 'Situacional (dura pouco): só ajuda no Nv. 7 porque ainda faltam receitas melhores na Máquina de Garra. No Nv. 8 já libera Torta de Maçã gratuita que ganha dela.'
            : 'Dispensável: você já tem receitas gratuitas na mesma Máquina de Garra (Torta de Maçã, Biscoitos de Alfazema e Biscoito de Coco) que dão bem mais lucro sem precisar gastar na loja.';
        case 'potato_kvass':
          return 'Dispensável: não compensa em nenhum nível. Receitas gratuitas do próprio Saltibarril (como Garapa, Refresco de Coco e Chocolate Quente de Coco) rendem muito mais usando menos plantação.';
        case 'ginseng_porridge':
          return homeLevel <= 15
            ? 'Vale muito a pena (Nv. 12–15): dispara como a receita mais lucrativa da Panela de Cozimento nessa fase e aumenta bastante a renda da base.'
            : 'Situacional (Nv. 16+): continua sendo a melhor receita da Panela de Cozimento, mas nesse nível suas Fazendas geram mais lucro alimentando o Fogão de Brasa. Só use se já tiver comprado ou quiser focar na Panela.';
        case 'strawberry_candy':
          return homeLevel <= 17
            ? 'Vale a pena (Nv. 16–17): é o melhor doce do Fogão de Brasa até o Nv. 17, antes de liberar a Bomba Cremosa de Morango gratuita.'
            : 'Dispensável (Nv. 18+): a partir do Nv. 18 o próprio Fogão de Brasa libera receitas gratuitas muito melhores (como Bomba Cremosa de Morango), então não vale mais comprar esta.';
        case 'flowers_in_a_bottle':
          return 'Dispensável: nunca compensa comprar. Gasta ingredientes caros (Porcelana e Flores Secas) para dar pouco lucro, enquanto o Brinquedo Trançado gratuito da mesma Mesa de Criação rende bem mais.';
        case 'lotion':
          return homeLevel === 21
            ? 'Vale a pena no Nv. 21: é de longe a melhor receita da Mesa Fonolfatória e aproveita bem Flor de Laranjeira e Coco disponíveis neste nível.'
            : homeLevel < 21
              ? 'Situacional: é a melhor receita da Mesa Fonolfatória, mas disputa Flor de Laranjeira e Coco com receitas mais lucrativas de outras instalações. Só costuma valer a pena por volta do Nv. 21.'
              : 'Situacional (Nv. 22+): embora seja a #1 da Mesa Fonolfatória, ela disputa Flor de Laranjeira e Coco com o Fogão de Brasa (que rende muito mais no Nv. 22+). Só compre se quiser variar sua produção.';
        case 'orange_flower_rice_drink':
          return 'Vale muito a pena (Nv. 22+): é uma das receitas finais mais lucrativas do jogo inteiro e aumenta bastante os ganhos da base.';
        case 'honey_coffee_bread':
          return 'Situacional (receita comprada — Máquina de Garra Nv. 8, requer Nv. 24 para fazer o Mel de Café): o pão vende por um valor alto, mas disputa Grãos de Café e Mel com receitas gratuitas muito fortes (como Molho de Mocha e Suco de Carambola com Mel). Compre só se quiser aproveitar sobras ou usar mais a Máquina de Garra.';
      }
    },
    recipeNames: {
      potato_kvass: 'Kvass de Batata',
      ginseng_porridge: 'Mingau de Ginseng',
      lotion: 'Loção',
      rose_shortbread: 'Bolinhos de Rosa na Chapa',
      strawberry_candy: 'Doce de Morango',
      flowers_in_a_bottle: 'Flores Engarrafadas',
      orange_flower_rice_drink: 'Bebida de Arroz e Flor de Laranjeira',
      honey_coffee_bread: 'Pão de Café com Mel',
    },
  },
  en: {
    badge: 'Purchased Recipes',
    toolbarLabel: (owned, total) => `Purchased Recipes (${owned}/${total})`,
    toolbarNeedsCheck: (pending) => `${pending} to verify`,
    promptQuestion: (pendingCount) =>
      pendingCount === 1
        ? '1 purchased recipe is unlocked by this level — do you own it?'
        : `${pendingCount} purchased recipes are unlocked by this level — have you bought any?`,
    promptHint: 'Recipes left unchecked stay excluded from optimization.',
    chooseBtn: 'Select recipes',
    noneBtn: 'None bought',
    modalTitle: 'Verify Purchased Recipes',
    modalSubtitle:
      'Check which of these shop Formula Notes recipes you already own. Only checked recipes are included in plans.',
    selectAllBtn: 'Select all',
    selectNoneBtn: 'Clear all',
    applyBtn: 'Apply',
    closeBtn: 'Close',
    emptyUnlockedTitle: 'No shop recipes unlocked yet',
    emptyUnlockedBody:
      'No special shop recipes are unlocked at this Motorhome level yet (the first unlocks at RV Lv. 7).',
    ownedBadge: 'Owned',
    excludedBadge: 'Not owned',
    motorhomeReq: (lvl) => `RV Lv. ${lvl}+`,
    facilityReq: (facility, level) => `${facility} Lv. ${level}`,
    catalogPendingNote: 'Recipe pending in catalog',
    verdictBadges: {
      recommended: 'Worth buying',
      situational: 'Situational',
      skip: 'Skip',
    },
    adviceSummaryTitle: (homeLevel) =>
      `What is worth buying at RV Lv. ${homeLevel}`,
    adviceSummaryRecommended: (names) => ({
      before: 'Best buy: ',
      highlight: names.join(', '),
      after: '. Other shop recipes here are beaten by free recipes at this level or only help in niche setups.',
    }),
    adviceSummarySituationalOnly: (names) => ({
      before: 'None are must-buys at this level; only ',
      highlight: names.join(', '),
      after: ' can be useful if you already own it or want to prioritize that specific machine.',
    }),
    adviceSummarySkipAll:
      'None of the shop recipes at this level beat free recipes — save your currency for later tiers.',
    unlocksSoonPrefix: (minLevel) => `Unlocks at Lv. ${minLevel}`,
    getRecipeAdvice: (id, homeLevel) => {
      switch (id) {
        case 'rose_shortbread':
          return homeLevel <= 7
            ? 'Situational (short-lived): only helps at Lv. 7 while the Claw Game Cooker has few options. Free Apple Tart at Lv. 8 quickly replaces it.'
            : 'Skip: free recipes on the exact same Claw Game Cooker (Apple Tart, Lavender Cookies, Coconut Cookie) earn more profit without spending shop currency.';
        case 'potato_kvass':
          return 'Skip: never worth buying. Free Bouncy Brew Keg drinks (like Sugarcane Juice, Coconut Cooler, and Coconut Cocoa) earn far more.';
        case 'ginseng_porridge':
          return homeLevel <= 15
            ? 'Great buy (Lv. 12–15): easily the #1 Simmering Pot recipe in this bracket and gives a big boost to your base income.'
            : 'Situational (Lv. 16+): still #1 on Simmering Pot, but from Lv. 16+ your Farmlands usually earn more feeding Blazing Stove recipes. Only worth it if you already bought it or focus on Simmering Pot.';
        case 'strawberry_candy':
          return homeLevel <= 17
            ? 'Worth buying (Lv. 16–17): best Blazing Stove sweet until free Strawberry Cream Puff unlocks at Lv. 18.'
            : 'Skip (Lv. 18+): from Lv. 18 onward, free Blazing Stove recipes (like Strawberry Cream Puff) make far more profit.';
        case 'flowers_in_a_bottle':
          return 'Skip: never worth buying. Uses expensive Porcelain and Dried Flowers for weak profit compared to free Woven Toy on the same Crafting Table.';
        case 'lotion':
          return homeLevel === 21
            ? 'Worth buying at Lv. 21: by far the #1 Phonolfactory Table recipe and uses spare Orange Flower & Coconut profitably here.'
            : homeLevel < 21
              ? 'Situational: best recipe on Phonolfactory Table, but competes for Orange Flower & Coconut with stronger chains elsewhere. Mainly shines around Lv. 21.'
              : 'Situational (Lv. 22+): #1 on Phonolfactory Table, yet it competes for Orange Flower & Coconut with Blazing Stove (which earns more from Lv. 22+). Only buy if you want extra Phonolfactory output.';
        case 'orange_flower_rice_drink':
          return 'Must-buy endgame pick (Lv. 22+): one of the highest-profit recipes in the entire game and significantly boosts daily income.';
        case 'honey_coffee_bread':
          return 'Situational (purchased recipe — Claw Game Cooker Lv. 8, needs RV Lv. 24 for Coffee Honey): sells high per loaf, yet competes for Coffee Beans and Honey with strong free recipes (Mocha Sauce & Honey Starfruit Juice). Only buy if you want to keep Claw Game Cooker busy with spare coffee/honey.';
      }
    },
    recipeNames: {
      potato_kvass: 'Potato Kvass',
      ginseng_porridge: 'Ginseng Porridge',
      lotion: 'Lotion',
      rose_shortbread: 'Rose Shortbread',
      strawberry_candy: 'Strawberry Candy',
      flowers_in_a_bottle: 'Flowers in a Bottle',
      orange_flower_rice_drink: 'Orange Flower Rice Drink',
      honey_coffee_bread: 'Honey Coffee Bread',
    },
  },
};

export const EVOLUTION_ITEM_PT_NAMES: Record<string, string> = {
  wood_block: 'Bloco de Madeira',
  rough_lumber: 'Madeira Bruta',
  standard_planks: 'Tábuas Simples',
  laminated_beams: 'Vigas Laminadas',
  densified_timber_component: 'Madeira Densificada',
  faux_wood_frame: 'Armação de Imitação de Madeira',
  mineral_sand: 'Areia Mineral',
  coarse_sifted_ore: 'Minério Peneirado Grosso',
  sintered_ore_brick: 'Tijolo de Minério Sinterizado',
  refined_ore: 'Minério Refinado',
  microcrystalline_ore_plate: 'Placa Microcristalina',
  ceramoclast_component: 'Componente Ceramoclástico',
  wheat: 'Trigo',
  quick_wheat: 'Trigo Rápido',
  potato: 'Batata',
  quick_potato: 'Batata Rápida',
  special_potato: 'Batata Especial',
  rice: 'Arroz',
  quick_rice: 'Arroz Rápido',
  soybean: 'Soja',
  rose: 'Rosa',
  cotton: 'Algodão',
  strawberry: 'Morango',
  quick_strawberry: 'Morango Rápido',
  lavender: 'Alfazema',
  sugarcane: 'Cana-de-Açúcar',
  ginseng: 'Ginseng',
  grape: 'Uva',
  premium_wheat: 'Trigo Especial',
  cranberry: 'Oxicoco',
  agave: 'Agave',
  sorghum: 'Sorgo',
  willow_wood: 'Salgueiro',
  bamboo: 'Bambu',
  quick_bamboo: 'Bambu Rápido',
  lemon: 'Lima',
  quick_lemon: 'Lima Rápida',
  cherry_blossom: 'Cerejeira',
  apple: 'Maçã',
  maple_syrup: 'Xarope de Bordo',
  quick_maple_syrup: 'Xarope de Bordo Rápido',
  palm_bark: 'Palmeira',
  chestnut: 'Castanha',
  walnut: 'Nogueira',
  natural_rubber: 'Seringueira',
  coconut: 'Coco',
  quick_coconut: 'Coco Rápido',
  cocoa: 'Cacau',
  orange_flower: 'Flor de Laranjeira',
  // Mine resources
  rock: 'Rocha',
  clay: 'Argila',
  shell: 'Concha',
  copper_ore: 'Minério de Cobre',
  quartz_ore: 'Minério de Quartzo',
  gem: 'Gema',
  // Crafted intermediates & final products
  wheatmeal: 'Farinha de Trigo',
  refined_flour: 'Farinha Refinada',
  tofu: 'Tofu',
  dried_bean_curd: 'Tofu Seco',
  milled_rice: 'Arroz Beneficiado',
  lavender_powder: 'Pó de Alfazema',
  rice_drink: 'Bebida de Arroz',
  ginseng_powder: 'Pó de Ginseng',
  coconut_oil: 'Óleo de Coco',
  cocoa_powder: 'Cacau em Pó',
  coconut_milk: 'Leite de Coco',
  potato_chips: 'Batata Frita',
  dried_lemon_slices: 'Fatias de Limão Secas',
  dried_cherry_blossom: 'Flor de Cerejeira Seca',
  dried_apple_slices: 'Fatias de Maçã Secas',
  dried_strawberries: 'Morangos Desidratados',
  nuts: 'Mix de Castanhas',
  dried_ginseng: 'Ginseng Seco',
  dried_grapes: 'Uvas Passas',
  shredded_coconut: 'Coco Ralado',
  dried_cranberries: 'Oxicocos Desidratados',
  dried_flowers: 'Flores Secas',
  dried_orange_flower: 'Flor de Laranjeira Seca',
  agave_fiber: 'Fibra de Agave',
  gold_dust: 'Pó de Ouro',
  bread: 'Pão',
  premium_bread: 'Pão Especial',
  roasted_soybeans: 'Soja Torrada',
  maple_candy_roasted_potatoes: 'Batatas Assadas com Doce de Bordo',
  apple_tart: 'Torta de Maçã',
  rose_shortbread: 'Bolinhos de Rosa na Chapa',
  lavender_cookies: 'Biscoitos de Alfazema',
  apple_candy: 'Doce de Maçã',
  grape_candy: 'Doce de Uva',
  caramel_nut_chips: 'Castanhas Caramelizadas',
  maple_candy_star: 'Estrela Doce de Bordo',
  coconut_cookie: 'Biscoito de Coco',
  flower_bread: 'Pão de Flor',
  berry_chocolate_coconut_pudding: 'Pudim de Coco com Chocolate e Frutas Vermelhas',
  premium_berry_chocolate_coconut_pudding: 'Pudim de Coco com Chocolate e Frutas Vermelhas Especial',
  wood_sculpture: 'Escultura de Madeira',
  bamboo_ware: 'Utensílio de Bambu',
  river_washed_stones: 'Pedras de Rio',
  premium_river_washed_stones: 'Pedras Lavadas pelo Rio Especiais',
  pottery: 'Cerâmica',
  porcelain: 'Porcelana',
  wind_chime: 'Sino dos Ventos',
  advanced_wind_chime: 'Sino de Vento Avançado',
  star_wish_lantern: 'Lanterna dos Desejos',
  gemstone_dust: 'Pó de Gema',
  advanced_gemstone_dust: 'Poeira de Gemas Especial',
  rose_freshener: 'Aromatizador de Rosa',
  premium_rose_freshener: 'Desodorizador de Rosas Especial',
  bouquet: 'Buquê de Flores',
  shell_ornament: 'Ornamento de Concha',
  lavender_sachet: 'Sachê de Alfazema',
  dream_catcher: 'Filtro dos Sonhos',
  rubber_duck: 'Patínho de Borracha',
  pearl_necklace: 'Colar de Pérolas',
  woven_toy: 'Brinquedo Trançado',
  flowers_in_a_bottle: 'Flores Engarrafadas',
  dye: 'Corante',
  doll: 'Boneca',
  plain_rice_porridge: 'Mingau de Arroz',
  rose_concentrate: 'Concentrado de Rosa',
  rock_candy: 'Açúcar Derretido',
  strawberry_jam: 'Geleia de Morango',
  maple_candy_apple_jam: 'Geleia de Maçã ao Ácer',
  chestnut_puree: 'Purê de Castanha',
  grape_jam: 'Geleia de Uva',
  ginseng_porridge: 'Mingau de Ginseng',
  maple_sugar_chunk: 'Torrão de Açúcar de Bordo',
  malt_sugar: 'Maltose',
  cocoa_spread: 'Pasta de Cacau',
  cranberry_jam: 'Geleia de Cranberry',
  agave_syrup: 'Xarope de Agave',
  potato_starch: 'Amido de Batata',
  bamboo_joss_stick: 'Incenso de Bambu',
  rose_incense: 'Incenso de Rosa',
  cherry_incense: 'Incenso de Cerejeira',
  lavender_incense: 'Incenso de Alfazema',
  lemon_incense: 'Incenso de Limão',
  advanced_lemon_incense: 'Incenso de Limão Avançado',
  herbal_ginseng_aroma: 'Aroma Herbal de Ginseng',
  soap: 'Sabonete Artesanal',
  premium_soap: 'Sabão Especial',
  orange_flower_incense: 'Incenso de Flor de Laranjeira',
  mixed_perfume: 'Perfume Misto',
  lotion: 'Loção',
  coconut_milk_lotion: 'Loção de Leite de Coco',
  orange_flower_skin_balm: 'Bálsamo de Flor de Laranjeira',
  gold_dust_sachet: 'Sachê de Pó de Ouro',
  premium_mixed_perfume: 'Perfume Misto Especial',
  wheat_tea: 'Chá de Trigo',
  toasted_rice_green_tea: 'Chá Verde com Arroz Torrado',
  potato_kvass: 'Kvass de Batata',
  strawberry_juice: 'Suco de Morango',
  apple_juice: 'Suco de Maçã',
  sugarcane_juice: 'Garapa',
  grape_juice: 'Suco de Uva',
  ginseng_water: 'Água de Ginseng',
  grape_lemon_drink: 'Bebida de Uva com Limão',
  walnut_milk: 'Leite de Nozes',
  cranberry_juice: 'Suco de Oxicoco',
  coconut_cooler: 'Refresco de Coco',
  agave_drink: 'Bebida de Agave',
  hot_cocoa: 'Chocolate Quente',
  coconut_cocoa: 'Chocolate Quente de Coco',
  orange_flower_dew: 'Néctar de Flor de Laranjeira',
  orange_flower_rice_drink: 'Bebida de Arroz e Flor de Laranjeira',
  honey_coffee_bread: 'Pão de Café com Mel',
  soy_sauce_fried_rice: 'Arroz Frito com Molho de Soja',
  creamy_potato_soup: 'Sopa Cremosa de Batata',
  cherry_blossom_rice_ball: 'Bolinho de Arroz e Cerejeira',
  premium_potato_soup: 'Sopa de Batata Especial',
  tanghulu: 'Tanghulu',
  soy_sauce_tofu: 'Tofu ao Molho Shoyu',
  sugar_roasted_chestnuts: 'Castanhas Caramelizadas',
  steamed_vermicelli_roll: 'Rolinhos de Arroz Vaporizados',
  ginseng_chestnut_cake: 'Bolo de Ginseng e Castanha',
  walnut_cake: 'Bolo de Nozes',
  jello: 'Gelatina Floral',
  strawberry_candy: 'Doce de Morango',
  rich_grape_compote: 'Compota Rica de Uva',
  premium_jello: 'Gelatina Especial',
  strawberry_cream_puff: 'Bomba Cremosa de Morango',
  cranberry_chocolate: 'Chocolate de Oxicoco',
  shredded_coconut_cake: 'Bolo de Coco Ralado',
  cranberry_soft_cake: 'Bolo Macio de Oxicoco',
  soy_sauce: 'Molho de Soja',
  salted_cherry_blossom: 'Flor de Cerejeira Salgada',
  sweet_rice_drink: 'Bebida Doce de Arroz',
  cider_vinegar: 'Vinagre de Maçã',
  premium_sweet_rice_wine: 'Vinho de Arroz Doce Especial',
  rice_vinegar: 'Vinagre de Arroz',
  salted_lemon: 'Limão em Conserva',
  premium_salted_lemon: 'Limão em Conserva Premium',
  candied_strawberries: 'Morangos Cristalizados',
  candied_orange_flower: 'Flor de Laranjeira Cristalizada',
  sorghum_fermented_mash: 'Fermentado de Sorgo',
  cotton_thread: 'Fio de Algodão',
  cotton_fabric: 'Tecido de Algodão',
  palm_rope: 'Corda de Palmeira',
  dyed_cotton_fabric: 'Tecido de Algodão Tingido',
  growth_bud: 'Broto de Crescimento',
  growth_flower: 'Flor de Crescimento',
  growth_fruit: 'Fruto de Crescimento',
  well_water: 'Água de Poço',
  quick_well_water: 'Água de Poço Rápida',
  fresh_water: 'Água Doce',
  quick_fresh_water: 'Água Doce Rápida',
  deep_rock_spring_water: 'Água de Nascente Profunda',
  quick_deep_rock_spring_water: 'Água de Nascente Rápida',
  natural_mineral_spring_water: 'Água Mineral Natural',
  quick_natural_mineral_spring_water: 'Água Mineral Rápida',
  snowmelt_cold_spring: 'Fonte Fria do Degelo',
  quick_snowmelt_cold_spring: 'Fonte Gélida do Degelo Rápido',
  sea_salt: 'Sal Marinho',
  quick_sea_salt: 'Sal Marinho Rápido',
  pearl: 'Pérola',
  aromathyst: 'Arometista',
  quick_aromathyst: 'Arometista Rápida',
  wool: 'Lã',
  quick_wool: 'Lã Rápida',
  petals: 'Pétalas',
  quick_petals: 'Pétala Rápida',
  star: 'Estrela',
  gold_speck_cap: 'Boné Salpicado de Ouro',
  scales: 'Escamas',
  quick_scales: 'Escamas Rápidas',
  woolen_yarn: 'Novelo de Lã',
  wool_fabric: 'Tecido de Lã',
  aniipod: 'Aniicápsula',
  aniipod_pro: 'Aniicápsula Pro',
  aniipod_mega: 'Aniicápsula Mega',
  moondew_radish: 'Rabanete Orvalho da Lua',
  waxing_moon_pepper: 'Pimenta Lua Crescente',
  roasted_waxing_moon_pepper: 'Pimenta Lua Crescente Assada',
  moondew_radish_slices: 'Fatias de Rabanete Orvalho da Lua',
  umbral_hot_pot: 'Panelada Umbral',
  umbral_sweet_and_spicy_sauce: 'Molho Agridoce Umbral',
  umbral_pickle: 'Conserva Umbral',
  harvest_platter: 'Travessa da Colheita',
  ice_pine: 'Agulhas de Pinheiro',
  little_ginger: 'Gengibrezinho',
  frutas_sino_de_gelo: 'Fruta Sino de Gelo',
  pine_needle_ginger_candy: 'Doce de Gengibre com Agulhas de Pinheiro',
  pine_needle_ginger_tea: 'Chá de Gengibre com Agulhas de Pinheiro',
  pine_needle_wreath: 'Guirlanda de Agulhas de Pinheiro',
  cedarwood_incense: 'Incenso de Cedro',
  gingerbread_base: 'Base de Pão de Gengibre',
  pine_needle_gingerbread_house: 'Casa de Pão de Gengibre com Agulhas de Pinheiro',
  pine_needle_dye: 'Corante de Agulhas de Pinheiro',
  pine_needle_coaster: 'Porta-copo de Agulha de Pinheiro',
  ginger_dye: 'Corante de Gengibre',
  gingerbread_man_stocking: 'Meia do Homem de Pão de Gengibre',
  gingerbread_man: 'Homem de Pão de Gengibre',
  ginger_yellow_scarf: 'Cachecol Amarelo Gengibre',
  starfruit: 'Carambola',
  honey: 'Mel',
  honey_balm: 'Bálsamo de Mel',
  shimmering_conch_shards: 'Fragmentos da Concha Cintilante',
  quick_shimmering_conch_shards: 'Fragmentos da Concha Cintilante Rápido',
  shimmering_conch_sand: 'Areia Fina da Concha Cintilante',
  shimmering_conch_powder: 'Pó da Concha Cintilante',
  sorghum_flour: 'Farinha de Sorgo',
  silver_ore: 'Minério de Prata',
  bright_silver_powder: 'Pó de Prata Brilhante',
  coffee_fruit: 'Frutos de Café',
  coffee_beans: 'Grãos de Café',
  ground_coffee: 'Café Moído',
  sisal_plush_mat: 'Tapete Felpudo de Sisal',
  shimmering_conch_shawl: 'Xale da Concha Cintilante',
  premium_shimmering_conch_shawl: 'Xale da Concha Cintilante Especial',
  shimmering_conch_cushion: 'Almofada da Concha Cintilante',
  red_sorghum_rice_drink: 'Bebida de Arroz de Sorgo Vermelho',
  sweet_cone: 'Casquinha Doce',
  quick_sweet_cone: 'Cone Rápido',
  sugar_core_sweet_cone: 'Casquinha Doce de Centro Açucarado',
  cocoa_sweet_cone: 'Casquinha Doce de Cacau',
  iced_americano: 'Americano Gelado',
  honey_starfruit_juice: 'Suco de Carambola com Mel',
  mocha_sauce: 'Molho de Mocha',
  crystal_jelly: 'Gelatina de Cristal',
  savory_crystal_jelly_salad: 'Salada de Gelatina de Cristal Temperada',
  coffee_honey: 'Mel de Café',
  salt_preserved_starfruit: 'Carambola em Conserva de Sal',
  dried_starfruit: 'Carambola Desidratada',
  sorghum_porridge: 'Mingau de Sorgo',
  orange_flower_syrup: 'Xarope de Flor de Laranjeira',
  starfruit_jam: 'Geleia de Carambola',
  star_diamond: 'Diamante Estelar',
  pearl_face_cream: 'Creme Facial de Pérola',
  pearl_powder: 'Pó de Pérola',
  quicksilver_springstone: 'Pedra da Fonte Prateada',
  premium_quicksilver_springstone: 'Pedra da Fonte Prateada Especial',
  glitter_powder: 'Pó Brilhante',
  orange_flower_scented_mat: 'Tapete Perfumado de Flor de Laranjeira',
  quick_cocoa: 'Cacau Rápido',
  starfruit_bread: 'Pão de Carambola Seca',
  cocoa_sorghum_cookies: 'Biscoitos de Sorgo e Cacau',
};

export const EVOLUTION_TRANSLATIONS: Record<LanguageCode, EvolutionTranslationBundle> = {
  'pt-BR': {
    headerTitle: 'ROTA DE EVOLUÇÃO',
    headerSubtitle:
      'Acompanhe tudo o que falta para evoluir seu Motorhome — materiais, cultivos, minérios e tempo até o nível desejado.',
    currentLevelLabel: 'Nível Atual',
    desiredLevelLabel: 'Nível Desejado',
    objectiveLabel: 'Objetivo',
    objectiveTemplate: (from, to) =>
      `Evoluir o Motor Home do nível ${from} para o nível ${to}.`,
    requirementsHeading: 'Requisitos de Evolução',
    cards: {
      wood: 'BLOCO DE MADEIRA',
      coins: 'MOEDA DO LAR',
      stone: 'AREIA MINERAL',
      totalTime: 'TEMPO TOTAL',
      woodBlocksUnit: 'Blocos de Madeira',
      mineralSandUnit: 'Areia Mineral',
      coinsUnit: 'Moedas do Lar',
      calculating: 'Calculando...',
      unavailable: 'Dados indisponíveis',
      unreachable: 'Inalcançável',
      ownedLabel: 'Já possuo',
      remainingLabel: 'Faltam',
      grossLabel: 'Total bruto',
      rawEquivalentLabel: 'Equivalente bruto',
      hoverBreakdownHint: 'Clique para detalhar etapas e informar o que já possui',
      woodBreakdownTitle: 'Todas as Etapas da Madeira (1–6)',
      stoneBreakdownTitle: 'Todas as Etapas da Pedra (1–6)',
      clearOwnedTooltip: 'Zerar estoque informado',
      coveredComplete: 'Completo!',
      stageLabel: (step) => `Etapa ${step}`,
      directUpgradeTag: 'Exigido na evolução',
      intermediateTag: 'Etapa de refino',
      inactiveStageTag: 'Não exigido neste nível',
      conversionRatioFromPrev: (ratio, prevName) => `1 = ${ratio}× ${prevName}`,
      rawBaseTag: 'Recurso base extraído',
      neededToCraftLabel: 'Produzir',
    },
    foodEnergy: {
      title: 'Comida de Aniimo',
      toggleQuestion: 'Incluir fabricação de comida de Aniimo no plano?',
      toggleHint:
        'Fabrica até 297 unidades da melhor receita de comida de Aniimo desbloqueada no seu Motorhome.',
      activeBadge: 'Ativo · 297×',
      inactiveBadge: 'Inativo',
      noRecipeAvailable: 'Nenhuma receita de comida de Aniimo desbloqueada neste nível.',
      bestRecipeLabel: 'Melhor receita do nível',
      perUnitLabel: (fe) => `+${fe} Comida de Aniimo/un.`,
      totalLabel: (total, units) => `${units}× = ${total} Comida de Aniimo`,
      ingredientsPrefix: 'Ingredientes',
    },
    farmlands: {
      title: 'Plano de Produção — Fazenda',
      availablePrefix: 'Fazendas Disponíveis',
      cropCol: 'Plantação',
      plotsCol: 'Plots',
      qtyPerCycleCol: 'Quant. / Ciclo',
      growTimeCol: 'Tempo de Prod.',
      cyclesCol: 'Ciclos',
      totalNeededCol: 'Total Necessário',
      emptyMsg:
        'O otimizador exato não alocou cultivos na Fazenda para os parâmetros selecionados.',
      lockedMsg: 'Nenhuma Fazenda disponível com a quantidade atual (0 lotes).',
    },
    woodlands: {
      title: 'Plano de Produção — Bosque',
      availablePrefix: 'Bosques Disponíveis',
      treeCol: 'Árvore',
      plotsCol: 'Plots',
      woodPerCycleCol: 'Madeira / Ciclo',
      prodTimeCol: 'Tempo de Prod.',
      cyclesCol: 'Ciclos',
      totalWoodCol: 'Total de Madeira',
      emptyMsg:
        'O otimizador exato não alocou árvores no Bosque para os parâmetros selecionados.',
      lockedMsg:
        'O Bosque desbloqueia no nível 2 do Motor Home (ou aumente a quantidade disponível).',
    },
    mines: {
      title: 'Plano de Produção — Minas',
      availablePrefix: 'Minas Disponíveis',
      oreCol: 'Minério',
      plotsCol: 'Plots',
      sandPerCycleCol: 'Areia / Ciclo',
      prodTimeCol: 'Tempo de Prod.',
      cyclesCol: 'Ciclos',
      totalSandCol: 'Total de Areia',
      emptyMsg:
        'O otimizador exato não alocou extrações na Mina para os parâmetros selecionados.',
      lockedMsg:
        'A Mina desbloqueia no nível 3 do Motor Home (ou aumente a quantidade disponível).',
    },
    summary: {
      title: 'Resumo do Plano',
      cropsCount: (n) => `${n} ${n === 1 ? 'plantação diferente' : 'plantações diferentes'}`,
      treesCount: (n) => `${n} ${n === 1 ? 'tipo de árvore' : 'tipos de árvores'}`,
      minesCount: (n) => `${n} ${n === 1 ? 'tipo de minério' : 'tipos de minérios'}`,
      cyclesCount: (n) => `${n} ${n === 1 ? 'ciclo de produção' : 'ciclos de produção'}`,
      stagesInfo: (n) => `${n} ${n === 1 ? 'etapa' : 'etapas'}`,
      recalculateBtn: 'Recalcular Plano',
      recalculatingBtn: 'Calculando...',
      calculatingStage: (idx, total, from, to) =>
        `Calculando etapa ${idx}/${total} (Nível ${from} → ${to})...`,
      customCountsReset: 'Restaurar padrão do nível',
      timeLimitNote: 'Solução aproximada / limite de tempo atingido em parte das etapas.',
      unreachableNote: (levels) =>
        `Custos dos níveis ${levels.join(', ')} não podem ser alcançados com as instalações atuais.`,
      maxLevelNote: 'O catálogo oficial possui custos verificados até o nível 25.',
    },
    tooltip: {
      whyChosenTitle: 'Por que foi escolhido neste plano',
      woodBlocksBadge: 'Blocos de Madeira',
      woodBlocksDesc: (perCycle, total, targetsText) =>
        targetsText
          ? `Gera ${total} Blocos de Madeira (${perCycle}/ciclo) para fabricar ${targetsText}.`
          : `Gera ${total} Blocos de Madeira (${perCycle}/ciclo) para a evolução.`,
      mineralSandBadge: 'Areia Mineral',
      mineralSandDesc: (perCycle, total, targetsText) =>
        targetsText
          ? `Gera ${total} Areias Minerais (${perCycle}/ciclo) para fabricar ${targetsText}.`
          : `Gera ${total} Areias Minerais (${perCycle}/ciclo) para a evolução.`,
      finalProductsBadge: 'Produto Final e Moedas',
      directSaleLabel: 'Venda direta',
      craftedProductLabel: 'Produto final',
      coinsGenerated: (coins) => `gera ${coins} Moedas do Lar`,
      coinsPerHour: (rate) => `${rate}/h`,
      forUpgradeLabel: 'Reservado diretamente para os requisitos da evolução.',
      environmentNote: (env, speedPct) => `Cultivado sem ${env} (${speedPct}% da velocidade).`,
      moreProducts: (n) => `+${n} ${n === 1 ? 'outro produto' : 'outros produtos'}`,
    },
    profitMode: {
      headerTitle: 'ROTA DE LUCRO',
      headerSubtitle:
        'Maximize seu ganho de Moedas do Lar por hora com as melhores plantações, extrações e receitas do seu nível atual.',
      objectiveTemplate: (level) =>
        `Acumular o máximo de Moedas do Lar no menor tempo possível (Motorhome Nv. ${level}).`,
      heading: 'Resumo de Lucro',
      cards: {
        profitPerHour: 'LUCRO / HORA',
        perHourUnit: 'Moedas / Hora',
        profit24h: 'LUCRO EM 24 HORAS',
        coins24hUnit: 'Moedas em 24h',
        topSource: 'MAIOR FONTE DE LUCRO',
        noProfitStream: 'Nenhuma fonte ativa',
        shareFormat: (pct, ratePerHour) => `${pct.toFixed(0)}% · ${ratePerHour}/h`,
        goalTime: 'TEMPO P/ META DE MOEDAS',
        goalInputLabel: 'Meta',
        shortestTimeBadge: 'Menor tempo',
      },
      farmlandsGoalCol: 'Total p/ Meta',
      woodlandsQtyPerCycleCol: 'Qtd. / Ciclo',
      woodlandsTotalGoalCol: 'Total p/ Meta',
      minesQtyPerCycleCol: 'Qtd. / Ciclo',
      minesTotalGoalCol: 'Total p/ Meta',
      calculatingStage: (level) => `Otimizando lucro máximo (Nível ${level})...`,
      stageLabel: (level) => `Motorhome Nv. ${level}`,
    },
    purchasedPrompt: PURCHASED_RECIPES_TRANSLATIONS['pt-BR'],
  },
  en: {
    headerTitle: 'EVOLUTION ROUTE',
    headerSubtitle:
      'Track everything needed to upgrade your Motorhome — materials, crops, ores, and estimated time to your target level.',
    currentLevelLabel: 'Current Level',
    desiredLevelLabel: 'Desired Level',
    objectiveLabel: 'Objective',
    objectiveTemplate: (from, to) =>
      `Upgrade Motor Home from level ${from} to level ${to}.`,
    requirementsHeading: 'Evolution Requirements',
    cards: {
      wood: 'WOOD BLOCK',
      coins: 'HOME COIN',
      stone: 'MINERAL SAND',
      totalTime: 'TOTAL TIME',
      woodBlocksUnit: 'Wood Blocks',
      mineralSandUnit: 'Mineral Sand',
      coinsUnit: 'Home Coins',
      calculating: 'Calculating...',
      unavailable: 'Unavailable',
      unreachable: 'Unreachable',
      ownedLabel: 'Owned',
      remainingLabel: 'Remaining',
      grossLabel: 'Gross total',
      rawEquivalentLabel: 'Raw equivalent',
      hoverBreakdownHint: 'Click to inspect stages and set owned stock',
      woodBreakdownTitle: 'All Wood Stages (1–6)',
      stoneBreakdownTitle: 'All Stone & Ore Stages (1–6)',
      clearOwnedTooltip: 'Clear owned stock',
      coveredComplete: 'Covered!',
      stageLabel: (step) => `Stage ${step}`,
      directUpgradeTag: 'Upgrade requirement',
      intermediateTag: 'Refinement step',
      inactiveStageTag: 'Not needed at this tier',
      conversionRatioFromPrev: (ratio, prevName) => `1 = ${ratio}× ${prevName}`,
      rawBaseTag: 'Extracted base resource',
      neededToCraftLabel: 'Need',
    },
    foodEnergy: {
      title: 'Food Energy',
      toggleQuestion: 'Include Food Energy crafting in plan?',
      toggleHint:
        'Crafts up to 297 units of the unlocked recipe at your RV level giving the most Food Energy.',
      activeBadge: 'Active · 297×',
      inactiveBadge: 'Off',
      noRecipeAvailable: 'No Food Energy recipe unlocked at this level.',
      bestRecipeLabel: 'Best recipe at level',
      perUnitLabel: (fe) => `+${fe} Food Energy/unit`,
      totalLabel: (total, units) => `${units}× = ${total} Food Energy`,
      ingredientsPrefix: 'Ingredients',
    },
    farmlands: {
      title: 'Production Plan — Farmlands',
      availablePrefix: 'Available Farmlands',
      cropCol: 'Crop',
      plotsCol: 'Plots',
      qtyPerCycleCol: 'Qty / Cycle',
      growTimeCol: 'Grow Time',
      cyclesCol: 'Cycles',
      totalNeededCol: 'Total Needed',
      emptyMsg:
        'The exact optimizer did not allocate Farmland crops for the selected configuration.',
      lockedMsg: 'No Farmland plots active with current count (0 plots).',
    },
    woodlands: {
      title: 'Production Plan — Woodlands',
      availablePrefix: 'Available Woodlands',
      treeCol: 'Tree',
      plotsCol: 'Plots',
      woodPerCycleCol: 'Wood / Cycle',
      prodTimeCol: 'Prod. Time',
      cyclesCol: 'Cycles',
      totalWoodCol: 'Total Wood',
      emptyMsg:
        'The exact optimizer did not allocate Woodland trees for the selected configuration.',
      lockedMsg:
        'Woodlands unlock at Motor Home Level 2 (or increase the available plot count).',
    },
    mines: {
      title: 'Production Plan — Mines',
      availablePrefix: 'Available Mines',
      oreCol: 'Resource',
      plotsCol: 'Plots',
      sandPerCycleCol: 'Sand / Cycle',
      prodTimeCol: 'Prod. Time',
      cyclesCol: 'Cycles',
      totalSandCol: 'Total Sand',
      emptyMsg:
        'The exact optimizer did not allocate Mine extractions for the selected configuration.',
      lockedMsg:
        'Mines unlock at Motor Home Level 3 (or increase the available plot count).',
    },
    summary: {
      title: 'Plan Summary',
      cropsCount: (n) => `${n} ${n === 1 ? 'crop type' : 'different crops'}`,
      treesCount: (n) => `${n} ${n === 1 ? 'tree type' : 'tree types'}`,
      minesCount: (n) => `${n} ${n === 1 ? 'mine resource' : 'mine resources'}`,
      cyclesCount: (n) => `${n} production ${n === 1 ? 'cycle' : 'cycles'}`,
      stagesInfo: (n) => `${n} ${n === 1 ? 'stage' : 'stages'}`,
      recalculateBtn: 'Recalculate Plan',
      recalculatingBtn: 'Calculating...',
      calculatingStage: (idx, total, from, to) =>
        `Solving stage ${idx}/${total} (Lv. ${from} → ${to})...`,
      customCountsReset: 'Reset level defaults',
      timeLimitNote: 'Heuristic or solver time limit reached on one or more stages.',
      unreachableNote: (levels) =>
        `Level(s) ${levels.join(', ')} cannot be reached with current facilities.`,
      maxLevelNote: 'Verified upgrade costs cover up to Motor Home Level 25.',
    },
    tooltip: {
      whyChosenTitle: 'Why the optimizer chose this',
      woodBlocksBadge: 'Wood Blocks',
      woodBlocksDesc: (perCycle, total, targetsText) =>
        targetsText
          ? `Produces ${total} Wood Blocks (${perCycle}/cycle) to craft ${targetsText}.`
          : `Produces ${total} Wood Blocks (${perCycle}/cycle) for the upgrade.`,
      mineralSandBadge: 'Mineral Sand',
      mineralSandDesc: (perCycle, total, targetsText) =>
        targetsText
          ? `Produces ${total} Mineral Sand (${perCycle}/cycle) to craft ${targetsText}.`
          : `Produces ${total} Mineral Sand (${perCycle}/cycle) for the upgrade.`,
      finalProductsBadge: 'Final Product & Coins',
      directSaleLabel: 'Direct sale',
      craftedProductLabel: 'Final product',
      coinsGenerated: (coins) => `generates ${coins} Home Coins`,
      coinsPerHour: (rate) => `${rate}/h`,
      forUpgradeLabel: 'Reserved directly for the Motor Home upgrade requirements.',
      environmentNote: (env, speedPct) => `Grown without ${env} (${speedPct}% speed).`,
      moreProducts: (n) => `+${n} more ${n === 1 ? 'product' : 'products'}`,
    },
    profitMode: {
      headerTitle: 'PROFIT ROUTE',
      headerSubtitle:
        'Maximize your Home Coins earned per hour using the best crops, extractions, and recipes unlocked at your current level.',
      objectiveTemplate: (level) =>
        `Accumulate as many Home Coins as fast as possible (Motor Home Lv. ${level}).`,
      heading: 'Profit Overview',
      cards: {
        profitPerHour: 'PROFIT / HOUR',
        perHourUnit: 'Coins / Hour',
        profit24h: '24-HOUR PROFIT',
        coins24hUnit: 'Coins in 24h',
        topSource: 'TOP PROFIT SOURCE',
        noProfitStream: 'No active stream',
        shareFormat: (pct, ratePerHour) => `${pct.toFixed(0)}% · ${ratePerHour}/h`,
        goalTime: 'TIME TO COIN GOAL',
        goalInputLabel: 'Goal',
        shortestTimeBadge: 'Fastest ETA',
      },
      farmlandsGoalCol: 'Goal Total',
      woodlandsQtyPerCycleCol: 'Qty / Cycle',
      woodlandsTotalGoalCol: 'Goal Total',
      minesQtyPerCycleCol: 'Qty / Cycle',
      minesTotalGoalCol: 'Goal Total',
      calculatingStage: (level) => `Optimizing max profit (Lv. ${level})...`,
      stageLabel: (level) => `Motor Home Lv. ${level}`,
    },
    purchasedPrompt: PURCHASED_RECIPES_TRANSLATIONS.en,
  },
};
