import type { LanguageCode } from './translations';
import { MACHINE_PLANNER_TRANSLATIONS } from './machinePlannerTranslations';
import type { MapConflict, NodePlacementStatus, ThermalEnv, ThermalGroupKind } from '../optimizer/synergyMap';

export interface SynergyMapTranslationBundle {
  headerTitle: string;
  headerSubtitle: string;
  controls: {
    currentLevel: string;
    desiredLevel: string;
    stageLabel: string;
    stageOption: (from: number, to: number) => string;
    maxAniimoLevel: string;
    personalityToggle: string;
    personalityActive: string;
    personalityOff: string;
    seasonToggle: string;
    seasonLocked: string;
    recalculateBtn: string;
    recalculatingBtn: string;
    resetLayoutBtn: string;
  };
  summary: {
    clustersLabel: string;
    clustersSub: (emitters: number) => string;
    positionedLabel: string;
    positionedSub: (total: number) => string;
    synergiesLabel: string;
    synergiesSub: (overlaps: number) => string;
    conflictsLabel: string;
    conflictsSub: (reposition: number) => string;
    efficiencyLabel: string;
    efficiencySub: string;
  };
  map: {
    clusterHeading: (index: number, total: number) => string;
    hint: string;
    legendScorching: string;
    legendWarm: string;
    legendCooling: string;
    legendAdequate: string;
    legendOverlap: string;
    legendConflict: string;
    overlapPill: (net: string) => string;
    uncoveredAlertTitle: string;
    uncoveredAlertBody: (count: number) => string;
    noThermalNeededTitle: string;
    noThermalNeededNote: string;
    dragTip: string;
    rotateBtn: string;
    nudgeLabel: string;
    resetClusterBtn: string;
    resetNodeBtn: string;
  };
  howToRead: {
    toggleTitle: string;
    subtitle: string;
    stepsTitle: string;
    stepsBody: string;
    efficiencyTitle: string;
    efficiencyBody: string;
    overlapTitle: string;
    overlapBody: string;
    footprintTitle: string;
    footprintBody: string;
  };
  duties: {
    sectionTitle: string;
    sectionSubtitle: string;
    cols: {
      facility: string;
      quantity: string;
      product: string;
      aniimo: string;
      reason: string;
    };
    groupTitles: Record<ThermalGroupKind, string>;
    groupDescriptions: Record<ThermalGroupKind, string>;
    levelBadge: (lvl: number) => string;
    personalityBonusTag: (name: string) => string;
    directSellReason: string;
    evolutionReason: string;
    expReason: string;
    aniipodReason: string;
    intermediateReason: string;
    uncoveredPenaltyNote: (env: string, pct: number) => string;
    selectRowHint: string;
    emptyTable: string;
  };
  details: {
    title: string;
    closeBtn: string;
    facilityVersion: (v: string) => string;
    singleVersion: string;
    producingLabel: string;
    emitterLabel: string;
    coordinatesLabel: string;
    ingredientsLabel: string;
    noIngredients: string;
    cycleTimeLabel: string;
    recommendedAniimoLabel: string;
    noAniimoRequired: string;
    thermalBalanceLabel: string;
    requiredEnvLabel: string;
    receivedEnvLabel: string;
    emittedEnvLabel: string;
    coveredUnitsLabel: (n: number) => string;
    noThermalRequirement: string;
    noThermalCoverage: string;
    speedImpactLabel: string;
    reasonLabel: string;
    stretchedCycleLabel: string;
    conflictBannerTitle: string;
    statuses: Record<NodePlacementStatus, string>;
  };
  climateFree: {
    sectionTitle: string;
    sectionSubtitle: string;
    totalBadge: (count: number) => string;
    noClimateBadge: string;
    placementTip: string;
  };
  envNames: Record<ThermalEnv | 'Canceled' | 'Conflict', string>;
  facilities: Record<string, string>;
  abilities: Record<string, string>;
  personalities: Record<string, string>;
  jobNames: Record<string, string>;
}

