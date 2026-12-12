import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Link2,
  Link2Off,
  List,
  Plus,
  Save,
  Search,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useDatabase } from '../../db/databaseStore';
import type {
  AuditStatus,
  EntityType,
  FieldStatus,
  RecipeIngredient,
  RecipeRecord,
} from '../../db/types';
import type { ReviewTranslationBundle } from '../../i18n/reviewTranslations';
import type { LanguageCode } from '../../i18n/translations';
import { buildLearnedFacilityUnlocks, normalizeFacilitySlug } from '../catalog/catalogData';
import { CategoryEmblem } from './CategoryEmblem';
import type { CatalogFilterState } from './ItemsCatalogView';
import { PaginationBar } from './PaginationBar';
import {
  FieldStatusSelector,
  ParchmentCardStatus,
  RecordHistoryList,
  StatusReadout,
} from './StatusIndicator';

interface RecipesCatalogViewProps {
  t: ReviewTranslationBundle;
  language: LanguageCode;
  filters: CatalogFilterState;
  onChangeFilters: (next: Partial<CatalogFilterState>) => void;
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  onJumpToRecord: (entityType: EntityType, id: string) => void;
  onOpenCreateRecipe: () => void;
  onRequestCreateMissingItem: (
    suggestedId: string,
    suggestedName: string,
    onCreatedItem: (newItemId: string) => void,
  ) => void;
}

