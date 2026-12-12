import { AnimatePresence, motion } from 'motion/react';
import { Check, Plus, RotateCcw, Search, Sparkles, Sprout, Trash2, Wrench, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { normalizeSlug } from '../../db/auditEngine';
import { useDatabase } from '../../db/databaseStore';
import type { ItemRecord, RecipeByproduct, RecipeIngredient, RecipeRecord } from '../../db/types';
import type { LanguageCode } from '../../i18n/translations';
import { ACTIVE_EVENT_ID } from '../../optimizer/eventCatalog';
import { FACILITIES } from '../../optimizer/facilityConfig';
import { QUICK_PREFIX, canonicalBaseItemName } from '../../optimizer/models';
import {
  buildLearnedFacilityUnlocks,
  CLIMATE_LABELS,
  FACILITY_NAME_TO_ID,
  getFacilityDisplayName,
  getFacilityRvUnlock,
  normalizeFacilitySlug,
  type CatalogRecipeEntry,
  type ClimateKey,
  type SellCurrencyKey,
} from './catalogData';

export interface PreselectedIngredient {
  itemId: string;
  namePt: string;
  nameEn: string;
  imageUrl: string | null;
}

interface CatalogCreateModalProps {
  open: boolean;
  initialMode: 'recipe' | 'seed_tree';
  editEntry?: CatalogRecipeEntry | null;
  preselectedIngredient?: PreselectedIngredient | null;
  language: LanguageCode;
  catalogEntries: CatalogRecipeEntry[];
  onClose: () => void;
  onCreated: (createdKey?: string) => void;
}

interface ItemOption {
  itemId: string;
  namePt: string;
  nameEn: string;
  imageUrl: string | null;
  sellValue: number;
  foodEnergy: number | null;
  searchTerms: string[];
}

interface CreateDraftIngredient {
  itemId: string;
  namePt: string;
  nameEn: string;
  imageUrl: string | null;
  quantity: number;
}

interface CatalogCreateDraft {
  mode: 'recipe' | 'seed_tree';
  outputMode: 'new' | 'existing';
  namePt: string;
  nameEn: string;
  existingOutputId: string;
  imageUrl: string;
  facilitySlug: string;
  facLevel: string;
  customFacLevelMode: boolean;
  rvLevel: string;
  yieldQty: string;
  timeMins: string;
  timeSecs: string;
  sellValue: string;
  sellCurrency: SellCurrencyKey;
  seedCost: string;
  foodEnergy: string;
  climate: '' | ClimateKey;
  byproductItemId: string;
  byproductQty: string;
  notes: string;
  isEventItem: boolean;
  ingredients: CreateDraftIngredient[];
}

const CREATE_DRAFT_STORAGE_KEY = 'hf_catalog_create_draft_v1';

function draftHasUserContent(draft: CatalogCreateDraft): boolean {
  return Boolean(
    draft.namePt.trim() ||
      draft.nameEn.trim() ||
      draft.ingredients.length > 0 ||
      draft.sellValue.trim() ||
      draft.seedCost.trim() ||
      draft.foodEnergy.trim() ||
      draft.byproductItemId ||
      draft.byproductQty.trim() ||
      draft.imageUrl.trim() ||
      draft.notes.trim() ||
      draft.climate !== '' ||
      draft.isEventItem ||
      draft.outputMode === 'existing',
  );
}

function loadCreateDraft(): CatalogCreateDraft | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(CREATE_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CatalogCreateDraft> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    const draft: CatalogCreateDraft = {
      mode: parsed.mode === 'seed_tree' ? 'seed_tree' : 'recipe',
      outputMode: parsed.outputMode === 'existing' ? 'existing' : 'new',
      namePt: typeof parsed.namePt === 'string' ? parsed.namePt : '',
      nameEn: typeof parsed.nameEn === 'string' ? parsed.nameEn : '',
      existingOutputId: typeof parsed.existingOutputId === 'string' ? parsed.existingOutputId : 'potato',
      imageUrl: typeof parsed.imageUrl === 'string' ? parsed.imageUrl : '',
      facilitySlug: typeof parsed.facilitySlug === 'string' ? parsed.facilitySlug : 'blazing_stove',
      facLevel: typeof parsed.facLevel === 'string' ? parsed.facLevel : '1',
      customFacLevelMode: Boolean(parsed.customFacLevelMode),
      rvLevel: typeof parsed.rvLevel === 'string' ? parsed.rvLevel : '1',
      yieldQty: typeof parsed.yieldQty === 'string' ? parsed.yieldQty : '1',
      timeMins: typeof parsed.timeMins === 'string' ? parsed.timeMins : '10',
      timeSecs: typeof parsed.timeSecs === 'string' ? parsed.timeSecs : '0',
      sellValue: typeof parsed.sellValue === 'string' ? parsed.sellValue : '',
      sellCurrency:
        parsed.sellCurrency === 'aniimo_exp' ||
        parsed.sellCurrency === 'aniipods' ||
        parsed.sellCurrency === 'none'
          ? parsed.sellCurrency
          : 'coins',
      seedCost: typeof parsed.seedCost === 'string' ? parsed.seedCost : '',
      foodEnergy: typeof parsed.foodEnergy === 'string' ? parsed.foodEnergy : '',
      climate:
        parsed.climate === 'Warm' ||
        parsed.climate === 'Scorching' ||
        parsed.climate === 'Cool' ||
        parsed.climate === 'Freeze' ||
        parsed.climate === 'Adequate'
          ? parsed.climate
          : '',
      byproductItemId: typeof parsed.byproductItemId === 'string' ? parsed.byproductItemId : '',
      byproductQty: typeof parsed.byproductQty === 'string' ? parsed.byproductQty : '',
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      isEventItem: Boolean(parsed.isEventItem),
      ingredients: Array.isArray(parsed.ingredients) ? parsed.ingredients : [],
    };
    return draftHasUserContent(draft) ? draft : null;
  } catch {
    return null;
  }
}