const EXTRA_FACILITIES_PT: Record<string, string> = {
  ...MACHINE_PLANNER_TRANSLATIONS['pt-BR'].facilities,
  'Heat Furnace': 'Forno de Calor',
  'Cooling Unit': 'Resfriador',
  Sunlamp: 'Lâmpada Solar',
};

const EXTRA_FACILITIES_EN: Record<string, string> = {
  ...MACHINE_PLANNER_TRANSLATIONS.en.facilities,
  'Heat Furnace': 'Heat Furnace',
  'Cooling Unit': 'Cooling Unit',
  Sunlamp: 'Sunlamp',
};

export const SYNERGY_MAP_TRANSLATIONS: Record<LanguageCode, SynergyMapTranslationBundle> = {
  'pt-BR': {
    headerTitle: 'MAPA DE CLIMAS',
    headerSubtitle:
      'Posicione emissores térmicos e instalações nas zonas de clima ideais — e confira as fazendinhas que operam sem clima.',
    controls: {
      currentLevel: 'Nível Atual',
      desiredLevel: 'Nível Desejado',
      stageLabel: 'Etapa',
      stageOption: (from, to) => `Nv. ${from} → Nv. ${to}`,
      maxAniimoLevel: 'Nível Máx. Aniimo',
      personalityToggle: 'Personalidade Ideal',
      personalityActive: 'Ativa (+20%)',
      personalityOff: 'Sem bônus',
      seasonToggle: 'Evento Festival',
      seasonLocked: 'Disponível a partir do Nv. 10',
      recalculateBtn: 'Recalcular Mapa',
      recalculatingBtn: 'Calculando...',
      resetLayoutBtn: 'Restaurar Posições Ideais',
    },
    summary: {
      clustersLabel: 'Núcleos Térmicos',
      clustersSub: (emitters) => `${emitters} emissor(es) ativos no plano`,
      positionedLabel: 'Posicionadas Corretamente',
      positionedSub: (total) => `de ${total} instalações e emissores`,
      synergiesLabel: 'Sinergias Térmicas',
      synergiesSub: (overlaps) =>
        overlaps > 0 ? `${overlaps} em sobreposição combinada` : 'Auras 9×9 aproveitadas',
      conflictsLabel: 'Conflitos Detectados',
      conflictsSub: (reposition) =>
        reposition > 0 ? `${reposition} precisa(m) reposicionar` : 'Posicionamento perfeito',
      efficiencyLabel: 'Eficiência Térmica',
      efficiencySub: 'Rendimento das zonas climáticas',
    },
    map: {
      clusterHeading: (index, total) => `Núcleo Térmico ${index} de ${total}`,
      hint: 'Arraste os blocos para testar posições ou clique para inspecionar e ajustar.',
      legendScorching: 'Calor Intenso',
      legendWarm: 'Afável',
      legendCooling: 'Resfriamento / Frio',
      legendAdequate: 'Luz Adequada',
      legendOverlap: 'Sobreposição',
      legendConflict: 'Conflito / Inválido',
      overlapPill: (net) => `Sobreposição: ${net}`,
      uncoveredAlertTitle: 'Instalações Térmicas em Temperatura Ambiente (Sem Emissor)',
      uncoveredAlertBody: (count) =>
        `${count} instalação(ões) operam fora de emissor neste nível — culturas de Frio ou Afável mantêm 80% de velocidade e Congelante ou Calor Intenso mantêm 50%.`,
      noThermalNeededTitle: 'Nenhuma Instalação Dependente de Clima Neste Nível',
      noThermalNeededNote:
        'Para a etapa selecionada, nenhuma Fazenda, Bosque, Castelo de Areia, Rede Estrela Cadente ou Moinho Floral depende de Forno de Calor, Lâmpada Solar ou Resfriador.',
      dragTip: 'Arraste na grade (0,25)',
      rotateBtn: 'Girar 90°',
      nudgeLabel: 'Ajuste Fino',
      resetClusterBtn: 'Restaurar Núcleo',
      resetNodeBtn: 'Posição Original',
    },
    howToRead: {
      toggleTitle: 'Como ler este mapa · Regras de Cobertura Térmica',
      subtitle: 'Degraus de temperatura, sobreposição 9×9 e impacto no tempo',
      stepsTitle: 'Degraus de Temperatura (-2 a +2)',
      stepsBody:
        'Congelante (-2), Resfriamento (-1), Sem emissor / Temp. Ambiente (0), Afável (+1) e Calor Intenso (+2). Adequado é separado e exige uma Lâmpada Solar.',
      efficiencyTitle: 'Rendimento e Tempo de Cultivo',
      efficiencyBody:
        '100% no clima ideal, 80% a 1 degrau de distância (ex.: Rosa leva 50m em vez de 40m antes da rega), 50% a 2 degraus e 20% além disso. Cultivos de Frio/Afável sem emissor rodam a 80% e Congelante/Calor Intenso a 50%.',
      overlapTitle: 'Soma em Sobreposições',
      overlapBody:
        'As temperaturas se somam onde duas áreas se cruzam (limitadas entre -2 e +2): Calor Intenso (+2) + Resfriamento (-1) = Afável (+1); Afável (+1) + Resfriamento (-1) = Temp. Ambiente (0). Mantenha outros emissores fora do par planejado.',
      footprintTitle: 'Áreas 9×9 e Encaixe de 0,25',
      footprintBody:
        'Unidade de Resfriamento ocupa 2×2; Fornalha Térmica e Lâmpada Solar ocupam 1×1. Cada uma cobre 9×9 ao redor do centro, conta como coberta se tocar qualquer parte do terreno e encaixa em passos de 0,25.',
    },
    duties: {
      sectionTitle: 'O QUE CADA INSTALAÇÃO DEVE FAZER',
      sectionSubtitle:
        'Apenas Fazendas, Bosques e instalações influenciadas por Forno de Calor, Lâmpada Solar e Resfriador.',
      cols: {
        facility: 'Instalação',
        quantity: 'Qtd.',
        product: 'Produto',
        aniimo: 'Aniimo Recomendado',
        reason: 'Motivo',
      },
      groupTitles: {
        scorching: 'Calor Intenso',
        warm: 'Afável',
        cooling: 'Resfriamento',
        adequate: 'Luz Adequada',
        neutral: 'Sem Influência Térmica',
      },
      groupDescriptions: {
        scorching: 'Requer Forno de Calor em Calor Intenso (9×9).',
        warm: 'Requer Afável ou sobreposição balanceada.',
        cooling: 'Requer Resfriador (Frio / Congelante).',
        adequate: 'Requer iluminação direta da Lâmpada Solar (9×9).',
        neutral: 'Sem exigência térmica.',
      },
      levelBadge: (lvl) => `Nv. ${lvl}`,
      personalityBonusTag: (name) => `Personalidade: ${name} (+20%)`,
      directSellReason: 'Venda direta de moedas no mercado da Homeland.',
      evolutionReason: 'Material essencial para evoluir o Motor Home.',
      expReason: 'Gera EXP para evoluir seus Aniimos.',
      aniipodReason: 'Produz Aniicápsulas.',
      intermediateReason: 'Insumo intermediário da cadeia.',
      uncoveredPenaltyNote: (env, pct) => `Sem cobertura de ${env} (${pct}% de velocidade).`,
      selectRowHint: 'Clique para destacar no mapa',
      emptyTable: 'Nenhuma instalação térmica neste núcleo.',
    },
    details: {
      title: 'Inspeção da Instalação',
      closeBtn: 'Fechar',
      facilityVersion: (v) => `Versão ${v}`,
      singleVersion: 'Versão única',
      producingLabel: 'Produto Recomendado',
      emitterLabel: 'Emissor de Zona Térmica (9×9)',
      coordinatesLabel: 'Posição',
      ingredientsLabel: 'Ingredientes',
      noIngredients: 'Cultivo / coleta direta',
      cycleTimeLabel: 'Ciclo',
      recommendedAniimoLabel: 'Aniimo Recomendado (Tipagem & Nível)',
      noAniimoRequired: 'Não exige operador Aniimo dedicado.',
      thermalBalanceLabel: 'Influência Térmica & Sinergia',
      requiredEnvLabel: 'Clima Exigido',
      receivedEnvLabel: 'Clima Recebido',
      emittedEnvLabel: 'Zona Emitida',
      coveredUnitsLabel: (n) => `Cobrindo ${n} instalação(ões) neste núcleo`,
      noThermalRequirement: 'Sem requisito climático',
      noThermalCoverage: 'Fora de zona térmica',
      speedImpactLabel: 'Rendimento Espacial',
      reasonLabel: 'Motivo',
      stretchedCycleLabel: 'Ciclo Ajustado',
      conflictBannerTitle: 'Conflito Detectado',
      statuses: {
        optimal_synergy: 'Sinergia Térmica Ideal',
        overlap_synergy: 'Sinergia por Sobreposição',
        neutral_ok: 'Emissor Posicionado',
        uncovered: 'Fora de Emissor (Temp. Ambiente)',
        wrong_climate: 'Clima Desajustado',
        thermal_canceled: 'Sobreposição → Temp. Ambiente (0)',
        collision: 'Colisão com Outra Instalação',
        out_of_bounds: 'Fora dos Limites',
        unplaced: 'Sem Cobertura de Emissor',
        storage: 'Ponto Central',
      },
    },
    climateFree: {
      sectionTitle: 'Fazendas & Cultivos Sem Dependência de Clima',
      sectionSubtitle:
        'Estas instalações do plano não precisam de Forno de Calor, Lâmpada Solar ou Resfriador — posicione-as livremente fora dos núcleos térmicos para não esquecer nenhuma.',
      totalBadge: (count) => `${count} ${count === 1 ? 'unidade' : 'unidades'}`,
      noClimateBadge: 'Sem Clima',
      placementTip: 'Pode ficar em qualquer espaço livre fora das zonas 9×9.',
    },
    envNames: {
      Scorching: 'Calor Intenso',
      Warm: 'Afável',
      Cool: 'Resfriamento',
      Freeze: 'Congelante',
      Adequate: 'Luz Adequada',
      Canceled: 'Temp. Ambiente (0)',
      Conflict: 'Conflito',
    },
    facilities: EXTRA_FACILITIES_PT,
    abilities: MACHINE_PLANNER_TRANSLATIONS['pt-BR'].abilities,
    personalities: MACHINE_PLANNER_TRANSLATIONS['pt-BR'].personalities,
    jobNames: {
      Reclaiming: 'Preparo',
      Sowing: 'Plantio',
      Watering: 'Rega',
      Collecting: 'Colheita',
      Reaping: 'Ceifa',
      Logging: 'Corte',
    },
  },
  en: {
    headerTitle: 'CLIMATE MAP',
    headerSubtitle:
      'Position thermal emitters and facilities in their ideal climate zones — plus view plots that run without climate dependency.',
    controls: {
      currentLevel: 'Current Level',
      desiredLevel: 'Desired Level',
      stageLabel: 'Stage',
      stageOption: (from, to) => `Lv. ${from} → Lv. ${to}`,
      maxAniimoLevel: 'Max Aniimo Lv.',
      personalityToggle: 'Ideal Personality',
      personalityActive: 'Active (+20%)',
      personalityOff: 'No bonus',
      seasonToggle: 'Festival Event',
      seasonLocked: 'Available from Lv. 10+',
      recalculateBtn: 'Recalculate Map',
      recalculatingBtn: 'Calculating...',
      resetLayoutBtn: 'Restore Optimal Positions',
    },
    summary: {
      clustersLabel: 'Thermal Clusters',
      clustersSub: (emitters) => `${emitters} active climate emitter(s)`,
      positionedLabel: 'Properly Positioned',
      positionedSub: (total) => `of ${total} thermal units & emitters`,
      synergiesLabel: 'Active Synergies',
      synergiesSub: (overlaps) =>
        overlaps > 0 ? `${overlaps} via combined overlap` : '9×9 influence zones active',
      conflictsLabel: 'Detected Conflicts',
      conflictsSub: (reposition) =>
        reposition > 0 ? `${reposition} need repositioning` : 'Zero placement conflicts',
      efficiencyLabel: 'Thermal Efficiency',
      efficiencySub: 'Climate coverage yield',
    },
    map: {
      clusterHeading: (index, total) => `Thermal Cluster ${index} of ${total}`,
      hint: 'Drag blocks to test placement or click any unit to inspect and fine-tune.',
      legendScorching: 'Scorching',
      legendWarm: 'Warm',
      legendCooling: 'Cool / Freeze',
      legendAdequate: 'Adequate Light',
      legendOverlap: 'Overlap',
      legendConflict: 'Conflict',
      overlapPill: (net) => `Overlap: ${net}`,
      uncoveredAlertTitle: 'Climate Crops Running Uncovered (Room Temp)',
      uncoveredAlertBody: (count) =>
        `${count} climate-dependent unit(s) run without an emitter at this level — Cool/Warm crops manage 80% speed and Freeze/Scorching manage 50% speed.`,
      noThermalNeededTitle: 'No Climate-Dependent Facilities Needed at This Level',
      noThermalNeededNote:
        'For the selected stage, no Farmlands, Woodlands, Tidewhisper Sandcastles, Starfall Hammocks, or Floral Windmills require Heat Furnace, Sunlamp, or Cooling Unit coverage.',
      dragTip: 'Drag on grid (0.25 step)',
      rotateBtn: 'Rotate 90°',
      nudgeLabel: 'Fine Nudge',
      resetClusterBtn: 'Reset Cluster',
      resetNodeBtn: 'Original Spot',
    },
    howToRead: {
      toggleTitle: 'How to read this · Environment Coverage',
      subtitle: 'Temperature steps, 9×9 overlaps, and grow-time scaling',
      stepsTitle: 'Temperature Steps (-2 to +2)',
      stepsBody:
        'Freeze (-2), Cool (-1), no building / Room temp (0), Warm (+1), Scorching (+2). Adequate is separate and requires a Sunlamp.',
      efficiencyTitle: 'Efficiency & Grow Time',
      efficiencyBody:
        '100% at target climate, 80% one step away (e.g. a Rose takes 50m instead of 40m before watering), 50% two steps away, and 20% beyond that. Uncovered Cool/Warm crops run at 80% and Freeze/Scorching at 50%.',
      overlapTitle: 'Overlapping Zones Add Up',
      overlapBody:
        'Temperatures add where two buildings overlap (capped at -2 and +2): Scorching (+2) + Cool (-1) = Warm (+1); Warm (+1) + Cool (-1) = Room temp (0). Keep any other emitter clear of planned pairs.',
      footprintTitle: '9×9 Areas & Quarter-Tile Snap',
      footprintBody:
        'Cooling Unit is 2×2; Heat Furnace and Sunlamp are 1×1. Each covers a centered 9×9 area, counts a plot if any part overlaps, and snaps to 0.25 tiles.',
    },
    duties: {
      sectionTitle: 'WHAT EACH FACILITY SHOULD DO',
      sectionSubtitle:
        'Only Farmlands, Woodlands, and facilities influenced by Heat Furnace, Sunlamp, and Cooling Unit.',
      cols: {
        facility: 'Facility',
        quantity: 'Count',
        product: 'Producing',
        aniimo: 'Recommended Aniimo',
        reason: 'Reason',
      },
      groupTitles: {
        scorching: 'Scorching',
        warm: 'Warm',
        cooling: 'Cooling',
        adequate: 'Adequate Light',
        neutral: 'Neutral',
      },
      groupDescriptions: {
        scorching: 'Requires direct Heat Furnace Scorching coverage (9×9).',
        warm: 'Requires Warm heat or balanced Furnace + Cooling overlap.',
        cooling: 'Requires Cooling Unit coverage (Cool / Freeze).',
        adequate: 'Requires Sunlamp lighting inside a 9×9 area.',
        neutral: 'No climate requirement.',
      },
      levelBadge: (lvl) => `Lv. ${lvl}`,
      personalityBonusTag: (name) => `Personality: ${name} (+20%)`,
      directSellReason: 'Sells directly for Home Coins.',
      evolutionReason: 'Required for Motor Home upgrade.',
      expReason: 'Generates Aniimo EXP.',
      aniipodReason: 'Crafts Aniipods.',
      intermediateReason: 'Intermediate crafting material.',
      uncoveredPenaltyNote: (env, pct) => `Running without ${env} coverage (${pct}% speed).`,
      selectRowHint: 'Click to highlight on cluster map',
      emptyTable: 'No thermal facilities in this cluster.',
    },
    details: {
      title: 'Facility Inspection',
      closeBtn: 'Close',
      facilityVersion: (v) => `Version ${v}`,
      singleVersion: 'Single version',
      producingLabel: 'Recommended Product',
      emitterLabel: 'Thermal Zone Emitter (9×9)',
      coordinatesLabel: 'Position',
      ingredientsLabel: 'Ingredients',
      noIngredients: 'Direct growing / gathering',
      cycleTimeLabel: 'Cycle',
      recommendedAniimoLabel: 'Recommended Aniimo (Type & Level)',
      noAniimoRequired: 'No dedicated Aniimo operator required.',
      thermalBalanceLabel: 'Thermal Influence & Synergy',
      requiredEnvLabel: 'Required Climate',
      receivedEnvLabel: 'Received Climate',
      emittedEnvLabel: 'Emitted Zone',
      coveredUnitsLabel: (n) => `Covering ${n} facility unit(s) in this cluster`,
      noThermalRequirement: 'No thermal requirement',
      noThermalCoverage: 'Outside thermal coverage',
      speedImpactLabel: 'Spatial Yield',
      reasonLabel: 'Reason',
      stretchedCycleLabel: 'Effective Cycle',
      conflictBannerTitle: 'Placement Conflict',
      statuses: {
        optimal_synergy: 'Optimal Thermal Synergy',
        overlap_synergy: 'Overlap Synergy Active',
        neutral_ok: 'Emitter Positioned',
        uncovered: 'Uncovered (Room Temp)',
        wrong_climate: 'Climate Mismatch',
        thermal_canceled: 'Overlap → Room temp (0)',
        collision: 'Overlapping Facility',
        out_of_bounds: 'Out of Bounds',
        unplaced: 'No Emitter Available',
        storage: 'Central Hub',
      },
    },
    climateFree: {
      sectionTitle: 'Climate-Free Farms & Plots',
      sectionSubtitle:
        'These active plan facilities do not depend on Heat Furnace, Sunlamp, or Cooling Unit — place them freely outside thermal clusters so none are forgotten.',
      totalBadge: (count) => `${count} ${count === 1 ? 'plot' : 'plots'}`,
      noClimateBadge: 'Climate-Free',
      placementTip: 'Can be placed anywhere outside 9×9 thermal zones.',
    },
    envNames: {
      Scorching: 'Scorching',
      Warm: 'Warm',
      Cool: 'Cool',
      Freeze: 'Freeze',
      Adequate: 'Adequate',
      Canceled: 'Room temp (0)',
      Conflict: 'Conflict',
    },
    facilities: EXTRA_FACILITIES_EN,
    abilities: MACHINE_PLANNER_TRANSLATIONS.en.abilities,
    personalities: MACHINE_PLANNER_TRANSLATIONS.en.personalities,
    jobNames: {
      Reclaiming: 'Reclaim',
      Sowing: 'Sow',
      Watering: 'Water',
      Collecting: 'Collect',
      Reaping: 'Reap',
      Logging: 'Log',
    },
  },
};

