export type LanguageCode = 'en' | 'pt-BR';

export type ObjectiveId =
  | 'accumulate_money'
  | 'upgrade_motorhome';

export interface LanguageOption {
  code: LanguageCode;
  shortLabel: string;
  label: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', shortLabel: 'EN', label: 'EN — English' },
  { code: 'pt-BR', shortLabel: 'PT-BR', label: 'PT-BR — Português' },
];

export const OBJECTIVE_IDS: ObjectiveId[] = [
  'accumulate_money',
  'upgrade_motorhome',
];

export interface EventNoticeParts {
  prefix: string;
  eventName: string;
  middle: string;
  dateRange: string;
  suffix: string;
}

export interface LockedNoticeParts {
  prefix: string;
  levelRequirement: string;
  suffix: string;
}

export type HomeCraftItemId =
  | 'aniipod'
  | 'aniipod_pro'
  | 'aniipod_mega'
  | 'growth_bud'
  | 'growth_flower'
  | 'growth_fruit';

export interface TranslationBundle {
  title: string;
  subtitle: string;
  languageAriaLabel: string;
  motorhomeLevelTitle: string;
  levelPrefix: string;
  objectiveTitle: string;
  objectives: Record<ObjectiveId, string>;
  objectiveDescriptions: Record<ObjectiveId, string>;
  eventRecipesTitle: string;
  eventRecipesHelper: string;
  eventNotice: EventNoticeParts;
  eventLockedNotice: LockedNoticeParts;
  eventPlotsLabel: string;
  eventPlotsReserveHint: string;
  eventPinePlotsName: string;
  eventGingerPlotsName: string;
  eventPinePlotMeta: string;
  eventGingerPlotMeta: string;
  eventPlotPerBatchShort: string;
  starWishPriorityQuestion: string;
  starWishPriorityInfoAria: string;
  starWishPriorityTooltip: {
    title: string;
    body: string;
    motorhome: string;
    balance: string;
    event: string;
    footer: string;
  };
  starWishPriorityOptions: {
    prioritize_motorhome: { label: string; fullLabel: string; hint: string };
    balance: { label: string; fullLabel: string; hint: string };
    prioritize_event: { label: string; fullLabel: string; hint: string };
  };
  extraCraftTitle: string;
  aniipodsTitle: string;
  aniipodsHelper: string;
  aniipodsLockedNotice: LockedNoticeParts;
  growthFruitsTitle: string;
  growthFruitsHelper: string;
  growthFruitsLockedNotice: LockedNoticeParts;
  foodEnergyTitle: string;
  foodEnergyHelper: string;
  foodEnergyPreviewText: (recipeName: string, units: number, perUnit: string, total: string) => string;
  craftSelectHint: string;
  craftUnlockShort: (level: number) => string;
  craftOptionNames: Record<HomeCraftItemId, string>;
  craftOptionShortNames: Record<HomeCraftItemId, string>;
  generateButton: string;
  artworkAlt: string;
}