export function RecipesCatalogView({
  t,
  language,
  filters,
  onChangeFilters,
  selectedId,
  onSelectId,
  onJumpToRecord,
  onOpenCreateRecipe,
  onRequestCreateMissingItem,
}: RecipesCatalogViewProps) {
  const db = useDatabase();
  const [reviewerTab, setReviewerTab] = useState<'details' | 'history'>('details');
  const [draft, setDraft] = useState<RecipeRecord | null>(null);
  const [draftFieldStates, setDraftFieldStates] = useState<Record<string, FieldStatus>>({});
  const [draftAuditNotes, setDraftAuditNotes] = useState('');
  const [draftConflictNotes, setDraftConflictNotes] = useState('');
  const [draftAuditStatus, setDraftAuditStatus] = useState<AuditStatus>('unreviewed');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const prevSelectedIdRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  dirtyRef.current = dirty;
  savingRef.current = saving;

  const learnedUnlocks = useMemo(
    () => buildLearnedFacilityUnlocks(db.recipes, db.recipeMeta),
    [db.recipes, db.recipeMeta],
  );

  const lookupLearnedRv = (facId: string | null | undefined, facLv: number | null | undefined): number | null => {
    if (!facId || typeof facLv !== 'number' || !Number.isFinite(facLv) || facLv < 1) return null;
    const rv = learnedUnlocks[normalizeFacilitySlug(facId)]?.[Math.round(facLv)];
    return typeof rv === 'number' && rv >= 1 ? rv : null;
  };

  const filteredRecipes = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const indexById = new Map<string, number>();
    db.recipes.forEach((rec, idx) => indexById.set(rec.id, idx));

    const latestHistoryByRecipe = new Map<string, string>();
    for (const h of db.overlay.history) {
      if (h.entityType !== 'recipe') continue;
      const prev = latestHistoryByRecipe.get(h.entityId);
      if (!prev || h.timestamp > prev) {
        latestHistoryByRecipe.set(h.entityId, h.timestamp);
      }
    }

    const isRecentRecipe = (recipe: RecipeRecord): boolean => {
      const meta = db.recipeMeta.get(recipe.id);
      const src =
        recipe.source && typeof recipe.source === 'object' && !Array.isArray(recipe.source)
          ? String((recipe.source as { name?: unknown }).name ?? '')
          : '';
      return Boolean(
        meta?.createdInAudit ||
          meta?.modifiedInAudit ||
          latestHistoryByRecipe.has(recipe.id) ||
          src === 'Catalog creator' ||
          src === 'Catalog editor' ||
          src === 'Manual Database Review entry' ||
          recipe.data_status === 'verified_promoted_from_user_catalog' ||
          recipe.data_status === 'active_event' ||
          recipe.data_status === 'created_in_audit_pending_verification' ||
          recipe.data_status === 'modified_in_audit' ||
          recipe.verification_status === 'user_verified_catalog_entry' ||
          recipe.verification_status === 'edited_in_catalog' ||
          recipe.verification_status === 'created_by_user_unverified',
      );
    };

    const list = db.recipes.filter((recipe) => {
      const ev = db.recipeEvals.get(recipe.id);
      if (filters.recentlyAddedOnly && !isRecentRecipe(recipe)) return false;
      if (!ev) return true;

      if (filters.onlyNeedsAttention && !ev.needsAttention) return false;
      if (filters.optimizerEligibleOnly && !ev.recipeEligibility?.optimizerEligible) return false;
      if (filters.brokenRefsOnly && !ev.hasBrokenRef) return false;
      if (filters.facilityFilter && filters.facilityFilter !== 'all' && recipe.facility_id !== filters.facilityFilter) {
        return false;
      }
      if (filters.availabilityFilter !== 'all' && recipe.availability !== filters.availabilityFilter) {
        return false;
      }
      if (filters.statusFilter === 'missing_info') {
        if (!ev.hasMissingRequired && !ev.issues.some((i) => i.severity === 'warning')) return false;
      } else if (filters.statusFilter === 'conflicts') {
        if (!ev.hasConflict) return false;
      } else if (filters.statusFilter !== 'all' && ev.computedStatus !== filters.statusFilter) {
        return false;
      }

      if (q) {
        const outItem = db.itemsById.get(recipe.output_item_id);
        const fac = recipe.facility_id ? db.facilitiesById.get(recipe.facility_id) : undefined;
        const ingNames = (recipe.ingredients || [])
          .map((ing) => `${ing.item_id} ${ing.display_name || ''} ${db.itemsById.get(ing.item_id)?.name.en || ''}`)
          .join(' ')
          .toLowerCase();
        const match =
          recipe.id.toLowerCase().includes(q) ||
          recipe.output_item_id.toLowerCase().includes(q) ||
          (outItem?.name.en || '').toLowerCase().includes(q) ||
          (fac?.name.en || '').toLowerCase().includes(q) ||
          ingNames.includes(q);
        if (!match) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      const aName = db.itemsById.get(a.output_item_id)?.name.en || a.output_item_id;
      const bName = db.itemsById.get(b.output_item_id)?.name.en || b.output_item_id;
      if (filters.sortBy === 'category') {
        return (a.facility_id || '').localeCompare(b.facility_id || '') || aName.localeCompare(bName);
      }
      if (filters.sortBy === 'status') {
        const sa = db.recipeEvals.get(a.id)?.computedStatus || '';
        const sb = db.recipeEvals.get(b.id)?.computedStatus || '';
        return sa.localeCompare(sb) || aName.localeCompare(bName);
      }
      if (filters.sortBy === 'date') {
        const aRecent = isRecentRecipe(a);
        const bRecent = isRecentRecipe(b);
        if (aRecent !== bRecent) return aRecent ? -1 : 1;
        const da = latestHistoryByRecipe.get(a.id) || db.recipeMeta.get(a.id)?.reviewedAt || '';
        const dbDate = latestHistoryByRecipe.get(b.id) || db.recipeMeta.get(b.id)?.reviewedAt || '';
        if (dbDate !== da) return dbDate.localeCompare(da);
        return (indexById.get(b.id) ?? 0) - (indexById.get(a.id) ?? 0);
      }
      return aName.localeCompare(bName);
    });
    return sorted;
  }, [db.recipes, db.recipeEvals, db.recipeMeta, db.overlay.history, db.itemsById, db.facilitiesById, filters]);

  const totalPages = Math.max(1, Math.ceil(filteredRecipes.length / filters.pageSize));
  const safePage = Math.min(Math.max(1, filters.page), totalPages);
  const paginatedRecipes = useMemo(() => {
    const start = (safePage - 1) * filters.pageSize;
    return filteredRecipes.slice(start, start + filters.pageSize);
  }, [filteredRecipes, safePage, filters.pageSize]);

  useEffect(() => {
    const selectionChanged = prevSelectedIdRef.current !== selectedId;
    prevSelectedIdRef.current = selectedId;

    if (selectionChanged) {
      setSaveError(null);
      setSavedFlash(false);
    }

    if (!selectedId) {
      setDraft(null);
      setDirty(false);
      return;
    }

    if (!selectionChanged && (dirtyRef.current || savingRef.current)) {
      return;
    }

    const record = db.recipesById.get(selectedId);
    const meta = db.recipeMeta.get(selectedId);
    if (!record || !meta) {
      setDraft(null);
      return;
    }
    setDraft(JSON.parse(JSON.stringify(record)));
    setDraftFieldStates({ ...meta.fieldStates });
    setDraftAuditNotes(meta.auditNotes || '');
    setDraftConflictNotes(meta.conflictNotes || '');
    setDraftAuditStatus(meta.auditStatus);
    setDirty(false);
    if (selectionChanged) {
      setReviewerTab('details');
    }
  }, [selectedId, db.recipesById, db.recipeMeta]);

  useEffect(() => {
    if (!dirty && !saving) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty, saving]);

  const selectedIndex = useMemo(
    () => (selectedId ? filteredRecipes.findIndex((x) => x.id === selectedId) : -1),
    [filteredRecipes, selectedId],
  );
  const selectedEval = selectedId ? db.recipeEvals.get(selectedId) : undefined;
  const recipeHistory = useMemo(
    () =>
      selectedId
        ? db.overlay.history.filter(
            (h) => h.entityType === 'recipe' && h.entityId === selectedId,
          )
        : [],
    [db.overlay.history, selectedId],
  );

  async function saveDraft(overrideStatus?: AuditStatus) {
    if (!draft || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError(null);
    setSavedFlash(false);
    try {
      const res = await db.updateRecipe(draft.id, draft, {
        fieldStates: draftFieldStates,
        auditMetaPatch: {
          auditStatus: overrideStatus || draftAuditStatus,
          auditNotes: draftAuditNotes,
          conflictNotes: draftConflictNotes,
        },
        note: draftAuditNotes || 'Updated during Recipe Review',
      });
      if (!res.ok) {
        setSaveError(res.error || 'Failed to write recipes.json');
        return;
      }
      if (overrideStatus) setDraftAuditStatus(overrideStatus);
      dirtyRef.current = false;
      setDirty(false);
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 3000);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function discardDraft() {
    if (!selectedId) return;
    const record = db.recipesById.get(selectedId);
    const meta = db.recipeMeta.get(selectedId);
    if (!record || !meta) return;
    setDraft(JSON.parse(JSON.stringify(record)));
    setDraftFieldStates({ ...meta.fieldStates });
    setDraftAuditNotes(meta.auditNotes || '');
    setDraftConflictNotes(meta.conflictNotes || '');
    setDraftAuditStatus(meta.auditStatus);
    setDirty(false);
  }

  function goPrevious() {
    if (filteredRecipes.length === 0) return;
    const prevIdx = selectedIndex > 0 ? selectedIndex - 1 : filteredRecipes.length - 1;
    onSelectId(filteredRecipes[prevIdx].id);
  }

  function goNextPending() {
    if (filteredRecipes.length === 0) return;
    const start = selectedIndex >= 0 ? selectedIndex + 1 : 0;
    for (let offset = 0; offset < filteredRecipes.length; offset++) {
      const cand = filteredRecipes[(start + offset) % filteredRecipes.length];
      if (cand.id === selectedId) continue;
      const ev = db.recipeEvals.get(cand.id);
      if (ev && !ev.recipeEligibility?.optimizerEligible) {
        onSelectId(cand.id);
        return;
      }
    }
    onSelectId(filteredRecipes[(selectedIndex + 1) % filteredRecipes.length].id);
  }

  function setFieldFlag(field: string, status: FieldStatus) {
    setDraftFieldStates((prev) => ({ ...prev, [field]: status }));
    setDirty(true);
  }

  function updateIngredientRow(index: number, patch: Partial<RecipeIngredient>) {
    if (!draft) return;
    const list = [...(draft.ingredients || [])];
    list[index] = { ...list[index], ...patch };
    setDraft({ ...draft, ingredients: list });
    setDirty(true);
  }

  function linkSuggestedIngredient(index: number, itemId: string) {
    const target = db.itemsById.get(itemId);
    if (!target || !draft) return;
    updateIngredientRow(index, { item_id: itemId, display_name: target.name.en });
  }

  function updateFilter(patch: Partial<CatalogFilterState>) {
    onChangeFilters({ ...patch, page: patch.page ?? 1 });
  }

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-hidden">
      {/* Ornate Board Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[#D9BD83]" aria-hidden="true">❧</span>
          <h2 className="font-display-book text-xl font-bold text-[#F5E6C4] sm:text-2xl">
            {t.nav.recipes}
          </h2>
          <span className="text-[#D9BD83]" aria-hidden="true">❧</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#D9BD83]/45 bg-[#2A2213]/85 px-2.5 py-1 text-[11px] text-[#F5E6C4]">
            <input
              type="checkbox"
              checked={Boolean(filters.recentlyAddedOnly)}
              onChange={(e) =>
                updateFilter({
                  recentlyAddedOnly: e.target.checked,
                  sortBy: e.target.checked ? 'date' : 'name',
                })
              }
              className="accent-[#D9BD83]"
            />
            <span>{t.filters.recentlyAddedOnly}</span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#C58E72]/50 bg-[#2C1814]/80 px-2.5 py-1 text-[11px] text-[#F4DED6]">
            <input
              type="checkbox"
              checked={Boolean(filters.brokenRefsOnly)}
              onChange={(e) => updateFilter({ brokenRefsOnly: e.target.checked })}
              className="accent-[#C58E72]"
            />
            <span>{t.filters.brokenRefsOnly}</span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#829477]/50 bg-[#101D13]/85 px-2.5 py-1 text-[11px] text-[#DCE8CE]">
            <input
              type="checkbox"
              checked={Boolean(filters.optimizerEligibleOnly)}
              onChange={(e) => updateFilter({ optimizerEligibleOnly: e.target.checked })}
              className="accent-[#829477]"
            />
            <span>{t.filters.optimizerEligibleOnly}</span>
          </label>

          <button
            type="button"
            onClick={onOpenCreateRecipe}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#F0D99C]/75 bg-gradient-to-b from-[#DFC384] to-[#C29C52] px-2.5 py-1 text-xs font-bold text-[#221307] shadow-xs hover:brightness-105"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.actions.newRecipe}</span>
          </button>

          <div className="inline-flex rounded border border-[#D9BD83]/45 bg-[#101D13]/85 p-0.5">
            <button
              type="button"
              onClick={() => onChangeFilters({ viewMode: 'grid' })}
              aria-label={t.filters.gridView}
              className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs transition-colors ${
                filters.viewMode === 'grid'
                  ? 'bg-[#D9BD83] font-bold text-[#1D1206]'
                  : 'text-[#D9BD83]/85 hover:text-[#F5E6C4]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onChangeFilters({ viewMode: 'table' })}
              aria-label={t.filters.tableView}
              className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs transition-colors ${
                filters.viewMode === 'table'
                  ? 'bg-[#D9BD83] font-bold text-[#1D1206]'
                  : 'text-[#D9BD83]/85 hover:text-[#F5E6C4]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Filter Row */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-12">
        <div className="relative lg:col-span-4">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#D9BD83]/75" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => updateFilter({ search: e.target.value })}
            placeholder={t.filters.searchPlaceholder}
            className="w-full rounded border border-[#D9BD83]/45 bg-[#101D13]/85 py-1.5 pr-3 pl-8 text-xs text-[#F5EEDB] placeholder-[#B7B9A7]/65 focus:border-[#D9BD83] focus:outline-none"
          />
        </div>

        <select
          value={filters.facilityFilter || 'all'}
          onChange={(e) => updateFilter({ facilityFilter: e.target.value })}
          className="rounded border border-[#D9BD83]/40 bg-[#101D13]/85 px-2.5 py-1.5 text-xs text-[#F5EEDB] focus:border-[#D9BD83] focus:outline-none lg:col-span-3"
        >
          <option value="all">All Facilities</option>
          {db.facilities.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name.en}
            </option>
          ))}
        </select>

        <select
          value={filters.availabilityFilter}
          onChange={(e) => updateFilter({ availabilityFilter: e.target.value })}
          className="rounded border border-[#D9BD83]/40 bg-[#101D13]/85 px-2.5 py-1.5 text-xs text-[#F5EEDB] focus:border-[#D9BD83] focus:outline-none lg:col-span-2"
        >
          <option value="all">{t.filters.allAvailability}</option>
          <option value="permanent">{t.filters.permanent}</option>
          <option value="event_limited">{t.filters.eventLimited}</option>
        </select>

        <select
          value={filters.statusFilter}
          onChange={(e) => updateFilter({ statusFilter: e.target.value })}
          className="rounded border border-[#D9BD83]/40 bg-[#101D13]/85 px-2.5 py-1.5 text-xs text-[#F5EEDB] focus:border-[#D9BD83] focus:outline-none lg:col-span-2"
        >
          <option value="all">Status: {t.filters.all}</option>
          <option value="unreviewed">{t.statuses.unreviewed}</option>
          <option value="in_review">{t.statuses.in_review}</option>
          <option value="verified">{t.statuses.verified}</option>
          <option value="partially_verified">{t.statuses.partially_verified}</option>
          <option value="missing_info">Missing Info</option>
          <option value="incorrect">{t.statuses.incorrect}</option>
        </select>

        <select
          value={filters.sortBy}
          onChange={(e) =>
            updateFilter({ sortBy: e.target.value as CatalogFilterState['sortBy'] })
          }
          className="rounded border border-[#D9BD83]/40 bg-[#101D13]/85 px-2 py-1.5 text-xs text-[#F5EEDB] focus:border-[#D9BD83] focus:outline-none lg:col-span-1"
        >
          <option value="name">A–Z</option>
          <option value="category">Fac</option>
          <option value="status">Stat</option>
          <option value="date">Date</option>
        </select>
      </div>

      {/* Main Content Area */}
      <div className="forest-scroll min-h-0 flex-1 overflow-y-auto pr-0.5">
        {filteredRecipes.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center rounded border border-[#D9BD83]/25 bg-[#111E14]/70 px-6 py-10 text-center">
            <p className="text-sm text-[#E6DEC8]">{t.common.noResults}</p>
            <button
              type="button"
              onClick={() =>
                updateFilter({
                  search: '',
                  statusFilter: 'all',
                  facilityFilter: 'all',
                  availabilityFilter: 'all',
                  onlyNeedsAttention: false,
                  optimizerEligibleOnly: false,
                  brokenRefsOnly: false,
                  recentlyAddedOnly: false,
                  sortBy: 'name',
                })
              }
              className="mt-3 cursor-pointer rounded border border-[#D9BD83]/50 px-3 py-1.5 text-xs font-medium text-[#D9BD83] hover:bg-[#1E3122]"
            >
              {t.common.resetFilters}
            </button>
          </div>
        ) : filters.viewMode === 'grid' ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
            {paginatedRecipes.map((recipe) => {
              const ev = db.recipeEvals.get(recipe.id)!;
              const outItem = db.itemsById.get(recipe.output_item_id);
              const fac = recipe.facility_id ? db.facilitiesById.get(recipe.facility_id) : undefined;
              const eligible = Boolean(ev.recipeEligibility?.optimizerEligible);
              const isSelected = selectedId === recipe.id;
              return (
                <button
                  key={recipe.id}
                  type="button"
                  onClick={() => onSelectId(recipe.id)}
                  className={`group relative flex cursor-pointer flex-col items-center justify-between rounded-[6px] border px-2.5 pt-2.5 pb-2 text-center transition-all ${
                    isSelected
                      ? 'border-[#FFF1C1] bg-gradient-to-b from-[#FCE6BC] via-[#F2CE92] to-[#E5B76E] ring-2 ring-[#D9BD83]'
                      : 'border-[#8E5D2D]/70 bg-gradient-to-b from-[#F5DBAF] via-[#ECC58A] to-[#DFB06B] shadow-[inset_0_1px_0_rgba(255,246,220,0.6),0_2px_6px_rgba(0,0,0,0.4)] hover:-translate-y-0.5 hover:border-[#D9BD83]'
                  }`}
                >
                  <span
                    className={`absolute top-1.5 right-1.5 font-mono text-[9.5px] font-bold tabular-nums ${
                      ev.hasBrokenRef
                        ? 'text-[#9B281B]'
                        : eligible
                          ? 'text-[#2B5D17]'
                          : 'text-[#6B401B]'
                    }`}
                  >
                    {ev.hasBrokenRef ? 'REF!' : `×${recipe.output_quantity ?? '?'}`}
                  </span>

                  <div className="mt-0.5 flex w-full min-w-0 flex-col items-center gap-1.5">
                    <CategoryEmblem
                      imageUrl={outItem?.image_url}
                      kind="recipe"
                    />
                    <div className="w-full min-w-0">
                      <h4 className="line-clamp-2 font-display-book text-[13px] font-bold leading-tight text-[#301807]">
                        {outItem?.name.en || recipe.output_item_id}
                      </h4>
                      <p className="mt-0.5 truncate text-[10px] text-[#5C3419]">
                        {fac?.name.en || recipe.facility_id || 'No facility'} · Lv{' '}
                        {recipe.facility_level_required ?? '?'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 w-full">
                    <ParchmentCardStatus status={ev.computedStatus} t={t} />
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto rounded border border-[#D9BD83]/30 bg-[#101D13]/90">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#D9BD83]/25 bg-[#18291C] text-[#D9BD83]">
                  <th className="px-3 py-2 font-semibold">Output Recipe</th>
                  <th className="px-3 py-2 font-semibold">Facility</th>
                  <th className="px-3 py-2 text-right font-semibold">Qty</th>
                  <th className="px-3 py-2 text-right font-semibold">Inputs</th>
                  <th className="px-3 py-2 text-right font-semibold">Work / Time</th>
                  <th className="px-3 py-2 font-semibold">Audit Status</th>
                  <th className="px-3 py-2 font-semibold">Optimizer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#829477]/15">
                {paginatedRecipes.map((recipe) => {
                  const ev = db.recipeEvals.get(recipe.id)!;
                  const outItem = db.itemsById.get(recipe.output_item_id);
                  const fac = recipe.facility_id ? db.facilitiesById.get(recipe.facility_id) : undefined;
                  const eligible = Boolean(ev.recipeEligibility?.optimizerEligible);
                  return (
                    <tr
                      key={recipe.id}
                      onClick={() => onSelectId(recipe.id)}
                      className={`cursor-pointer transition-colors ${
                        selectedId === recipe.id ? 'bg-[#2C3F2F]' : 'hover:bg-[#1E2F21]'
                      }`}
                    >
                      <td className="px-3 py-2">
                        <div className="font-semibold text-[#F5EEDB]">
                          {outItem?.name.en || recipe.output_item_id}
                        </div>
                        <div className="font-mono text-[10px] text-[#B7B9A7]">{recipe.id}</div>
                      </td>
                      <td className="px-3 py-2 text-[#D8D3C2]">
                        {fac?.name.en || recipe.facility_id || '—'} (Lv {recipe.facility_level_required ?? '?'})
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#F5EEDB]">
                        {recipe.output_quantity ?? 'null'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#B7B9A7]">
                        {recipe.ingredients == null ? 'null' : recipe.ingredients.length}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#B7B9A7]">
                        {recipe.workload != null
                          ? `${recipe.workload} wu`
                          : recipe.production_time_seconds != null
                            ? `${recipe.production_time_seconds}s`
                            : 'null'}
                      </td>
                      <td className="px-3 py-2">
                        <StatusReadout status={ev.computedStatus} t={t} />
                      </td>
                      <td className="px-3 py-2">
                        <span className={eligible ? 'text-[#A9B99A]' : 'text-[#C58E72]'}>
                          {eligible ? 'Eligible' : ev.hasBrokenRef ? 'Broken Ref' : 'Gated'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination Footer */}
      <PaginationBar
        totalItems={filteredRecipes.length}
        currentPage={safePage}
        pageSize={filters.pageSize}
        onPageChange={(page) => onChangeFilters({ page })}
        onPageSizeChange={(pageSize) => onChangeFilters({ pageSize, page: 1 })}
        language={language}
        entityNoun={language === 'pt-BR' ? 'receitas' : 'recipes'}
      />

      {/* Recipe Reviewer Drawer (Preserved 100%) */}
      {selectedId && draft && selectedEval && (
        <div className="fixed inset-0 z-40 flex justify-end bg-[#0F1712]/70 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-4xl flex-col border-l border-[#D9BD83]/25 bg-[#18221C] text-[#F0EBDD] shadow-2xl">
            <div className="flex flex-col gap-3 border-b border-[#829477]/25 bg-[#202D24] px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="font-display-book text-2xl font-bold text-[#F0EBDD]">
                      {db.itemsById.get(draft.output_item_id)?.name.en || draft.output_item_id}
                    </h3>
                    <StatusReadout status={selectedEval.computedStatus} t={t} />
                    {dirty && (
                      <span className="text-xs font-medium text-[#D9BD83]">· Unsaved changes</span>
                    )}
                    {!dirty && savedFlash && (
                      <span className="text-xs font-semibold text-[#A9B99A]">✓ {t.common.saved}</span>
                    )}
                    {saveError && (
                      <span className="text-xs font-semibold text-[#E8A793]">⚠ {saveError}</span>
                    )}
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-[#B7B9A7]">
                    Recipe ID: {draft.id}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={t.actions.close}
                  onClick={() => onSelectId(null)}
                  className="cursor-pointer rounded p-1.5 text-[#B7B9A7] hover:bg-[#334337] hover:text-[#F0EBDD]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {selectedEval.recipeEligibility && (
                <div className="flex flex-wrap items-center gap-4 border-y border-[#829477]/15 py-2 text-xs">
                  {[
                    { label: 'Registered', ok: selectedEval.recipeEligibility.registered },
                    { label: 'Reviewed', ok: selectedEval.recipeEligibility.reviewed },
                    { label: 'Verified', ok: selectedEval.recipeEligibility.verified },
                    {
                      label: 'Optimizer Eligible',
                      ok: selectedEval.recipeEligibility.optimizerEligible,
                    },
                  ].map((step) => (
                    <div key={step.label} className="inline-flex items-center gap-1.5">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          step.ok ? 'bg-[#829477]' : 'bg-[#C58E72]/70'
                        }`}
                      />
                      <span className={step.ok ? 'text-[#A9B99A] font-semibold' : 'text-[#B7B9A7]'}>
                        {step.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={goPrevious}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#829477]/35 bg-[#29382D] px-2.5 py-1.5 text-xs text-[#F0EBDD] hover:bg-[#334337]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>{t.actions.previous}</span>
                  </button>
                  <button
                    type="button"
                    onClick={goNextPending}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#829477]/35 bg-[#29382D] px-2.5 py-1.5 text-xs text-[#D9BD83] hover:bg-[#334337]"
                  >
                    <span>{t.actions.nextPending}</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {dirty && (
                    <button
                      type="button"
                      onClick={discardDraft}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#C58E72]/45 px-2.5 py-1.5 text-xs text-[#C58E72] hover:bg-[#334337]"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      <span>{t.actions.discard}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveDraft()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#D9BD83]/45 bg-[#29382D] px-3 py-1.5 text-xs font-semibold text-[#D9BD83] hover:bg-[#334337] disabled:cursor-wait disabled:opacity-70"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{saving ? t.common.saving : t.actions.saveChanges}</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveDraft('verified')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#829477] px-3 py-1.5 text-xs font-bold text-[#18221C] hover:bg-[#A9B99A] disabled:cursor-wait disabled:opacity-70"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{t.actions.markComplete}</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReviewerTab('details')}
                  className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium ${
                    reviewerTab === 'details'
                      ? 'bg-[#334337] text-[#D9BD83]'
                      : 'text-[#B7B9A7] hover:text-[#F0EBDD]'
                  }`}
                >
                  {t.common.detailsTab}
                </button>
                <button
                  type="button"
                  onClick={() => setReviewerTab('history')}
                  className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium ${
                    reviewerTab === 'history'
                      ? 'bg-[#334337] text-[#D9BD83]'
                      : 'text-[#B7B9A7] hover:text-[#F0EBDD]'
                  }`}
                >
                  {t.common.historyTab} ({recipeHistory.length})
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {reviewerTab === 'history' ? (
                <RecordHistoryList
                  entries={recipeHistory}
                  onRestore={db.restoreHistoryEntry}
                  t={t}
                />
              ) : (
                <>
                  {selectedEval.issues.length > 0 && (
                    <div className="space-y-2 rounded-lg border border-[#C58E72]/40 bg-[#202D24] p-4">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#D9BD83]">
                        <AlertTriangle className="h-4 w-4 text-[#C58E72]" />
                        <span>Recipe Diagnostics & Optimizer Gate ({selectedEval.issues.length})</span>
                      </div>
                      <div className="space-y-2 text-xs">
                        {selectedEval.issues.map((iss, idx) => (
                          <div
                            key={idx}
                            className="flex flex-col gap-1.5 border-t border-[#829477]/15 pt-2 first:border-0 first:pt-0 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div>
                              <span
                                className={
                                  iss.severity === 'error'
                                    ? 'font-semibold text-[#C58E72]'
                                    : iss.severity === 'warning'
                                      ? 'font-semibold text-[#D9BD83]'
                                      : 'font-semibold text-[#A9B99A]'
                                }
                              >
                                {iss.label}
                              </span>
                              <p className="text-[#B7B9A7]">{iss.detail}</p>
                            </div>
                            {iss.brokenIngredientIndex !== undefined && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {iss.suggestedItemId && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      linkSuggestedIngredient(
                                        iss.brokenIngredientIndex!,
                                        iss.suggestedItemId!,
                                      )
                                    }
                                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#A9B99A]/50 bg-[#29382D] px-2.5 py-1 text-[11px] font-semibold text-[#A9B99A] hover:bg-[#334337]"
                                  >
                                    <Link2 className="h-3 w-3" />
                                    <span>
                                      {t.actions.fixReference}: {iss.suggestedItemId}
                                    </span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    onRequestCreateMissingItem(
                                      iss.brokenIngredientId || '',
                                      iss.brokenIngredientId || '',
                                      (newId) =>
                                        linkSuggestedIngredient(
                                          iss.brokenIngredientIndex!,
                                          newId,
                                        ),
                                    )
                                  }
                                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#D9BD83]/45 bg-[#29382D] px-2.5 py-1 text-[11px] font-semibold text-[#D9BD83] hover:bg-[#334337]"
                                >
                                  <Plus className="h-3 w-3" />
                                  <span>{t.actions.createMissingItem}</span>
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 1. Identification */}
                  <section className="space-y-3 rounded-lg border border-[#829477]/22 bg-[#202D24] p-4">
                    <h4 className="font-display-book text-lg font-bold text-[#D9BD83]">
                      1. Identification & Output
                    </h4>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-xs text-[#B7B9A7]">Output Item</label>
                          <button
                            type="button"
                            onClick={() => onJumpToRecord('item', draft.output_item_id)}
                            className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[#D9BD83] hover:underline"
                          >
                            <span>Open Item</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        </div>
                        <select
                          value={draft.output_item_id}
                          onChange={(e) => {
                            setDraft({ ...draft, output_item_id: e.target.value });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-2.5 py-1.5 text-sm text-[#F0EBDD]"
                        >
                          {db.items.map((it) => (
                            <option key={it.id} value={it.id}>
                              {it.name.en} ({it.id})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-xs text-[#B7B9A7]">Output Qty</label>
                          <FieldStatusSelector
                            status={draftFieldStates['output_quantity']}
                            onChange={(s) => setFieldFlag('output_quantity', s)}
                            t={t}
                          />
                        </div>
                        <input
                          type="number"
                          value={draft.output_quantity ?? ''}
                          placeholder={t.common.nullUnknown}
                          onChange={(e) => {
                            setDraft({
                              ...draft,
                              output_quantity:
                                e.target.value === '' ? null : Number(e.target.value),
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm tabular-nums text-[#F0EBDD]"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">Availability</label>
                        <select
                          value={draft.availability}
                          onChange={(e) => {
                            setDraft({ ...draft, availability: e.target.value });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-2.5 py-1.5 text-sm text-[#F0EBDD]"
                        >
                          <option value="permanent">permanent</option>
                          <option value="event_limited">event_limited</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs text-[#B7B9A7]">Linked Event</label>
                        <select
                          value={draft.event_id ?? ''}
                          onChange={(e) => {
                            setDraft({ ...draft, event_id: e.target.value || null });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-2.5 py-1.5 text-sm text-[#F0EBDD]"
                        >
                          <option value="">None (null)</option>
                          {db.events.map((ev) => (
                            <option key={ev.id} value={ev.id}>
                              {ev.name.en} ({ev.id})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </section>

                  {/* 2. Production */}
                  <section className="space-y-3 rounded-lg border border-[#829477]/22 bg-[#202D24] p-4">
                    <h4 className="font-display-book text-lg font-bold text-[#D9BD83]">
                      2. Production & Requirements
                    </h4>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-xs text-[#B7B9A7]">Facility</label>
                          {draft.facility_id && (
                            <button
                              type="button"
                              onClick={() => onJumpToRecord('facility', draft.facility_id!)}
                              className="inline-flex cursor-pointer items-center gap-0.5 text-[11px] text-[#D9BD83] hover:underline"
                            >
                              <span>Open</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        <select
                          value={draft.facility_id ?? ''}
                          onChange={(e) => {
                            const nextFac = e.target.value || null;
                            const prevLearned = lookupLearnedRv(
                              draft.facility_id,
                              draft.facility_level_required,
                            );
                            const nextLearned = lookupLearnedRv(
                              nextFac,
                              draft.facility_level_required,
                            );
                            const shouldAutoFill =
                              nextLearned !== null &&
                              (draft.motorhome_level_required == null ||
                                draft.motorhome_level_required === prevLearned);
                            setDraft({
                              ...draft,
                              facility_id: nextFac,
                              ...(shouldAutoFill ? { motorhome_level_required: nextLearned } : {}),
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-2.5 py-1.5 text-sm text-[#F0EBDD]"
                        >
                          <option value="">null</option>
                          {db.facilities.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name.en}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-xs text-[#B7B9A7]">Facility Lv Req</label>
                          <FieldStatusSelector
                            status={draftFieldStates['facility_level_required']}
                            onChange={(s) => setFieldFlag('facility_level_required', s)}
                            t={t}
                          />
                        </div>
                        <input
                          type="number"
                          value={draft.facility_level_required ?? ''}
                          placeholder="null"
                          onChange={(e) => {
                            const nextLv = e.target.value === '' ? null : Number(e.target.value);
                            const prevLearned = lookupLearnedRv(
                              draft.facility_id,
                              draft.facility_level_required,
                            );
                            const nextLearned = lookupLearnedRv(draft.facility_id, nextLv);
                            const shouldAutoFill =
                              nextLearned !== null &&
                              (draft.motorhome_level_required == null ||
                                draft.motorhome_level_required === prevLearned);
                            setDraft({
                              ...draft,
                              facility_level_required: nextLv,
                              ...(shouldAutoFill ? { motorhome_level_required: nextLearned } : {}),
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm tabular-nums text-[#F0EBDD]"
                        />
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-xs text-[#B7B9A7]">Motorhome (RV) Lv</label>
                          <FieldStatusSelector
                            status={draftFieldStates['motorhome_level_required']}
                            onChange={(s) => setFieldFlag('motorhome_level_required', s)}
                            t={t}
                          />
                        </div>
                        <input
                          type="number"
                          value={draft.motorhome_level_required ?? ''}
                          placeholder="null"
                          onChange={(e) => {
                            setDraft({
                              ...draft,
                              motorhome_level_required:
                                e.target.value === '' ? null : Number(e.target.value),
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm tabular-nums text-[#F0EBDD]"
                        />
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-xs text-[#B7B9A7]">Workload</label>
                          <FieldStatusSelector
                            status={draftFieldStates['workload']}
                            onChange={(s) => setFieldFlag('workload', s)}
                            t={t}
                          />
                        </div>
                        <input
                          type="number"
                          value={draft.workload ?? ''}
                          placeholder="null"
                          onChange={(e) => {
                            setDraft({
                              ...draft,
                              workload: e.target.value === '' ? null : Number(e.target.value),
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm tabular-nums text-[#F0EBDD]"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">
                          Craft Time (seconds)
                        </label>
                        <input
                          type="number"
                          value={draft.production_time_seconds ?? ''}
                          placeholder="null"
                          onChange={(e) => {
                            setDraft({
                              ...draft,
                              production_time_seconds:
                                e.target.value === '' ? null : Number(e.target.value),
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm tabular-nums text-[#F0EBDD]"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">Energy Required</label>
                        <input
                          type="number"
                          value={draft.energy_required ?? ''}
                          placeholder="null"
                          onChange={(e) => {
                            setDraft({
                              ...draft,
                              energy_required:
                                e.target.value === '' ? null : Number(e.target.value),
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm tabular-nums text-[#F0EBDD]"
                        />
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-xs text-[#B7B9A7]">Aniimo Work Ability</label>
                          <FieldStatusSelector
                            status={draftFieldStates['aniimo_work_ability']}
                            onChange={(s) => setFieldFlag('aniimo_work_ability', s)}
                            t={t}
                          />
                        </div>
                        <input
                          type="text"
                          value={draft.aniimo_work_ability ?? ''}
                          placeholder="null"
                          onChange={(e) => {
                            setDraft({
                              ...draft,
                              aniimo_work_ability: e.target.value || null,
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm text-[#F0EBDD]"
                        />
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-xs text-[#B7B9A7]">Min Ability Level</label>
                          <FieldStatusSelector
                            status={draftFieldStates['aniimo_ability_level_required']}
                            onChange={(s) => setFieldFlag('aniimo_ability_level_required', s)}
                            t={t}
                          />
                        </div>
                        <input
                          type="number"
                          value={draft.aniimo_ability_level_required ?? ''}
                          placeholder="null"
                          onChange={(e) => {
                            setDraft({
                              ...draft,
                              aniimo_ability_level_required:
                                e.target.value === '' ? null : Number(e.target.value),
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm tabular-nums text-[#F0EBDD]"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">Crafting Method</label>
                        <input
                          type="text"
                          value={draft.method ?? ''}
                          placeholder="e.g. aniimo_work"
                          onChange={(e) => {
                            setDraft({ ...draft, method: e.target.value || null });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm text-[#F0EBDD]"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs text-[#B7B9A7]">Byproduct Item</label>
                        <select
                          value={draft.byproduct?.item_id ?? ''}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            if (!nextId) {
                              setDraft({ ...draft, byproduct: null });
                            } else {
                              const chosen = db.itemsById.get(nextId);
                              setDraft({
                                ...draft,
                                byproduct: {
                                  item_id: nextId,
                                  display_name:
                                    chosen?.name.en ??
                                    (nextId === 'mineral_sand'
                                      ? 'Mineral Sand'
                                      : nextId === 'wood_block'
                                        ? 'Wood Blocks'
                                        : nextId),
                                  quantity:
                                    draft.byproduct?.quantity ??
                                    (nextId === 'mineral_sand' ? 165 : 1),
                                },
                              });
                            }
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-2.5 py-1.5 text-sm text-[#F0EBDD]"
                        >
                          <option value="">None (null)</option>
                          {!db.itemsById.has('mineral_sand') && (
                            <option value="mineral_sand">Mineral Sand (mineral_sand)</option>
                          )}
                          {!db.itemsById.has('wood_block') && (
                            <option value="wood_block">Wood Blocks (wood_block)</option>
                          )}
                          {db.items.map((it) => (
                            <option key={it.id} value={it.id}>
                              {it.name.en} ({it.id})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">Byproduct Qty</label>
                        <input
                          type="number"
                          min={1}
                          disabled={!draft.byproduct?.item_id}
                          value={draft.byproduct?.quantity ?? ''}
                          placeholder="null"
                          onChange={(e) => {
                            if (!draft.byproduct) return;
                            setDraft({
                              ...draft,
                              byproduct: {
                                ...draft.byproduct,
                                quantity: e.target.value === '' ? null : Number(e.target.value),
                              },
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm tabular-nums text-[#F0EBDD] disabled:opacity-50"
                        />
                      </div>
                    </div>
                  </section>

                  {/* 3. Ingredients */}
                  <section className="space-y-3 rounded-lg border border-[#829477]/22 bg-[#202D24] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <h4 className="font-display-book text-lg font-bold text-[#D9BD83]">
                          3. Ingredients ({draft.ingredients == null ? 'null' : draft.ingredients.length})
                        </h4>
                        <FieldStatusSelector
                          status={draftFieldStates['ingredients']}
                          onChange={(s) => setFieldFlag('ingredients', s)}
                          t={t}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onRequestCreateMissingItem('', '', (newItemId) => {
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      ingredients: [
                                        ...(prev.ingredients || []),
                                        { item_id: newItemId, quantity: 1 },
                                      ],
                                    }
                                  : prev,
                              );
                              setDirty(true);
                            });
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#D9BD83]/35 bg-[#29382D] px-2.5 py-1 text-xs text-[#D9BD83] hover:bg-[#334337]"
                        >
                          <Plus className="h-3 w-3" />
                          <span>New Missing Item</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDraft({
                              ...draft,
                              ingredients: [
                                ...(draft.ingredients || []),
                                { item_id: db.items[0]?.id || '', quantity: 1 },
                              ],
                            });
                            setDirty(true);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded bg-[#D9BD83] px-2.5 py-1 text-xs font-bold text-[#18221C] hover:bg-[#E4C98F]"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Add Ingredient</span>
                        </button>
                      </div>
                    </div>

                    {draft.ingredients == null ? (
                      <div className="rounded border border-[#C58E72]/40 bg-[#18221C] px-4 py-3 text-xs text-[#C58E72]">
                        Ingredients are currently <span className="font-mono">null</span> (unknown). Click "Add Ingredient" once verified, or set to empty list only if confirmed 0 inputs.
                      </div>
                    ) : draft.ingredients.length === 0 ? (
                      <div className="rounded border border-[#829477]/25 bg-[#18221C] px-4 py-3 text-xs text-[#B7B9A7]">
                        Empty ingredients list <span className="font-mono">[]</span> (gathering / zero-input production). Confirm the Ingredients field status above if verified in-game.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {draft.ingredients.map((ing, idx) => {
                          const linkedItem = db.itemsById.get(ing.item_id);
                          const itemEval = linkedItem ? db.itemEvals.get(linkedItem.id) : undefined;
                          const broken = !linkedItem;
                          return (
                            <div
                              key={idx}
                              className={`flex flex-col gap-2 rounded border p-3 sm:flex-row sm:items-center ${
                                broken
                                  ? 'border-[#C58E72]/60 bg-[#18221C]'
                                  : 'border-[#829477]/20 bg-[#18221C]'
                              }`}
                            >
                              <div className="flex-1 space-y-1">
                                <div className="flex items-center gap-2">
                                  {broken && <Link2Off className="h-3.5 w-3.5 text-[#C58E72]" />}
                                  <select
                                    value={linkedItem ? ing.item_id : '__broken__'}
                                    onChange={(e) => {
                                      if (e.target.value !== '__broken__') {
                                        const chosen = db.itemsById.get(e.target.value);
                                        updateIngredientRow(idx, {
                                          item_id: e.target.value,
                                          display_name: chosen?.name.en || e.target.value,
                                        });
                                      }
                                    }}
                                    className="flex-1 rounded border border-[#829477]/30 bg-[#202D24] px-2.5 py-1.5 text-xs text-[#F0EBDD]"
                                  >
                                    {broken && (
                                      <option value="__broken__">
                                        [MISSING ID: {ing.item_id}] {ing.display_name || ''}
                                      </option>
                                    )}
                                    {db.items.map((it) => (
                                      <option key={it.id} value={it.id}>
                                        {it.name.en} ({it.id})
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                {linkedItem && itemEval ? (
                                  <div className="flex items-center gap-3 text-[11px]">
                                    <StatusReadout status={itemEval.computedStatus} t={t} />
                                    <button
                                      type="button"
                                      onClick={() => onJumpToRecord('item', linkedItem.id)}
                                      className="cursor-pointer text-[#D9BD83] hover:underline"
                                    >
                                      Inspect Ingredient
                                    </button>
                                  </div>
                                ) : (
                                  <p className="text-[11px] text-[#C58E72]">
                                    Unresolved reference "{ing.item_id}" — select existing item or create missing item.
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <label className="text-[11px] text-[#B7B9A7]">Qty</label>
                                <input
                                  type="number"
                                  min={1}
                                  value={ing.quantity ?? ''}
                                  onChange={(e) =>
                                    updateIngredientRow(idx, {
                                      quantity: e.target.value === '' ? null : Number(e.target.value),
                                    })
                                  }
                                  className="w-20 rounded border border-[#829477]/30 bg-[#202D24] px-2.5 py-1.5 text-xs tabular-nums text-[#F0EBDD]"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = (draft.ingredients || []).filter((_, i) => i !== idx);
                                    setDraft({ ...draft, ingredients: next });
                                    setDirty(true);
                                  }}
                                  className="cursor-pointer rounded p-1.5 text-[#C58E72] hover:bg-[#334337]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* 4. Additional Requirements & Season Order */}
                  <section className="space-y-3 rounded-lg border border-[#829477]/22 bg-[#202D24] p-4">
                    <h4 className="font-display-book text-lg font-bold text-[#D9BD83]">
                      4. Additional Requirements & Verification
                    </h4>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">Module Requirement</label>
                        <input
                          type="text"
                          value={draft.module_requirement ?? ''}
                          placeholder={t.common.nullUnknown}
                          onChange={(e) => {
                            setDraft({ ...draft, module_requirement: e.target.value || null });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-xs text-[#F0EBDD]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">
                          Environment Requirement
                        </label>
                        <input
                          type="text"
                          value={draft.environment_requirement ?? ''}
                          placeholder={t.common.nullUnknown}
                          onChange={(e) => {
                            setDraft({ ...draft, environment_requirement: e.target.value || null });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-xs text-[#F0EBDD]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">
                          Special Requirements
                        </label>
                        <input
                          type="text"
                          value={draft.special_requirements ?? ''}
                          placeholder={t.common.nullUnknown}
                          onChange={(e) => {
                            setDraft({ ...draft, special_requirements: e.target.value || null });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-xs text-[#F0EBDD]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">Audit Status</label>
                        <select
                          value={draftAuditStatus}
                          onChange={(e) => {
                            setDraftAuditStatus(e.target.value as AuditStatus);
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-2.5 py-1.5 text-xs text-[#F0EBDD]"
                        >
                          {(['unreviewed', 'in_review', 'verified', 'partially_verified', 'awaiting_confirmation', 'incorrect'] as AuditStatus[]).map(
                            (st) => (
                              <option key={st} value={st}>
                                {t.statuses[st]}
                              </option>
                            ),
                          )}
                        </select>
                      </div>
                    </div>

                    {draft.season_order && (
                      <div className="rounded border border-[#D9BD83]/25 bg-[#18221C] p-3 text-xs">
                        <div className="font-semibold text-[#D9BD83]">Season Order Payout</div>
                        <p className="mt-1 tabular-nums text-[#F0EBDD]">
                          Weird Jelly Beans: {draft.season_order.weird_jelly_beans ?? 'null'} · Home Coins:{' '}
                          {draft.season_order.home_coins ?? 'null'} · Credits:{' '}
                          {draft.season_order.credits ?? 'null'}
                        </p>
                      </div>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">Review Notes</label>
                        <textarea
                          rows={2}
                          value={draftAuditNotes}
                          onChange={(e) => {
                            setDraftAuditNotes(e.target.value);
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-xs text-[#F0EBDD]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">Conflict Notes</label>
                        <textarea
                          rows={2}
                          value={draftConflictNotes}
                          onChange={(e) => {
                            setDraftConflictNotes(e.target.value);
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-xs text-[#F0EBDD]"
                        />
                      </div>
                    </div>
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
