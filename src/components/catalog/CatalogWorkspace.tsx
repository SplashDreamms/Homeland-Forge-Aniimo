import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  Download,
  FileJson,
  Flame,
  Loader2,
  Menu,
  Package,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Sprout,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDatabase, type CodeVerificationReport } from '../../db/databaseStore';
import type { LanguageCode } from '../../i18n/translations';
import { ACTIVE_EVENT_CURRENCY_ICON_URL } from '../../optimizer/eventCatalog';
import { FOOD_ENERGY_ICON_URL } from '../../optimizer/foodEnergyPlanner';
import { canonicalBaseItemName } from '../../optimizer/models';
import { ensureBackgroundDecoded, PLANNER_BOOK_BG_SRC } from '../../utils/backgroundAssets';
import { LanguageSelector } from '../LanguageSelector';
import { OrnateFleuronBracket, OrnatePageTitleBlock } from '../review/OrnateTitle';
import { SidebarPlaqueFrame } from '../review/SidebarPlaqueFrame';
import { CatalogCreateModal, type PreselectedIngredient } from './CatalogCreateModal';
import { buildCustomCatalogExport } from './customExport';
import {
  CLIMATE_BUILDING_LABELS,
  CLIMATE_LABELS,
  buildCatalogBundle,
  formatDurationCompact,
  getAbilityDisplayName,
  getPersonalityDisplayName,
  type CatalogRecipeEntry,
  type ClimateBuildingKey,
} from './catalogData';

export type CatalogTab = 'recipes' | 'seeds_climate' | 'machines';

/**
 * Visibility flags for Catalog maintenance/creation actions.
 * Kept intact in code (`false` = hidden) so they can be re-enabled immediately on request.
 */
const CATALOG_FEATURE_FLAGS = {
  showExportJson: false,
  showCertifyCode: false,
  showCreateRecipeButton: false,
  showCreateSeedButton: false,
} as const;

interface CatalogWorkspaceProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  onBackToHome?: () => void;
  embedded?: boolean;
  isDesktop?: boolean;
}

type RecipeQuickFilter = 'all' | 'recent' | 'food_energy' | 'climate' | 'permanent' | 'event';
type RecipeSortKey = 'name' | 'sell_desc' | 'food_desc' | 'rv_asc' | 'recent_desc';
type SeedClimateFilter = 'all' | 'needs_climate' | 'no_climate';
type SeedOriginFilter = 'all' | 'Farmland' | 'Woodland';
type MachineCategoryFilter =
  | 'all'
  | 'Materials'
  | 'Materials Processing'
  | 'Aniimo Materials'
  | 'Environment';

function entryName(entry: CatalogRecipeEntry, lang: LanguageCode): string {
  return lang === 'pt-BR' ? entry.namePt : entry.nameEn;
}

function facilityName(entry: CatalogRecipeEntry, lang: LanguageCode): string {
  return lang === 'pt-BR' ? entry.facilityPt : entry.facilityEn;
}

function formatNumber(val: number, lang: LanguageCode): string {
  return val.toLocaleString(lang === 'pt-BR' ? 'pt-BR' : 'en-US');
}

function formatSellText(entry: CatalogRecipeEntry, lang: LanguageCode): string {
  if (entry.sellCurrency === 'aniimo_exp') {
    return `${formatNumber(entry.sellValue, lang)} EXP`;
  }
  if (entry.sellCurrency === 'aniipods') {
    return lang === 'pt-BR' ? 'Aniicápsula' : 'Aniipod';
  }
  if (entry.sellCurrency === 'none' || entry.sellValue <= 0) {
    return lang === 'pt-BR' ? 'Não vendável' : 'Not sold';
  }
  return lang === 'pt-BR'
    ? `${formatNumber(entry.sellValue, lang)} Moedas`
    : `${formatNumber(entry.sellValue, lang)} Coins`;
}

function ClimateBadgeIcon({ building }: { building: ClimateBuildingKey | null }) {
  if (building === 'Heat Furnace') {
    return <Flame className="h-3.5 w-3.5 shrink-0 text-[#D97736]" />;
  }
  if (building === 'Cooling Unit') {
    return <Snowflake className="h-3.5 w-3.5 shrink-0 text-[#4DA3C4]" />;
  }
  if (building === 'Sunlamp') {
    return <Sun className="h-3.5 w-3.5 shrink-0 text-[#D4A024]" />;
  }
  return null;
}

