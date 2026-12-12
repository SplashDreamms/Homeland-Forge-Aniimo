import type { LanguageCode } from './translations';
import type { StarWishPriorityMode, StarWishResourceReserve } from '../optimizer/plannerCache';

export interface StarWishTranslationBundle {
  navLabel: string;
  eventBadge: string;
  headerTitle: string;
  headerSubtitle: string;
  priorityTitle: string;
  priorityModes: Record<
    StarWishPriorityMode,
    {
      label: string;
      shortDesc: string;
    }
  >;
  topBar: {
    dailyGoalLabel: string;
    currentTicketsLabel: string;
    selectionsUsedLabel: string;
    selectionsRemainingLabel: (left: number, limit: number) => string;
    horizonLabel: string;
    horizonOption: (h: number) => string;
    provisionalToggleLabel: string;
    provisionalToggleHint: string;
    focusTreeLabel: string;
    focusTreeAuto: string;
    dailyProgressTitle: string;
    projectedTotalLabel: (total: number, goal: number) => string;
    ticketsRemainingNeeded: (missing: number) => string;
    goalMetBadge: string;
  };
  rewardsSection: {
    title: string;
    addRewardBtn: string;
    rewardTitlePlaceholder: string;
    rewardTargetPlaceholder: string;
    typeTickets: string;
    typeSpecial: string;
    claimToggle: string;
    claimedLabel: string;
    reachedWithPlanLabel: string;
    pendingLabel: string;
    removeRewardAria: string;
  };
  treesSection: {
    title: string;
    subtitle: string;
    recommendedBadge: string;
    activeTreeBadge: string;
    selectTreeBtn: string;
    orderCol: string;
    itemCol: string;
    qtyPerVoteCol: string;
    ticketsCol: string;
    planVotesCol: string;
    originCol: string;
    statusConfirmed: string;
    statusNeedsConfirmation: string;
    statusUnconfirmed: string;
    summaryVotes: (used: number, max: number) => string;
    summaryTickets: (tickets: number) => string;
    summaryImpact: (score: number, delayMin: number) => string;
    summaryTime: (min: number) => string;
    noCraftUnlocked: string;
    fromStockTag: (qty: number) => string;
    toCraftTag: (qty: number) => string;
    unconfirmedTooltip: string;
    provisionalTooltip: string;
    lockedMachineTooltip: (fac: string, lvl: number) => string;
  };
  strategySection: {
    title: string;
    whyThisPlan: string;
    unreachableTitle: string;
    unreachableBody: (maxTickets: number, targetRemaining: number, missing: number) => string;
    limitingMachinesLabel: string;
    unconfirmedBlockingLabel: string;
    sacrificesTitle: string;
    productionOrderTitle: string;
    productionOrderEmpty: string;
    stepCol: string;
    itemCol: string;
    qtyCol: string;
    machineCol: string;
    timeCol: string;
    timingCol: string;
    timingLabels: {
      pre_craft: string;
      immediate_idle: string;
      parallel_with_rv: string;
      after_rv_window: string;
    };
    sharedWithRvTag: string;
    conflictsTitle: string;
    conflictsEmpty: string;
    machineNameCol: string;
    rvLoadCol: string;
    eventLoadCol: string;
    combinedCol: string;
    delayCol: string;
    severityLabels: {
      none: string;
      low: string;
      medium: string;
      high: string;
      unavailable: string;
    };
    cropsTitle: string;
    cropsEmpty: string;
    cropCol: string;
    plotsCol: string;
    cyclesCol: string;
    growTimeCol: string;
    frostbellCol: string;
  };
  inventorySection: {
    title: string;
    subtitle: string;
    itemCol: string;
    ownedCol: string;
    preCraftedCol: string;
    reserveCol: string;
    neededCol: string;
    toProduceCol: string;
    surplusCol: string;
    rvNeedTag: (qty: number) => string;
    reserves: Record<StarWishResourceReserve, string>;
    quickSearchPlaceholder: string;
    resetReservesBtn: string;
    catalogLinkLabel: string;
    linkUnconfirmedHint: string;
  };
  comparisonSection: {
    title: string;
    subtitle: string;
    modeCol: string;
    bestTreeCol: string;
    votesCol: string;
    ticketsCol: string;
    timeCol: string;
    rvImpactCol: string;
    goalCol: string;
    keyItemsCol: string;
    goalYes: string;
    goalNo: string;
    applyModeBtn: string;
    activeModeBadge: string;
  };
  ui: {
    compactTitle: string;
    compactSubtitle: string;
    tabs: {
      vote: string;
      production: string;
      inventory: string;
      goals: string;
    };
    shortPriorityLabels: Record<StarWishPriorityMode, string>;
    settingsBtn: string;
    autoTreeBtn: string;
    recommendedShort: string;
    viewingManualNote: (treeName: string) => string;
    spotlightKicker: string;
    spotlightSummary: (mode: StarWishPriorityMode, impactScore: number, delayMin: number) => string;
    topVotesLabel: string;
    whyTreeShow: string;
    whyTreeHide: string;
    compareTreesHeading: string;
    tableCaption: string;
    starWishItemName: string;
    externalShortTag: string;
    externalNoMachines: string;
    nozExternalOnly: string;
    nozExternalWithRecipe: (machineLabel: string) => string;
    externalFootnote: string;
    metricTickets: string;
    dailyTicketsLabel: string;
    metricVotes: string;
    metricTime: string;
    metricImpact: string;
    noImpactLabel: string;
    noDelayLabel: string;
    delayShort: (min: number) => string;
    impactShort: (score: number) => string;
    conflictsToggle: (count: number) => string;
    cropsToggle: (count: number) => string;
    newGoalBtn: string;
    cancelBtn: string;
    provisionalCompactLabel: string;
    noVotesPlanned: string;
    bestTreeBanner: string;
    forcedTreeBanner: string;
    forceTreeLabel: string;
    forceTreeAutoOption: string;
    forcedTreeNotice: (bestName: string) => string;
    forceThisTreeAction: string;
    systemRecommendedBadge: string;
    holidayTag: string;
    otherTreesHeading: string;
    backToBestShort: string;
    inspectTreeHint: string;
    bestTreeReason: (params: {
      mode: StarWishPriorityMode;
      tickets: number;
      impactScore: number;
      delayMin: number;
      busyMachines: string[];
    }) => string;
    runnerUpNote: (params: {
      mode: StarWishPriorityMode;
      bestName: string;
      ticketDiff: number;
      impactDiff: number;
      delayDiff: number;
      impactScore: number;
      tickets: number;
      busyMachines: string[];
    }) => string;
  };
}