function saveCreateDraft(draft: CatalogCreateDraft): void {
  try {
    if (typeof window === 'undefined') return;
    if (draftHasUserContent(draft)) {
      window.localStorage.setItem(CREATE_DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } else {
      window.localStorage.removeItem(CREATE_DRAFT_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

function clearStoredCreateDraft(): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(CREATE_DRAFT_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

const CLIMATE_OPTIONS: Array<{ value: '' | ClimateKey; pt: string; en: string }> = [
  { value: '', pt: '-', en: '-' },
  { value: 'Warm', pt: `${CLIMATE_LABELS.Warm.pt} (Fornalha Térmica)`, en: `${CLIMATE_LABELS.Warm.en} (Heat Furnace)` },
  { value: 'Scorching', pt: `${CLIMATE_LABELS.Scorching.pt} (Fornalha Térmica)`, en: `${CLIMATE_LABELS.Scorching.en} (Heat Furnace)` },
  { value: 'Cool', pt: `${CLIMATE_LABELS.Cool.pt} (Unid. Resfriamento)`, en: `${CLIMATE_LABELS.Cool.en} (Cooling Unit)` },
  { value: 'Freeze', pt: `${CLIMATE_LABELS.Freeze.pt} (Unid. Resfriamento)`, en: `${CLIMATE_LABELS.Freeze.en} (Cooling Unit)` },
  { value: 'Adequate', pt: `${CLIMATE_LABELS.Adequate.pt} (Lâmpada Solar)`, en: `${CLIMATE_LABELS.Adequate.en} (Sunlamp)` },
];

export function CatalogCreateModal({
  open,
  initialMode,
  editEntry = null,
  preselectedIngredient,
  language,
  catalogEntries,
  onClose,
  onCreated,
}: CatalogCreateModalProps) {
  const db = useDatabase();
  const isPt = language === 'pt-BR';
  const isEdit = Boolean(editEntry);

  const [mode, setMode] = useState<'recipe' | 'seed_tree'>(initialMode);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Shared / Output Item fields
  const [outputMode, setOutputMode] = useState<'new' | 'existing'>('new');
  const [namePt, setNamePt] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [existingOutputId, setExistingOutputId] = useState('potato');
  const [outputSearch, setOutputSearch] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [showIconPicker, setShowIconPicker] = useState(false);

  // Facility / Seed fields
  const [facilitySlug, setFacilitySlug] = useState('blazing_stove');
  const [facLevel, setFacLevel] = useState('1');
  const [rvLevel, setRvLevel] = useState('1');
  const [yieldQty, setYieldQty] = useState('1');
  const [timeMins, setTimeMins] = useState('10');
  const [timeSecs, setTimeSecs] = useState('0');
  const [sellValue, setSellValue] = useState('');
  const [sellCurrency, setSellCurrency] = useState<SellCurrencyKey>('coins');
  const [seedCost, setSeedCost] = useState('');
  const [foodEnergy, setFoodEnergy] = useState('');
  const [climate, setClimate] = useState<'' | ClimateKey>('');
  const [byproductItemId, setByproductItemId] = useState('');
  const [byproductQty, setByproductQty] = useState('');
  const [notes, setNotes] = useState('');
  const [isEventItem, setIsEventItem] = useState(false);

  // Ingredients (for recipe mode)
  const [ingredients, setIngredients] = useState<CreateDraftIngredient[]>([]);
  const [ingSearch, setIngSearch] = useState('');
  const [ingQtyDraft, setIngQtyDraft] = useState('1');
  const [restoredDraftBanner, setRestoredDraftBanner] = useState(false);

  const wasOpenRef = useRef(false);
  const lastEditKeyRef = useRef<string | null>(null);
  const draftHydratedRef = useRef(false);

  const learnedUnlocks = useMemo(
    () => buildLearnedFacilityUnlocks(db.recipes, db.recipeMeta),
    [db.recipes, db.recipeMeta],
  );

  const facilityList = useMemo(() => {
    return FACILITIES.filter((f) => f.category !== 'Environment').map((f) => {
      const slug = normalizeFacilitySlug(f.slug);
      return {
        slug,
        name: f.name,
        label: getFacilityDisplayName(f.name, language),
        unlocks: learnedUnlocks[slug] ?? f.unlocks,
      };
    });
  }, [language, learnedUnlocks]);

  const itemOptions = useMemo<ItemOption[]>(() => {
    const map = new Map<string, ItemOption>();
    const resolveCanonicalId = (rawId: string): string => {
      if (rawId === 'quick_natural_mineral_water') return 'natural_mineral_spring_water';
      return canonicalBaseItemName(rawId);
    };

    const appendSearchTerms = (opt: ItemOption, rawId: string, pt: string, en: string) => {
      for (const term of [rawId, pt, en]) {
        const lower = term.trim().toLowerCase();
        if (lower && !opt.searchTerms.includes(lower)) {
          opt.searchTerms.push(lower);
        }
      }
    };

    // Pass 1: register standard (non-quick) items first so canonical names/values win
    for (const entry of catalogEntries) {
      if (entry.itemId.startsWith(QUICK_PREFIX) || entry.isQuickRecipe) continue;
      const existing = map.get(entry.itemId);
      if (!existing) {
        map.set(entry.itemId, {
          itemId: entry.itemId,
          namePt: entry.namePt,
          nameEn: entry.nameEn,
          imageUrl: entry.imageUrl,
          sellValue: entry.sellValue,
          foodEnergy: entry.foodEnergy,
          searchTerms: [],
        });
      } else if (!existing.imageUrl && entry.imageUrl) {
        existing.imageUrl = entry.imageUrl;
      }
      appendSearchTerms(map.get(entry.itemId)!, entry.itemId, entry.namePt, entry.nameEn);
    }
    for (const item of db.items) {
      if (item.id.startsWith(QUICK_PREFIX) || item.category === 'quick_recipe') continue;
      const pt = item.name?.['pt-BR']?.trim() || item.name?.en || item.id;
      const en = item.name?.en || item.id;
      if (!map.has(item.id)) {
        map.set(item.id, {
          itemId: item.id,
          namePt: pt,
          nameEn: en,
          imageUrl: item.image_url ?? null,
          sellValue: item.sell_price ?? 0,
          foodEnergy: item.food_energy ?? null,
          searchTerms: [],
        });
      }
      appendSearchTerms(map.get(item.id)!, item.id, pt, en);
    }

    // Pass 2: fold quick_ variants into their canonical item (or add standalone if no base exists)
    for (const entry of catalogEntries) {
      if (!entry.itemId.startsWith(QUICK_PREFIX) && !entry.isQuickRecipe) continue;
      const canonId = resolveCanonicalId(entry.itemId);
      const existing = map.get(canonId);
      if (existing) {
        if (!existing.imageUrl && entry.imageUrl) existing.imageUrl = entry.imageUrl;
        appendSearchTerms(existing, entry.itemId, entry.namePt, entry.nameEn);
      } else {
        map.set(canonId, {
          itemId: entry.itemId,
          namePt: entry.namePt,
          nameEn: entry.nameEn,
          imageUrl: entry.imageUrl,
          sellValue: entry.sellValue,
          foodEnergy: entry.foodEnergy,
          searchTerms: [],
        });
        appendSearchTerms(map.get(canonId)!, entry.itemId, entry.namePt, entry.nameEn);
      }
    }
    for (const item of db.items) {
      if (!item.id.startsWith(QUICK_PREFIX) && item.category !== 'quick_recipe') continue;
      const canonId = resolveCanonicalId(item.id);
      const pt = item.name?.['pt-BR']?.trim() || item.name?.en || item.id;
      const en = item.name?.en || item.id;
      const existing = map.get(canonId);
      if (existing) {
        if (!existing.imageUrl && item.image_url) existing.imageUrl = item.image_url;
        appendSearchTerms(existing, item.id, pt, en);
      } else if (item.category !== 'quick_recipe') {
        map.set(item.id, {
          itemId: item.id,
          namePt: pt,
          nameEn: en,
          imageUrl: item.image_url ?? null,
          sellValue: item.sell_price ?? 0,
          foodEnergy: item.food_energy ?? null,
          searchTerms: [],
        });
        appendSearchTerms(map.get(item.id)!, item.id, pt, en);
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      (isPt ? a.namePt : a.nameEn).localeCompare(isPt ? b.namePt : b.nameEn),
    );
  }, [catalogEntries, db.items, isPt]);

  const itemOptionByCanonId = useMemo(() => {
    const m = new Map<string, ItemOption>();
    for (const opt of itemOptions) {
      m.set(canonicalBaseItemName(opt.itemId), opt);
    }
    return m;
  }, [itemOptions]);

  const normalizeDraftIngredient = (ing: CreateDraftIngredient): CreateDraftIngredient => {
    const rawCanon =
      ing.itemId === 'quick_natural_mineral_water'
        ? 'natural_mineral_spring_water'
        : canonicalBaseItemName(ing.itemId);
    const pooled = itemOptionByCanonId.get(rawCanon);
    if (!pooled) return ing;
    return {
      itemId: pooled.itemId,
      namePt: pooled.namePt,
      nameEn: pooled.nameEn,
      imageUrl: pooled.imageUrl ?? ing.imageUrl,
      quantity: ing.quantity,
    };
  };

  const normalizeIngredientList = (list: CreateDraftIngredient[]): CreateDraftIngredient[] => {
    const out: CreateDraftIngredient[] = [];
    for (const raw of list) {
      const norm = normalizeDraftIngredient(raw);
      const existing = out.find((p) => canonicalBaseItemName(p.itemId) === canonicalBaseItemName(norm.itemId));
      if (existing) {
        existing.quantity += Math.max(1, norm.quantity || 1);
      } else {
        out.push({ ...norm, quantity: Math.max(1, norm.quantity || 1) });
      }
    }
    return out;
  };

  const filteredOutputOptions = useMemo(() => {
    const q = outputSearch.trim().toLowerCase();
    if (!q) return itemOptions.slice(0, 40);
    return itemOptions
      .filter((o) => o.searchTerms.some((term) => term.includes(q)))
      .slice(0, 40);
  }, [itemOptions, outputSearch]);

  const filteredIngOptions = useMemo(() => {
    const q = ingSearch.trim().toLowerCase();
    if (!q) return itemOptions.slice(0, 24);
    return itemOptions
      .filter((o) => o.searchTerms.some((term) => term.includes(q)))
      .slice(0, 24);
  }, [ingSearch, itemOptions]);

  const iconChoices = useMemo(
    () => itemOptions.filter((o) => Boolean(o.imageUrl)).slice(0, 48),
    [itemOptions],
  );

  const byproductOptions = useMemo(() => {
    const commonIds = ['mineral_sand', 'wood_block'] as const;
    const commonDefaults: Record<(typeof commonIds)[number], { pt: string; en: string }> = {
      mineral_sand: { pt: 'Areia Mineral', en: 'Mineral Sand' },
      wood_block: { pt: 'Bloco de Madeira', en: 'Wood Blocks' },
    };
    const commonList: ItemOption[] = commonIds.map((cid) => {
      const existing = itemOptions.find((o) => o.itemId === cid);
      return (
        existing ?? {
          itemId: cid,
          namePt: commonDefaults[cid].pt,
          nameEn: commonDefaults[cid].en,
          imageUrl: null,
          sellValue: 0,
          foodEnergy: null,
          searchTerms: [cid],
        }
      );
    });
    const commonSet = new Set<string>(commonIds);
    const others = itemOptions.filter((o) => !commonSet.has(o.itemId));
    return { commonList, others };
  }, [itemOptions]);

  const [customFacLevelMode, setCustomFacLevelMode] = useState(false);

  const selectedFacility = useMemo(
    () => facilityList.find((f) => f.slug === normalizeFacilitySlug(facilitySlug)) ?? facilityList[0],
    [facilityList, facilitySlug],
  );

  const definedFacilityLevels = useMemo(() => {
    const unlocks = selectedFacility?.unlocks ?? { 1: 1 };
    return Object.keys(unlocks)
      .map(Number)
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => a - b)
      .map((lv) => ({ lv, rv: unlocks[lv] ?? 1 }));
  }, [selectedFacility]);

  const savedRvForFacLevel = useMemo(() => {
    const parsedLv = Number(facLevel);
    if (!Number.isFinite(parsedLv) || parsedLv < 1) return null;
    const slug = normalizeFacilitySlug(facilitySlug);
    const rv = learnedUnlocks[slug]?.[Math.round(parsedLv)];
    return typeof rv === 'number' && rv >= 1 ? rv : null;
  }, [facLevel, facilitySlug, learnedUnlocks]);

  // Sync RV level suggestion when facility or facility level changes
  const suggestRvLevel = (slug: string, lv: number) => {
    const norm = normalizeFacilitySlug(slug);
    const fac = facilityList.find((f) => f.slug === norm);
    const unlocks = learnedUnlocks[norm] ?? fac?.unlocks;
    return String(getFacilityRvUnlock(unlocks, lv));
  };

  const resetBlankCreateForm = (
    nextMode: 'recipe' | 'seed_tree',
    preselected?: PreselectedIngredient | null,
  ) => {
    setMode(nextMode);
    setOutputMode('new');
    setNamePt('');
    setNameEn('');
    setExistingOutputId('potato');
    setImageUrl('');
    setYieldQty('1');
    setSellValue('');
    setSellCurrency('coins');
    setSeedCost('');
    setFoodEnergy('');
    setClimate('');
    setByproductItemId('');
    setByproductQty('');
    setNotes('');
    setIsEventItem(false);
    setRestoredDraftBanner(false);

    if (nextMode === 'seed_tree') {
      setFacilitySlug('farmland');
      setFacLevel('2');
      setCustomFacLevelMode(false);
      setRvLevel(suggestRvLevel('farmland', 2));
      setTimeMins('40');
      setTimeSecs('0');
      setIngredients([]);
    } else {
      setFacilitySlug('blazing_stove');
      setFacLevel('1');
      setCustomFacLevelMode(false);
      setRvLevel(suggestRvLevel('blazing_stove', 1));
      setTimeMins('10');
      setTimeSecs('0');
      setIngredients(
        preselected ? normalizeIngredientList([{ ...preselected, quantity: 1 }]) : [],
      );
    }
  };

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      lastEditKeyRef.current = null;
      draftHydratedRef.current = false;
      return;
    }

    const editKey = editEntry?.key ?? null;
    if (wasOpenRef.current && lastEditKeyRef.current === editKey) {
      return;
    }
    wasOpenRef.current = true;
    lastEditKeyRef.current = editKey;

    setError('');
    setSubmitting(false);
    setOutputSearch('');
    setShowIconPicker(false);
    setIngSearch('');
    setIngQtyDraft('1');
    setRestoredDraftBanner(false);

    if (editEntry) {
      draftHydratedRef.current = false;
      const isSeedOrTree =
        editEntry.facility === 'Farmland' || editEntry.facility === 'Woodland';
      const resolvedSlug = normalizeFacilitySlug(
        editEntry.origFacilitySlug ||
          FACILITY_NAME_TO_ID[editEntry.facility] ||
          'blazing_stove',
      );
      const facDef = facilityList.find((f) => f.slug === resolvedSlug);
      const definedKeys = facDef
        ? Object.keys(facDef.unlocks).map(Number)
        : [];
      const sec = Math.max(0, Math.round(editEntry.productionTimeSec ?? 0));
      const existingRec = editEntry.recipeId
        ? db.recipesById.get(editEntry.recipeId)
        : undefined;
      const existingByproductId =
        existingRec?.byproduct?.item_id ??
        editEntry.byproduct?.itemId ??
        (editEntry.byproduct?.nameEn === 'Wood Blocks'
          ? 'wood_block'
          : editEntry.byproduct?.nameEn === 'Mineral Sand'
            ? 'mineral_sand'
            : '');
      const existingByproductQty =
        existingRec?.byproduct?.quantity ?? editEntry.byproduct?.quantity ?? null;

      setMode(isSeedOrTree ? 'seed_tree' : 'recipe');
      setOutputMode('new');
      setNamePt(editEntry.namePt);
      setNameEn(editEntry.nameEn);
      setImageUrl(editEntry.imageUrl ?? '');
      setFacilitySlug(resolvedSlug);
      setFacLevel(String(editEntry.facilityLevelReq));
      setCustomFacLevelMode(
        definedKeys.length > 0 && !definedKeys.includes(editEntry.facilityLevelReq),
      );
      setRvLevel(String(editEntry.rvUnlockLevel));
      setYieldQty(String(editEntry.yieldAmount || 1));
      setTimeMins(String(Math.floor(sec / 60)));
      setTimeSecs(String(sec % 60));
      setSellValue(editEntry.sellValue > 0 ? String(editEntry.sellValue) : '');
      setSellCurrency(editEntry.sellCurrency);
      setSeedCost(editEntry.seedCost !== null ? String(editEntry.seedCost) : '');
      setFoodEnergy(editEntry.foodEnergy !== null ? String(editEntry.foodEnergy) : '');
      setClimate(editEntry.climate ?? '');
      setByproductItemId(existingByproductId);
      setByproductQty(
        existingByproductQty !== null && existingByproductQty > 0
          ? String(existingByproductQty)
          : '',
      );
      setIngredients(normalizeIngredientList(editEntry.ingredients.map((ing) => ({ ...ing }))));
      setNotes(existingRec?.notes ?? '');
      setIsEventItem(Boolean(editEntry.isEvent));
      return;
    }

    const savedDraft = loadCreateDraft();
    if (savedDraft) {
      setMode(savedDraft.mode);
      setOutputMode(savedDraft.outputMode);
      setNamePt(savedDraft.namePt);
      setNameEn(savedDraft.nameEn);
      setExistingOutputId(savedDraft.existingOutputId);
      setImageUrl(savedDraft.imageUrl);
      setFacilitySlug(savedDraft.facilitySlug);
      setFacLevel(savedDraft.facLevel);
      setCustomFacLevelMode(savedDraft.customFacLevelMode);
      setRvLevel(savedDraft.rvLevel);
      setYieldQty(savedDraft.yieldQty);
      setTimeMins(savedDraft.timeMins);
      setTimeSecs(savedDraft.timeSecs);
      setSellValue(savedDraft.sellValue);
      setSellCurrency(savedDraft.sellCurrency);
      setSeedCost(savedDraft.seedCost);
      setFoodEnergy(savedDraft.foodEnergy);
      setClimate(savedDraft.climate);
      setByproductItemId(savedDraft.byproductItemId);
      setByproductQty(savedDraft.byproductQty);
      setNotes(savedDraft.notes);
      setIsEventItem(Boolean(savedDraft.isEventItem));
      if (
        preselectedIngredient &&
        !savedDraft.ingredients.some(
          (i) =>
            canonicalBaseItemName(i.itemId) === canonicalBaseItemName(preselectedIngredient.itemId),
        )
      ) {
        setIngredients(
          normalizeIngredientList([...savedDraft.ingredients, { ...preselectedIngredient, quantity: 1 }]),
        );
      } else {
        setIngredients(normalizeIngredientList(savedDraft.ingredients));
      }
      setRestoredDraftBanner(true);
      draftHydratedRef.current = true;
      return;
    }

    resetBlankCreateForm(initialMode, preselectedIngredient);
    draftHydratedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMode, editEntry, preselectedIngredient]);

  const hasUnsavedInputs = Boolean(
    namePt.trim() ||
      nameEn.trim() ||
      ingredients.length > 0 ||
      sellValue.trim() ||
      seedCost.trim() ||
      foodEnergy.trim() ||
      byproductItemId ||
      byproductQty.trim() ||
      imageUrl.trim() ||
      notes.trim() ||
      climate !== '' ||
      isEventItem ||
      outputMode === 'existing',
  );

  // Auto-save create-mode progress so moving away or closing to check the catalog never loses work
  useEffect(() => {
    if (!open || isEdit || !draftHydratedRef.current) return;
    saveCreateDraft({
      mode,
      outputMode,
      namePt,
      nameEn,
      existingOutputId,
      imageUrl,
      facilitySlug,
      facLevel,
      customFacLevelMode,
      rvLevel,
      yieldQty,
      timeMins,
      timeSecs,
      sellValue,
      sellCurrency,
      seedCost,
      foodEnergy,
      climate,
      byproductItemId,
      byproductQty,
      notes,
      isEventItem,
      ingredients,
    });
  }, [
    open,
    isEdit,
    mode,
    outputMode,
    namePt,
    nameEn,
    existingOutputId,
    imageUrl,
    facilitySlug,
    facLevel,
    customFacLevelMode,
    rvLevel,
    yieldQty,
    timeMins,
    timeSecs,
    sellValue,
    sellCurrency,
    seedCost,
    foodEnergy,
    climate,
    byproductItemId,
    byproductQty,
    notes,
    isEventItem,
    ingredients,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !hasUnsavedInputs && !isEdit) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, hasUnsavedInputs, isEdit]);

  const switchMode = (next: 'recipe' | 'seed_tree') => {
    setMode(next);
    setError('');
    setCustomFacLevelMode(false);
    if (next === 'seed_tree') {
      setFacilitySlug('farmland');
      setFacLevel('2');
      setRvLevel(suggestRvLevel('farmland', 2));
      setTimeMins('40');
      setTimeSecs('0');
    } else {
      setFacilitySlug('blazing_stove');
      setFacLevel('1');
      setRvLevel(suggestRvLevel('blazing_stove', 1));
      setTimeMins('10');
      setTimeSecs('0');
    }
  };

  const handleFacilityChange = (slug: string) => {
    setFacilitySlug(slug);
    setCustomFacLevelMode(false);
    const fac = facilityList.find((f) => f.slug === slug);
    const keys = fac
      ? Object.keys(fac.unlocks)
          .map(Number)
          .filter((n) => Number.isFinite(n))
          .sort((a, b) => a - b)
      : [1];
    const currentLv = Math.max(1, Number(facLevel) || 1);
    const nextLv = keys.includes(currentLv) ? currentLv : (keys[0] ?? 1);
    setFacLevel(String(nextLv));
    setRvLevel(suggestRvLevel(slug, nextLv));
  };

  const handleFacLevelChange = (val: string) => {
    setFacLevel(val);
    const parsed = Number(val);
    if (Number.isFinite(parsed) && parsed >= 1) {
      setRvLevel(suggestRvLevel(facilitySlug, Math.round(parsed)));
    }
  };

  const addIngredient = (opt: ItemOption) => {
    const qty = Math.max(1, Math.round(Number(ingQtyDraft) || 1));
    const canonOptId = canonicalBaseItemName(opt.itemId);
    setIngredients((prev) => {
      const idx = prev.findIndex((p) => canonicalBaseItemName(p.itemId) === canonOptId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          itemId: opt.itemId,
          namePt: opt.namePt,
          nameEn: opt.nameEn,
          imageUrl: opt.imageUrl ?? copy[idx].imageUrl,
          quantity: copy[idx].quantity + qty,
        };
        return copy;
      }
      return [
        ...prev,
        {
          itemId: opt.itemId,
          namePt: opt.namePt,
          nameEn: opt.nameEn,
          imageUrl: opt.imageUrl,
          quantity: qty,
        },
      ];
    });
    setIngSearch('');
  };

  const uniqueItemId = (baseSlug: string): string => {
    let candidate = baseSlug || `custom_item_${Date.now()}`;
    let n = 2;
    while (db.itemsById.has(candidate)) {
      candidate = `${baseSlug}_${n}`;
      n += 1;
    }
    return candidate;
  };

  const uniqueRecipeId = (baseSlug: string): string => {
    let candidate = baseSlug || `custom_recipe_${Date.now()}`;
    let n = 2;
    while (db.recipesById.has(candidate)) {
      candidate = `${baseSlug}_${n}`;
      n += 1;
    }
    return candidate;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    const isSeedTree = mode === 'seed_tree';
    const useExistingItem = outputMode === 'existing';

    const cleanPt = namePt.trim();
    const cleanEn = nameEn.trim() || cleanPt;

    if (!useExistingItem && !cleanPt && !cleanEn) {
      setError(
        isPt
          ? 'Informe o nome do item/receita.'
          : 'Please enter the item/recipe name.',
      );
      return;
    }

    if (useExistingItem && !existingOutputId) {
      setError(
        isPt
          ? 'Selecione um item de saída existente.'
          : 'Please select an existing output item.',
      );
      return;
    }

    const totalSec =
      Math.max(0, Math.round(Number(timeMins) || 0)) * 60 +
      Math.max(0, Math.round(Number(timeSecs) || 0));
    const parsedYield = Math.max(1, Math.round(Number(yieldQty) || 1));
    const parsedFacLv = Math.max(1, Math.round(Number(facLevel) || 1));
    const parsedRvLv = Math.max(1, Math.round(Number(rvLevel) || 1));
    const parsedSell = sellValue.trim() !== '' ? Math.max(0, Number(sellValue) || 0) : null;
    const parsedFood = foodEnergy.trim() !== '' ? Math.max(0, Number(foodEnergy) || 0) : null;
    const parsedSeedCost =
      isSeedTree && seedCost.trim() !== '' ? Math.max(0, Number(seedCost) || 0) : null;

    const cleanByproductId = byproductItemId.trim();
    let parsedByproduct: RecipeByproduct | null = null;
    if (cleanByproductId) {
      const qtyNum = Number(byproductQty);
      if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
        setError(
          isPt
            ? 'Informe uma quantidade maior que 0 para o subproduto.'
            : 'Please enter a quantity greater than 0 for the byproduct.',
        );
        return;
      }
      const matchedOpt =
        byproductOptions.commonList.find((o) => o.itemId === cleanByproductId) ??
        itemOptions.find((o) => o.itemId === cleanByproductId);
      parsedByproduct = {
        item_id: cleanByproductId,
        display_name: matchedOpt?.nameEn ?? cleanByproductId,
        quantity: qtyNum,
      };
    }

    setSubmitting(true);
    try {
      const normalizedIngredients = !isSeedTree ? normalizeIngredientList(ingredients) : [];
      const recipeIngredients: RecipeIngredient[] | null =
        !isSeedTree && normalizedIngredients.length > 0
          ? normalizedIngredients.map((ing) => ({
              item_id: ing.itemId,
              display_name: ing.nameEn,
              quantity: Math.max(1, Math.round(ing.quantity)),
            }))
          : null;

      if (isEdit && editEntry) {
        const targetItemId = editEntry.itemId;
        const sharedByMultiple =
          catalogEntries.filter((entry) => entry.itemId === targetItemId).length > 1;
        const existingItem = db.itemsById.get(targetItemId);
        const resolvedSellCurrency = parsedSell !== null ? sellCurrency : 'none';

        const targetEventId = isEventItem
          ? editEntry.eventNameEn === 'Magical Wonder Night'
            ? 'magical_wonder_night_2026'
            : ACTIVE_EVENT_ID
          : null;

        if (!existingItem) {
          const newItem: ItemRecord = {
            id: targetItemId,
            name: {
              en: cleanEn,
              'pt-BR': cleanPt || cleanEn,
              es: null,
            },
            category: isSeedTree ? 'raw_resource' : 'crafted_good',
            category_label: isSeedTree ? 'Home Materials' : 'Crafted Goods',
            purchase_price: parsedSeedCost,
            sell_price: parsedSell,
            sell_currency: resolvedSellCurrency,
            food_energy: parsedFood,
            image_url: imageUrl.trim() || null,
            availability: isEventItem ? 'event_limited' : 'permanent',
            event_id: targetEventId,
            origin: isSeedTree ? 'gathered' : 'crafted',
            acquisition: {
              mode: 'home_production',
              facility: facilityList.find((f) => f.slug === facilitySlug)?.name ?? facilitySlug,
              facility_level: parsedFacLv,
              output_quantity: parsedYield,
            },
            growth_time_seconds: isSeedTree && totalSec > 0 ? totalSec : null,
            production_time_seconds: !isSeedTree && totalSec > 0 ? totalSec : null,
            data_status: 'modified_in_audit',
            verification_status: 'edited_in_catalog',
            source: { name: 'Catalog editor' },
            notes: notes.trim() || null,
          };
          const itemCreateRes = await db.createItem(newItem, 'Edited in Catalog');
          if (!itemCreateRes.ok) {
            setError(
              itemCreateRes.error || (isPt ? 'Erro ao salvar item.' : 'Failed to save item.'),
            );
            return;
          }
        } else if (!sharedByMultiple) {
          const itemPatch: Partial<ItemRecord> = {
            name: {
              en: cleanEn,
              'pt-BR': cleanPt || cleanEn,
              es: existingItem.name?.es ?? null,
            },
            image_url: imageUrl.trim() || null,
            sell_price: parsedSell,
            sell_currency: resolvedSellCurrency,
            food_energy: parsedFood,
            availability: isEventItem ? 'event_limited' : 'permanent',
            event_id: isEventItem ? (existingItem.event_id ?? targetEventId) : null,
            ...(isSeedTree ? { purchase_price: parsedSeedCost } : {}),
            ...(isSeedTree
              ? { growth_time_seconds: totalSec > 0 ? totalSec : null }
              : { production_time_seconds: totalSec > 0 ? totalSec : null }),
          };
          const itemUpdRes = await db.updateItem(targetItemId, itemPatch, {
            note: 'Edited in Catalog',
            changeSource: 'manual_audit',
          });
          if (!itemUpdRes.ok) {
            setError(
              itemUpdRes.error || (isPt ? 'Erro ao atualizar item.' : 'Failed to update item.'),
            );
            return;
          }
        }

        const editedName = {
          en: cleanEn,
          'pt-BR': cleanPt || cleanEn,
          es: null,
        };

        let finalRecipeId = editEntry.recipeId;
        if (editEntry.recipeId && db.recipesById.has(editEntry.recipeId)) {
          const existingRecObj = db.recipesById.get(editEntry.recipeId);
          const recipePatch: Partial<RecipeRecord> = {
            name: editedName,
            image_url: imageUrl.trim() || null,
            output_quantity: parsedYield,
            ingredients: recipeIngredients,
            facility_id: facilitySlug,
            facility_level_required: parsedFacLv,
            motorhome_level_required: parsedRvLv,
            production_time_seconds: totalSec > 0 ? totalSec : null,
            food_energy: parsedFood,
            seed_cost: isSeedTree ? parsedSeedCost : null,
            sell_value: parsedSell,
            sell_currency: resolvedSellCurrency,
            environment_requirement: climate || null,
            byproduct: parsedByproduct,
            availability: isEventItem ? 'event_limited' : 'permanent',
            event_id: isEventItem ? (existingRecObj?.event_id ?? targetEventId) : null,
            data_status: 'modified_in_audit',
            verification_status: 'edited_in_catalog',
            source: { name: 'Catalog editor' },
            notes: notes.trim() || null,
          };
          const recUpdRes = await db.updateRecipe(editEntry.recipeId, recipePatch, {
            note: 'Edited in Catalog',
            changeSource: 'manual_audit',
          });
          if (!recUpdRes.ok) {
            setError(
              recUpdRes.error ||
                (isPt ? 'Erro ao atualizar receita.' : 'Failed to update recipe.'),
            );
            return;
          }
        } else {
          const canonicalId = uniqueRecipeId(
            `${editEntry.origFacilitySlug || facilitySlug}__${targetItemId}`,
          );
          finalRecipeId = canonicalId;
          const overrideRecipe: RecipeRecord = {
            id: canonicalId,
            name: editedName,
            image_url: imageUrl.trim() || null,
            output_item_id: targetItemId,
            output_quantity: parsedYield,
            ingredients: recipeIngredients,
            facility_id: facilitySlug,
            facility_level_required: parsedFacLv,
            motorhome_level_required: parsedRvLv,
            workload: null,
            production_time_seconds: totalSec > 0 ? totalSec : null,
            food_energy: parsedFood,
            seed_cost: isSeedTree ? parsedSeedCost : null,
            sell_value: parsedSell,
            sell_currency: resolvedSellCurrency,
            environment_requirement: climate || null,
            byproduct: parsedByproduct,
            method: isSeedTree ? 'farming' : 'aniimo_work',
            availability: isEventItem ? 'event_limited' : 'permanent',
            event_id: targetEventId,
            data_status: 'modified_in_audit',
            verification_status: 'edited_in_catalog',
            source: { name: 'Catalog editor' },
            notes: notes.trim() || null,
          };
          const recCreateRes = await db.createRecipe(overrideRecipe, 'Edited in Catalog');
          if (!recCreateRes.ok) {
            setError(
              recCreateRes.error ||
                (isPt ? 'Erro ao salvar alterações.' : 'Failed to save recipe changes.'),
            );
            return;
          }
        }

        const facDisplay = facilityList.find((f) => f.slug === facilitySlug)?.name ?? facilitySlug;
        const baseKey = `${facDisplay}::${targetItemId}`;
        const hasDifferentBase = catalogEntries.some(
          (entry) => entry.key === baseKey && entry.recipeId !== editEntry.recipeId,
        );
        onCreated(
          hasDifferentBase && finalRecipeId ? `${baseKey}::${finalRecipeId}` : baseKey,
        );
        onClose();
        return;
      }

      let targetItemId = existingOutputId;

      if (!useExistingItem) {
        const slugBase = normalizeSlug(cleanEn || cleanPt).replace(/-/g, '_');
        targetItemId = uniqueItemId(slugBase);
        const newItem: ItemRecord = {
          id: targetItemId,
          name: {
            en: cleanEn,
            'pt-BR': cleanPt || cleanEn,
            es: null,
          },
          category: isSeedTree ? 'raw_resource' : 'crafted_good',
          category_label: isSeedTree ? 'Home Materials' : 'Crafted Goods',
          purchase_price: parsedSeedCost,
          sell_price: parsedSell,
          sell_currency: parsedSell !== null ? sellCurrency : 'none',
          food_energy: parsedFood,
          image_url: imageUrl.trim() || null,
          availability: isEventItem ? 'event_limited' : 'permanent',
          event_id: isEventItem ? ACTIVE_EVENT_ID : null,
          origin: isSeedTree ? 'gathered' : 'crafted',
          acquisition: {
            mode: 'home_production',
            facility: facilityList.find((f) => f.slug === facilitySlug)?.name ?? facilitySlug,
            facility_level: parsedFacLv,
            output_quantity: parsedYield,
          },
          growth_time_seconds: isSeedTree && totalSec > 0 ? totalSec : null,
          production_time_seconds: !isSeedTree && totalSec > 0 ? totalSec : null,
          data_status: 'created_in_audit_pending_verification',
          verification_status: 'created_by_user_unverified',
          source: { name: 'Catalog creator' },
          notes: notes.trim() || null,
        };
        const itemRes = await db.createItem(newItem);
        if (!itemRes.ok) {
          setError(itemRes.error || (isPt ? 'Erro ao salvar item.' : 'Failed to save item.'));
          return;
        }
      }

      const recipeBaseSlug = normalizeSlug(`${facilitySlug}_${targetItemId}`).replace(/-/g, '_');
      const recipeId = uniqueRecipeId(recipeBaseSlug);
      const customRecipeName =
        cleanPt || cleanEn
          ? {
              en: cleanEn,
              'pt-BR': cleanPt || cleanEn,
              es: null,
            }
          : null;

      const newRecipe: RecipeRecord = {
        id: recipeId,
        name: useExistingItem ? customRecipeName : null,
        image_url: imageUrl.trim() || null,
        output_item_id: targetItemId,
        output_quantity: parsedYield,
        ingredients: recipeIngredients,
        facility_id: facilitySlug,
        facility_level_required: parsedFacLv,
        motorhome_level_required: parsedRvLv,
        workload: null,
        production_time_seconds: totalSec > 0 ? totalSec : null,
        food_energy: parsedFood,
        seed_cost: parsedSeedCost,
        sell_value: parsedSell,
        sell_currency: parsedSell !== null ? sellCurrency : 'none',
        environment_requirement: climate || null,
        byproduct: parsedByproduct,
        method: isSeedTree ? 'farming' : 'aniimo_work',
        availability: isEventItem ? 'event_limited' : 'permanent',
        event_id: isEventItem ? ACTIVE_EVENT_ID : null,
        data_status: 'created_in_audit_pending_verification',
        verification_status: 'created_by_user_unverified',
        source: { name: 'Catalog creator' },
        notes: notes.trim() || null,
      };

      const recRes = await db.createRecipe(newRecipe);
      if (!recRes.ok) {
        setError(recRes.error || (isPt ? 'Erro ao salvar receita.' : 'Failed to save recipe.'));
        return;
      }

      const facDisplay = facilityList.find((f) => f.slug === facilitySlug)?.name ?? facilitySlug;
      const baseKey = `${facDisplay}::${targetItemId}`;
      const hasBase = catalogEntries.some((entry) => entry.key === baseKey);
      clearStoredCreateDraft();
      setRestoredDraftBanner(false);
      onCreated(hasBase ? `${baseKey}::${recipeId}` : baseKey);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const t = isPt
    ? {
        title: isEdit
          ? mode === 'seed_tree'
            ? 'Editar Semente ou Árvore'
            : 'Editar Receita'
          : mode === 'seed_tree'
            ? 'Adicionar Semente ou Árvore'
            : 'Adicionar Nova Receita',
        subtitle: isEdit
          ? 'Atualize os dados da receita — tudo é salvo no catálogo do projeto.'
          : mode === 'seed_tree'
            ? 'Cadastre uma nova cultura da Fazenda ou árvore do Bosque no catálogo.'
            : 'Crie uma receita de instalação usando sementes ou ingredientes existentes.',
        modeRecipe: 'Receita de Instalação',
        modeSeed: 'Semente / Árvore',
        placeLabel: 'Onde cultivar',
        farmOption: 'Fazenda (Semente)',
        woodOption: 'Bosque (Árvore)',
        machineLabel: 'Instalação',
        outputModeNew: 'Novo item',
        outputModeExisting: 'Item existente (receita alternativa)',
        nameLabel:
          !isEdit && outputMode === 'existing'
            ? 'Nome personalizado da receita (opcional)'
            : 'Nome (Português) *',
        nameEnLabel: 'Nome em Inglês (opcional)',
        selectExistingLabel: 'Qual item esta receita produz?',
        searchItemPlaceholder: 'Filtrar item...',
        yieldLabel: 'Rendimento (Qtd.)',
        minsLabel: 'Minutos',
        secsLabel: 'Segundos',
        seedCostLabel: isEventItem
          ? 'Custo (Frutas Sino de Gelo)'
          : 'Custo Semente/Muda',
        eventToggleTitle: 'Item do Evento (Ode ao Gelo Estelar)',
        eventToggleActiveHint: 'Marcado como item/receita do evento ativo — entra automaticamente quando o modo evento está ligado.',
        eventToggleInactiveHint: 'Marque se esta receita ou cultivo pertence ao evento Ode ao Gelo Estelar.',
        eventBadgeOn: 'Evento Ativo',
        eventBadgeOff: 'Marcar como Evento',
        sellLabel: 'Venda por unidade',
        foodLabel: 'Comida de Aniimo',
        climateLabel: 'Adaptação de Clima',
        byproductSectionLabel: 'Subproduto gerado junto (opcional)',
        byproductItemLabel: 'Subproduto',
        byproductNoneOption: 'Nenhum subproduto',
        byproductCommonGroup: 'Mais comuns',
        byproductAllGroup: 'Outros itens do catálogo',
        byproductQtyLabel: 'Qtd. subproduto',
        byproductHint: 'Ex.: Mina Nv. 7 produz 2 Minério de Prata + 165 Areia Mineral.',
        facLvLabel: 'Nível da Instalação',
        rvLvLabel: 'Motorhome Nv.',
        rvAutoFilledHint: 'Puxado do nível salvo',
        iconLabel: 'Ícone (opcional)',
        pickIconBtn: 'Escolher ícone do catálogo',
        hideIconBtn: 'Ocultar lista',
        iconUrlPlaceholder: 'Ou cole o caminho/URL do ícone',
        ingredientsLabel: 'Ingredientes / Sementes usados',
        ingSearchPlaceholder: 'Buscar semente ou item para adicionar...',
        ingQtyLabel: 'Qtd.',
        noIngredientsYet: 'Nenhum ingrediente adicionado ainda — busque abaixo para incluir sementes ou insumos.',
        notesLabel: 'Observação (opcional)',
        cancelBtn: 'Cancelar',
        saveBtn: submitting
          ? 'Salvando...'
          : isEdit
            ? 'Salvar Alterações'
            : 'Salvar no Catálogo',
      }
    : {
        title: isEdit
          ? mode === 'seed_tree'
            ? 'Edit Seed or Tree'
            : 'Edit Recipe'
          : mode === 'seed_tree'
            ? 'Add Seed or Tree'
            : 'Add New Recipe',
        subtitle: isEdit
          ? 'Update this recipe — changes are saved directly to the project catalog.'
          : mode === 'seed_tree'
            ? 'Register a new Farmland seed or Woodland tree in the catalog.'
            : 'Create a machine recipe using existing seeds or ingredients.',
        modeRecipe: 'Machine Recipe',
        modeSeed: 'Seed / Tree',
        placeLabel: 'Facility',
        farmOption: 'Farmland (Seed)',
        woodOption: 'Woodland (Tree)',
        machineLabel: 'Machine / Facility',
        outputModeNew: 'New item',
        outputModeExisting: 'Existing item (alternate recipe)',
        nameLabel:
          !isEdit && outputMode === 'existing'
            ? 'Custom recipe name (optional)'
            : 'Name (Portuguese / Default) *',
        nameEnLabel: 'English Name (optional)',
        selectExistingLabel: 'Which item does this recipe produce?',
        searchItemPlaceholder: 'Filter items...',
        yieldLabel: 'Yield (Qty)',
        minsLabel: 'Minutes',
        secsLabel: 'Seconds',
        seedCostLabel: isEventItem
          ? 'Cost (Frostbell Fruits)'
          : 'Seed / Sapling Cost',
        eventToggleTitle: 'Event Item (Starfrost Ode)',
        eventToggleActiveHint: 'Marked as an active event item/recipe — included automatically when Event mode is enabled.',
        eventToggleInactiveHint: 'Enable if this recipe or crop belongs to the Starfrost Ode event.',
        eventBadgeOn: 'Event Item',
        eventBadgeOff: 'Mark as Event',
        sellLabel: 'Sell price (each)',
        foodLabel: 'Food Energy',
        climateLabel: 'Climate Adaptation',
        byproductSectionLabel: 'Bonus Byproduct (optional)',
        byproductItemLabel: 'Byproduct Item',
        byproductNoneOption: 'No byproduct',
        byproductCommonGroup: 'Common byproducts',
        byproductAllGroup: 'Other catalog items',
        byproductQtyLabel: 'Byproduct Qty',
        byproductHint: 'e.g. Mine Lv. 7 yields 2 Silver Ore + 165 Mineral Sand.',
        facLvLabel: 'Machine Level',
        rvLvLabel: 'RV Level',
        rvAutoFilledHint: 'Auto-filled from saved level',
        iconLabel: 'Icon (optional)',
        pickIconBtn: 'Pick icon from catalog',
        hideIconBtn: 'Hide list',
        iconUrlPlaceholder: 'Or paste icon path/URL',
        ingredientsLabel: 'Required Ingredients / Seeds',
        ingSearchPlaceholder: 'Search seed or item to add...',
        ingQtyLabel: 'Qty',
        noIngredientsYet: 'No ingredients added yet — search below to pick seeds or materials.',
        notesLabel: 'Note (optional)',
        cancelBtn: 'Cancel',
        saveBtn: submitting
          ? 'Saving...'
          : isEdit
            ? 'Save Changes'
            : 'Save to Catalog',
      };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="catalog-create-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t.title}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-[2px] md:items-center md:p-4"
        >
          <motion.div
            key="catalog-create-dialog"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="hf-table-parchment flex max-h-[92svh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border-2 border-[#C9963B] text-[#2E1A0B] shadow-2xl md:max-h-[90vh] md:rounded-2xl"
          >
        {/* Header */}
        <div className="hf-frame-forest flex items-start justify-between gap-3 border-b-2 border-[#C9963B]/80 px-5 py-3.5 text-[#FAF0D6]">
          <div className="min-w-0">
            <h2 className="hf-hero-title-gold text-base font-extrabold tracking-wide sm:text-lg">
              {t.title}
            </h2>
            <p className="mt-0.5 font-serif-book text-xs text-[#DFD2AE]">{t.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancelBtn}
            className="hf-tactile flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#C9963B]/60 bg-[#0F2013] text-[#F5ECD7] hover:border-[#E8BE54] hover:bg-[#1E3B23] md:min-h-0 md:min-w-0 md:p-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher (Create only) */}
        {!isEdit && (
          <div className="border-b border-[#B98D46]/35 bg-[#EFE0BE] px-5 py-2.5">
            <div className="inline-flex w-full rounded-lg border border-[#B98D46]/50 bg-[#F7EACE] p-1 sm:w-auto">
              <button
                type="button"
                onClick={() => switchMode('recipe')}
                className={`relative inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-1.5 font-serif-book text-xs font-semibold transition-colors sm:flex-initial md:min-h-0 ${
                  mode === 'recipe'
                    ? 'text-[#F9EED2]'
                    : 'text-[#4C2E14] hover:bg-[#EFE0BF]'
                }`}
              >
                {mode === 'recipe' && (
                  <motion.span
                    layoutId="catalog-create-mode-pill"
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-md bg-[#25442A]"
                  />
                )}
                <Wrench className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{t.modeRecipe}</span>
              </button>
              <button
                type="button"
                onClick={() => switchMode('seed_tree')}
                className={`relative inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-1.5 font-serif-book text-xs font-semibold transition-colors sm:flex-initial md:min-h-0 ${
                  mode === 'seed_tree'
                    ? 'text-[#F9EED2]'
                    : 'text-[#4C2E14] hover:bg-[#EFE0BF]'
                }`}
              >
                {mode === 'seed_tree' && (
                  <motion.span
                    layoutId="catalog-create-mode-pill"
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-md bg-[#25442A]"
                  />
                )}
                <Sprout className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{t.modeSeed}</span>
              </button>
            </div>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 font-serif-book text-xs">
            {restoredDraftBanner && !isEdit && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#B98D46]/55 bg-[#EFE0BE] px-3.5 py-2 text-xs text-[#4C2E14]">
                <span>
                  {isPt
                    ? 'Rascunho em andamento mantido automaticamente.'
                    : 'Draft in progress automatically restored.'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    clearStoredCreateDraft();
                    resetBlankCreateForm(mode, null);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#8E5D2D]/45 bg-[#FCF5E5] px-2.5 py-1 text-[11px] font-semibold text-[#5E3A1B] hover:bg-[#F6E8C9]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{isPt ? 'Limpar rascunho' : 'Clear draft'}</span>
                </button>
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-[#9E2A2B]/50 bg-[#FADBD8] px-3.5 py-2.5 text-xs font-semibold text-[#781F20]">
                {error}
              </div>
            )}

            {/* Output target toggle */}
            <div className="space-y-2 rounded-xl border border-[#B98D46]/45 bg-[#FCF5E5] p-3.5">
              {!isEdit && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOutputMode('new')}
                    className={`min-h-[36px] cursor-pointer rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      outputMode === 'new'
                        ? 'border-[#25442A] bg-[#25442A] text-[#F9EED2]'
                        : 'border-[#B48543]/45 bg-[#F6E8C9] text-[#4C2E14]'
                    }`}
                  >
                    {t.outputModeNew}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutputMode('existing')}
                    className={`min-h-[36px] cursor-pointer rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      outputMode === 'existing'
                        ? 'border-[#25442A] bg-[#25442A] text-[#F9EED2]'
                        : 'border-[#B48543]/45 bg-[#F6E8C9] text-[#4C2E14]'
                    }`}
                  >
                    {t.outputModeExisting}
                  </button>
                </div>
              )}

              {!isEdit && outputMode === 'existing' && (
                <div className="space-y-2 pt-1">
                  <label className="block font-semibold text-[#5E3A1B]">
                    {t.selectExistingLabel}
                  </label>
                  <input
                    type="search"
                    value={outputSearch}
                    onChange={(e) => setOutputSearch(e.target.value)}
                    placeholder={t.searchItemPlaceholder}
                    className="min-h-[40px] w-full rounded-lg border border-[#B48543]/55 bg-[#FBF4E4] px-3 py-1.5 text-xs text-[#2E1A0B] placeholder:text-[#8E6942] focus:border-[#7B4D1E] focus:outline-none"
                  />
                  <select
                    value={existingOutputId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setExistingOutputId(nextId);
                      const found = itemOptions.find((o) => o.itemId === nextId);
                      if (found) {
                        if (!sellValue && found.sellValue > 0) setSellValue(String(found.sellValue));
                        if (!foodEnergy && found.foodEnergy) setFoodEnergy(String(found.foodEnergy));
                      }
                    }}
                    className="min-h-[42px] w-full rounded-lg border border-[#B48543]/60 bg-white px-3 py-2 text-xs font-medium text-[#2E1A0B] focus:border-[#7B4D1E] focus:outline-none"
                  >
                    {filteredOutputOptions.map((opt) => (
                      <option key={opt.itemId} value={opt.itemId}>
                        {isPt ? opt.namePt : opt.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-[#5E3A1B]">
                    {t.nameLabel}
                  </label>
                  <input
                    type="text"
                    value={namePt}
                    onChange={(e) => setNamePt(e.target.value)}
                    placeholder={
                      mode === 'seed_tree'
                        ? isPt
                          ? 'Ex.: Batata Especial'
                          : 'e.g. Special Potato'
                        : isPt
                          ? 'Ex.: Torta de Batata'
                          : 'e.g. Potato Pie'
                    }
                    className="min-h-[42px] w-full rounded-lg border border-[#B48543]/60 bg-white px-3 py-1.5 text-xs text-[#2E1A0B] focus:border-[#7B4D1E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#5E3A1B]">
                    {t.nameEnLabel}
                  </label>
                  <input
                    type="text"
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    placeholder="e.g. Special Potato"
                    className="min-h-[42px] w-full rounded-lg border border-[#B48543]/60 bg-white px-3 py-1.5 text-xs text-[#2E1A0B] focus:border-[#7B4D1E] focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-1.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={isEventItem}
                  onClick={() => setIsEventItem((prev) => !prev)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                    isEventItem
                      ? 'border-[#3B5718] bg-[#E8F1DC] text-[#1D3511]'
                      : 'border-[#B48543]/45 bg-[#F6E8C9]/70 text-[#4C2E14] hover:border-[#7B4D1E]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Sparkles
                      className={`h-4 w-4 shrink-0 ${
                        isEventItem ? 'text-[#2D6217]' : 'text-[#8E5D2D]'
                      }`}
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-bold">{t.eventToggleTitle}</span>
                      <span className="block text-[11px] opacity-85">
                        {isEventItem ? t.eventToggleActiveHint : t.eventToggleInactiveHint}
                      </span>
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-bold ${
                      isEventItem
                        ? 'bg-[#25442A] text-[#F9EED2]'
                        : 'border border-[#B48543]/60 bg-white text-[#5E3A1B]'
                    }`}
                  >
                    {isEventItem ? t.eventBadgeOn : t.eventBadgeOff}
                  </span>
                </button>
              </div>
            </div>

            {/* Facility & Unlock */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-1">
                <label className="mb-1 block font-semibold text-[#5E3A1B]">
                  {mode === 'seed_tree' ? t.placeLabel : t.machineLabel}
                </label>
                {mode === 'seed_tree' ? (
                  <select
                    value={facilitySlug}
                    onChange={(e) => handleFacilityChange(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3 py-1.5 text-xs font-medium text-[#2E1A0B] focus:border-[#7B4D1E] focus:outline-none"
                  >
                    <option value="farmland">{t.farmOption}</option>
                    <option value="woodland">{t.woodOption}</option>
                  </select>
                ) : (
                  <select
                    value={facilitySlug}
                    onChange={(e) => handleFacilityChange(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3 py-1.5 text-xs font-medium text-[#2E1A0B] focus:border-[#7B4D1E] focus:outline-none"
                  >
                    {facilityList.map((f) => (
                      <option key={f.slug} value={f.slug}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#5E3A1B]">
                  {t.facLvLabel}
                </label>
                {!customFacLevelMode && definedFacilityLevels.length > 0 ? (
                  <select
                    value={
                      definedFacilityLevels.some((d) => String(d.lv) === facLevel)
                        ? facLevel
                        : '__custom__'
                    }
                    onChange={(e) => {
                      if (e.target.value === '__custom__') {
                        setCustomFacLevelMode(true);
                      } else {
                        handleFacLevelChange(e.target.value);
                      }
                    }}
                    className="min-h-[42px] w-full rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3 py-1.5 text-xs font-medium text-[#2E1A0B] tabular-nums focus:border-[#7B4D1E] focus:outline-none"
                  >
                    {definedFacilityLevels.map((d) => (
                      <option key={d.lv} value={String(d.lv)}>
                        {isPt
                          ? `Nv. ${d.lv} (MH Nv. ${d.rv})`
                          : `Lv. ${d.lv} (RV Lv. ${d.rv})`}
                      </option>
                    ))}
                    <option value="__custom__">
                      {isPt ? 'Outro nível...' : 'Custom level...'}
                    </option>
                  </select>
                ) : (
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={facLevel}
                      onChange={(e) => handleFacLevelChange(e.target.value)}
                      className="min-h-[42px] min-w-0 flex-1 rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3 py-1.5 text-xs text-[#2E1A0B] tabular-nums focus:border-[#7B4D1E] focus:outline-none"
                    />
                    {definedFacilityLevels.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCustomFacLevelMode(false);
                          const fallback = String(definedFacilityLevels[0].lv);
                          handleFacLevelChange(fallback);
                        }}
                        className="min-h-[42px] cursor-pointer rounded-lg border border-[#B48543]/60 bg-[#F6E8C9] px-2.5 text-[11px] font-semibold text-[#4C2E14] hover:bg-[#E7D1A4]"
                      >
                        {isPt ? 'Lista' : 'List'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#5E3A1B]">
                  {t.rvLvLabel}
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={rvLevel}
                  onChange={(e) => setRvLevel(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3 py-1.5 text-xs text-[#2E1A0B] tabular-nums focus:border-[#7B4D1E] focus:outline-none"
                />
                {savedRvForFacLevel !== null && Number(rvLevel) === savedRvForFacLevel && (
                  <p className="mt-1 text-[11px] font-medium text-[#25442A] tabular-nums">
                    {t.rvAutoFilledHint} (Nv. {facLevel})
                  </p>
                )}
              </div>
            </div>

            {/* Ingredients Section (Recipe Mode) */}
            {mode === 'recipe' && (
              <div className="space-y-2.5 rounded-xl border border-[#B98D46]/45 bg-[#FCF5E5] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#5E3A1B]">{t.ingredientsLabel}</span>
                  <span className="text-[11px] text-[#7A5128] tabular-nums">
                    {ingredients.length}{' '}
                    {isPt
                      ? ingredients.length === 1
                        ? 'item'
                        : 'itens'
                      : ingredients.length === 1
                        ? 'item'
                        : 'items'}
                  </span>
                </div>

                {ingredients.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#B98D46]/50 bg-[#F7EACE]/60 px-3 py-2 text-[11px] text-[#6F4821]">
                    {t.noIngredientsYet}
                  </p>
                ) : (
                  <div className="divide-y divide-[#C9A368]/30 rounded-lg border border-[#B98D46]/45 bg-white">
                    {ingredients.map((ing) => (
                      <div
                        key={ing.itemId}
                        className="flex items-center justify-between gap-2 px-3 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          {ing.imageUrl && (
                            <img
                              src={ing.imageUrl}
                              alt=""
                              className="h-6 w-6 shrink-0 rounded border border-[#9E7037]/25 bg-[#FBF4E4] object-contain p-0.5"
                            />
                          )}
                          <span className="truncate font-semibold text-[#2E1A0B]">
                            {isPt ? ing.namePt : ing.nameEn}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            value={ing.quantity}
                            onChange={(e) => {
                              const nextQty = Math.max(1, Number(e.target.value) || 1);
                              setIngredients((prev) =>
                                prev.map((p) =>
                                  p.itemId === ing.itemId ? { ...p, quantity: nextQty } : p,
                                ),
                              );
                            }}
                            className="w-16 rounded border border-[#B48543]/60 bg-[#FCF5E5] px-2 py-1 text-right text-xs font-semibold tabular-nums focus:border-[#7B4D1E] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setIngredients((prev) => prev.filter((p) => p.itemId !== ing.itemId))
                            }
                            aria-label="Remover"
                            className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded border border-[#B98D46]/35 text-[#8E322C] hover:bg-[#FADBD8]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A4E24]" />
                    <input
                      type="search"
                      value={ingSearch}
                      onChange={(e) => setIngSearch(e.target.value)}
                      placeholder={t.ingSearchPlaceholder}
                      className="min-h-[40px] w-full rounded-lg border border-[#B48543]/60 bg-white py-1.5 pl-8 pr-3 text-xs text-[#2E1A0B] focus:border-[#7B4D1E] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[#5E3A1B]">
                      {t.ingQtyLabel}:
                    </span>
                    <input
                      type="number"
                      min={1}
                      value={ingQtyDraft}
                      onChange={(e) => setIngQtyDraft(e.target.value)}
                      className="min-h-[40px] w-16 rounded-lg border border-[#B48543]/60 bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-[#7B4D1E] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pt-1">
                  {filteredIngOptions.map((opt) => (
                    <button
                      key={opt.itemId}
                      type="button"
                      onClick={() => addIngredient(opt)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#B98D46]/50 bg-white px-2 py-1 text-[11px] font-medium text-[#2E1A0B] transition-colors hover:border-[#25442A] hover:bg-[#EFE0BF]"
                    >
                      {opt.imageUrl && (
                        <img
                          src={opt.imageUrl}
                          alt=""
                          className="h-4 w-4 shrink-0 object-contain"
                        />
                      )}
                      <span>{isPt ? opt.namePt : opt.nameEn}</span>
                      <Plus className="h-3 w-3 text-[#25442A]" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Yield, Time, Sell, Food Energy */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block font-semibold text-[#5E3A1B]">
                  {t.yieldLabel}
                </label>
                <input
                  type="number"
                  min={1}
                  value={yieldQty}
                  onChange={(e) => setYieldQty(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3 py-1.5 text-xs text-[#2E1A0B] tabular-nums focus:border-[#7B4D1E] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#5E3A1B]">
                  {t.minsLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  value={timeMins}
                  onChange={(e) => setTimeMins(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3 py-1.5 text-xs text-[#2E1A0B] tabular-nums focus:border-[#7B4D1E] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#5E3A1B]">
                  {t.secsLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={timeSecs}
                  onChange={(e) => setTimeSecs(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3 py-1.5 text-xs text-[#2E1A0B] tabular-nums focus:border-[#7B4D1E] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#5E3A1B]">
                  {t.foodLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  value={foodEnergy}
                  onChange={(e) => setFoodEnergy(e.target.value)}
                  placeholder="0"
                  className="min-h-[42px] w-full rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3 py-1.5 text-xs text-[#2E1A0B] tabular-nums focus:border-[#7B4D1E] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-semibold text-[#5E3A1B]">
                  {t.sellLabel}
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={0}
                    value={sellValue}
                    onChange={(e) => setSellValue(e.target.value)}
                    placeholder="0"
                    className="min-h-[42px] min-w-0 flex-1 rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3 py-1.5 text-xs text-[#2E1A0B] tabular-nums focus:border-[#7B4D1E] focus:outline-none"
                  />
                  <select
                    value={sellCurrency}
                    onChange={(e) => setSellCurrency(e.target.value as SellCurrencyKey)}
                    className="min-h-[42px] rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-2 py-1.5 text-xs text-[#2E1A0B] focus:border-[#7B4D1E] focus:outline-none"
                  >
                    <option value="coins">{isPt ? 'Moedas' : 'Coins'}</option>
                    <option value="aniimo_exp">EXP</option>
                    {sellCurrency === 'aniipods' && (
                      <option value="aniipods">{isPt ? 'Aniicápsula' : 'Aniipod'}</option>
                    )}
                    <option value="none">{isPt ? 'N/A' : 'None'}</option>
                  </select>
                </div>
              </div>

              {mode === 'seed_tree' && (
                <div>
                  <label className="mb-1 block font-semibold text-[#5E3A1B]">
                    {t.seedCostLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={seedCost}
                    onChange={(e) => setSeedCost(e.target.value)}
                    placeholder="0"
                    className="min-h-[42px] w-full rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3 py-1.5 text-xs text-[#2E1A0B] tabular-nums focus:border-[#7B4D1E] focus:outline-none"
                  />
                </div>
              )}

              <div className={mode === 'seed_tree' ? '' : 'sm:col-span-2'}>
                <label className="mb-1 block font-semibold text-[#5E3A1B]">
                  {t.climateLabel}
                </label>
                <select
                  value={climate}
                  onChange={(e) => setClimate(e.target.value as '' | ClimateKey)}
                  className="min-h-[42px] w-full rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-3 py-1.5 text-xs text-[#2E1A0B] focus:border-[#7B4D1E] focus:outline-none"
                >
                  {CLIMATE_OPTIONS.map((opt) => (
                    <option key={opt.value || 'free'} value={opt.value}>
                      {isPt ? opt.pt : opt.en}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Optional Byproduct */}
            <div className="space-y-2 rounded-xl border border-[#B98D46]/40 bg-[#FCF5E5] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#5E3A1B]">{t.byproductSectionLabel}</span>
                <span className="text-[11px] text-[#7A5128]">{t.byproductHint}</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-[#5E3A1B]">
                    {t.byproductItemLabel}
                  </label>
                  <select
                    value={byproductItemId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setByproductItemId(nextId);
                      if (!nextId) {
                        setByproductQty('');
                      } else if (!byproductQty.trim()) {
                        setByproductQty(nextId === 'mineral_sand' ? '165' : '1');
                      }
                    }}
                    className="min-h-[42px] w-full rounded-lg border border-[#B48543]/60 bg-white px-3 py-1.5 text-xs font-medium text-[#2E1A0B] focus:border-[#7B4D1E] focus:outline-none"
                  >
                    <option value="">{t.byproductNoneOption}</option>
                    <optgroup label={t.byproductCommonGroup}>
                      {byproductOptions.commonList.map((opt) => (
                        <option key={opt.itemId} value={opt.itemId}>
                          {isPt ? opt.namePt : opt.nameEn}
                        </option>
                      ))}
                    </optgroup>
                    {byproductOptions.others.length > 0 && (
                      <optgroup label={t.byproductAllGroup}>
                        {byproductOptions.others.map((opt) => (
                          <option key={opt.itemId} value={opt.itemId}>
                            {isPt ? opt.namePt : opt.nameEn}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[#5E3A1B]">
                    {t.byproductQtyLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    disabled={!byproductItemId}
                    value={byproductQty}
                    onChange={(e) => setByproductQty(e.target.value)}
                    placeholder={byproductItemId ? '165' : '—'}
                    className="min-h-[42px] w-full rounded-lg border border-[#B48543]/60 bg-white px-3 py-1.5 text-xs text-[#2E1A0B] tabular-nums focus:border-[#7B4D1E] focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F6E8C9]/60 disabled:text-[#8E6942]"
                  />
                </div>
              </div>
            </div>

            {/* Optional Icon & Notes */}
            <div className="space-y-2 rounded-xl border border-[#B98D46]/40 bg-[#FCF5E5] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#5E3A1B]">{t.iconLabel}</span>
                <button
                  type="button"
                  onClick={() => setShowIconPicker((v) => !v)}
                  className="cursor-pointer rounded-md border border-[#B48543]/50 bg-[#F6E8C9] px-2.5 py-1 text-[11px] font-semibold text-[#4C2E14] hover:border-[#7B4D1E]"
                >
                  {showIconPicker ? t.hideIconBtn : t.pickIconBtn}
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                {imageUrl.trim() && (
                  <img
                    src={imageUrl.trim()}
                    alt=""
                    className="h-9 w-9 shrink-0 rounded-lg border border-[#9E7037]/30 bg-white object-contain p-0.5"
                  />
                )}
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder={t.iconUrlPlaceholder}
                  className="min-h-[40px] flex-1 rounded-lg border border-[#B48543]/55 bg-white px-3 py-1.5 text-xs text-[#2E1A0B] focus:border-[#7B4D1E] focus:outline-none"
                />
              </div>

              {showIconPicker && (
                <div className="grid max-h-36 grid-cols-8 gap-1.5 overflow-y-auto pt-1 sm:grid-cols-12">
                  {iconChoices.map((ic) => (
                    <button
                      key={ic.itemId}
                      type="button"
                      title={isPt ? ic.namePt : ic.nameEn}
                      onClick={() => setImageUrl(ic.imageUrl || '')}
                      className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border p-1 transition-colors ${
                        imageUrl === ic.imageUrl
                          ? 'border-[#25442A] bg-[#E3D1A7] ring-1 ring-[#25442A]'
                          : 'border-[#B48543]/35 bg-white hover:border-[#7B4D1E]'
                      }`}
                    >
                      <img
                        src={ic.imageUrl || ''}
                        alt={isPt ? ic.namePt : ic.nameEn}
                        className="h-full w-full object-contain"
                      />
                    </button>
                  ))}
                </div>
              )}

              <div className="pt-1">
                <label className="mb-1 block font-semibold text-[#5E3A1B]">
                  {t.notesLabel}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    isPt ? 'Ex.: Produz 6 batatas em 40m' : 'e.g. Yields 6 potatoes in 40m'
                  }
                  className="min-h-[40px] w-full rounded-lg border border-[#B48543]/55 bg-white px-3 py-1.5 text-xs text-[#2E1A0B] focus:border-[#7B4D1E] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 border-t border-[#B98D46]/45 bg-[#EFE0BE] px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              className="hf-tactile min-h-[42px] cursor-pointer rounded-lg border border-[#B48543]/60 bg-[#FCF5E5] px-4 py-2 font-serif-book text-xs font-semibold text-[#4C2E14] hover:bg-[#E7D1A4] md:min-h-0"
            >
              {t.cancelBtn}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="hf-tactile inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#25442A] bg-[#25442A] px-4 py-2 font-serif-book text-xs font-bold text-[#F9EED2] hover:bg-[#1E3822] disabled:opacity-60 md:min-h-0"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{t.saveBtn}</span>
            </button>
          </div>
        </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