export function formatConflictText(
  conflict: MapConflict,
  t: SynergyMapTranslationBundle,
  resolveProductNameFn: (id: string) => string,
): string {
  const facName = t.facilities[conflict.facility] ?? conflict.facility;
  const prod = conflict.itemId ? ` (${resolveProductNameFn(conflict.itemId)})` : '';
  const exp = conflict.expectedEnv ? t.envNames[conflict.expectedEnv] : '';
  const act = conflict.actualEnv ? t.envNames[conflict.actualEnv] : '';

  if (conflict.kind === 'collision') {
    return `${facName}${prod}: ${t.details.statuses.collision}`;
  }
  if (conflict.kind === 'out_of_bounds') {
    return `${facName}${prod}: ${t.details.statuses.out_of_bounds}`;
  }
  if (conflict.kind === 'unplaced') {
    return `${facName}${prod}: ${t.details.statuses.unplaced}`;
  }
  if (conflict.kind === 'thermal_canceled') {
    return `${facName}${prod}: ${t.details.statuses.thermal_canceled}`;
  }
  if (conflict.kind === 'wrong_climate') {
    return `${facName}${prod}: ${exp} vs ${act}`;
  }
  return `${facName}${prod}: ${t.details.statuses.uncovered} (${exp})`;
}

export function formatDutyReason(params: {
  rawReason: string;
  profitKind: 'direct_coin' | 'intermediate' | 'evolution' | 'aniimo_exp' | 'aniipod' | 'utility';
  language: LanguageCode;
  t: SynergyMapTranslationBundle;
  resolveProductNameFn: (id: string) => string;
}): string {
  const { rawReason, profitKind, language, t, resolveProductNameFn } = params;
  const lower = rawReason.toLowerCase();

  if (language === 'en') {
    if (rawReason.trim()) return rawReason;
  }

  const parts: string[] = [];

  if (lower.includes('sells directly')) {
    parts.push(t.duties.directSellReason);
  }
  if (lower.includes('level-up')) {
    parts.push(t.duties.evolutionReason);
  }
  if (profitKind === 'aniimo_exp') {
    parts.push(t.duties.expReason);
  } else if (profitKind === 'aniipod') {
    parts.push(t.duties.aniipodReason);
  }

  const usedForMatch = rawReason.match(/used for\s+([^;()]+)/i);
  if (usedForMatch) {
    const rawTargets = usedForMatch[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const localizedTargets = rawTargets.map((token) => {
      const normalized = token.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      return resolveProductNameFn(normalized);
    });
    if (localizedTargets.length > 0) {
      parts.push(
        language === 'pt-BR'
          ? `Usado para produzir ${localizedTargets.join(', ')}.`
          : `Used to craft ${localizedTargets.join(', ')}.`,
      );
    }
  }

  const uncoveredMatch = rawReason.match(/grown without\s+(.+?)\s+at\s+(\d+)%\s+speed/i);
  if (uncoveredMatch) {
    const envRaw = uncoveredMatch[1].trim() as ThermalEnv;
    const envLabel = t.envNames[envRaw] ?? envRaw;
    parts.push(t.duties.uncoveredPenaltyNote(envLabel, Number(uncoveredMatch[2])));
  }

  if (parts.length > 0) {
    return parts.join(' ');
  }

  if (profitKind === 'intermediate') return t.duties.intermediateReason;
  return rawReason || t.duties.directSellReason;
}