export const STAR_WISH_TRANSLATIONS: Record<LanguageCode, StarWishTranslationBundle> = {
  'pt-BR': {
    navLabel: 'Desejo Celeste',
    eventBadge: 'Star Wish — Votação de Desejo Celeste',
    headerTitle: 'STAR WISH — PLANEJADOR INTELIGENTE',
    headerSubtitle:
      'Compare dinamicamente as árvores Bola de Pelúcia, Docinho e Happot conforme sua prioridade, instalações do Motorhome, cultivos e reservas.',
    priorityTitle: 'Prioridade da Estratégia',
    priorityModes: {
      prioritize_motorhome: {
        label: 'Priorizar Motorhome',
        shortDesc: 'Reserva recursos e instalações do Motorhome; usa excedentes e folga.',
      },
      balance: {
        label: 'Equilibrar Motorhome e Evento',
        shortDesc: 'Distribui instalações e cultivos dinamicamente sem divisão fixa.',
      },
      prioritize_event: {
        label: 'Priorizar Evento',
        shortDesc: 'Maximiza tickets e recompensas respeitando reservas essenciais.',
      },
    },
    topBar: {
      dailyGoalLabel: 'Meta Diária de Tickets',
      currentTicketsLabel: 'Tickets Atuais',
      selectionsUsedLabel: 'Seleções Já Usadas Hoje',
      selectionsRemainingLabel: (left, limit) => `${left}/${limit} seleções restantes`,
      horizonLabel: 'Janela de Produção',
      horizonOption: (h) => `${h}h`,
      provisionalToggleLabel: 'Incluir receitas não verificadas ao vivo (ex.: Fruta Sino de Gelo)',
      provisionalToggleHint: 'Quando desativado, apenas receitas confirmadas entram na simulação.',
      focusTreeLabel: 'Árvore em Análise',
      focusTreeAuto: 'Recomendada (Automática)',
      dailyProgressTitle: 'Progresso Diário Estimado',
      projectedTotalLabel: (total, goal) => `${total} / ${goal} tickets`,
      ticketsRemainingNeeded: (missing) => `Faltam ${missing} tickets para a meta`,
      goalMetBadge: 'Meta Diária Alcançável',
    },
    rewardsSection: {
      title: 'Metas & Recompensas Configuráveis',
      addRewardBtn: 'Adicionar Meta',
      rewardTitlePlaceholder: 'Nome da recompensa ou marco',
      rewardTargetPlaceholder: 'Tickets',
      typeTickets: 'Por Tickets',
      typeSpecial: 'Especial / Manual',
      claimToggle: 'Concluída',
      claimedLabel: 'Obtida',
      reachedWithPlanLabel: 'Alcançável no Plano',
      pendingLabel: 'Pendente',
      removeRewardAria: 'Remover recompensa',
    },
    treesSection: {
      title: 'Árvores de Votação (Ordem Oficial do Jogo 1–10)',
      subtitle:
        'A ordem visual 1–10 abaixo segue estritamente a tela do evento. Nunca mistura unidades entregues com quantidade de seleções.',
      recommendedBadge: 'Melhor para a Prioridade',
      activeTreeBadge: 'Em Análise',
      selectTreeBtn: 'Focar nesta Árvore',
      orderCol: '#',
      itemCol: 'Item',
      qtyPerVoteCol: 'Qtd/Sel.',
      ticketsCol: 'Tickets',
      planVotesCol: 'Seleções Rec.',
      originCol: 'Instalação / Fonte',
      statusConfirmed: 'Confirmado',
      statusNeedsConfirmation: 'Aguardando Confirmação',
      statusUnconfirmed: 'Pendente no Catálogo',
      summaryVotes: (used, max) => `${used}/${max} sel.`,
      summaryTickets: (tickets) => `+${tickets} tickets`,
      summaryImpact: (score, delayMin) =>
        `Impacto RV: ${score}% (~${Math.round(delayMin)} min)`,
      summaryTime: (min) => `${Math.round(min)} min`,
      noCraftUnlocked: 'Bloqueado no Nv. atual',
      fromStockTag: (qty) => `Estoque: ${qty}`,
      toCraftTag: (qty) => `Produzir: ${qty}`,
      unconfirmedTooltip:
        'Item sem receita confirmada no banco do Homeland Forge. Só entra usando estoque manual.',
      provisionalTooltip:
        'Receita presente no catálogo aguardando confirmação ao vivo no jogo.',
      lockedMachineTooltip: (fac, lvl) => `Requer ${fac} Nv.${lvl}`,
    },
    strategySection: {
      title: 'Estratégia Calculada & Plano de Produção',
      whyThisPlan: 'Por que esta estratégia foi recomendada',
      unreachableTitle: 'Meta Não Atingível na Configuração Atual',
      unreachableBody: (maxTickets, targetRemaining, missing) =>
        `Máximo viável nesta configuração: ${maxTickets} de ${targetRemaining} tickets necessários (faltam ${missing} tickets).`,
      limitingMachinesLabel: 'Instalações limitantes',
      unconfirmedBlockingLabel: 'Itens sem receita confirmada',
      sacrificesTitle: 'Trade-offs & Impacto no Motorhome',
      productionOrderTitle: 'Ordem de Produção Consolidada (Ingredientes Agrupados)',
      productionOrderEmpty:
        'Nenhuma nova fabricação necessária — o estoque informado já cobre as seleções ou não há seleções viáveis.',
      stepCol: 'Ordem',
      itemCol: 'Item / Etapa',
      qtyCol: 'Produzir',
      machineCol: 'Instalação / Fonte',
      timeCol: 'Tempo Est.',
      timingCol: 'Janela Sugerida',
      timingLabels: {
        pre_craft: 'Pré-produzir',
        immediate_idle: 'Iniciar Agora (Folga)',
        parallel_with_rv: 'Em Paralelo',
        after_rv_window: 'Após Fila do RV',
      },
      sharedWithRvTag: 'Compartilhada c/ RV',
      conflictsTitle: 'Análise de Conflito com Instalações do Motorhome',
      conflictsEmpty: 'Nenhum conflito com instalações do Motorhome nesta seleção.',
      machineNameCol: 'Instalação',
      rvLoadCol: 'Uso RV',
      eventLoadCol: 'Uso Evento',
      combinedCol: 'Total',
      delayCol: 'Atraso Est.',
      severityLabels: {
        none: 'Sem carga',
        low: 'Folga segura',
        medium: 'Compartilhada',
        high: 'Gargalo',
        unavailable: 'Bloqueada',
      },
      cropsTitle: 'Integração com Canteiros & Cultivos (Bosque e Fazenda)',
      cropsEmpty: 'Nenhum cultivo adicional necessário para este plano.',
      cropCol: 'Cultivo',
      plotsCol: 'Plots / Lotes',
      cyclesCol: 'Ciclos',
      growTimeCol: 'Tempo',
      frostbellCol: 'Sinos de Gelo',
    },
    inventorySection: {
      title: 'Inventário, Itens Pré-Produzidos & Reservas',
      subtitle:
        'Suas reservas manuais são preservadas ao trocar entre Priorizar Motorhome, Equilibrar e Priorizar Evento.',
      itemCol: 'Recurso / Item',
      ownedCol: 'Estoque Atual',
      preCraftedCol: 'Pré-Produzido',
      reserveCol: 'Reserva',
      neededCol: 'Necessário',
      toProduceCol: 'Falta Produzir',
      surplusCol: 'Sobra',
      rvNeedTag: (qty) => `RV precisa: ${qty}`,
      reserves: {
        available: 'Disponível',
        reserved_motorhome: 'Reservado Motorhome',
        reserved_event: 'Reservado Evento',
        do_not_use: 'Não usar',
      },
      quickSearchPlaceholder: 'Filtrar recurso ou item...',
      resetReservesBtn: 'Limpar Reservas',
      catalogLinkLabel: 'Vincular ao catálogo (opcional)',
      linkUnconfirmedHint: 'Sem vínculo automático — adicione estoque manual ou vincule um item.',
    },
    comparisonSection: {
      title: 'Comparação Entre as 3 Prioridades',
      subtitle:
        'Veja lado a lado o resultado calculado com os mesmos dados reais e escolha qual compromisso faz mais sentido agora.',
      modeCol: 'Prioridade',
      bestTreeCol: 'Árvore Rec.',
      votesCol: 'Seleções',
      ticketsCol: 'Tickets',
      timeCol: 'Tempo Est.',
      rvImpactCol: 'Impacto RV',
      goalCol: 'Meta',
      keyItemsCol: 'Principais Itens',
      goalYes: 'Atinge',
      goalNo: 'Parcial',
      applyModeBtn: 'Usar Este Modo',
      activeModeBadge: 'Ativo',
    },
    ui: {
      compactTitle: 'DESEJO CELESTE',
      compactSubtitle: 'A melhor árvore de votação para o seu objetivo atual',
      tabs: {
        vote: 'Votação',
        production: 'Produção',
        inventory: 'Estoque',
        goals: 'Metas e Modos',
      },
      shortPriorityLabels: {
        prioritize_motorhome: 'Priorizar Motorhome',
        balance: 'Manter Equilíbrio',
        prioritize_event: 'Priorizar Evento',
      },
      settingsBtn: 'Ajustes',
      autoTreeBtn: 'Voltar para recomendada',
      recommendedShort: 'Recomendada',
      viewingManualNote: (treeName) => `Visualizando ${treeName} manualmente`,
      spotlightKicker: 'Melhor árvore para você agora',
      spotlightSummary: (mode, impactScore, delayMin) => {
        if (mode === 'prioritize_motorhome') {
          return impactScore === 0
            ? 'Preserva totalmente sua produção principal — não ocupa instalações disputadas pelo Motorhome.'
            : `Opção que menos interfere no Motorhome (${impactScore}% de impacto, ~${Math.round(delayMin)} min de atraso).`;
        }
        if (mode === 'balance') {
          return 'Melhor meio-termo entre ganhar tickets no evento e manter as instalações do Motorhome fluindo.';
        }
        return 'Entrega o maior volume de tickets no evento agora, mesmo usando instalações do Motorhome.';
      },
      topVotesLabel: 'Principais entregas',
      whyTreeShow: 'Ver motivo do cálculo',
      whyTreeHide: 'Ocultar motivo',
      compareTreesHeading: 'Comparar as 3 árvores',
      tableCaption: 'Itens da árvore · ordem oficial do jogo (1–10)',
      starWishItemName: 'Estrela do Desejo',
      externalShortTag: 'Por fora',
      externalNoMachines: 'Obtida por fora (não usa instalações)',
      nozExternalOnly: 'Obtida por fora (sem usar instalações)',
      nozExternalWithRecipe: (machineLabel) => `Por fora · opcional: ${machineLabel}`,
      externalFootnote:
        'Estrela do Desejo e Fruta Sino de Gelo também podem ser obtidas por fora, sem depender da produção do Motorhome. Se já tiver, informe a quantidade na aba Estoque.',
      metricTickets: 'Tickets estimados',
      dailyTicketsLabel: 'Tickets diários',
      metricVotes: 'Seleções',
      metricTime: 'Tempo estimado',
      metricImpact: 'Impacto no Motorhome',
      noImpactLabel: 'Sem impacto',
      noDelayLabel: 'Sem atraso no Motorhome',
      delayShort: (min) => `~${Math.round(min)} min de atraso`,
      impactShort: (score) => (score === 0 ? 'Sem impacto' : `Impacto ${score}%`),
      conflictsToggle: (count) => `Conflitos com instalações do Motorhome (${count})`,
      cropsToggle: (count) => `Canteiros e cultivos necessários (${count})`,
      newGoalBtn: 'Nova meta',
      cancelBtn: 'Cancelar',
      provisionalCompactLabel: 'Considerar receita opcional de Fruta Sino de Gelo (instalação)',
      noVotesPlanned: 'Nenhuma entrega viável nesta janela. Ajuste o estoque ou a prioridade.',
      bestTreeBanner: 'Melhor Árvore',
      forcedTreeBanner: 'Árvore Forçada',
      forceTreeLabel: 'Escolha da Árvore',
      forceTreeAutoOption: 'Automática (Recomendada)',
      forcedTreeNotice: (bestName) =>
        `Escolha manual ativa — o sistema recomendava ${bestName}.`,
      forceThisTreeAction: 'Forçar escolha',
      systemRecommendedBadge: 'Recomendada',
      holidayTag: 'Ode ao Gelo Estelar',
      otherTreesHeading: 'Por que não as outras?',
      backToBestShort: 'Usar recomendada',
      inspectTreeHint: 'Clique para forçar escolha',
      bestTreeReason: ({ mode, tickets, impactScore, delayMin, busyMachines }) => {
        if (tickets === 0) {
          return 'Ainda não há entregas viáveis nesta janela — tente alterar a prioridade ou a janela em Ajustes.';
        }
        if (mode === 'prioritize_motorhome') {
          if (impactScore === 0) {
            return 'É a escolha mais segura agora: rende tickets usando apenas folga e cultivos do evento, sem atrapalhar nenhuma instalação do Motorhome.';
          }
          const facText = busyMachines.length > 0 ? ` (${busyMachines.slice(0, 2).join(', ')})` : '';
          return `É a árvore que menos interfere na sua produção principal${facText}, mantendo o impacto baixo (${impactScore}%, cerca de ${Math.round(delayMin)} min).`;
        }
        if (mode === 'balance') {
          if (impactScore === 0) {
            return 'Entrega um ótimo retorno de tickets mantendo as instalações do Motorhome completamente livres.';
          }
          return `Traz o melhor equilíbrio entre ganhar tickets no evento e não travar o ritmo das instalações do Motorhome (${impactScore}% de impacto).`;
        }
        return impactScore > 25
          ? 'É a árvore que mais gera tickets no evento agora, mesmo puxando prioridade das instalações do Motorhome.'
          : 'É a árvore que mais gera tickets no evento agora — e ainda pesa pouco nas suas instalações.';
      },
      runnerUpNote: ({ mode, bestName, ticketDiff, impactDiff, delayDiff, tickets, busyMachines }) => {
        if (tickets === 0) return 'Sem entregas viáveis na janela atual.';
        const facHint = busyMachines.length > 0 ? ` em ${busyMachines.slice(0, 2).join(' e ')}` : '';
        if (mode === 'prioritize_motorhome') {
          if (impactDiff >= 4 || delayDiff >= 10) {
            const delayPart = delayDiff >= 10 ? ` (~${Math.round(delayDiff)} min a mais)` : '';
            return `Pesa mais no Motorhome${facHint}${delayPart}.`;
          }
          if (ticketDiff > 0) return `Impacto parecido, mas rende ${ticketDiff} tickets a menos.`;
          return `Quase empatada com ${bestName}, levando um pouco mais de tempo.`;
        }
        if (mode === 'balance') {
          if (impactDiff >= 8 && ticketDiff >= 0) {
            return `Causa mais atrito${facHint} sem trazer mais tickets.`;
          }
          if (impactDiff >= 10 && ticketDiff < 0) {
            return `Dá ${Math.abs(ticketDiff)} ${Math.abs(ticketDiff) === 1 ? 'ticket' : 'tickets'} a mais, mas pesa bem mais no Motorhome${facHint}.`;
          }
          if (ticketDiff > 0) {
            return `Rende ${ticketDiff} tickets a menos no mesmo equilíbrio.`;
          }
          return `Alternativa próxima de ${bestName}, com tempo total maior.`;
        }
        if (ticketDiff > 0) {
          return `Rende ${ticketDiff} tickets a menos que ${bestName} nesta janela.`;
        }
        return `Empata em tickets com ${bestName}, mas demora mais para concluir.`;
      },
    },
  },
  en: {
    navLabel: 'Star Wish',
    eventBadge: 'Star Wish — Celestial Wish Voting',
    headerTitle: 'STAR WISH — INTELLIGENT PLANNER',
    headerSubtitle:
      'Dynamically compare Plush Ball, Sweetie, and Happot trees against your priority mode, Motorhome workload, crops, and reserves.',
    priorityTitle: 'Strategy Priority',
    priorityModes: {
      prioritize_motorhome: {
        label: 'Prioritize Motorhome',
        shortDesc: 'Protects Motorhome upgrades & queues; uses surplus and idle capacity.',
      },
      balance: {
        label: 'Balance Motorhome & Event',
        shortDesc: 'Dynamically splits idle and shared capacity without fixed percentages.',
      },
      prioritize_event: {
        label: 'Prioritize Event',
        shortDesc: 'Maximizes tickets and rewards while still respecting explicit reserves.',
      },
    },
    topBar: {
      dailyGoalLabel: 'Daily Ticket Goal',
      currentTicketsLabel: 'Current Tickets',
      selectionsUsedLabel: 'Selections Used Today',
      selectionsRemainingLabel: (left, limit) => `${left}/${limit} selections left`,
      horizonLabel: 'Planning Window',
      horizonOption: (h) => `${h}h`,
      provisionalToggleLabel: 'Include unverified catalog recipes (e.g., Nut)',
      provisionalToggleHint: 'When off, only live-verified recipes are simulated for crafting.',
      focusTreeLabel: 'Inspected Tree',
      focusTreeAuto: 'Recommended (Auto)',
      dailyProgressTitle: 'Estimated Daily Progress',
      projectedTotalLabel: (total, goal) => `${total} / ${goal} tickets`,
      ticketsRemainingNeeded: (missing) => `${missing} tickets still needed for goal`,
      goalMetBadge: 'Daily Goal Reachable',
    },
    rewardsSection: {
      title: 'Configurable Goals & Rewards',
      addRewardBtn: 'Add Goal',
      rewardTitlePlaceholder: 'Reward or milestone name',
      rewardTargetPlaceholder: 'Tickets',
      typeTickets: 'Ticket Goal',
      typeSpecial: 'Special / Manual',
      claimToggle: 'Done',
      claimedLabel: 'Claimed',
      reachedWithPlanLabel: 'Reachable with Plan',
      pendingLabel: 'Pending',
      removeRewardAria: 'Remove reward',
    },
    treesSection: {
      title: 'Voting Trees (Exact In-Game Order 1–10)',
      subtitle:
        'Positions 1–10 strictly follow the in-game voting board. Never conflates item unit counts with selection counts.',
      recommendedBadge: 'Best for Priority',
      activeTreeBadge: 'Inspecting',
      selectTreeBtn: 'Focus Tree',
      orderCol: '#',
      itemCol: 'Item',
      qtyPerVoteCol: 'Qty/Vote',
      ticketsCol: 'Tickets',
      planVotesCol: 'Rec. Votes',
      originCol: 'Machine / Source',
      statusConfirmed: 'Confirmed',
      statusNeedsConfirmation: 'Needs Confirmation',
      statusUnconfirmed: 'Pending Catalog',
      summaryVotes: (used, max) => `${used}/${max} votes`,
      summaryTickets: (tickets) => `+${tickets} tickets`,
      summaryImpact: (score, delayMin) =>
        `RV Impact: ${score}% (~${Math.round(delayMin)} min)`,
      summaryTime: (min) => `${Math.round(min)} min`,
      noCraftUnlocked: 'Locked at current Lv.',
      fromStockTag: (qty) => `Stock: ${qty}`,
      toCraftTag: (qty) => `Craft: ${qty}`,
      unconfirmedTooltip:
        'Item has no confirmed recipe in the Homeland Forge catalog. Usable only via manual inventory.',
      provisionalTooltip:
        'Catalog recipe exists but awaits live in-game verification.',
      lockedMachineTooltip: (fac, lvl) => `Requires ${fac} Lv.${lvl}`,
    },
    strategySection: {
      title: 'Calculated Strategy & Production Plan',
      whyThisPlan: 'Why this strategy was chosen',
      unreachableTitle: 'Goal Unreachable Under Current Constraints',
      unreachableBody: (maxTickets, targetRemaining, missing) =>
        `Best achievable under current settings: ${maxTickets} of ${targetRemaining} needed tickets (${missing} short).`,
      limitingMachinesLabel: 'Limiting machines',
      unconfirmedBlockingLabel: 'Unconfirmed items',
      sacrificesTitle: 'Trade-offs & Motorhome Impact',
      productionOrderTitle: 'Consolidated Production Order (Grouped Shared Ingredients)',
      productionOrderEmpty:
        'No new crafting required — your entered inventory covers the votes or no feasible crafts remain.',
      stepCol: 'Step',
      itemCol: 'Item / Stage',
      qtyCol: 'Produce',
      machineCol: 'Machine / Source',
      timeCol: 'Est. Time',
      timingCol: 'Suggested Window',
      timingLabels: {
        pre_craft: 'Pre-Craft',
        immediate_idle: 'Start Now (Idle)',
        parallel_with_rv: 'Run in Parallel',
        after_rv_window: 'After RV Queue',
      },
      sharedWithRvTag: 'Shared w/ RV',
      conflictsTitle: 'Motorhome Machine Conflict Analysis',
      conflictsEmpty: 'No machine conflicts with the Motorhome in this plan.',
      machineNameCol: 'Machine',
      rvLoadCol: 'RV Load',
      eventLoadCol: 'Event Load',
      combinedCol: 'Total',
      delayCol: 'Est. Delay',
      severityLabels: {
        none: 'Idle',
        low: 'Safe Margin',
        medium: 'Shared',
        high: 'Bottleneck',
        unavailable: 'Locked',
      },
      cropsTitle: 'Plot & Crop Schedule (Woodland & Farmland)',
      cropsEmpty: 'No extra crop cultivation needed for this plan.',
      cropCol: 'Crop',
      plotsCol: 'Plots / Batches',
      cyclesCol: 'Cycles',
      growTimeCol: 'Time',
      frostbellCol: 'Frostbells',
    },
    inventorySection: {
      title: 'Inventory, Pre-Crafted Stock & Reserves',
      subtitle:
        'Manual reserves remain locked when switching between Prioritize Motorhome, Balance, and Prioritize Event.',
      itemCol: 'Resource / Item',
      ownedCol: 'Owned Stock',
      preCraftedCol: 'Pre-Crafted',
      reserveCol: 'Reserve',
      neededCol: 'Needed',
      toProduceCol: 'To Produce',
      surplusCol: 'Surplus',
      rvNeedTag: (qty) => `RV needs: ${qty}`,
      reserves: {
        available: 'Available',
        reserved_motorhome: 'Reserved Motorhome',
        reserved_event: 'Reserved Event',
        do_not_use: 'Do Not Use',
      },
      quickSearchPlaceholder: 'Filter resource or item...',
      resetReservesBtn: 'Clear Reserves',
      catalogLinkLabel: 'Catalog link (optional)',
      linkUnconfirmedHint: 'Not linked automatically — enter manual inventory or link a catalog item.',
    },
    comparisonSection: {
      title: 'Comparison Across All 3 Priorities',
      subtitle:
        'Review calculated outcomes side by side using your exact same inventory and reserves.',
      modeCol: 'Priority Mode',
      bestTreeCol: 'Rec. Tree',
      votesCol: 'Votes',
      ticketsCol: 'Tickets',
      timeCol: 'Est. Time',
      rvImpactCol: 'RV Impact',
      goalCol: 'Goal',
      keyItemsCol: 'Key Items',
      goalYes: 'Reached',
      goalNo: 'Partial',
      applyModeBtn: 'Use Mode',
      activeModeBadge: 'Active',
    },
    ui: {
      compactTitle: 'STAR WISH',
      compactSubtitle: 'The best voting tree for your chosen priority',
      tabs: {
        vote: 'Voting',
        production: 'Production',
        inventory: 'Inventory',
        goals: 'Goals & Modes',
      },
      shortPriorityLabels: {
        prioritize_motorhome: 'Prioritize Motorhome',
        balance: 'Keep Balance',
        prioritize_event: 'Prioritize Event',
      },
      settingsBtn: 'Settings',
      autoTreeBtn: 'Back to recommended',
      recommendedShort: 'Recommended',
      viewingManualNote: (treeName) => `Manually inspecting ${treeName}`,
      spotlightKicker: 'Best tree for you right now',
      spotlightSummary: (mode, impactScore, delayMin) => {
        if (mode === 'prioritize_motorhome') {
          return impactScore === 0
            ? 'Fully protects main crafting — avoids busy Motorhome machines.'
            : `Lowest disruption to your Motorhome (${impactScore}% impact, ~${Math.round(delayMin)} min delay).`;
        }
        if (mode === 'balance') {
          return 'Best middle ground between earning event tickets and keeping Motorhome machines moving.';
        }
        return 'Delivers the highest event tickets right now, even if it claims priority on Motorhome machines.';
      },
      topVotesLabel: 'Top picks',
      whyTreeShow: 'See calculation note',
      whyTreeHide: 'Hide note',
      compareTreesHeading: 'Compare all 3 trees',
      tableCaption: 'Tree items · official in-game order (1–10)',
      starWishItemName: 'Wish Star',
      externalShortTag: 'External',
      externalNoMachines: 'Obtained externally (no machines)',
      nozExternalOnly: 'Obtained externally (no machines needed)',
      nozExternalWithRecipe: (machineLabel) => `External · optional: ${machineLabel}`,
      externalFootnote:
        'Wish Star and Nut can both be obtained externally outside Motorhome crafting. Enter any quantity you already hold in the Inventory tab.',
      metricTickets: 'Estimated tickets',
      dailyTicketsLabel: 'Daily tickets',
      metricVotes: 'Selections',
      metricTime: 'Est. time',
      metricImpact: 'Motorhome impact',
      noImpactLabel: 'No impact',
      noDelayLabel: 'No Motorhome delay',
      delayShort: (min) => `~${Math.round(min)} min delay`,
      impactShort: (score) => (score === 0 ? 'No impact' : `${score}% impact`),
      conflictsToggle: (count) => `Motorhome machine conflicts (${count})`,
      cropsToggle: (count) => `Required plots & crops (${count})`,
      newGoalBtn: 'New goal',
      cancelBtn: 'Cancel',
      provisionalCompactLabel: 'Include optional Nut machine recipe',
      noVotesPlanned: 'No feasible votes in this window. Adjust inventory or priority.',
      bestTreeBanner: 'Best Tree',
      forcedTreeBanner: 'Forced Tree',
      forceTreeLabel: 'Tree Choice',
      forceTreeAutoOption: 'Automatic (Recommended)',
      forcedTreeNotice: (bestName) =>
        `Manual choice active — system recommended ${bestName}.`,
      forceThisTreeAction: 'Force choice',
      systemRecommendedBadge: 'Recommended',
      holidayTag: 'Starfrost Ode',
      otherTreesHeading: 'What about the other two?',
      backToBestShort: 'Use recommended',
      inspectTreeHint: 'Click to force choice',
      bestTreeReason: ({ mode, tickets, impactScore, delayMin, busyMachines }) => {
        if (tickets === 0) {
          return 'No submissions fit this window yet — try switching priority or extending the window in Settings.';
        }
        if (mode === 'prioritize_motorhome') {
          if (impactScore === 0) {
            return 'The safest pick right now: earns tickets from idle capacity and event crops without slowing down Motorhome machines.';
          }
          const facText = busyMachines.length > 0 ? ` (${busyMachines.slice(0, 2).join(', ')})` : '';
          return `Interferes the least with your main crafting${facText}, keeping disruption low (${impactScore}%, ~${Math.round(delayMin)} min).`;
        }
        if (mode === 'balance') {
          if (impactScore === 0) {
            return 'Brings strong event tickets while keeping your Motorhome machines completely free.';
          }
          return `Best middle ground between earning tickets and keeping Motorhome machines running smoothly (${impactScore}% impact).`;
        }
        return impactScore > 25
          ? 'Brings the highest event tickets right now, even by pulling priority from Motorhome machines.'
          : 'Brings the highest event tickets right now with very light machine strain.';
      },
      runnerUpNote: ({ mode, bestName, ticketDiff, impactDiff, delayDiff, tickets, busyMachines }) => {
        if (tickets === 0) return 'No feasible votes in this window.';
        const facHint = busyMachines.length > 0 ? ` on ${busyMachines.slice(0, 2).join(' & ')}` : '';
        if (mode === 'prioritize_motorhome') {
          if (impactDiff >= 4 || delayDiff >= 10) {
            const delayPart = delayDiff >= 10 ? ` (~${Math.round(delayDiff)}m extra delay)` : '';
            return `Puts more strain on Motorhome${facHint}${delayPart}.`;
          }
          if (ticketDiff > 0) return `Similar impact, but earns ${ticketDiff} fewer tickets.`;
          return `Close to ${bestName}, just slightly slower to finish.`;
        }
        if (mode === 'balance') {
          if (impactDiff >= 8 && ticketDiff >= 0) {
            return `Creates more machine overlap${facHint} without extra tickets.`;
          }
          if (impactDiff >= 10 && ticketDiff < 0) {
            return `Earns ${Math.abs(ticketDiff)} more ${Math.abs(ticketDiff) === 1 ? 'ticket' : 'tickets'}, but disrupts Motorhome noticeably${facHint}.`;
          }
          if (ticketDiff > 0) {
            return `Earns ${ticketDiff} fewer tickets for a similar trade-off.`;
          }
          return `Close alternative to ${bestName}, slightly longer queue.`;
        }
        if (ticketDiff > 0) {
          return `Earns ${ticketDiff} fewer tickets than ${bestName} in this window.`;
        }
        return `Ties ${bestName} on tickets, but takes longer to craft.`;
      },
    },
  },
};