export const TRANSLATIONS: Record<LanguageCode, TranslationBundle> = {
  en: {
    title: 'HOMELAND FORGE',
    subtitle: 'Plan • Craft • Optimize',
    languageAriaLabel: 'Select language',
    motorhomeLevelTitle: 'Motorhome Level',
    levelPrefix: 'Level',
    objectiveTitle: 'Objective',
    objectives: {
      accumulate_money: 'Accumulate Money',
      upgrade_motorhome: 'Upgrade Motorhome',
    },
    objectiveDescriptions: {
      accumulate_money: 'Maximizes net Home Coins earned per hour.',
      upgrade_motorhome: 'Plans materials, crops, and time for the next level.',
    },
    eventRecipesTitle: 'Event Recipes',
    eventRecipesHelper: 'Include active events.',
    eventNotice: {
      prefix: 'The ',
      eventName: 'Starfrost Ode',
      middle: ' event runs from ',
      dateRange: 'December 10, 2026 to January 20, 2027',
      suffix: '.',
    },
    eventLockedNotice: {
      prefix: 'Event items available from ',
      levelRequirement: 'Level 10',
      suffix: ' and above.',
    },
    eventPlotsLabel: 'Reserved Event Plots',
    eventPlotsReserveHint: 'Obligatorily reserved · 8/plot every 40 min.',
    eventPinePlotsName: 'Frostpine Needles',
    eventGingerPlotsName: 'Baby Ginger',
    eventPinePlotMeta: 'Woodland · 8/plot · 40m',
    eventGingerPlotMeta: 'Farmland · 8/plot · 40m',
    eventPlotPerBatchShort: 'plots',
    starWishPriorityQuestion: 'Star Wish priority',
    starWishPriorityInfoAria: 'Explain Star Wish priority',
    starWishPriorityTooltip: {
      title: 'How Star Wish shares your machines',
      body: 'Sets which voting tree and crafting plan the optimizer picks relative to your Motorhome:',
      motorhome: 'Picks the tree with the least disruption to Motorhome machines and upgrades.',
      balance: 'Aims for a middle ground between event tickets and main progression.',
      event: 'Picks the tree with the highest tickets, even using Motorhome machines.',
      footer: 'You can change this anytime inside the Star Wish tab.',
    },
    starWishPriorityOptions: {
      prioritize_motorhome: {
        label: 'Motorhome',
        fullLabel: 'Prioritize Motorhome',
        hint: 'Protects Motorhome machines and upgrade resources.',
      },
      balance: {
        label: 'Balanced',
        fullLabel: 'Balance Both',
        hint: 'Splits production between Motorhome and event.',
      },
      prioritize_event: {
        label: 'Event',
        fullLabel: 'Prioritize Event',
        hint: 'Focuses on maximizing Star Wish tickets.',
      },
    },
    extraCraftTitle: 'Extra',
    aniipodsTitle: 'Craft Aniipods?',
    aniipodsHelper: 'Choose which Aniipods to craft.',
    aniipodsLockedNotice: {
      prefix: 'Aniipod Maker unlocks from ',
      levelRequirement: 'Level 3',
      suffix: ' and above.',
    },
    growthFruitsTitle: 'Growth Fruits?',
    growthFruitsHelper: 'Choose which growth fruits to craft.',
    growthFruitsLockedNotice: {
      prefix: 'Dance Pad Polisher unlocks from ',
      levelRequirement: 'Level 2',
      suffix: ' and above.',
    },
    foodEnergyTitle: 'Craft Aniimo Food?',
    foodEnergyHelper: 'Craft 297× of your best unlocked Food Energy recipe.',
    foodEnergyPreviewText: (recipeName, units, perUnit, total) =>
      `${units}× ${recipeName} (${perUnit}/ea · ${total} total)`,
    craftSelectHint: 'Which ones?',
    craftUnlockShort: (level) => `Lv. ${level}+`,
    craftOptionNames: {
      aniipod: 'Aniipod',
      aniipod_pro: 'Aniipod Pro',
      aniipod_mega: 'Aniipod Mega',
      growth_bud: 'Growth Bud',
      growth_flower: 'Growth Flower',
      growth_fruit: 'Growth Fruit',
    },
    craftOptionShortNames: {
      aniipod: 'Standard',
      aniipod_pro: 'Pro',
      aniipod_mega: 'Mega',
      growth_bud: 'Bud',
      growth_flower: 'Flower',
      growth_fruit: 'Fruit',
    },
    generateButton: 'Generate Best Plan',
    artworkAlt: 'Open illustrated fantasy journal with cottage windmill, botanical leaves, inkwell, and quill',
  },
  'pt-BR': {
    title: 'HOMELAND FORGE',
    subtitle: 'Planeje • Crie • Otimize',
    languageAriaLabel: 'Selecionar idioma',
    motorhomeLevelTitle: 'Nível do Motorhome',
    levelPrefix: 'Nível',
    objectiveTitle: 'Objetivo',
    objectives: {
      accumulate_money: 'Acumular Dinheiro',
      upgrade_motorhome: 'Melhorar Motorhome',
    },
    objectiveDescriptions: {
      accumulate_money: 'Maximiza o ganho líquido de Moedas do Lar por hora.',
      upgrade_motorhome: 'Calcula recursos, cultivos e tempo para evoluir de nível.',
    },
    eventRecipesTitle: 'Receitas de Evento',
    eventRecipesHelper: 'Incluir eventos ativos.',
    eventNotice: {
      prefix: 'O evento ',
      eventName: 'Ode ao Gelo Estelar',
      middle: ' vai de ',
      dateRange: '10 de dezembro de 2026 até 20 de janeiro de 2027',
      suffix: '.',
    },
    eventLockedNotice: {
      prefix: 'Os itens do evento são liberados a partir do ',
      levelRequirement: 'Nível 10',
      suffix: '.',
    },
    eventPlotsLabel: 'Plots Reservados do Evento',
    eventPlotsReserveHint: 'Reservados obrigatoriamente · 8/plot a cada 40 min.',
    eventPinePlotsName: 'Agulhas de Pinheiro',
    eventGingerPlotsName: 'Gengibrezinho',
    eventPinePlotMeta: 'Bosque · 8/plot · 40m',
    eventGingerPlotMeta: 'Fazenda · 8/plot · 40m',
    eventPlotPerBatchShort: 'plots',
    starWishPriorityQuestion: 'Prioridade do Desejo Celeste',
    starWishPriorityInfoAria: 'Entender a prioridade do Desejo Celeste',
    starWishPriorityTooltip: {
      title: 'Como o evento divide suas instalações',
      body: 'Define qual árvore de votação recomendar em relação à produção do seu Motorhome:',
      motorhome: 'Escolhe a árvore que menos atrapalha as instalações e melhorias do Motorhome.',
      balance: 'Busca um meio-termo entre tickets do evento e avanço do Motorhome.',
      event: 'Escolhe a árvore que dá mais tickets, mesmo usando instalações do Motorhome.',
      footer: 'Você pode alterar essa escolha quando quiser na aba Desejo Celeste.',
    },
    starWishPriorityOptions: {
      prioritize_motorhome: {
        label: 'Motorhome',
        fullLabel: 'Priorizar Motorhome',
        hint: 'Preserva instalações e recursos do Motorhome.',
      },
      balance: {
        label: 'Equilíbrio',
        fullLabel: 'Equilibrar ambos',
        hint: 'Divide a produção entre Motorhome e evento.',
      },
      prioritize_event: {
        label: 'Evento',
        fullLabel: 'Priorizar Evento',
        hint: 'Maximiza os tickets do Desejo Celeste.',
      },
    },
    extraCraftTitle: 'Extra',
    aniipodsTitle: 'Fabricar Aniicápsulas?',
    aniipodsHelper: 'Escolha quais Aniicápsulas deseja fabricar.',
    aniipodsLockedNotice: {
      prefix: 'O Fabricador de Aniicápsulas só libera a partir do ',
      levelRequirement: 'Nível 3',
      suffix: '.',
    },
    growthFruitsTitle: 'Frutinhas de Crescimento?',
    growthFruitsHelper: 'Escolha quais frutinhas deseja fabricar.',
    growthFruitsLockedNotice: {
      prefix: 'O Polidor de Dança só libera a partir do ',
      levelRequirement: 'Nível 2',
      suffix: '.',
    },
    foodEnergyTitle: 'Fabricar comida de Aniimo?',
    foodEnergyHelper: 'Fabrica até 297× da melhor receita de comida de Aniimo.',
    foodEnergyPreviewText: (recipeName, units, perUnit, total) =>
      `${units}× ${recipeName} (${perUnit}/un. · ${total} total)`,
    craftSelectHint: 'Quais delas?',
    craftUnlockShort: (level) => `Nv. ${level}+`,
    craftOptionNames: {
      aniipod: 'Aniicápsula',
      aniipod_pro: 'Aniicápsula Pro',
      aniipod_mega: 'Aniicápsula Mega',
      growth_bud: 'Broto de Crescimento',
      growth_flower: 'Flor de Crescimento',
      growth_fruit: 'Fruto de Crescimento',
    },
    craftOptionShortNames: {
      aniipod: 'Comum',
      aniipod_pro: 'Pro',
      aniipod_mega: 'Mega',
      growth_bud: 'Broto',
      growth_flower: 'Flor',
      growth_fruit: 'Fruto',
    },
    generateButton: 'Gerar Melhor Plano',
    artworkAlt: 'Diário de fantasia aberto com ilustração de casa com moinho, folhagens, tinteiro e pena',
  },
};