function ItemThumb({
  imageUrl,
  alt,
  size = 'md',
}: {
  imageUrl: string | null;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [failed, setFailed] = useState(false);
  const sizeClass =
    size === 'sm' ? 'h-6 w-6 rounded-md' : size === 'lg' ? 'h-12 w-12 rounded-xl' : 'h-9 w-9 rounded-lg';

  if (!imageUrl || failed) {
    return (
      <span
        className={`${sizeClass} inline-flex shrink-0 items-center justify-center border border-[#9E7037]/30 bg-[#EFE0BD] text-[#7A4B1E]`}
      >
        <Package className={size === 'sm' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-6 w-6' : 'h-4 w-4'} />
      </span>
    );
  }

  return (
    <span
      className={`${sizeClass} inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#9E7037]/30 bg-[#FBF4E4] p-0.5`}
    >
      <img
        src={imageUrl}
        alt={alt}
        loading="eager"
        decoding="async"
        onError={() => setFailed(true)}
        className="h-full w-full object-contain"
      />
    </span>
  );
}

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );

  useEffect(() => {
    const mql = window.matchMedia('(min-width: 768px)');
    const onChange = () => setIsDesktop(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

export function CatalogWorkspace({
  language,
  onChangeLanguage,
  onBackToHome,
  embedded = false,
  isDesktop: isDesktopProp,
}: CatalogWorkspaceProps) {
  const db = useDatabase();
  const isPt = language === 'pt-BR';
  const detectedDesktop = useIsDesktop();
  const isDesktop = isDesktopProp ?? detectedDesktop;
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    void ensureBackgroundDecoded(PLANNER_BOOK_BG_SRC);
  }, []);

  const catalog = useMemo(
    () =>
      buildCatalogBundle({
        items: db.items,
        recipes: db.recipes,
        recipeMeta: db.recipeMeta,
        history: db.overlay.history,
      }),
    [db.items, db.recipes, db.recipeMeta, db.overlay.history],
  );

  const [activeTab, setActiveTab] = useState<CatalogTab>('recipes');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  // Tab 1: Recipes filters
  const [search, setSearch] = useState('');
  const [facilityFilter, setFacilityFilter] = useState<string>('all');
  const [quickFilter, setQuickFilter] = useState<RecipeQuickFilter>('all');
  const [sortKey, setSortKey] = useState<RecipeSortKey>('rv_asc');

  // Tab 2: Seeds, Trees & Climate filters
  const [seedSearch, setSeedSearch] = useState('');
  const [seedClimateFilter, setSeedClimateFilter] = useState<SeedClimateFilter>('all');
  const [seedOriginFilter, setSeedOriginFilter] = useState<SeedOriginFilter>('all');
  const [climateBuildingFilter, setClimateBuildingFilter] = useState<'all' | ClimateBuildingKey>('all');
  const [includeAniimo, setIncludeAniimo] = useState<boolean>(false);

  // Create / Edit Recipe or Seed modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<'recipe' | 'seed_tree'>('recipe');
  const [createPreselectedIng, setCreatePreselectedIng] = useState<PreselectedIngredient | null>(null);
  const [editEntry, setEditEntry] = useState<CatalogRecipeEntry | null>(null);

  // Code persistence verification dialog state
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [verifyReport, setVerifyReport] = useState<CodeVerificationReport | null>(null);

  // Export custom additions JSON modal state
  const [exportJsonOpen, setExportJsonOpen] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [copyFallbackHint, setCopyFallbackHint] = useState(false);
  const exportTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const customExport = useMemo(() => buildCustomCatalogExport(db), [db]);

  // Tab 3: Machines filters
  const [machineCategory, setMachineCategory] = useState<MachineCategoryFilter>('all');
  const [machineSearch, setMachineSearch] = useState('');

  const selectedEntry = useMemo(
    () => (selectedKey ? catalog.byKey.get(selectedKey) ?? null : null),
    [catalog.byKey, selectedKey],
  );

  useEffect(() => {
    if (!selectedKey && !exportJsonOpen && !verifyOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (exportJsonOpen) setExportJsonOpen(false);
        else if (verifyOpen) setVerifyOpen(false);
        else setSelectedKey(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedKey, exportJsonOpen, verifyOpen]);

  const facilityOptions = useMemo(() => {
    const names = Array.from(new Set(catalog.entries.map((e) => e.facility)));
    return names
      .map((name) => {
        const sample = catalog.entries.find((e) => e.facility === name);
        return {
          name,
          label: sample ? facilityName(sample, language) : name,
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [catalog.entries, language]);

  const filteredRecipes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = catalog.entries.filter((entry) => {
      if (facilityFilter !== 'all' && entry.facility !== facilityFilter) return false;
      if (quickFilter === 'recent' && !entry.isRecentlyAdded) return false;
      if (quickFilter === 'food_energy' && (entry.foodEnergy === null || entry.foodEnergy <= 0)) {
        return false;
      }
      if (quickFilter === 'climate' && !entry.climate) return false;
      if (quickFilter === 'permanent' && entry.isEvent) return false;
      if (quickFilter === 'event' && !entry.isEvent) return false;

      if (q) {
        const matchesName =
          entry.namePt.toLowerCase().includes(q) ||
          entry.nameEn.toLowerCase().includes(q) ||
          entry.itemId.toLowerCase().includes(q);
        const matchesFac =
          entry.facilityPt.toLowerCase().includes(q) || entry.facilityEn.toLowerCase().includes(q);
        const matchesIng = entry.ingredients.some(
          (ing) =>
            ing.namePt.toLowerCase().includes(q) ||
            ing.nameEn.toLowerCase().includes(q) ||
            ing.itemId.toLowerCase().includes(q),
        );
        if (!matchesName && !matchesFac && !matchesIng) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortKey === 'recent_desc') {
        if (a.isRecentlyAdded !== b.isRecentlyAdded) {
          return a.isRecentlyAdded ? -1 : 1;
        }
        if (a.lastModifiedAt && b.lastModifiedAt) {
          const cmp = b.lastModifiedAt.localeCompare(a.lastModifiedAt);
          if (cmp !== 0) return cmp;
        } else if (a.lastModifiedAt || b.lastModifiedAt) {
          return b.lastModifiedAt ? 1 : -1;
        }
        if (b.addedOrder !== a.addedOrder) {
          return b.addedOrder - a.addedOrder;
        }
        return entryName(a, language).localeCompare(entryName(b, language));
      }
      if (sortKey === 'name') {
        return entryName(a, language).localeCompare(entryName(b, language));
      }
      if (sortKey === 'sell_desc') {
        const sa = a.sellCurrency === 'coins' ? a.sellValue : -1;
        const sb = b.sellCurrency === 'coins' ? b.sellValue : -1;
        if (sb !== sa) return sb - sa;
        return entryName(a, language).localeCompare(entryName(b, language));
      }
      if (sortKey === 'food_desc') {
        const fa = a.foodEnergy ?? -1;
        const fb = b.foodEnergy ?? -1;
        if (fb !== fa) return fb - fa;
        return entryName(a, language).localeCompare(entryName(b, language));
      }
      // rv_asc
      if (a.rvUnlockLevel !== b.rvUnlockLevel) return a.rvUnlockLevel - b.rvUnlockLevel;
      if (a.facilityLevelReq !== b.facilityLevelReq) return a.facilityLevelReq - b.facilityLevelReq;
      return entryName(a, language).localeCompare(entryName(b, language));
    });

    return list;
  }, [catalog.entries, facilityFilter, language, quickFilter, search, sortKey]);

  const seedPool = useMemo(() => {
    return catalog.entries.filter((entry) => {
      if (entry.facility === 'Farmland' || entry.facility === 'Woodland') return true;
      if (includeAniimo) {
        return (
          entry.facility === 'Tidewhisper Sandcastle' ||
          entry.facility === 'Starfall Hammock' ||
          entry.facility === 'Floral Windmill'
        );
      }
      return false;
    });
  }, [catalog.entries, includeAniimo]);

  const seedCounts = useMemo(() => {
    return {
      total: seedPool.length,
      needsClimate: seedPool.filter((e) => e.climate !== null).length,
      noClimate: seedPool.filter((e) => e.climate === null).length,
    };
  }, [seedPool]);

  const farmlandAndWoodlandSummary = useMemo(() => {
    const farmOnly = catalog.entries.filter((e) => e.facility === 'Farmland');
    const woodOnly = catalog.entries.filter((e) => e.facility === 'Woodland');
    const combined = [...farmOnly, ...woodOnly];
    return {
      total: combined.length,
      farmlandCount: farmOnly.length,
      woodlandCount: woodOnly.length,
      needsClimate: combined.filter((e) => e.climate !== null).length,
    };
  }, [catalog.entries]);

  const filteredSeeds = useMemo(() => {
    const q = seedSearch.trim().toLowerCase();
    return seedPool
      .filter((entry) => {
        if (seedOriginFilter === 'Farmland' && entry.facility !== 'Farmland') return false;
        if (seedOriginFilter === 'Woodland' && entry.facility !== 'Woodland') return false;
        if (seedClimateFilter === 'needs_climate' && !entry.climate) return false;
        if (seedClimateFilter === 'no_climate' && entry.climate) return false;
        if (climateBuildingFilter !== 'all' && entry.climateBuilding !== climateBuildingFilter) {
          return false;
        }
        if (q) {
          const matchesName =
            entry.namePt.toLowerCase().includes(q) || entry.nameEn.toLowerCase().includes(q);
          const matchesClim =
            entry.climate &&
            (CLIMATE_LABELS[entry.climate].pt.toLowerCase().includes(q) ||
              CLIMATE_LABELS[entry.climate].en.toLowerCase().includes(q));
          const matchesFac =
            entry.facilityPt.toLowerCase().includes(q) ||
            entry.facilityEn.toLowerCase().includes(q);
          if (!matchesName && !matchesClim && !matchesFac) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.facility !== b.facility) {
          if (a.facility === 'Farmland') return -1;
          if (b.facility === 'Farmland') return 1;
          if (a.facility === 'Woodland') return -1;
          if (b.facility === 'Woodland') return 1;
        }
        if (a.rvUnlockLevel !== b.rvUnlockLevel) return a.rvUnlockLevel - b.rvUnlockLevel;
        if (a.facilityLevelReq !== b.facilityLevelReq) {
          return a.facilityLevelReq - b.facilityLevelReq;
        }
        return entryName(a, language).localeCompare(entryName(b, language));
      });
  }, [
    climateBuildingFilter,
    language,
    seedClimateFilter,
    seedOriginFilter,
    seedPool,
    seedSearch,
  ]);

  const filteredMachines = useMemo(() => {
    const q = machineSearch.trim().toLowerCase();
    return catalog.machines
      .filter((m) => {
        if (machineCategory !== 'all' && m.category !== machineCategory) return false;
        if (q) {
          const matchesM =
            m.namePt.toLowerCase().includes(q) || m.nameEn.toLowerCase().includes(q);
          const matchesItem = m.entriesByLevel.some((lvl) =>
            lvl.entries.some(
              (e) =>
                e.namePt.toLowerCase().includes(q) || e.nameEn.toLowerCase().includes(q),
            ),
          );
          if (!matchesM && !matchesItem) return false;
        }
        return true;
      })
      .sort((a, b) => a.rvUnlockLevel - b.rvUnlockLevel || a.namePt.localeCompare(b.namePt));
  }, [catalog.machines, machineCategory, machineSearch]);

  const foodEnergyCount = useMemo(
    () => catalog.entries.filter((e) => e.foodEnergy !== null && e.foodEnergy > 0).length,
    [catalog.entries],
  );

  const openIngredientTarget = (itemId: string) => {
    const candidates =
      catalog.byItemId.get(itemId) ?? catalog.byItemId.get(canonicalBaseItemName(itemId));
    if (!candidates || candidates.length === 0) return;
    // Prefer standard (non-quick) recipe first when jumping to an ingredient
    const preferred = candidates.find((c) => !c.isQuickRecipe) ?? candidates[0];
    setSelectedKey(preferred.key);
  };

  const openCreateModal = (
    mode: 'recipe' | 'seed_tree',
    preselected?: PreselectedIngredient | null,
  ) => {
    setEditEntry(null);
    setCreateMode(mode);
    setCreatePreselectedIng(preselected ?? null);
    setCreateOpen(true);
  };

  const openEditModal = (entry: CatalogRecipeEntry) => {
    setCreatePreselectedIng(null);
    setCreateMode(
      entry.facility === 'Farmland' || entry.facility === 'Woodland' ? 'seed_tree' : 'recipe',
    );
    setEditEntry(entry);
    setSelectedKey(null);
    setCreateOpen(true);
  };

  const handleVerifyCodeSync = async () => {
    setVerifyOpen(true);
    setVerifyingCode(true);
    try {
      const report = await db.verifyAndSyncCodePersistence();
      setVerifyReport(report);
    } finally {
      setVerifyingCode(false);
    }
  };

  const selectExportJsonText = () => {
    const ta = exportTextareaRef.current;
    if (!ta) return false;
    ta.focus();
    ta.select();
    try {
      ta.setSelectionRange(0, ta.value.length);
    } catch {
      // ignore if unsupported
    }
    return true;
  };

  const handleCopyExportJson = async () => {
    const text = customExport.jsonText;
    setCopyFallbackHint(false);
    let ok = false;

    // 1. Synchronous selection + execCommand works inside sandboxed iframes without Clipboard API permission
    try {
      if (selectExportJsonText()) {
        ok = document.execCommand('copy');
      }
    } catch {
      ok = false;
    }

    // 2. Fallback to Async Clipboard API if permitted
    if (!ok) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text);
          ok = true;
        }
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopiedJson(true);
      setCopyFallbackHint(false);
      window.setTimeout(() => setCopiedJson(false), 2500);
    } else {
      selectExportJsonText();
      setCopyFallbackHint(true);
    }
  };

  const handleDownloadExportJson = () => {
    const blob = new Blob([customExport.jsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `homeland-forge-adicoes-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const t = isPt
    ? {
        title: 'Catálogo',
        back: 'Voltar',
        tabs: {
          recipes: 'Receitas',
          seeds_climate: 'Sementes & Árvores',
          machines: 'Instalações',
        },
        summaryLine: `${catalog.entries.length} receitas · ${foodEnergyCount} comidas de Aniimo · ${farmlandAndWoodlandSummary.needsClimate}/${farmlandAndWoodlandSummary.total} sementes e árvores com clima`,
        recipesTab: {
          searchPlaceholder: 'Buscar receita, ingrediente ou instalação...',
          addRecipeBtn: 'Nova Receita',
          allMachines: 'Todas as instalações',
          filters: {
            all: 'Todas',
            recent: 'Últimas adicionadas',
            food_energy: 'Comida de Aniimo',
            climate: 'Precisa de Clima',
            permanent: 'Permanentes',
            event: 'Eventos',
          },
          sort: {
            rv_asc: 'Ordenar: Desbloqueio',
            recent_desc: 'Ordenar: Mais recentes',
            name: 'Ordenar: Nome A–Z',
            sell_desc: 'Ordenar: Maior Venda',
            food_desc: 'Ordenar: Maior Comida de Aniimo',
          },
          cols: {
            recipe: 'Receita',
            machine: 'Instalação & Desbloqueio',
            ingredients: 'Ingredientes / Custo',
            sell: 'Venda',
            food: 'Comida de Aniimo',
            climate: 'Clima',
          },
          empty: 'Nenhuma receita encontrada com esses filtros.',
          reset: 'Limpar filtros',
        },
        seedsTab: {
          introTitle: 'Sementes, Árvores e Adaptação de Clima',
          introBody: `Das ${farmlandAndWoodlandSummary.total} culturas (${farmlandAndWoodlandSummary.farmlandCount} sementes da Fazenda + ${farmlandAndWoodlandSummary.woodlandCount} árvores do Bosque), ${farmlandAndWoodlandSummary.needsClimate} exigem prédio de adaptação de clima em alcance 9×9.`,
          addSeedBtn: 'Nova Semente / Árvore',
          searchPlaceholder: 'Buscar semente, árvore ou clima...',
          originAll: 'Todas',
          originFarm: 'Fazenda',
          originWood: 'Bosque',
          modeAll: `Todas (${seedCounts.total})`,
          modeNeeds: `Precisam de Clima (${seedCounts.needsClimate})`,
          modeFree: `Sem Clima (${seedCounts.noClimate})`,
          allBuildings: 'Todos os prédios',
          includeExtra: 'Incluir Aniimos',
          cols: {
            seed: 'Semente / Árvore',
            climate: 'Adaptação de Clima',
            building: 'Prédio Necessário',
            unlock: 'Desbloqueio',
            cost: 'Semente / Muda',
            sell: 'Venda',
            food: 'Comida de Aniimo',
            time: 'Tempo',
          },
          noClimateLabel: '-',
          empty: 'Nenhuma semente ou árvore corresponde ao filtro.',
        },
        machinesTab: {
          searchPlaceholder: 'Buscar instalação ou receita...',
          categories: {
            all: 'Todas',
            Materials: 'Coleta',
            'Materials Processing': 'Processamento',
            'Aniimo Materials': 'Aniimos',
            Environment: 'Clima',
          },
          unlockAtRv: (rv: number) => `Motorhome Nv. ${rv}`,
          machineLevel: (lv: number, rv: number) => `Nv. ${lv} (MH Nv. ${rv})`,
          environmentDesc: 'Instalação de cobertura 9×9 para adaptação climática.',
        },
        drawer: {
          close: 'Fechar',
          sellLabel: 'Venda por unidade',
          yieldLabel: 'Rendimento',
          foodLabel: 'Comida de Aniimo',
          timeLabel: 'Tempo',
          unlockLabel: 'Desbloqueio',
          seedCostLabel: 'Custo da semente/muda',
          climateLabel: 'Adaptação de clima',
          byproductLabel: 'Subproduto gerado',
          moduleLabel: 'Módulo necessário',
          ingredientsTitle: 'Itens necessários',
          noIngredientsCrop: 'Plantio direto com semente na Fazenda.',
          noIngredientsTree: 'Cultivo direto com muda/semente no Bosque.',
          noIngredientsDirect: 'Coleta direta na instalação (sem insumos).',
          usedInTitle: 'Usado nestas receitas',
          notUsedInAny: 'Produto final — não entra como ingrediente de outra receita.',
          createRecipeWithItem: 'Criar receita usando este item',
          eventTag: 'Evento',
          quickTag: 'Receita rápida',
          purchasedTag: 'Nota de fórmula (loja)',
          noneDash: '—',
        },
      }
    : {
        title: 'Catalog',
        back: 'Back',
        tabs: {
          recipes: 'Recipes',
          seeds_climate: 'Seeds & Trees',
          machines: 'Machines',
        },
        summaryLine: `${catalog.entries.length} recipes · ${foodEnergyCount} with Food Energy · ${farmlandAndWoodlandSummary.needsClimate}/${farmlandAndWoodlandSummary.total} climate seeds & trees`,
        recipesTab: {
          searchPlaceholder: 'Search recipe, ingredient, or machine...',
          addRecipeBtn: 'New Recipe',
          allMachines: 'All machines',
          filters: {
            all: 'All',
            recent: 'Recently Added',
            food_energy: 'With Food Energy',
            climate: 'Needs Climate',
            permanent: 'Permanent',
            event: 'Events',
          },
          sort: {
            rv_asc: 'Sort: Unlock Level',
            recent_desc: 'Sort: Most Recent',
            name: 'Sort: Name A–Z',
            sell_desc: 'Sort: Highest Sell Price',
            food_desc: 'Sort: Highest Food Energy',
          },
          cols: {
            recipe: 'Recipe',
            machine: 'Machine & Unlock',
            ingredients: 'Ingredients / Cost',
            sell: 'Sell',
            food: 'Food Energy',
            climate: 'Climate',
          },
          empty: 'No recipes match the current filters.',
          reset: 'Clear filters',
        },
        seedsTab: {
          introTitle: 'Seeds, Trees & Climate Adaptation',
          introBody: `Out of ${farmlandAndWoodlandSummary.total} crops (${farmlandAndWoodlandSummary.farmlandCount} Farmland seeds + ${farmlandAndWoodlandSummary.woodlandCount} Woodland trees), ${farmlandAndWoodlandSummary.needsClimate} require a climate building within a 9×9 area.`,
          addSeedBtn: 'New Seed / Tree',
          searchPlaceholder: 'Search seed, tree, or climate...',
          originAll: 'All',
          originFarm: 'Farmland',
          originWood: 'Woodland',
          modeAll: `All (${seedCounts.total})`,
          modeNeeds: `Needs Climate (${seedCounts.needsClimate})`,
          modeFree: `No Climate (${seedCounts.noClimate})`,
          allBuildings: 'All buildings',
          includeExtra: 'Include Aniimo items',
          cols: {
            seed: 'Seed / Tree',
            climate: 'Climate Adaptation',
            building: 'Required Building',
            unlock: 'Unlock',
            cost: 'Seed / Sapling',
            sell: 'Sell',
            food: 'Food Energy',
            time: 'Time',
          },
          noClimateLabel: '-',
          empty: 'No seeds or trees match this filter.',
        },
        machinesTab: {
          searchPlaceholder: 'Search machine or recipe...',
          categories: {
            all: 'All',
            Materials: 'Gathering',
            'Materials Processing': 'Processing',
            'Aniimo Materials': 'Aniimo',
            Environment: 'Climate',
          },
          unlockAtRv: (rv: number) => `RV Lv. ${rv}`,
          machineLevel: (lv: number, rv: number) => `Lv. ${lv} (RV Lv. ${rv})`,
          environmentDesc: '9×9 coverage building for climate adaptation.',
        },
        drawer: {
          close: 'Close',
          sellLabel: 'Sell price (each)',
          yieldLabel: 'Yield',
          foodLabel: 'Food Energy',
          timeLabel: 'Time',
          unlockLabel: 'Unlock',
          seedCostLabel: 'Seed/sapling cost',
          climateLabel: 'Climate adaptation',
          byproductLabel: 'Byproduct',
          moduleLabel: 'Module required',
          ingredientsTitle: 'Required items',
          noIngredientsCrop: 'Planted directly with seeds on Farmland.',
          noIngredientsTree: 'Grown directly with saplings on Woodland.',
          noIngredientsDirect: 'Collected directly at the facility (no inputs).',
          usedInTitle: 'Used in recipes',
          notUsedInAny: 'Final product — not used as an ingredient in other recipes.',
          createRecipeWithItem: 'Create recipe using this item',
          eventTag: 'Event',
          quickTag: 'Quick recipe',
          purchasedTag: 'Formula Note (shop)',
          noneDash: '—',
        },
      };

  const navTabs: Array<{
    id: CatalogTab;
    label: string;
    icon: typeof BookOpen;
    count: number;
    slotTop: string;
  }> = [
    {
      id: 'recipes',
      label: t.tabs.recipes,
      icon: BookOpen,
      count: catalog.entries.length,
      slotTop: '30.5%',
    },
    {
      id: 'seeds_climate',
      label: t.tabs.seeds_climate,
      icon: Sprout,
      count: farmlandAndWoodlandSummary.total,
      slotTop: '35.6%',
    },
    {
      id: 'machines',
      label: t.tabs.machines,
      icon: Wrench,
      count: catalog.machines.length,
      slotTop: '40.7%',
    },
  ];

  const activeTitle =
    activeTab === 'recipes'
      ? isPt
        ? 'Receitas & Produções'
        : 'Recipes & Crafting'
      : activeTab === 'seeds_climate'
        ? t.seedsTab.introTitle
        : isPt
          ? 'Instalações & Desbloqueios'
          : 'Machines & Unlocks';

  const activeTitleIcon =
    activeTab === 'recipes' ? (
      <BookOpen className={isDesktop ? 'h-[1.35cqw] w-[1.35cqw]' : 'h-4 w-4'} />
    ) : activeTab === 'seeds_climate' ? (
      <Sprout className={isDesktop ? 'h-[1.35cqw] w-[1.35cqw]' : 'h-4 w-4'} />
    ) : (
      <Wrench className={isDesktop ? 'h-[1.35cqw] w-[1.35cqw]' : 'h-4 w-4'} />
    );

  const renderSubTabBar = () => (
    <div
      className={
        isDesktop
          ? 'mx-auto mt-[0.42cqw] flex shrink-0 justify-center'
          : 'mx-auto mt-3 flex w-full max-w-5xl justify-center'
      }
    >
      <div
        role="tablist"
        aria-label={t.title}
        className={
          isDesktop
            ? 'hf-frame-forest inline-grid grid-cols-3 gap-[0.22cqw] rounded-[0.75cqw] border-[0.13cqw] p-[0.22cqw]'
            : 'hf-frame-forest grid w-full grid-cols-3 gap-1 rounded-2xl border-2 p-1.5 sm:w-auto'
        }
      >
        {navTabs.map(({ id, label, icon: Icon, count }) => {
          const active = activeTab === id;
          return (
            <motion.button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              whileHover={active ? undefined : { y: -0.5 }}
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => setActiveTab(id)}
              className={`relative flex cursor-pointer items-center justify-center gap-1.5 font-display-book font-bold whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F5CF6B] ${
                active
                  ? 'text-[#FFF6DE]'
                  : 'text-[#E5D4AA] hover:bg-[#1E3B23]/75 hover:text-[#FFF5D4]'
              } ${
                isDesktop
                  ? 'rounded-[0.52cqw] px-[0.95cqw] py-[0.28cqw] text-[0.72cqw] tracking-[0.025em]'
                  : 'min-h-[40px] rounded-xl px-2.5 py-1.5 text-xs'
              }`}
            >
              {active && (
                <motion.span
                  layoutId={embedded ? 'catalog-subtab-pill-embedded' : 'catalog-subtab-pill-standalone'}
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
              <span className="relative z-10 truncate">{label}</span>
              <span
                className={`relative z-10 rounded border px-1.5 py-0.2 font-mono font-bold tabular-nums ${
                  isDesktop ? 'text-[0.6cqw]' : 'text-[10px]'
                } ${
                  active
                    ? 'border-[#F1CA6C]/70 bg-[#14270D]/80 text-[#FFF5D4]'
                    : 'border-[#C9963B]/45 bg-[#0D1A0F]/80 text-[#DFD2AE]'
                }`}
              >
                {count}
              </span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );

  const renderMainCatalogBody = () => {
    if (db.loading) {
      return (
        <div
          className={
            isDesktop
              ? 'hf-frame-forest flex min-h-0 flex-1 flex-col rounded-[0.95cqw] border-[0.13cqw] p-[0.42cqw]'
              : 'hf-frame-forest rounded-2xl border-2 p-2.5'
          }
        >
          <div className="hf-table-parchment flex flex-1 items-center justify-center rounded-xl border border-[#C49640] px-6 py-12 text-center font-serif-book text-sm font-semibold text-[#4A2B11]">
            {isPt ? 'Carregando catálogo...' : 'Loading catalog...'}
          </div>
        </div>
      );
    }

    if (activeTab === 'recipes') {
      return (
        <section
          className={
            isDesktop
              ? 'hf-frame-forest flex min-h-0 flex-1 flex-col overflow-hidden rounded-[0.95cqw] border-[0.13cqw] p-[0.42cqw]'
              : 'hf-frame-forest overflow-hidden rounded-2xl border-2 p-2.5 sm:p-3'
          }
        >
          {/* Forest Title Strip */}
          <div
            className={
              isDesktop
                ? 'mb-[0.34cqw] flex shrink-0 items-center justify-between gap-3 px-[0.45cqw]'
                : 'mb-2 flex items-center justify-between gap-3 px-1.5'
            }
          >
            <div className="flex min-w-0 items-center gap-2">
              <BookOpen
                className={isDesktop ? 'h-[0.95cqw] w-[0.95cqw] shrink-0 text-[#F1C154]' : 'h-4 w-4 shrink-0 text-[#F1C154]'}
              />
              <h2
                className={
                  isDesktop
                    ? 'hf-hero-title-gold truncate text-[0.94cqw] font-extrabold tracking-wide'
                    : 'hf-hero-title-gold truncate text-base font-extrabold tracking-wide sm:text-lg'
                }
              >
                {isPt ? 'Receitas & Produções' : 'Recipes & Crafting'}
              </h2>
            </div>
            <span
              className={
                isDesktop
                  ? 'shrink-0 font-mono text-[0.7cqw] font-bold text-[#E9D291] tabular-nums'
                  : 'shrink-0 font-mono text-xs font-bold text-[#E9D291] tabular-nums'
              }
            >
              {filteredRecipes.length}{' '}
              {isPt
                ? filteredRecipes.length === 1
                  ? 'receita'
                  : 'receitas'
                : filteredRecipes.length === 1
                  ? 'recipe'
                  : 'recipes'}
            </span>
          </div>

          {/* Parchment Ledger Body */}
          <div
            className={
              isDesktop
                ? 'hf-table-parchment flex min-h-0 flex-1 flex-col overflow-hidden rounded-[0.68cqw] border border-[#C49640] text-[#2F1A08]'
                : 'hf-table-parchment overflow-hidden rounded-xl border border-[#C49640] text-[#2F1A08]'
            }
          >
            {/* Filter Bar */}
            <div
              className={
                isDesktop
                  ? 'flex shrink-0 flex-col gap-[0.42cqw] border-b border-[#AA7B3B]/45 bg-[#F2DFB6]/60 px-[0.9cqw] py-[0.55cqw]'
                  : 'flex flex-col gap-3 border-b border-[#AA7B3B]/45 bg-[#F2DFB6]/55 px-4 py-3.5 sm:px-5'
              }
            >
              <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                <div className="relative flex-1">
                  <Search
                    className={
                      isDesktop
                        ? 'pointer-events-none absolute left-[0.65cqw] top-1/2 h-[0.82cqw] w-[0.82cqw] -translate-y-1/2 text-[#7A4E24]'
                        : 'pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A4E24]'
                    }
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t.recipesTab.searchPlaceholder}
                    className={
                      isDesktop
                        ? 'w-full rounded-[0.45cqw] border border-[#9E6E30]/65 bg-[#FCF5E4] py-[0.3cqw] pl-[1.95cqw] pr-[0.6cqw] font-serif-book text-[0.7cqw] text-[#2E1A0B] placeholder:text-[#8E6942] shadow-[inset_0_1px_0_rgba(255,253,245,0.8)] focus:border-[#25442A] focus:outline-none'
                        : 'min-h-[44px] w-full rounded-lg border border-[#9E6E30]/65 bg-[#FCF5E4] py-2 pl-9 pr-3 font-serif-book text-sm text-[#2E1A0B] placeholder:text-[#8E6942] shadow-[inset_0_1px_0_rgba(255,253,245,0.8)] focus:border-[#25442A] focus:outline-none'
                    }
                  />
                </div>

                <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
                  <select
                    value={facilityFilter}
                    onChange={(e) => setFacilityFilter(e.target.value)}
                    aria-label={t.recipesTab.allMachines}
                    className={
                      isDesktop
                        ? 'rounded-[0.45cqw] border border-[#9E6E30]/65 bg-[#FCF5E4] px-[0.55cqw] py-[0.3cqw] font-serif-book text-[0.66cqw] font-semibold text-[#2E1A0B] focus:border-[#25442A] focus:outline-none'
                        : 'min-h-[44px] w-full rounded-lg border border-[#9E6E30]/65 bg-[#FCF5E4] px-3 py-2 font-serif-book text-xs font-semibold text-[#2E1A0B] focus:border-[#25442A] focus:outline-none sm:w-auto'
                    }
                  >
                    <option value="all">{t.recipesTab.allMachines}</option>
                    {facilityOptions.map((opt) => (
                      <option key={opt.name} value={opt.name}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={sortKey}
                    onChange={(e) => setSortKey(e.target.value as RecipeSortKey)}
                    aria-label={isPt ? 'Ordenação' : 'Sort'}
                    className={
                      isDesktop
                        ? 'rounded-[0.45cqw] border border-[#9E6E30]/65 bg-[#FCF5E4] px-[0.55cqw] py-[0.3cqw] font-serif-book text-[0.66cqw] font-semibold text-[#2E1A0B] focus:border-[#25442A] focus:outline-none'
                        : 'min-h-[44px] w-full rounded-lg border border-[#9E6E30]/65 bg-[#FCF5E4] px-3 py-2 font-serif-book text-xs font-semibold text-[#2E1A0B] focus:border-[#25442A] focus:outline-none sm:w-auto'
                    }
                  >
                    <option value="rv_asc">{t.recipesTab.sort.rv_asc}</option>
                    <option value="recent_desc">{t.recipesTab.sort.recent_desc}</option>
                    <option value="name">{t.recipesTab.sort.name}</option>
                    <option value="sell_desc">{t.recipesTab.sort.sell_desc}</option>
                    <option value="food_desc">{t.recipesTab.sort.food_desc}</option>
                  </select>

                  {CATALOG_FEATURE_FLAGS.showCreateRecipeButton && (
                    <button
                      type="button"
                      onClick={() => openCreateModal('recipe', null)}
                      className={`hf-btn-sheen hf-tactile inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#234C22] bg-gradient-to-b from-[#2E622A] to-[#1B3E19] font-serif-book font-bold text-[#FFF6DC] whitespace-nowrap shadow-sm hover:brightness-110 ${
                        isDesktop
                          ? 'rounded-[0.45cqw] px-[0.72cqw] py-[0.3cqw] text-[0.66cqw]'
                          : 'min-h-[44px] w-full rounded-lg px-3.5 py-2 text-xs sm:w-auto'
                      }`}
                    >
                      <Plus className={isDesktop ? 'h-[0.76cqw] w-[0.76cqw] text-[#F1CA6C]' : 'h-3.5 w-3.5 text-[#F1CA6C]'} />
                      <span>{t.recipesTab.addRecipeBtn}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    ['all', 'recent', 'food_energy', 'climate', 'permanent', 'event'] as const
                  ).map((fk) => {
                    const active = quickFilter === fk;
                    return (
                      <button
                        key={fk}
                        type="button"
                        onClick={() => {
                          if (fk === 'recent') {
                            setQuickFilter('recent');
                            setSortKey('recent_desc');
                          } else {
                            setQuickFilter(fk);
                            if (quickFilter === 'recent' && sortKey === 'recent_desc') {
                              setSortKey('rv_asc');
                            }
                          }
                        }}
                        className={`hf-tactile cursor-pointer border font-serif-book font-bold whitespace-nowrap ${
                          isDesktop
                            ? 'rounded-[0.4cqw] px-[0.55cqw] py-[0.18cqw] text-[0.62cqw]'
                            : 'min-h-[40px] rounded-lg px-2.5 py-2 text-xs'
                        } ${
                          active
                            ? 'border-[#234C22] bg-gradient-to-b from-[#2A5929] to-[#1A3B1B] text-[#FFF5DC] shadow-xs'
                            : 'border-[#A57633]/50 bg-[#FBF2DC] text-[#43230C] hover:border-[#7B4D1E] hover:bg-[#F3E2BA]'
                        }`}
                      >
                        {t.recipesTab.filters[fk]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Clean Table (Desktop) / Mobile List */}
            {filteredRecipes.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
                <p className="font-serif-book text-sm text-[#5C391A]">{t.recipesTab.empty}</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFacilityFilter('all');
                    setQuickFilter('all');
                    setSortKey('rv_asc');
                  }}
                  className="mt-3 cursor-pointer rounded-lg border border-[#234C22] bg-gradient-to-b from-[#2A5929] to-[#1A3B1B] px-3.5 py-1.5 font-serif-book text-xs font-bold text-[#FFF5DC]"
                >
                  {t.recipesTab.reset}
                </button>
              </div>
            ) : (
              <>
                <div
                  className={
                    isDesktop
                      ? 'parchment-scroll min-h-0 flex-1 overflow-auto'
                      : 'hidden overflow-x-auto md:block'
                  }
                >
                  <table className="w-full border-collapse text-left">
                    <thead className="sticky top-0 z-10 shadow-[0_1px_0_rgba(170,123,59,0.55)]">
                      <tr className="border-b border-[#AA7B3B]/65 bg-gradient-to-b from-[#ECD097] to-[#E2BC76] font-display-book text-[11px] font-bold uppercase tracking-wider text-[#381B08]">
                        <th className="py-2.5 pl-4 pr-3">{t.recipesTab.cols.recipe}</th>
                        <th className="px-3 py-2.5">{t.recipesTab.cols.machine}</th>
                        <th className="px-3 py-2.5">{t.recipesTab.cols.ingredients}</th>
                        <th className="px-3 py-2.5 text-right">{t.recipesTab.cols.sell}</th>
                        <th className="px-3 py-2.5 text-right">{t.recipesTab.cols.food}</th>
                        <th className="py-2.5 pl-3 pr-4">{t.recipesTab.cols.climate}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#B68946]/30 font-serif-book text-sm">
                      {filteredRecipes.map((entry) => {
                        const isSelected = selectedKey === entry.key;
                        const subMeta: string[] = [];
                        if (
                          entry.isRecentlyAdded &&
                          (quickFilter === 'recent' || sortKey === 'recent_desc')
                        ) {
                          if (entry.lastModifiedAt) {
                            const d = new Date(entry.lastModifiedAt);
                            const dateStr = Number.isNaN(d.getTime())
                              ? null
                              : d.toLocaleDateString(isPt ? 'pt-BR' : 'en-US', {
                                  day: '2-digit',
                                  month: '2-digit',
                                });
                            subMeta.push(
                              dateStr
                                ? isPt
                                  ? `Adicionada/editada em ${dateStr}`
                                  : `Added/edited ${dateStr}`
                                : isPt
                                  ? 'Adicionada recentemente'
                                  : 'Recently added',
                            );
                          } else {
                            subMeta.push(isPt ? 'Adicionada recentemente' : 'Recently added');
                          }
                        }
                        if (entry.isEvent) {
                          subMeta.push(
                            isPt ? entry.eventNamePt ?? 'Evento' : entry.eventNameEn ?? 'Event',
                          );
                        }
                        if (entry.moduleReq) {
                          subMeta.push(
                            `${isPt ? entry.moduleReq.namePt : entry.moduleReq.nameEn} Nv. ${entry.moduleReq.level}`,
                          );
                        }
                        if (entry.byproduct) {
                          subMeta.push(
                            `+${formatNumber(entry.byproduct.quantity, language)} ${isPt ? entry.byproduct.namePt : entry.byproduct.nameEn}`,
                          );
                        }
                        if (entry.isPurchasedRecipe) {
                          subMeta.push(t.drawer.purchasedTag);
                        }

                        return (
                          <tr
                            key={entry.key}
                            onClick={() => setSelectedKey(entry.key)}
                            className={`cursor-pointer transition-colors duration-150 ${
                              isSelected
                                ? 'bg-[#DCEAC3]/85 text-[#1A2F15]'
                                : 'bg-[#FCF4DF]/55 hover:bg-[#F3DFB5]/85'
                            }`}
                          >
                            <td className="py-2 pl-4 pr-3">
                              <div className="flex items-center gap-3">
                                <ItemThumb imageUrl={entry.imageUrl} alt={entryName(entry, language)} />
                                <div className="min-w-0">
                                  <div className="font-semibold text-[#2A1607]">
                                    {entryName(entry, language)}
                                  </div>
                                  {subMeta.length > 0 && (
                                    <div className="text-[11px] text-[#7A5128]">
                                      {subMeta.join(' · ')}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="px-3 py-2 align-middle">
                              <div className="font-medium text-[#361F0D]">
                                {facilityName(entry, language)}{' '}
                                <span className="text-xs text-[#6F4821] tabular-nums">
                                  · {isPt ? 'Nv.' : 'Lv.'} {entry.facilityLevelReq}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#7A5128] tabular-nums">
                                {isPt
                                  ? `Motorhome Nv. ${entry.rvUnlockLevel}`
                                  : `RV Lv. ${entry.rvUnlockLevel}`}
                              </div>
                            </td>

                            <td className="px-3 py-2 align-middle text-xs text-[#442811]">
                              {entry.ingredients.length > 0 ? (
                                <div className="flex flex-col gap-0.5">
                                  {entry.ingredients.slice(0, 2).map((ing) => (
                                    <span key={ing.itemId} className="tabular-nums">
                                      {ing.quantity}× {isPt ? ing.namePt : ing.nameEn}
                                    </span>
                                  ))}
                                  {entry.ingredients.length > 2 && (
                                    <span className="text-[11px] text-[#7A5128]">
                                      +{entry.ingredients.length - 2}{' '}
                                      {isPt ? 'mais' : 'more'}
                                    </span>
                                  )}
                                </div>
                              ) : entry.seedCost !== null ? (
                                <span className="inline-flex items-center gap-1 text-[#6F4821] tabular-nums">
                                  {entry.seedCost > 0 ? (
                                    entry.isEvent ? (
                                      <>
                                        <img
                                          src={ACTIVE_EVENT_CURRENCY_ICON_URL}
                                          alt=""
                                          className="h-3.5 w-3.5 shrink-0 object-contain"
                                        />
                                        <span>
                                          {isPt
                                            ? `Semente: ${formatNumber(entry.seedCost, language)} Frutas Sino de Gelo`
                                            : `Seed: ${formatNumber(entry.seedCost, language)} Frostbell Fruits`}
                                        </span>
                                      </>
                                    ) : isPt ? (
                                      `Semente: ${formatNumber(entry.seedCost, language)} Moedas`
                                    ) : (
                                      `Seed: ${formatNumber(entry.seedCost, language)} Coins`
                                    )
                                  ) : isPt ? (
                                    'Semente gratuita'
                                  ) : (
                                    'Free seed'
                                  )}
                                </span>
                              ) : (
                                <span className="text-[#7A5128]">
                                  {isPt ? 'Coleta direta' : 'Direct gathering'}
                                </span>
                              )}
                            </td>

                            <td className="px-3 py-2 text-right align-middle tabular-nums">
                              <div className="font-medium text-[#2E1A0B]">
                                {formatSellText(entry, language)}
                              </div>
                              <div className="text-[11px] text-[#7A5128]">
                                ×{entry.yieldAmount}
                                {entry.productionTimeSec
                                  ? ` · ${formatDurationCompact(entry.productionTimeSec, language)}`
                                  : ''}
                              </div>
                            </td>

                            <td className="px-3 py-2 text-right align-middle tabular-nums">
                              {entry.foodEnergy && entry.foodEnergy > 0 ? (
                                <span className="font-semibold text-[#235429]">
                                  {formatNumber(entry.foodEnergy, language)}
                                </span>
                              ) : (
                                <span className="text-[#8B6B4A]">—</span>
                              )}
                            </td>

                            <td className="py-2 pl-3 pr-4 align-middle text-xs">
                              {entry.climate ? (
                                <div className="inline-flex items-center gap-1.5 text-[#361F0D]">
                                  <ClimateBadgeIcon building={entry.climateBuilding} />
                                  <span>
                                    {CLIMATE_LABELS[entry.climate][isPt ? 'pt' : 'en']}
                                    {entry.climateBuilding && (
                                      <span className="text-[#7A5128]">
                                        {' '}
                                        · {CLIMATE_BUILDING_LABELS[entry.climateBuilding][isPt ? 'pt' : 'en']}
                                      </span>
                                    )}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[#8B6B4A]">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Clean Mobile List */}
                {!isDesktop && (
                  <div className="divide-y divide-[#C9A368]/35 md:hidden">
                    {filteredRecipes.map((entry) => (
                      <button
                        key={entry.key}
                        type="button"
                        onClick={() => setSelectedKey(entry.key)}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#EFE0BF]/70"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <ItemThumb imageUrl={entry.imageUrl} alt={entryName(entry, language)} />
                          <div className="min-w-0">
                            <div className="truncate font-serif-book text-sm font-semibold text-[#2A1607]">
                              {entryName(entry, language)}
                            </div>
                            <div className="truncate font-serif-book text-xs text-[#6B4420] tabular-nums">
                              {facilityName(entry, language)} Nv.{entry.facilityLevelReq} · MH Nv.
                              {entry.rvUnlockLevel}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 font-serif-book text-[11px] text-[#4C2E14] tabular-nums">
                              <span>
                                {formatSellText(entry, language)} (×{entry.yieldAmount})
                              </span>
                              {entry.foodEnergy ? (
                                <span className="font-semibold text-[#235429]">
                                  · {formatNumber(entry.foodEnergy, language)}{' '}
                                  {isPt ? 'Comida de Aniimo' : 'FE'}
                                </span>
                              ) : null}
                              {entry.climate ? (
                                <span>· {CLIMATE_LABELS[entry.climate][isPt ? 'pt' : 'en']}</span>
                              ) : null}
                              {entry.isRecentlyAdded &&
                              (quickFilter === 'recent' || sortKey === 'recent_desc') ? (
                                <span className="text-[#7A5128]">
                                  · {isPt ? 'Recente' : 'Recent'}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#7A5128]" />
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      );
    }

    if (activeTab === 'seeds_climate') {
      return (
        <section
          className={
            isDesktop
              ? 'flex min-h-0 flex-1 flex-col gap-[0.55cqw] overflow-hidden'
              : 'space-y-4'
          }
        >
          {/* Climate Summary + 3 Climate Buildings framed in Forest + Parchment */}
          <div
            className={
              isDesktop
                ? 'hf-frame-forest shrink-0 overflow-hidden rounded-[0.88cqw] border-[0.13cqw] p-[0.38cqw]'
                : 'hf-frame-forest overflow-hidden rounded-2xl border-2 p-2.5 sm:p-3'
            }
          >
            <div
              className={
                isDesktop
                  ? 'hf-card-parchment rounded-[0.62cqw] border border-[#C49640] px-[0.85cqw] py-[0.5cqw] text-[#2F1A08]'
                  : 'hf-card-parchment rounded-xl border border-[#C49640] p-4 text-[#2F1A08] sm:p-5'
              }
            >
              <p
                className={
                  isDesktop
                    ? 'font-serif-book text-[0.68cqw] font-medium text-[#5E3A1B]'
                    : 'font-serif-book text-xs font-medium text-[#5E3A1B] sm:text-sm'
                }
              >
                {t.seedsTab.introBody}
              </p>

              <div
                className={
                  isDesktop
                    ? 'mt-[0.42cqw] grid grid-cols-3 gap-[0.5cqw]'
                    : 'mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3'
                }
              >
                {(['Heat Furnace', 'Cooling Unit', 'Sunlamp'] as const).map((bKey) => {
                  const info = CLIMATE_BUILDING_LABELS[bKey];
                  const selectedBuilding = climateBuildingFilter === bKey;
                  return (
                    <button
                      key={bKey}
                      type="button"
                      onClick={() =>
                        setClimateBuildingFilter((prev) => (prev === bKey ? 'all' : bKey))
                      }
                      className={`flex cursor-pointer items-center justify-between gap-2 border text-left transition-colors ${
                        isDesktop
                          ? 'rounded-[0.55cqw] px-[0.65cqw] py-[0.36cqw]'
                          : 'rounded-xl px-3.5 py-2.5'
                      } ${
                        selectedBuilding
                          ? 'border-[#234C22] bg-[#DCEAC3]/90 text-[#1A2F15] shadow-xs'
                          : 'border-[#9E6E30]/50 bg-[#FCF5E4] hover:border-[#25442A] hover:bg-[#FFF9EB]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <ClimateBadgeIcon building={bKey} />
                        <div className="min-w-0">
                          <div
                            className={`truncate font-serif-book font-bold text-[#2B1708] ${
                              isDesktop ? 'text-[0.68cqw]' : 'text-xs'
                            }`}
                          >
                            {isPt ? info.pt : info.en}
                          </div>
                          <div
                            className={`truncate font-serif-book text-[#6F4821] ${
                              isDesktop ? 'text-[0.56cqw]' : 'text-[11px]'
                            }`}
                          >
                            {isPt ? info.conditionsPt : info.conditionsEn}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-mono font-bold text-[#4A2A0E] tabular-nums whitespace-nowrap ${
                          isDesktop ? 'text-[0.58cqw]' : 'text-[11px]'
                        }`}
                      >
                        MH Nv. {info.rvUnlock}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Seeds, Trees & Climate Table Framed in Forest + Parchment */}
          <div
            className={
              isDesktop
                ? 'hf-frame-forest flex min-h-0 flex-1 flex-col overflow-hidden rounded-[0.95cqw] border-[0.13cqw] p-[0.42cqw]'
                : 'hf-frame-forest overflow-hidden rounded-2xl border-2 p-2.5 sm:p-3'
            }
          >
            <div
              className={
                isDesktop
                  ? 'mb-[0.3cqw] flex shrink-0 items-center justify-between gap-2 px-[0.45cqw]'
                  : 'mb-2 flex items-center justify-between gap-2 px-1.5'
              }
            >
              <div className="flex min-w-0 items-center gap-2">
                <Sun
                  className={isDesktop ? 'h-[0.95cqw] w-[0.95cqw] shrink-0 text-[#F1C154]' : 'h-4 w-4 shrink-0 text-[#F1C154]'}
                />
                <h3
                  className={
                    isDesktop
                      ? 'hf-hero-title-gold truncate text-[0.9cqw] font-extrabold tracking-wide'
                      : 'hf-hero-title-gold truncate text-base font-extrabold tracking-wide'
                  }
                >
                  {t.tabs.seeds_climate}
                </h3>
              </div>
              <span
                className={
                  isDesktop
                    ? 'shrink-0 font-mono text-[0.7cqw] font-bold text-[#E9D291] tabular-nums'
                    : 'shrink-0 font-mono text-xs font-bold text-[#E9D291] tabular-nums'
                }
              >
                {filteredSeeds.length}
              </span>
            </div>

            <div
              className={
                isDesktop
                  ? 'hf-table-parchment flex min-h-0 flex-1 flex-col overflow-hidden rounded-[0.68cqw] border border-[#C49640] text-[#2F1A08]'
                  : 'hf-table-parchment overflow-hidden rounded-xl border border-[#C49640] text-[#2F1A08]'
              }
            >
              <div
                className={
                  isDesktop
                    ? 'flex shrink-0 flex-col gap-[0.42cqw] border-b border-[#AA7B3B]/45 bg-[#F2DFB6]/60 px-[0.9cqw] py-[0.52cqw]'
                    : 'flex flex-col gap-3 border-b border-[#AA7B3B]/45 bg-[#F2DFB6]/55 px-4 py-3.5 sm:px-5'
                }
              >
                <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ['all', t.seedsTab.originAll],
                        ['Farmland', t.seedsTab.originFarm],
                        ['Woodland', t.seedsTab.originWood],
                      ] as const
                    ).map(([origin, label]) => {
                      const active = seedOriginFilter === origin;
                      return (
                        <button
                          key={origin}
                          type="button"
                          onClick={() => setSeedOriginFilter(origin)}
                          className={`cursor-pointer border font-serif-book font-bold transition-colors ${
                            isDesktop
                              ? 'rounded-[0.4cqw] px-[0.55cqw] py-[0.18cqw] text-[0.62cqw]'
                              : 'min-h-[40px] rounded-lg px-2.5 py-2 text-xs'
                          } ${
                            active
                              ? 'border-[#234C22] bg-gradient-to-b from-[#2A5929] to-[#1A3B1B] text-[#FFF5DC] shadow-xs'
                              : 'border-[#A57633]/50 bg-[#FBF2DC] text-[#43230C] hover:border-[#7B4D1E] hover:bg-[#F3E2BA]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}

                    <span className="mx-0.5 hidden h-4 w-px bg-[#9E6E30]/40 sm:inline-block" />

                    {(
                      [
                        ['all', t.seedsTab.modeAll],
                        ['needs_climate', t.seedsTab.modeNeeds],
                        ['no_climate', t.seedsTab.modeFree],
                      ] as const
                    ).map(([mode, label]) => {
                      const active = seedClimateFilter === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setSeedClimateFilter(mode)}
                          className={`cursor-pointer border font-serif-book font-bold transition-colors ${
                            isDesktop
                              ? 'rounded-[0.4cqw] px-[0.55cqw] py-[0.18cqw] text-[0.62cqw]'
                              : 'min-h-[40px] rounded-lg px-2.5 py-2 text-xs'
                          } ${
                            active
                              ? 'border-[#234C22] bg-gradient-to-b from-[#2A5929] to-[#1A3B1B] text-[#FFF5DC] shadow-xs'
                              : 'border-[#A57633]/50 bg-[#FBF2DC] text-[#43230C] hover:border-[#7B4D1E] hover:bg-[#F3E2BA]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}

                    <label
                      className={`inline-flex cursor-pointer items-center gap-1.5 border border-[#A57633]/50 bg-[#FBF2DC] font-serif-book font-semibold text-[#43230C] ${
                        isDesktop
                          ? 'rounded-[0.4cqw] px-[0.55cqw] py-[0.18cqw] text-[0.62cqw]'
                          : 'min-h-[40px] rounded-lg px-2.5 py-2 text-xs'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={includeAniimo}
                        onChange={(e) => setIncludeAniimo(e.target.checked)}
                        className="accent-[#234C22]"
                      />
                      <span>{t.seedsTab.includeExtra}</span>
                    </label>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="relative w-full min-w-0 flex-1 sm:min-w-[180px] sm:flex-initial">
                      <Search
                        className={
                          isDesktop
                            ? 'pointer-events-none absolute left-[0.55cqw] top-1/2 h-[0.76cqw] w-[0.76cqw] -translate-y-1/2 text-[#7A4E24]'
                            : 'pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A4E24]'
                        }
                      />
                      <input
                        type="search"
                        value={seedSearch}
                        onChange={(e) => setSeedSearch(e.target.value)}
                        placeholder={t.seedsTab.searchPlaceholder}
                        className={
                          isDesktop
                            ? 'w-full rounded-[0.45cqw] border border-[#9E6E30]/65 bg-[#FCF5E4] py-[0.26cqw] pl-[1.8cqw] pr-[0.55cqw] font-serif-book text-[0.66cqw] text-[#2E1A0B] placeholder:text-[#8E6942] focus:border-[#25442A] focus:outline-none'
                            : 'min-h-[44px] w-full rounded-lg border border-[#9E6E30]/65 bg-[#FCF5E4] py-1.5 pl-8 pr-3 font-serif-book text-xs text-[#2E1A0B] placeholder:text-[#8E6942] focus:border-[#25442A] focus:outline-none'
                        }
                      />
                    </div>
                    {CATALOG_FEATURE_FLAGS.showCreateSeedButton && (
                      <button
                        type="button"
                        onClick={() => openCreateModal('seed_tree', null)}
                        className={`hf-btn-sheen inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#234C22] bg-gradient-to-b from-[#2E622A] to-[#1B3E19] font-serif-book font-bold text-[#FFF6DC] whitespace-nowrap shadow-sm transition-all hover:brightness-110 ${
                          isDesktop
                            ? 'rounded-[0.45cqw] px-[0.7cqw] py-[0.26cqw] text-[0.64cqw]'
                            : 'min-h-[44px] w-full rounded-lg px-3.5 py-1.5 text-xs sm:w-auto'
                        }`}
                      >
                        <Plus className={isDesktop ? 'h-[0.76cqw] w-[0.76cqw] text-[#F1CA6C]' : 'h-3.5 w-3.5 text-[#F1CA6C]'} />
                        <span>{t.seedsTab.addSeedBtn}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {filteredSeeds.length === 0 ? (
                <div className="flex flex-1 items-center justify-center px-6 py-10 text-center font-serif-book text-sm text-[#5C391A]">
                  {t.seedsTab.empty}
                </div>
              ) : (
                <>
                  <div
                    className={
                      isDesktop
                        ? 'parchment-scroll min-h-0 flex-1 overflow-auto'
                        : 'hidden overflow-x-auto md:block'
                    }
                  >
                    <table className="w-full border-collapse text-left">
                      <thead className="sticky top-0 z-10 shadow-[0_1px_0_rgba(170,123,59,0.55)]">
                        <tr className="border-b border-[#AA7B3B]/65 bg-gradient-to-b from-[#ECD097] to-[#E2BC76] font-display-book text-[11px] font-bold uppercase tracking-wider text-[#381B08]">
                          <th className="py-2.5 pl-4 pr-3">{t.seedsTab.cols.seed}</th>
                          <th className="px-3 py-2.5">{t.seedsTab.cols.climate}</th>
                          <th className="px-3 py-2.5">{t.seedsTab.cols.building}</th>
                          <th className="px-3 py-2.5">{t.seedsTab.cols.unlock}</th>
                          <th className="px-3 py-2.5 text-right">{t.seedsTab.cols.cost}</th>
                          <th className="px-3 py-2.5 text-right">{t.seedsTab.cols.sell}</th>
                          <th className="px-3 py-2.5 text-right">{t.seedsTab.cols.food}</th>
                          <th className="py-2.5 pl-3 pr-4 text-right">{t.seedsTab.cols.time}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#B68946]/30 font-serif-book text-sm">
                        {filteredSeeds.map((entry) => (
                          <tr
                            key={entry.key}
                            onClick={() => setSelectedKey(entry.key)}
                            className={`cursor-pointer transition-colors duration-150 ${
                              selectedKey === entry.key
                                ? 'bg-[#DCEAC3]/85 text-[#1A2F15]'
                                : 'bg-[#FCF4DF]/55 hover:bg-[#F3DFB5]/85'
                            }`}
                          >
                            <td className="py-2 pl-4 pr-3">
                              <div className="flex items-center gap-3">
                                <ItemThumb imageUrl={entry.imageUrl} alt={entryName(entry, language)} />
                                <div>
                                  <div className="font-semibold text-[#2A1607]">
                                    {entryName(entry, language)}
                                  </div>
                                  <div className="text-[11px] text-[#7A5128]">
                                    {facilityName(entry, language)}
                                    {entry.isEvent
                                      ? ` · ${isPt ? entry.eventNamePt : entry.eventNameEn}`
                                      : ''}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-3 py-2 align-middle">
                              {entry.climate ? (
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[#2E1A0B]">
                                  <ClimateBadgeIcon building={entry.climateBuilding} />
                                  {CLIMATE_LABELS[entry.climate][isPt ? 'pt' : 'en']}
                                </span>
                              ) : (
                                <span className="text-xs text-[#6B4B2B]">
                                  {t.seedsTab.noClimateLabel}
                                </span>
                              )}
                            </td>

                            <td className="px-3 py-2 align-middle text-xs text-[#442811]">
                              {entry.climateBuilding ? (
                                <span>
                                  {CLIMATE_BUILDING_LABELS[entry.climateBuilding][isPt ? 'pt' : 'en']}
                                  <span className="text-[#7A5128] tabular-nums">
                                    {' '}
                                    (MH Nv. {CLIMATE_BUILDING_LABELS[entry.climateBuilding].rvUnlock})
                                  </span>
                                </span>
                              ) : (
                                <span className="text-[#8B6B4A]">—</span>
                              )}
                            </td>

                            <td className="px-3 py-2 align-middle text-xs text-[#442811] tabular-nums">
                              {isPt ? 'Nv.' : 'Lv.'} {entry.facilityLevelReq} · MH Nv.{' '}
                              {entry.rvUnlockLevel}
                            </td>

                            <td className="px-3 py-2 text-right align-middle text-xs text-[#442811] tabular-nums">
                              {entry.seedCost !== null ? (
                                entry.isEvent && entry.seedCost > 0 ? (
                                  <span className="inline-flex items-center justify-end gap-1">
                                    <img
                                      src={ACTIVE_EVENT_CURRENCY_ICON_URL}
                                      alt=""
                                      className="h-3.5 w-3.5 shrink-0 object-contain"
                                    />
                                    <span>{formatNumber(entry.seedCost, language)}</span>
                                  </span>
                                ) : (
                                  `${formatNumber(entry.seedCost, language)}`
                                )
                              ) : (
                                '—'
                              )}
                            </td>

                            <td className="px-3 py-2 text-right align-middle tabular-nums">
                              <span className="font-medium text-[#2E1A0B]">
                                {formatNumber(entry.sellValue, language)}
                              </span>
                              <span className="text-xs text-[#7A5128]"> ×{entry.yieldAmount}</span>
                            </td>

                            <td className="px-3 py-2 text-right align-middle tabular-nums">
                              {entry.foodEnergy ? (
                                <span className="font-semibold text-[#235429]">
                                  {formatNumber(entry.foodEnergy, language)}
                                </span>
                              ) : (
                                <span className="text-[#8B6B4A]">—</span>
                              )}
                            </td>

                            <td className="py-2 pl-3 pr-4 text-right align-middle text-xs text-[#5E3A1B] tabular-nums">
                              {formatDurationCompact(entry.productionTimeSec, language)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Seed Rows */}
                  {!isDesktop && (
                    <div className="divide-y divide-[#C9A368]/35 md:hidden">
                      {filteredSeeds.map((entry) => (
                        <button
                          key={entry.key}
                          type="button"
                          onClick={() => setSelectedKey(entry.key)}
                          className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#EFE0BF]/70"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <ItemThumb imageUrl={entry.imageUrl} alt={entryName(entry, language)} />
                            <div className="min-w-0">
                              <div className="truncate font-serif-book text-sm font-semibold text-[#2A1607]">
                                {entryName(entry, language)}
                              </div>
                              <div className="mt-0.5 flex items-center gap-1.5 font-serif-book text-xs text-[#4C2E14]">
                                <ClimateBadgeIcon building={entry.climateBuilding} />
                                <span>
                                  {entry.climate
                                    ? `${CLIMATE_LABELS[entry.climate][isPt ? 'pt' : 'en']} (${CLIMATE_BUILDING_LABELS[entry.climateBuilding!][isPt ? 'pt' : 'en']})`
                                    : t.seedsTab.noClimateLabel}
                                </span>
                              </div>
                              <div className="mt-0.5 font-serif-book text-[11px] text-[#7A5128] tabular-nums">
                                {facilityName(entry, language)} Nv.{entry.facilityLevelReq} · MH Nv.
                                {entry.rvUnlockLevel} · {formatNumber(entry.sellValue, language)} ×
                                {entry.yieldAmount}
                              </div>
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-[#7A5128]" />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      );
    }

    // Tab 3: Machines & Unlocks
    return (
      <section
        className={
          isDesktop
            ? 'flex min-h-0 flex-1 flex-col gap-[0.55cqw] overflow-hidden'
            : 'space-y-4'
        }
      >
        <div
          className={
            isDesktop
              ? 'hf-frame-forest shrink-0 rounded-[0.88cqw] border-[0.13cqw] p-[0.38cqw]'
              : 'hf-frame-forest rounded-2xl border-2 p-2.5'
          }
        >
          <div
            className={
              isDesktop
                ? 'hf-strip-parchment flex flex-wrap items-center justify-between gap-2 rounded-[0.62cqw] border border-[#C49640] px-[0.85cqw] py-[0.45cqw]'
                : 'hf-strip-parchment flex flex-col gap-3 rounded-xl border border-[#C49640] p-3.5 sm:flex-row sm:items-center sm:justify-between'
            }
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  'all',
                  'Materials',
                  'Materials Processing',
                  'Aniimo Materials',
                  'Environment',
                ] as const
              ).map((cat) => {
                const active = machineCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setMachineCategory(cat)}
                    className={`cursor-pointer border font-serif-book font-bold transition-colors ${
                      isDesktop
                        ? 'rounded-[0.4cqw] px-[0.6cqw] py-[0.2cqw] text-[0.64cqw]'
                        : 'min-h-[40px] rounded-lg px-2.5 py-2 text-xs'
                    } ${
                      active
                        ? 'border-[#234C22] bg-gradient-to-b from-[#2A5929] to-[#1A3B1B] text-[#FFF5DC] shadow-xs'
                        : 'border-[#A57633]/50 bg-[#FBF2DC] text-[#43230C] hover:border-[#7B4D1E] hover:bg-[#F3E2BA]'
                    }`}
                  >
                    {t.machinesTab.categories[cat]}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[200px]">
              <Search
                className={
                  isDesktop
                    ? 'pointer-events-none absolute left-[0.55cqw] top-1/2 h-[0.76cqw] w-[0.76cqw] -translate-y-1/2 text-[#7A4E24]'
                    : 'pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A4E24]'
                }
              />
              <input
                type="search"
                value={machineSearch}
                onChange={(e) => setMachineSearch(e.target.value)}
                placeholder={t.machinesTab.searchPlaceholder}
                className={
                  isDesktop
                    ? 'w-full rounded-[0.45cqw] border border-[#9E6E30]/65 bg-[#FCF5E4] py-[0.26cqw] pl-[1.8cqw] pr-[0.55cqw] font-serif-book text-[0.66cqw] text-[#2E1A0B] placeholder:text-[#8E6942] focus:border-[#25442A] focus:outline-none'
                    : 'min-h-[44px] w-full rounded-lg border border-[#9E6E30]/65 bg-[#FCF5E4] py-1.5 pl-8 pr-3 font-serif-book text-xs text-[#2E1A0B] placeholder:text-[#8E6942] focus:border-[#25442A] focus:outline-none'
                }
              />
            </div>
          </div>
        </div>

        <div
          className={
            isDesktop
              ? 'parchment-scroll min-h-0 flex-1 overflow-y-auto pr-[0.25cqw]'
              : ''
          }
        >
          <div
            className={
              isDesktop
                ? 'grid grid-cols-2 gap-[0.65cqw]'
                : 'grid grid-cols-1 gap-4 lg:grid-cols-2'
            }
          >
            {filteredMachines.map((machine) => {
              const abilityLabel = getAbilityDisplayName(machine.ability, language);
              const persLabel = getPersonalityDisplayName(machine.personality, language);
              const totalRecipes = machine.entriesByLevel.reduce(
                (acc, lvl) => acc + lvl.entries.length,
                0,
              );
              return (
                <article
                  key={machine.name}
                  className={
                    isDesktop
                      ? 'hf-frame-forest flex flex-col overflow-hidden rounded-[0.88cqw] border-[0.13cqw] p-[0.38cqw]'
                      : 'hf-frame-forest flex flex-col overflow-hidden rounded-2xl border-2 p-2.5'
                  }
                >
                  <div className="mb-1.5 flex items-start justify-between gap-3 px-1.5 pt-0.5">
                    <div className="min-w-0">
                      <h3
                        className={
                          isDesktop
                            ? 'hf-hero-title-gold truncate text-[0.86cqw] font-extrabold tracking-wide'
                            : 'hf-hero-title-gold truncate text-base font-extrabold tracking-wide'
                        }
                      >
                        {isPt ? machine.namePt : machine.nameEn}
                      </h3>
                      <p
                        className={
                          isDesktop
                            ? 'mt-0.5 font-serif-book text-[0.62cqw] text-[#DFD2AE] tabular-nums'
                            : 'mt-0.5 font-serif-book text-xs text-[#DFD2AE] tabular-nums'
                        }
                      >
                        {t.machinesTab.unlockAtRv(machine.rvUnlockLevel)}
                        {abilityLabel ? ` · ${abilityLabel}` : ''}
                        {persLabel ? ` (${persLabel})` : ''}
                      </p>
                    </div>
                    <span
                      className={
                        isDesktop
                          ? 'shrink-0 font-mono text-[0.65cqw] font-bold text-[#F1CA6C] tabular-nums whitespace-nowrap'
                          : 'shrink-0 font-mono text-xs font-bold text-[#F1CA6C] tabular-nums whitespace-nowrap'
                      }
                    >
                      {totalRecipes > 0
                        ? `${totalRecipes} ${isPt ? 'itens' : 'items'}`
                        : t.machinesTab.categories.Environment}
                    </span>
                  </div>

                  <div className="hf-table-parchment flex-1 rounded-xl border border-[#C49640] p-3 text-[#2F1A08]">
                    {machine.category === 'Environment' ? (
                      <p className="font-serif-book text-xs text-[#4C2E14]">
                        {t.machinesTab.environmentDesc}{' '}
                        {machine.name in CLIMATE_BUILDING_LABELS && (
                          <span className="font-semibold">
                            (
                            {
                              CLIMATE_BUILDING_LABELS[machine.name as ClimateBuildingKey][
                                isPt ? 'conditionsPt' : 'conditionsEn'
                              ]
                            }
                            )
                          </span>
                        )}
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {machine.entriesByLevel.map((lvl) => (
                          <div key={lvl.facilityLevel} className="space-y-1">
                            <div className="font-display-book text-[11px] font-bold uppercase tracking-wider text-[#6F4821] tabular-nums">
                              {t.machinesTab.machineLevel(lvl.facilityLevel, lvl.rvUnlockLevel)}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {lvl.entries.map((entry) => (
                                <button
                                  key={entry.key}
                                  type="button"
                                  onClick={() => setSelectedKey(entry.key)}
                                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#9E6E30]/50 bg-[#FCF5E4] px-2 py-1 font-serif-book text-xs font-semibold text-[#2E1A0B] transition-colors hover:border-[#234C22] hover:bg-[#DCEAC3]/75"
                                >
                                  <ItemThumb
                                    imageUrl={entry.imageUrl}
                                    alt={entryName(entry, language)}
                                    size="sm"
                                  />
                                  <span>{entryName(entry, language)}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    );
  };

  const renderOverlays = () => (
    <>
      {/* Clean Recipe Detail Drawer (Bottom sheet on mobile, right side drawer on md+ desktop) */}
      <AnimatePresence>
        {selectedEntry && (
          <motion.div
            key="catalog-detail-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={entryName(selectedEntry, language)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-end justify-end bg-black/60 backdrop-blur-[2px] md:items-stretch"
            onClick={() => setSelectedKey(null)}
          >
            <motion.div
              key="catalog-detail-panel"
              initial={{ opacity: 0, x: 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="hf-table-parchment flex max-h-[90svh] w-full flex-col overflow-y-auto rounded-t-2xl border-t-2 border-[#C9963B] text-[#2E1A0B] shadow-2xl md:h-full md:max-h-none md:max-w-lg md:rounded-none md:border-t-0 md:border-l-2"
              onClick={(e) => e.stopPropagation()}
            >
            {/* Forest & Gold Drawer Header */}
            <div className="hf-frame-forest flex items-start justify-between gap-3 border-b-2 border-[#C9963B]/80 px-5 py-4 text-[#FAF0D6]">
              <div className="flex min-w-0 items-center gap-3.5">
                <ItemThumb
                  imageUrl={selectedEntry.imageUrl}
                  alt={entryName(selectedEntry, language)}
                  size="lg"
                />
                <div className="min-w-0">
                  <h2 className="hf-hero-title-gold text-lg font-extrabold leading-tight">
                    {entryName(selectedEntry, language)}
                  </h2>
                  <p className="mt-0.5 font-serif-book text-xs text-[#DFD2AE] tabular-nums">
                    {facilityName(selectedEntry, language)} · {isPt ? 'Nv.' : 'Lv.'}{' '}
                    {selectedEntry.facilityLevelReq} · Motorhome Nv. {selectedEntry.rvUnlockLevel}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEditModal(selectedEntry)}
                  className="hf-btn-sheen inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#F1CA6C]/70 bg-gradient-to-b from-[#2E622A] to-[#1B3E19] px-2.5 py-1.5 font-serif-book text-xs font-bold text-[#FFF6DC] transition-all hover:brightness-110 md:min-h-0"
                >
                  <Pencil className="h-3.5 w-3.5 text-[#F1CA6C]" />
                  <span>{isPt ? 'Editar' : 'Edit'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedKey(null)}
                  aria-label={t.drawer.close}
                  className="flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#C9963B]/60 bg-[#0F2013] p-1.5 text-[#F5ECD7] transition-colors hover:border-[#E8BE54] hover:bg-[#1E3B23] md:min-h-0 md:min-w-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-5 px-5 py-5">
              {/* Subtle tags line if applicable */}
              {(selectedEntry.isEvent ||
                selectedEntry.isQuickRecipe ||
                selectedEntry.isPurchasedRecipe) && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-serif-book text-xs font-medium text-[#7A5128]">
                  {selectedEntry.isEvent && (
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="h-3.5 w-3.5 text-[#A0621B]" />
                      {t.drawer.eventTag}:{' '}
                      {isPt ? selectedEntry.eventNamePt : selectedEntry.eventNameEn}
                    </span>
                  )}
                  {selectedEntry.isQuickRecipe && (
                    <span>
                      {selectedEntry.isEvent ? '· ' : ''}
                      {t.drawer.quickTag}
                    </span>
                  )}
                  {selectedEntry.isPurchasedRecipe && (
                    <span>
                      {selectedEntry.isEvent || selectedEntry.isQuickRecipe ? '· ' : ''}
                      {t.drawer.purchasedTag}
                    </span>
                  )}
                </div>
              )}

              {/* Key Stats 2x2 Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-[#B98D46]/45 bg-[#FCF5E5] p-3">
                  <div className="flex items-center gap-1.5 font-serif-book text-[11px] font-semibold uppercase tracking-wide text-[#7A5128]">
                    <Coins className="h-3.5 w-3.5" />
                    <span>{t.drawer.sellLabel}</span>
                  </div>
                  <div className="mt-1 font-serif-book text-sm font-bold text-[#2A1607] tabular-nums">
                    {formatSellText(selectedEntry, language)}
                  </div>
                  <div className="font-serif-book text-[11px] text-[#6F4821] tabular-nums">
                    {t.drawer.yieldLabel}: ×{selectedEntry.yieldAmount}
                  </div>
                </div>

                <div className="rounded-lg border border-[#B98D46]/45 bg-[#FCF5E5] p-3">
                  <div className="flex items-center gap-1.5 font-serif-book text-[11px] font-semibold uppercase tracking-wide text-[#7A5128]">
                    <img src={FOOD_ENERGY_ICON_URL} alt="" className="h-4 w-4 shrink-0 object-contain" />
                    <span>{t.drawer.foodLabel}</span>
                  </div>
                  <div className="mt-1 font-serif-book text-sm font-bold text-[#235429] tabular-nums">
                    {selectedEntry.foodEnergy && selectedEntry.foodEnergy > 0
                      ? formatNumber(selectedEntry.foodEnergy, language)
                      : t.drawer.noneDash}
                  </div>
                  <div className="font-serif-book text-[11px] text-[#6F4821]">
                    {selectedEntry.foodEnergy ? (isPt ? 'por unidade' : 'per unit') : ''}
                  </div>
                </div>

                <div className="rounded-lg border border-[#B98D46]/45 bg-[#FCF5E5] p-3">
                  <div className="flex items-center gap-1.5 font-serif-book text-[11px] font-semibold uppercase tracking-wide text-[#7A5128]">
                    <Clock className="h-3.5 w-3.5" />
                    <span>{t.drawer.timeLabel}</span>
                  </div>
                  <div className="mt-1 font-serif-book text-sm font-bold text-[#2A1607] tabular-nums">
                    {formatDurationCompact(selectedEntry.productionTimeSec, language)}
                  </div>
                </div>

                <div className="rounded-lg border border-[#B98D46]/45 bg-[#FCF5E5] p-3">
                  <div className="flex items-center gap-1.5 font-serif-book text-[11px] font-semibold uppercase tracking-wide text-[#7A5128]">
                    <Wrench className="h-3.5 w-3.5" />
                    <span>{t.drawer.unlockLabel}</span>
                  </div>
                  <div className="mt-1 font-serif-book text-sm font-bold text-[#2A1607] tabular-nums">
                    Motorhome Nv. {selectedEntry.rvUnlockLevel}
                  </div>
                  <div className="font-serif-book text-[11px] text-[#6F4821] tabular-nums">
                    {facilityName(selectedEntry, language)} Nv. {selectedEntry.facilityLevelReq}
                  </div>
                </div>
              </div>

              {/* Extra Metadata: Climate, Seed Cost, Module, Byproduct */}
              {(selectedEntry.climate ||
                selectedEntry.seedCost !== null ||
                selectedEntry.moduleReq ||
                selectedEntry.byproduct) && (
                <div className="space-y-2 rounded-lg border border-[#B98D46]/45 bg-[#FCF5E5] p-3.5 font-serif-book text-xs">
                  {selectedEntry.climate && selectedEntry.climateBuilding && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6F4821]">{t.drawer.climateLabel}</span>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#2A1607]">
                        <ClimateBadgeIcon building={selectedEntry.climateBuilding} />
                        {CLIMATE_LABELS[selectedEntry.climate][isPt ? 'pt' : 'en']} ·{' '}
                        {CLIMATE_BUILDING_LABELS[selectedEntry.climateBuilding][isPt ? 'pt' : 'en']}
                      </span>
                    </div>
                  )}

                  {selectedEntry.seedCost !== null && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6F4821]">{t.drawer.seedCostLabel}</span>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#2A1607] tabular-nums">
                        {selectedEntry.seedCost > 0 ? (
                          selectedEntry.isEvent ? (
                            <>
                              <img
                                src={ACTIVE_EVENT_CURRENCY_ICON_URL}
                                alt=""
                                className="h-4 w-4 shrink-0 object-contain"
                              />
                              <span>
                                {isPt
                                  ? `${formatNumber(selectedEntry.seedCost, language)} Frutas Sino de Gelo`
                                  : `${formatNumber(selectedEntry.seedCost, language)} Frostbell Fruits`}
                              </span>
                            </>
                          ) : isPt ? (
                            `${formatNumber(selectedEntry.seedCost, language)} Moedas`
                          ) : (
                            `${formatNumber(selectedEntry.seedCost, language)} Coins`
                          )
                        ) : isPt ? (
                          'Gratuita'
                        ) : (
                          'Free'
                        )}
                      </span>
                    </div>
                  )}

                  {selectedEntry.moduleReq && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6F4821]">{t.drawer.moduleLabel}</span>
                      <span className="font-semibold text-[#2A1607] tabular-nums">
                        {isPt ? selectedEntry.moduleReq.namePt : selectedEntry.moduleReq.nameEn} Nv.{' '}
                        {selectedEntry.moduleReq.level}
                      </span>
                    </div>
                  )}

                  {selectedEntry.byproduct && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6F4821]">{t.drawer.byproductLabel}</span>
                      <span className="font-semibold text-[#2A1607] tabular-nums">
                        +{formatNumber(selectedEntry.byproduct.quantity, language)}{' '}
                        {isPt ? selectedEntry.byproduct.namePt : selectedEntry.byproduct.nameEn}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Required Ingredients */}
              <div>
                <h3 className="mb-2 font-display-book text-xs font-bold uppercase tracking-wider text-[#5E3A1B]">
                  {t.drawer.ingredientsTitle}
                </h3>
                {selectedEntry.ingredients.length > 0 ? (
                  <div className="divide-y divide-[#C9A368]/30 rounded-lg border border-[#B98D46]/45 bg-[#FCF5E5]">
                    {selectedEntry.ingredients.map((ing) => {
                      const canJump =
                        catalog.byItemId.has(ing.itemId) ||
                        catalog.byItemId.has(canonicalBaseItemName(ing.itemId));
                      return (
                        <button
                          key={ing.itemId}
                          type="button"
                          disabled={!canJump}
                          onClick={() => openIngredientTarget(ing.itemId)}
                          className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left font-serif-book text-xs transition-colors ${
                            canJump
                              ? 'cursor-pointer hover:bg-[#EFE0BF]/75'
                              : 'cursor-default opacity-85'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <ItemThumb
                              imageUrl={ing.imageUrl}
                              alt={isPt ? ing.namePt : ing.nameEn}
                              size="sm"
                            />
                            <span className="font-semibold text-[#2A1607]">
                              {isPt ? ing.namePt : ing.nameEn}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 tabular-nums">
                            <span className="font-bold text-[#4C2E14]">×{ing.quantity}</span>
                            {canJump && <ArrowUpRight className="h-3.5 w-3.5 text-[#7A5128]" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-lg border border-[#B98D46]/35 bg-[#FCF5E5] px-3.5 py-3 font-serif-book text-xs text-[#5E3A1B]">
                    <Sprout className="mr-1.5 inline h-3.5 w-3.5 text-[#25442A]" />
                    {selectedEntry.facility === 'Farmland'
                      ? t.drawer.noIngredientsCrop
                      : selectedEntry.facility === 'Woodland'
                        ? t.drawer.noIngredientsTree
                        : t.drawer.noIngredientsDirect}
                  </p>
                )}
              </div>

              {/* Used In Recipes */}
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="font-display-book text-xs font-bold uppercase tracking-wider text-[#5E3A1B]">
                    {t.drawer.usedInTitle}
                  </h3>
                  {CATALOG_FEATURE_FLAGS.showCreateRecipeButton && (
                    <button
                      type="button"
                      onClick={() => {
                        const canonId = canonicalBaseItemName(selectedEntry.itemId);
                        const canonCandidates = catalog.byItemId.get(canonId);
                        const canonEntry =
                          canonCandidates?.find((c) => !c.isQuickRecipe) ?? canonCandidates?.[0];
                        const pre: PreselectedIngredient = {
                          itemId: canonEntry ? canonEntry.itemId : selectedEntry.itemId,
                          namePt: canonEntry ? canonEntry.namePt : selectedEntry.namePt,
                          nameEn: canonEntry ? canonEntry.nameEn : selectedEntry.nameEn,
                          imageUrl: canonEntry?.imageUrl ?? selectedEntry.imageUrl,
                        };
                        setSelectedKey(null);
                        openCreateModal('recipe', pre);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#25442A]/70 bg-[#FCF5E5] px-2.5 py-1 font-serif-book text-[11px] font-semibold text-[#25442A] transition-colors hover:bg-[#25442A] hover:text-[#F9EED2]"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{t.drawer.createRecipeWithItem}</span>
                    </button>
                  )}
                </div>
                {(() => {
                  const canonSelectedId = canonicalBaseItemName(selectedEntry.itemId);
                  const consumers =
                    catalog.usedInByItemId.get(canonSelectedId) ??
                    catalog.usedInByItemId.get(selectedEntry.itemId) ??
                    [];
                  if (consumers.length === 0) {
                    return (
                      <p className="rounded-lg border border-[#B98D46]/35 bg-[#FCF5E5] px-3.5 py-3 font-serif-book text-xs text-[#6F4821]">
                        {t.drawer.notUsedInAny}
                      </p>
                    );
                  }
                  return (
                    <div className="divide-y divide-[#C9A368]/30 rounded-lg border border-[#B98D46]/45 bg-[#FCF5E5]">
                      {consumers.map((consumer) => {
                        const qtyUsed =
                          consumer.ingredients.find(
                            (i) => canonicalBaseItemName(i.itemId) === canonSelectedId,
                          )?.quantity ?? 1;
                        return (
                          <button
                            key={consumer.key}
                            type="button"
                            onClick={() => setSelectedKey(consumer.key)}
                            className="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left font-serif-book text-xs transition-colors hover:bg-[#EFE0BF]/75"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <ItemThumb
                                imageUrl={consumer.imageUrl}
                                alt={entryName(consumer, language)}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="truncate font-semibold text-[#2A1607]">
                                  {entryName(consumer, language)}
                                </div>
                                <div className="truncate text-[11px] text-[#7A5128]">
                                  {facilityName(consumer, language)}
                                </div>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5 text-[#5E3A1B] tabular-nums">
                              <span>
                                {isPt ? `usa ${qtyUsed}×` : `uses ${qtyUsed}×`}
                              </span>
                              <ArrowUpRight className="h-3.5 w-3.5 text-[#7A5128]" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          </motion.div>
        </motion.div>
        )}
      </AnimatePresence>

      {/* Practical Add / Edit Recipe or Seed Modal */}
      <CatalogCreateModal
        open={createOpen}
        initialMode={createMode}
        editEntry={editEntry}
        preselectedIngredient={createPreselectedIng}
        language={language}
        catalogEntries={catalog.entries}
        onClose={() => {
          setCreateOpen(false);
          setEditEntry(null);
        }}
        onCreated={(createdKey) => {
          setEditEntry(null);
          if (createdKey) {
            setSelectedKey(createdKey);
          }
        }}
      />

      {/* Code Persistence Verification Modal */}
      <AnimatePresence>
        {CATALOG_FEATURE_FLAGS.showCertifyCode && verifyOpen && (
          <motion.div
            key="catalog-verify-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={isPt ? 'Certificação no Código' : 'Code Persistence Check'}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-[2px] md:items-center md:p-4"
            onClick={() => setVerifyOpen(false)}
          >
            <motion.div
              key="catalog-verify-dialog"
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="hf-table-parchment flex max-h-[88svh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border-2 border-[#C9963B] text-[#2E1A0B] shadow-2xl md:rounded-2xl"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="hf-frame-forest flex items-start justify-between gap-3 border-b-2 border-[#C9963B]/80 px-5 py-3.5 text-[#FAF0D6]">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 shrink-0 text-[#A7F3D0]" />
                <div>
                  <h2 className="hf-hero-title-gold text-base font-extrabold tracking-wide">
                    {isPt ? 'Certificação de Salvamento no Código' : 'Code Persistence Certification'}
                  </h2>
                  <p className="font-serif-book text-xs text-[#DFD2AE]">
                    {isPt
                      ? 'Conferência direta com os arquivos criptografados do servidor'
                      : 'Direct check against server vault files'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVerifyOpen(false)}
                aria-label={t.drawer.close}
                className="flex min-h-[40px] min-w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#C9963B]/60 bg-[#0F2013] text-[#F5ECD7] hover:border-[#E8BE54] hover:bg-[#1E3B23] md:min-h-0 md:min-w-0 md:p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto px-5 py-4 font-serif-book text-xs">
              {verifyingCode || !verifyReport ? (
                <div className="flex items-center justify-center gap-2.5 py-8 text-sm font-semibold text-[#4C2E14]">
                  <Loader2 className="h-5 w-5 animate-spin text-[#25442A]" />
                  <span>
                    {isPt
                      ? 'Conferindo e sincronizando arquivos do catálogo...'
                      : 'Checking and syncing catalog files...'}
                  </span>
                </div>
              ) : (
                <>
                  <div
                    className={`rounded-xl border p-3.5 ${
                      verifyReport.status === 'certified'
                        ? 'border-[#2E6B38]/45 bg-[#E4F2E2] text-[#183E1E]'
                        : verifyReport.status === 'browser_only'
                          ? 'border-[#B97B1D]/55 bg-[#FDF1D6] text-[#5B3607]'
                          : 'border-[#9E2A2B]/50 bg-[#FADBD8] text-[#781F20]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {verifyReport.status === 'certified' ? (
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#23622D]" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                      )}
                      <div className="space-y-1">
                        <div className="text-sm font-bold">
                          {verifyReport.status === 'certified'
                            ? isPt
                              ? 'Certificado: 100% salvo no código do site'
                              : 'Certified: 100% saved in site codebase'
                            : verifyReport.status === 'browser_only'
                              ? isPt
                                ? 'Atenção: alterações salvas apenas neste navegador'
                                : 'Warning: changes saved only in this browser'
                              : isPt
                                ? 'Não foi possível conectar ao servidor'
                                : 'Could not verify server storage'}
                        </div>
                        <p className="leading-relaxed">
                          {verifyReport.status === 'certified'
                            ? verifyReport.writable
                              ? isPt
                                ? `${verifyReport.syncedNow ? 'Alterações pendentes foram gravadas agora nos arquivos do projeto. ' : ''}Todos os itens e receitas estão salvos em data/vault no servidor. Ao publicar o app, qualquer computador ou navegador receberá exatamente esses dados.`
                                : `${verifyReport.syncedNow ? 'Pending edits were written to project files. ' : ''}All items and recipes are saved inside data/vault on the server and will travel across any browser or computer when published.`
                              : isPt
                                ? 'Todos os itens e receitas visíveis conferem com o código publicado deste site e já acompanham qualquer computador ou navegador.'
                                : 'All visible items and recipes match the deployed site files across every computer and browser.'
                            : verifyReport.status === 'browser_only'
                              ? isPt
                                ? 'Este endereço é somente leitura no servidor, então edições feitas aqui ficam presas neste navegador. Para gravar no código do site para todos os computadores/navegadores, adicione pelo editor (Development App) e publique novamente.'
                                : 'This host is read-only, so edits made here stay in this browser. Add them in the Development App and publish to save into the site codebase.'
                              : verifyReport.error ||
                                (isPt
                                  ? 'Tente novamente em instantes.'
                                  : 'Please try again shortly.')}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-lg border border-[#B98D46]/45 bg-[#FCF5E5] p-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-[#7A5128]">
                        {isPt ? 'Gravado no disco' : 'Saved on disk'}
                      </div>
                      <div className="mt-1 text-sm font-bold text-[#2A1607] tabular-nums">
                        {verifyReport.diskCounts.items} {isPt ? 'itens' : 'items'} ·{' '}
                        {verifyReport.diskCounts.recipes} {isPt ? 'receitas' : 'recipes'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#B98D46]/45 bg-[#FCF5E5] p-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-[#7A5128]">
                        {isPt ? 'Personalizações' : 'Customizations'}
                      </div>
                      <div className="mt-1 text-sm font-bold text-[#2A1607] tabular-nums">
                        +{verifyReport.customCreatedRecipes.length}{' '}
                        {isPt ? 'criadas' : 'created'} · {verifyReport.editedRecipesCount}{' '}
                        {isPt ? 'editadas' : 'edited'}
                      </div>
                    </div>
                  </div>

                  {(verifyReport.customCreatedItems.length > 0 ||
                    verifyReport.customCreatedRecipes.length > 0) && (
                    <div className="space-y-1.5 rounded-lg border border-[#B98D46]/45 bg-[#FCF5E5] p-3">
                      <div className="font-semibold text-[#5E3A1B]">
                        {isPt
                          ? 'Itens / Receitas novas verificadas:'
                          : 'Verified added items / recipes:'}
                      </div>
                      <ul className="max-h-36 space-y-1 overflow-y-auto text-[11px] text-[#2E1A0B]">
                        {verifyReport.customCreatedRecipes.map((r) => (
                          <li key={r.id} className="flex items-center justify-between gap-2">
                            <span className="truncate font-medium">
                              • {isPt ? r.namePt : r.nameEn}
                            </span>
                            <span className="shrink-0 text-[#7A5128]">{r.facilityId}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#B98D46]/45 bg-[#EFE0BE] px-5 py-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleVerifyCodeSync}
                  disabled={verifyingCode}
                  className="cursor-pointer rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3 py-1.5 font-serif-book text-xs font-semibold text-[#4C2E14] hover:bg-[#E7D1A4] disabled:opacity-60"
                >
                  {isPt ? 'Conferir novamente' : 'Re-check'}
                </button>
                {CATALOG_FEATURE_FLAGS.showExportJson && (
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyOpen(false);
                      setCopiedJson(false);
                      setExportJsonOpen(true);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3 py-1.5 font-serif-book text-xs font-semibold text-[#4C2E14] hover:bg-[#E7D1A4]"
                  >
                    <FileJson className="h-3.5 w-3.5" />
                    <span>{isPt ? 'Exportar JSON' : 'Export JSON'}</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setVerifyOpen(false)}
                className="cursor-pointer rounded-lg border border-[#25442A] bg-[#25442A] px-4 py-1.5 font-serif-book text-xs font-bold text-[#F9EED2] hover:bg-[#1E3822]"
              >
                {t.drawer.close}
              </button>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Export Custom Additions JSON Modal */}
      <AnimatePresence>
        {CATALOG_FEATURE_FLAGS.showExportJson && exportJsonOpen && (
          <motion.div
            key="catalog-export-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={isPt ? 'Exportar Adições em JSON' : 'Export Custom Additions JSON'}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-[2px] md:items-center md:p-4"
            onClick={() => setExportJsonOpen(false)}
          >
            <motion.div
              key="catalog-export-dialog"
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="hf-table-parchment flex max-h-[90svh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border-2 border-[#C9963B] text-[#2E1A0B] shadow-2xl md:rounded-2xl"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="hf-frame-forest flex items-start justify-between gap-3 border-b-2 border-[#C9963B]/80 px-5 py-3.5 text-[#FAF0D6]">
              <div className="flex items-center gap-2.5">
                <FileJson className="h-5 w-5 shrink-0 text-[#F1CA6C]" />
                <div>
                  <h2 className="hf-hero-title-gold text-base font-extrabold tracking-wide">
                    {isPt
                      ? 'Exportar Itens e Receitas Adicionados (JSON)'
                      : 'Export Manually Added Items & Recipes (JSON)'}
                  </h2>
                  <p className="font-serif-book text-xs text-[#DFD2AE]">
                    {isPt
                      ? 'Copie o texto abaixo e cole direto na caixa de mensagem do chat (como texto, sem anexar o arquivo .json).'
                      : 'Copy the text below and paste it directly into the chat message box (as text, without attaching a .json file).'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setExportJsonOpen(false);
                  setCopyFallbackHint(false);
                }}
                aria-label={t.drawer.close}
                className="flex min-h-[40px] min-w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#C9963B]/60 bg-[#0F2013] text-[#F5ECD7] hover:border-[#E8BE54] hover:bg-[#1E3B23] md:min-h-0 md:min-w-0 md:p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 font-serif-book text-xs">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-[#B98D46]/45 bg-[#FCF5E5] p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#7A5128]">
                    {isPt ? 'Itens' : 'Items'}
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#2A1607] tabular-nums">
                    +{customExport.payload.counts.createdItems} {isPt ? 'novos' : 'new'} ·{' '}
                    {customExport.payload.counts.editedItems} {isPt ? 'editados' : 'edited'}
                  </div>
                </div>
                <div className="rounded-lg border border-[#B98D46]/45 bg-[#FCF5E5] p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#7A5128]">
                    {isPt ? 'Receitas' : 'Recipes'}
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#2A1607] tabular-nums">
                    +{customExport.payload.counts.createdRecipes} {isPt ? 'novas' : 'new'} ·{' '}
                    {customExport.payload.counts.editedRecipes} {isPt ? 'editadas' : 'edited'}
                  </div>
                </div>
                <div className="rounded-lg border border-[#B98D46]/45 bg-[#FCF5E5] p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#7A5128]">
                    {isPt ? 'Níveis aprendidos' : 'Learned levels'}
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#2A1607] tabular-nums">
                    {customExport.learnedUnlockCount}{' '}
                    {isPt ? 'vínculos MH' : 'RV links'}
                  </div>
                </div>
              </div>

              {customExport.totalChanges === 0 && (
                <div className="rounded-xl border border-[#B97B1D]/55 bg-[#FDF1D6] px-3.5 py-2.5 text-xs text-[#5B3607]">
                  {isPt
                    ? 'Nenhum item ou receita manual foi adicionado ou editado ainda. Use "+ Nova Receita" para cadastrar itens e depois clique aqui para gerar o JSON.'
                    : 'No manual items or edits found yet. Add entries via "+ New Recipe" first and reopen this dialog to copy your JSON.'}
                </div>
              )}

              {copyFallbackHint && (
                <div className="rounded-xl border border-[#9E5B1E]/60 bg-[#FDF1D6] px-3.5 py-2.5 text-xs font-medium text-[#5B3607]">
                  {isPt
                    ? 'Seu navegador bloqueou a cópia automática dentro desta janela. Todo o JSON já foi selecionado abaixo — toque e segure no texto para escolher "Copiar" (ou aperte Ctrl+C) e cole na mensagem do chat!'
                    : 'Automatic clipboard copy is blocked in this embedded frame. All JSON text is already selected below — press Copy / Ctrl+C and paste it directly into the chat message box!'}
                </div>
              )}

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="font-semibold text-[#5E3A1B]">
                    {isPt ? 'JSON pronto para colar no chat' : 'Chat-ready JSON'}
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        selectExportJsonText();
                      }}
                      className="cursor-pointer rounded border border-[#B48543]/55 bg-[#FCF5E5] px-2 py-0.5 text-[11px] font-semibold text-[#4C2E14] hover:bg-[#EFE0BF]"
                    >
                      {isPt ? 'Selecionar tudo' : 'Select all'}
                    </button>
                    <span className="text-[11px] text-[#7A5128] tabular-nums">
                      {customExport.jsonText.length.toLocaleString(language)}{' '}
                      {isPt ? 'caracteres' : 'chars'}
                    </span>
                  </div>
                </div>
                <textarea
                  ref={exportTextareaRef}
                  readOnly
                  rows={13}
                  value={customExport.jsonText}
                  onFocus={(e) => {
                    e.currentTarget.select();
                    try {
                      e.currentTarget.setSelectionRange(0, e.currentTarget.value.length);
                    } catch {
                      // ignore
                    }
                  }}
                  className="w-full rounded-xl border border-[#B48543]/60 bg-[#18221C] p-3 font-mono text-[11px] leading-relaxed text-[#E9DFC6] focus:border-[#7B4D1E] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#B98D46]/45 bg-[#EFE0BE] px-5 py-3">
              <button
                type="button"
                onClick={handleDownloadExportJson}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3 py-1.5 font-serif-book text-xs font-semibold text-[#4C2E14] hover:bg-[#E7D1A4] md:min-h-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{isPt ? 'Baixar .json' : 'Download .json'}</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setExportJsonOpen(false);
                    setCopyFallbackHint(false);
                  }}
                  className="min-h-[40px] cursor-pointer rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3.5 py-1.5 font-serif-book text-xs font-semibold text-[#4C2E14] hover:bg-[#E7D1A4] md:min-h-0"
                >
                  {t.drawer.close}
                </button>
                <button
                  type="button"
                  onClick={handleCopyExportJson}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#25442A] bg-[#25442A] px-4 py-1.5 font-serif-book text-xs font-bold text-[#F9EED2] transition-colors hover:bg-[#1E3822] md:min-h-0"
                >
                  {copiedJson ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#9CE2A4]" />
                      <span>{isPt ? 'JSON Copiado!' : 'Copied!'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{isPt ? 'Copiar JSON' : 'Copy JSON'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );

  if (embedded) {
    return (
      <>
        <div
          className={
            isDesktop
              ? 'flex h-full flex-col overflow-hidden px-[1.65cqw] pt-[0.65cqw] pb-[0.95cqw]'
              : 'flex min-h-full flex-col px-0.5 py-1 pb-6'
          }
        >
          <OrnatePageTitleBlock
            icon={activeTitleIcon}
            title={activeTitle}
            subtitle={t.summaryLine}
            isDesktop={isDesktop}
            sizeVariant="medium"
          />

          {renderSubTabBar()}

          <motion.div
            key={activeTab}
            initial={{ opacity: 0.01, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={
              isDesktop
                ? 'mt-[0.45cqw] flex min-h-0 flex-1 flex-col overflow-hidden'
                : 'mt-3 flex flex-col'
            }
          >
            {renderMainCatalogBody()}
          </motion.div>
        </div>

        {typeof document !== 'undefined'
          ? createPortal(renderOverlays(), document.body)
          : renderOverlays()}
      </>
    );
  }

  return (
    <div className="viewport-shell relative m-0 flex flex-col items-center justify-start bg-[#120C07] p-0 text-[#F0EBDD] md:justify-center">
      {isDesktop ? (
        <>
          {/* Complementary Ambient Backdrop for Ultrawide / Tall Desktop Viewports */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden"
          >
            <img
              src={PLANNER_BOOK_BG_SRC}
              alt=""
              loading="eager"
              decoding="sync"
              fetchPriority="high"
              draggable={false}
              className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl brightness-[0.45] saturate-110"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#171208]/45 via-transparent to-[#140D06]/55" />
          </div>

          {/* Desktop & Tablet Open-Book Reconstruction Stage (>= 768px) */}
          <div
            aria-label={`HOMELAND FORGE — ${t.title}`}
            className="review-book-stage relative z-10 select-none"
          >
            <img
              src={PLANNER_BOOK_BG_SRC}
              alt=""
              loading="eager"
              decoding="sync"
              fetchPriority="high"
              draggable={false}
              className="pointer-events-none absolute inset-0 block h-full w-full"
            />

            <div className="absolute inset-0">
              <button
                type="button"
                onClick={onBackToHome}
                aria-label={t.back}
                title={t.back}
                style={{ left: '1.35%', width: '14.65%', top: '2.2%', height: '13.5%' }}
                className="absolute z-30 cursor-pointer rounded-[0.8cqw] transition-colors hover:bg-[#F5D68E]/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8BE54]"
              />

              <div
                className="absolute z-30 flex flex-col gap-[0.28cqw] px-[0.38cqw]"
                style={{ left: '1.35%', width: '14.65%', top: '17.3%' }}
              >
                <div className="grid grid-cols-[1.24fr_0.96fr] items-center gap-[0.24cqw]">
                  <motion.button
                    type="button"
                    onClick={onBackToHome}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.965 }}
                    transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                    title={t.back}
                    className="group flex w-full cursor-pointer items-center justify-center gap-[0.24cqw] rounded-[0.68cqw] border-[0.11cqw] border-[#C9963B]/75 bg-[#0F2013]/92 px-[0.32cqw] py-[0.28cqw] font-serif-book text-[0.64cqw] font-bold text-[#FFF4DA] shadow-[inset_0_1px_0_rgba(255,232,165,0.16),0_2px_6px_rgba(0,0,0,0.45)] transition-colors hover:border-[#E8BE54] hover:bg-[#19331E] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#E8BE54]"
                  >
                    <ArrowLeft className="h-[0.72cqw] w-[0.72cqw] shrink-0 text-[#E6BC5A] transition-transform duration-150 group-hover:-translate-x-[0.1cqw]" />
                    <span className="truncate whitespace-nowrap">{t.back}</span>
                  </motion.button>
                  <LanguageSelector
                    value={language}
                    onChange={onChangeLanguage}
                    ariaLabel={isPt ? 'Idioma' : 'Language'}
                    variant="sidebar"
                    dropdownAlign="left"
                  />
                </div>

                <div className="rounded-[0.72cqw] border-[0.11cqw] border-[#C9963B]/75 bg-[#0F2013]/92 px-[0.52cqw] py-[0.32cqw] shadow-[inset_0_1px_0_rgba(255,232,165,0.16),0_2px_6px_rgba(0,0,0,0.45)]">
                  <div className="flex items-center justify-center gap-[0.28cqw]">
                    <BookOpen className="h-[0.74cqw] w-[0.74cqw] shrink-0 text-[#F2CB68]" />
                    <span className="truncate font-display-book text-[0.66cqw] font-bold tracking-[0.04em] text-[#F5DB8B]">
                      {t.title}
                    </span>
                  </div>
                  <div className="mt-[0.18cqw] text-center font-serif-book text-[0.54cqw] leading-snug text-[#D8CEB3] tabular-nums">
                    {catalog.entries.length} {isPt ? 'receitas' : 'recipes'} · {foodEnergyCount}{' '}
                    {isPt ? 'comidas' : 'foods'}
                  </div>
                </div>
              </div>

              {CATALOG_FEATURE_FLAGS.showExportJson && (
                <div
                  style={{ left: '1.35%', width: '14.65%', top: '47.6%', height: '4.15%' }}
                  className="absolute z-20"
                >
                  <motion.button
                    type="button"
                    onClick={() => {
                      setCopiedJson(false);
                      setExportJsonOpen(true);
                    }}
                    whileHover={{ x: 3, scale: 1.016 }}
                    whileTap={{ scale: 0.975 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    title={
                      isPt
                        ? 'Gerar JSON dos itens e receitas adicionados manualmente para colar no chat'
                        : 'Export manually added items and recipes as JSON to paste in chat'
                    }
                    className="group relative flex h-full w-full cursor-pointer items-center justify-between pl-[1.48cqw] pr-[1.45cqw] text-[#FFF4DA] transition-all duration-150 hover:brightness-110"
                  >
                    <SidebarPlaqueFrame active={customExport.totalChanges > 0} tone="brown" />
                    <span className="relative z-10 flex min-w-0 items-center gap-[0.36cqw]">
                      <FileJson className="h-[0.88cqw] w-[0.88cqw] shrink-0 text-[#E9C474] transition-transform duration-150 group-hover:scale-110 group-hover:text-[#FFE28A]" />
                      <span className="truncate font-serif-book text-[0.68cqw] font-bold drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]">
                        {isPt ? 'Exportar JSON' : 'Export JSON'}
                      </span>
                    </span>
                    {customExport.totalChanges > 0 && (
                      <span className="relative z-10 ml-[0.22cqw] shrink-0 rounded-[0.24cqw] border border-[#D4A44C]/65 bg-[#241505]/90 px-[0.28cqw] py-[0.04cqw] font-mono text-[0.58cqw] font-bold tabular-nums text-[#F3DB9B]">
                        {customExport.totalChanges}
                      </span>
                    )}
                  </motion.button>
                </div>
              )}

              {CATALOG_FEATURE_FLAGS.showCertifyCode && (
                <div
                  style={{ left: '1.35%', width: '14.65%', top: '52.7%', height: '4.15%' }}
                  className="absolute z-20"
                >
                  <motion.button
                    type="button"
                    onClick={handleVerifyCodeSync}
                    disabled={verifyingCode}
                    whileHover={verifyingCode ? undefined : { x: 3, scale: 1.016 }}
                    whileTap={verifyingCode ? undefined : { scale: 0.975 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    title={
                      isPt
                        ? 'Verificar e certificar que todos os itens e receitas estão salvos no código do site'
                        : 'Verify and certify all items & recipes are saved in site code'
                    }
                    className="group relative flex h-full w-full cursor-pointer items-center justify-between pl-[1.48cqw] pr-[1.45cqw] text-[#FFF4DA] transition-all duration-150 hover:brightness-110 disabled:opacity-65"
                  >
                    <SidebarPlaqueFrame active={false} tone="brown" />
                    <span className="relative z-10 flex min-w-0 items-center gap-[0.36cqw]">
                      {verifyingCode ? (
                        <Loader2 className="h-[0.88cqw] w-[0.88cqw] shrink-0 animate-spin text-[#A7F3D0]" />
                      ) : (
                        <ShieldCheck className="h-[0.88cqw] w-[0.88cqw] shrink-0 text-[#A7F3D0] transition-transform duration-150 group-hover:scale-110" />
                      )}
                      <span className="truncate font-serif-book text-[0.68cqw] font-bold drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]">
                        {isPt ? 'Certificar Código' : 'Verify Code'}
                      </span>
                    </span>
                  </motion.button>
                </div>
              )}

              <main
                style={{ left: '17.35%', width: '81.55%', top: '1.65%', height: '96.7%' }}
                className="absolute z-20 flex flex-col overflow-hidden px-[1.65cqw] pt-[0.65cqw] pb-[0.95cqw]"
              >
                <OrnatePageTitleBlock
                  icon={activeTitleIcon}
                  title={activeTitle}
                  subtitle={t.summaryLine}
                  isDesktop={true}
                  sizeVariant="medium"
                />

                {renderSubTabBar()}

                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0.01, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-[0.45cqw] flex min-h-0 flex-1 flex-col overflow-hidden"
                >
                  {renderMainCatalogBody()}
                </motion.div>
              </main>
            </div>
          </div>
        </>
      ) : (
        <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-[#101A12] text-[#2F1B0B]">
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
          >
            <img
              src={PLANNER_BOOK_BG_SRC}
              alt=""
              loading="eager"
              decoding="async"
              draggable={false}
              className="h-full w-full scale-110 object-cover opacity-22 blur-2xl brightness-75 saturate-110"
            />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(24,52,29,0.52)_0%,rgba(13,26,15,0.88)_65%,rgba(10,16,9,0.96)_100%)]" />
          </div>

          <header className="sticky top-0 z-30 border-b-2 border-[#C9963B]/80 bg-gradient-to-b from-[#1E3A22] via-[#142817] to-[#0D1C10] px-3 py-2.5 shadow-[0_6px_22px_rgba(5,12,5,0.65)] backdrop-blur-sm">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label={t.title}
                className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-xl border border-[#C9963B]/75 bg-[#0F2013] text-[#F1CA6C]"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="flex min-w-0 items-center gap-1.5">
                <OrnateFleuronBracket tone="gold" className="hidden h-3 w-5 shrink-0 xs:block" />
                <h1 className="hf-hero-title-gold truncate text-base font-black tracking-wide">
                  {t.title} · {t.tabs[activeTab]}
                </h1>
              </div>

              <LanguageSelector
                value={language}
                onChange={onChangeLanguage}
                ariaLabel={isPt ? 'Idioma' : 'Language'}
                compact
              />
            </div>
          </header>

          <AnimatePresence>
            {mobileNavOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="fixed inset-0 z-50 flex bg-black/65 backdrop-blur-[2px]"
                onClick={() => setMobileNavOpen(false)}
              >
                <motion.aside
                  initial={{ x: '-100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '-100%' }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="hf-frame-forest flex h-full w-72 max-w-[82vw] flex-col gap-3 border-r-2 border-[#C9963B] p-4 text-[#F0EBDD]"
                >
                  <div className="flex items-center justify-between border-b border-[#C9963B]/45 pb-3">
                    <span className="hf-hero-title-gold text-base font-black tracking-wide">
                      HOMELAND FORGE
                    </span>
                    <button
                      type="button"
                      onClick={() => setMobileNavOpen(false)}
                      aria-label={t.drawer.close}
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#C9963B]/60 bg-[#0F2013] text-[#F5ECD7]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      onBackToHome?.();
                    }}
                    className="flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#C9963B]/75 bg-[#0F2013] px-3 py-2 font-serif-book text-xs font-bold text-[#FFF4DA]"
                  >
                    <ArrowLeft className="h-4 w-4 text-[#E6BC5A]" />
                    <span>{t.back}</span>
                  </button>

                  {(CATALOG_FEATURE_FLAGS.showExportJson || CATALOG_FEATURE_FLAGS.showCertifyCode) && (
                    <div className="mt-auto space-y-2 border-t border-[#C9963B]/45 pt-3">
                      {CATALOG_FEATURE_FLAGS.showExportJson && (
                        <button
                          type="button"
                          onClick={() => {
                            setMobileNavOpen(false);
                            setCopiedJson(false);
                            setExportJsonOpen(true);
                          }}
                          className="flex min-h-[42px] w-full cursor-pointer items-center justify-between rounded-xl border border-[#C9963B]/75 bg-[#362209] px-3 py-2 font-serif-book text-xs font-bold text-[#F9E8C0]"
                        >
                          <span className="flex items-center gap-2">
                            <FileJson className="h-4 w-4 text-[#F1CA6C]" />
                            <span>{isPt ? 'Exportar JSON' : 'Export JSON'}</span>
                          </span>
                          {customExport.totalChanges > 0 && (
                            <span className="font-mono">{customExport.totalChanges}</span>
                          )}
                        </button>
                      )}
                      {CATALOG_FEATURE_FLAGS.showCertifyCode && (
                        <button
                          type="button"
                          onClick={() => {
                            setMobileNavOpen(false);
                            handleVerifyCodeSync();
                          }}
                          disabled={verifyingCode}
                          className="flex min-h-[42px] w-full cursor-pointer items-center gap-2 rounded-xl border border-[#C9963B]/75 bg-[#241605] px-3 py-2 font-serif-book text-xs font-bold text-[#FBF2DC] disabled:opacity-60"
                        >
                          {verifyingCode ? (
                            <Loader2 className="h-4 w-4 animate-spin text-[#A7F3D0]" />
                          ) : (
                            <ShieldCheck className="h-4 w-4 text-[#A7F3D0]" />
                          )}
                          <span>{isPt ? 'Certificar no Código' : 'Verify Code Sync'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </motion.aside>
              </motion.div>
            )}
          </AnimatePresence>

          <main className="relative z-10 mx-auto w-full max-w-[1440px] flex-1 px-3 py-4 pb-8">
            {renderSubTabBar()}
            <motion.div
              key={activeTab}
              initial={{ opacity: 0.01, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="mt-3"
            >
              {renderMainCatalogBody()}
            </motion.div>
          </main>
        </div>
      )}

      {renderOverlays()}
    </div>
  );
}
